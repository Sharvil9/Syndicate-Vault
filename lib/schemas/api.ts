import { z } from "zod"
import { USER_ROLES, USER_STATUSES, SPACE_TYPES, ITEM_TYPES, EDIT_REQUEST_STATUSES } from "@/lib/constants/user"

// Base schemas
export const uuidSchema = z.string().uuid("Invalid UUID format")
export const emailSchema = z.string().email("Invalid email format")
export const urlSchema = z.string().url("Invalid URL format")

// User schemas
export const createUserSchema = z.object({
  email: emailSchema,
  full_name: z.string().min(1, "Full name is required").max(100, "Full name too long"),
  role: z.enum([USER_ROLES.ADMIN, USER_ROLES.MEMBER]).default(USER_ROLES.MEMBER),
  status: z.enum([USER_STATUSES.PENDING, USER_STATUSES.APPROVED, USER_STATUSES.SUSPENDED]).default(USER_STATUSES.PENDING),
})

export const updateUserSchema = z.object({
  full_name: z.string().min(1).max(100).optional(),
  avatar_url: z.string().url().optional(),
  role: z.enum([USER_ROLES.ADMIN, USER_ROLES.MEMBER]).optional(),
  status: z.enum([USER_STATUSES.PENDING, USER_STATUSES.APPROVED, USER_STATUSES.SUSPENDED]).optional(),
})

// Space schemas
export const createSpaceSchema = z.object({
  name: z.string().min(1, "Space name is required").max(100, "Space name too long"),
  description: z.string().max(500, "Description too long").optional(),
  type: z.enum([SPACE_TYPES.COMMON, SPACE_TYPES.PERSONAL]),
  is_public: z.boolean().default(false),
})

export const updateSpaceSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  description: z.string().max(500).optional(),
  is_public: z.boolean().optional(),
})

// Item schemas
export const createItemSchema = z.object({
  title: z.string().min(1, "Title is required").max(200, "Title too long"),
  content: z.string().max(50000, "Content too long").optional(),
  url: urlSchema.optional(),
  excerpt: z.string().max(500, "Excerpt too long").optional(),
  type: z.enum([ITEM_TYPES.BOOKMARK, ITEM_TYPES.NOTE, ITEM_TYPES.FILE, ITEM_TYPES.SNIPPET]),
  tags: z.array(z.string().max(50)).max(20, "Too many tags"),
  category_id: uuidSchema.optional(),
  space_id: uuidSchema,
  html_snapshot: z.string().max(1000000, "HTML snapshot too large").optional(),
  is_favorite: z.boolean().default(false),
})

export const updateItemSchema = z.object({
  title: z.string().min(1).max(200).optional(),
  content: z.string().max(50000).optional(),
  url: urlSchema.optional(),
  excerpt: z.string().max(500).optional(),
  tags: z.array(z.string().max(50)).max(20).optional(),
  category_id: uuidSchema.nullable().optional(),
  is_favorite: z.boolean().optional(),
})

// Category schemas
export const createCategorySchema = z.object({
  name: z.string().min(1, "Category name is required").max(50, "Category name too long"),
  description: z.string().max(200, "Description too long").optional(),
  icon: z.string().max(10, "Icon too long").default("📁"),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/, "Invalid color format").default("#6366f1"),
  space_id: uuidSchema,
})

export const updateCategorySchema = z.object({
  name: z.string().min(1).max(50).optional(),
  description: z.string().max(200).optional(),
  icon: z.string().max(10).optional(),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
})

// Search and filter schemas
export const searchSchema = z.object({
  query: z.string().max(200, "Search query too long").optional(),
  type: z.enum([ITEM_TYPES.BOOKMARK, ITEM_TYPES.NOTE, ITEM_TYPES.FILE, ITEM_TYPES.SNIPPET]).optional(),
  space_id: uuidSchema.optional(),
  category_id: uuidSchema.optional(),
  tags: z.array(z.string().max(50)).max(20).optional(),
  date_from: z.string().datetime().optional(),
  date_to: z.string().datetime().optional(),
  is_favorite: z.boolean().optional(),
  sort_by: z.enum(["created_at", "updated_at", "title", "relevance"]).default("created_at"),
  sort_order: z.enum(["asc", "desc"]).default("desc"),
  limit: z.number().min(1).max(100).default(20),
  offset: z.number().min(0).default(0),
})

// Pagination schema
export const paginationSchema = z.object({
  limit: z.number().min(1).max(100).default(20),
  offset: z.number().min(0).default(0),
})

// Bulk operation schemas
export const bulkOperationSchema = z.object({
  userIds: z.array(uuidSchema).min(1, "At least one user ID required").max(100, "Too many users selected"),
  action: z.enum(["approve", "suspend", "delete", "make_admin", "make_member"]),
})

export const bulkItemOperationSchema = z.object({
  itemIds: z.array(uuidSchema).min(1, "At least one item ID required").max(100, "Too many items selected"),
  action: z.enum(["delete", "restore", "move", "favorite", "unfavorite"]),
  target_space_id: uuidSchema.optional(), // For move operations
})

// File upload schema
export const fileUploadSchema = z.object({
  item_id: uuidSchema.optional(),
  space_id: uuidSchema.optional(),
  filename: z.string().min(1, "Filename is required").max(255, "Filename too long"),
  mime_type: z.string().min(1, "MIME type is required"),
  file_size: z.number().min(1, "File size must be positive").max(100 * 1024 * 1024, "File too large"), // 100MB max
})

// Bulk delete schema for files
export const bulkDeleteFilesSchema = z.object({
  file_ids: z.array(uuidSchema).min(1, "At least one file ID required").max(100, "Too many files selected"),
})

// Edit request schemas
export const createEditRequestSchema = z.object({
  item_id: uuidSchema.optional(),
  title: z.string().max(200).optional(),
  content: z.string().max(50000).optional(),
  tags: z.array(z.string().max(50)).max(20).optional(),
  reason: z.string().max(500, "Reason too long").optional(),
})

export const reviewEditRequestSchema = z.object({
  status: z.enum([EDIT_REQUEST_STATUSES.APPROVED, EDIT_REQUEST_STATUSES.REJECTED]),
  review_notes: z.string().max(500, "Review notes too long").optional(),
})

// Invite code schemas
export const createInviteSchema = z.object({
  max_uses: z.number().min(1, "Max uses must be at least 1").max(100, "Max uses too high"),
  expires_in_days: z.number().min(1, "Must expire in at least 1 day").max(365, "Cannot expire more than 1 year"),
})

// Export schemas
export const exportSchema = z.object({
  format: z.enum(["json", "csv", "markdown"]).default("json"),
  space_ids: z.array(uuidSchema).optional(),
  include_attachments: z.boolean().default(false),
  date_from: z.string().datetime().optional(),
  date_to: z.string().datetime().optional(),
})

// Activity log schema
export const activityLogSchema = z.object({
  action: z.string().min(1, "Action is required").max(50, "Action too long"),
  resource_type: z.string().min(1, "Resource type is required").max(50, "Resource type too long"),
  resource_id: uuidSchema.optional(),
  details: z.record(z.any()).optional(),
})

// Type exports
export type CreateUserInput = z.infer<typeof createUserSchema>
export type UpdateUserInput = z.infer<typeof updateUserSchema>
export type CreateSpaceInput = z.infer<typeof createSpaceSchema>
export type UpdateSpaceInput = z.infer<typeof updateSpaceSchema>
export type CreateItemInput = z.infer<typeof createItemSchema>
export type UpdateItemInput = z.infer<typeof updateItemSchema>
export type CreateCategoryInput = z.infer<typeof createCategorySchema>
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>
export type SearchInput = z.infer<typeof searchSchema>
export type BulkOperationInput = z.infer<typeof bulkOperationSchema>
export type FileUploadInput = z.infer<typeof fileUploadSchema>
export type BulkDeleteFilesInput = z.infer<typeof bulkDeleteFilesSchema>
export type CreateEditRequestInput = z.infer<typeof createEditRequestSchema>
export type ReviewEditRequestInput = z.infer<typeof reviewEditRequestSchema>
export type CreateInviteInput = z.infer<typeof createInviteSchema>
export type ExportInput = z.infer<typeof exportSchema>