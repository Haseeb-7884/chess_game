-- Chessverse: schema v5 - SERVER-SIDE MOVE VALIDATION (Phase 1, Item 3: "never trust the client").
--
-- Safe to re-run. Run AFTER schema_games_v4.sql.
--
-- How it works
--   * The app now sends only the move it wants (from / to / promotion) to the `make-move` Edge
--     Function (supabase/functions/make-move). The function replays the game with chess.js,
--     refuses illegal moves and derives the new position/PGN/result itself.
--   * It then calls `make_move_server` below - callable ONLY by the service role - which keeps all the
--     existing rules (turn ownership, per-player clocks, increment, flag-on-move) and adds a
--     stale-position check so a delayed/duplicated request can never be applied twice.
--
-- Rollout (in order)
--   1. Run this file in the Supabase SQL editor.
--   2. Deploy the function (needs the Supabase CLI; project ref fzzvfxmaoiqbgufcylgs):
--        npx supabase login
--        npx supabase link --project-ref fzzvfxmaoiqbgufcylgs
--        npx supabase functions deploy make-move
--      (SUPABASE_URL / SUPABASE_ANON_KEY / SUPABASE_SERVICE_ROLE_KEY are injected automatically.)
--   3. Play a move. Until the function exists the app silently falls back to the old `make_move` RPC,
--      so nothing breaks in between.
--   4. When moves work through the function, run the STEP 4 statement at the bottom. It removes the
--      client's ability to call `make_move` directly, which is what actually stops a modified client
--      from sending illegal positions.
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

revoke all on function public.make_move_server(uuid, uuid, integer, text, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.make_move_server(uuid, uuid, integer, text, text, text, text, text, text) to service_role;

-- ---------------------------------------------------------------------------
-- STEP 4 (run only once the Edge Function is deployed and a test move works):
-- close the back door so every move must pass server-side validation.
--
--   revoke all on function public.make_move(uuid, text, text, text, text, text, text) from public, anon, authenticated;
--
-- To undo:  grant execute on function public.make_move(uuid, text, text, text, text, text, text) to authenticated;
-- ---------------------------------------------------------------------------
