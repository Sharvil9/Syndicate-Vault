import { createClient } from "@/lib/supabase/server"
import { type NextRequest, NextResponse } from "next/server"
import { withAuth } from "@/lib/api/auth-middleware"
import { ApiResponseHandler } from "@/lib/api/response-handler"
import { bulkDeleteFilesSchema } from "@/lib/schemas/api"
import { InputSanitizer } from "@/lib/utils/sanitization"

export const POST = withAuth(async (request: NextRequest, user: any) => {
  try {
    const supabase = createClient()
    const body = await request.json()
    
    // Validate and sanitize input
    const validation = bulkDeleteFilesSchema.safeParse(body)
    if (!validation.success) {
      return ApiResponseHandler.validationError(validation.error)
    }
    
    const { file_ids } = validation.data

    // Get file details for cleanup
    const { data: files } = await supabase
      .from("attachments")
      .select("storage_path")
      .in("id", file_ids)
      .eq("uploaded_by", user.id)

    if (!files || files.length === 0) {
      return ApiResponseHandler.notFound("No files found or access denied")
    }

    // Delete from storage
    const storagePaths = files.map((f) => f.storage_path)
    await supabase.storage.from("vault-files").remove(storagePaths)

    // Delete from database
    const { error: deleteError } = await supabase
      .from("attachments")
      .delete()
      .in("id", file_ids)
      .eq("uploaded_by", user.id)

    if (deleteError) {
      console.error("Database delete error:", deleteError)
      return ApiResponseHandler.error(deleteError.message)
    }

    // Log activity
    await supabase.from("activity_log").insert({
      user_id: user.id,
      action: "bulk_delete",
      resource_type: "files",
      details: { deleted_count: files.length },
    })

    return ApiResponseHandler.success({ deleted_count: files.length }, "Files deleted successfully")
  } catch (error) {
    console.error("Bulk delete error:", error)
    return ApiResponseHandler.error("Internal server error")
  }
})
