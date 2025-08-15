import { describe, test, expect } from "vitest";
import { FlickrClient } from "../flickr-client";
import type { FlickrPhoto } from "../types";

describe("FlickrClient", () => {
  const client = new FlickrClient("test-api-key");

  describe("selectBestPhoto", () => {
    const mockPhotos: FlickrPhoto[] = [
      {
        id: "1",
        title: "Photo 1",
        owner: "user1",
        ownername: "User One",
        license: "4",
        url_o: "https://example.com/photo1.jpg",
        width_o: 2048,
        height_o: 1536,
      },
      {
        id: "2",
        title: "Photo 2",
        owner: "user2",
        ownername: "User Two",
        license: "5",
        url_o: "https://example.com/photo2.jpg",
        width_o: 1920,
        height_o: 1080,
      },
    ];

    test("should return null for empty array", () => {
      const result = client.selectBestPhoto([]);
      expect(result).toBeNull();
    });

    test("should return deterministic result with same seed", () => {
      const result1 = client.selectBestPhoto(mockPhotos, 800, 600, "seed123");
      const result2 = client.selectBestPhoto(mockPhotos, 800, 600, "seed123");

      expect(result1?.photo.id).toBe(result2?.photo.id);
    });

    test("should return first photo without seed", () => {
      const result = client.selectBestPhoto(mockPhotos);
      expect(result?.photo.id).toBe("1");
    });

    test("should filter out photos without URLs", () => {
      const photosWithoutUrls: FlickrPhoto[] = [
        {
          id: "3",
          title: "Photo without URL",
          owner: "user3",
          ownername: "User Three",
          license: "4",
        },
      ];

      const result = client.selectBestPhoto(photosWithoutUrls);
      expect(result).toBeNull();
    });
  });

  describe("getAttribution", () => {
    test("should format attribution correctly", () => {
      const photo: FlickrPhoto = {
        id: "123",
        title: "Test Photo",
        owner: "testuser",
        ownername: "Test User",
        license: "4",
      };

      const attribution = client.getAttribution(photo);
      expect(attribution).toBe('"Test Photo" — Test User (CC BY 2.0)');
    });

    test("should handle unknown license", () => {
      const photo: FlickrPhoto = {
        id: "123",
        title: "Test Photo",
        owner: "testuser",
        ownername: "Test User",
        license: "99",
      };

      const attribution = client.getAttribution(photo);
      expect(attribution).toBe('"Test Photo" — Test User (Unknown License)');
    });
  });

  describe("getSourceUrl", () => {
    test("should generate correct Flickr URL", () => {
      const photo: FlickrPhoto = {
        id: "123456789",
        title: "Test Photo",
        owner: "testuser",
        ownername: "Test User",
        license: "4",
      };

      const url = client.getSourceUrl(photo);
      expect(url).toBe("https://www.flickr.com/photos/testuser/123456789");
    });
  });
});
