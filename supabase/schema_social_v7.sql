-- Chessverse: schema v7 - Phase 2, Item 7 ("Emoji / Text Reactions Fallback").
--
-- Safe to re-run. Run AFTER schema_games_v6.sql.
--
-- What this adds:
--   1. Who may join a game's private chat channel. Reactions, quick phrases and (opt-in) typed messages travel over a
--      Supabase Realtime "broadcast" channel called  chat:<game id>.  Nothing is stored. This policy makes the server
--      accept only the two players of that game on it. Until it is run the app falls back to a public channel:
--      reactions and phrases still work, typed chat shows "not available".
--   2. The "Report" button: a table + a function. A report stores the reason and the last few things the other player
--      sent (that text is NOT kept anywhere else) so a person can review it. Nobody can read the table from the app;
--      open it in the Supabase dashboard (Table editor -> reports).

-- ---------------------------------------------------------------------------
-- 1. Private chat channels: only the two players of the game
-- ---------------------------------------------------------------------------
do $$
begin
  if to_regclass('realtime.messages') is null then
    raise notice 'realtime.messages not found: private chat channels are not available on this project; the app will use its public fallback.';
    return;
  end if;

  execute 'drop policy if exists "Players can receive chat on their game" on realtime.messages';
  execute $p$
    create policy "Players can receive chat on their game"
      on realtime.messages for select to authenticated
      using (
        realtime.messages.extension = 'broadcast'
        and (select realtime.topic()) like 'chat:%'
        and exists (
          select 1 from public.games g
          where g.id::text = substr((select realtime.topic()), 6)
            and (g.white_id = (select auth.uid()) or g.black_id = (select auth.uid()))
        )
      )
  $p$;

  execute 'drop policy if exists "Players can send chat on their game" on realtime.messages';
  execute $p$
    create policy "Players can send chat on their game"
      on realtime.messages for insert to authenticated
      with check (
        realtime.messages.extension = 'broadcast'
        and (select realtime.topic()) like 'chat:%'
        and exists (
          select 1 from public.games g
          where g.id::text = substr((select realtime.topic()), 6)
            and (g.white_id = (select auth.uid()) or g.black_id = (select auth.uid()))
        )
      )
  $p$;
end
$$;

-- ---------------------------------------------------------------------------
-- 2. Reports
-- ---------------------------------------------------------------------------
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references auth.users(id) on delete cascade,
  reported_id uuid not null references auth.users(id) on delete cascade,
  game_id uuid references public.games(id) on delete set null,
  reason text not null check (reason in ('abuse', 'inappropriate', 'spam', 'other')),
  context text not null default '' check (char_length(context) <= 600),
  status text not null default 'open' check (status in ('open', 'reviewed', 'dismissed')),
  created_at timestamptz not null default now()
);

create index if not exists reports_reported_idx on public.reports (reported_id, created_at desc);

-- No policies on purpose: with row level security on and no policy, the app (anon / signed-in users) can neither read
-- nor write this table directly. Only report_user() below writes to it.
alter table public.reports enable row level security;
revoke all on public.reports from anon, authenticated;

create or replace function public.report_user(
  p_game_id uuid,
  p_reported_id uuid,
  p_reason text,
  p_context text default ''
)
returns void
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  g public.games;
begin
  if me is null then
    raise exception 'Sign in to report a player' using errcode = '28000';
  end if;
  if p_reported_id is null or p_reported_id = me then
    raise exception 'You cannot report yourself';
  end if;
  if p_reason is null or p_reason not in ('abuse', 'inappropriate', 'spam', 'other') then
    raise exception 'Unknown report reason';
  end if;

  -- Only your opponent in a game you actually played.
  select * into g from public.games where id = p_game_id;
  if not found
     or not ((g.white_id = me and g.black_id = p_reported_id) or (g.black_id = me and g.white_id = p_reported_id)) then
    raise exception 'You can only report your opponent in a game you played';
  end if;

  -- A little protection against report spam.
  if (select count(*) from public.reports where reporter_id = me and created_at > now() - interval '1 hour') >= 10 then
    raise exception 'Too many reports - please try again later';
  end if;

  insert into public.reports (reporter_id, reported_id, game_id, reason, context)
  values (me, p_reported_id, p_game_id, p_reason, left(coalesce(p_context, ''), 600));
end;
$$;

revoke all on function public.report_user(uuid, uuid, text, text) from public, anon;
grant execute on function public.report_user(uuid, uuid, text, text) to authenticated;
