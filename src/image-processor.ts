import Vips from "wasm-vips";
import { ImageParams, DEFAULT_QUALITY, MAX_DIMENSION } from "./types";

export class ImageProcessor {
  private vips: any;

  async initialize() {
    if (!this.vips) {
      this.vips = await Vips();
    }
  }

  async processImage(
    imageBuffer: ArrayBuffer,
    params: ImageParams
  ): Promise<{
    data: Uint8Array;
    contentType: string;
    width: number;
    height: number;
  }> {
    await this.initialize();

    // Validate dimensions
    const width = params.w || 0;
    const height = params.h || 0;

    if (width > MAX_DIMENSION || height > MAX_DIMENSION) {
      throw new Error("Requested dimensions exceed maximum allowed size");
    }

    // Load image
    const image = this.vips.Image.newFromBuffer(new Uint8Array(imageBuffer));
    let processedImage = image;

    // Resize if dimensions are specified
    if (width > 0 || height > 0) {
      processedImage = this.resizeImage(
        processedImage,
        width,
        height,
        params.fit || "cover"
      );
    }

    // Strip metadata for privacy and smaller file size
    processedImage = processedImage.copy();

    // Determine output format
    const format = this.negotiateFormat(params.format);
    const quality = Math.max(60, Math.min(90, params.q || DEFAULT_QUALITY));

    // Convert to output format
    let outputBuffer: Uint8Array;
    let contentType: string;

    switch (format) {
      case "webp":
        outputBuffer = processedImage.webpsaveBuffer({ Q: quality });
        contentType = "image/webp";
        break;
      case "avif":
        outputBuffer = processedImage.heifsaveBuffer({ Q: quality });
        contentType = "image/avif";
        break;
      default:
        outputBuffer = processedImage.jpegsaveBuffer({ Q: quality });
        contentType = "image/jpeg";
    }

    const finalWidth = processedImage.width;
    const finalHeight = processedImage.height;

    // Clean up
    image.delete();
    if (processedImage !== image) {
      processedImage.delete();
    }

    return {
      data: outputBuffer,
      contentType,
      width: finalWidth,
      height: finalHeight,
    };
  }

  private resizeImage(
    image: any,
    targetWidth: number,
    targetHeight: number,
    fit: "cover" | "contain"
  ): any {
    const originalWidth = image.width;
    const originalHeight = image.height;

    if (targetWidth <= 0 && targetHeight <= 0) {
      return image;
    }

    if (targetWidth > 0 && targetHeight > 0) {
      // Both dimensions specified
      if (fit === "cover") {
        // Scale to cover the entire target area, cropping if necessary
        const scaleX = targetWidth / originalWidth;
        const scaleY = targetHeight / originalHeight;
        const scale = Math.max(scaleX, scaleY);

        const scaledWidth = Math.round(originalWidth * scale);
        const scaledHeight = Math.round(originalHeight * scale);

        let resized = image.resize(scale);

        // Crop to exact dimensions if needed
        if (scaledWidth !== targetWidth || scaledHeight !== targetHeight) {
          const left = Math.max(0, Math.floor((scaledWidth - targetWidth) / 2));
          const top = Math.max(
            0,
            Math.floor((scaledHeight - targetHeight) / 2)
          );
          resized = resized.crop(left, top, targetWidth, targetHeight);
        }

        return resized;
      } else {
        // fit === 'contain' - scale to fit within target area
        const scaleX = targetWidth / originalWidth;
        const scaleY = targetHeight / originalHeight;
        const scale = Math.min(scaleX, scaleY);

        return image.resize(scale);
      }
    } else if (targetWidth > 0) {
      // Only width specified
      const scale = targetWidth / originalWidth;
      return image.resize(scale);
    } else {
      // Only height specified
      const scale = targetHeight / originalHeight;
      return image.resize(scale);
    }
  }

  private negotiateFormat(requestedFormat?: string): string {
    // For MVP, we'll primarily support JPEG with basic WebP/AVIF support
    // The Accept header negotiation would be handled in the main worker
    if (requestedFormat === "webp") return "webp";
    if (requestedFormat === "avif") return "avif";
    return "jpg";
  }

  generateCacheKey(slug: string, params: ImageParams): string {
    const normalizedParams = {
      w: params.w || 0,
      h: params.h || 0,
      fit: params.fit || "cover",
      q: params.q || DEFAULT_QUALITY,
      format: params.format || "jpg",
      seed: params.seed || "",
    };

    const paramsString = Object.entries(normalizedParams)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, value]) => `${key}=${value}`)
      .join("&");

    return `${slug}-${this.hashString(paramsString)}`;
  }

  private hashString(str: string): string {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hash = (hash << 5) - hash + char;
      hash = hash & hash;
    }
    return Math.abs(hash).toString(36);
  }
}
