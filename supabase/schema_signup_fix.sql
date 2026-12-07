-- Chessverse: sign-up fix - the "Database error saving new user" message.
-- Safe to re-run. Run once in the Supabase SQL editor (any time after schema.sql).
--
-- Why it happened: when someone signs up, Supabase runs handle_new_user() to create their profile row.
-- If that step fails - most often because another player already uses the username - Supabase cancels
-- the whole sign-up and the app only gets the vague text "Database error saving new user".
--
-- What this does:
--   1. A username can only be used once, ignoring capital letters ("UsmanX" and "usmanx" are the same name).
--   2. The profile step can no longer break sign-up. If the name is taken it picks a free one (name + a short
--      code, e.g. UsmanX_3fa9); if anything else goes wrong it logs a warning and lets the sign-up finish -
--      the app then creates the missing profile itself the first time the player signs in.
--      (The app also checks the name BEFORE signing up, so this is only the safety net.)

-- 1. Case-insensitive unique usernames. Skipped (with a notice) if two existing names differ only by capitals.
do $$
begin
  create unique index if not exists profiles_username_lower_key on public.profiles (lower(username));
exception when unique_violation then
  raise notice 'profiles_username_lower_key was NOT created: two existing usernames differ only by capital letters. Rename one of them, then run this file again.';
end
$$;

-- 2. The profile-creation step that runs on every sign-up.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  wanted text;
  candidate text;
  tries int := 0;
begin
  -- Same rules as the app: 3-20 characters from letters, digits, dot, dash, underscore.
  wanted := btrim(coalesce(new.raw_user_meta_data->>'username', ''));
  if wanted = '' then
    wanted := split_part(coalesce(new.email, ''), '@', 1);
  end if;
  wanted := left(regexp_replace(wanted, '[^A-Za-z0-9_.-]', '', 'g'), 20);
  if length(wanted) < 3 then
    wanted := 'player';
  end if;
  candidate := wanted;

  loop
    begin
      insert into public.profiles (id, username)
      values (new.id, candidate)
      on conflict (id) do nothing;
      exit;
    exception when unique_violation then
      tries := tries + 1;
      if tries > 10 then
        raise warning 'handle_new_user: no free username found for % (wanted %)', new.id, wanted;
        exit;
      end if;
      candidate := left(wanted, 15) || '_' || substr(md5(random()::text || clock_timestamp()::text), 1, 4);
    end;
  end loop;

  return new;
exception when others then
  -- Never block a sign-up because of the profile; the app creates it on first sign-in.
  raise warning 'handle_new_user could not create a profile for %: % (%)', new.id, sqlerrm, sqlstate;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Optional checks (run them on their own if you want to look around):
--   Who already uses a name?      select id, username, created_at from public.profiles where lower(username) = lower('UsmanX');
--   Other sign-up triggers?       select tgname from pg_trigger where tgrelid = 'auth.users'::regclass and not tgisinternal;
--   Sign-ups without a profile?   select u.id, u.email from auth.users u left join public.profiles p on p.id = u.id where p.id is null;
