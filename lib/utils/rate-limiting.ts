import { Ratelimit } from "@upstash/ratelimit"
import { Redis } from "@upstash/redis"

const redis = Redis.fromEnv()

export const rateLimits = {
  // Authentication endpoints - strict limits
  auth: new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(5, "15 m"), // 5 attempts per 15 minutes
    analytics: true,
    prefix: "auth",
  }),
  
  // General API endpoints
  api: new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(100, "1 m"), // 100 requests per minute
    analytics: true,
    prefix: "api",
  }),
  
  // File uploads - more restrictive
  upload: new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(10, "1 h"), // 10 uploads per hour
    analytics: true,
    prefix: "upload",
  }),
  
  // Search operations
  search: new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(50, "1 m"), // 50 searches per minute
    analytics: true,
    prefix: "search",
  }),

  // Admin operations - moderate limits
  admin: new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(20, "1 m"), // 20 admin actions per minute
    analytics: true,
    prefix: "admin",
  }),

  // Bulk operations - very restrictive
  bulk: new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(5, "5 m"), // 5 bulk operations per 5 minutes
    analytics: true,
    prefix: "bulk",
  }),
}

export interface RateLimitResult {
  success: boolean
  remaining: number
  reset: number
  limit: number
}

export async function checkRateLimit(
  type: keyof typeof rateLimits,
  identifier: string
): Promise<RateLimitResult> {
  try {
    const { success, remaining, reset, limit } = await rateLimits[type].limit(identifier)
    return { success, remaining, reset, limit }
  } catch (error) {
    console.error(`Rate limit check failed for ${type}:`, error)
    // Fail open - allow request if rate limiting service is down
    return { success: true, remaining: 0, reset: 0, limit: 0 }
  }
}

export function getRateLimitHeaders(result: RateLimitResult): Record<string, string> {
  return {
    "X-RateLimit-Limit": result.limit.toString(),
    "X-RateLimit-Remaining": result.remaining.toString(),
    "X-RateLimit-Reset": result.reset.toString(),
  }
}

// Rate limit middleware factory
export function withRateLimit(
  type: keyof typeof rateLimits,
  getIdentifier?: (request: NextRequest) => string
) {
  return function(handler: (request: NextRequest) => Promise<NextResponse>) {
    return async (request: NextRequest): Promise<NextResponse> => {
      const identifier = getIdentifier 
        ? getIdentifier(request)
        : request.headers.get("x-forwarded-for") ?? "127.0.0.1"

      const result = await checkRateLimit(type, identifier)

      if (!result.success) {
        return NextResponse.json(
          {
            success: false,
            error: "Rate limit exceeded",
            code: "RATE_LIMIT_ERROR",
            retryAfter: Math.ceil((result.reset - Date.now()) / 1000),
            timestamp: new Date().toISOString(),
          },
          {
            status: 429,
            headers: {
              ...getRateLimitHeaders(result),
              "Retry-After": Math.ceil((result.reset - Date.now()) / 1000).toString(),
            },
          }
        )
      }

      const response = await handler(request)
      
      // Add rate limit headers to successful responses
      Object.entries(getRateLimitHeaders(result)).forEach(([key, value]) => {
        response.headers.set(key, value)
      })

      return response
    }
  }
}