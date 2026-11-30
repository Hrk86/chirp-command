-- Chirp Command highscores. Paste into Supabase: SQL Editor > New query > Run.
-- Visitors may only ADD a score and READ the list. Nobody can edit or delete through the website.

create table if not exists public.highscores (
  id         bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  mission    smallint not null check (mission between 0 and 7),          -- 1-7 = campaign, 0 = Operations (endless)
  name       text     not null check (name ~ '^[A-Z0-9]{3}$'),           -- three arcade initials
  score      integer  not null check (score >= 0),
  stars      smallint not null default 0 check (stars between 0 and 3),
  -- plausibility caps: well above what a perfect run scores, so faked absurd numbers are refused
  constraint plausible_score check (score <= case mission
    when 0 then 5000000 when 1 then 30000 when 2 then 20000 when 3 then 30000
    when 4 then 35000  when 5 then 60000 when 6 then 50000 else 50000 end)
);

create index if not exists highscores_board on public.highscores (mission, score desc);

alter table public.highscores enable row level security;

drop policy if exists "anyone can read" on public.highscores;
create policy "anyone can read" on public.highscores for select to anon using (true);

drop policy if exists "anyone can add" on public.highscores;
create policy "anyone can add" on public.highscores for insert to anon with check (true);

grant select, insert on public.highscores to anon;

-- flood guard: at most 30 new scores per minute across everyone
create or replace function public.highscores_flood_guard() returns trigger language plpgsql as $$
begin
  if (select count(*) from public.highscores where created_at > now() - interval '1 minute') >= 30 then
    raise exception 'too many scores right now, try again in a minute';
  end if;
  return new;
end $$;

drop trigger if exists highscores_flood_guard on public.highscores;
create trigger highscores_flood_guard before insert on public.highscores
  for each row execute function public.highscores_flood_guard();

-- To remove a cheater later (in the Supabase dashboard, not from the website):
-- delete from public.highscores where name = 'XXX';
