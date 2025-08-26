import { describe, it, expect, beforeEach, jest } from "@jest/globals"
import { createMocks } from "node-mocks-http"
import { NextRequest } from "next/server"

// Mock Supabase
const mockSupabase = {
  auth: {
    getUser: jest.fn(),
    signInWithPassword: jest.fn(),
    signUp: jest.fn(),
    signOut: jest.fn(),
  },
  from: jest.fn(() => ({
    select: jest.fn().mockReturnThis(),
    insert: jest.fn().mockReturnThis(),
    update: jest.fn().mockReturnThis(),
    eq: jest.fn().mockReturnThis(),
    single: jest.fn(),
  })),
}

jest.mock("@/lib/supabase/server", () => ({
  createClient: () => mockSupabase,
}))

// Mock rate limiting
jest.mock("@/lib/utils/rate-limiting", () => ({
  rateLimits: {
    auth: {
      limit: jest.fn().mockResolvedValue({ success: true, remaining: 4, reset: Date.now() + 900000 }),
    },
  },
}))

describe("Authentication API", () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  describe("POST /api/auth/signin", () => {
    it("should authenticate valid credentials", async () => {
      // Mock successful authentication
      mockSupabase.auth.signInWithPassword.mockResolvedValue({
        data: { user: { id: "user-123", email: "test@example.com" } },
        error: null,
      })

      mockSupabase.auth.getUser.mockResolvedValue({
        data: { user: { id: "user-123", email: "test@example.com" } },
        error: null,
      })

      mockSupabase.from().single.mockResolvedValue({
        data: { role: "member", status: "approved" },
        error: null,
      })

      const { req } = createMocks({
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-csrf-token": "valid-token",
        },
        body: JSON.stringify({
          email: "test@example.com",
          password: "ValidPassword123!",
        }),
      })

      // Import and test the actual handler
      const { signIn } = await import("@/lib/actions/auth")
      const formData = new FormData()
      formData.append("email", "test@example.com")
      formData.append("password", "ValidPassword123!")

      const result = await signIn(null, formData)
      expect(result.success).toBe(true)
    })

    it("should reject invalid credentials", async () => {
      mockSupabase.auth.signInWithPassword.mockResolvedValue({
        data: { user: null },
        error: { message: "Invalid login credentials" },
      })

      const { signIn } = await import("@/lib/actions/auth")
      const formData = new FormData()
      formData.append("email", "test@example.com")
      formData.append("password", "wrongpassword")

      const result = await signIn(null, formData)
      expect(result.error).toBeTruthy()
    })

    it("should validate email format", async () => {
      const { signIn } = await import("@/lib/actions/auth")
      const formData = new FormData()
      formData.append("email", "invalid-email")
      formData.append("password", "password123")

      const result = await signIn(null, formData)
      expect(result.error).toContain("valid email")
    })

    it("should enforce rate limiting", async () => {
      const { rateLimits } = await import("@/lib/utils/rate-limiting")
      rateLimits.auth.limit = jest.fn().mockResolvedValue({ 
        success: false, 
        remaining: 0, 
        reset: Date.now() + 900000 
      })

      const { signIn } = await import("@/lib/actions/auth")
      const formData = new FormData()
      formData.append("email", "test@example.com")
      formData.append("password", "password123")

      const result = await signIn(null, formData)
      expect(result.error).toContain("Too many requests")
    })
  })

  describe("POST /api/auth/signup", () => {
    it("should create user with valid data", async () => {
      mockSupabase.auth.signUp.mockResolvedValue({
        data: { 
          user: { 
            id: "user-123", 
            email: "test@example.com",
            email_confirmed_at: null 
          } 
        },
        error: null,
      })

      mockSupabase.from().select().single.mockResolvedValue({
        data: null, // No existing users
        error: { code: "PGRST116" }, // Not found
      })

      const { signUp } = await import("@/lib/actions/auth")
      const formData = new FormData()
      formData.append("email", "test@example.com")
      formData.append("password", "ValidPassword123!")
      formData.append("fullName", "Test User")

      const result = await signUp(null, formData)
      expect(result.success).toBeTruthy()
    })

    it("should reject weak passwords", async () => {
      const { signUp } = await import("@/lib/actions/auth")
      const formData = new FormData()
      formData.append("email", "test@example.com")
      formData.append("password", "weak")
      formData.append("fullName", "Test User")

      const result = await signUp(null, formData)
      expect(result.error).toContain("Password must")
    })

    it("should handle duplicate email", async () => {
      mockSupabase.auth.signUp.mockResolvedValue({
        data: { user: null },
        error: { message: "User already registered" },
      })

      const { signUp } = await import("@/lib/actions/auth")
      const formData = new FormData()
      formData.append("email", "existing@example.com")
      formData.append("password", "ValidPassword123!")
      formData.append("fullName", "Test User")

      const result = await signUp(null, formData)
      expect(result.error).toContain("already registered")
    })
  })

  describe("Invite Code Authentication", () => {
    it("should validate invite code before signup", async () => {
      // Mock valid invite code
      mockSupabase.from().select().eq().single.mockResolvedValue({
        data: {
          id: "invite-123",
          code: "VALID2024",
          expires_at: new Date(Date.now() + 86400000).toISOString(), // 24 hours from now
          max_uses: 5,
          current_uses: 2,
          created_by: "admin-123",
        },
        error: null,
      })

      mockSupabase.auth.signUp.mockResolvedValue({
        data: { 
          user: { 
            id: "user-123", 
            email: "test@example.com" 
          } 
        },
        error: null,
      })

      const { signInWithInvite } = await import("@/lib/actions/auth")
      const formData = new FormData()
      formData.append("email", "test@example.com")
      formData.append("password", "ValidPassword123!")
      formData.append("inviteCode", "VALID2024")

      const result = await signInWithInvite(null, formData)
      expect(result.success).toBeTruthy()
    })

    it("should reject expired invite codes", async () => {
      mockSupabase.from().select().eq().single.mockResolvedValue({
        data: {
          id: "invite-123",
          code: "EXPIRED2024",
          expires_at: new Date(Date.now() - 86400000).toISOString(), // 24 hours ago
          max_uses: 5,
          current_uses: 2,
        },
        error: null,
      })

      const { signInWithInvite } = await import("@/lib/actions/auth")
      const formData = new FormData()
      formData.append("email", "test@example.com")
      formData.append("password", "ValidPassword123!")
      formData.append("inviteCode", "EXPIRED2024")

      const result = await signInWithInvite(null, formData)
      expect(result.error).toContain("expired")
    })

    it("should reject invite codes at max usage", async () => {
      mockSupabase.from().select().eq().single.mockResolvedValue({
        data: {
          id: "invite-123",
          code: "FULL2024",
          expires_at: new Date(Date.now() + 86400000).toISOString(),
          max_uses: 5,
          current_uses: 5, // At max usage
        },
        error: null,
      })

      const { signInWithInvite } = await import("@/lib/actions/auth")
      const formData = new FormData()
      formData.append("email", "test@example.com")
      formData.append("password", "ValidPassword123!")
      formData.append("inviteCode", "FULL2024")

      const result = await signInWithInvite(null, formData)
      expect(result.error).toContain("maximum uses")
    })
  })

  describe("Role-Based Access Control", () => {
    it("should allow admin access to admin endpoints", async () => {
      mockSupabase.auth.getUser.mockResolvedValue({
        data: { user: { id: "admin-123", email: "admin@example.com" } },
        error: null,
      })

      mockSupabase.from().select().eq().single.mockResolvedValue({
        data: { role: "admin", status: "approved" },
        error: null,
      })

      const { requireAdmin } = await import("@/lib/api/auth-middleware")
      const { req } = createMocks({ method: "GET" })
      
      const user = await requireAdmin(req as NextRequest)
      expect(user.role).toBe("admin")
    })

    it("should deny member access to admin endpoints", async () => {
      mockSupabase.auth.getUser.mockResolvedValue({
        data: { user: { id: "member-123", email: "member@example.com" } },
        error: null,
      })

      mockSupabase.from().select().eq().single.mockResolvedValue({
        data: { role: "member", status: "approved" },
        error: null,
      })

      const { requireAdmin } = await import("@/lib/api/auth-middleware")
      const { req } = createMocks({ method: "GET" })
      
      await expect(requireAdmin(req as NextRequest)).rejects.toThrow("Admin access required")
    })

    it("should deny access to suspended users", async () => {
      mockSupabase.auth.getUser.mockResolvedValue({
        data: { user: { id: "suspended-123", email: "suspended@example.com" } },
        error: null,
      })

      mockSupabase.from().select().eq().single.mockResolvedValue({
        data: { role: "member", status: "suspended" },
        error: null,
      })

      const { requireAuth } = await import("@/lib/api/auth-middleware")
      const { req } = createMocks({ method: "GET" })
      
      await expect(requireAuth(req as NextRequest)).rejects.toThrow("Account pending approval")
    })
  })
})