import { createClient } from "@/lib/supabase/server"
import { BaseService } from "./base-service"
import { USER_STATUSES, USER_ROLES, type UserRole, type UserStatus } from "@/lib/constants/user"
import { DatabaseError, NotFoundError, ValidationError } from "@/lib/utils/error-handler"
import { updateUserSchema, type UpdateUserInput } from "@/lib/schemas/api"
import { withTransaction } from "@/lib/utils/database-transactions"
import type { NextRequest } from "next/server"

export interface UserStats {
  totalUsers: number
  pendingUsers: number
  approvedUsers: number
  suspendedUsers: number
  adminUsers: number
}

export class UserService extends BaseService {
  async getUserById(userId: string): Promise<any> {
    const { data: user, error } = await this.supabase
      .from("users")
      .select("*")
      .eq("id", userId)
      .single()

    if (error) {
      if (error.code === "PGRST116") {
        throw new NotFoundError("User not found")
      }
      throw new DatabaseError(error.message)
    }

    return user
  }

  async updateUser(
    userId: string, 
    updateData: UpdateUserInput, 
    updatedBy: string,
    request?: NextRequest
  ): Promise<any> {
    const validatedData = updateUserSchema.parse(updateData)

    const { data: user, error } = await this.supabase
      .from("users")
      .update(validatedData)
      .eq("id", userId)
      .select()
      .single()

    if (error) throw new DatabaseError(error.message)

    await this.logActivity(
      updatedBy,
      "user_updated",
      "user",
      userId,
      { 
        updated_fields: Object.keys(validatedData),
        target_user_id: userId 
      },
      request
    )

    return user
  }

  async approveUser(userId: string, approvedBy: string, request?: NextRequest): Promise<void> {
    const { error } = await this.supabase
      .from("users")
      .update({ 
        status: USER_STATUSES.APPROVED,
        approved_at: new Date().toISOString(),
        approved_by: approvedBy 
      })
      .eq("id", userId)

    if (error) throw new DatabaseError(error.message)

    await this.logActivity(
      approvedBy,
      "user_approved",
      "user",
      userId,
      { approved_user_id: userId },
      request
    )
  }

  async suspendUser(userId: string, suspendedBy: string, reason?: string, request?: NextRequest): Promise<void> {
    const { error } = await this.supabase
      .from("users")
      .update({ 
        status: USER_STATUSES.SUSPENDED,
        suspended_at: new Date().toISOString(),
        suspended_by: suspendedBy 
      })
      .eq("id", userId)

    if (error) throw new DatabaseError(error.message)

    await this.logActivity(
      suspendedBy,
      "user_suspended",
      "user",
      userId,
      { suspended_user_id: userId, reason },
      request
    )
  }

  async updateUserRole(
    userId: string, 
    newRole: UserRole, 
    updatedBy: string,
    request?: NextRequest
  ): Promise<void> {
    // Prevent self-demotion
    if (userId === updatedBy && newRole !== USER_ROLES.ADMIN) {
      throw new ValidationError("Cannot demote yourself from admin role")
    }

    const { error } = await this.supabase
      .from("users")
      .update({ role: newRole })
      .eq("id", userId)

    if (error) throw new DatabaseError(error.message)

    await this.logActivity(
      updatedBy,
      "user_role_updated",
      "user",
      userId,
      { 
        target_user_id: userId,
        new_role: newRole 
      },
      request
    )
  }

  async bulkApproveUsers(userIds: string[], approvedBy: string, request?: NextRequest) {
    return withTransaction(async (supabase) => {
      const results = []
      
      for (const userId of userIds) {
        try {
          await this.approveUser(userId, approvedBy, request)
          results.push({ userId, success: true })
        } catch (error) {
          results.push({ 
            userId, 
            success: false, 
            error: error instanceof Error ? error.message : "Unknown error" 
          })
        }
      }

      const successCount = results.filter(r => r.success).length
      
      await this.logActivity(
        approvedBy,
        "bulk_approve_users",
        "user",
        undefined,
        { 
          total_users: userIds.length,
          successful_approvals: successCount,
          failed_approvals: userIds.length - successCount,
          results 
        },
        request
      )

      return { 
        approved_count: successCount,
        failed_count: userIds.length - successCount,
        results 
      }
    })
  }

  async bulkUpdateUserRoles(
    userIds: string[], 
    newRole: UserRole, 
    updatedBy: string,
    request?: NextRequest
  ) {
    return withTransaction(async (supabase) => {
      // Prevent bulk self-demotion
      if (userIds.includes(updatedBy) && newRole !== USER_ROLES.ADMIN) {
        throw new ValidationError("Cannot demote yourself in bulk operation")
      }

      const { error } = await supabase
        .from("users")
        .update({ role: newRole })
        .in("id", userIds)
        .neq("id", updatedBy) // Extra safety check

      if (error) throw new DatabaseError(error.message)

      await this.logActivity(
        updatedBy,
        "bulk_update_user_roles",
        "user",
        undefined,
        { 
          user_ids: userIds,
          new_role: newRole,
          total_users: userIds.length 
        },
        request
      )

      return { updated_count: userIds.length }
    })
  }

  async getUserStats(): Promise<UserStats> {
    const { data: stats, error } = await this.supabase
      .rpc('get_user_stats')

    if (error) throw new DatabaseError(error.message)

    return stats || {
      totalUsers: 0,
      pendingUsers: 0,
      approvedUsers: 0,
      suspendedUsers: 0,
      adminUsers: 0,
    }
  }

  async searchUsers(
    query: string, 
    filters: { role?: UserRole; status?: UserStatus } = {},
    pagination: { limit: number; offset: number } = { limit: 20, offset: 0 }
  ) {
    let dbQuery = this.supabase
      .from("users")
      .select("*", { count: "exact" })

    // Apply search
    if (query) {
      dbQuery = dbQuery.or(`email.ilike.%${query}%,full_name.ilike.%${query}%`)
    }

    // Apply filters
    if (filters.role) {
      dbQuery = dbQuery.eq("role", filters.role)
    }

    if (filters.status) {
      dbQuery = dbQuery.eq("status", filters.status)
    }

    // Apply pagination
    dbQuery = dbQuery
      .range(pagination.offset, pagination.offset + pagination.limit - 1)
      .order("created_at", { ascending: false })

    const { data: users, error, count } = await dbQuery

    if (error) throw new DatabaseError(error.message)

    return {
      users: users || [],
      total: count || 0,
      hasMore: pagination.offset + pagination.limit < (count || 0),
    }
  }
}