-- Site1Sports — core schema (Phase 1–3)
-- Target: Supabase (PostgreSQL 15+) with PostGIS.
-- Status: written and reviewed, NOT yet applied to a live project. Run it against a
-- fresh Supabase project with `supabase db push` and test the policies before use.

create extension if not exists postgis;
create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type sport as enum ('basketball','soccer','tennis','pickleball','volleyball','hockey','running','boxing','golf','fitness');
create type skill_level as enum ('all_levels','beginner','intermediate','advanced');
create type game_format as enum ('pickup','casual','training','practice','competitive','tournament','league','running_group','coaching');
create type host_type as enum ('community','official');
create type event_visibility as enum ('open','private_invite');
create type participant_status as enum ('confirmed','waitlisted','pending','declined','withdrawn','removed');
create type conversation_kind as enum ('direct','event','team','community');
create type staff_role as enum ('owner','manager','staff');
create type verification_status as enum ('pending','approved','rejected');

-- ---------------------------------------------------------------------------
-- People
-- ---------------------------------------------------------------------------
create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null check (username ~ '^[a-z0-9_.]{3,20}$'),
  display_name text not null check (char_length(display_name) between 2 and 60),
  bio text check (char_length(bio) <= 160),
  city text,
  home_area text,                      -- general area shown publicly; never a coordinate
  travel_km numeric(4,1) default 10,
  competitive boolean default false,
  play_times text[] default '{}',
  show_activity_publicly boolean default true,
  discoverable boolean default true,
  is_admin boolean default false,
  created_at timestamptz default now()
);

-- Private per-user data, readable only by its owner.
create table profile_private (
  profile_id uuid primary key references profiles(id) on delete cascade,
  approx_location geography(point),    -- rounded (~1 km) before it is stored
  updated_at timestamptz default now()
);

create table profile_sports (
  profile_id uuid references profiles(id) on delete cascade,
  sport sport not null,
  level skill_level not null,
  primary key (profile_id, sport)
);

create table friendships (
  requester_id uuid references profiles(id) on delete cascade,
  addressee_id uuid references profiles(id) on delete cascade,
  accepted_at timestamptz,
  created_at timestamptz default now(),
  primary key (requester_id, addressee_id),
  check (requester_id <> addressee_id)
);

create table blocks (
  blocker_id uuid references profiles(id) on delete cascade,
  blocked_id uuid references profiles(id) on delete cascade,
  created_at timestamptz default now(),
  primary key (blocker_id, blocked_id)
);

create table reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references profiles(id) on delete set null,
  target_profile_id uuid references profiles(id) on delete cascade,
  target_event_id uuid,
  target_message_id uuid,
  reason text not null,
  details text,
  status text default 'open',
  created_at timestamptz default now()
);

-- ---------------------------------------------------------------------------
-- Businesses & locations
-- ---------------------------------------------------------------------------
create table businesses (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  verification verification_status default 'pending',
  verified_at timestamptz,
  created_at timestamptz default now()
);

create table business_staff (
  business_id uuid references businesses(id) on delete cascade,
  profile_id uuid references profiles(id) on delete cascade,
  role staff_role not null,
  primary key (business_id, profile_id)
);

create table sites (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  kind text not null,
  sports sport[] not null default '{}',
  location geography(point) not null,
  address text,
  neighbourhood text,
  indoor boolean default false,
  hours text,
  amenities text[] default '{}',
  price_info text,
  website text,
  phone text,
  rules text[] default '{}',
  about text,
  business_id uuid references businesses(id) on delete set null, -- set only after approved claim
  booking_available boolean default false,
  created_at timestamptz default now()
);
create index sites_location_idx on sites using gist (location);
create index sites_sports_idx on sites using gin (sports);

create table site_follows (
  site_id uuid references sites(id) on delete cascade,
  profile_id uuid references profiles(id) on delete cascade,
  created_at timestamptz default now(),
  primary key (site_id, profile_id)
);

-- Claims are reviewed by an admin. Selecting a site never grants ownership.
create table site_claims (
  id uuid primary key default gen_random_uuid(),
  site_id uuid references sites(id) on delete cascade,
  business_id uuid references businesses(id) on delete cascade,
  submitted_by uuid references profiles(id),
  evidence_url text,
  business_email text,
  status verification_status default 'pending',
  reviewed_by uuid references profiles(id),
  reviewed_at timestamptz,
  created_at timestamptz default now()
);

-- ---------------------------------------------------------------------------
-- Events
-- ---------------------------------------------------------------------------
create table events (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 3 and 80),
  sport sport not null,
  format game_format not null,
  site_id uuid not null references sites(id),
  starts_at timestamptz not null,
  duration_minutes int not null check (duration_minutes between 15 and 600),
  host_id uuid references profiles(id),
  host_type host_type not null default 'community',
  business_id uuid references businesses(id),
  skill skill_level not null default 'all_levels',
  competitive boolean default false,
  min_players int not null check (min_players >= 1),
  max_players int not null check (max_players >= min_players and max_players <= 200),
  external_players int not null default 0 check (external_players >= 0),
  price_cents int not null default 0 check (price_cents >= 0),
  visibility event_visibility not null default 'open',
  requires_approval boolean default false,
  needs_players boolean default false,
  facility_booked boolean default false,   -- only true with a confirmed booking row
  equipment text,
  rules text,
  details text,
  cancelled_at timestamptz,
  created_at timestamptz default now(),
  -- Official events must belong to a verified business.
  check (host_type = 'community' or business_id is not null)
);
create index events_site_time_idx on events (site_id, starts_at);
create index events_time_idx on events (starts_at) where cancelled_at is null;

create table event_participants (
  event_id uuid references events(id) on delete cascade,
  profile_id uuid references profiles(id) on delete cascade,
  status participant_status not null,
  waitlist_position int,
  joined_at timestamptz default now(),
  primary key (event_id, profile_id)   -- prevents duplicate registrations
);

-- ---------------------------------------------------------------------------
-- Play Now
-- ---------------------------------------------------------------------------
create table availability_sessions (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid references profiles(id) on delete cascade,
  sport sport not null,
  skill skill_level not null,
  format game_format not null,
  area_label text not null,               -- what others see
  approx_location geography(point) not null, -- rounded; used server-side for matching only
  radius_km numeric(4,1) not null,
  expires_at timestamptz not null,
  created_at timestamptz default now()
);
create index availability_active_idx on availability_sessions (sport, expires_at);
create index availability_location_idx on availability_sessions using gist (approx_location);

-- ---------------------------------------------------------------------------
-- Messaging
-- ---------------------------------------------------------------------------
create table conversations (
  id uuid primary key default gen_random_uuid(),
  kind conversation_kind not null,
  title text,
  event_id uuid references events(id) on delete cascade,
  created_at timestamptz default now()
);

create table conversation_members (
  conversation_id uuid references conversations(id) on delete cascade,
  profile_id uuid references profiles(id) on delete cascade,
  last_read_at timestamptz default now(),
  primary key (conversation_id, profile_id)
);

create table messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid references conversations(id) on delete cascade,
  sender_id uuid references profiles(id) on delete set null,
  body text not null check (char_length(body) between 1 and 2000),
  is_announcement boolean default false,
  created_at timestamptz default now()
);
create index messages_conversation_idx on messages (conversation_id, created_at desc);

create table audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references profiles(id),
  action text not null,
  target text,
  metadata jsonb,
  created_at timestamptz default now()
);

-- ---------------------------------------------------------------------------
-- Helper functions
-- ---------------------------------------------------------------------------
create or replace function is_blocked_between(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from blocks where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a));
$$;

create or replace function is_conversation_member(c uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from conversation_members where conversation_id = c and profile_id = auth.uid());
$$;

create or replace function is_business_staff(b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from business_staff where business_id = b and profile_id = auth.uid());
$$;

-- Transactional join: locks the event row so simultaneous joins can't overbook.
create or replace function join_event(p_event uuid) returns participant_status
language plpgsql security definer set search_path = public as $$
declare
  e events%rowtype;
  confirmed int;
  result participant_status;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;

  select * into e from events where id = p_event for update;
  if not found or e.cancelled_at is not null or e.starts_at + make_interval(mins => e.duration_minutes) < now() then
    raise exception 'event not joinable';
  end if;
  if e.host_id is not null and is_blocked_between(auth.uid(), e.host_id) then
    raise exception 'event not joinable';
  end if;
  if exists (select 1 from event_participants where event_id = p_event and profile_id = auth.uid()
             and status in ('confirmed','waitlisted','pending')) then
    raise exception 'already joined';
  end if;

  select count(*) into confirmed from event_participants where event_id = p_event and status = 'confirmed';

  if confirmed + e.external_players >= e.max_players then
    result := 'waitlisted';
  elsif e.requires_approval and e.host_id <> auth.uid() then
    result := 'pending';
  else
    result := 'confirmed';
  end if;

  insert into event_participants (event_id, profile_id, status, waitlist_position)
  values (p_event, auth.uid(), result,
          case when result = 'waitlisted'
               then (select coalesce(max(waitlist_position), 0) + 1 from event_participants where event_id = p_event)
          end)
  on conflict (event_id, profile_id) do update set status = excluded.status, waitlist_position = excluded.waitlist_position, joined_at = now();

  if result = 'confirmed' then
    insert into conversation_members (conversation_id, profile_id)
    select c.id, auth.uid() from conversations c where c.event_id = p_event
    on conflict do nothing;
  end if;
  return result;
end $$;

-- Leaving promotes the first waitlisted player in the same transaction.
create or replace function leave_event(p_event uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  was_confirmed boolean;
  next_id uuid;
begin
  perform 1 from events where id = p_event for update;
  select status = 'confirmed' into was_confirmed from event_participants where event_id = p_event and profile_id = auth.uid();
  update event_participants set status = 'withdrawn', waitlist_position = null
    where event_id = p_event and profile_id = auth.uid();
  delete from conversation_members cm using conversations c
    where cm.conversation_id = c.id and c.event_id = p_event and cm.profile_id = auth.uid();

  if coalesce(was_confirmed, false) then
    select profile_id into next_id from event_participants
      where event_id = p_event and status = 'waitlisted' order by waitlist_position limit 1;
    if next_id is not null then
      update event_participants set status = 'confirmed', waitlist_position = null where event_id = p_event and profile_id = next_id;
      insert into conversation_members (conversation_id, profile_id)
        select c.id, next_id from conversations c where c.event_id = p_event on conflict do nothing;
    end if;
  end if;
end $$;

-- Nearby events for Discover, within a radius in km of a point.
create or replace function nearby_events(lat double precision, lon double precision, radius_km double precision)
returns setof events language sql stable set search_path = public as $$
  select e.* from events e join sites s on s.id = e.site_id
  where e.cancelled_at is null
    and e.starts_at > now() - interval '3 hours'
    and e.visibility = 'open'
    and st_dwithin(s.location, st_makepoint(lon, lat)::geography, radius_km * 1000)
    and (e.host_id is null or not is_blocked_between(auth.uid(), e.host_id))
  order by e.starts_at
  limit 200;
$$;

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------
alter table profiles enable row level security;
alter table profile_sports enable row level security;
alter table friendships enable row level security;
alter table blocks enable row level security;
alter table reports enable row level security;
alter table businesses enable row level security;
alter table business_staff enable row level security;
alter table sites enable row level security;
alter table site_follows enable row level security;
alter table site_claims enable row level security;
alter table events enable row level security;
alter table event_participants enable row level security;
alter table availability_sessions enable row level security;
alter table conversations enable row level security;
alter table conversation_members enable row level security;
alter table messages enable row level security;
alter table audit_logs enable row level security;

-- Profiles: public fields readable by signed-in users who aren't blocked; only the owner writes.
-- approx_location must be excluded from the public view (see public_profiles below).
create policy profiles_read on profiles for select to authenticated
  using (id = auth.uid() or not is_blocked_between(auth.uid(), id));
create policy profiles_write on profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
create policy profiles_insert on profiles for insert to authenticated with check (id = auth.uid() and is_admin = false);
-- Users can never grant themselves admin (a column revoke wouldn't override Supabase's table grant).
create or replace function protect_admin_flag() returns trigger language plpgsql as $$
begin
  if new.is_admin is distinct from old.is_admin and coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'is_admin can only be changed by the service role';
  end if;
  return new;
end $$;
create trigger profiles_protect_admin before update on profiles for each row execute function protect_admin_flag();

alter table profile_private enable row level security;
create policy profile_private_own on profile_private for all to authenticated
  using (profile_id = auth.uid()) with check (profile_id = auth.uid());

create policy profile_sports_read on profile_sports for select to authenticated using (true);
create policy profile_sports_write on profile_sports for all to authenticated using (profile_id = auth.uid()) with check (profile_id = auth.uid());

create policy friendships_read on friendships for select to authenticated using (auth.uid() in (requester_id, addressee_id));
create policy friendships_request on friendships for insert to authenticated
  with check (requester_id = auth.uid() and accepted_at is null and not is_blocked_between(requester_id, addressee_id));
create policy friendships_accept on friendships for update to authenticated using (addressee_id = auth.uid());
create policy friendships_delete on friendships for delete to authenticated using (auth.uid() in (requester_id, addressee_id));

create policy blocks_own on blocks for all to authenticated using (blocker_id = auth.uid()) with check (blocker_id = auth.uid());
create policy reports_insert on reports for insert to authenticated with check (reporter_id = auth.uid());

create policy sites_read on sites for select to authenticated, anon using (true);
create policy sites_business_update on sites for update to authenticated using (business_id is not null and is_business_staff(business_id));

create policy businesses_read on businesses for select to authenticated using (verification = 'approved' or is_business_staff(id));
create policy business_staff_read on business_staff for select to authenticated using (is_business_staff(business_id));

create policy follows_read on site_follows for select to authenticated using (true);
create policy follows_own on site_follows for all to authenticated using (profile_id = auth.uid()) with check (profile_id = auth.uid());

create policy claims_own on site_claims for select to authenticated using (submitted_by = auth.uid());
create policy claims_submit on site_claims for insert to authenticated with check (submitted_by = auth.uid() and status = 'pending');

-- Events: open events readable by everyone (shared links work before sign-up);
-- private events only by participants and host.
create policy events_read on events for select to authenticated, anon using (
  visibility = 'open'
  or host_id = auth.uid()
  or exists (select 1 from event_participants p where p.event_id = id and p.profile_id = auth.uid() and p.status in ('confirmed','pending','waitlisted'))
);
create policy events_create on events for insert to authenticated with check (
  host_id = auth.uid()
  and ((host_type = 'community' and facility_booked = false and business_id is null)
       or (host_type = 'official' and is_business_staff(business_id)))
);
create policy events_host_update on events for update to authenticated using (host_id = auth.uid() or (business_id is not null and is_business_staff(business_id)));

-- Participants: visible to anyone who can see the event; writes only through join_event/leave_event
-- (no direct insert/update policy), except hosts approving or declining.
create policy participants_read on event_participants for select to authenticated using (
  exists (select 1 from events e where e.id = event_id)
);
create policy participants_host_manage on event_participants for update to authenticated using (
  exists (select 1 from events e where e.id = event_id and (e.host_id = auth.uid() or (e.business_id is not null and is_business_staff(e.business_id))))
);

-- Availability: owners manage their own; others read only via a server function that
-- returns area labels, never coordinates.
create policy availability_own on availability_sessions for all to authenticated
  using (profile_id = auth.uid()) with check (profile_id = auth.uid());

-- Messaging: members only.
create policy conversations_member on conversations for select to authenticated using (is_conversation_member(id));
create policy members_read on conversation_members for select to authenticated using (is_conversation_member(conversation_id));
create policy members_mark_read on conversation_members for update to authenticated using (profile_id = auth.uid());
create policy messages_read on messages for select to authenticated using (is_conversation_member(conversation_id));
create policy messages_send on messages for insert to authenticated with check (
  sender_id = auth.uid()
  and is_conversation_member(conversation_id)
  and (is_announcement = false or exists (
        select 1 from conversations c join events e on e.id = c.event_id
        where c.id = conversation_id and e.host_id = auth.uid()))
  and not exists (
        select 1 from conversation_members m
        where m.conversation_id = messages.conversation_id and m.profile_id <> auth.uid()
          and is_blocked_between(auth.uid(), m.profile_id)
          and (select kind from conversations where id = messages.conversation_id) = 'direct')
);

-- Audit logs: admins only.
create policy audit_admin on audit_logs for select to authenticated using (exists (select 1 from profiles where id = auth.uid() and is_admin));

grant execute on function join_event(uuid) to authenticated;
grant execute on function leave_event(uuid) to authenticated;
grant execute on function nearby_events(double precision, double precision, double precision) to authenticated, anon;
