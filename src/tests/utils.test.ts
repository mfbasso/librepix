import { describe, test, expect } from "vitest";
import {
  normalizeSlug,
  parseImageParams,
  validateDimensions,
  negotiateContentType,
  extractSlugFromPath,
  generateSuggestions,
} from "../utils";

describe("Utils", () => {
  describe("normalizeSlug", () => {
    test("should decode URI components", () => {
      expect(normalizeSlug("hello%20world")).toBe("hello world");
      expect(normalizeSlug("caf%C3%A9")).toBe("café");
    });

    test("should replace hyphens with spaces", () => {
      expect(normalizeSlug("test-slug-name")).toBe("test slug name");
      expect(normalizeSlug("multi-word-keyword")).toBe("multi word keyword");
    });

    test("should trim whitespace", () => {
      expect(normalizeSlug("  padded  ")).toBe("padded");
      expect(normalizeSlug("\ttest\n")).toBe("test");
    });

    test("should handle empty strings", () => {
      expect(normalizeSlug("")).toBe("");
      expect(normalizeSlug("   ")).toBe("");
    });
  });

  describe("parseImageParams", () => {
    test("should extract valid parameters", () => {
      const url = new URL(
        "https://example.com/image/test.jpg?w=800&h=600&fit=cover&q=85&seed=abc&format=webp"
      );
      const params = parseImageParams(url);

      expect(params.w).toBe(800);
      expect(params.h).toBe(600);
      expect(params.fit).toBe("cover");
      expect(params.q).toBe(85);
      expect(params.seed).toBe("abc");
      expect(params.format).toBe("webp");
    });

    test("should ignore invalid parameters", () => {
      const url = new URL(
        "https://example.com/image/test.jpg?w=invalid&h=-100&fit=invalid&q=150"
      );
      const params = parseImageParams(url);

      expect(params.w).toBeUndefined();
      expect(params.h).toBeUndefined();
      expect(params.fit).toBeUndefined();
      expect(params.q).toBeUndefined();
    });

    test("should handle missing parameters", () => {
      const url = new URL("https://example.com/image/test.jpg");
      const params = parseImageParams(url);

      expect(params.w).toBeUndefined();
      expect(params.h).toBeUndefined();
      expect(params.fit).toBeUndefined();
      expect(params.q).toBeUndefined();
      expect(params.seed).toBeUndefined();
      expect(params.format).toBeUndefined();
    });

    test("should validate quality range", () => {
      const url1 = new URL("https://example.com/image/test.jpg?q=50"); // Below minimum
      const url2 = new URL("https://example.com/image/test.jpg?q=100"); // Above maximum
      const url3 = new URL("https://example.com/image/test.jpg?q=75"); // Valid

      expect(parseImageParams(url1).q).toBeUndefined();
      expect(parseImageParams(url2).q).toBeUndefined();
      expect(parseImageParams(url3).q).toBe(75);
    });
  });

  describe("validateDimensions", () => {
    test("should accept valid dimensions", () => {
      expect(validateDimensions(800, 600).valid).toBe(true);
      expect(validateDimensions(3000, 3000).valid).toBe(true);
      expect(validateDimensions(1, 1).valid).toBe(true);
    });

    test("should reject dimensions exceeding maximum", () => {
      const result1 = validateDimensions(3001, 1000);
      expect(result1.valid).toBe(false);
      expect(result1.error).toContain("Width 3001 exceeds maximum");

      const result2 = validateDimensions(1000, 3001);
      expect(result2.valid).toBe(false);
      expect(result2.error).toContain("Height 3001 exceeds maximum");
    });

    test("should handle undefined dimensions", () => {
      expect(validateDimensions(undefined, 600).valid).toBe(true);
      expect(validateDimensions(800, undefined).valid).toBe(true);
      expect(validateDimensions(undefined, undefined).valid).toBe(true);
    });
  });

  describe("negotiateContentType", () => {
    test("should prioritize format parameter", () => {
      expect(negotiateContentType("image/avif", "webp")).toBe("image/webp");
      expect(negotiateContentType("image/webp", "jpg")).toBe("image/jpeg");
    });

    test("should use Accept header when no format specified", () => {
      expect(negotiateContentType("image/avif")).toBe("image/avif");
      expect(negotiateContentType("image/webp")).toBe("image/webp");
      expect(negotiateContentType("image/jpeg")).toBe("image/jpeg");
    });

    test("should default to JPEG", () => {
      expect(negotiateContentType(null)).toBe("image/jpeg");
      expect(negotiateContentType("text/html")).toBe("image/jpeg");
    });

    test("should handle complex Accept headers", () => {
      expect(negotiateContentType("text/html,image/avif,image/webp,*/*")).toBe(
        "image/avif"
      );
      expect(negotiateContentType("image/webp,image/jpeg")).toBe("image/webp");
    });
  });

  describe("extractSlugFromPath", () => {
    test("should extract slug from valid paths", () => {
      expect(extractSlugFromPath("/image/test-slug.jpg")).toBe("test-slug");
      expect(extractSlugFromPath("/image/mountain-landscape.jpeg")).toBe(
        "mountain-landscape"
      );
      expect(extractSlugFromPath("/image/nature.json")).toBe("nature");
    });

    test("should return null for invalid paths", () => {
      expect(extractSlugFromPath("/image/")).toBeNull();
      expect(extractSlugFromPath("/image/test")).toBeNull();
      expect(extractSlugFromPath("/api/test.jpg")).toBeNull();
      expect(extractSlugFromPath("/image/test.png")).toBeNull();
    });

    test("should handle complex slugs", () => {
      expect(extractSlugFromPath("/image/multi-word-slug-here.jpg")).toBe(
        "multi-word-slug-here"
      );
      expect(extractSlugFromPath("/image/with_underscores.jpg")).toBe(
        "with_underscores"
      );
    });
  });

  describe("generateSuggestions", () => {
    test("should generate suggestions for known terms", () => {
      const suggestions = generateSuggestions("nature forest");
      expect(suggestions).toContain("landscape");
      expect(suggestions).toContain("trees");
      expect(suggestions.length).toBeLessThanOrEqual(5);
    });

    test("should return generic suggestions for unknown terms", () => {
      const suggestions = generateSuggestions("unknown-term-xyz");
      expect(suggestions).toContain("landscape");
      expect(suggestions).toContain("nature");
      expect(suggestions.length).toBe(5);
    });

    test("should not return duplicates", () => {
      const suggestions = generateSuggestions("nature");
      const unique = [...new Set(suggestions)];
      expect(suggestions.length).toBe(unique.length);
    });

    test("should handle empty input", () => {
      const suggestions = generateSuggestions("");
      expect(suggestions.length).toBe(5);
      expect(suggestions).toContain("landscape");
    });
  });
});
