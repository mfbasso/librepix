import { Env, CachedImageData } from "./types";

export class CacheManager {
  constructor(private env: Env) {}

  async getCachedImageData(slug: string): Promise<CachedImageData | null> {
    try {
      const cached = await this.env.IMAGE_CACHE_KV.get(`metadata:${slug}`);
      if (!cached) return null;

      return JSON.parse(cached) as CachedImageData;
    } catch (error) {
      console.error("Error getting cached image data:", error);
      return null;
    }
  }

  async setCachedImageData(slug: string, data: CachedImageData): Promise<void> {
    try {
      await this.env.IMAGE_CACHE_KV.put(
        `metadata:${slug}`,
        JSON.stringify(data),
        { expirationTtl: 86400 } // 24 hours
      );
    } catch (error) {
      console.error("Error setting cached image data:", error);
    }
  }

  async getCachedProcessedImage(cacheKey: string): Promise<ArrayBuffer | null> {
    try {
      const object = await this.env.IMAGE_BUCKET.get(
        `processed/${cacheKey}.bin`
      );
      if (!object) return null;

      return await object.arrayBuffer();
    } catch (error) {
      console.error("Error getting cached processed image:", error);
      return null;
    }
  }

  async setCachedProcessedImage(
    cacheKey: string,
    imageData: ArrayBuffer
  ): Promise<void> {
    try {
      await this.env.IMAGE_BUCKET.put(`processed/${cacheKey}.bin`, imageData);
    } catch (error) {
      console.error("Error setting cached processed image:", error);
    }
  }

  async getCachedOriginalImage(photoId: string): Promise<ArrayBuffer | null> {
    try {
      const object = await this.env.IMAGE_BUCKET.get(
        `originals/${photoId}.jpg`
      );
      if (!object) return null;

      return await object.arrayBuffer();
    } catch (error) {
      console.error("Error getting cached original image:", error);
      return null;
    }
  }

  async setCachedOriginalImage(
    photoId: string,
    imageData: ArrayBuffer
  ): Promise<void> {
    try {
      await this.env.IMAGE_BUCKET.put(`originals/${photoId}.jpg`, imageData);
    } catch (error) {
      console.error("Error setting cached original image:", error);
    }
  }

  generateETag(data: ArrayBuffer): string {
    // Simple hash-based ETag generation
    const bytes = new Uint8Array(data);
    let hash = 0;
    for (let i = 0; i < bytes.length; i += 100) {
      // Sample every 100th byte for performance
      hash = (hash << 5) - hash + bytes[i];
      hash = hash & hash; // Convert to 32-bit integer
    }
    return `"${Math.abs(hash).toString(36)}-${bytes.length}"`;
  }

  isNotModified(request: Request, etag: string): boolean {
    const ifNoneMatch = request.headers.get("If-None-Match");
    return ifNoneMatch === etag;
  }

  createCacheHeaders(
    etag: string,
    maxAge: number = 31536000
  ): Record<string, string> {
    return {
      ETag: etag,
      "Cache-Control": `public, max-age=${maxAge}, immutable`,
      "Last-Modified": new Date().toUTCString(),
    };
  }

  async incrementMetric(key: string, increment: number = 1): Promise<void> {
    try {
      const current = await this.env.IMAGE_CACHE_KV.get(`metrics:${key}`);
      const newValue = (parseInt(current || "0") + increment).toString();
      await this.env.IMAGE_CACHE_KV.put(
        `metrics:${key}`,
        newValue,
        { expirationTtl: 86400 } // 24 hours
      );
    } catch (error) {
      console.error("Error incrementing metric:", error);
    }
  }

  async getMetric(key: string): Promise<number> {
    try {
      const value = await this.env.IMAGE_CACHE_KV.get(`metrics:${key}`);
      return parseInt(value || "0");
    } catch (error) {
      console.error("Error getting metric:", error);
      return 0;
    }
  }
}
