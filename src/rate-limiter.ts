import { Env, RATE_LIMIT_PER_MINUTE } from "./types";

export class RateLimiter {
  constructor(private env: Env) {}

  async checkRateLimit(
    ip: string
  ): Promise<{ allowed: boolean; retryAfter?: number }> {
    const key = `rate_limit:${ip}`;
    const now = Math.floor(Date.now() / 1000);
    const windowStart = now - 60; // 60 seconds window

    try {
      // Get current rate limit data
      const existing = await this.env.RATE_LIMIT_KV.get(key);
      let requests: number[] = [];

      if (existing) {
        const data = JSON.parse(existing);
        requests = data.requests || [];
      }

      // Remove requests older than 1 minute
      requests = requests.filter((timestamp) => timestamp > windowStart);

      // Check if rate limit exceeded
      if (requests.length >= RATE_LIMIT_PER_MINUTE) {
        const oldestRequest = Math.min(...requests);
        const retryAfter = 60 - (now - oldestRequest);

        return {
          allowed: false,
          retryAfter: Math.max(1, retryAfter),
        };
      }

      // Add current request
      requests.push(now);

      // Store updated data with TTL of 70 seconds (10 seconds buffer)
      await this.env.RATE_LIMIT_KV.put(key, JSON.stringify({ requests }), {
        expirationTtl: 70,
      });

      return { allowed: true };
    } catch (error) {
      console.error("Rate limiter error:", error);
      // In case of error, allow the request (fail open)
      return { allowed: true };
    }
  }

  createRateLimitHeaders(
    allowed: boolean,
    retryAfter?: number
  ): Record<string, string> {
    const headers: Record<string, string> = {
      "X-RateLimit-Limit": RATE_LIMIT_PER_MINUTE.toString(),
      "X-RateLimit-Window": "60",
    };

    if (!allowed && retryAfter) {
      headers["Retry-After"] = retryAfter.toString();
    }

    return headers;
  }

  getClientIP(request: Request): string {
    // Try to get real IP from Cloudflare headers
    const cfConnectingIP = request.headers.get("CF-Connecting-IP");
    const xForwardedFor = request.headers.get("X-Forwarded-For");
    const xRealIP = request.headers.get("X-Real-IP");

    // Prefer CF-Connecting-IP as it's most reliable on Cloudflare
    if (cfConnectingIP) {
      return cfConnectingIP;
    }

    if (xForwardedFor) {
      // X-Forwarded-For can contain multiple IPs, take the first one
      return xForwardedFor.split(",")[0].trim();
    }

    if (xRealIP) {
      return xRealIP;
    }

    // Fallback (though this shouldn't happen on Cloudflare Workers)
    return "unknown";
  }
}
