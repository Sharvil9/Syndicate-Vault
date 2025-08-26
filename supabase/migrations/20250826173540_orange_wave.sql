/*
  # Enhanced Security Policies

  This migration implements comprehensive Row Level Security (RLS) policies
  to prevent unauthorized access and data leakage.

  ## Changes Made

  1. **Enhanced User Policies**
     - Strict profile access control
     - Admin-only user management
     - Prevent privilege escalation

  2. **Improved Space Policies** 
     - Personal space isolation
     - Common space access control
     - Admin oversight capabilities

  3. **Secure Item Policies**
     - Space-based access control
     - Soft delete awareness
     - Proper permission inheritance

  4. **Audit Trail Security**
     - User activity isolation
     - Admin audit access
     - System operation logging

  ## Security Enhancements

  - Prevents unauthorized data access
  - Blocks privilege escalation attempts
  - Ensures data isolation between users
  - Maintains audit trail integrity
*/

-- Drop existing policies to recreate with enhanced security
DROP POLICY IF EXISTS "Users can view their own profile" ON users;
DROP POLICY IF EXISTS "Users can update their own basic info" ON users;
DROP POLICY IF EXISTS "Admins can view all users" ON users;
DROP POLICY IF EXISTS "Admins can update user status and roles" ON users;

-- Enhanced user policies with strict access control
CREATE POLICY "Users can view their own profile" ON users
  FOR SELECT USING (
    auth.uid() = id OR 
    EXISTS (
      SELECT 1 FROM users 
      WHERE id = auth.uid() 
        AND role = 'admin' 
        AND status = 'approved'
    )
  );

CREATE POLICY "Users can update their own basic info only" ON users
  FOR UPDATE USING (auth.uid() = id)
  WITH CHECK (
    auth.uid() = id AND 
    -- Prevent users from changing critical fields
    role = (SELECT role FROM users WHERE id = auth.uid()) AND 
    status = (SELECT status FROM users WHERE id = auth.uid()) AND
    invite_code = (SELECT invite_code FROM users WHERE id = auth.uid())
  );

CREATE POLICY "Admins can view all approved users" ON users
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM users 
      WHERE id = auth.uid() 
        AND role = 'admin' 
        AND status = 'approved'
    )
  );

CREATE POLICY "Admins can update user status and roles" ON users
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM users 
      WHERE id = auth.uid() 
        AND role = 'admin' 
        AND status = 'approved'
    )
  )
  WITH CHECK (
    -- Prevent admins from demoting themselves
    (id != auth.uid() OR role = 'admin') AND
    -- Ensure valid role and status values
    role IN ('admin', 'member') AND
    status IN ('pending', 'approved', 'suspended')
  );

-- Enhanced space policies with proper isolation
DROP POLICY IF EXISTS "Users can view accessible spaces" ON spaces;
DROP POLICY IF EXISTS "Users can create personal spaces" ON spaces;
DROP POLICY IF EXISTS "Users can update their own spaces" ON spaces;
DROP POLICY IF EXISTS "Admins can manage all spaces" ON spaces;

CREATE POLICY "Users can view accessible spaces" ON spaces
  FOR SELECT USING (
    deleted_at IS NULL AND (
      -- Personal spaces: owner only
      (type = 'personal' AND owner_id = auth.uid()) OR
      -- Common spaces: approved users only
      (type = 'common' AND is_public = true AND 
       EXISTS (
         SELECT 1 FROM users 
         WHERE id = auth.uid() 
           AND status = 'approved'
       )) OR
      -- Admin access to all spaces
      EXISTS (
        SELECT 1 FROM users 
        WHERE id = auth.uid() 
          AND role = 'admin' 
          AND status = 'approved'
      )
    )
  );

CREATE POLICY "Approved users can create personal spaces" ON spaces
  FOR INSERT WITH CHECK (
    type = 'personal' AND 
    owner_id = auth.uid() AND
    EXISTS (
      SELECT 1 FROM users 
      WHERE id = auth.uid() 
        AND status = 'approved'
    )
  );

CREATE POLICY "Users can update their own spaces" ON spaces
  FOR UPDATE USING (
    deleted_at IS NULL AND 
    owner_id = auth.uid() AND
    EXISTS (
      SELECT 1 FROM users 
      WHERE id = auth.uid() 
        AND status = 'approved'
    )
  )
  WITH CHECK (
    -- Prevent changing space type or ownership
    type = (SELECT type FROM spaces WHERE id = spaces.id) AND
    owner_id = (SELECT owner_id FROM spaces WHERE id = spaces.id)
  );

CREATE POLICY "Admins can manage all spaces" ON spaces
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM users 
      WHERE id = auth.uid() 
        AND role = 'admin' 
        AND status = 'approved'
    )
  );

-- Enhanced item policies with strict space access control
DROP POLICY IF EXISTS "Users can view items in accessible spaces" ON items;
DROP POLICY IF EXISTS "Users can create items in accessible spaces" ON items;
DROP POLICY IF EXISTS "Users can update their own items" ON items;
DROP POLICY IF EXISTS "Admins can manage all items" ON items;

CREATE POLICY "Users can view items in accessible spaces" ON items
  FOR SELECT USING (
    deleted_at IS NULL AND
    EXISTS (
      SELECT 1 FROM spaces s 
      WHERE s.id = space_id 
        AND s.deleted_at IS NULL 
        AND (
          -- Personal space: owner only
          (s.type = 'personal' AND s.owner_id = auth.uid()) OR
          -- Common space: approved users only
          (s.type = 'common' AND s.is_public = true AND 
           EXISTS (
             SELECT 1 FROM users 
             WHERE id = auth.uid() 
               AND status = 'approved'
           )) OR
          -- Admin access to all
          EXISTS (
            SELECT 1 FROM users 
            WHERE id = auth.uid() 
              AND role = 'admin' 
              AND status = 'approved'
          )
        )
    )
  );

CREATE POLICY "Users can create items in accessible spaces" ON items
  FOR INSERT WITH CHECK (
    created_by = auth.uid() AND
    EXISTS (
      SELECT 1 FROM users 
      WHERE id = auth.uid() 
        AND status = 'approved'
    ) AND
    EXISTS (
      SELECT 1 FROM spaces s 
      WHERE s.id = space_id 
        AND s.deleted_at IS NULL 
        AND (
          -- Personal space: owner can create
          (s.type = 'personal' AND s.owner_id = auth.uid()) OR
          -- Common space: admins can create directly
          (s.type = 'common' AND 
           EXISTS (
             SELECT 1 FROM users 
             WHERE id = auth.uid() 
               AND role = 'admin' 
               AND status = 'approved'
           ))
        )
    )
  );

CREATE POLICY "Users can update their own items" ON items
  FOR UPDATE USING (
    deleted_at IS NULL AND 
    created_by = auth.uid() AND
    EXISTS (
      SELECT 1 FROM users 
      WHERE id = auth.uid() 
        AND status = 'approved'
    )
  );

CREATE POLICY "Admins can manage all items" ON items
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM users 
      WHERE id = auth.uid() 
        AND role = 'admin' 
        AND status = 'approved'
    )
  );

-- Enhanced edit request policies
DROP POLICY IF EXISTS "Users can view edit requests for accessible items" ON edit_requests;
DROP POLICY IF EXISTS "Users can create edit requests for common items" ON edit_requests;
DROP POLICY IF EXISTS "Admins can manage edit requests" ON edit_requests;

CREATE POLICY "Users can view their own edit requests" ON edit_requests
  FOR SELECT USING (
    requested_by = auth.uid() OR
    EXISTS (
      SELECT 1 FROM users 
      WHERE id = auth.uid() 
        AND role = 'admin' 
        AND status = 'approved'
    )
  );

CREATE POLICY "Approved users can create edit requests" ON edit_requests
  FOR INSERT WITH CHECK (
    requested_by = auth.uid() AND
    EXISTS (
      SELECT 1 FROM users 
      WHERE id = auth.uid() 
        AND status = 'approved'
    ) AND
    (
      item_id IS NULL OR
      EXISTS (
        SELECT 1 FROM items i
        JOIN spaces s ON i.space_id = s.id
        WHERE i.id = item_id 
          AND s.type = 'common' 
          AND s.is_public = true
          AND i.deleted_at IS NULL
          AND s.deleted_at IS NULL
      )
    )
  );

CREATE POLICY "Admins can manage edit requests" ON edit_requests
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM users 
      WHERE id = auth.uid() 
        AND role = 'admin' 
        AND status = 'approved'
    )
  );

-- Enhanced activity log policies
DROP POLICY IF EXISTS "Users can view their own activity" ON activity_log;
DROP POLICY IF EXISTS "Admins can view all activity" ON activity_log;
DROP POLICY IF EXISTS "System can log activity" ON activity_log;

CREATE POLICY "Users can view their own activity" ON activity_log
  FOR SELECT USING (
    user_id = auth.uid() AND
    EXISTS (
      SELECT 1 FROM users 
      WHERE id = auth.uid() 
        AND status = 'approved'
    )
  );

CREATE POLICY "Admins can view all activity" ON activity_log
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM users 
      WHERE id = auth.uid() 
        AND role = 'admin' 
        AND status = 'approved'
    )
  );

CREATE POLICY "System can log activity" ON activity_log
  FOR INSERT WITH CHECK (
    -- Ensure user_id matches authenticated user or is system operation
    user_id = auth.uid() OR 
    user_id IS NULL OR
    EXISTS (
      SELECT 1 FROM users 
      WHERE id = auth.uid() 
        AND role = 'admin'
    )
  );

-- Enhanced attachment policies
DROP POLICY IF EXISTS "Users can view attachments for accessible items" ON attachments;
DROP POLICY IF EXISTS "Users can manage attachments for their items" ON attachments;

CREATE POLICY "Users can view attachments for accessible items" ON attachments
  FOR SELECT USING (
    deleted_at IS NULL AND
    EXISTS (
      SELECT 1 FROM items i
      JOIN spaces s ON i.space_id = s.id
      WHERE i.id = item_id 
        AND i.deleted_at IS NULL 
        AND s.deleted_at IS NULL 
        AND (
          -- Personal space: owner only
          (s.type = 'personal' AND s.owner_id = auth.uid()) OR
          -- Common space: approved users only
          (s.type = 'common' AND s.is_public = true AND 
           EXISTS (
             SELECT 1 FROM users 
             WHERE id = auth.uid() 
               AND status = 'approved'
           )) OR
          -- Admin access
          EXISTS (
            SELECT 1 FROM users 
            WHERE id = auth.uid() 
              AND role = 'admin' 
              AND status = 'approved'
          )
        )
    )
  );

CREATE POLICY "Users can manage attachments for accessible items" ON attachments
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM items i 
      JOIN spaces s ON i.space_id = s.id
      WHERE i.id = item_id 
        AND i.deleted_at IS NULL 
        AND s.deleted_at IS NULL
        AND (
          -- Item creator can manage attachments
          i.created_by = auth.uid() OR
          -- Space owner can manage attachments
          s.owner_id = auth.uid() OR
          -- Admin can manage all attachments
          EXISTS (
            SELECT 1 FROM users 
            WHERE id = auth.uid() 
              AND role = 'admin' 
              AND status = 'approved'
          )
        )
    )
  );

-- Create security events table for monitoring
CREATE TABLE IF NOT EXISTS security_events (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  event_type TEXT NOT NULL,
  severity TEXT NOT NULL CHECK (severity IN ('low', 'medium', 'high', 'critical')),
  ip_address INET,
  user_agent TEXT,
  details JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enable RLS on security events
ALTER TABLE security_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can view all security events" ON security_events
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM users 
      WHERE id = auth.uid() 
        AND role = 'admin' 
        AND status = 'approved'
    )
  );

CREATE POLICY "System can log security events" ON security_events
  FOR INSERT WITH CHECK (true);

-- Create indexes for security queries
CREATE INDEX IF NOT EXISTS idx_security_events_user_id ON security_events(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_security_events_type ON security_events(event_type, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_security_events_severity ON security_events(severity, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_security_events_ip ON security_events(ip_address, created_at DESC);

-- Add function to log security events
CREATE OR REPLACE FUNCTION log_security_event(
  p_user_id UUID,
  p_event_type TEXT,
  p_severity TEXT,
  p_ip_address INET,
  p_user_agent TEXT,
  p_details JSONB DEFAULT NULL
)
RETURNS UUID AS $$
DECLARE
  event_id UUID;
BEGIN
  INSERT INTO security_events (
    user_id,
    event_type,
    severity,
    ip_address,
    user_agent,
    details
  ) VALUES (
    p_user_id,
    p_event_type,
    p_severity,
    p_ip_address,
    p_user_agent,
    p_details
  ) RETURNING id INTO event_id;
  
  RETURN event_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;