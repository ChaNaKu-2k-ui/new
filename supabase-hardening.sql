-- ============================================================
-- ChaNaKu Supabase hardening  (run AFTER admin-setup.sql)
-- ------------------------------------------------------------
-- NOT applied automatically. Review it, then run it once in
-- Supabase -> SQL Editor. It is a single transaction: if any
-- statement errors, nothing is changed.
--
-- Written from the table/column names the site code actually
-- uses (profiles, giveaways, giveaway_entries). It has not been
-- run against the live database.
--
-- What it fixes
--   1. A banned user could un-ban themselves. The old
--      "profiles_update" policy lets a user update ANY column of
--      their own row, including is_banned. The trigger below
--      pins is_banned / email / id / created_at for everyone
--      except the admin account.
--   2. "Ban" in the admin panel did nothing: no policy looked at
--      is_banned. Banned users can no longer create giveaways or
--      enter them.
--   3. Entries could be inserted into a CLOSED giveaway by
--      calling the API directly (the closed check only existed in
--      the page JavaScript). The insert policy now requires
--      status = 'active'.
-- ============================================================

BEGIN;

-- 1. Non-admins cannot change protected profile columns -------
CREATE OR REPLACE FUNCTION public.protect_profile_columns()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  -- Only applies to API calls made as a signed-in user. Changes made from
  -- the SQL editor / service role (current_user is not "authenticated") pass.
  IF current_user = 'authenticated'
     AND COALESCE(auth.jwt() ->> 'email', '') <> 'chanakupubgm1@gmail.com' THEN
    NEW.id         := OLD.id;
    NEW.email      := OLD.email;
    NEW.is_banned  := OLD.is_banned;
    NEW.created_at := OLD.created_at;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS protect_profile_columns ON public.profiles;
CREATE TRIGGER protect_profile_columns
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_profile_columns();

-- 2. Banned users cannot create giveaways --------------------
DROP POLICY IF EXISTS "giveaways_insert" ON public.giveaways;
CREATE POLICY "giveaways_insert" ON public.giveaways
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = creator_id
    AND NOT COALESCE(
      (SELECT p.is_banned FROM public.profiles p WHERE p.id = auth.uid()), false)
  );

-- 3. Banned users cannot enter; only ACTIVE giveaways accept entries
DROP POLICY IF EXISTS "entries_insert" ON public.giveaway_entries;
CREATE POLICY "entries_insert" ON public.giveaway_entries
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND NOT COALESCE(
      (SELECT p.is_banned FROM public.profiles p WHERE p.id = auth.uid()), false)
    AND EXISTS (
      SELECT 1 FROM public.giveaways g
      WHERE g.id = giveaway_id AND g.status = 'active')
  );

COMMIT;

-- ------------------------------------------------------------
-- NOT changed here, but worth a decision (see the audit report):
--   * "giveaway_entries_select" is USING (true): any signed-in user can
--     read every entry, including the extra answers stored in field_data
--     (names, handles, contact details the giveaway creator asked for).
--     Fixing it properly means moving field_data to a table only the
--     creator and admin can read, and changing the live wheel page.
--   * The admin check is the e-mail address. A Supabase app_metadata
--     role claim (settable only from the dashboard/service role) is the
--     sturdier long-term option.
-- ------------------------------------------------------------
