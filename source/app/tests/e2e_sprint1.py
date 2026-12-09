"""Sprint 1 end-to-end test in a real browser (Chromium via Playwright).

Drives the website exactly as a person would, against the local backend (local/stack.sh):
register, confirm by email on another device, onboard, edit, sign out and back in, reset the
password, privacy of profiles, two-step verification, Cinna HQ, suspension, export and deletion.

    python3 app/tests/e2e_sprint1.py http://127.0.0.1:8765   # site with the app built into /app
Screenshots go to /tmp/cinna-e2e/.
"""
import json, pathlib, re, sys, time, urllib.request, uuid

import psycopg
import pyotp
from playwright.sync_api import expect, sync_playwright

SITE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8765"
ROOT = pathlib.Path(__file__).resolve().parents[2]
ENV = dict(l.split("=", 1) for l in (ROOT / "local/.env.local").read_text().splitlines() if "=" in l and not l.startswith("#"))
SHOTS = pathlib.Path("/tmp/cinna-e2e"); SHOTS.mkdir(exist_ok=True)
RUN = uuid.uuid4().hex[:5]
PW1, PW2 = "weeknight-runs-2026", "saturday-doubles-27"
RESULTS = []
PAGES = []


def step(name):
    def wrap(fn):
        t0 = time.time()
        try:
            fn(); RESULTS.append(("PASS", name, f"{time.time() - t0:.1f}s"))
        except Exception as e:
            import traceback; traceback.print_exc()
            for i, pg in enumerate(PAGES):
                try: pg.screenshot(path=str(SHOTS / f"fail-{i}.png"), full_page=True); print("fail shot", i, pg.url)
                except Exception: pass
            RESULTS.append(("FAIL", name, str(e).splitlines()[0][:400]))
            for status, n, info in RESULTS: print(f"{status}  {n}  {info}")
            print(f"\nstopped at a failure · run {RUN} · screenshots in {SHOTS}")
            import os; os._exit(1)
    return wrap


def mail_link(to, subject, after):
    for _ in range(40):
        msgs = json.load(urllib.request.urlopen(f"{ENV['MAILBOX_URL']}/messages?to={to}"))
        for m in msgs:
            if subject in m["subject"] and m["at"] >= after:
                return re.search(r'href="([^"]+token_hash=[^"]+)"', m["html"]).group(1).replace("&amp;", "&")
        time.sleep(0.25)
    raise AssertionError(f"no '{subject}' email for {to}")


def sql(q, *a):
    with psycopg.connect(ENV["DB_URL"], autocommit=True) as c:
        cur = c.execute(q, a)
        return cur.fetchall() if cur.description else None


def shot(page, name):
    page.screenshot(path=str(SHOTS / f"{name}.png"), full_page=True)


def sign_up(page, first, last, email, username, dob):
    page.goto(f"{SITE}/signup.html")
    expect(page.get_by_role("heading", name="Create your account")).to_be_visible()
    page.get_by_label("First name").fill(first)
    page.get_by_label("Last name").fill(last)
    page.get_by_label("Email", exact=True).fill(email)
    page.get_by_label("Username").fill(username)
    expect(page.get_by_text(f"@{username} is available")).to_be_visible()
    page.get_by_label("Date of birth").fill(dob)
    page.get_by_label("Password", exact=True).fill(PW1)
    page.get_by_text("I agree to the").click()
    t = time.time()
    page.get_by_role("button", name="Create account").click()
    expect(page.get_by_role("heading", name="Check your email")).to_be_visible()
    return t


def sign_in(page, email, password):
    page.goto(f"{SITE}/app/#/signin")
    page.get_by_label("Email", exact=True).fill(email)
    page.get_by_label("Password", exact=True).fill(password)
    page.get_by_role("button", name="Sign in").click()


with sync_playwright() as p:
    browser = p.chromium.launch()
    laptop = browser.new_context(viewport={"width": 1360, "height": 900})
    phone = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    a_email, a_user = f"avery-{RUN}@example.test", f"avery_{RUN}"
    b_email, b_user = f"jordan-{RUN}@example.test", f"jordan_{RUN}"
    page = laptop.new_page(); PAGES.append(page)
    errors = []
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)

    @step("Sign-up form validates and creates an account (laptop)")
    def _():
        global t_signup
        page.goto(f"{SITE}/signup.html")
        page.get_by_role("button", name="Create account").click()
        expect(page.get_by_text("Required.").first).to_be_visible()                  # empty form is refused
        page.get_by_label("Username").fill("admin")
        expect(page.get_by_text("That username is reserved.")).to_be_visible()
        page.get_by_label("Date of birth").fill(f"{time.gmtime().tm_year - 14}-05-01")
        page.get_by_label("Password", exact=True).fill("short")
        page.get_by_role("button", name="Create account").click()
        expect(page.get_by_text("Cinna accounts are for people 16 and over.")).to_be_visible()
        expect(page.get_by_text("Use at least 10 characters.")).to_be_visible()
        shot(page, "01-signup-errors")
        t_signup = sign_up(page, "Avery", "Tester", a_email, a_user, "1996-04-18")
        shot(page, "02-check-email")
        assert sql("select count(*) from auth.users where email = %s", a_email)[0][0] == 1

    @step("Sign-in before confirming is refused with a resend option")
    def _():
        sign_in(page, a_email, PW1)
        expect(page.get_by_text("Confirm your email first")).to_be_visible()
        expect(page.get_by_role("button", name="Send the link again")).to_be_visible()

    mobile = phone.new_page(); PAGES.append(mobile)

    @step("Email link opened on a different device confirms and signs in (phone)")
    def _():
        link = mail_link(a_email, "Confirm your Cinna account", t_signup - 1)
        assert link.startswith(SITE + "/app/#/auth/confirm?token_hash="), link
        mobile.goto(link)
        expect(mobile.get_by_text("Add a profile photo")).to_be_visible(timeout=15000)
        shot(mobile, "03-onboarding-photo-phone")

    @step("Onboarding saves every step and lands on the dashboard (phone)")
    def _():
        m = mobile
        m.get_by_role("button", name="Skip for now").click()
        expect(m.get_by_role("heading", name="What do you play?")).to_be_visible()
        m.get_by_role("button", name="Basketball", exact=True).click()
        m.get_by_role("button", name="Tennis", exact=True).click()
        m.locator(".pick").first.get_by_label("Level").select_option("intermediate")
        m.get_by_role("button", name="Point guard").click()
        shot(m, "04-onboarding-sports-phone")
        m.get_by_role("button", name="Continue", exact=True).click()
        m.get_by_label("General area").fill("Old East Village, London")
        m.get_by_role("button", name="Weekday evenings").click()
        m.get_by_role("button", name="Weekend mornings").click()
        m.get_by_role("button", name="Continue", exact=True).click()
        m.get_by_role("button", name="Pickup games").click()
        m.get_by_role("button", name="Leagues & tournaments").click()
        m.get_by_role("button", name="Both").click()
        m.get_by_role("button", name="Continue", exact=True).click()
        m.get_by_label("Bio (optional)").fill("Point guard. Weeknight runs.")
        shot(m, "05-onboarding-profile-phone")
        m.get_by_role("button", name="Finish").click()
        expect(m.get_by_role("heading", name="Welcome to Cinna, Avery.")).to_be_visible()
        m.get_by_role("button", name="Go to my dashboard").click()
        expect(m.get_by_role("heading", name=re.compile(r", Avery\.$"))).to_be_visible()
        shot(m, "06-home-phone")
        row = sql("""select p.bio, p.location_label, p.onboarded_at is not null, a.availability, a.play_styles, a.competitive_level
                     from public.profiles p join public.athlete_preferences a on a.user_id = p.id where p.username = %s""", a_user)[0]
        assert row[0] == "Point guard. Weeknight runs." and row[1] == "Old East Village, London" and row[2] is True, row
        assert row[3] == ["weekday_evening", "weekend_morning"] and row[4] == ["pickup", "leagues"] and row[5] == "both", row
        sports = sql("select sport_id, skill_level::text, positions, is_primary from public.athlete_sports a join public.profiles p on p.id = a.user_id where p.username = %s order by sport_id", a_user)
        assert sports == [("basketball", "intermediate", ["Point guard"], True), ("tennis", "beginner", [], False)], sports

    @step("Sign in on the laptop shows the same account; edits persist across reload")
    def _():
        sign_in(page, a_email, PW1)
        expect(page.get_by_role("heading", name=re.compile(r", Avery\.$"))).to_be_visible()
        shot(page, "07-home-laptop")
        page.goto(f"{SITE}/app/#/profile/edit")
        page.get_by_label("Bio").fill("Point guard. Weeknight runs. Saturday doubles.")
        page.get_by_label("Display name (optional)").fill("Avery T.")
        page.get_by_role("button", name="Save profile").click()
        expect(page.get_by_role("heading", name="Avery T.")).to_be_visible()
        page.reload()
        expect(page.get_by_text("Saturday doubles.")).to_be_visible()
        shot(page, "08-profile-laptop")
        mobile.goto(f"{SITE}/app/#/profile")            # the other device sees the change
        expect(mobile.get_by_text("Saturday doubles.")).to_be_visible()

    @step("Public profile link works signed out; private profiles disappear")
    def _():
        guest = browser.new_context().new_page()
        guest.goto(f"{SITE}/app/#/u/{a_user}")
        expect(guest.get_by_role("heading", name="Avery T.")).to_be_visible()
        expect(guest.get_by_text("Old East Village, London")).to_be_visible()
        shot(guest, "09-public-profile-guest")
        page.goto(f"{SITE}/app/#/settings/privacy")
        page.get_by_text("Private", exact=True).click()
        expect(page.get_by_text("Visibility updated.")).to_be_visible()
        guest.reload()
        expect(guest.get_by_text("This profile isn’t available")).to_be_visible()
        page.get_by_text("Public", exact=True).click()
        expect(page.get_by_text("Visibility updated.")).to_be_visible()
        guest.context.close()

    @step("Sign out, then sign back in with everything preserved")
    def _():
        page.goto(f"{SITE}/app/#/home")
        page.locator(".account-btn").click()
        page.get_by_role("menuitem", name="Sign out").click()
        expect(page.get_by_role("heading", name="Sign in")).to_be_visible()
        page.goto(f"{SITE}/app/#/home")                  # protected page sends you to sign-in
        expect(page.get_by_role("heading", name="Sign in")).to_be_visible()
        sign_in(page, a_email, PW1)
        expect(page.get_by_role("heading", name=re.compile(r", Avery\.$"))).to_be_visible()
        page.goto(f"{SITE}/app/#/profile")
        expect(page.get_by_text("Saturday doubles.")).to_be_visible()

    @step("Forgot password: email link, new password, old one stops working")
    def _():
        g = browser.new_context().new_page()
        g.goto(f"{SITE}/app/#/forgot")
        g.get_by_label("Email", exact=True).fill(a_email)
        t = time.time()
        g.get_by_role("button", name="Send reset link").click()
        expect(g.get_by_text("If an account uses")).to_be_visible()
        link = mail_link(a_email, "Reset your Cinna password", t - 1)
        g.goto(link)
        g.get_by_label("New password", exact=True).fill(PW2)
        g.get_by_label("Confirm new password").fill(PW2)
        g.get_by_role("button", name="Save password").click()
        expect(g.get_by_role("heading", name="Password updated")).to_be_visible()
        g.context.close()
        g2 = browser.new_context().new_page()
        sign_in(g2, a_email, PW1)
        expect(g2.get_by_text("don’t match an account")).to_be_visible()
        sign_in(g2, a_email, PW2)
        expect(g2.get_by_role("heading", name=re.compile(r", Avery\.$"))).to_be_visible()
        g2.context.close()

    other = browser.new_context(viewport={"width": 1280, "height": 860}).new_page(); PAGES.append(other)

    @step("A second, independent athlete registers")
    def _():
        t = sign_up(other, "Jordan", "Reyes", b_email, b_user, "1999-09-09")
        other.goto(mail_link(b_email, "Confirm your Cinna account", t - 1))
        expect(other.get_by_text("Add a profile photo")).to_be_visible(timeout=15000)
        for _ in range(4):
            other.get_by_role("button", name=re.compile("Skip for now|Continue")).last.click()
        other.get_by_role("button", name="Finish").click()
        other.get_by_role("button", name="Go to my dashboard").click()
        expect(other.get_by_role("heading", name=re.compile(r", Jordan\.$"))).to_be_visible()

    @step("Two-step verification: set up, then required at sign-in")
    def _():
        page.evaluate("localStorage.clear()"); page.reload()
        sign_in(page, a_email, PW2)
        expect(page.get_by_role("heading", name=re.compile(r", Avery\.$"))).to_be_visible()
        page.goto(f"{SITE}/app/#/settings/security")
        page.get_by_role("button", name="Set up two-step verification").click()
        secret = page.locator("code.secret").inner_text().strip()
        page.get_by_label("6-digit code from the app").fill(pyotp.TOTP(secret).now())
        page.get_by_role("button", name="Turn on").click()
        expect(page.get_by_text("Two-step verification is on.")).to_be_visible()
        shot(page, "10-security-laptop")
        page.locator(".account-btn").click()
        page.get_by_role("menuitem", name="Sign out").click()
        sign_in(page, a_email, PW2)
        expect(page.get_by_role("heading", name="Two-step verification")).to_be_visible()
        page.get_by_label("Code").fill("000000")
        page.get_by_role("button", name="Verify").click()
        expect(page.get_by_text("That code didn’t work.")).to_be_visible()
        time.sleep(1)
        page.get_by_label("Code").fill(pyotp.TOTP(secret).now())
        page.get_by_role("button", name="Verify").click()
        expect(page.get_by_role("heading", name=re.compile(r", Avery\.$"))).to_be_visible()

    @step("Cinna HQ: only for admins with a second factor; real numbers; suspension works")
    def _():
        other.goto(f"{SITE}/app/#/admin")
        expect(other.get_by_text("Cinna HQ is for platform staff")).to_be_visible()
        sql("insert into public.user_roles (user_id, role) select id, 'platform_admin' from auth.users where email = %s", a_email)
        page.goto(f"{SITE}/app/#/home"); page.reload()
        page.get_by_role("link", name="Cinna HQ").click()
        expect(page.get_by_role("heading", name="Platform overview")).to_be_visible()
        total = sql("select count(*) from public.profiles")[0][0]
        expect(page.locator(".stat").filter(has_text="Accounts").first.locator("b")).to_have_text(str(total))
        page.get_by_label("Search by username, name or email").fill(b_user)
        page.get_by_role("button", name="Search").click()
        expect(page.get_by_text(f"@{b_user}")).to_be_visible()
        shot(page, "11-hq-laptop")
        page.get_by_role("button", name="Suspend").click()
        page.get_by_label("Reason").fill("End-to-end test of suspension")
        page.get_by_role("button", name="Confirm").click()
        expect(page.get_by_text("suspended", exact=True)).to_be_visible()
        other.goto(f"{SITE}/app/#/profile/edit"); other.reload()
        expect(other.get_by_text("Your account is suspended")).to_be_visible()
        other.get_by_label("Bio").fill("should not save")
        other.get_by_role("button", name="Save profile").click()
        expect(other.get_by_text("Your account is restricted, so changes are paused")).to_be_visible()
        page.get_by_role("button", name="Restore").click()
        page.get_by_label("Reason").fill("Test complete")
        page.get_by_role("button", name="Confirm").click()
        expect(page.locator(".audit").get_by_text("admin.account_status_changed").first).to_be_visible()

    @step("Download data, then delete the account for good")
    def _():
        other.goto(f"{SITE}/app/#/settings/data")
        with other.expect_download() as d:
            other.get_by_role("button", name="Download my data").click()
        data = json.loads(pathlib.Path(d.value.path()).read_text())
        assert data["account"]["email"] == b_email and data["profile"]["username"] == b_user
        other.get_by_role("button", name="Delete my account").click()
        other.get_by_label(f"Type your username ({b_user}) to confirm").fill(b_user)
        other.get_by_label("Your password").fill(PW1)
        other.get_by_role("button", name="Delete permanently").click()
        expect(other.get_by_text("Your account and everything attached to it have been deleted.")).to_be_visible()
        assert sql("select count(*) from auth.users where email = %s", b_email)[0][0] == 0
        sign_in(other, b_email, PW1)
        expect(other.get_by_text("don’t match an account")).to_be_visible()

    @step("Old sign-in links and the business route forward to the real app")
    def _():
        g = browser.new_context().new_page()
        g.goto(f"{SITE}/signin.html?type=business")
        expect(g.get_by_role("heading", name="Business accounts")).to_be_visible()
        g.goto(f"{SITE}/signin.html")
        expect(g.get_by_role("heading", name="Sign in")).to_be_visible()
        g.goto(f"{SITE}/app/#/messages")
        expect(g.get_by_role("heading", name="Sign in")).to_be_visible()   # protected
        g.context.close()

    real_errors = [e for e in errors if "favicon" not in e and "fonts.g" not in e and "status of 4" not in e]
    RESULTS.append(("PASS" if not real_errors else "FAIL", "No unexpected console errors", "; ".join(real_errors)[:300]))
    browser.close()

for status, name, info in RESULTS:
    print(f"{status}  {name}  {info}")
print(f"\n{sum(r[0] == 'PASS' for r in RESULTS)}/{len(RESULTS)} passed · run {RUN} · screenshots in {SHOTS}")
sys.exit(0 if all(r[0] == "PASS" for r in RESULTS) else 1)
