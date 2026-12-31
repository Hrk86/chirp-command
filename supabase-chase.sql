-- Chirp Chase: the shared table for today's orbit (Operations).
-- Paste into Supabase: SQL Editor > New query > Run. Use the same project as Chirp Command.
-- It adds one table and one guard, and touches nothing that Chirp Command uses. Safe to run more than once.
-- Visitors may only ADD a score and READ the list. Nobody can edit or delete through the website.

create table if not exists public.chase_scores (
  id         bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  day        date     not null,                                        -- the player's calendar day: on one date everybody flies the same course
  name       text     not null check (name ~ '^[A-Z0-9]{3}$'),         -- three arcade initials, as in Chirp Command
  score      integer  not null check (score between 1 and 3000000),    -- far above what a long run scores, so faked absurd numbers are refused
  orbit      smallint not null check (orbit between 1 and 99),         -- the orbit the run ended in
  easy       boolean  not null default false                           -- flown on Easy, which pays half points
);

create index if not exists chase_scores_day on public.chase_scores (day, score desc);

alter table public.chase_scores enable row level security;

drop policy if exists "anyone can read" on public.chase_scores;
create policy "anyone can read" on public.chase_scores for select to anon using (true);

drop policy if exists "anyone can add" on public.chase_scores;
create policy "anyone can add" on public.chase_scores for insert to anon with check (true);

-- the website may read, and may write these five columns only: the row number and the time are set here, not by the visitor
revoke all on public.chase_scores from anon;
grant select on public.chase_scores to anon;
grant insert (day, name, score, orbit, easy) on public.chase_scores to anon;

-- guard: at most 60 new scores a minute across everyone, and only for today's orbit (one day of slack either side for time zones)
create or replace function public.chase_scores_guard() returns trigger language plpgsql as $$
begin
  if (select count(*) from public.chase_scores where created_at > now() - interval '1 minute') >= 60 then
    raise exception 'too many scores right now, try again in a minute';
  end if;
  if new.day not between (now() at time zone 'utc')::date - 1 and (now() at time zone 'utc')::date + 1 then
    raise exception 'that is not today''s orbit';
  end if;
  return new;
end $$;

drop trigger if exists chase_scores_guard on public.chase_scores;
create trigger chase_scores_guard before insert on public.chase_scores
  for each row execute function public.chase_scores_guard();

-- To remove an entry later (in the Supabase dashboard, not from the website):
-- delete from public.chase_scores where name = 'XXX';
