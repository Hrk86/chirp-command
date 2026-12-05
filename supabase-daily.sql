-- Chirp Command: add the Daily Orbit board to an EXISTING highscores table.
-- Only needed if you already ran supabase-setup.sql before December 2026. Paste into Supabase: SQL Editor > New query > Run.
-- Safe to run more than once.

alter table public.highscores add column if not exists day date;   -- the UTC day of a Daily Orbit score (mission 8)

alter table public.highscores drop constraint if exists highscores_mission_check;
alter table public.highscores add constraint highscores_mission_check check (mission between 0 and 8);

alter table public.highscores drop constraint if exists plausible_score;
alter table public.highscores add constraint plausible_score check (score <= case mission
  when 0 then 5000000 when 8 then 5000000 when 1 then 30000 when 2 then 20000 when 3 then 30000
  when 4 then 35000  when 5 then 60000 when 6 then 50000 else 50000 end);

alter table public.highscores drop constraint if exists daily_has_day;
alter table public.highscores add constraint daily_has_day check ((mission = 8) = (day is not null));

create index if not exists highscores_daily on public.highscores (day, score desc) where mission = 8;

-- flood guard, now also refusing daily scores for any day but today (UTC, one day of slack either side)
create or replace function public.highscores_flood_guard() returns trigger language plpgsql as $$
begin
  if (select count(*) from public.highscores where created_at > now() - interval '1 minute') >= 30 then
    raise exception 'too many scores right now, try again in a minute';
  end if;
  if new.mission = 8 and new.day not between (now() at time zone 'utc')::date - 1 and (now() at time zone 'utc')::date + 1 then
    raise exception 'that is not today''s orbit';
  end if;
  return new;
end $$;
