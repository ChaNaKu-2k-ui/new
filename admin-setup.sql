-- ============================================================
-- ChaNaKu Admin Setup SQL v3 - FINAL
-- Run once in Supabase → SQL Editor
-- Fixes: RLS policies + grants + signup trigger + user backfill
-- ============================================================

-- 1. Grant table-level permissions to authenticated role
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.giveaways TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.giveaway_entries TO authenticated;

-- 2. Drop ALL existing RLS policies (whatever name they have)
DO $$
DECLARE pol RECORD;
BEGIN
  FOR pol IN SELECT policyname FROM pg_policies WHERE tablename = 'profiles' AND schemaname = 'public' LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.profiles', pol.policyname);
  END LOOP;
  FOR pol IN SELECT policyname FROM pg_policies WHERE tablename = 'giveaways' AND schemaname = 'public' LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.giveaways', pol.policyname);
  END LOOP;
  FOR pol IN SELECT policyname FROM pg_policies WHERE tablename = 'giveaway_entries' AND schemaname = 'public' LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.giveaway_entries', pol.policyname);
  END LOOP;
END $$;

-- 3. Make sure RLS is enabled on all tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.giveaways ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.giveaway_entries ENABLE ROW LEVEL SECURITY;

-- 4. Create clean RLS policies

-- profiles
CREATE POLICY "profiles_select" ON public.profiles FOR SELECT TO authenticated
  USING (auth.uid() = id OR (auth.jwt() ->> 'email') = 'chanakupubgm1@gmail.com');

CREATE POLICY "profiles_insert" ON public.profiles FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = id);

CREATE POLICY "profiles_update" ON public.profiles FOR UPDATE TO authenticated
  USING (auth.uid() = id OR (auth.jwt() ->> 'email') = 'chanakupubgm1@gmail.com')
  WITH CHECK (auth.uid() = id OR (auth.jwt() ->> 'email') = 'chanakupubgm1@gmail.com');

-- giveaways
CREATE POLICY "giveaways_select" ON public.giveaways FOR SELECT TO authenticated
  USING (true);

CREATE POLICY "giveaways_insert" ON public.giveaways FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = creator_id);

CREATE POLICY "giveaways_update" ON public.giveaways FOR UPDATE TO authenticated
  USING (auth.uid() = creator_id OR (auth.jwt() ->> 'email') = 'chanakupubgm1@gmail.com')
  WITH CHECK (auth.uid() = creator_id OR (auth.jwt() ->> 'email') = 'chanakupubgm1@gmail.com');

CREATE POLICY "giveaways_delete" ON public.giveaways FOR DELETE TO authenticated
  USING (auth.uid() = creator_id OR (auth.jwt() ->> 'email') = 'chanakupubgm1@gmail.com');

-- giveaway_entries
CREATE POLICY "entries_select" ON public.giveaway_entries FOR SELECT TO authenticated
  USING (true);

CREATE POLICY "entries_insert" ON public.giveaway_entries FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "entries_delete" ON public.giveaway_entries FOR DELETE TO authenticated
  USING (auth.uid() = user_id OR (auth.jwt() ->> 'email') = 'chanakupubgm1@gmail.com');

-- 5. Create trigger: auto-create profile row when a new user signs up
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, email, display_name, is_banned, created_at)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(
      NEW.raw_user_meta_data->>'display_name',
      NEW.raw_user_meta_data->>'full_name',
      split_part(NEW.email, '@', 1)
    ),
    false,
    NOW()
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 6. Backfill: copy existing auth.users into profiles (skips any that already exist)
INSERT INTO public.profiles (id, email, display_name, is_banned, created_at)
SELECT
  id,
  email,
  COALESCE(
    raw_user_meta_data->>'display_name',
    raw_user_meta_data->>'full_name',
    split_part(email, '@', 1)
  ),
  false,
  created_at
FROM auth.users
ON CONFLICT (id) DO NOTHING;
