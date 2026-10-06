-- Chessverse: Phase 1, Item 3 - Realtime 2-Player Match Engine
-- Run this once in the Supabase SQL editor (after schema.sql, which creates profiles).

create table if not exists public.games (
  id uuid primary key default gen_random_uuid(),
  room_code text unique not null,
  white_id uuid not null references auth.users(id) on delete cascade,
  black_id uuid references auth.users(id) on delete cascade,
  fen text not null default 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  pgn text not null default '',
  turn text not null default 'w' check (turn in ('w','b')),
  status text not null default 'waiting' check (status in ('waiting','active','completed')),
  result text check (result in ('white','black','draw')),
  end_reason text check (end_reason in ('checkmate','resignation','draw_agreed','draw')),
  move_count integer not null default 0,
  draw_offered_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.games enable row level security;

drop policy if exists "Participants or open rooms are viewable" on public.games;
create policy "Participants or open rooms are viewable"
  on public.games for select
  using (status = 'waiting' or auth.uid() = white_id or auth.uid() = black_id);

drop policy if exists "Host can create a game" on public.games;
create policy "Host can create a game"
  on public.games for insert
  with check (auth.uid() = white_id);

-- No client-facing UPDATE policy: joining, moving, resigning and draw offers all go
-- through the SECURITY DEFINER functions below, which check turn/participancy
-- themselves (with a row lock) before writing - this is the "server-authoritative"
-- part, so a client can't just UPDATE someone else's game or move out of turn.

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

  update public.games
    set black_id = auth.uid(), status = 'active', updated_at = now()
    where id = g.id
    returning * into g;
  return g;
end;
$$;

create or replace function public.make_move(
  p_game_id uuid, p_fen text, p_pgn text, p_next_turn text,
  p_status text default 'active', p_result text default null, p_end_reason text default null
)
returns public.games
language plpgsql security definer set search_path = public as $$
declare
  g public.games;
  my_color text;
begin
  select * into g from public.games where id = p_game_id for update;
  if g.id is null then raise exception 'Game not found'; end if;
  if g.status <> 'active' then raise exception 'Game is not active'; end if;
  if auth.uid() = g.white_id then my_color := 'w';
  elsif auth.uid() = g.black_id then my_color := 'b';
  else raise exception 'Not a participant'; end if;
  if g.turn <> my_color then raise exception 'Not your turn'; end if;

  update public.games set
    fen = p_fen, pgn = p_pgn, turn = p_next_turn, status = p_status,
    result = p_result, end_reason = p_end_reason,
    move_count = move_count + 1, draw_offered_by = null, updated_at = now()
  where id = p_game_id
  returning * into g;
  return g;
end;
$$;

create or replace function public.resign_game(p_game_id uuid)
returns public.games
language plpgsql security definer set search_path = public as $$
declare
  g public.games;
  winner text;
begin
  select * into g from public.games where id = p_game_id for update;
  if g.id is null then raise exception 'Game not found'; end if;
  if g.status <> 'active' then raise exception 'Game is not active'; end if;
  if auth.uid() = g.white_id then winner := 'black';
  elsif auth.uid() = g.black_id then winner := 'white';
  else raise exception 'Not a participant'; end if;

  update public.games set
    status = 'completed', result = winner, end_reason = 'resignation', updated_at = now()
  where id = p_game_id
  returning * into g;
  return g;
end;
$$;

create or replace function public.offer_draw(p_game_id uuid)
returns public.games
language plpgsql security definer set search_path = public as $$
declare g public.games;
begin
  select * into g from public.games where id = p_game_id for update;
  if g.id is null then raise exception 'Game not found'; end if;
  if g.status <> 'active' then raise exception 'Game is not active'; end if;
  if auth.uid() not in (g.white_id, g.black_id) then raise exception 'Not a participant'; end if;

  update public.games set draw_offered_by = auth.uid(), updated_at = now()
  where id = p_game_id returning * into g;
  return g;
end;
$$;

create or replace function public.respond_draw(p_game_id uuid, p_accept boolean)
returns public.games
language plpgsql security definer set search_path = public as $$
declare g public.games;
begin
  select * into g from public.games where id = p_game_id for update;
  if g.id is null then raise exception 'Game not found'; end if;
  if g.draw_offered_by is null then raise exception 'No draw offer is pending'; end if;
  if g.draw_offered_by = auth.uid() then raise exception 'Cannot respond to your own offer'; end if;

  if p_accept then
    update public.games set status = 'completed', result = 'draw', end_reason = 'draw_agreed',
      draw_offered_by = null, updated_at = now()
    where id = p_game_id returning * into g;
  else
    update public.games set draw_offered_by = null, updated_at = now()
    where id = p_game_id returning * into g;
  end if;
  return g;
end;
$$;

grant execute on function public.join_game(text) to authenticated;
grant execute on function public.make_move(uuid, text, text, text, text, text, text) to authenticated;
grant execute on function public.resign_game(uuid) to authenticated;
grant execute on function public.offer_draw(uuid) to authenticated;
grant execute on function public.respond_draw(uuid, boolean) to authenticated;

-- Stream row changes to subscribed clients in realtime.
alter publication supabase_realtime add table public.games;
