import { describe, test, expect } from "vitest";
import { ImageProcessor } from "../image-processor";

describe("ImageProcessor", () => {
  const processor = new ImageProcessor();

  describe("generateCacheKey", () => {
    test("should generate consistent cache keys", () => {
      const params1 = {
        w: 800,
        h: 600,
        fit: "cover" as const,
        q: 80,
        format: "jpg" as const,
      };
      const params2 = {
        w: 800,
        h: 600,
        fit: "cover" as const,
        q: 80,
        format: "jpg" as const,
      };

      const key1 = processor.generateCacheKey("test-slug", params1);
      const key2 = processor.generateCacheKey("test-slug", params2);

      expect(key1).toBe(key2);
    });

    test("should generate different keys for different parameters", () => {
      const params1 = { w: 800, h: 600, q: 80 };
      const params2 = { w: 800, h: 600, q: 90 };

      const key1 = processor.generateCacheKey("test-slug", params1);
      const key2 = processor.generateCacheKey("test-slug", params2);

      expect(key1).not.toBe(key2);
    });

    test("should generate different keys for different slugs", () => {
      const params = { w: 800, h: 600 };

      const key1 = processor.generateCacheKey("slug1", params);
      const key2 = processor.generateCacheKey("slug2", params);

      expect(key1).not.toBe(key2);
    });

    test("should handle empty parameters", () => {
      const key = processor.generateCacheKey("test-slug", {});
      expect(key).toMatch(/^test-slug-/);
    });

    test("should normalize parameters with defaults", () => {
      const params1 = { w: 800 };
      const params2 = {
        w: 800,
        h: 0,
        fit: "cover" as const,
        q: 80,
        format: "jpg" as const,
        seed: "",
      };

      const key1 = processor.generateCacheKey("test", params1);
      const key2 = processor.generateCacheKey("test", params2);

      expect(key1).toBe(key2);
    });

    test("should include seed in cache key", () => {
      const params1 = { w: 800, seed: "abc" };
      const params2 = { w: 800, seed: "xyz" };

      const key1 = processor.generateCacheKey("test", params1);
      const key2 = processor.generateCacheKey("test", params2);

      expect(key1).not.toBe(key2);
    });
  });

  describe("negotiateFormat", () => {
    test("should return requested format when specified", () => {
      // Access private method for testing (in real scenario, this would be tested through processImage)
      const negotiateFormat = (processor as any).negotiateFormat.bind(
        processor
      );

      expect(negotiateFormat("webp")).toBe("webp");
      expect(negotiateFormat("avif")).toBe("avif");
      expect(negotiateFormat("jpg")).toBe("jpg");
    });

    test("should default to jpg for unknown formats", () => {
      const negotiateFormat = (processor as any).negotiateFormat.bind(
        processor
      );

      expect(negotiateFormat("png")).toBe("jpg");
      expect(negotiateFormat("gif")).toBe("jpg");
      expect(negotiateFormat(undefined)).toBe("jpg");
    });
  });

  describe("hashString", () => {
    test("should generate consistent hashes", () => {
      const hashString = (processor as any).hashString.bind(processor);

      const hash1 = hashString("test-string");
      const hash2 = hashString("test-string");

      expect(hash1).toBe(hash2);
    });

    test("should generate different hashes for different strings", () => {
      const hashString = (processor as any).hashString.bind(processor);

      const hash1 = hashString("string1");
      const hash2 = hashString("string2");

      expect(hash1).not.toBe(hash2);
    });

    test("should return string representation", () => {
      const hashString = (processor as any).hashString.bind(processor);

      const hash = hashString("test");
      expect(typeof hash).toBe("string");
      expect(hash.length).toBeGreaterThan(0);
    });

    test("should handle empty string", () => {
      const hashString = (processor as any).hashString.bind(processor);

      const hash = hashString("");
      expect(typeof hash).toBe("string");
    });
  });
});
