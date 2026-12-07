-- Chessverse: schema v6 - the "delay" clock rule (Phase 1, Item 5: "increment/delay rules").
--
-- Safe to re-run. Run AFTER schema_games_v5.sql (v4 before that).
--
-- A game can now use a simple DELAY instead of an increment: the mover's clock waits `delay_ms`
-- at the start of every turn and only then starts running (e.g. "5|3" = 5 minutes, 3 s delay).
-- Unused delay is never banked, and a game uses a delay OR an increment, never both.
-- Everything else (turn ownership, flag-on-move, stale-position check, grants) is unchanged.
--
-- The app only sends delay values for delay games, so it keeps working before this file is run.
-- Until it is run, picking a delay time control shows "needs the latest database update".

alter table public.games add column if not exists delay_ms integer not null default 0;

alter table public.games drop constraint if exists games_time_control_range;
alter table public.games add constraint games_time_control_range
  check (
    time_control_ms between 30000 and 10800000
    and increment_ms between 0 and 180000
    and delay_ms between 0 and 180000
    and not (increment_ms > 0 and delay_ms > 0)
  );

-- ---------------------------------------------------------------------------
-- Quick match: same rules as v4, plus the delay is part of the "same time control" test.
-- ---------------------------------------------------------------------------
drop function if exists public.find_or_create_quick_match(integer, integer);

create or replace function public.find_or_create_quick_match(
  p_time_control_ms integer default 600000,
  p_increment_ms integer default 0,
  p_delay_ms integer default 0
)
returns public.games
language plpgsql security definer set search_path = public as $$
declare
  g public.games;
  new_code text;
begin
  if p_time_control_ms not between 30000 and 10800000
     or p_increment_ms not between 0 and 180000
     or p_delay_ms not between 0 and 180000
     or (p_increment_ms > 0 and p_delay_ms > 0) then
    raise exception 'Invalid time control';
  end if;

  delete from public.games
    where is_quick_match = true and status = 'waiting' and updated_at < now() - interval '2 minutes';

  select * into g from public.games
    where status = 'active' and is_quick_match = true and move_count = 0
      and (white_id = auth.uid() or black_id = auth.uid())
      and updated_at > now() - interval '8 seconds'
    order by updated_at desc
    limit 1;
  if g.id is not null then
    return g;
  end if;

  select * into g from public.games
    where status = 'waiting' and is_quick_match = true and white_id <> auth.uid()
      and time_control_ms = p_time_control_ms and increment_ms = p_increment_ms and delay_ms = p_delay_ms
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

  select * into g from public.games
    where status = 'waiting' and is_quick_match = true and white_id = auth.uid()
      and time_control_ms = p_time_control_ms and increment_ms = p_increment_ms and delay_ms = p_delay_ms
    order by created_at desc
    limit 1
    for update;
  if g.id is not null then
    update public.games set updated_at = now() where id = g.id returning * into g;
    return g;
  end if;

  delete from public.games
    where status = 'waiting' and is_quick_match = true and white_id = auth.uid();

  select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', (random() * 31)::int + 1, 1), '')
    into new_code
    from generate_series(1, 6);

  insert into public.games (room_code, white_id, is_quick_match, time_control_ms, increment_ms, delay_ms)
    values (new_code, auth.uid(), true, p_time_control_ms, p_increment_ms, p_delay_ms)
    returning * into g;
  return g;
end;
$$;

grant execute on function public.find_or_create_quick_match(integer, integer, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- make_move (legacy client path): the mover's clock only starts after the delay.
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

  -- Time that actually counts against the mover: elapsed since their turn began, minus the delay.
  elapsed_ms := greatest(0, (extract(epoch from (now() - coalesce(g.turn_started_at, now()))) * 1000)::integer - g.delay_ms);
  new_white_ms := coalesce(g.white_clock_ms, g.time_control_ms);
  new_black_ms := coalesce(g.black_clock_ms, g.time_control_ms);
  remaining_ms := case when my_color = 'w' then new_white_ms else new_black_ms end;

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
-- make_move_server (called by the make-move Edge Function): same, with the delay.
-- ---------------------------------------------------------------------------
create or replace function public.make_move_server(
  p_user_id uuid, p_game_id uuid, p_expected_move_count integer,
  p_fen text, p_pgn text, p_next_turn text,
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
  if p_user_id = g.white_id then my_color := 'w';
  elsif p_user_id = g.black_id then my_color := 'b';
  else raise exception 'Not a participant'; end if;
  if g.turn <> my_color then raise exception 'Not your turn'; end if;
  if p_expected_move_count is not null and g.move_count <> p_expected_move_count then
    raise exception 'Stale position';
  end if;

  elapsed_ms := greatest(0, (extract(epoch from (now() - coalesce(g.turn_started_at, now()))) * 1000)::integer - g.delay_ms);
  new_white_ms := coalesce(g.white_clock_ms, g.time_control_ms);
  new_black_ms := coalesce(g.black_clock_ms, g.time_control_ms);
  remaining_ms := case when my_color = 'w' then new_white_ms else new_black_ms end;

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
-- claim_timeout: a side's flag only counts once the delay has passed.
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
    elapsed_ms := greatest(0, (extract(epoch from (now() - coalesce(g.turn_started_at, now()))) * 1000)::integer - g.delay_ms);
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
