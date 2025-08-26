import { createClient } from "@/lib/supabase/server"
import { type NextRequest, NextResponse } from "next/server"
import { withAdminAuth } from "@/lib/api/auth-middleware"
import { ApiResponseHandler } from "@/lib/api/response-handler"
import { z } from "zod"
import { UserService } from "@/lib/services/user-service"

const approveUserSchema = z.object({
  userId: z.string().uuid("Invalid user ID format"),
})

export const POST = withAdminAuth(async (request: NextRequest, user: any) => {
  try {
    const body = await request.json()
    const validation = approveUserSchema.safeParse(body)
    
    if (!validation.success) {
      return ApiResponseHandler.validationError(validation.error)
    }
    
    const { userId } = validation.data
    const userService = new UserService()

    await userService.approveUser(userId, user.id, request)

    return ApiResponseHandler.success(
      { userId, status: "approved" },
      "User approved successfully"
    )
  } catch (error) {
    console.error("User approval error:", error)
    return ApiResponseHandler.error("Failed to approve user")
  }
})
