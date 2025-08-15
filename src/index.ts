import { Env, ImageParams, ImageMetadata, CachedImageData } from "./types";
import { FlickrClient } from "./flickr-client";
import { ImageProcessor } from "./image-processor";
import { CacheManager } from "./cache-manager";
import { RateLimiter } from "./rate-limiter";
import {
  normalizeSlug,
  parseImageParams,
  negotiateContentType,
  createErrorResponse,
  validateDimensions,
  extractSlugFromPath,
  generateSuggestions,
  logStructured,
} from "./utils";

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    try {
      return await handleRequest(request, env);
    } catch (error) {
      logStructured("error", "Unhandled error in worker", {
        error: String(error),
      });
      return createErrorResponse(500, "Internal server error");
    }
  },
};

async function handleRequest(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const pathname = url.pathname;

  // CORS headers for all responses
  const corsHeaders = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, If-None-Match",
  };

  // Handle CORS preflight
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  // Only allow GET and HEAD methods
  if (request.method !== "GET" && request.method !== "HEAD") {
    return createErrorResponse(405, "Method not allowed");
  }

  // Rate limiting
  const rateLimiter = new RateLimiter(env);
  const clientIP = rateLimiter.getClientIP(request);
  const rateLimit = await rateLimiter.checkRateLimit(clientIP);

  const rateLimitHeaders = rateLimiter.createRateLimitHeaders(
    rateLimit.allowed,
    rateLimit.retryAfter
  );

  if (!rateLimit.allowed) {
    return new Response(JSON.stringify({ error: "Rate limit exceeded" }), {
      status: 429,
      headers: {
        ...corsHeaders,
        ...rateLimitHeaders,
        "Content-Type": "application/json",
      },
    });
  }

  // Extract slug from path
  const slug = extractSlugFromPath(pathname);
  if (!slug) {
    return createErrorResponse(404, "Invalid path format");
  }

  const normalizedSlug = normalizeSlug(slug);

  // Route to appropriate handler
  if (pathname.endsWith(".json")) {
    return await handleMetadataRequest(
      normalizedSlug,
      env,
      corsHeaders,
      rateLimitHeaders
    );
  } else if (pathname.endsWith(".jpg") || pathname.endsWith(".jpeg")) {
    const params = parseImageParams(url);
    return await handleImageRequest(
      request,
      normalizedSlug,
      params,
      env,
      corsHeaders,
      rateLimitHeaders
    );
  }

  return createErrorResponse(404, "Not found");
}

async function handleImageRequest(
  request: Request,
  slug: string,
  params: ImageParams,
  env: Env,
  corsHeaders: Record<string, string>,
  rateLimitHeaders: Record<string, string>
): Promise<Response> {
  // Validate dimensions
  const dimensionCheck = validateDimensions(params.w, params.h);
  if (!dimensionCheck.valid) {
    return createErrorResponse(400, dimensionCheck.error!);
  }

  const cacheManager = new CacheManager(env);
  const imageProcessor = new ImageProcessor();

  // Generate cache key for processed image
  const cacheKey = imageProcessor.generateCacheKey(slug, params);

  // Try to get processed image from cache first
  const cachedProcessed = await cacheManager.getCachedProcessedImage(cacheKey);
  if (cachedProcessed) {
    const etag = cacheManager.generateETag(cachedProcessed);

    if (cacheManager.isNotModified(request, etag)) {
      return new Response(null, {
        status: 304,
        headers: {
          ...corsHeaders,
          ...rateLimitHeaders,
          ...cacheManager.createCacheHeaders(etag),
        },
      });
    }

    const contentType = negotiateContentType(
      request.headers.get("Accept"),
      params.format
    );

    await cacheManager.incrementMetric("cache_hits");

    return new Response(cachedProcessed, {
      status: 200,
      headers: {
        ...corsHeaders,
        ...rateLimitHeaders,
        ...cacheManager.createCacheHeaders(etag),
        "Content-Type": contentType,
      },
    });
  }

  await cacheManager.incrementMetric("cache_misses");

  // Get or search for image metadata
  let cachedData = await cacheManager.getCachedImageData(slug);

  if (!cachedData) {
    // Search Flickr for new image
    const flickrClient = new FlickrClient(env.FLICKR_API_KEY);

    try {
      const photos = await flickrClient.searchPhotos(slug);
      const selectedPhoto = flickrClient.selectBestPhoto(
        photos,
        params.w,
        params.h,
        params.seed
      );

      if (!selectedPhoto) {
        return createErrorResponse(
          404,
          "No images found",
          generateSuggestions(slug)
        );
      }

      // Create metadata
      const metadata: ImageMetadata = {
        title: selectedPhoto.photo.title,
        author: selectedPhoto.photo.ownername,
        license: selectedPhoto.photo.license,
        source_url: flickrClient.getSourceUrl(selectedPhoto.photo),
        chosen_photo_id: selectedPhoto.photo.id,
        width: selectedPhoto.width,
        height: selectedPhoto.height,
        attribution: flickrClient.getAttribution(selectedPhoto.photo),
      };

      cachedData = {
        photoId: selectedPhoto.photo.id,
        metadata,
        timestamp: Date.now(),
      };

      // Cache the metadata
      await cacheManager.setCachedImageData(slug, cachedData);
    } catch (error) {
      logStructured("error", "Flickr API error", {
        error: String(error),
        slug,
      });
      return createErrorResponse(503, "Service temporarily unavailable");
    }
  }

  // Get original image (from cache or download)
  let originalImageData = await cacheManager.getCachedOriginalImage(
    cachedData.photoId
  );

  if (!originalImageData) {
    // Need to find the image URL again since we only cached metadata
    const flickrClient = new FlickrClient(env.FLICKR_API_KEY);

    try {
      const photos = await flickrClient.searchPhotos(slug);
      const selectedPhoto = flickrClient.selectBestPhoto(
        photos,
        params.w,
        params.h,
        params.seed
      );

      if (!selectedPhoto) {
        return createErrorResponse(404, "Image no longer available");
      }

      // Download original image
      const imageResponse = await fetch(selectedPhoto.url, {
        signal: AbortSignal.timeout(10000), // 10s timeout
      });

      if (!imageResponse.ok) {
        throw new Error(`Failed to download image: ${imageResponse.status}`);
      }

      originalImageData = await imageResponse.arrayBuffer();

      // Cache original image
      await cacheManager.setCachedOriginalImage(
        cachedData.photoId,
        originalImageData
      );
    } catch (error) {
      logStructured("error", "Image download error", {
        error: String(error),
        photoId: cachedData.photoId,
      });
      return createErrorResponse(503, "Failed to process image");
    }
  }

  // Process image
  try {
    const processed = await imageProcessor.processImage(
      originalImageData,
      params
    );

    // Cache processed image
    const processedBuffer = new ArrayBuffer(processed.data.length);
    new Uint8Array(processedBuffer).set(processed.data);
    await cacheManager.setCachedProcessedImage(cacheKey, processedBuffer);

    const etag = cacheManager.generateETag(processedBuffer);

    if (request.method === "HEAD") {
      return new Response(null, {
        status: 200,
        headers: {
          ...corsHeaders,
          ...rateLimitHeaders,
          ...cacheManager.createCacheHeaders(etag),
          "Content-Type": processed.contentType,
          "Content-Length": processed.data.length.toString(),
          "X-Attribution": cachedData.metadata.attribution,
          Link: `<${cachedData.metadata.source_url}>; rel="source"`,
        },
      });
    }

    await cacheManager.incrementMetric("images_processed");

    return new Response(processedBuffer, {
      status: 200,
      headers: {
        ...corsHeaders,
        ...rateLimitHeaders,
        ...cacheManager.createCacheHeaders(etag),
        "Content-Type": processed.contentType,
        "X-Attribution": cachedData.metadata.attribution,
        Link: `<${cachedData.metadata.source_url}>; rel="source"`,
      },
    });
  } catch (error) {
    logStructured("error", "Image processing error", {
      error: String(error),
      slug,
    });
    return createErrorResponse(500, "Failed to process image");
  }
}

async function handleMetadataRequest(
  slug: string,
  env: Env,
  corsHeaders: Record<string, string>,
  rateLimitHeaders: Record<string, string>
): Promise<Response> {
  const cacheManager = new CacheManager(env);

  // Try to get cached metadata
  const cachedData = await cacheManager.getCachedImageData(slug);

  if (cachedData) {
    return new Response(JSON.stringify(cachedData.metadata, null, 2), {
      status: 200,
      headers: {
        ...corsHeaders,
        ...rateLimitHeaders,
        "Content-Type": "application/json",
        "Cache-Control": "public, max-age=3600", // 1 hour cache for metadata
      },
    });
  }

  // Search Flickr for metadata
  const flickrClient = new FlickrClient(env.FLICKR_API_KEY);

  try {
    const photos = await flickrClient.searchPhotos(slug);
    const selectedPhoto = flickrClient.selectBestPhoto(photos);

    if (!selectedPhoto) {
      return createErrorResponse(
        404,
        "No images found",
        generateSuggestions(slug)
      );
    }

    const metadata: ImageMetadata = {
      title: selectedPhoto.photo.title,
      author: selectedPhoto.photo.ownername,
      license: selectedPhoto.photo.license,
      source_url: flickrClient.getSourceUrl(selectedPhoto.photo),
      chosen_photo_id: selectedPhoto.photo.id,
      width: selectedPhoto.width,
      height: selectedPhoto.height,
      attribution: flickrClient.getAttribution(selectedPhoto.photo),
    };

    // Cache the metadata
    const cachedData: CachedImageData = {
      photoId: selectedPhoto.photo.id,
      metadata,
      timestamp: Date.now(),
    };

    await cacheManager.setCachedImageData(slug, cachedData);

    return new Response(JSON.stringify(metadata, null, 2), {
      status: 200,
      headers: {
        ...corsHeaders,
        ...rateLimitHeaders,
        "Content-Type": "application/json",
        "Cache-Control": "public, max-age=3600",
      },
    });
  } catch (error) {
    logStructured("error", "Metadata request error", {
      error: String(error),
      slug,
    });
    return createErrorResponse(503, "Service temporarily unavailable");
  }
}
