-- ============================================================
-- ChaNaKu Admin Setup SQL
-- Run this ONCE in Supabase → SQL Editor
-- ============================================================

-- 1. profiles table: admin can read & update ALL rows
-- (drop old policies first to avoid conflicts)

DROP POLICY IF EXISTS "Admin can read all profiles" ON profiles;
DROP POLICY IF EXISTS "Admin can update all profiles" ON profiles;
DROP POLICY IF EXISTS "Users can read own profile" ON profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON profiles;
DROP POLICY IF EXISTS "Public profiles are viewable by everyone" ON profiles;
DROP POLICY IF EXISTS "Users can insert own profile" ON profiles;

-- Users read own profile
CREATE POLICY "Users can read own profile"
  ON profiles FOR SELECT
  TO authenticated
  USING (auth.uid() = id OR auth.email() = 'chanakupubgm1@gmail.com');

-- Users update own profile
CREATE POLICY "Users can update own profile"
  ON profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = id OR auth.email() = 'chanakupubgm1@gmail.com')
  WITH CHECK (auth.uid() = id OR auth.email() = 'chanakupubgm1@gmail.com');

-- Users insert own profile (for new signups)
CREATE POLICY "Users can insert own profile"
  ON profiles FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = id);

-- ============================================================
-- 2. giveaways table: admin can read & manage ALL rows
-- ============================================================

DROP POLICY IF EXISTS "Admin can read all giveaways" ON giveaways;
DROP POLICY IF EXISTS "Admin can update all giveaways" ON giveaways;
DROP POLICY IF EXISTS "Admin can delete all giveaways" ON giveaways;

CREATE POLICY "Admin can read all giveaways"
  ON giveaways FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Admin can update all giveaways"
  ON giveaways FOR UPDATE
  TO authenticated
  USING (auth.email() = 'chanakupubgm1@gmail.com' OR auth.uid() = creator_id)
  WITH CHECK (auth.email() = 'chanakupubgm1@gmail.com' OR auth.uid() = creator_id);

CREATE POLICY "Admin can delete all giveaways"
  ON giveaways FOR DELETE
  TO authenticated
  USING (auth.email() = 'chanakupubgm1@gmail.com' OR auth.uid() = creator_id);

-- ============================================================
-- 3. giveaway_entries table: admin can read & delete ALL rows
-- ============================================================

DROP POLICY IF EXISTS "Admin can read all entries" ON giveaway_entries;
DROP POLICY IF EXISTS "Admin can delete all entries" ON giveaway_entries;

CREATE POLICY "Admin can read all entries"
  ON giveaway_entries FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Admin can delete all entries"
  ON giveaway_entries FOR DELETE
  TO authenticated
  USING (auth.email() = 'chanakupubgm1@gmail.com' OR auth.uid() = user_id);
