-- Chessverse: profile v2 - country + avatar colour (Phase 1, Item 2: profile setup / account settings).
-- Safe to re-run. Run once in the Supabase SQL editor (any time after schema.sql).
-- Until it is run the app still works: it falls back to the old columns and shows a hint when
-- someone tries to save a country / avatar colour.

alter table public.profiles add column if not exists country text;        -- ISO 3166-1 alpha-2, e.g. 'PK'
alter table public.profiles add column if not exists avatar_color text;   -- hex colour, e.g. '#D9A441'

alter table public.profiles drop constraint if exists profiles_country_check;
alter table public.profiles
  add constraint profiles_country_check check (country is null or country ~ '^[A-Z]{2}$');

alter table public.profiles drop constraint if exists profiles_avatar_color_check;
alter table public.profiles
  add constraint profiles_avatar_color_check check (avatar_color is null or avatar_color ~ '^#[0-9A-Fa-f]{6}$');
