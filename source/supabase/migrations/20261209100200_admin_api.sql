-- Cinna · Sprint 1 · Basic administrative access (Cinna HQ)
-- Every function here requires the platform_admin role AND a session verified with a second factor
-- (TOTP), and writes an audit entry. Admins see aggregate numbers and minimal account details:
-- emails are masked and dates of birth are never shown.

create function public.require_admin() returns uuid language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := public.require_user();
begin
  if not public.has_platform_role(v_uid, 'platform_admin') then raise exception 'not_authorized' using errcode = 'PT403'; end if;
  if public.current_aal() <> 'aal2' then raise exception 'mfa_required' using errcode = 'PT403', hint = 'Verify with your authenticator app first.'; end if;
  return v_uid;
end $$;

create function public.mask_email(p text) returns text language sql immutable set search_path = '' as $$
  select case when p is null or strpos(p, '@') = 0 then null
              else left(split_part(p, '@', 1), 2) || repeat('•', greatest(char_length(split_part(p, '@', 1)) - 2, 1)) || '@' || split_part(p, '@', 2) end
$$;

-- Real platform numbers only. Nothing is estimated or padded.
create function public.admin_overview() returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare v_uid uuid := public.require_admin(); v jsonb;
begin
  select jsonb_build_object(
    'generated_at', now(),
    'accounts', (select count(*) from public.profiles),
    'email_confirmed', (select count(*) from auth.users u join public.profiles p on p.id = u.id where u.email_confirmed_at is not null),
    'onboarded', (select count(*) from public.profiles where onboarded_at is not null),
    'signups_7d', (select count(*) from public.profiles where created_at > now() - interval '7 days'),
    'signups_30d', (select count(*) from public.profiles where created_at > now() - interval '30 days'),
    'restricted_or_suspended', (select count(*) from public.profiles where status <> 'active'),
    'minors', (select count(*) from public.account_private where date_of_birth is not null and public.age_on(date_of_birth) < 18),
    'admins', (select count(*) from public.user_roles where role = 'platform_admin'),
    'daily_signups', (select jsonb_agg(jsonb_build_object('day', d::date, 'count',
                        (select count(*) from public.profiles where created_at >= d and created_at < d + interval '1 day')) order by d)
                      from generate_series(date_trunc('day', now()) - interval '29 days', date_trunc('day', now()), interval '1 day') d),
    'top_sports', coalesce((select jsonb_agg(t order by (t ->> 'athletes')::int desc, t ->> 'name') from (
                    select jsonb_build_object('sport_id', s.id, 'name', s.name, 'athletes', count(*)) t
                    from public.athlete_sports a join public.sports s on s.id = a.sport_id
                    group by s.id, s.name order by count(*) desc limit 8) x), '[]'::jsonb),
    'recent_accounts', coalesce((select jsonb_agg(r) from (
                    select jsonb_build_object('username', username, 'created_at', created_at, 'onboarded', onboarded_at is not null) r
                    from public.profiles order by created_at desc limit 8) y), '[]'::jsonb)
  ) into v;
  perform public.write_audit('admin.overview_viewed', 'platform', null, '{}'::jsonb);
  return v;
end $$;

create function public.admin_list_accounts(p_search text default null, p_limit int default 50, p_offset int default 0) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_uid uuid := public.require_admin(); v_q text := nullif(btrim(coalesce(p_search, '')), ''); v jsonb;
begin
  if p_limit not between 1 and 200 or p_offset < 0 then raise exception 'invalid_input' using errcode = '22023'; end if;
  select jsonb_build_object(
    'total', (select count(*) from public.profiles p join auth.users u on u.id = p.id
               where v_q is null or p.username ilike '%' || v_q || '%' or (p.first_name || ' ' || p.last_name) ilike '%' || v_q || '%' or u.email ilike '%' || v_q || '%'),
    'items', coalesce((select jsonb_agg(row order by created desc) from (
       select p.created_at as created, jsonb_build_object(
         'id', p.id, 'username', p.username, 'name', p.first_name || ' ' || p.last_name,
         'email', public.mask_email(u.email), 'email_confirmed', u.email_confirmed_at is not null,
         'created_at', p.created_at, 'last_sign_in_at', u.last_sign_in_at, 'onboarded', p.onboarded_at is not null,
         'status', p.status, 'is_minor', public.is_minor(p.id),
         'roles', coalesce((select jsonb_agg(r.role) from public.user_roles r where r.user_id = p.id), '[]'::jsonb)) as row
       from public.profiles p join auth.users u on u.id = p.id
       where v_q is null or p.username ilike '%' || v_q || '%' or (p.first_name || ' ' || p.last_name) ilike '%' || v_q || '%' or u.email ilike '%' || v_q || '%'
       order by p.created_at desc limit p_limit offset p_offset) z), '[]'::jsonb)
  ) into v;
  perform public.write_audit('admin.accounts_listed', 'platform', null, jsonb_build_object('search', v_q, 'offset', p_offset));
  return v;
end $$;

create function public.admin_set_account_status(p_user uuid, p_status public.account_status, p_reason text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_uid uuid := public.require_admin(); v_old public.account_status;
begin
  if p_user = v_uid then raise exception 'cannot_change_own_status' using errcode = 'PT409'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 5 then raise exception 'reason_required' using errcode = '22023'; end if;
  select status into v_old from public.profiles where id = p_user for update;
  if v_old is null then raise exception 'account_not_found' using errcode = 'PT404'; end if;
  update public.profiles set status = p_status where id = p_user;
  perform public.write_audit('admin.account_status_changed', 'user', p_user::text,
                             jsonb_build_object('from', v_old, 'to', p_status, 'reason', left(btrim(p_reason), 500)));
  return jsonb_build_object('id', p_user, 'status', p_status);
end $$;

create function public.admin_audit_log(p_limit int default 100) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare v_uid uuid := public.require_admin();
begin
  if p_limit not between 1 and 500 then raise exception 'invalid_input' using errcode = '22023'; end if;
  return coalesce((select jsonb_agg(e order by (e ->> 'id')::bigint desc) from (
    select jsonb_build_object('id', a.id, 'at', a.created_at, 'action', a.action, 'target_type', a.target_type, 'target_id', a.target_id,
                              'detail', a.detail, 'actor', coalesce((select username from public.profiles where id = a.actor_id), case when a.actor_id is null then 'system' else 'deleted account' end)) e
    from public.audit_log a order by a.id desc limit p_limit) x), '[]'::jsonb);
end $$;

revoke all on function public.require_admin(), public.mask_email(text), public.admin_overview(),
  public.admin_list_accounts(text, int, int), public.admin_set_account_status(uuid, public.account_status, text),
  public.admin_audit_log(int)
  from public, anon, authenticated;
grant execute on function public.admin_overview() to authenticated;
grant execute on function public.admin_list_accounts(text, int, int) to authenticated;
grant execute on function public.admin_set_account_status(uuid, public.account_status, text) to authenticated;
grant execute on function public.admin_audit_log(int) to authenticated;
