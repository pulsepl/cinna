"""Email links as a hosted project sends them before custom SMTP is set up (Supabase's default
templates). Links go through /auth/v1/verify and come back to the app with ?code=… (PKCE).

    CINNA_DEFAULT_TEMPLATES=1 local/stack.sh start   # (restart Auth first)
    python3 app/tests/e2e_default_emails.py http://127.0.0.1:8765
"""
import json, pathlib, re, sys, time, urllib.request, uuid
from playwright.sync_api import expect, sync_playwright

SITE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8765"
ROOT = pathlib.Path(__file__).resolve().parents[2]
ENV = dict(l.split("=", 1) for l in (ROOT / "local/.env.local").read_text().splitlines() if "=" in l and not l.startswith("#"))
RUN = uuid.uuid4().hex[:5]
PW = "weeknight-runs-2026"
RESULTS = []


def verify_link(to, after):
    for _ in range(40):
        for m in json.load(urllib.request.urlopen(f"{ENV['MAILBOX_URL']}/messages?to={to}")):
            if m["at"] >= after:
                hit = re.search(r'href="([^"]+/verify\?[^"]+)"', m["html"] or "")
                if hit:
                    return hit.group(1).replace("&amp;", "&")
        time.sleep(0.25)
    raise AssertionError(f"no default-template email for {to}")


def check(name, fn):
    try:
        fn(); RESULTS.append(("PASS", name))
    except Exception as e:
        RESULTS.append(("FAIL", f"{name}: {str(e).splitlines()[0][:300]}"))


def sign_up(page, tag):
    email, user = f"{tag}-{RUN}@example.test", f"{tag}_{RUN}"
    page.goto(f"{SITE}/app/#/signup")
    page.get_by_label("First name").fill("Sam"); page.get_by_label("Last name").fill("Default")
    page.get_by_label("Email", exact=True).fill(email); page.get_by_label("Username").fill(user)
    expect(page.get_by_text(f"@{user} is available")).to_be_visible()
    page.get_by_label("Date of birth").fill("1994-02-02"); page.get_by_label("Password", exact=True).fill(PW)
    page.get_by_text("I agree to the").click()
    t = time.time()
    page.get_by_role("button", name="Create account").click()
    expect(page.get_by_role("heading", name="Check your email")).to_be_visible()
    return email, t


with sync_playwright() as p:
    browser = p.chromium.launch()
    a = browser.new_context().new_page()
    b = browser.new_context().new_page()

    def same_browser_confirm():
        email, t = sign_up(a, "same")
        link = verify_link(email, t - 1)
        assert "/auth/v1/verify?token=" in link and "redirect_to=" in link, link
        a.goto(link)
        expect(a.get_by_text("Add a profile photo")).to_be_visible(timeout=15000)
        assert "code=" not in a.url, a.url          # the address bar is tidied
        globals()["used_link"] = link
    check("Confirmation link in the same browser signs in and starts onboarding", same_browser_confirm)

    def other_browser_confirm():
        email, t = sign_up(b, "other")
        link = verify_link(email, t - 1)
        c = browser.new_context().new_page()
        c.goto(link)
        expect(c.get_by_text("Your email is confirmed. Sign in to continue.")).to_be_visible(timeout=15000)
        c.get_by_label("Email", exact=True).fill(email); c.get_by_label("Password", exact=True).fill(PW)
        c.get_by_role("button", name="Sign in").click()
        expect(c.get_by_text("Add a profile photo")).to_be_visible()
        globals()["other_email"] = email
        c.context.close()
    check("Confirmation link in another browser confirms the email, then sign-in works", other_browser_confirm)

    def reused_link():
        c = browser.new_context().new_page()
        c.goto(globals()["used_link"])
        expect(c.get_by_text("That link has expired or was already used.")).to_be_visible(timeout=15000)
        c.context.close()
    check("A used link says so instead of failing silently", reused_link)

    def recovery_same_browser():
        g = browser.new_context().new_page()
        g.goto(f"{SITE}/app/#/forgot")
        g.get_by_label("Email", exact=True).fill(globals()["other_email"])
        t = time.time()
        g.get_by_role("button", name="Send reset link").click()
        expect(g.get_by_text("If an account uses")).to_be_visible()
        link = verify_link(globals()["other_email"], t - 1)
        assert "flow%3Drecovery" in link or "flow=recovery" in link, link
        g.goto(link)
        expect(g.get_by_role("heading", name="Choose a new password")).to_be_visible(timeout=15000)
        g.get_by_label("New password", exact=True).fill("saturday-doubles-27"); g.get_by_label("Confirm new password").fill("saturday-doubles-27")
        g.get_by_role("button", name="Save password").click()
        expect(g.get_by_role("heading", name="Password updated")).to_be_visible()
        g.context.close()
    check("Reset link in the same browser sets a new password", recovery_same_browser)

    def recovery_other_browser():
        g = browser.new_context().new_page()
        g.goto(f"{SITE}/app/#/forgot")
        g.get_by_label("Email", exact=True).fill(globals()["other_email"])
        t = time.time()
        g.get_by_role("button", name="Send reset link").click()
        expect(g.get_by_text("If an account uses")).to_be_visible()
        link = verify_link(globals()["other_email"], t - 1)
        h = browser.new_context().new_page()
        h.goto(link)
        expect(h.get_by_text("Password reset links work in the browser where you asked for them.")).to_be_visible(timeout=15000)
        g.context.close(); h.context.close()
    check("Reset link in another browser explains what to do", recovery_other_browser)
    browser.close()

for r in RESULTS:
    print(*r)
print(f"\n{sum(r[0] == 'PASS' for r in RESULTS)}/{len(RESULTS)} passed · run {RUN}")
sys.exit(0 if all(r[0] == "PASS" for r in RESULTS) else 1)
