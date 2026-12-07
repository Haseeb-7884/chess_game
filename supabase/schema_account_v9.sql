-- Chessverse: schema v9 - "Delete my account" (required by Google Play for apps with accounts).
--
-- Safe to re-run. Run it once in the Supabase SQL editor (any time after schema_social_v8.sql).
--
-- What this adds: one function, public.delete_my_account(). The app calls it from Profile > About & legal > Delete
-- account. It ends any game the player is still in (so the opponent is not left waiting) and then deletes the account.
-- Everything attached to the account goes with it, because the tables point at auth.users with "on delete cascade":
--   profiles (username, country, avatar colour, rating), games (as white or black), reports (sent or received),
--   share_events (highlight share counts). Games disappear from the opponent's history too.
--
-- Until this is run the app shows "Account deletion is not set up" instead of deleting anything.
--
-- Handling a deletion request that arrives by email (the public page public/delete-account.html promises this within
-- 30 days): open the Supabase dashboard -> SQL editor and run, with the address the person wrote from:
--     delete from auth.users where lower(email) = lower('person@example.com');
-- (or Authentication -> Users -> the three dots -> Delete user). Then email them that it is done.

create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'Sign in to delete your account' using errcode = '28000';
  end if;

  -- A game that is still running ends now with the other player as the winner. The rows are removed with the account a
  -- moment later, but this lets the opponent's screen show the result first instead of a game that just vanished.
  update public.games
     set status = 'completed',
         result = case when white_id = me then 'black' else 'white' end,
         end_reason = 'resignation',
         draw_offered_by = null,
         updated_at = now()
   where status = 'active'
     and (white_id = me or black_id = me);

  -- Removing the user cascades to profiles, games, reports and share_events.
  delete from auth.users where id = me;
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
