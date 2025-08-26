import crypto from "crypto"
import { cookies } from "next/headers"
import { NextRequest } from "next/server"

export class CSRFProtection {
  private static readonly TOKEN_NAME = "csrf-token"
  private static readonly HEADER_NAME = "x-csrf-token"
  private static readonly TOKEN_LENGTH = 32

  static generateToken(): string {
    return crypto.randomBytes(this.TOKEN_LENGTH).toString('hex')
  }

  static setToken(): string {
    const token = this.generateToken()
    const cookieStore = cookies()
    
    cookieStore.set(this.TOKEN_NAME, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 60 * 60 * 24, // 24 hours
      path: '/',
    })
    
    return token
  }

  static getToken(): string | null {
    const cookieStore = cookies()
    return cookieStore.get(this.TOKEN_NAME)?.value || null
  }

  static validateToken(requestToken: string): boolean {
    const cookieToken = this.getToken()
    
    if (!cookieToken || !requestToken) {
      return false
    }

    // Use constant-time comparison to prevent timing attacks
    return crypto.timingSafeEqual(
      Buffer.from(cookieToken, 'hex'),
      Buffer.from(requestToken, 'hex')
    )
  }

  static validateRequest(request: NextRequest): boolean {
    const token = request.headers.get(this.HEADER_NAME)
    return token ? this.validateToken(token) : false
  }

  static requireCSRF(request: NextRequest): void {
    if (['POST', 'PUT', 'DELETE', 'PATCH'].includes(request.method)) {
      if (!this.validateRequest(request)) {
        throw new Error('Invalid CSRF token')
      }
    }
  }
}

// Middleware helper
export function withCSRFProtection(
  handler: (request: NextRequest) => Promise<Response>
) {
  return async (request: NextRequest): Promise<Response> => {
    try {
      CSRFProtection.requireCSRF(request)
      return await handler(request)
    } catch (error) {
      return new Response(
        JSON.stringify({
          success: false,
          error: 'Invalid CSRF token',
          code: 'CSRF_ERROR',
          timestamp: new Date().toISOString(),
        }),
        {
          status: 403,
          headers: { 'Content-Type': 'application/json' },
        }
      )
    }
  }
}