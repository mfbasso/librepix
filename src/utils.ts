import { ImageParams, ErrorResponse } from "./types";

export function normalizeSlug(slug: string): string {
  // Decode URI component
  let normalized = decodeURIComponent(slug);

  // Replace hyphens with spaces
  normalized = normalized.replace(/-/g, " ");

  // Trim whitespace
  normalized = normalized.trim();

  return normalized;
}

export function parseImageParams(url: URL): ImageParams {
  const params: ImageParams = {};

  const w = url.searchParams.get("w");
  const h = url.searchParams.get("h");
  const fit = url.searchParams.get("fit");
  const q = url.searchParams.get("q");
  const seed = url.searchParams.get("seed");
  const format = url.searchParams.get("format");

  if (w) {
    const width = parseInt(w, 10);
    if (!isNaN(width) && width > 0) {
      params.w = width;
    }
  }

  if (h) {
    const height = parseInt(h, 10);
    if (!isNaN(height) && height > 0) {
      params.h = height;
    }
  }

  if (fit === "cover" || fit === "contain") {
    params.fit = fit;
  }

  if (q) {
    const quality = parseInt(q, 10);
    if (!isNaN(quality) && quality >= 60 && quality <= 90) {
      params.q = quality;
    }
  }

  if (seed) {
    params.seed = seed;
  }

  if (format === "jpg" || format === "webp" || format === "avif") {
    params.format = format;
  }

  return params;
}

export function negotiateContentType(
  acceptHeader: string | null,
  requestedFormat?: string
): string {
  if (requestedFormat) {
    switch (requestedFormat) {
      case "webp":
        return "image/webp";
      case "avif":
        return "image/avif";
      default:
        return "image/jpeg";
    }
  }

  if (!acceptHeader) {
    return "image/jpeg";
  }

  const accept = acceptHeader.toLowerCase();

  if (accept.includes("image/avif")) {
    return "image/avif";
  }
  if (accept.includes("image/webp")) {
    return "image/webp";
  }

  return "image/jpeg";
}

export function createErrorResponse(
  status: number,
  error: string,
  suggestions?: string[]
): Response {
  const errorResponse: ErrorResponse = { error };
  if (suggestions && suggestions.length > 0) {
    errorResponse.suggestions = suggestions;
  }

  return new Response(JSON.stringify(errorResponse), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-cache",
    },
  });
}

export function validateDimensions(
  width?: number,
  height?: number
): { valid: boolean; error?: string } {
  const MAX_DIMENSION = 3000;

  if (width && width > MAX_DIMENSION) {
    return {
      valid: false,
      error: `Width ${width} exceeds maximum allowed dimension of ${MAX_DIMENSION}`,
    };
  }

  if (height && height > MAX_DIMENSION) {
    return {
      valid: false,
      error: `Height ${height} exceeds maximum allowed dimension of ${MAX_DIMENSION}`,
    };
  }

  return { valid: true };
}

export function extractSlugFromPath(pathname: string): string | null {
  // Match patterns like /image/slug.jpg or /image/slug.json
  const match = pathname.match(/^\/image\/([^.]+)\.(?:jpg|jpeg|json)$/i);
  return match ? match[1] : null;
}

export function generateSuggestions(originalQuery: string): string[] {
  // Simple suggestion generation based on common keywords
  const words = originalQuery.toLowerCase().split(/\s+/);
  const suggestions: string[] = [];

  // Add related terms
  const relatedTerms: Record<string, string[]> = {
    nature: ["landscape", "forest", "mountain", "ocean", "trees"],
    city: ["urban", "building", "architecture", "street", "skyline"],
    people: ["person", "human", "portrait", "group", "family"],
    animal: ["wildlife", "pet", "dog", "cat", "bird"],
    food: ["meal", "dish", "cooking", "restaurant", "ingredients"],
    technology: ["computer", "device", "digital", "modern", "innovation"],
    art: ["painting", "creative", "design", "artistic", "drawing"],
    sports: ["exercise", "fitness", "game", "athlete", "competition"],
  };

  for (const word of words) {
    if (relatedTerms[word]) {
      suggestions.push(...relatedTerms[word]);
    }
  }

  // Add some generic fallbacks if no specific suggestions
  if (suggestions.length === 0) {
    suggestions.push("landscape", "nature", "abstract", "minimal", "colorful");
  }

  // Remove duplicates and limit to 5 suggestions
  return [...new Set(suggestions)].slice(0, 5);
}

export function logStructured(
  level: "info" | "warn" | "error",
  message: string,
  data?: any
) {
  const timestamp = new Date().toISOString();
  const logEntry = {
    timestamp,
    level,
    message,
    ...(data && { data }),
  };

  console.log(JSON.stringify(logEntry));
}
