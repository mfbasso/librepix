export interface Env {
  FLICKR_API_KEY: string;
  IMAGE_CACHE_KV: KVNamespace;
  RATE_LIMIT_KV: KVNamespace;
  IMAGE_BUCKET: R2Bucket;
  ENVIRONMENT: string;
}

// Extending global types for Cloudflare Workers
declare global {
  interface KVNamespace {
    get(key: string): Promise<string | null>;
    put(
      key: string,
      value: string,
      options?: { expirationTtl?: number }
    ): Promise<void>;
    delete(key: string): Promise<void>;
  }

  interface R2Bucket {
    get(key: string): Promise<R2Object | null>;
    put(
      key: string,
      value: ArrayBuffer | Uint8Array | string
    ): Promise<R2Object>;
    delete(key: string): Promise<void>;
  }

  interface R2Object {
    body: ReadableStream;
    arrayBuffer(): Promise<ArrayBuffer>;
  }
}

export interface ImageParams {
  w?: number;
  h?: number;
  fit?: "cover" | "contain";
  q?: number;
  seed?: string;
  format?: "jpg" | "webp" | "avif";
}

export interface FlickrPhoto {
  id: string;
  title: string;
  owner: string;
  ownername: string;
  license: string;
  url_o?: string;
  url_k?: string;
  url_h?: string;
  width_o?: number;
  height_o?: number;
  width_k?: number;
  height_k?: number;
  width_h?: number;
  height_h?: number;
}

export interface FlickrSearchResponse {
  photos: {
    photo: FlickrPhoto[];
    page: number;
    pages: number;
    perpage: number;
    total: number;
  };
  stat: string;
}

export interface ImageMetadata {
  title: string;
  author: string;
  license: string;
  source_url: string;
  chosen_photo_id: string;
  width: number;
  height: number;
  attribution: string;
}

export interface CachedImageData {
  photoId: string;
  metadata: ImageMetadata;
  timestamp: number;
}

export interface ErrorResponse {
  error: string;
  suggestions?: string[];
}

export interface SelectedPhoto {
  photo: FlickrPhoto;
  url: string;
  width: number;
  height: number;
}

export const FLICKR_LICENSES = {
  "4": "CC BY 2.0",
  "5": "CC BY-SA 2.0",
  "6": "CC BY-ND 2.0",
  "9": "CC0 1.0",
  "10": "PDM 1.0",
} as const;

export const MAX_DIMENSION = 3000;
export const DEFAULT_QUALITY = 80;
export const RATE_LIMIT_PER_MINUTE = 60;
export const CACHE_TTL = 31536000; // 1 year in seconds
