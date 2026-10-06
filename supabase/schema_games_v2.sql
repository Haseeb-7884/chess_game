-- Chessverse: Phase 1, Item 4 - Matchmaking & Challenges
-- Run this once in the Supabase SQL editor, AFTER schema_games.sql.

alter table public.games add column if not exists is_quick_match boolean not null default false;
alter table public.games add column if not exists invited_id uuid references auth.users(id) on delete set null;

drop policy if exists "Participants or open rooms are viewable" on public.games;
create policy "Participants or open rooms are viewable"
  on public.games for select
  using (
    auth.uid() = white_id or auth.uid() = black_id
    or (status = 'waiting' and (is_quick_match = true or invited_id is null or invited_id = auth.uid()))
  );

-- join_game: now (a) honors a direct challenge's invited_id, so only the invited
-- member can accept it, and (b) randomizes who ends up white/black instead of the
-- joiner always getting black.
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
      set black_id = g.white_id, white_id = auth.uid(), status = 'active', updated_at = now()
      where id = g.id
      returning * into g;
  else
    update public.games
      set black_id = auth.uid(), status = 'active', updated_at = now()
      where id = g.id
      returning * into g;
  end if;
  return g;
end;
$$;

-- Quick Match: claim an open quick-match room if one is waiting (random color),
-- otherwise open a new one and wait. Calling it again while already waiting just
-- returns the same room instead of creating a duplicate, so client-side retries are
-- safe. "for update skip locked" keeps two players from grabbing the same room at once.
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
        set black_id = white_id, white_id = auth.uid(), status = 'active', updated_at = now()
        where id = g.id
        returning * into g;
    else
      update public.games
        set black_id = auth.uid(), status = 'active', updated_at = now()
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

grant execute on function public.find_or_create_quick_match() to authenticated;
