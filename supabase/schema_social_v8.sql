-- Chessverse: schema v8 - Phase 3, Item 8 ("Shareable Highlight Clips"): counting shares.
--
-- Safe to re-run. Run AFTER schema_social_v7.sql.
--
-- What this adds: one table + one function so the app can count how often players share a highlight card (the growth
-- metric). It stores NO pictures, names or game moves - only who shared, where to (WhatsApp, X, the phone's share sheet,
-- copied link, downloaded), what kind of moment it was and which card size. The app calls it after a share was handed to
-- the phone / browser, and ignores any error, so sharing never depends on this being set up.
--
-- To read the numbers: Supabase dashboard -> SQL editor ->  select * from public.share_stats limit 50;
-- (Nobody can read these tables from the app.)

create table if not exists public.share_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  target text not null check (target in ('system', 'whatsapp', 'x', 'copy', 'download')),
  moment text not null check (moment in ('checkmate', 'sacrifice', 'queen_win', 'rook_win', 'swing', 'promotion', 'stalemate', 'final', 'position')),
  format text not null check (format in ('post', 'story')),
  created_at timestamptz not null default now()
);

create index if not exists share_events_day_idx on public.share_events (created_at desc);
create index if not exists share_events_user_idx on public.share_events (user_id, created_at desc);

-- No policies on purpose: the app can neither read nor write this table directly. Only record_share() below writes to it.
alter table public.share_events enable row level security;
revoke all on public.share_events from anon, authenticated;

create or replace function public.record_share(
  p_target text,
  p_moment text,
  p_format text
)
returns void
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'Sign in to share' using errcode = '28000';
  end if;
  if p_target is null or p_target not in ('system', 'whatsapp', 'x', 'copy', 'download') then
    raise exception 'Unknown share target';
  end if;
  if p_moment is null or p_moment not in ('checkmate', 'sacrifice', 'queen_win', 'rook_win', 'swing', 'promotion', 'stalemate', 'final', 'position') then
    raise exception 'Unknown moment kind';
  end if;
  if p_format is null or p_format not in ('post', 'story') then
    raise exception 'Unknown card format';
  end if;

  -- Counting must not be gameable by a script: more than 30 in an hour from one account is quietly not counted.
  if (select count(*) from public.share_events where user_id = me and created_at > now() - interval '1 hour') >= 30 then
    return;
  end if;

  insert into public.share_events (user_id, target, moment, format) values (me, p_target, p_moment, p_format);
end;
$$;

revoke all on function public.record_share(text, text, text) from public, anon;
grant execute on function public.record_share(text, text, text) to authenticated;

-- Daily totals for you (dashboard / SQL editor only - not readable from the app).
create or replace view public.share_stats as
select
  created_at::date as day,
  target,
  moment,
  count(*) as shares,
  count(distinct user_id) as people
from public.share_events
group by 1, 2, 3
order by 1 desc, 4 desc;

revoke all on public.share_stats from public, anon, authenticated;
