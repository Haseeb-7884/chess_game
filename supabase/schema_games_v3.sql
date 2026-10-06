-- Chessverse: Phase 1, Item 5 - Time Controls & Clocks
-- Run this once in the Supabase SQL editor, AFTER schema_games_v2.sql.

alter table public.games add column if not exists time_control_ms integer not null default 600000;
alter table public.games add column if not exists white_clock_ms integer;
alter table public.games add column if not exists black_clock_ms integer;
alter table public.games add column if not exists turn_started_at timestamptz;

-- Widen the end_reason check constraint to allow 'timeout' without guessing its
-- auto-generated name (it was declared inline in schema_games.sql).
do $$
declare
  conname text;
begin
  select con.conname into conname
  from pg_constraint con
  join pg_class rel on rel.oid = con.conrelid
  join pg_namespace nsp on nsp.oid = rel.relnamespace
  where nsp.nspname = 'public' and rel.relname = 'games' and con.contype = 'c'
    and pg_get_constraintdef(con.oid) ilike '%end_reason%';
  if conname is not null then
    execute format('alter table public.games drop constraint %I', conname);
  end if;
end $$;

alter table public.games add constraint games_end_reason_check
  check (end_reason in ('checkmate', 'resignation', 'draw_agreed', 'draw', 'timeout'));

-- join_game and find_or_create_quick_match now start both clocks at the game's time
-- control the moment it actually begins (second player joins).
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

create or replace function public.find_or_create_quick_match()
returns public.games
language plpgsql security definer set search_path = public as $$
declare
  g public.games;
  new_code text;
begin
  select * into g from public.games
    where status = 'waiting' and is_quick_match = true and white_id <> auth.uid()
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
    order by created_at desc
    limit 1;
  if g.id is not null then
    return g;
  end if;

  select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', (random() * 32)::int + 1, 1), '')
    into new_code
    from generate_series(1, 6);

  insert into public.games (room_code, white_id, is_quick_match)
    values (new_code, auth.uid(), true)
    returning * into g;
  return g;
end;
$$;

-- make_move now deducts the elapsed time since the last move from the mover's own
-- clock (not the opponent's) and restarts the clock for whoever moves next.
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
  if my_color = 'w' then
    new_white_ms := greatest(0, new_white_ms - elapsed_ms);
  else
    new_black_ms := greatest(0, new_black_ms - elapsed_ms);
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

-- A client calls this once its own local countdown shows a side at 0. The server
-- independently recomputes that side's true remaining time (same elapsed-time math
-- as make_move) and only accepts the timeout if it's genuinely ~out of time (a small
-- 250ms grace for clock skew/network lag) - so a client can't end the game early.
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

grant execute on function public.claim_timeout(uuid, text) to authenticated;
