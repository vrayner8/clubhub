-- ClubHub database setup.
-- Run this whole file once in Supabase: SQL Editor > New query > paste > Run.
-- It is safe to run on a fresh project only (it creates tables, not migrations).

-- ─────────────────────────────────────────────────────────────
-- Tables
-- ─────────────────────────────────────────────────────────────

-- Public profile: names are shown to teammates.
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  first_name text not null default '',
  last_name text not null default '',
  created_at timestamptz not null default now()
);

-- Phone numbers live in their own table so only officers can read them.
create table public.profile_phones (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  phone text not null default ''
);

create table public.teams (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 80),
  color text not null default '#2563eb' check (color ~ '^#[0-9a-fA-F]{6}$'),
  join_code text not null unique,
  creator_id uuid not null references public.profiles (id) on delete cascade,
  dues_link text check (dues_link is null or dues_link ~* '^https?://'),
  created_at timestamptz not null default now()
);

-- role: creator (the president) | officer | member
-- status: pending (asked to join) | approved
create table public.team_members (
  team_id uuid not null references public.teams (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'member' check (role in ('creator', 'officer', 'member')),
  status text not null default 'pending' check (status in ('pending', 'approved')),
  created_at timestamptz not null default now(),
  primary key (team_id, user_id)
);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(trim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index messages_team_created on public.messages (team_id, created_at desc);

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 150),
  body text not null default '' check (char_length(body) <= 5000),
  created_at timestamptz not null default now()
);
create index announcements_team_created on public.announcements (team_id, created_at desc);

create table public.events (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  created_by uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 150),
  starts_at timestamptz not null,
  location text not null default '',
  description text not null default '' check (char_length(description) <= 5000),
  created_at timestamptz not null default now()
);
create index events_team_starts on public.events (team_id, starts_at);

create table public.rsvps (
  event_id uuid not null references public.events (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  status text not null check (status in ('going', 'maybe', 'not_going')),
  updated_at timestamptz not null default now(),
  primary key (event_id, user_id)
);

-- No row = not paid. pending = member said "I've paid". paid = officer confirmed.
create table public.dues_payments (
  team_id uuid not null references public.teams (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  status text not null check (status in ('pending', 'paid')),
  claimed_at timestamptz,
  confirmed_at timestamptz,
  confirmed_by uuid references public.profiles (id) on delete set null,
  primary key (team_id, user_id)
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  team_id uuid references public.teams (id) on delete cascade,
  kind text not null,
  body text not null,
  link text not null default '/',
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create index notifications_user_created on public.notifications (user_id, created_at desc);

-- ─────────────────────────────────────────────────────────────
-- New accounts: copy the name and phone from sign-up into profiles
-- ─────────────────────────────────────────────────────────────

create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into profiles (id, first_name, last_name)
  values (
    new.id,
    coalesce(trim(new.raw_user_meta_data ->> 'first_name'), ''),
    coalesce(trim(new.raw_user_meta_data ->> 'last_name'), '')
  );
  insert into profile_phones (user_id, phone)
  values (new.id, coalesce(trim(new.raw_user_meta_data ->> 'phone'), ''));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Accounts created before this script was run get profiles too.
insert into public.profiles (id, first_name, last_name)
select id,
       coalesce(trim(raw_user_meta_data ->> 'first_name'), ''),
       coalesce(trim(raw_user_meta_data ->> 'last_name'), '')
from auth.users
on conflict (id) do nothing;

insert into public.profile_phones (user_id, phone)
select id, coalesce(trim(raw_user_meta_data ->> 'phone'), '')
from auth.users
on conflict (user_id) do nothing;

-- ─────────────────────────────────────────────────────────────
-- Helper functions (security definer so policies don't loop)
-- ─────────────────────────────────────────────────────────────

-- The signed-in user's role on a team, or null if not an approved member.
create function public.my_role(t uuid)
returns text
language sql stable security definer set search_path = public
as $$
  select role from team_members
  where team_id = t and user_id = auth.uid() and status = 'approved';
$$;

create function public.is_member(t uuid)
returns boolean
language sql stable security definer set search_path = public
as $$ select public.my_role(t) is not null; $$;

create function public.is_officer(t uuid)
returns boolean
language sql stable security definer set search_path = public
as $$ select coalesce(public.my_role(t) in ('creator', 'officer'), false); $$;

create function public.is_creator(t uuid)
returns boolean
language sql stable security definer set search_path = public
as $$ select coalesce(public.my_role(t) = 'creator', false); $$;

-- True if the signed-in user has any membership row (pending or approved).
create function public.has_membership(t uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from team_members where team_id = t and user_id = auth.uid());
$$;

-- Names are visible to yourself and to approved teammates
-- (including people who have asked to join one of your teams).
create function public.can_see_profile(target uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select target = auth.uid() or exists (
    select 1
    from team_members mine
    join team_members theirs on theirs.team_id = mine.team_id
    where mine.user_id = auth.uid()
      and mine.status = 'approved'
      and theirs.user_id = target
  );
$$;

-- Phone numbers are visible to yourself and to officers of a team you are on.
create function public.can_see_phone(target uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select target = auth.uid() or exists (
    select 1
    from team_members mine
    join team_members theirs on theirs.team_id = mine.team_id
    where mine.user_id = auth.uid()
      and mine.status = 'approved'
      and mine.role in ('creator', 'officer')
      and theirs.user_id = target
  );
$$;

create function public.full_name(u uuid)
returns text
language sql stable security definer set search_path = public
as $$
  select coalesce(nullif(trim(first_name || ' ' || last_name), ''), 'A teammate')
  from profiles where id = u;
$$;

-- Sends a notification to approved members of a team with one of the given roles.
create function public.notify_team(
  p_team uuid, p_roles text[], p_exclude uuid, p_kind text, p_body text, p_link text
)
returns void
language sql security definer set search_path = public
as $$
  insert into notifications (user_id, team_id, kind, body, link)
  select user_id, p_team, p_kind, p_body, p_link
  from team_members
  where team_id = p_team
    and status = 'approved'
    and role = any (p_roles)
    and user_id is distinct from p_exclude;
$$;

create function public.notify_user(
  p_user uuid, p_team uuid, p_kind text, p_body text, p_link text
)
returns void
language sql security definer set search_path = public
as $$
  insert into notifications (user_id, team_id, kind, body, link)
  values (p_user, p_team, p_kind, p_body, p_link);
$$;

-- Only the database itself may send notifications.
revoke execute on function public.notify_team(uuid, text[], uuid, text, text, text) from public, anon, authenticated;
revoke execute on function public.notify_user(uuid, uuid, text, text, text) from public, anon, authenticated;

-- ─────────────────────────────────────────────────────────────
-- Actions the app calls (supabase.rpc)
-- ─────────────────────────────────────────────────────────────

-- Create a team; the caller becomes its creator (president).
create function public.create_team(p_name text, p_color text)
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
    -- 6 characters, skipping look-alikes such as 0/O and 1/I.
    select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + floor(random() * 32)::int, 1), '')
      into v_code
      from generate_series(1, 6);
    exit when not exists (select 1 from teams where join_code = v_code);
  end loop;

  insert into teams (name, color, join_code, creator_id)
  values (trim(p_name), coalesce(p_color, '#2563eb'), v_code, auth.uid())
  returning id into v_id;

  insert into team_members (team_id, user_id, role, status)
  values (v_id, auth.uid(), 'creator', 'approved');

  return v_id;
end;
$$;

-- Ask to join a team with its code. The creator must approve.
create function public.request_join(p_code text)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_team teams%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Please log in first.';
  end if;
  select * into v_team from teams where join_code = upper(trim(p_code));
  if not found then
    raise exception 'No team found with that code. Check it and try again.';
  end if;
  if exists (select 1 from team_members where team_id = v_team.id and user_id = auth.uid()) then
    return v_team.id;  -- already a member or already asked
  end if;

  insert into team_members (team_id, user_id, role, status)
  values (v_team.id, auth.uid(), 'member', 'pending');

  perform notify_team(
    v_team.id, array['creator'], null, 'join_request',
    full_name(auth.uid()) || ' asked to join ' || v_team.name,
    '/teams/' || v_team.id || '/roster'
  );
  return v_team.id;
end;
$$;

-- Creator approves or denies a join request.
create function public.respond_join_request(p_team uuid, p_user uuid, p_approve boolean)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_name text;
begin
  if not is_creator(p_team) then
    raise exception 'Only the team president can approve join requests.';
  end if;
  select name into v_name from teams where id = p_team;

  if p_approve then
    update team_members set status = 'approved'
    where team_id = p_team and user_id = p_user and status = 'pending';
    if found then
      perform notify_user(p_user, p_team, 'join_approved',
        'You were approved to join ' || v_name, '/teams/' || p_team);
    end if;
  else
    delete from team_members
    where team_id = p_team and user_id = p_user and status = 'pending';
    if found then
      perform notify_user(p_user, null, 'join_denied',
        'Your request to join ' || v_name || ' was declined', '/');
    end if;
  end if;
end;
$$;

-- Creator promotes a member to officer or demotes an officer to member.
create function public.set_member_role(p_team uuid, p_user uuid, p_role text)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not is_creator(p_team) then
    raise exception 'Only the team president can change officers.';
  end if;
  if p_role not in ('officer', 'member') then
    raise exception 'Role must be officer or member.';
  end if;
  update team_members set role = p_role
  where team_id = p_team and user_id = p_user
    and status = 'approved' and role <> 'creator';
end;
$$;

-- Officers remove members. Only the creator can remove an officer.
-- Nobody can remove the creator.
create function public.remove_member(p_team uuid, p_user uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_role text;
begin
  if not is_officer(p_team) then
    raise exception 'Only officers can remove members.';
  end if;
  select role into v_role from team_members
  where team_id = p_team and user_id = p_user and status = 'approved';
  if v_role is null then
    return;
  end if;
  if v_role = 'creator' then
    raise exception 'The team president cannot be removed.';
  end if;
  if v_role = 'officer' and not is_creator(p_team) then
    raise exception 'Only the team president can remove an officer.';
  end if;

  delete from team_members where team_id = p_team and user_id = p_user;
  delete from dues_payments where team_id = p_team and user_id = p_user;
  delete from rsvps r using events e
  where r.event_id = e.id and e.team_id = p_team and r.user_id = p_user;
end;
$$;

-- Member says "I've paid". Officers get notified to check.
create function public.claim_dues(p_team uuid)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not is_member(p_team) then
    raise exception 'You are not on this team.';
  end if;
  if exists (select 1 from dues_payments
             where team_id = p_team and user_id = auth.uid() and status = 'paid') then
    return;
  end if;

  insert into dues_payments (team_id, user_id, status, claimed_at)
  values (p_team, auth.uid(), 'pending', now())
  on conflict (team_id, user_id) do update set status = 'pending', claimed_at = now();

  perform notify_team(
    p_team, array['creator', 'officer'], auth.uid(), 'dues_claim',
    full_name(auth.uid()) || ' says they paid dues. Please confirm.',
    '/teams/' || p_team || '/dues'
  );
end;
$$;

-- Officer confirms a member's payment (or marks them paid directly).
create function public.confirm_dues(p_team uuid, p_user uuid)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not is_officer(p_team) then
    raise exception 'Only officers can confirm dues.';
  end if;
  if not exists (select 1 from team_members
                 where team_id = p_team and user_id = p_user and status = 'approved') then
    raise exception 'That person is not on this team.';
  end if;

  insert into dues_payments (team_id, user_id, status, confirmed_at, confirmed_by)
  values (p_team, p_user, 'paid', now(), auth.uid())
  on conflict (team_id, user_id) do update
    set status = 'paid', confirmed_at = now(), confirmed_by = auth.uid();

  perform notify_user(p_user, p_team, 'dues_confirmed',
    'Your dues payment was confirmed', '/teams/' || p_team || '/dues');
end;
$$;

-- Officer sets a member back to unpaid (for example, the payment wasn't found).
create function public.reset_dues(p_team uuid, p_user uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_status text;
begin
  if not is_officer(p_team) then
    raise exception 'Only officers can change dues.';
  end if;
  delete from dues_payments where team_id = p_team and user_id = p_user
  returning status into v_status;
  if v_status = 'pending' then
    perform notify_user(p_user, p_team, 'dues_not_confirmed',
      'An officer could not confirm your dues payment yet. Check with your treasurer.',
      '/teams/' || p_team || '/dues');
  end if;
end;
$$;

-- Officer starts a new dues period: everyone goes back to unpaid.
create function public.reset_all_dues(p_team uuid)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not is_officer(p_team) then
    raise exception 'Only officers can change dues.';
  end if;
  delete from dues_payments where team_id = p_team;
end;
$$;

-- ─────────────────────────────────────────────────────────────
-- Notify the team about new announcements and events
-- ─────────────────────────────────────────────────────────────

create function public.on_announcement_created()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  perform notify_team(new.team_id, array['creator', 'officer', 'member'], new.author_id,
    'announcement', 'New announcement: ' || new.title,
    '/teams/' || new.team_id || '/announcements');
  return new;
end;
$$;

create trigger announcement_created
  after insert on public.announcements
  for each row execute function public.on_announcement_created();

create function public.on_event_created()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  perform notify_team(new.team_id, array['creator', 'officer', 'member'], new.created_by,
    'event', 'New event: ' || new.title,
    '/teams/' || new.team_id || '/events');
  return new;
end;
$$;

create trigger event_created
  after insert on public.events
  for each row execute function public.on_event_created();

-- ─────────────────────────────────────────────────────────────
-- Row Level Security
-- ─────────────────────────────────────────────────────────────

alter table public.profiles enable row level security;
alter table public.profile_phones enable row level security;
alter table public.teams enable row level security;
alter table public.team_members enable row level security;
alter table public.messages enable row level security;
alter table public.announcements enable row level security;
alter table public.events enable row level security;
alter table public.rsvps enable row level security;
alter table public.dues_payments enable row level security;
alter table public.notifications enable row level security;

-- profiles
create policy "See teammates' names" on public.profiles
  for select to authenticated using (public.can_see_profile(id));
create policy "Edit own name" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
revoke update on public.profiles from anon, authenticated;
grant update (first_name, last_name) on public.profiles to authenticated;

-- profile_phones
create policy "Officers see phone numbers" on public.profile_phones
  for select to authenticated using (public.can_see_phone(user_id));
create policy "Edit own phone" on public.profile_phones
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke update on public.profile_phones from anon, authenticated;
grant update (phone) on public.profile_phones to authenticated;

-- teams (created through create_team)
create policy "See teams you belong to" on public.teams
  for select to authenticated using (public.has_membership(id));
create policy "Officers edit team settings" on public.teams
  for update to authenticated using (public.is_officer(id)) with check (public.is_officer(id));
create policy "Creator deletes team" on public.teams
  for delete to authenticated using (public.is_creator(id));
revoke update on public.teams from anon, authenticated;
grant update (name, color, dues_link) on public.teams to authenticated;

-- team_members (changed through the functions above)
create policy "See your team's members" on public.team_members
  for select to authenticated using (user_id = auth.uid() or public.is_member(team_id));
create policy "Leave a team or cancel a request" on public.team_members
  for delete to authenticated using (user_id = auth.uid() and role <> 'creator');

-- messages
create policy "Members read chat" on public.messages
  for select to authenticated using (public.is_member(team_id));
create policy "Members post in chat" on public.messages
  for insert to authenticated with check (user_id = auth.uid() and public.is_member(team_id));

-- announcements
create policy "Members read announcements" on public.announcements
  for select to authenticated using (public.is_member(team_id));
create policy "Officers post announcements" on public.announcements
  for insert to authenticated with check (author_id = auth.uid() and public.is_officer(team_id));
create policy "Officers delete announcements" on public.announcements
  for delete to authenticated using (public.is_officer(team_id));

-- events
create policy "Members see events" on public.events
  for select to authenticated using (public.is_member(team_id));
create policy "Officers create events" on public.events
  for insert to authenticated with check (created_by = auth.uid() and public.is_officer(team_id));
create policy "Officers delete events" on public.events
  for delete to authenticated using (public.is_officer(team_id));

-- rsvps
create policy "Members see RSVPs" on public.rsvps
  for select to authenticated
  using (exists (select 1 from public.events e where e.id = event_id and public.is_member(e.team_id)));
create policy "Members RSVP for themselves" on public.rsvps
  for insert to authenticated
  with check (user_id = auth.uid()
    and exists (select 1 from public.events e where e.id = event_id and public.is_member(e.team_id)));
create policy "Members change their RSVP" on public.rsvps
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid()
    and exists (select 1 from public.events e where e.id = event_id and public.is_member(e.team_id)));
create policy "Members remove their RSVP" on public.rsvps
  for delete to authenticated using (user_id = auth.uid());

-- dues_payments (changed through the functions above)
create policy "See own dues, officers see all" on public.dues_payments
  for select to authenticated using (user_id = auth.uid() or public.is_officer(team_id));

-- notifications (created by the database)
create policy "See own notifications" on public.notifications
  for select to authenticated using (user_id = auth.uid());
create policy "Mark own notifications read" on public.notifications
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "Delete own notifications" on public.notifications
  for delete to authenticated using (user_id = auth.uid());
revoke update on public.notifications from anon, authenticated;
grant update (read) on public.notifications to authenticated;

-- ─────────────────────────────────────────────────────────────
-- Live updates for chat and the notification bell
-- ─────────────────────────────────────────────────────────────

alter publication supabase_realtime add table public.messages, public.notifications;
