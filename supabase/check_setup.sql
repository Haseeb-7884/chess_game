-- Chessverse: setup check. READ-ONLY - it changes nothing. Paste it into the Supabase SQL editor and run it.
-- It shows which database steps are already done on THIS project. Every row that says "NO" -> run the file named
-- next to it (in the order of the # column), then run this check again until every row says yes.
--
-- Not on this list because SQL cannot see them: the two Edge Functions (make-move, media-token) and the Supabase
-- dashboard settings (redirect URLs, "Confirm email").

with checks(ord, step, file, ok) as (
  values
  (1, 'profiles table + automatic profile on sign-up', 'schema.sql',
      to_regclass('public.profiles') is not null
      and exists (select 1 from pg_trigger where tgname = 'on_auth_user_created' and not tgisinternal)),

  (2, 'games table + game functions (join, move, resign, draw)', 'schema_games.sql',
      to_regclass('public.games') is not null
      and to_regprocedure('public.join_game(text)') is not null
      and to_regprocedure('public.resign_game(uuid)') is not null),

  (3, 'quick match + invites (is_quick_match, invited_id)', 'schema_games_v2.sql',
      exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'games' and column_name = 'is_quick_match')
      and exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'games' and column_name = 'invited_id')),

  (4, 'clocks, increment, decline/cancel challenge, server time', 'schema_games_v4.sql  (skip v3: v4 contains it)',
      exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'games' and column_name = 'increment_ms')
      and to_regprocedure('public.decline_challenge(uuid)') is not null
      and to_regprocedure('public.cancel_challenge(uuid)') is not null
      and to_regprocedure('public.server_time()') is not null
      and to_regprocedure('public.claim_timeout(uuid, text)') is not null),

  (5, 'profile country + avatar colour', 'schema_profiles_v2.sql',
      exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'country')
      and exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'avatar_color')),

  (6, 'SIGN-UP FIX (a taken username can no longer break sign-up)', 'schema_signup_fix.sql',
      exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
              where n.nspname = 'public' and p.proname = 'handle_new_user' and p.prosrc like '%unique_violation%')
      and to_regclass('public.profiles_username_lower_key') is not null),

  (7, 'server-side move validation function (make_move_server)', 'schema_games_v5.sql',
      to_regprocedure('public.make_move_server(uuid, uuid, integer, text, text, text, text, text, text)') is not null),

  (8, 'delay clock rule', 'schema_games_v6.sql',
      exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'games' and column_name = 'delay_ms')
      and to_regprocedure('public.find_or_create_quick_match(integer, integer, integer)') is not null),

  (9, 'private chat channels + Report button (reports table)', 'schema_social_v7.sql',
      to_regclass('public.reports') is not null
      and to_regprocedure('public.report_user(uuid, uuid, text, text)') is not null
      and exists (select 1 from pg_policies where schemaname = 'realtime' and tablename = 'messages' and policyname = 'Players can receive chat on their game')),

  (10, 'share counter for highlight cards', 'schema_social_v8.sql',
      to_regclass('public.share_events') is not null
      and to_regprocedure('public.record_share(text, text, text)') is not null)
)
select ord as "#", step as "step", file as "if NO, run this file", case when ok then 'yes' else 'NO  <--' end as "done?"
from checks
order by ord;

-- Optional extra (read-only): has the "STEP 4" lock from the end of schema_games_v5.sql been applied?
-- Only do STEP 4 after the make-move Edge Function is deployed and a test move works.
--   select case when has_function_privilege('authenticated', 'public.make_move(uuid, text, text, text, text, text, text)', 'execute')
--               then 'open (fine until make-move is deployed)' else 'locked (every move is validated on the server)' end as step4;
