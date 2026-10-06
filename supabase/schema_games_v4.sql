-- Chessverse: Phase 1, Items 4 & 5 - completion pass
-- Run ONCE in the Supabase SQL editor, AFTER schema_games_v2.sql.
-- This file is a superset of schema_games_v3.sql (real clocks + claim_timeout), so you can
-- run it whether or not v3 was already run - every statement is idempotent.
--
-- Adds: selectable time controls (base + increment), increment applied server-side,
-- timeout-on-move, quick match paired by time control with stale-room filtering,
-- and decline / cancel RPCs for the pending-challenges inbox.

-- ---------------------------------------------------------------------------
-- Columns
-- ---------------------------------------------------------------------------
alter table public.games add column if not exists time_control_ms integer not null default 600000;
alter table public.games add column if not exists increment_ms integer not null default 0;
alter table public.games add column if not exists white_clock_ms integer;
alter table public.games add column if not exists black_clock_ms integer;
alter table public.games add column if not exists turn_started_at timestamptz;

-- Sanity range so a client can't create a game with absurd clocks:
-- 30 seconds .. 3 hours base time, 0 .. 3 minutes increment.
alter table public.games drop constraint if exists games_time_control_range;
alter table public.games add constraint games_time_control_range
  check (time_control_ms between 30000 and 10800000 and increment_ms between 0 and 180000);

-- Widen the end_reason check to allow 'timeout' (inline constraint from schema_games.sql,
-- found by definition rather than by guessing its auto-generated name).
do $$
declare
  conname text;
begin
  for conname in
    select con.conname
    from pg_constraint con
    join pg_class rel on rel.oid = con.conrelid
    join pg_namespace nsp on nsp.oid = rel.relnamespace
    where nsp.nspname = 'public' and rel.relname = 'games' and con.contype = 'c'
      and pg_get_constraintdef(con.oid) ilike '%end_reason%'
  loop
    execute format('alter table public.games drop constraint %I', conname);
  end loop;
end $$;

alter table public.games add constraint games_end_reason_check
  check (end_reason is null or end_reason in ('checkmate', 'resignation', 'draw_agreed', 'draw', 'timeout'));

-- ---------------------------------------------------------------------------
-- join_game: starts both clocks at the game's own time control when it begins.
-- ---------------------------------------------------------------------------
create or replace function public.join_game(p_room_code text)
returns public.games
language plpgsql security definer set search_path = public as $$
declare
  g public.games;
begin
  select * into g from public.games where room_code = p_room_code for update;
  if g.id is null then raise exception 'Room not found'; end if;
  if g.status <> 'waiting' then raise exception 'That game already started'; end if;
  if g.white_id = auth.uid() then raise exception 'You cannot join your own game'; end if;
  if g.invited_id is not null and g.invited_id <> auth.uid() then
    raise exception 'This invite is for someone else';
  end if;

  if random() < 0.5 then
    update public.games
      set black_id = g.white_id, white_id = auth.uid(), status = 'active', updated_at = now(),
          white_clock_ms = g.time_control_ms, black_clock_ms = g.time_control_ms, turn_started_at = now()
      where id = g.id
      returning * into g;
  else
    update public.games
      set black_id = auth.uid(), status = 'active', updated_at = now(),
          white_clock_ms = g.time_control_ms, black_clock_ms = g.time_control_ms, turn_started_at = now()
      where id = g.id
      returning * into g;
  end if;
  return g;
end;
$$;

-- ---------------------------------------------------------------------------
-- Quick match: pairs only players who picked the SAME time control, ignores rooms
-- whose owner stopped searching (no heartbeat in 20s), and cleans up leftovers.
-- The old zero-argument version is dropped so calls aren't ambiguous.
-- ---------------------------------------------------------------------------
drop function if exists public.find_or_create_quick_match();

create or replace function public.find_or_create_quick_match(
  p_time_control_ms integer default 600000,
  p_increment_ms integer default 0
)
returns public.games
language plpgsql security definer set search_path = public as $$
declare
  g public.games;
  new_code text;
begin
  if p_time_control_ms not between 30000 and 10800000 or p_increment_ms not between 0 and 180000 then
    raise exception 'Invalid time control';
  end if;

  -- Housekeeping: remove abandoned quick-match rooms (nobody has been polling them for a while).
  delete from public.games
    where is_quick_match = true and status = 'waiting' and updated_at < now() - interval '2 minutes';

  -- My own waiting room was JUST matched by someone else (a few seconds ago) -> that's my game;
  -- don't also pair me with a second opponent in the same poll cycle.
  select * into g from public.games
    where status = 'active' and is_quick_match = true and move_count = 0
      and (white_id = auth.uid() or black_id = auth.uid())
      and updated_at > now() - interval '8 seconds'
    order by updated_at desc
    limit 1;
  if g.id is not null then
    return g;
  end if;

  -- Someone else's fresh room with the same time control?
  select * into g from public.games
    where status = 'waiting' and is_quick_match = true and white_id <> auth.uid()
      and time_control_ms = p_time_control_ms and increment_ms = p_increment_ms
      and updated_at > now() - interval '20 seconds'
    order by created_at asc
    limit 1
    for update skip locked;

  if g.id is not null then
    if random() < 0.5 then
      update public.games
        set black_id = white_id, white_id = auth.uid(), status = 'active', updated_at = now(),
            white_clock_ms = time_control_ms, black_clock_ms = time_control_ms, turn_started_at = now()
        where id = g.id
        returning * into g;
    else
      update public.games
        set black_id = auth.uid(), status = 'active', updated_at = now(),
            white_clock_ms = time_control_ms, black_clock_ms = time_control_ms, turn_started_at = now()
        where id = g.id
        returning * into g;
    end if;
    return g;
  end if;

  -- I'm already waiting in a room with this time control -> keep it alive (heartbeat) and reuse it.
  select * into g from public.games
    where status = 'waiting' and is_quick_match = true and white_id = auth.uid()
      and time_control_ms = p_time_control_ms and increment_ms = p_increment_ms
    order by created_at desc
    limit 1
    for update;
  if g.id is not null then
    update public.games set updated_at = now() where id = g.id returning * into g;
    return g;
  end if;

  -- I was waiting under a different time control -> drop that stale room.
  delete from public.games
    where status = 'waiting' and is_quick_match = true and white_id = auth.uid();

  select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', (random() * 31)::int + 1, 1), '')
    into new_code
    from generate_series(1, 6);

  insert into public.games (room_code, white_id, is_quick_match, time_control_ms, increment_ms)
    values (new_code, auth.uid(), true, p_time_control_ms, p_increment_ms)
    returning * into g;
  return g;
end;
$$;

-- ---------------------------------------------------------------------------
-- make_move: deducts the mover's elapsed time from the MOVER's clock, adds the
-- increment after a legal move, and ends the game on time if the mover's flag
-- fell before the move reached the server.
-- ---------------------------------------------------------------------------
create or replace function public.make_move(
  p_game_id uuid, p_fen text, p_pgn text, p_next_turn text,
  p_status text default 'active', p_result text default null, p_end_reason text default null
)
returns public.games
language plpgsql security definer set search_path = public as $$
declare
  g public.games;
  my_color text;
  elapsed_ms integer;
  remaining_ms integer;
  new_white_ms integer;
  new_black_ms integer;
begin
  select * into g from public.games where id = p_game_id for update;
  if g.id is null then raise exception 'Game not found'; end if;
  if g.status <> 'active' then raise exception 'Game is not active'; end if;
  if auth.uid() = g.white_id then my_color := 'w';
  elsif auth.uid() = g.black_id then my_color := 'b';
  else raise exception 'Not a participant'; end if;
  if g.turn <> my_color then raise exception 'Not your turn'; end if;

  elapsed_ms := greatest(0, (extract(epoch from (now() - coalesce(g.turn_started_at, now()))) * 1000)::integer);
  new_white_ms := coalesce(g.white_clock_ms, g.time_control_ms);
  new_black_ms := coalesce(g.black_clock_ms, g.time_control_ms);
  remaining_ms := case when my_color = 'w' then new_white_ms else new_black_ms end;

  -- The mover's flag fell before this move arrived: they lose on time, the move is not applied.
  if elapsed_ms > remaining_ms then
    update public.games set
      status = 'completed',
      result = case when my_color = 'w' then 'black' else 'white' end,
      end_reason = 'timeout',
      white_clock_ms = case when my_color = 'w' then 0 else new_white_ms end,
      black_clock_ms = case when my_color = 'b' then 0 else new_black_ms end,
      draw_offered_by = null,
      updated_at = now()
    where id = p_game_id
    returning * into g;
    return g;
  end if;

  if my_color = 'w' then
    new_white_ms := (remaining_ms - elapsed_ms) + g.increment_ms;
  else
    new_black_ms := (remaining_ms - elapsed_ms) + g.increment_ms;
  end if;

  update public.games set
    fen = p_fen, pgn = p_pgn, turn = p_next_turn, status = p_status,
    result = p_result, end_reason = p_end_reason,
    move_count = move_count + 1, draw_offered_by = null, updated_at = now(),
    white_clock_ms = new_white_ms, black_clock_ms = new_black_ms, turn_started_at = now()
  where id = p_game_id
  returning * into g;
  return g;
end;
$$;

-- ---------------------------------------------------------------------------
-- claim_timeout: a client calls this when its local countdown shows a side at 0;
-- the server re-derives that side's true remaining time before accepting.
-- ---------------------------------------------------------------------------
create or replace function public.claim_timeout(p_game_id uuid, p_color text)
returns public.games
language plpgsql security definer set search_path = public as $$
declare
  g public.games;
  elapsed_ms integer;
  remaining_ms integer;
  winner text;
begin
  select * into g from public.games where id = p_game_id for update;
  if g.id is null then raise exception 'Game not found'; end if;
  if g.status <> 'active' then raise exception 'Game is not active'; end if;
  if auth.uid() not in (g.white_id, g.black_id) then raise exception 'Not a participant'; end if;
  if p_color not in ('w', 'b') then raise exception 'Invalid color'; end if;

  if g.turn = p_color then
    elapsed_ms := greatest(0, (extract(epoch from (now() - coalesce(g.turn_started_at, now()))) * 1000)::integer);
    remaining_ms := coalesce(case when p_color = 'w' then g.white_clock_ms else g.black_clock_ms end, g.time_control_ms) - elapsed_ms;
  else
    remaining_ms := coalesce(case when p_color = 'w' then g.white_clock_ms else g.black_clock_ms end, g.time_control_ms);
  end if;

  if remaining_ms > 250 then
    raise exception 'That side still has time left';
  end if;

  winner := case when p_color = 'w' then 'black' else 'white' end;
  update public.games set
    status = 'completed', result = winner, end_reason = 'timeout', updated_at = now()
  where id = p_game_id
  returning * into g;
  return g;
end;
$$;

-- ---------------------------------------------------------------------------
-- Pending-challenges inbox: decline (invitee) and cancel (sender).
-- Only ever removes a challenge that hasn't started yet.
-- ---------------------------------------------------------------------------
create or replace function public.decline_challenge(p_game_id uuid)
returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from public.games
    where id = p_game_id and invited_id = auth.uid() and status = 'waiting';
  if not found then raise exception 'Challenge not found'; end if;
end;
$$;

create or replace function public.cancel_challenge(p_game_id uuid)
returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from public.games
    where id = p_game_id and white_id = auth.uid() and status = 'waiting';
  if not found then raise exception 'Challenge not found'; end if;
end;
$$;

grant execute on function public.find_or_create_quick_match(integer, integer) to authenticated;
grant execute on function public.claim_timeout(uuid, text) to authenticated;
grant execute on function public.decline_challenge(uuid) to authenticated;
grant execute on function public.cancel_challenge(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- server_time: lets each client measure how far its own clock is from the server's,
-- so both players' displayed countdowns line up even if a phone's clock is wrong.
-- ---------------------------------------------------------------------------
create or replace function public.server_time()
returns timestamptz
language sql stable as $$ select now(); $$;

grant execute on function public.server_time() to authenticated;
