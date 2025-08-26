import DOMPurify from "isomorphic-dompurify"

export class InputSanitizer {
  private static readonly MAX_TEXT_LENGTH = 50000
  private static readonly MAX_TITLE_LENGTH = 200
  private static readonly MAX_TAG_LENGTH = 50
  private static readonly MAX_TAGS_COUNT = 20

  static sanitizeHtml(html: string): string {
    return DOMPurify.sanitize(html, {
      ALLOWED_TAGS: [
        'p', 'br', 'strong', 'em', 'u', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
        'ul', 'ol', 'li', 'blockquote', 'a', 'code', 'pre', 'div', 'span'
      ],
      ALLOWED_ATTR: ['href', 'title', 'class'],
      ALLOW_DATA_ATTR: false,
      FORBID_TAGS: ['script', 'object', 'embed', 'iframe', 'form', 'input'],
      FORBID_ATTR: [
        'onerror', 'onload', 'onclick', 'onmouseover', 'onfocus', 'onblur',
        'onchange', 'onsubmit', 'onreset', 'onselect', 'onkeydown', 'onkeyup'
      ],
      USE_PROFILES: { html: true },
    })
  }

  static sanitizeText(text: string, maxLength = this.MAX_TEXT_LENGTH): string {
    if (!text || typeof text !== 'string') {
      return ''
    }

    return text
      .replace(/[<>]/g, '') // Remove angle brackets
      .replace(/javascript:/gi, '') // Remove javascript: protocol
      .replace(/data:/gi, '') // Remove data: protocol
      .replace(/vbscript:/gi, '') // Remove vbscript: protocol
      .replace(/on\w+\s*=/gi, '') // Remove event handlers
      .trim()
      .substring(0, maxLength)
  }

  static sanitizeTitle(title: string): string {
    return this.sanitizeText(title, this.MAX_TITLE_LENGTH)
  }

  static sanitizeUrl(url: string): string | null {
    if (!url || typeof url !== 'string') {
      return null
    }

    try {
      const parsed = new URL(url.trim())
      
      // Only allow http and https protocols
      if (!['http:', 'https:'].includes(parsed.protocol)) {
        return null
      }

      // Block localhost and private IPs in production
      if (process.env.NODE_ENV === 'production') {
        const hostname = parsed.hostname.toLowerCase()
        
        // Block localhost
        if (hostname === 'localhost' || hostname === '127.0.0.1') {
          return null
        }

        // Block private IP ranges
        const privateRanges = [
          /^10\./,
          /^172\.(1[6-9]|2[0-9]|3[0-1])\./,
          /^192\.168\./,
          /^169\.254\./, // Link-local
          /^::1$/, // IPv6 localhost
          /^fc00:/, // IPv6 private
        ]

        if (privateRanges.some(range => range.test(hostname))) {
          return null
        }
      }

      return parsed.toString()
    } catch {
      return null
    }
  }

  static sanitizeTags(tags: string[]): string[] {
    if (!Array.isArray(tags)) {
      return []
    }

    return tags
      .map(tag => this.sanitizeText(tag, this.MAX_TAG_LENGTH))
      .filter(tag => tag.length > 0)
      .map(tag => tag.toLowerCase())
      .filter((tag, index, array) => array.indexOf(tag) === index) // Remove duplicates
      .slice(0, this.MAX_TAGS_COUNT)
  }

  static sanitizeEmail(email: string): string | null {
    if (!email || typeof email !== 'string') {
      return null
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    const sanitized = email.trim().toLowerCase()
    
    return emailRegex.test(sanitized) ? sanitized : null
  }

  static sanitizeFilename(filename: string): string {
    if (!filename || typeof filename !== 'string') {
      return 'untitled'
    }

    return filename
      .replace(/[^a-zA-Z0-9.-]/g, '_') // Replace special chars with underscore
      .replace(/\.{2,}/g, '.') // Replace multiple dots with single dot
      .replace(/^\.+|\.+$/g, '') // Remove leading/trailing dots
      .substring(0, 255) // Limit length
      || 'untitled' // Fallback if empty after sanitization
  }

  static sanitizeSearchQuery(query: string): string {
    if (!query || typeof query !== 'string') {
      return ''
    }

    return query
      .trim()
      .replace(/[<>]/g, '') // Remove angle brackets
      .replace(/['"]/g, '') // Remove quotes to prevent injection
      .substring(0, 200) // Limit search query length
  }

  // Comprehensive sanitization for API inputs
  static sanitizeApiInput<T extends Record<string, any>>(input: T): T {
    const sanitized = {} as T

    for (const [key, value] of Object.entries(input)) {
      if (typeof value === 'string') {
        switch (key) {
          case 'title':
            sanitized[key as keyof T] = this.sanitizeTitle(value) as T[keyof T]
            break
          case 'url':
            sanitized[key as keyof T] = this.sanitizeUrl(value) as T[keyof T]
            break
          case 'email':
            sanitized[key as keyof T] = this.sanitizeEmail(value) as T[keyof T]
            break
          case 'filename':
            sanitized[key as keyof T] = this.sanitizeFilename(value) as T[keyof T]
            break
          case 'content':
          case 'excerpt':
          case 'description':
            sanitized[key as keyof T] = this.sanitizeText(value) as T[keyof T]
            break
          case 'html':
          case 'html_snapshot':
            sanitized[key as keyof T] = this.sanitizeHtml(value) as T[keyof T]
            break
          default:
            sanitized[key as keyof T] = this.sanitizeText(value) as T[keyof T]
        }
      } else if (Array.isArray(value)) {
        if (key === 'tags') {
          sanitized[key as keyof T] = this.sanitizeTags(value) as T[keyof T]
        } else {
          sanitized[key as keyof T] = value.map(item => 
            typeof item === 'string' ? this.sanitizeText(item) : item
          ) as T[keyof T]
        }
      } else {
        sanitized[key as keyof T] = value
      }
    }

    return sanitized
  }
}

// Validation helpers
export function validateFileContent(buffer: Buffer, expectedMimeType: string): boolean {
  const signatures: Record<string, string[]> = {
    "image/jpeg": ["FFD8FF"],
    "image/png": ["89504E47"],
    "image/gif": ["474946"],
    "application/pdf": ["25504446"],
    "text/plain": [], // No signature needed
    "video/mp4": ["66747970"],
    "audio/mpeg": ["494433", "FFFB"],
    "image/webp": ["52494646"],
  }

  if (!signatures[expectedMimeType]) {
    return false
  }

  if (signatures[expectedMimeType].length === 0) {
    return true // No signature validation needed
  }

  const header = buffer.subarray(0, 8).toString("hex").toUpperCase()
  return signatures[expectedMimeType].some((sig) => header.startsWith(sig))
}

export async function scanForMaliciousContent(buffer: Buffer): Promise<boolean> {
  // Check for suspicious patterns
  const suspicious = [
    "X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*", // EICAR test
    "eval(", // JavaScript eval
    "exec(", // Code execution
    "<script", // Script tags
    "javascript:", // JavaScript protocol
    "vbscript:", // VBScript protocol
    "data:text/html", // Data URLs with HTML
    "<?php", // PHP tags
    "<%", // ASP tags
  ]

  const content = buffer.toString("ascii").toLowerCase()
  const isClean = !suspicious.some((pattern) => content.includes(pattern.toLowerCase()))

  // Additional checks for executable file headers
  const header = buffer.subarray(0, 4).toString("hex").toUpperCase()
  const executableHeaders = ["4D5A", "7F454C46", "CAFEBABE", "FEEDFACE"]
  const hasExecutableHeader = executableHeaders.some((sig) => header.startsWith(sig))

  return isClean && !hasExecutableHeader
}