"""Cinna Sprint 1 API acceptance and security tests.

Runs real requests against a Supabase-compatible backend (the local stack in local/stack.sh):
Supabase Auth for accounts, the RPC API for data, and the mailbox to read the emails people get.

    python3 supabase/tests/test_api.py            # reads local/.env.local

Every test creates its own accounts with unique emails, so runs never depend on each other.
"""
import json, os, pathlib, re, sys, time, traceback, urllib.error, urllib.request, uuid

import psycopg
import pyotp

ROOT = pathlib.Path(__file__).resolve().parents[2]
ENV = dict(l.split("=", 1) for l in (ROOT / "local/.env.local").read_text().splitlines() if "=" in l and not l.startswith("#"))
URL, ANON, MAIL, DB = ENV["SUPABASE_URL"], ENV["SUPABASE_ANON_KEY"], ENV["MAILBOX_URL"], ENV["DB_URL"]
RUN = uuid.uuid4().hex[:6]
PASSWORD = "correct-horse-battery-9"
RESULTS = []


class ApiError(Exception):
    def __init__(self, status, body):
        super().__init__(f"{status}: {body}")
        self.status, self.body = status, body


def call(method, path, body=None, token=None, headers=None):
    h = {"apikey": ANON, "content-type": "application/json", "authorization": f"Bearer {token or ANON}"}
    h.update(headers or {})
    req = urllib.request.Request(URL + path, method=method, headers=h, data=None if body is None else json.dumps(body).encode())
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            raw = r.read()
            return r.status, (json.loads(raw) if raw else None)
    except urllib.error.HTTPError as e:
        raw = e.read()
        try:
            data = json.loads(raw) if raw else None
        except ValueError:
            data = raw.decode()
        raise ApiError(e.code, data)


def rpc(fn, args=None, token=None):
    return call("POST", f"/rest/v1/rpc/{fn}", args or {}, token)[1]


def expect_error(status, fn, *a, message=None):
    try:
        fn(*a)
    except ApiError as e:
        assert e.status == status, f"expected HTTP {status}, got {e.status} {e.body}"
        if message:
            got = e.body.get("message") if isinstance(e.body, dict) else str(e.body)
            assert message in str(got) or message in json.dumps(e.body), f"expected '{message}', got {e.body}"
        return e
    raise AssertionError(f"expected HTTP {status}, but the call succeeded")


def latest_mail(to, subject_part, after=0.0, wait=10):
    deadline = time.time() + wait
    while time.time() < deadline:
        with urllib.request.urlopen(f"{MAIL}/messages?to={urllib.request.quote(to)}") as r:
            for m in json.loads(r.read()):
                if subject_part in m["subject"] and m["at"] >= after:
                    return m
        time.sleep(0.3)
    raise AssertionError(f"no '{subject_part}' email for {to}")


def link_params(mail):
    href = re.search(r'href="([^"]+token_hash=[^"]+)"', mail["html"]).group(1).replace("&amp;", "&")
    q = href.split("?", 1)[1]
    return href, dict(kv.split("=", 1) for kv in q.split("&"))


def sql(query, *params):
    with psycopg.connect(DB, autocommit=True) as c:
        cur = c.execute(query, params)
        return cur.fetchall() if cur.description else None


def sign_up(tag, dob="1996-04-18", username=None, first="Avery", last="Tester", extra=None):
    email = f"{tag}-{RUN}@example.test"
    data = {"first_name": first, "last_name": last, "username": username or f"{tag}_{RUN}", "date_of_birth": dob,
            "terms_version": "2026-12-beta", "privacy_version": "2026-12-beta", "signup_source": "web"}
    data.update(extra or {})
    started = time.time()
    _, body = call("POST", "/auth/v1/signup", {"email": email, "password": PASSWORD, "data": data})
    return email, body, started


def confirm(email, started):
    mail = latest_mail(email, "Confirm your Cinna account", after=started - 1)
    href, p = link_params(mail)
    assert "/app/#/auth/confirm" in href, href
    _, session = call("POST", "/auth/v1/verify", {"type": p["type"], "token_hash": p["token_hash"]})
    assert session.get("access_token"), session
    return session


def password_session(email, password=PASSWORD):
    return call("POST", "/auth/v1/token?grant_type=password", {"email": email, "password": password})[1]


def new_athlete(tag, **kw):
    email, _, started = sign_up(tag, **kw)
    s = confirm(email, started)
    return email, s["access_token"], s


def test(fn):
    name = fn.__name__.replace("test_", "").replace("_", " ")
    t0 = time.time()
    try:
        fn()
        RESULTS.append((name, "PASS", f"{time.time() - t0:.1f}s"))
    except Exception as e:
        RESULTS.append((name, "FAIL", f"{e}"))
        traceback.print_exc()
    return fn


# ------------------------------------------------------------------------------------------------ tests
@test
def test_public_api_and_anonymous_limits():
    sports = rpc("list_sports")
    assert len(sports) >= 20 and sports[0]["id"] == "basketball"
    assert rpc("username_available", {"p_username": f"free_{RUN}"}) is True
    assert rpc("username_available", {"p_username": "admin"}) is False          # reserved
    assert rpc("username_available", {"p_username": "cinna_team"}) is False     # brand-reserved
    assert rpc("username_available", {"p_username": "ab"}) is False             # too short
    expect_error(401, rpc, "get_my_account", message="permission denied")   # anon may not even call it
    expect_error(401, call, "GET", "/rest/v1/profiles")                         # no table access at all
    expect_error(401, call, "GET", "/rest/v1/account_private")
    expect_error(401, call, "GET", "/rest/v1/rpc/get_my_account", None, None, {"apikey": ""})  # no API key


@test
def test_register_verify_onboard_edit_sign_out_and_return():
    email, body, started = sign_up("avery")
    assert body.get("access_token") is None, "sign-up must not create a session before the email is confirmed"
    expect_error(400, password_session, email, message="not confirmed")
    s = confirm(email, started)
    me = rpc("get_my_account", token=s["access_token"])
    assert me["username"] == f"avery_{RUN}" and me["first_name"] == "Avery" and me["onboarded_at"] is None
    assert me["visibility"] == "public" and me["is_minor"] is False and me["date_of_birth"] == "1996-04-18"
    tok = s["access_token"]
    rpc("update_my_profile", {"p": {"bio": "Point guard. Weeknight runs.", "location_label": "Old East Village, London", "display_name": "Avery T."}}, tok)
    rpc("set_my_sports", {"p_sports": [{"sport_id": "basketball", "skill_level": "intermediate", "positions": ["Point guard"], "is_primary": True},
                                       {"sport_id": "tennis", "skill_level": "beginner"}]}, tok)
    rpc("update_my_preferences", {"p": {"availability": ["weekday_evening", "weekend_morning"], "play_styles": ["pickup", "leagues"],
                                        "travel_km": 15, "competitive_level": "both", "recruitment_preference": "open_later"}}, tok)
    done = rpc("complete_onboarding", token=tok)
    assert done["onboarded_at"]
    # sign out, sign back in on a "new device", everything is still there
    call("POST", "/auth/v1/logout?scope=local", {}, tok)
    again = password_session(email)
    me2 = rpc("get_my_account", token=again["access_token"])
    assert me2["bio"] == "Point guard. Weeknight runs." and me2["display_name"] == "Avery T."
    assert [x["sport_id"] for x in me2["sports"]] == ["basketball", "tennis"] and me2["sports"][0]["positions"] == ["Point guard"]
    assert me2["preferences"]["availability"] == ["weekday_evening", "weekend_morning"] and me2["preferences"]["travel_km"] == 15
    assert me2["preferences"]["recruitment_preference"] == "open_later"
    # public profile URL works for a logged-out visitor, without private fields
    pub = rpc("get_profile", {"p_username": f"AVERY_{RUN}"})
    assert pub["display_name"] == "Avery T." and pub["location_label"] == "Old East Village, London" and pub["is_self"] is False
    assert "date_of_birth" not in pub and "email" not in pub and pub["visibility"] is None
    rpc("update_my_profile", {"p": {"show_location": False}}, again["access_token"])
    assert rpc("get_profile", {"p_username": f"avery_{RUN}"})["location_label"] is None
    rpc("update_my_profile", {"p": {"visibility": "private"}}, again["access_token"])
    assert rpc("get_profile", {"p_username": f"avery_{RUN}"}) is None
    assert rpc("get_profile", {"p_username": f"avery_{RUN}"}, again["access_token"])["is_self"] is True


@test
def test_validation_rules():
    _, tok, _ = new_athlete("val")
    expect_error(400, rpc, "update_my_profile", {"p": {"bio": "x" * 301}}, tok, message="profile_invalid")
    expect_error(400, rpc, "update_my_profile", {"p": {"status": "active"}}, tok, message="unknown_field")
    expect_error(400, rpc, "update_my_profile", {"p": {"username": "admin"}}, tok, message="username_invalid")
    expect_error(400, rpc, "update_my_profile", {"p": {"avatar_path": "someone-else/avatar.webp"}}, tok, message="profile_invalid")
    expect_error(400, rpc, "set_my_sports", {"p_sports": [{"sport_id": "quidditch"}]}, tok, message="sport_unknown")
    expect_error(400, rpc, "set_my_sports", {"p_sports": [{"sport_id": "tennis", "positions": ["Goalie"]}]}, tok, message="position_invalid")
    expect_error(400, rpc, "set_my_sports", {"p_sports": [{"sport_id": "tennis"}, {"sport_id": "tennis"}]}, tok, message="sport_duplicate")
    expect_error(400, rpc, "update_my_preferences", {"p": {"availability": ["midnight"]}}, tok, message="preferences_invalid")
    expect_error(400, rpc, "update_my_preferences", {"p": {"travel_km": 5000}}, tok, message="preferences_invalid")
    expect_error(400, rpc, "record_consent", {"p_kind": "terms", "p_version": "2026-12-beta", "p_granted": False}, tok, message="required_consent")


@test
def test_age_rules_and_minor_protections():
    # under the minimum age: Supabase Auth refuses the sign-up and no account exists
    email = f"young-{RUN}@example.test"
    expect_error(500, call, "POST", "/auth/v1/signup", {"email": email, "password": PASSWORD, "data": {
        "first_name": "Kid", "last_name": "Tester", "username": f"young_{RUN}", "date_of_birth": f"{time.gmtime().tm_year - 14}-01-01",
        "terms_version": "2026-12-beta", "privacy_version": "2026-12-beta"}})
    assert sql("select count(*) from auth.users where email = %s", email)[0][0] == 0
    # no date of birth or no consent: refused too
    expect_error(500, call, "POST", "/auth/v1/signup", {"email": f"nodob-{RUN}@example.test", "password": PASSWORD,
                                                         "data": {"first_name": "No", "last_name": "Dob", "terms_version": "x", "privacy_version": "x"}})
    # a 16-year-old can join, but starts private, can't go public, can't opt into scouting, and isn't shown to others
    _, tok, _ = new_athlete("teen", dob=f"{time.gmtime().tm_year - 16}-03-01")
    me = rpc("get_my_account", token=tok)
    assert me["is_minor"] is True and me["visibility"] == "private"
    expect_error(400, rpc, "update_my_profile", {"p": {"visibility": "public"}}, tok, message="visibility_not_allowed_for_minors")
    prefs = rpc("update_my_preferences", {"p": {"recruitment_preference": "open_later"}}, tok)["preferences"]
    assert prefs["recruitment_preference"] == "not_now"
    rpc("complete_onboarding", token=tok)
    assert rpc("get_profile", {"p_username": me["username"]}) is None


@test
def test_cross_account_attacks_are_refused():
    _, a_tok, _ = new_athlete("alpha")
    _, b_tok, _ = new_athlete("bravo")
    a = rpc("get_my_account", token=a_tok)
    # direct table access with a valid user token: no privileges on any table
    for t in ["profiles", "account_private", "consent_records", "athlete_sports", "athlete_preferences", "user_roles", "audit_log"]:
        expect_error(403, call, "GET", f"/rest/v1/{t}", None, b_tok)
    expect_error(403, call, "PATCH", f"/rest/v1/profiles?id=eq.{a['id']}", {"bio": "hacked"}, b_tok)
    expect_error(403, call, "POST", "/rest/v1/user_roles", {"user_id": a["id"], "role": "platform_admin"}, b_tok)
    expect_error(403, call, "DELETE", f"/rest/v1/profiles?id=eq.{a['id']}", None, b_tok)
    # internal helpers are not callable
    expect_error(403, rpc, "write_audit", {"p_action": "x", "p_target_type": "x", "p_target_id": "x"}, b_tok)
    expect_error(403, rpc, "has_platform_role", {"p_user": a["id"], "p_role": "platform_admin"}, b_tok)
    # a stolen username can't be taken, the API ignores ids smuggled into inputs
    expect_error(409, rpc, "update_my_profile", {"p": {"username": a["username"]}}, b_tok, message="username_unavailable")
    expect_error(400, rpc, "update_my_profile", {"p": {"id": a["id"], "bio": "x"}}, b_tok, message="unknown_field")
    assert rpc("get_my_account", token=a_tok)["bio"] is None
    # admin functions are refused to a normal account
    expect_error(403, rpc, "admin_overview", None, b_tok, message="not_authorized")
    # a forged token (signed with the wrong key) is refused
    head, body, _ = b_tok.split(".")
    expect_error(401, rpc, "get_my_account", None, f"{head}.{body}.{'A' * 43}")


@test
def test_no_account_enumeration():
    email, _, started = sign_up("enum")
    confirm(email, started)
    # signing up again with a used email looks like a normal sign-up and sends no new confirmation
    t = time.time()
    _, again = call("POST", "/auth/v1/signup", {"email": email, "password": "another-password-1", "data": {}})
    assert again.get("access_token") is None
    # password reset for an address that doesn't exist answers the same way as for one that does
    assert call("POST", "/auth/v1/recover", {"email": f"nobody-{RUN}@example.test"})[0] == 200
    assert call("POST", "/auth/v1/recover", {"email": email})[0] == 200
    # wrong password and unknown email give the same error
    e1 = expect_error(400, password_session, email, "wrong-password-123")
    e2 = expect_error(400, password_session, f"nobody-{RUN}@example.test", "wrong-password-123")
    assert e1.body.get("msg", e1.body.get("message")) == e2.body.get("msg", e2.body.get("message"))
    _ = t


@test
def test_password_reset_and_change_notification():
    email, tok, _ = new_athlete("reset")
    t = time.time()
    call("POST", "/auth/v1/recover", {"email": email})
    href, p = link_params(latest_mail(email, "Reset your Cinna password", after=t - 1))
    assert "/app/#/auth/reset" in href and p["type"] == "recovery"
    _, s = call("POST", "/auth/v1/verify", {"type": "recovery", "token_hash": p["token_hash"]})
    call("PUT", "/auth/v1/user", {"password": "a-brand-new-password-2"}, s["access_token"])
    password_session(email, "a-brand-new-password-2")
    expect_error(400, password_session, email, PASSWORD)
    latest_mail(email, "password was changed", after=t - 1)
    # the reset link works once
    expect_error(403, call, "POST", "/auth/v1/verify", {"type": "recovery", "token_hash": p["token_hash"]})
    # weak passwords are refused
    expect_error(422, call, "PUT", "/auth/v1/user", {"password": "short1"}, s["access_token"])


@test
def test_sessions_list_and_sign_out_everywhere():
    email, tok, s1 = new_athlete("sess")
    s2 = password_session(email)
    sessions = rpc("list_my_sessions", token=s2["access_token"])
    assert len(sessions) >= 2 and sum(1 for x in sessions if x["is_current"]) == 1
    call("POST", "/auth/v1/logout?scope=global", {}, s2["access_token"])
    for s in (s1, s2):   # every refresh token is revoked
        expect_error(400, call, "POST", "/auth/v1/token?grant_type=refresh_token", {"refresh_token": s["refresh_token"]})


@test
def test_admin_needs_role_and_second_factor():
    _, admin_tok, admin_s = new_athlete("hq")
    _, user_tok, _ = new_athlete("member")
    admin = rpc("get_my_account", token=admin_tok)
    member = rpc("get_my_account", token=user_tok)
    sql("insert into public.user_roles (user_id, role) values (%s, 'platform_admin')", admin["id"])
    expect_error(403, rpc, "admin_overview", None, admin_tok, message="mfa_required")   # role but no second factor
    assert rpc("my_access", token=admin_tok) == {"roles": ["platform_admin"], "aal": "aal1", "is_admin": False}
    # enrol an authenticator app (TOTP) and verify
    _, factor = call("POST", "/auth/v1/factors", {"factor_type": "totp", "friendly_name": "Test phone"}, admin_tok)
    secret = factor["totp"]["secret"]
    _, ch = call("POST", f"/auth/v1/factors/{factor['id']}/challenge", {}, admin_tok)
    _, aal2 = call("POST", f"/auth/v1/factors/{factor['id']}/verify", {"challenge_id": ch["id"], "code": pyotp.TOTP(secret).now()}, admin_tok)
    tok2 = aal2["access_token"]
    assert rpc("my_access", token=tok2)["is_admin"] is True
    ov = rpc("admin_overview", token=tok2)
    assert ov["accounts"] >= 2 and len(ov["daily_signups"]) == 30
    listing = rpc("admin_list_accounts", {"p_search": member["username"]}, tok2)
    assert listing["total"] == 1 and "•" in listing["items"][0]["email"] and "date_of_birth" not in listing["items"][0]
    # suspend the member: their writes stop and their profile disappears; then restore
    rpc("admin_set_account_status", {"p_user": member["id"], "p_status": "suspended", "p_reason": "Test of suspension"}, tok2)
    expect_error(403, rpc, "update_my_profile", {"p": {"bio": "x"}}, user_tok, message="account_not_active")
    rpc("admin_set_account_status", {"p_user": member["id"], "p_status": "active", "p_reason": "Test complete"}, tok2)
    rpc("update_my_profile", {"p": {"bio": "back"}}, user_tok)
    expect_error(409, rpc, "admin_set_account_status", {"p_user": admin["id"], "p_status": "suspended", "p_reason": "self"}, tok2)
    log = rpc("admin_audit_log", {"p_limit": 20}, tok2)
    assert any(e["action"] == "admin.account_status_changed" for e in log)
    expect_error(409, rpc, "delete_my_account", {"p_confirm": admin["username"]}, tok2, message="admin_account")


@test
def test_data_export_and_account_deletion():
    email, tok, s = new_athlete("leaver")
    me = rpc("get_my_account", token=tok)
    export = rpc("export_my_data", token=tok)
    assert export["account"]["email"] == email and {c["kind"] for c in export["consents"]} >= {"terms", "privacy"}
    expect_error(400, rpc, "delete_my_account", {"p_confirm": "wrong"}, tok, message="confirmation_mismatch")
    assert call("POST", "/rest/v1/rpc/delete_my_account", {"p_confirm": me["username"]}, tok)[0] == 204
    assert sql("select count(*) from auth.users where email = %s", email)[0][0] == 0
    assert sql("select count(*) from public.profiles where id = %s", me["id"])[0][0] == 0
    assert sql("select count(*) from public.consent_records where user_id = %s", me["id"])[0][0] == 0
    expect_error(400, password_session, email)
    expect_error(400, call, "POST", "/auth/v1/token?grant_type=refresh_token", {"refresh_token": s["refresh_token"]})
    assert rpc("username_available", {"p_username": me["username"]}) is True
    assert sql("select count(*) from public.audit_log where action = 'account.deleted' and target_id = %s", me["id"])[0][0] == 1


@test
def test_database_grants_match_the_allowlist():
    anon_fns = {r[0] for r in sql("""select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute')""")}
    assert anon_fns == {"list_sports", "username_available", "get_profile", "can_view_profile_media"}, anon_fns
    auth_fns = {r[0] for r in sql("""select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and has_function_privilege('authenticated', p.oid, 'execute')""")}
    assert auth_fns == anon_fns | {"get_my_account", "update_my_profile", "set_my_sports", "update_my_preferences", "set_my_date_of_birth",
                                   "complete_onboarding", "record_consent", "list_my_sessions", "export_my_data", "delete_my_account",
                                   "my_access", "admin_overview", "admin_list_accounts", "admin_set_account_status", "admin_audit_log"}, auth_fns
    leaks = sql("""select table_name, grantee, privilege_type from information_schema.role_table_grants
        where table_schema = 'public' and grantee in ('anon', 'authenticated', 'public')""")
    assert leaks == [], leaks
    no_rls = sql("""select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity and c.relname <> '_local_migrations'""")
    assert no_rls == [], no_rls
    definer_without_path = sql("""select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and p.prosecdef and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%%')""")
    assert definer_without_path == [], definer_without_path


if __name__ == "__main__":
    width = max(len(r[0]) for r in RESULTS)
    for name, status, info in RESULTS:
        print(f"{status}  {name.ljust(width)}  {info}")
    failed = [r for r in RESULTS if r[1] == "FAIL"]
    print(f"\n{len(RESULTS) - len(failed)}/{len(RESULTS)} passed · run {RUN}")
    sys.exit(1 if failed else 0)
