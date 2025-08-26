import { createClient } from "@/lib/supabase/server"
import { logger } from "@/lib/utils/logger"
import type { NextRequest } from "next/server"

export abstract class BaseService {
  protected supabase: any

  constructor() {
    this.supabase = createClient()
    if (!this.supabase) {
      throw new Error("Failed to initialize Supabase client")
    }
  }

  protected async logActivity(
    userId: string,
    action: string,
    resourceType: string,
    resourceId?: string,
    details?: Record<string, any>,
    request?: NextRequest
  ): Promise<void> {
    try {
      const activityData = {
        user_id: userId,
        action,
        resource_type: resourceType,
        resource_id: resourceId,
        details,
        ip_address: request?.headers.get("x-forwarded-for") || "127.0.0.1",
        user_agent: request?.headers.get("user-agent"),
        request_id: request?.headers.get("x-request-id"),
        session_id: request?.headers.get("x-session-id"),
      }

      const { error } = await this.supabase
        .from("activity_log")
        .insert(activityData)

      if (error) {
        logger.error("Failed to log activity", {
          error: error.message,
          activityData,
        })
      }
    } catch (error) {
      logger.error("Activity logging error", {
        error: error instanceof Error ? error.message : "Unknown error",
        userId,
        action,
        resourceType,
        resourceId,
      })
    }
  }

  protected async validateUserAccess(
    userId: string, 
    requiredStatus: string = "approved"
  ): Promise<any> {
    const { data: user, error } = await this.supabase
      .from("users")
      .select("id, email, role, status")
      .eq("id", userId)
      .single()

    if (error || !user) {
      throw new Error("User not found")
    }

    if (user.status !== requiredStatus) {
      throw new Error(`User status must be ${requiredStatus}`)
    }

    return user
  }

  protected async validateSpaceAccess(
    spaceId: string, 
    userId: string, 
    requiredPermission: "read" | "write" | "admin" = "read"
  ): Promise<any> {
    const { data: space, error } = await this.supabase
      .from("spaces")
      .select("*")
      .eq("id", spaceId)
      .is("deleted_at", null)
      .single()

    if (error || !space) {
      throw new Error("Space not found")
    }

    // Check user permissions
    const { data: user } = await this.supabase
      .from("users")
      .select("role, status")
      .eq("id", userId)
      .single()

    if (!user || user.status !== "approved") {
      throw new Error("User not authorized")
    }

    // Admin can access everything
    if (user.role === "admin") {
      return space
    }

    // Personal space: owner only
    if (space.type === "personal") {
      if (space.owner_id !== userId) {
        throw new Error("Access denied to personal space")
      }
    }

    // Common space: check public status
    if (space.type === "common") {
      if (!space.is_public) {
        throw new Error("Access denied to private common space")
      }

      // Write access requires admin for common spaces
      if (requiredPermission === "write" && user.role !== "admin") {
        throw new Error("Write access denied to common space")
      }
    }

    return space
  }

  protected generateId(): string {
    return crypto.randomUUID()
  }

  protected getCurrentTimestamp(): string {
    return new Date().toISOString()
  }
}

export { BaseService }