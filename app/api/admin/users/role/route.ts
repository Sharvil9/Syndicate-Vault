import { createClient } from "@/lib/supabase/server"
import { type NextRequest, NextResponse } from "next/server"
import { withAdminAuth } from "@/lib/api/auth-middleware"
import { ApiResponseHandler } from "@/lib/api/response-handler"
import { z } from "zod"
import { USER_ROLES } from "@/lib/constants/user"
import { UserService } from "@/lib/services/user-service"

const updateRoleSchema = z.object({
  userId: z.string().uuid("Invalid user ID format"),
  role: z.enum([USER_ROLES.ADMIN, USER_ROLES.MEMBER]),
})

export const POST = withAdminAuth(async (request: NextRequest, user: any) => {
  try {
    const body = await request.json()
    const validation = updateRoleSchema.safeParse(body)
    
    if (!validation.success) {
      return ApiResponseHandler.validationError(validation.error)
    }
    
    const { userId, role } = validation.data
    const userService = new UserService()

    await userService.updateUserRole(userId, role, user.id, request)

    return ApiResponseHandler.success(
      { userId, role },
      "User role updated successfully"
    )
  } catch (error) {
    console.error("Role update error:", error)
    return ApiResponseHandler.error("Failed to update user role")
  }
})
