-- ClubHub update 2: event types, game scores and stats, team sport,
-- jersey numbers and extra team colors.
-- Run this once in Supabase: SQL Editor > New query > paste > Run.
-- (Run it after schema.sql. On a brand-new project, run schema.sql first.)

-- ─────────────────────────────────────────────────────────────
-- Jersey numbers (optional, 0-999)
-- ─────────────────────────────────────────────────────────────

alter table public.profiles
  add column jersey_number text
  check (jersey_number is null or jersey_number ~ '^[0-9]{1,3}$');

grant update (jersey_number) on public.profiles to authenticated;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_jersey text := trim(new.raw_user_meta_data ->> 'jersey_number');
begin
  insert into profiles (id, first_name, last_name, jersey_number)
  values (
    new.id,
    coalesce(trim(new.raw_user_meta_data ->> 'first_name'), ''),
    coalesce(trim(new.raw_user_meta_data ->> 'last_name'), ''),
    case when v_jersey ~ '^[0-9]{1,3}$' then v_jersey end
  );
  insert into profile_phones (user_id, phone)
  values (new.id, coalesce(trim(new.raw_user_meta_data ->> 'phone'), ''));
  return new;
end;
$$;

-- ─────────────────────────────────────────────────────────────
-- Team sport and the stats the president chose to track
-- ─────────────────────────────────────────────────────────────

alter table public.teams
  add column sport text check (sport is null or char_length(sport) <= 40),
  add column stat_keys text[] not null default '{}'
    check (cardinality(stat_keys) <= 40),
  -- Optional second and third team colors (the main one is "color").
  add column color2 text check (color2 is null or color2 ~ '^#[0-9a-fA-F]{6}$'),
  add column color3 text check (color3 is null or color3 ~ '^#[0-9a-fA-F]{6}$');

grant update (color2, color3) on public.teams to authenticated;

drop function public.create_team(text, text);

create function public.create_team(
  p_name text,
  p_color text,
  p_sport text default null,
  p_stat_keys text[] default '{}',
  p_color2 text default null,
  p_color3 text default null
)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_id uuid;
  v_code text;
begin
  if auth.uid() is null then
    raise exception 'Please log in first.';
  end if;
  loop
    select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + floor(random() * 32)::int, 1), '')
      into v_code
      from generate_series(1, 6);
    exit when not exists (select 1 from teams where join_code = v_code);
  end loop;

  insert into teams (name, color, color2, color3, join_code, creator_id, sport, stat_keys)
  values (trim(p_name), coalesce(p_color, '#2563eb'), nullif(p_color2, ''), nullif(p_color3, ''),
          v_code, auth.uid(), nullif(trim(p_sport), ''), coalesce(p_stat_keys, '{}'))
  returning id into v_id;

  insert into team_members (team_id, user_id, role, status)
  values (v_id, auth.uid(), 'creator', 'approved');

  return v_id;
end;
$$;

-- Only the president changes the sport and tracked stats.
create function public.set_team_sport(p_team uuid, p_sport text, p_stat_keys text[])
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not is_creator(p_team) then
    raise exception 'Only the team president can change the sport and stats.';
  end if;
  update teams
  set sport = nullif(trim(p_sport), ''), stat_keys = coalesce(p_stat_keys, '{}')
  where id = p_team;
end;
$$;

-- ─────────────────────────────────────────────────────────────
-- Event types and final scores
-- ─────────────────────────────────────────────────────────────

alter table public.events
  add column event_type text not null default 'practice'
    check (event_type in ('practice', 'game', 'social')),
  add column team_score int check (team_score >= 0),
  add column opponent_score int check (opponent_score >= 0);

create or replace function public.on_event_created()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  perform notify_team(new.team_id, array['creator', 'officer', 'member'], new.created_by,
    'event', 'New ' || new.event_type || ': ' || new.title,
    '/teams/' || new.team_id || '/events');
  return new;
end;
$$;

-- ─────────────────────────────────────────────────────────────
-- Per-player game stats. One row = that player played in that game.
-- stats is an object like {"goals": 2, "assists": 1}.
-- ─────────────────────────────────────────────────────────────

create table public.game_stats (
  event_id uuid not null references public.events (id) on delete cascade,
  team_id uuid not null references public.teams (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  stats jsonb not null default '{}'::jsonb,
  primary key (event_id, user_id)
);
create index game_stats_team on public.game_stats (team_id);

alter table public.game_stats enable row level security;

create policy "Members see stats" on public.game_stats
  for select to authenticated using (public.is_member(team_id));

-- Officers save a game's final score and every player's stats in one step.
-- p_stats: {"<user id>": {"goals": 2, "assists": 1}, ...} for players who played.
create function public.save_game_results(
  p_event uuid,
  p_team_score int,
  p_opponent_score int,
  p_stats jsonb
)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_event events%rowtype;
begin
  select * into v_event from events where id = p_event;
  if not found or not is_officer(v_event.team_id) then
    raise exception 'Only officers can enter game results.';
  end if;
  if v_event.event_type <> 'game' then
    raise exception 'Results can only be entered for games.';
  end if;
  if coalesce(jsonb_typeof(p_stats), 'object') <> 'object' then
    raise exception 'Stats must be an object keyed by player.';
  end if;

  update events
  set team_score = p_team_score, opponent_score = p_opponent_score
  where id = p_event;

  delete from game_stats where event_id = p_event;

  insert into game_stats (event_id, team_id, user_id, stats)
  select
    p_event,
    v_event.team_id,
    player.key::uuid,
    coalesce(
      (select jsonb_object_agg(s.key, s.value)
       from jsonb_each(case when jsonb_typeof(player.value) = 'object'
                            then player.value else '{}'::jsonb end) s
       where jsonb_typeof(s.value) = 'number' and char_length(s.key) <= 60),
      '{}'::jsonb)
  from jsonb_each(coalesce(p_stats, '{}'::jsonb)) player
  where exists (
    select 1 from team_members tm
    where tm.team_id = v_event.team_id
      and tm.user_id = player.key::uuid
      and tm.status = 'approved'
  );
end;
$$;
