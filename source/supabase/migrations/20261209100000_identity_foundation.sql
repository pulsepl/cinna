-- Cinna · Sprint 1 · Identity foundation
--
-- House rules for every migration (docs/DATABASE_SCHEMA.md explains them):
--   1. Apps never read or write tables directly. They call the functions in the *_api migrations,
--      which validate input, check permissions and give the website and the iOS app identical rules.
--   2. Row-level security is on for every table, with owner-only policies as a second line of defence.
--   3. Tables and functions are private when created. This migration removes Supabase's default grants,
--      so anything the apps can reach has been granted on purpose, in a migration, in code review.

-- 1 · Private by default ------------------------------------------------------------------------------
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on functions from anon, authenticated;
alter default privileges for role postgres revoke execute on functions from public;

-- 2 · Types -------------------------------------------------------------------------------------------
create type public.profile_visibility as enum ('public', 'network', 'private');
create type public.account_status as enum ('active', 'restricted', 'suspended');
create type public.platform_role as enum ('platform_admin', 'platform_moderator', 'platform_support');
create type public.skill_level as enum ('new', 'beginner', 'intermediate', 'advanced', 'competitive', 'elite');
create type public.consent_kind as enum ('terms', 'privacy', 'community_guidelines', 'marketing_email');

-- 3 · Sports (reference data, not demo data) ----------------------------------------------------------
create table public.sports (
  id text primary key check (id ~ '^[a-z][a-z_]{1,31}$'),
  name text not null,
  category text not null check (category in ('team', 'racket', 'endurance', 'precision', 'combat', 'fitness', 'outdoor', 'motorsport')),
  positions text[] not null default '{}',
  sort_order int not null default 100,
  is_active boolean not null default true
);

insert into public.sports (id, name, category, positions, sort_order) values
  ('basketball',   'Basketball',         'team',       '{Point guard,Shooting guard,Small forward,Power forward,Centre}', 10),
  ('soccer',       'Soccer',             'team',       '{Goalkeeper,Defender,Midfielder,Forward}', 20),
  ('tennis',       'Tennis',             'racket',     '{}', 30),
  ('pickleball',   'Pickleball',         'racket',     '{}', 40),
  ('running',      'Running',            'endurance',  '{}', 50),
  ('golf',         'Golf',               'precision',  '{}', 60),
  ('volleyball',   'Volleyball',         'team',       '{Setter,Outside hitter,Opposite,Middle blocker,Libero}', 70),
  ('motorsport',   'Motorsport',         'motorsport', '{}', 80),
  ('hockey',       'Hockey',             'team',       '{Centre,Winger,Defence,Goalie}', 90),
  ('baseball',     'Baseball',           'team',       '{Pitcher,Catcher,Infield,Outfield}', 100),
  ('football',     'Football',           'team',       '{Quarterback,Running back,Receiver,Lineman,Linebacker,Defensive back,Kicker}', 110),
  ('badminton',    'Badminton',          'racket',     '{}', 120),
  ('squash',       'Squash',             'racket',     '{}', 125),
  ('table_tennis', 'Table tennis',       'racket',     '{}', 130),
  ('cycling',      'Cycling',            'endurance',  '{}', 140),
  ('swimming',     'Swimming',           'endurance',  '{}', 150),
  ('boxing',       'Boxing',             'combat',     '{}', 160),
  ('martial_arts', 'Martial arts',       'combat',     '{}', 170),
  ('fitness',      'Fitness & training', 'fitness',    '{}', 180),
  ('climbing',     'Climbing',           'outdoor',    '{}', 190),
  ('ultimate',     'Ultimate',           'team',       '{Handler,Cutter}', 200),
  ('cricket',      'Cricket',            'team',       '{Batter,Bowler,All-rounder,Wicket-keeper}', 210),
  ('rugby',        'Rugby',              'team',       '{Forward,Back}', 220),
  ('lacrosse',     'Lacrosse',           'team',       '{Attack,Midfield,Defence,Goalie}', 230);

-- 4 · Identity ----------------------------------------------------------------------------------------
-- One row per Cinna identity. Roles (coach, venue manager, scout, admin...) attach to this identity;
-- they never create a second account.
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique,
  first_name text not null,
  last_name text not null,
  display_name text,
  bio text,
  location_label text,                 -- general area typed by the athlete ("Old East Village, London"), never coordinates
  avatar_path text,                    -- object path in the private profile-media bucket
  cover_path text,
  visibility public.profile_visibility not null default 'public',
  show_location boolean not null default true,
  status public.account_status not null default 'active',
  onboarded_at timestamptz,
  username_changed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_username_format check (username ~ '^[a-z0-9_]{3,24}$' and username !~ '^[0-9_]+$'),
  constraint profiles_first_name check (char_length(first_name) between 1 and 50 and first_name = btrim(first_name) and first_name !~ '[[:cntrl:]]'),
  constraint profiles_last_name check (char_length(last_name) between 1 and 50 and last_name = btrim(last_name) and last_name !~ '[[:cntrl:]]'),
  constraint profiles_display_name check (display_name is null or (char_length(display_name) between 1 and 60 and display_name = btrim(display_name) and display_name !~ '[[:cntrl:]]')),
  constraint profiles_bio check (bio is null or char_length(bio) <= 300),
  constraint profiles_location check (location_label is null or (char_length(location_label) between 2 and 80 and location_label !~ '[[:cntrl:]]')),
  constraint profiles_avatar_path check (avatar_path is null or avatar_path ~ ('^' || id::text || '/[a-z0-9._-]{1,80}$')),
  constraint profiles_cover_path check (cover_path is null or cover_path ~ ('^' || id::text || '/[a-z0-9._-]{1,80}$'))
);

-- Data only the account holder (and the database itself) can see. Never returned by public functions.
create table public.account_private (
  user_id uuid primary key references auth.users (id) on delete cascade,
  date_of_birth date check (date_of_birth > date '1900-01-01'),   -- null only for accounts created by an identity provider until onboarding asks
  signup_source text not null default 'web' check (signup_source in ('web', 'ios')),
  marketing_email boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Append-only record of every consent decision, with the document version that was shown.
create table public.consent_records (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind public.consent_kind not null,
  version text not null check (char_length(version) between 1 and 40),
  granted boolean not null,
  source text not null default 'web' check (source in ('web', 'ios', 'admin')),
  recorded_at timestamptz not null default now()
);
create index consent_records_user_kind on public.consent_records (user_id, kind, recorded_at desc);

create table public.athlete_sports (
  user_id uuid not null references public.profiles (id) on delete cascade,
  sport_id text not null references public.sports (id),
  skill_level public.skill_level not null default 'beginner',
  positions text[] not null default '{}' check (cardinality(positions) <= 4),
  is_primary boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (user_id, sport_id)
);
create unique index athlete_sports_one_primary on public.athlete_sports (user_id) where is_primary;
create index athlete_sports_sport on public.athlete_sports (sport_id);

create table public.athlete_preferences (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  availability text[] not null default '{}'
    check (availability <@ array['weekday_morning', 'weekday_afternoon', 'weekday_evening', 'weekend_morning', 'weekend_afternoon', 'weekend_evening']),
  play_styles text[] not null default '{}'
    check (play_styles <@ array['pickup', 'training', 'leagues', 'social', 'coaching', 'learning']),
  travel_km int check (travel_km between 1 and 200),
  competitive_level text check (competitive_level in ('recreational', 'competitive', 'both')),
  motorsport_interests text[] not null default '{}'
    check (motorsport_interests <@ array['cars_and_coffee', 'track_days', 'karting', 'drag', 'autocross', 'drifting', 'sim_racing', 'time_attack']),
  recruitment_preference text not null default 'not_now' check (recruitment_preference in ('not_now', 'open_later')),
  updated_at timestamptz not null default now()
);

-- Platform staff roles. Granted by SQL or by an admin function; never self-assigned.
create table public.user_roles (
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.platform_role not null,
  granted_by uuid references auth.users (id) on delete set null,
  granted_at timestamptz not null default now(),
  primary key (user_id, role)
);

-- Who did what, for security review. No foreign keys, so entries outlive deleted accounts.
create table public.audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid,
  action text not null,
  target_type text,
  target_id text,
  detail jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index audit_log_created on public.audit_log (created_at desc);
create index audit_log_target on public.audit_log (target_type, target_id);

-- 5 · Housekeeping triggers ---------------------------------------------------------------------------
create function public.touch_updated_at() returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;
create trigger profiles_touch before update on public.profiles for each row execute function public.touch_updated_at();
create trigger account_private_touch before update on public.account_private for each row execute function public.touch_updated_at();
create trigger athlete_preferences_touch before update on public.athlete_preferences for each row execute function public.touch_updated_at();

-- 6 · Internal helpers (not callable by the apps) -----------------------------------------------------
create function public.min_signup_age() returns int language sql immutable as $$ select 16 $$;
comment on function public.min_signup_age() is 'Minimum age to hold a Cinna account. A founder and legal decision: see docs/LEGAL_READINESS.md.';

create function public.age_on(p_dob date, p_on date default current_date) returns int
language sql immutable set search_path = '' as $$ select extract(year from age(p_on, p_dob))::int $$;

create function public.is_reserved_username(p text) returns boolean language sql immutable set search_path = '' as $$
  select p = any (array['admin', 'administrator', 'root', 'system', 'support', 'help', 'api', 'app', 'www', 'mail', 'email',
                        'settings', 'account', 'accounts', 'login', 'logout', 'signin', 'signup', 'register', 'auth', 'staff',
                        'team', 'security', 'privacy', 'terms', 'about', 'null', 'undefined', 'me', 'moderator', 'mod', 'hq',
                        'business', 'partners', 'scout', 'scouts', 'motorsport', 'discover', 'events', 'clubs', 'messages',
                        'network', 'profile', 'profiles', 'search', 'status', 'test', 'official', 'verified'])
      or p ~ '^c[i1]nna(_.*)?$'
      or p ~ '(^|_)(official|admin|support)(_|$)'
$$;

create function public.username_is_valid(p text) returns boolean language sql immutable set search_path = '' as $$
  select p is not null and p ~ '^[a-z0-9_]{3,24}$' and p !~ '^[0-9_]+$' and not public.is_reserved_username(p)
$$;

create function public.current_aal() returns text language sql stable set search_path = '' as $$
  select coalesce(auth.jwt() ->> 'aal', 'aal1')
$$;

create function public.has_platform_role(p_user uuid, p_role public.platform_role) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.user_roles where user_id = p_user and role = p_role)
$$;

-- Admin powers need the role AND a session verified with a second factor (aal2).
create function public.is_platform_admin() returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and public.has_platform_role(auth.uid(), 'platform_admin') and public.current_aal() = 'aal2'
$$;

create function public.is_minor(p_user uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select public.age_on(date_of_birth) < 18 from public.account_private where user_id = p_user and date_of_birth is not null), true)
$$;

create function public.write_audit(p_action text, p_target_type text, p_target_id text, p_detail jsonb default '{}')
returns void language sql security definer set search_path = '' as $$
  insert into public.audit_log (actor_id, action, target_type, target_id, detail)
  values (auth.uid(), p_action, p_target_type, p_target_id, coalesce(p_detail, '{}'::jsonb))
$$;

-- 7 · New accounts ------------------------------------------------------------------------------------
-- Runs when Supabase Auth creates a user. Email sign-ups must carry name, username, date of birth and
-- the versions of the terms and privacy policy the person accepted (sent by the apps as user metadata).
-- Accounts from identity providers (Sign in with Apple/Google, not yet enabled) may arrive without them;
-- onboarding then asks for the missing details before the account can do anything else.
create function public.handle_new_user() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_provider text := coalesce(new.raw_app_meta_data ->> 'provider', 'email');
  v_first text := left(btrim(regexp_replace(coalesce(m ->> 'first_name', split_part(coalesce(m ->> 'full_name', m ->> 'name', ''), ' ', 1)), '[[:cntrl:]]', '', 'g')), 50);
  v_last text := left(btrim(regexp_replace(coalesce(m ->> 'last_name', nullif(substr(coalesce(m ->> 'full_name', m ->> 'name', ''), strpos(coalesce(m ->> 'full_name', m ->> 'name', ''), ' ') + 1), '')), '[[:cntrl:]]', '', 'g')), 50);
  v_username text := lower(btrim(coalesce(m ->> 'username', '')));
  v_source text := case when m ->> 'signup_source' = 'ios' then 'ios' else 'web' end;
  v_dob date;
  v_age int;
  v_try int := 0;
begin
  begin
    v_dob := (m ->> 'date_of_birth')::date;
  exception when others then
    v_dob := null;
  end;

  if v_provider = 'email' then
    if v_dob is null then raise exception 'date_of_birth_required' using errcode = '22023'; end if;
    if coalesce(m ->> 'terms_version', '') = '' or coalesce(m ->> 'privacy_version', '') = '' then
      raise exception 'consent_required' using errcode = '22023';
    end if;
  end if;
  if v_dob is not null then
    v_age := public.age_on(v_dob);
    if v_dob > current_date or v_age > 120 then raise exception 'date_of_birth_invalid' using errcode = '22023'; end if;
    if v_age < public.min_signup_age() then raise exception 'not_eligible' using errcode = '22023'; end if;
  end if;

  if v_first = '' then v_first := 'New'; end if;
  if v_last = '' then v_last := 'Athlete'; end if;

  -- The apps check the username first. If it was taken in the meantime (or is missing), give the
  -- account a temporary one; onboarding lets the person choose another.
  if not public.username_is_valid(v_username) or exists (select 1 from public.profiles where username = v_username) then
    v_username := left(regexp_replace(lower(v_first || v_last), '[^a-z0-9]', '', 'g'), 16);
    if char_length(v_username) < 3 or v_username ~ '^[0-9]+$' then v_username := 'athlete'; end if;
    loop
      v_try := v_try + 1;
      v_username := regexp_replace(v_username, '_[0-9a-f]{5}$', '') || '_' || substr(md5(gen_random_uuid()::text), 1, 5);
      exit when not exists (select 1 from public.profiles where username = v_username) or v_try > 20;
    end loop;
  end if;

  insert into public.profiles (id, username, first_name, last_name, visibility)
  values (new.id, v_username, v_first, v_last,
          case when v_dob is not null and v_age >= 18 then 'public' else 'private' end::public.profile_visibility);
  insert into public.account_private (user_id, date_of_birth, signup_source, marketing_email)
  values (new.id, v_dob, v_source, coalesce((m ->> 'marketing_email')::boolean, false));
  insert into public.athlete_preferences (user_id) values (new.id);

  if coalesce(m ->> 'terms_version', '') <> '' then
    insert into public.consent_records (user_id, kind, version, granted, source) values
      (new.id, 'terms', left(m ->> 'terms_version', 40), true, v_source),
      (new.id, 'community_guidelines', left(m ->> 'terms_version', 40), true, v_source);
  end if;
  if coalesce(m ->> 'privacy_version', '') <> '' then
    insert into public.consent_records (user_id, kind, version, granted, source)
    values (new.id, 'privacy', left(m ->> 'privacy_version', 40), true, v_source);
  end if;
  insert into public.consent_records (user_id, kind, version, granted, source)
  values (new.id, 'marketing_email', coalesce(left(m ->> 'privacy_version', 40), 'unspecified'), coalesce((m ->> 'marketing_email')::boolean, false), v_source);
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- 8 · Row-level security and grants -------------------------------------------------------------------
alter table public.sports enable row level security;
alter table public.profiles enable row level security;
alter table public.account_private enable row level security;
alter table public.consent_records enable row level security;
alter table public.athlete_sports enable row level security;
alter table public.athlete_preferences enable row level security;
alter table public.user_roles enable row level security;
alter table public.audit_log enable row level security;

-- Second line of defence only: the apps hold no table privileges, so these never decide access today.
create policy sports_read on public.sports for select to anon, authenticated using (is_active);
create policy profiles_own on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy account_private_own on public.account_private for select to authenticated using (user_id = (select auth.uid()));
create policy consent_records_own on public.consent_records for select to authenticated using (user_id = (select auth.uid()));
create policy athlete_sports_own on public.athlete_sports for select to authenticated using (user_id = (select auth.uid()));
create policy athlete_preferences_own on public.athlete_preferences for select to authenticated using (user_id = (select auth.uid()));
create policy user_roles_own on public.user_roles for select to authenticated using (user_id = (select auth.uid()));
-- audit_log: no policy at all, so nothing but the database's own functions can touch it.

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
