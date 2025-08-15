import { describe, test, expect, beforeEach, vi } from "vitest";
import { CacheManager } from "../cache-manager";
import type { Env, CachedImageData, ImageMetadata } from "../types";

// Mock KV and R2 interfaces
const createMockEnv = (): Env => ({
  FLICKR_API_KEY: "test-key",
  ENVIRONMENT: "test",
  IMAGE_CACHE_KV: {
    get: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  } as any,
  RATE_LIMIT_KV: {
    get: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  } as any,
  IMAGE_BUCKET: {
    get: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  } as any,
});

describe("CacheManager", () => {
  let env: Env;
  let cacheManager: CacheManager;

  beforeEach(() => {
    env = createMockEnv();
    cacheManager = new CacheManager(env);
    vi.clearAllMocks();
  });

  describe("getCachedImageData", () => {
    test("should return parsed data when cache hit", async () => {
      const mockData: CachedImageData = {
        photoId: "123",
        metadata: {
          title: "Test Photo",
          author: "Test Author",
          license: "CC BY 2.0",
          source_url: "https://example.com",
          chosen_photo_id: "123",
          width: 800,
          height: 600,
          attribution: "Test attribution",
        },
        timestamp: Date.now(),
      };

      vi.mocked(env.IMAGE_CACHE_KV.get).mockResolvedValue(
        JSON.stringify(mockData)
      );

      const result = await cacheManager.getCachedImageData("test-slug");

      expect(result).toEqual(mockData);
      expect(env.IMAGE_CACHE_KV.get).toHaveBeenCalledWith("metadata:test-slug");
    });

    test("should return null when cache miss", async () => {
      vi.mocked(env.IMAGE_CACHE_KV.get).mockResolvedValue(null);

      const result = await cacheManager.getCachedImageData("test-slug");

      expect(result).toBeNull();
    });

    test("should return null on error", async () => {
      vi.mocked(env.IMAGE_CACHE_KV.get).mockRejectedValue(
        new Error("KV error")
      );

      const result = await cacheManager.getCachedImageData("test-slug");

      expect(result).toBeNull();
    });
  });

  describe("setCachedImageData", () => {
    test("should store data with TTL", async () => {
      const mockData: CachedImageData = {
        photoId: "123",
        metadata: {} as ImageMetadata,
        timestamp: Date.now(),
      };

      await cacheManager.setCachedImageData("test-slug", mockData);

      expect(env.IMAGE_CACHE_KV.put).toHaveBeenCalledWith(
        "metadata:test-slug",
        JSON.stringify(mockData),
        { expirationTtl: 86400 }
      );
    });

    test("should handle errors gracefully", async () => {
      vi.mocked(env.IMAGE_CACHE_KV.put).mockRejectedValue(
        new Error("KV error")
      );

      await expect(
        cacheManager.setCachedImageData("test-slug", {} as CachedImageData)
      ).resolves.not.toThrow();
    });
  });

  describe("getCachedProcessedImage", () => {
    test("should return buffer when cache hit", async () => {
      const mockBuffer = new ArrayBuffer(100);
      const mockObject = {
        arrayBuffer: vi.fn().mockResolvedValue(mockBuffer),
      };

      vi.mocked(env.IMAGE_BUCKET.get).mockResolvedValue(mockObject as any);

      const result = await cacheManager.getCachedProcessedImage("cache-key");

      expect(result).toBe(mockBuffer);
      expect(env.IMAGE_BUCKET.get).toHaveBeenCalledWith(
        "processed/cache-key.bin"
      );
    });

    test("should return null when cache miss", async () => {
      vi.mocked(env.IMAGE_BUCKET.get).mockResolvedValue(null);

      const result = await cacheManager.getCachedProcessedImage("cache-key");

      expect(result).toBeNull();
    });
  });

  describe("generateETag", () => {
    test("should generate consistent ETags for same data", () => {
      const buffer = new ArrayBuffer(100);

      const etag1 = cacheManager.generateETag(buffer);
      const etag2 = cacheManager.generateETag(buffer);

      expect(etag1).toBe(etag2);
    });

    test("should generate different ETags for different data", () => {
      const buffer1 = new ArrayBuffer(100);
      const buffer2 = new ArrayBuffer(200);

      const etag1 = cacheManager.generateETag(buffer1);
      const etag2 = cacheManager.generateETag(buffer2);

      expect(etag1).not.toBe(etag2);
    });

    test("should return quoted string", () => {
      const buffer = new ArrayBuffer(100);
      const etag = cacheManager.generateETag(buffer);

      expect(etag).toMatch(/^".*"$/);
    });
  });

  describe("isNotModified", () => {
    test("should return true when ETags match", () => {
      const request = new Request("http://example.com", {
        headers: { "If-None-Match": '"abc123"' },
      });

      const result = cacheManager.isNotModified(request, '"abc123"');
      expect(result).toBe(true);
    });

    test("should return false when ETags do not match", () => {
      const request = new Request("http://example.com", {
        headers: { "If-None-Match": '"abc123"' },
      });

      const result = cacheManager.isNotModified(request, '"xyz789"');
      expect(result).toBe(false);
    });

    test("should return false when no If-None-Match header", () => {
      const request = new Request("http://example.com");

      const result = cacheManager.isNotModified(request, '"abc123"');
      expect(result).toBe(false);
    });
  });

  describe("createCacheHeaders", () => {
    test("should create headers with ETag and Cache-Control", () => {
      const headers = cacheManager.createCacheHeaders('"abc123"');

      expect(headers["ETag"]).toBe('"abc123"');
      expect(headers["Cache-Control"]).toBe(
        "public, max-age=31536000, immutable"
      );
      expect(headers["Last-Modified"]).toBeDefined();
    });

    test("should allow custom max-age", () => {
      const headers = cacheManager.createCacheHeaders('"abc123"', 3600);

      expect(headers["Cache-Control"]).toBe("public, max-age=3600, immutable");
    });
  });

  describe("metrics", () => {
    test("should increment metric", async () => {
      vi.mocked(env.IMAGE_CACHE_KV.get).mockResolvedValue("5");

      await cacheManager.incrementMetric("test_metric", 2);

      expect(env.IMAGE_CACHE_KV.put).toHaveBeenCalledWith(
        "metrics:test_metric",
        "7",
        { expirationTtl: 86400 }
      );
    });

    test("should start from 0 for new metric", async () => {
      vi.mocked(env.IMAGE_CACHE_KV.get).mockResolvedValue(null);

      await cacheManager.incrementMetric("new_metric");

      expect(env.IMAGE_CACHE_KV.put).toHaveBeenCalledWith(
        "metrics:new_metric",
        "1",
        { expirationTtl: 86400 }
      );
    });

    test("should get metric value", async () => {
      vi.mocked(env.IMAGE_CACHE_KV.get).mockResolvedValue("42");

      const result = await cacheManager.getMetric("test_metric");

      expect(result).toBe(42);
      expect(env.IMAGE_CACHE_KV.get).toHaveBeenCalledWith(
        "metrics:test_metric"
      );
    });

    test("should return 0 for missing metric", async () => {
      vi.mocked(env.IMAGE_CACHE_KV.get).mockResolvedValue(null);

      const result = await cacheManager.getMetric("missing_metric");

      expect(result).toBe(0);
    });
  });
});
