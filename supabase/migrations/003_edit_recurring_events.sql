-- ClubHub update 3: officers can edit events, and events can repeat weekly.
-- Run this once in Supabase: SQL Editor > New query > paste > Run.
-- (Run it after 002_events_stats.sql.)

-- Weekly events are separate rows that share a series_id, so each week has
-- its own RSVPs.
alter table public.events add column series_id uuid;
create index events_series on public.events (series_id, starts_at);

-- Officers edit an event. With p_whole_series, the change also applies to
-- every later event in the same weekly series, and a time change moves them
-- all by the same amount (for example, 6pm to 7pm, or Tuesdays to Wednesdays).
create function public.update_event(
  p_event uuid,
  p_title text,
  p_event_type text,
  p_starts_at timestamptz,
  p_location text,
  p_description text,
  p_whole_series boolean default false
)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_event events%rowtype;
  v_shift interval;
begin
  select * into v_event from events where id = p_event;
  if not found or not is_officer(v_event.team_id) then
    raise exception 'Only officers can edit events.';
  end if;

  v_shift := p_starts_at - v_event.starts_at;

  update events
  set title = trim(p_title),
      event_type = p_event_type,
      starts_at = starts_at + v_shift,
      location = coalesce(trim(p_location), ''),
      description = coalesce(trim(p_description), '')
  where team_id = v_event.team_id
    and (
      id = p_event
      or (p_whole_series
          and v_event.series_id is not null
          and series_id = v_event.series_id
          and starts_at >= v_event.starts_at)
    );
end;
$$;

-- Announce a weekly series once instead of once per week.
create or replace function public.on_event_created()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if new.series_id is not null and new.starts_at > (
    select min(starts_at) from events where series_id = new.series_id
  ) then
    return new;
  end if;

  perform notify_team(new.team_id, array['creator', 'officer', 'member'], new.created_by,
    'event',
    'New ' || case when new.series_id is not null then 'weekly ' else '' end
      || new.event_type || ': ' || new.title,
    '/teams/' || new.team_id || '/events');
  return new;
end;
$$;
