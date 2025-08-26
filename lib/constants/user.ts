export const USER_ROLES = {
  ADMIN: "admin",
  MEMBER: "member",
} as const

export const USER_STATUSES = {
  PENDING: "pending",
  APPROVED: "approved", 
  SUSPENDED: "suspended",
} as const

export const SPACE_TYPES = {
  COMMON: "common",
  PERSONAL: "personal",
} as const

export const ITEM_TYPES = {
  BOOKMARK: "bookmark",
  NOTE: "note",
  FILE: "file",
  SNIPPET: "snippet",
} as const

export const EDIT_REQUEST_STATUSES = {
  PENDING: "pending",
  APPROVED: "approved",
  REJECTED: "rejected",
} as const

export const AUDIT_ACTIONS = {
  USER_REGISTERED: "user_registered",
  USER_LOGIN: "user_login",
  USER_LOGOUT: "user_logout",
  USER_APPROVED: "user_approved",
  USER_SUSPENDED: "user_suspended",
  SPACE_CREATED: "space_created",
  SPACE_UPDATED: "space_updated",
  SPACE_DELETED: "space_deleted",
  ITEM_CREATED: "item_created",
  ITEM_UPDATED: "item_updated",
  ITEM_DELETED: "item_deleted",
  ITEM_RESTORED: "item_restored",
  FILE_UPLOADED: "file_uploaded",
  EDIT_REQUEST_CREATED: "edit_request_created",
  EDIT_REQUEST_APPROVED: "edit_request_approved",
  EDIT_REQUEST_REJECTED: "edit_request_rejected",
  INVITE_CODE_GENERATED: "invite_code_generated",
  INVITE_CODE_USED: "invite_code_used",
} as const

// Type definitions
export type UserRole = typeof USER_ROLES[keyof typeof USER_ROLES]
export type UserStatus = typeof USER_STATUSES[keyof typeof USER_STATUSES]
export type SpaceType = typeof SPACE_TYPES[keyof typeof SPACE_TYPES]
export type ItemType = typeof ITEM_TYPES[keyof typeof ITEM_TYPES]
export type EditRequestStatus = typeof EDIT_REQUEST_STATUSES[keyof typeof EDIT_REQUEST_STATUSES]
export type AuditAction = typeof AUDIT_ACTIONS[keyof typeof AUDIT_ACTIONS]

// Validation helpers
export function isValidUserRole(role: string): role is UserRole {
  return Object.values(USER_ROLES).includes(role as UserRole)
}

export function isValidUserStatus(status: string): status is UserStatus {
  return Object.values(USER_STATUSES).includes(status as UserStatus)
}

export function isValidSpaceType(type: string): type is SpaceType {
  return Object.values(SPACE_TYPES).includes(type as SpaceType)
}

export function isValidItemType(type: string): type is ItemType {
  return Object.values(ITEM_TYPES).includes(type as ItemType)
}