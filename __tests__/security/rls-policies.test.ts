import { describe, it, expect, beforeAll, afterAll, beforeEach } from "@jest/globals"
import { createClient } from "@supabase/supabase-js"

/**
 * Integration tests for Row Level Security (RLS) policies
 * These tests verify that database policies correctly enforce access control
 */
describe("RLS Policy Security Tests", () => {
  let adminClient: any
  let user1Client: any
  let user2Client: any
  let testUsers: any[] = []
  let testSpaces: any[] = []
  let testItems: any[] = []

  beforeAll(async () => {
    // Create admin client with service role
    adminClient = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    )

    // Create test users
    const { data: user1Auth } = await adminClient.auth.admin.createUser({
      email: "user1@test.com",
      password: "TestPassword123!",
      email_confirm: true,
    })

    const { data: user2Auth } = await adminClient.auth.admin.createUser({
      email: "user2@test.com",
      password: "TestPassword123!",
      email_confirm: true,
    })

    testUsers = [user1Auth.user, user2Auth.user]

    // Create user clients
    user1Client = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    )

    user2Client = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    )

    // Sign in users
    await user1Client.auth.signInWithPassword({
      email: "user1@test.com",
      password: "TestPassword123!",
    })

    await user2Client.auth.signInWithPassword({
      email: "user2@test.com",
      password: "TestPassword123!",
    })

    // Approve users
    await adminClient
      .from("users")
      .update({ status: "approved" })
      .in("id", testUsers.map(u => u.id))
  })

  afterAll(async () => {
    // Cleanup test data
    if (testItems.length > 0) {
      await adminClient.from("items").delete().in("id", testItems.map(i => i.id))
    }
    if (testSpaces.length > 0) {
      await adminClient.from("spaces").delete().in("id", testSpaces.map(s => s.id))
    }
    if (testUsers.length > 0) {
      await Promise.all(testUsers.map(user => 
        adminClient.auth.admin.deleteUser(user.id)
      ))
    }
  })

  beforeEach(() => {
    testItems = []
    testSpaces = []
  })

  describe("User Profile Access Control", () => {
    it("should allow users to view their own profile", async () => {
      const { data, error } = await user1Client
        .from("users")
        .select("*")
        .eq("id", testUsers[0].id)
        .single()

      expect(error).toBeNull()
      expect(data).toBeTruthy()
      expect(data.id).toBe(testUsers[0].id)
    })

    it("should prevent users from viewing other users' profiles", async () => {
      const { data, error } = await user1Client
        .from("users")
        .select("*")
        .eq("id", testUsers[1].id)
        .single()

      // Should return no data due to RLS policy
      expect(data).toBeNull()
      expect(error).toBeTruthy()
    })

    it("should prevent users from updating other users' profiles", async () => {
      const { error } = await user1Client
        .from("users")
        .update({ full_name: "Hacked Name" })
        .eq("id", testUsers[1].id)

      expect(error).toBeTruthy()
    })

    it("should prevent users from escalating their own privileges", async () => {
      const { error } = await user1Client
        .from("users")
        .update({ role: "admin" })
        .eq("id", testUsers[0].id)

      expect(error).toBeTruthy()
    })
  })

  describe("Space Access Control", () => {
    it("should allow users to create personal spaces", async () => {
      const { data: space, error } = await user1Client
        .from("spaces")
        .insert({
          name: "Test Personal Space",
          type: "personal",
          owner_id: testUsers[0].id,
        })
        .select()
        .single()

      expect(error).toBeNull()
      expect(space).toBeTruthy()
      testSpaces.push(space)
    })

    it("should prevent users from creating spaces for other users", async () => {
      const { error } = await user1Client
        .from("spaces")
        .insert({
          name: "Malicious Space",
          type: "personal",
          owner_id: testUsers[1].id, // Different user
        })

      expect(error).toBeTruthy()
    })

    it("should allow access to public common spaces", async () => {
      // Create common space as admin
      const { data: commonSpace } = await adminClient
        .from("spaces")
        .insert({
          name: "Public Common Space",
          type: "common",
          owner_id: testUsers[0].id,
          is_public: true,
        })
        .select()
        .single()

      testSpaces.push(commonSpace)

      // Both users should be able to view it
      const { data: user1View, error: user1Error } = await user1Client
        .from("spaces")
        .select("*")
        .eq("id", commonSpace.id)
        .single()

      const { data: user2View, error: user2Error } = await user2Client
        .from("spaces")
        .select("*")
        .eq("id", commonSpace.id)
        .single()

      expect(user1Error).toBeNull()
      expect(user2Error).toBeNull()
      expect(user1View).toBeTruthy()
      expect(user2View).toBeTruthy()
    })

    it("should prevent access to private personal spaces", async () => {
      // Create personal space for user1
      const { data: personalSpace } = await user1Client
        .from("spaces")
        .insert({
          name: "Private Personal Space",
          type: "personal",
          owner_id: testUsers[0].id,
        })
        .select()
        .single()

      testSpaces.push(personalSpace)

      // User2 should not be able to view it
      const { data, error } = await user2Client
        .from("spaces")
        .select("*")
        .eq("id", personalSpace.id)
        .single()

      expect(data).toBeNull()
      expect(error).toBeTruthy()
    })
  })

  describe("Item Access Control", () => {
    it("should allow users to create items in their personal spaces", async () => {
      // Create personal space first
      const { data: space } = await user1Client
        .from("spaces")
        .insert({
          name: "Test Space for Items",
          type: "personal",
          owner_id: testUsers[0].id,
        })
        .select()
        .single()

      testSpaces.push(space)

      // Create item in personal space
      const { data: item, error } = await user1Client
        .from("items")
        .insert({
          title: "Test Item",
          content: "Test content",
          type: "note",
          space_id: space.id,
          created_by: testUsers[0].id,
        })
        .select()
        .single()

      expect(error).toBeNull()
      expect(item).toBeTruthy()
      testItems.push(item)
    })

    it("should prevent users from creating items in other users' personal spaces", async () => {
      // Create personal space for user1
      const { data: space } = await user1Client
        .from("spaces")
        .insert({
          name: "User1 Private Space",
          type: "personal",
          owner_id: testUsers[0].id,
        })
        .select()
        .single()

      testSpaces.push(space)

      // User2 tries to create item in user1's space
      const { error } = await user2Client
        .from("items")
        .insert({
          title: "Malicious Item",
          content: "Should not be allowed",
          type: "note",
          space_id: space.id,
          created_by: testUsers[1].id,
        })

      expect(error).toBeTruthy()
    })

    it("should allow users to view items in public common spaces", async () => {
      // Create common space and item as admin
      const { data: commonSpace } = await adminClient
        .from("spaces")
        .insert({
          name: "Public Knowledge Base",
          type: "common",
          owner_id: testUsers[0].id,
          is_public: true,
        })
        .select()
        .single()

      testSpaces.push(commonSpace)

      const { data: item } = await adminClient
        .from("items")
        .insert({
          title: "Public Item",
          content: "Public content",
          type: "note",
          space_id: commonSpace.id,
          created_by: testUsers[0].id,
        })
        .select()
        .single()

      testItems.push(item)

      // Both users should be able to view the item
      const { data: user1View, error: user1Error } = await user1Client
        .from("items")
        .select("*")
        .eq("id", item.id)
        .single()

      const { data: user2View, error: user2Error } = await user2Client
        .from("items")
        .select("*")
        .eq("id", item.id)
        .single()

      expect(user1Error).toBeNull()
      expect(user2Error).toBeNull()
      expect(user1View).toBeTruthy()
      expect(user2View).toBeTruthy()
    })

    it("should prevent users from viewing soft-deleted items", async () => {
      // Create space and item
      const { data: space } = await user1Client
        .from("spaces")
        .insert({
          name: "Test Space",
          type: "personal",
          owner_id: testUsers[0].id,
        })
        .select()
        .single()

      testSpaces.push(space)

      const { data: item } = await user1Client
        .from("items")
        .insert({
          title: "Item to Delete",
          content: "Will be soft deleted",
          type: "note",
          space_id: space.id,
          created_by: testUsers[0].id,
        })
        .select()
        .single()

      testItems.push(item)

      // Soft delete the item
      await adminClient
        .from("items")
        .update({ deleted_at: new Date().toISOString() })
        .eq("id", item.id)

      // User should not be able to view deleted item
      const { data, error } = await user1Client
        .from("items")
        .select("*")
        .eq("id", item.id)
        .single()

      expect(data).toBeNull()
      expect(error).toBeTruthy()
    })
  })

  describe("Activity Log Access Control", () => {
    it("should allow users to view their own activity", async () => {
      // Create activity log entry
      await adminClient
        .from("activity_log")
        .insert({
          user_id: testUsers[0].id,
          action: "test_action",
          resource_type: "test",
          resource_id: "test-123",
        })

      const { data, error } = await user1Client
        .from("activity_log")
        .select("*")
        .eq("user_id", testUsers[0].id)

      expect(error).toBeNull()
      expect(data).toBeTruthy()
      expect(data.length).toBeGreaterThan(0)
    })

    it("should prevent users from viewing other users' activity", async () => {
      // Create activity log entry for user2
      await adminClient
        .from("activity_log")
        .insert({
          user_id: testUsers[1].id,
          action: "private_action",
          resource_type: "test",
          resource_id: "test-456",
        })

      // User1 tries to view user2's activity
      const { data, error } = await user1Client
        .from("activity_log")
        .select("*")
        .eq("user_id", testUsers[1].id)

      // Should return empty array due to RLS
      expect(error).toBeNull()
      expect(data).toEqual([])
    })
  })

  describe("Edit Request Access Control", () => {
    it("should allow users to create edit requests for common space items", async () => {
      // Create common space and item
      const { data: commonSpace } = await adminClient
        .from("spaces")
        .insert({
          name: "Common Edit Space",
          type: "common",
          owner_id: testUsers[0].id,
          is_public: true,
        })
        .select()
        .single()

      testSpaces.push(commonSpace)

      const { data: item } = await adminClient
        .from("items")
        .insert({
          title: "Item to Edit",
          content: "Original content",
          type: "note",
          space_id: commonSpace.id,
          created_by: testUsers[0].id,
        })
        .select()
        .single()

      testItems.push(item)

      // User2 creates edit request
      const { data: editRequest, error } = await user2Client
        .from("edit_requests")
        .insert({
          item_id: item.id,
          requested_by: testUsers[1].id,
          title: "Updated Title",
          content: "Updated content",
          reason: "Improving the content",
        })
        .select()
        .single()

      expect(error).toBeNull()
      expect(editRequest).toBeTruthy()
    })

    it("should prevent users from creating edit requests for personal space items", async () => {
      // Create personal space and item for user1
      const { data: personalSpace } = await user1Client
        .from("spaces")
        .insert({
          name: "Private Space",
          type: "personal",
          owner_id: testUsers[0].id,
        })
        .select()
        .single()

      testSpaces.push(personalSpace)

      const { data: item } = await user1Client
        .from("items")
        .insert({
          title: "Private Item",
          content: "Private content",
          type: "note",
          space_id: personalSpace.id,
          created_by: testUsers[0].id,
        })
        .select()
        .single()

      testItems.push(item)

      // User2 tries to create edit request for private item
      const { error } = await user2Client
        .from("edit_requests")
        .insert({
          item_id: item.id,
          requested_by: testUsers[1].id,
          title: "Malicious Edit",
          content: "Should not work",
          reason: "Unauthorized edit attempt",
        })

      expect(error).toBeTruthy()
    })
  })

  describe("Attachment Access Control", () => {
    it("should allow users to view attachments for accessible items", async () => {
      // Create space and item
      const { data: space } = await user1Client
        .from("spaces")
        .insert({
          name: "Space with Attachments",
          type: "personal",
          owner_id: testUsers[0].id,
        })
        .select()
        .single()

      testSpaces.push(space)

      const { data: item } = await user1Client
        .from("items")
        .insert({
          title: "Item with Attachment",
          type: "file",
          space_id: space.id,
          created_by: testUsers[0].id,
        })
        .select()
        .single()

      testItems.push(item)

      // Create attachment
      const { data: attachment, error: attachError } = await adminClient
        .from("attachments")
        .insert({
          item_id: item.id,
          filename: "test-file.pdf",
          original_filename: "test-file.pdf",
          mime_type: "application/pdf",
          file_size: 1024,
          storage_path: "uploads/test/test-file.pdf",
          uploaded_by: testUsers[0].id,
        })
        .select()
        .single()

      expect(attachError).toBeNull()

      // User1 should be able to view their attachment
      const { data: viewAttachment, error: viewError } = await user1Client
        .from("attachments")
        .select("*")
        .eq("id", attachment.id)
        .single()

      expect(viewError).toBeNull()
      expect(viewAttachment).toBeTruthy()
    })

    it("should prevent users from viewing attachments for inaccessible items", async () => {
      // Create private space and item for user1
      const { data: space } = await user1Client
        .from("spaces")
        .insert({
          name: "Private Attachment Space",
          type: "personal",
          owner_id: testUsers[0].id,
        })
        .select()
        .single()

      testSpaces.push(space)

      const { data: item } = await user1Client
        .from("items")
        .insert({
          title: "Private Item with Attachment",
          type: "file",
          space_id: space.id,
          created_by: testUsers[0].id,
        })
        .select()
        .single()

      testItems.push(item)

      // Create attachment
      const { data: attachment } = await adminClient
        .from("attachments")
        .insert({
          item_id: item.id,
          filename: "private-file.pdf",
          original_filename: "private-file.pdf",
          mime_type: "application/pdf",
          file_size: 1024,
          storage_path: "uploads/test/private-file.pdf",
          uploaded_by: testUsers[0].id,
        })
        .select()
        .single()

      // User2 should not be able to view user1's attachment
      const { data, error } = await user2Client
        .from("attachments")
        .select("*")
        .eq("id", attachment.id)
        .single()

      expect(data).toBeNull()
      expect(error).toBeTruthy()
    })
  })

  describe("Admin Access Control", () => {
    it("should allow admin to view all users", async () => {
      // Make user1 an admin
      await adminClient
        .from("users")
        .update({ role: "admin" })
        .eq("id", testUsers[0].id)

      // Admin should be able to view all users
      const { data, error } = await user1Client
        .from("users")
        .select("*")

      expect(error).toBeNull()
      expect(data).toBeTruthy()
      expect(data.length).toBeGreaterThanOrEqual(2)
    })

    it("should allow admin to manage user roles and status", async () => {
      // Ensure user1 is admin
      await adminClient
        .from("users")
        .update({ role: "admin" })
        .eq("id", testUsers[0].id)

      // Admin updates user2's status
      const { error } = await user1Client
        .from("users")
        .update({ status: "suspended" })
        .eq("id", testUsers[1].id)

      expect(error).toBeNull()

      // Verify the update
      const { data: updatedUser } = await adminClient
        .from("users")
        .select("status")
        .eq("id", testUsers[1].id)
        .single()

      expect(updatedUser.status).toBe("suspended")

      // Restore user2's status for other tests
      await adminClient
        .from("users")
        .update({ status: "approved" })
        .eq("id", testUsers[1].id)
    })

    it("should prevent admin from demoting themselves", async () => {
      // Ensure user1 is admin
      await adminClient
        .from("users")
        .update({ role: "admin" })
        .eq("id", testUsers[0].id)

      // Admin tries to demote themselves
      const { error } = await user1Client
        .from("users")
        .update({ role: "member" })
        .eq("id", testUsers[0].id)

      // This should be prevented by RLS policy
      expect(error).toBeTruthy()
    })
  })

  describe("Suspended User Access", () => {
    it("should prevent suspended users from accessing data", async () => {
      // Suspend user2
      await adminClient
        .from("users")
        .update({ status: "suspended" })
        .eq("id", testUsers[1].id)

      // Create new client session for suspended user
      const suspendedClient = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
      )

      await suspendedClient.auth.signInWithPassword({
        email: "user2@test.com",
        password: "TestPassword123!",
      })

      // Suspended user should not be able to access spaces
      const { data, error } = await suspendedClient
        .from("spaces")
        .select("*")

      // Should return empty due to RLS checking user status
      expect(data).toEqual([])

      // Restore user2's status
      await adminClient
        .from("users")
        .update({ status: "approved" })
        .eq("id", testUsers[1].id)
    })
  })

  describe("Invite Code Security", () => {
    it("should prevent unauthorized invite code creation", async () => {
      // Regular user tries to create invite code
      const { error } = await user2Client
        .from("invite_codes")
        .insert({
          code: "UNAUTHORIZED2024",
          max_uses: 5,
          expires_at: new Date(Date.now() + 86400000).toISOString(),
        })

      expect(error).toBeTruthy()
    })

    it("should allow admin to create invite codes", async () => {
      // Ensure user1 is admin
      await adminClient
        .from("users")
        .update({ role: "admin" })
        .eq("id", testUsers[0].id)

      // Admin creates invite code
      const { data: invite, error } = await user1Client
        .from("invite_codes")
        .insert({
          code: "ADMIN2024",
          created_by: testUsers[0].id,
          max_uses: 3,
          expires_at: new Date(Date.now() + 86400000).toISOString(),
        })
        .select()
        .single()

      expect(error).toBeNull()
      expect(invite).toBeTruthy()

      // Cleanup
      await adminClient
        .from("invite_codes")
        .delete()
        .eq("id", invite.id)
    })
  })
})