-- ============================================================
-- ChaNaKu Admin Setup SQL v2
-- Run this in Supabase → SQL Editor
-- Drops ALL existing policies first, then creates clean ones
-- ============================================================

-- Drop ALL policies on all 3 tables (regardless of name)
DO $$
DECLARE pol RECORD;
BEGIN
  FOR pol IN SELECT policyname FROM pg_policies WHERE tablename = 'profiles' LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON profiles', pol.policyname);
  END LOOP;
  FOR pol IN SELECT policyname FROM pg_policies WHERE tablename = 'giveaways' LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON giveaways', pol.policyname);
  END LOOP;
  FOR pol IN SELECT policyname FROM pg_policies WHERE tablename = 'giveaway_entries' LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON giveaway_entries', pol.policyname);
  END LOOP;
END $$;

-- ── profiles ─────────────────────────────────────────────────
CREATE POLICY "select_own_or_admin" ON profiles FOR SELECT TO authenticated
  USING (
    auth.uid() = id
    OR (auth.jwt() ->> 'email') = 'chanakupubgm1@gmail.com'
  );

CREATE POLICY "update_own_or_admin" ON profiles FOR UPDATE TO authenticated
  USING (
    auth.uid() = id
    OR (auth.jwt() ->> 'email') = 'chanakupubgm1@gmail.com'
  )
  WITH CHECK (
    auth.uid() = id
    OR (auth.jwt() ->> 'email') = 'chanakupubgm1@gmail.com'
  );

CREATE POLICY "insert_own" ON profiles FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = id);

-- ── giveaways ─────────────────────────────────────────────────
CREATE POLICY "select_all_auth" ON giveaways FOR SELECT TO authenticated
  USING (true);

CREATE POLICY "insert_own" ON giveaways FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = creator_id);

CREATE POLICY "update_own_or_admin" ON giveaways FOR UPDATE TO authenticated
  USING (
    auth.uid() = creator_id
    OR (auth.jwt() ->> 'email') = 'chanakupubgm1@gmail.com'
  )
  WITH CHECK (
    auth.uid() = creator_id
    OR (auth.jwt() ->> 'email') = 'chanakupubgm1@gmail.com'
  );

CREATE POLICY "delete_own_or_admin" ON giveaways FOR DELETE TO authenticated
  USING (
    auth.uid() = creator_id
    OR (auth.jwt() ->> 'email') = 'chanakupubgm1@gmail.com'
  );

-- ── giveaway_entries ──────────────────────────────────────────
CREATE POLICY "select_all_auth" ON giveaway_entries FOR SELECT TO authenticated
  USING (true);

CREATE POLICY "insert_own" ON giveaway_entries FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "delete_own_or_admin" ON giveaway_entries FOR DELETE TO authenticated
  USING (
    auth.uid() = user_id
    OR (auth.jwt() ->> 'email') = 'chanakupubgm1@gmail.com'
  );
