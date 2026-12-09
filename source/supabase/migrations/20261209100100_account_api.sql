-- Cinna · Sprint 1 · Account API
-- The functions the website and the iOS app call (POST /rest/v1/rpc/<name>). Each one:
--   * runs as its owner (security definer) with an empty search_path, so every name is fully qualified;
--   * works out who is calling from the verified token (auth.uid()), never from a parameter;
--   * reports problems as a stable machine code in `message` (e.g. username_unavailable) with
--     PostgREST's PTxxx error codes setting the HTTP status where it matters.
-- docs/API_CONTRACTS.md documents every function, its input and its output.

-- Shared pieces -----------------------------------------------------------------------------------------
create function public.require_user() returns uuid language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'not_signed_in' using errcode = 'PT401'; end if;
  return v_uid;
end $$;

-- Writes are refused while an account is restricted or suspended.
create function public.require_active_user() returns uuid language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := public.require_user(); v_status public.account_status;
begin
  select status into v_status from public.profiles where id = v_uid;
  if v_status is null then raise exception 'account_not_found' using errcode = 'PT404'; end if;
  if v_status <> 'active' then raise exception 'account_not_active' using errcode = 'PT403', hint = v_status::text; end if;
  return v_uid;
end $$;

create function public.profile_sports_json(p_user uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('sport_id', a.sport_id, 'name', s.name, 'skill_level', a.skill_level,
                                               'positions', to_jsonb(a.positions), 'is_primary', a.is_primary)
                            order by a.is_primary desc, s.sort_order), '[]'::jsonb)
  from public.athlete_sports a join public.sports s on s.id = a.sport_id
  where a.user_id = p_user
$$;

-- Public functions --------------------------------------------------------------------------------------
create function public.list_sports() returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'category', category, 'positions', to_jsonb(positions)) order by sort_order), '[]'::jsonb)
  from public.sports where is_active
$$;

create function public.username_available(p_username text) returns boolean language sql stable security definer set search_path = '' as $$
  select public.username_is_valid(lower(btrim(p_username)))
     and not exists (select 1 from public.profiles where username = lower(btrim(p_username)))
$$;

-- What a viewer may see of a profile. Returns null when the profile doesn't exist or the viewer
-- isn't allowed to see it, so a private profile can't be told apart from a missing one.
create function public.get_profile(p_username text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_viewer uuid := auth.uid();
  p public.profiles;
  v_self boolean;
begin
  select * into p from public.profiles where username = lower(btrim(p_username));
  if not found then return null; end if;
  v_self := v_viewer is not null and v_viewer = p.id;
  if not v_self then
    if p.status <> 'active' or p.onboarded_at is null then return null; end if;
    if public.is_minor(p.id) then return null; end if;               -- minors are never shown to other people in this release
    if p.visibility <> 'public' then return null; end if;            -- 'network' opens to connections in Sprint 2
  end if;
  return jsonb_build_object(
    'id', p.id,
    'username', p.username,
    'first_name', p.first_name,
    'last_name', p.last_name,
    'display_name', coalesce(p.display_name, p.first_name || ' ' || p.last_name),
    'bio', p.bio,
    'location_label', case when v_self or p.show_location then p.location_label end,
    'avatar_path', p.avatar_path,
    'cover_path', p.cover_path,
    'sports', public.profile_sports_json(p.id),
    'member_since', to_char(p.created_at, 'YYYY-MM'),
    'is_self', v_self,
    'visibility', case when v_self then p.visibility end
  );
end $$;

-- Your own account ----------------------------------------------------------------------------------------
create function public.get_my_account() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := public.require_user();
  p public.profiles;
  ap public.account_private;
  pr public.athlete_preferences;
begin
  select * into p from public.profiles where id = v_uid;
  if not found then raise exception 'account_not_found' using errcode = 'PT404'; end if;
  select * into ap from public.account_private where user_id = v_uid;
  select * into pr from public.athlete_preferences where user_id = v_uid;
  return jsonb_build_object(
    'id', p.id,
    'email', auth.jwt() ->> 'email',
    'username', p.username,
    'first_name', p.first_name,
    'last_name', p.last_name,
    'display_name', p.display_name,
    'bio', p.bio,
    'location_label', p.location_label,
    'avatar_path', p.avatar_path,
    'cover_path', p.cover_path,
    'visibility', p.visibility,
    'show_location', p.show_location,
    'status', p.status,
    'onboarded_at', p.onboarded_at,
    'created_at', p.created_at,
    'username_changed_at', p.username_changed_at,
    'date_of_birth', ap.date_of_birth,
    'is_minor', public.is_minor(v_uid),
    'marketing_email', coalesce(ap.marketing_email, false),
    'sports', public.profile_sports_json(v_uid),
    'preferences', jsonb_build_object(
      'availability', to_jsonb(coalesce(pr.availability, '{}')),
      'play_styles', to_jsonb(coalesce(pr.play_styles, '{}')),
      'travel_km', pr.travel_km,
      'competitive_level', pr.competitive_level,
      'motorsport_interests', to_jsonb(coalesce(pr.motorsport_interests, '{}')),
      'recruitment_preference', coalesce(pr.recruitment_preference, 'not_now')),
    'roles', coalesce((select jsonb_agg(role order by role) from public.user_roles where user_id = v_uid), '[]'::jsonb)
  );
end $$;

-- Updates only the keys present in p. Allowed keys: username, first_name, last_name, display_name, bio,
-- location_label, show_location, visibility, avatar_path, cover_path. Unknown keys are an error.
create function public.update_my_profile(p jsonb) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid uuid := public.require_active_user();
  cur public.profiles;
  v_key text;
  v_username text;
  v_vis public.profile_visibility;
begin
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'invalid_input' using errcode = '22023'; end if;
  for v_key in select jsonb_object_keys(p) loop
    if v_key not in ('username', 'first_name', 'last_name', 'display_name', 'bio', 'location_label', 'show_location', 'visibility', 'avatar_path', 'cover_path') then
      raise exception 'unknown_field' using errcode = '22023', hint = v_key;
    end if;
  end loop;
  select * into cur from public.profiles where id = v_uid for update;

  if p ? 'username' then
    v_username := lower(btrim(p ->> 'username'));
    if v_username is distinct from cur.username then
      if not public.username_is_valid(v_username) then raise exception 'username_invalid' using errcode = '22023'; end if;
      if exists (select 1 from public.profiles where username = v_username) then raise exception 'username_unavailable' using errcode = 'PT409'; end if;
      if cur.onboarded_at is not null and cur.username_changed_at > now() - interval '14 days' then
        raise exception 'username_change_too_soon' using errcode = 'PT429', hint = to_char(cur.username_changed_at + interval '14 days', 'YYYY-MM-DD');
      end if;
      update public.profiles set username = v_username,
             username_changed_at = case when cur.onboarded_at is null then cur.username_changed_at else now() end
       where id = v_uid;
      perform public.write_audit('profile.username_changed', 'user', v_uid::text, jsonb_build_object('from', cur.username, 'to', v_username));
    end if;
  end if;

  if p ? 'visibility' then
    begin
      v_vis := (p ->> 'visibility')::public.profile_visibility;
    exception when others then
      raise exception 'visibility_invalid' using errcode = '22023';
    end;
    if v_vis = 'public' and public.is_minor(v_uid) then raise exception 'visibility_not_allowed_for_minors' using errcode = '22023'; end if;
  end if;

  update public.profiles set
    first_name     = case when p ? 'first_name' then btrim(p ->> 'first_name') else first_name end,
    last_name      = case when p ? 'last_name' then btrim(p ->> 'last_name') else last_name end,
    display_name   = case when p ? 'display_name' then nullif(btrim(p ->> 'display_name'), '') else display_name end,
    bio            = case when p ? 'bio' then nullif(btrim(p ->> 'bio'), '') else bio end,
    location_label = case when p ? 'location_label' then nullif(btrim(p ->> 'location_label'), '') else location_label end,
    show_location  = case when p ? 'show_location' then coalesce((p ->> 'show_location')::boolean, show_location) else show_location end,
    visibility     = case when p ? 'visibility' then v_vis else visibility end,
    avatar_path    = case when p ? 'avatar_path' then nullif(p ->> 'avatar_path', '') else avatar_path end,
    cover_path     = case when p ? 'cover_path' then nullif(p ->> 'cover_path', '') else cover_path end
  where id = v_uid;
  return public.get_my_account();
exception
  when check_violation then
    raise exception 'profile_invalid' using errcode = '22023', hint = sqlerrm;
end $$;

-- Replaces the athlete's sports. p_sports: [{"sport_id": "basketball", "skill_level": "intermediate",
-- "positions": ["Point guard"], "is_primary": true}, ...]. Up to 10 sports, positions must match the sport.
create function public.set_my_sports(p_sports jsonb) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid uuid := public.require_active_user();
  item jsonb;
  v_sport public.sports;
  v_level public.skill_level;
  v_positions text[];
  v_primary_seen boolean := false;
  v_is_primary boolean;
  v_seen text[] := '{}';
begin
  if p_sports is null or jsonb_typeof(p_sports) <> 'array' then raise exception 'invalid_input' using errcode = '22023'; end if;
  if jsonb_array_length(p_sports) > 10 then raise exception 'too_many_sports' using errcode = '22023'; end if;
  delete from public.athlete_sports where user_id = v_uid;
  for item in select value from jsonb_array_elements(p_sports) loop
    select * into v_sport from public.sports where id = item ->> 'sport_id' and is_active;
    if not found then raise exception 'sport_unknown' using errcode = '22023', hint = coalesce(item ->> 'sport_id', 'null'); end if;
    if v_sport.id = any (v_seen) then raise exception 'sport_duplicate' using errcode = '22023', hint = v_sport.id; end if;
    v_seen := v_seen || v_sport.id;
    begin
      v_level := coalesce(item ->> 'skill_level', 'beginner')::public.skill_level;
    exception when others then
      raise exception 'skill_level_invalid' using errcode = '22023', hint = item ->> 'skill_level';
    end;
    select coalesce(array_agg(value), '{}') into v_positions from jsonb_array_elements_text(coalesce(item -> 'positions', '[]'::jsonb));
    if not (v_positions <@ v_sport.positions) then raise exception 'position_invalid' using errcode = '22023', hint = v_sport.id; end if;
    v_is_primary := coalesce((item ->> 'is_primary')::boolean, false) and not v_primary_seen;
    v_primary_seen := v_primary_seen or v_is_primary;
    insert into public.athlete_sports (user_id, sport_id, skill_level, positions, is_primary)
    values (v_uid, v_sport.id, v_level, v_positions, v_is_primary);
  end loop;
  if not v_primary_seen then   -- the first sport listed becomes the primary one
    update public.athlete_sports set is_primary = true
     where user_id = v_uid and sport_id = (select sport_id from public.athlete_sports where user_id = v_uid order by created_at, sport_id limit 1);
  end if;
  return public.get_my_account();
exception
  when check_violation then
    raise exception 'sports_invalid' using errcode = '22023', hint = sqlerrm;
end $$;

-- Updates the keys present: availability, play_styles, travel_km, competitive_level,
-- motorsport_interests, recruitment_preference.
create function public.update_my_preferences(p jsonb) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid uuid := public.require_active_user();
  v_key text;
  v_recruit text;
begin
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'invalid_input' using errcode = '22023'; end if;
  for v_key in select jsonb_object_keys(p) loop
    if v_key not in ('availability', 'play_styles', 'travel_km', 'competitive_level', 'motorsport_interests', 'recruitment_preference') then
      raise exception 'unknown_field' using errcode = '22023', hint = v_key;
    end if;
  end loop;
  v_recruit := p ->> 'recruitment_preference';
  if v_recruit = 'open_later' and public.is_minor(v_uid) then v_recruit := 'not_now'; end if;   -- scouting stays off for minors
  update public.athlete_preferences set
    availability = case when p ? 'availability' then array(select jsonb_array_elements_text(p -> 'availability')) else availability end,
    play_styles = case when p ? 'play_styles' then array(select jsonb_array_elements_text(p -> 'play_styles')) else play_styles end,
    travel_km = case when p ? 'travel_km' then (p ->> 'travel_km')::int else travel_km end,
    competitive_level = case when p ? 'competitive_level' then p ->> 'competitive_level' else competitive_level end,
    motorsport_interests = case when p ? 'motorsport_interests' then array(select jsonb_array_elements_text(p -> 'motorsport_interests')) else motorsport_interests end,
    recruitment_preference = case when p ? 'recruitment_preference' then coalesce(v_recruit, 'not_now') else recruitment_preference end
  where user_id = v_uid;
  return public.get_my_account();
exception
  when check_violation or invalid_text_representation or numeric_value_out_of_range then
    raise exception 'preferences_invalid' using errcode = '22023', hint = sqlerrm;
end $$;

-- For accounts created by an identity provider, which arrive without a date of birth.
create function public.set_my_date_of_birth(p_date_of_birth date) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare v_uid uuid := public.require_active_user(); v_age int;
begin
  if exists (select 1 from public.account_private where user_id = v_uid and date_of_birth is not null) then
    raise exception 'date_of_birth_already_set' using errcode = 'PT409', hint = 'Contact support to correct it.';
  end if;
  if p_date_of_birth is null or p_date_of_birth > current_date then raise exception 'date_of_birth_invalid' using errcode = '22023'; end if;
  v_age := public.age_on(p_date_of_birth);
  if v_age > 120 then raise exception 'date_of_birth_invalid' using errcode = '22023'; end if;
  if v_age < public.min_signup_age() then raise exception 'not_eligible' using errcode = '22023'; end if;
  update public.account_private set date_of_birth = p_date_of_birth where user_id = v_uid;
  return public.get_my_account();
end $$;

create function public.complete_onboarding() returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare v_uid uuid := public.require_active_user();
begin
  if exists (select 1 from public.account_private where user_id = v_uid and date_of_birth is null) then
    raise exception 'date_of_birth_required' using errcode = '22023';
  end if;
  update public.profiles set onboarded_at = coalesce(onboarded_at, now()) where id = v_uid;
  return public.get_my_account();
end $$;

-- Records a consent decision, e.g. switching marketing email on or off, or accepting updated terms.
create function public.record_consent(p_kind public.consent_kind, p_version text, p_granted boolean) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_uid uuid := public.require_user();
begin
  if p_version is null or char_length(btrim(p_version)) not between 1 and 40 then raise exception 'version_invalid' using errcode = '22023'; end if;
  if p_kind in ('terms', 'privacy', 'community_guidelines') and not p_granted then
    raise exception 'required_consent' using errcode = '22023', hint = 'To withdraw this consent, delete the account.';
  end if;
  insert into public.consent_records (user_id, kind, version, granted, source) values (v_uid, p_kind, btrim(p_version), p_granted, 'web');
  if p_kind = 'marketing_email' then update public.account_private set marketing_email = p_granted where user_id = v_uid; end if;
  return public.get_my_account();
end $$;

-- The signed-in devices on this account, newest first. IP addresses are shortened.
create function public.list_my_sessions() returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', s.id,
           'created_at', s.created_at,
           'last_active_at', coalesce(s.refreshed_at::timestamptz, s.updated_at, s.created_at),
           'user_agent', left(s.user_agent, 200),
           'ip', case when family(s.ip) = 4 then regexp_replace(host(s.ip), '\.[0-9]+$', '.x') else split_part(host(s.ip), ':', 1) || ':…' end,
           'aal', s.aal,
           'is_current', s.id::text = (auth.jwt() ->> 'session_id'))
         order by coalesce(s.refreshed_at::timestamptz, s.updated_at, s.created_at) desc), '[]'::jsonb)
  from auth.sessions s
  where s.user_id = public.require_user()
$$;

-- Everything Cinna holds about the caller, for download.
create function public.export_my_data() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := public.require_user(); u auth.users;
begin
  select * into u from auth.users where id = v_uid;
  return jsonb_build_object(
    'exported_at', now(),
    'account', jsonb_build_object('id', u.id, 'email', u.email, 'created_at', u.created_at,
                                  'email_confirmed_at', u.email_confirmed_at, 'last_sign_in_at', u.last_sign_in_at),
    'profile', (select to_jsonb(p) from public.profiles p where p.id = v_uid),
    'private', (select to_jsonb(a) - 'user_id' from public.account_private a where a.user_id = v_uid),
    'preferences', (select to_jsonb(x) - 'user_id' from public.athlete_preferences x where x.user_id = v_uid),
    'sports', public.profile_sports_json(v_uid),
    'consents', coalesce((select jsonb_agg(to_jsonb(c) - 'user_id' order by c.recorded_at) from public.consent_records c where c.user_id = v_uid), '[]'::jsonb),
    'roles', coalesce((select jsonb_agg(jsonb_build_object('role', r.role, 'granted_at', r.granted_at)) from public.user_roles r where r.user_id = v_uid), '[]'::jsonb),
    'sessions', public.list_my_sessions()
  );
end $$;

-- Deletes the account and everything attached to it. p_confirm must be the account's username.
-- The apps remove the person's photos from storage first; see docs/API_CONTRACTS.md.
create function public.delete_my_account(p_confirm text) returns void language plpgsql volatile security definer set search_path = '' as $$
declare v_uid uuid := public.require_user(); v_username text;
begin
  select username into v_username from public.profiles where id = v_uid;
  if v_username is null or lower(btrim(coalesce(p_confirm, ''))) <> v_username then
    raise exception 'confirmation_mismatch' using errcode = '22023', hint = 'Type your username to confirm.';
  end if;
  if public.has_platform_role(v_uid, 'platform_admin') then
    raise exception 'admin_account' using errcode = 'PT409', hint = 'Remove the admin role before deleting this account.';
  end if;
  perform public.write_audit('account.deleted', 'user', v_uid::text, '{}'::jsonb);
  delete from auth.users where id = v_uid;   -- cascades to profiles, preferences, sports, consents, roles and sessions
end $$;

-- What the caller may do in staff tools. is_admin is true only with a second-factor session.
create function public.my_access() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'roles', coalesce((select jsonb_agg(role order by role) from public.user_roles where user_id = public.require_user()), '[]'::jsonb),
    'aal', public.current_aal(),
    'is_admin', public.is_platform_admin())
$$;

-- Grants: these, and only these, are callable from the apps ----------------------------------------------
revoke all on function public.require_user(), public.require_active_user(), public.profile_sports_json(uuid),
  public.list_sports(), public.username_available(text), public.get_profile(text), public.get_my_account(),
  public.update_my_profile(jsonb), public.set_my_sports(jsonb), public.update_my_preferences(jsonb),
  public.set_my_date_of_birth(date), public.complete_onboarding(), public.record_consent(public.consent_kind, text, boolean),
  public.list_my_sessions(), public.export_my_data(), public.delete_my_account(text), public.my_access()
  from public, anon, authenticated;
grant execute on function public.list_sports() to anon, authenticated;
grant execute on function public.username_available(text) to anon, authenticated;
grant execute on function public.get_profile(text) to anon, authenticated;
grant execute on function public.get_my_account() to authenticated;
grant execute on function public.update_my_profile(jsonb) to authenticated;
grant execute on function public.set_my_sports(jsonb) to authenticated;
grant execute on function public.update_my_preferences(jsonb) to authenticated;
grant execute on function public.set_my_date_of_birth(date) to authenticated;
grant execute on function public.complete_onboarding() to authenticated;
grant execute on function public.record_consent(public.consent_kind, text, boolean) to authenticated;
grant execute on function public.list_my_sessions() to authenticated;
grant execute on function public.export_my_data() to authenticated;
grant execute on function public.delete_my_account(text) to authenticated;
grant execute on function public.my_access() to authenticated;
