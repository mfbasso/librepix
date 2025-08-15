import {
  FlickrSearchResponse,
  FlickrPhoto,
  SelectedPhoto,
  FLICKR_LICENSES,
} from "./types";

export class FlickrClient {
  private apiKey: string;
  private baseUrl = "https://api.flickr.com/services/rest/";

  constructor(apiKey: string) {
    this.apiKey = apiKey;
  }

  async searchPhotos(query: string): Promise<FlickrPhoto[]> {
    const params = new URLSearchParams({
      method: "flickr.photos.search",
      api_key: this.apiKey,
      text: query,
      format: "json",
      nojsoncallback: "1",
      safe_search: "1",
      content_type: "1", // Photos only
      sort: "relevance",
      per_page: "20",
      extras: "url_o,url_k,url_h,owner_name,license,o_dims",
      license: "4,5,6,9,10", // CC licenses only
    });

    const response = await fetch(`${this.baseUrl}?${params}`, {
      signal: AbortSignal.timeout(5000), // 5s timeout
    });

    if (!response.ok) {
      throw new Error(`Flickr API error: ${response.status}`);
    }

    const data: FlickrSearchResponse = await response.json();

    if (data.stat !== "ok") {
      throw new Error("Flickr API returned error status");
    }

    return data.photos.photo;
  }

  selectBestPhoto(
    photos: FlickrPhoto[],
    targetWidth?: number,
    targetHeight?: number,
    seed?: string
  ): SelectedPhoto | null {
    if (photos.length === 0) {
      return null;
    }

    // Filter photos that have at least one usable URL
    const validPhotos = photos.filter(
      (photo) => photo.url_o || photo.url_k || photo.url_h
    );

    if (validPhotos.length === 0) {
      return null;
    }

    // Deterministic selection if seed is provided
    let selectedPhoto: FlickrPhoto;
    if (seed) {
      const hash = this.hashCode(seed);
      const index = Math.abs(hash) % validPhotos.length;
      selectedPhoto = validPhotos[index];
    } else {
      // Select first valid photo for consistency
      selectedPhoto = validPhotos[0];
    }

    // Choose best URL based on target dimensions
    const photoData = this.chooseBestUrl(
      selectedPhoto,
      targetWidth,
      targetHeight
    );

    if (!photoData) {
      return null;
    }

    return {
      photo: selectedPhoto,
      url: photoData.url,
      width: photoData.width,
      height: photoData.height,
    };
  }

  private chooseBestUrl(
    photo: FlickrPhoto,
    targetWidth?: number,
    targetHeight?: number
  ): { url: string; width: number; height: number } | null {
    const options = [];

    // Original size (url_o)
    if (photo.url_o && photo.width_o && photo.height_o) {
      options.push({
        url: photo.url_o,
        width: photo.width_o,
        height: photo.height_o,
        size: "original",
      });
    }

    // Large size (url_k) - 2048px max
    if (photo.url_k && photo.width_k && photo.height_k) {
      options.push({
        url: photo.url_k,
        width: photo.width_k,
        height: photo.height_k,
        size: "large",
      });
    }

    // Medium size (url_h) - 1600px max
    if (photo.url_h && photo.width_h && photo.height_h) {
      options.push({
        url: photo.url_h,
        width: photo.width_h,
        height: photo.height_h,
        size: "medium",
      });
    }

    if (options.length === 0) {
      return null;
    }

    // If no target dimensions, prefer largest available
    if (!targetWidth && !targetHeight) {
      return options[0]; // Original is first in list
    }

    const targetW = targetWidth || 0;
    const targetH = targetHeight || 0;

    // Find best fit - prefer images that meet or exceed target dimensions
    const suitable = options.filter(
      (opt) => opt.width >= targetW && opt.height >= targetH
    );

    if (suitable.length > 0) {
      // Return smallest image that still meets requirements
      return suitable[suitable.length - 1];
    }

    // If no image meets requirements, return largest available
    return options[0];
  }

  private hashCode(str: string): number {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hash = (hash << 5) - hash + char;
      hash = hash & hash; // Convert to 32-bit integer
    }
    return hash;
  }

  getAttribution(photo: FlickrPhoto): string {
    const license =
      FLICKR_LICENSES[photo.license as keyof typeof FLICKR_LICENSES] ||
      "Unknown License";
    return `"${photo.title}" — ${photo.ownername} (${license})`;
  }

  getSourceUrl(photo: FlickrPhoto): string {
    return `https://www.flickr.com/photos/${photo.owner}/${photo.id}`;
  }
}
