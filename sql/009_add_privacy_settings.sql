-- Add privacy settings fields to profiles table
-- Migration: 009_add_privacy_settings.sql

-- Add privacy columns to profiles table
ALTER TABLE profiles 
ADD COLUMN IF NOT EXISTS is_private BOOLEAN DEFAULT FALSE,
ADD COLUMN IF NOT EXISTS allow_messages BOOLEAN DEFAULT TRUE,
ADD COLUMN IF NOT EXISTS online_status VARCHAR(20) DEFAULT 'online';

-- Add constraint for online_status values
ALTER TABLE profiles 
ADD CONSTRAINT IF NOT EXISTS check_online_status 
CHECK (online_status IN ('online', 'away', 'busy', 'offline'));

-- Create index for better performance on privacy queries
CREATE INDEX IF NOT EXISTS idx_profiles_online_status ON profiles(online_status);
CREATE INDEX IF NOT EXISTS idx_profiles_is_private ON profiles(is_private);
CREATE INDEX IF NOT EXISTS idx_profiles_allow_messages ON profiles(allow_messages);

-- Add RLS policies for privacy fields (if RLS is enabled)
-- Allow users to read their own privacy settings
CREATE POLICY IF NOT EXISTS "Users can view own privacy settings" ON profiles
FOR SELECT USING (auth.uid()::text = id);

-- Allow users to update their own privacy settings
CREATE POLICY IF NOT EXISTS "Users can update own privacy settings" ON profiles
FOR UPDATE USING (auth.uid()::text = id);

-- Grant necessary permissions
GRANT SELECT, UPDATE ON profiles TO authenticated;

COMMENT ON COLUMN profiles.is_private IS 'Whether the profile is private (only followers can see)';
COMMENT ON COLUMN profiles.allow_messages IS 'Whether the profile allows direct messages from anyone';
COMMENT ON COLUMN profiles.online_status IS 'Current online status: online, away, busy, offline';
