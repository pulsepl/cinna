"""Generates the static Cinna website into ./site. Run: python3 build.py"""
import pathlib, shutil, datetime

ROOT = pathlib.Path(__file__).parent
OUT = ROOT / "site"
BETA = "https://testflight.apple.com/join/S8zFKzYh"
P = lambda i, w=1600: f"https://images.unsplash.com/photo-{i}?w={w}&q=72&auto=format&fit=crop"
WORDMARK = '<img class="logo-img" src="assets/wordmark.png" alt="Cinna" width="120" height="18">'
LOGO = '<img class="logo-img logo-full" src="assets/logo.png" alt="Cinna">'
YEAR = datetime.date.today().year

NAV = [("discover.html", "Discover"), ("motorsport.html", "Motorsport"), ("competitions.html", "Competitions"),
       ("business.html", "For business"), ("safety.html", "Safety"), ("help.html", "Help")]

ICON = {
 "pin": '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 21s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="9" r="2.5"/></svg>',
 "people": '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="9" cy="8" r="3.2"/><path d="M3 20c.7-3.4 3.2-5.2 6-5.2s5.3 1.8 6 5.2"/><circle cx="17" cy="9" r="2.5"/><path d="M16 14.6c2.6.2 4.4 1.9 5 4.9"/></svg>',
 "chat": '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 5h16v11H9l-5 4z"/></svg>',
 "trophy": '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4M12 14v4M8 20h8"/></svg>',
 "shield": '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 3 5 6v6c0 4.4 3 7.6 7 9 4-1.4 7-4.6 7-9V6z"/><path d="m9 12 2 2 4-4"/></svg>',
 "building": '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 21V5l8-2v18M12 8l8 2v11M8 8v.01M8 12v.01M8 16v.01M16 13v.01M16 17v.01M2 21h20"/></svg>',
 "chart": '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
 "camera": '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>',
}

STAR_FINISH = {"bronze": ("#7A4B2E", "#C89B72", "#8C5A3C"), "silver": ("#8A9097", "#E6E9EC", "#989EA5"),
               "gold": ("#A4855A", "#EAD7AE", "#AE8D5D"), "platinum": ("#9AA3AC", "#F4F6F8", "#B5C0CA")}
def star(t):
    a, b, c = STAR_FINISH[t]
    return (f'<svg class="star" viewBox="0 0 24 24"><defs><linearGradient id="g{t}" x1="0" y1="0" x2="1" y2="1">'
            f'<stop offset="0" stop-color="{a}"/><stop offset=".5" stop-color="{b}"/><stop offset="1" stop-color="{c}"/></linearGradient></defs>'
            f'<path fill="url(#g{t})" stroke="rgba(255,255,255,.35)" stroke-width=".4" d="M12 2.6l2.9 6 6.6.8-4.9 4.6 1.3 6.5L12 17.3l-5.9 3.2 1.3-6.5L2.5 9.4l6.6-.8z"/></svg>')

def page(name, title, body, desc="Cinna is the social network for sport. Find games near you, meet people who play, and build your sporting identity.", scripts=(), head="", body_class="", tail=""):
    links = "".join(f'<a href="{h}"{" class=active" if h == name else ""}>{t}</a>' for h, t in NAV)
    extra = "".join(f'<script src="assets/{s}" defer></script>' for s in scripts)
    html = f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>{title}</title>
<meta name="description" content="{desc}">
<meta property="og:title" content="{title}">
<meta property="og:description" content="{desc}">
<meta property="og:image" content="{P('1546519638-68e109498ffc', 1200)}">
<meta name="theme-color" content="#0C0D0F">
<link rel="icon" href="assets/icon.png">
<link rel="apple-touch-icon" href="assets/icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="assets/styles.css">
{head}
</head>
<body class="{body_class}">
<header class="nav"><div class="wrap">
  <a href="index.html" aria-label="Cinna home">{WORDMARK}</a>
  <nav class="links">{links}</nav>
  <div class="right">
    <a class="btn ghost" href="app/#/signin">Sign in</a>
    <a class="btn primary" href="app/#/signup">Get started</a>
    <button class="menu-btn" aria-label="Menu">☰</button>
  </div>
</div></header>
<main>
{body}
</main>
<footer><div class="wrap">
  <div class="cols">
    <div>{WORDMARK}<p style="margin-top:12px;max-width:280px">The world plays together. The social network for sport, starting in Toronto.</p></div>
    <div><h4>Product</h4><a href="discover.html">Discover</a><a href="motorsport.html">Motorsport</a><a href="index.html#competitions">Competitions</a><a href="index.html#fantasy">Fantasy</a><a href="index.html#status">Star Status</a><a href="app/#/signup">Create an account</a><a href="app/#/signin">Sign in</a></div>
    <div><h4>Company</h4><a href="about.html">About Cinna</a><a href="business.html">For business</a><a href="safety.html">Safety & verification</a><a href="help.html">Help centre</a></div>
    <div><h4>Legal</h4><a href="privacy.html">Privacy policy</a><a href="terms.html">Terms of service</a><a href="guidelines.html">Community guidelines</a></div>
  </div>
  <div class="legal"><span>© {YEAR} Cinna. All rights reserved.</span><span>Photography from Unsplash.</span></div>
</div></footer>
<script src="assets/site.js" defer></script>{extra}{tail}
</body>
</html>"""
    (OUT / name).write_text(html)

def doc(name, title, inner, desc):
    page(name, f"{title} — Cinna", f'<article class="doc">{inner}</article>', desc)

# ---------------------------------------------------------------- Home
def feature(icon, h, p):
    return f'<div class="card feature reveal"><div class="icon">{ICON[icon]}</div><h3>{h}</h3><p>{p}</p></div>'

home = f"""
<section class="hero">
  <div class="bg"><img src="{P('1546519638-68e109498ffc', 2200)}" alt="" fetchpriority="high"></div>
  <div class="wrap">
    <span class="eyebrow" style="color:rgba(244,245,247,.6)">The social network for sport</span>
    <h1 class="display" style="margin-top:16px">The world<br>plays <span class="grad-text">together.</span></h1>
    <p class="lead">Find a game tonight, meet the people who play it, and build a sporting identity that's earned on the court, not the feed.</p>
    <div class="ctas">
      <a class="btn primary lg" href="#download">Join the beta</a>
      <a class="btn ghost lg" href="discover.html" style="color:#F4F5F7">Explore games near you</a>
    </div>
    <p class="meta">Now in private beta on iPhone · Toronto</p>
  </div>
</section>

<section>
  <div class="wrap split">
    <div class="reveal">
      <span class="eyebrow">Discover</span>
      <h2 class="h2" style="margin-top:14px">Every court, field and club.<br><span class="muted">On one live map.</span></h2>
      <p class="lead" style="margin-top:18px">Cinna shows the games happening around you right now: pickup runs, drop-ins, leagues and classes, with real spots left and who's going.</p>
      <ul class="checklist">
        <li>Live map of games within reach, updated as people join.</li>
        <li>Filter by sport, level, time and how far you'll travel.</li>
        <li>Your exact location is never shown to other players.</li>
      </ul>
    </div>
    <div class="reveal">
      <div class="phone"><div class="screen"><div class="island"></div>
        <div class="map"><div class="grid-lines"></div><div class="range"></div><div class="sweep"></div>
          <span class="chip">LIVE · TORONTO</span>
          <span class="pin" style="left:30%;top:40%;background:#E0773A"></span>
          <span class="pin" style="left:62%;top:34%;background:#2FA36D"></span>
          <span class="pin" style="left:48%;top:66%;background:#3FA7B5"></span>
          <span class="pin" style="left:72%;top:60%;background:#E1A93B"></span>
          <span class="pin" style="left:22%;top:70%;background:#C74B6B"></span>
        </div>
        <div class="rows">
          <div class="row"><div class="th" style="background-image:url({P('1608245449230-4ac19066d2d0', 200)})"></div><div><b>Underpass Evening Run</b><span>Tonight 7:00 · 3 spots left</span></div></div>
          <div class="row"><div class="th" style="background-image:url({P('1517747614396-d21a78b850e8', 200)})"></div><div><b>Christie Pits 7v7</b><span>Tomorrow 6:30 · 4 spots left</span></div></div>
          <div class="row"><div class="th" style="background-image:url({P('1711996151738-657bd95b7cdb', 200)})"></div><div><b>Intro Pickleball Drop-in</b><span>Tonight 8:00 · Official</span></div></div>
        </div>
      </div></div>
    </div>
  </div>
</section>

<section style="background:var(--bg2)">
  <div class="wrap">
    <div class="section-head reveal"><span class="eyebrow">Social</span>
      <h2 class="h2">Meet the people<br>you play with.</h2>
      <p class="lead">Follow athletes, share the game, and keep the group together after the final whistle.</p></div>
    <div class="grid g3">
      {feature("camera", "Posts from the game", "Photos, videos and recaps from the games you actually played, with the sport, place and event tagged.")}
      {feature("people", "Follow athletes and clubs", "Build a network around shared sports and courts. Private profiles stay private.")}
      {feature("chat", "Group chats that run themselves", "Every game gets a chat for confirmed players. Teams, leagues and friends get theirs too.")}
    </div>
  </div>
</section>

<section id="status">
  <div class="wrap">
    <div class="section-head reveal"><span class="eyebrow">Cinna Star Status</span>
      <h2 class="h2">Recognition you<br>can't buy.</h2>
      <p class="lead">Status is earned only from completed, confirmed games. Players check in with the host's code at the court, and no-shows never count.</p></div>
    <div class="stars">
      <div class="card star-card reveal">{star('bronze')}<h3>Bronze Star</h3><p>3 completed games</p></div>
      <div class="card star-card reveal">{star('silver')}<h3>Silver Star</h3><p>10 completed games</p></div>
      <div class="card star-card reveal">{star('gold')}<h3>Gold Star</h3><p>25 completed games</p></div>
      <div class="card star-card reveal">{star('platinum')}<h3>Platinum Star</h3><p>50 attended and 15 hosted</p></div>
    </div>
    <p class="small" style="margin-top:18px">Hosting counts double toward Bronze, Silver and Gold. Platinum needs both, counted separately.</p>
  </div>
</section>

<section id="competitions" style="background:var(--bg2)">
  <div class="wrap">
    <div class="section-head reveal"><span class="eyebrow">Cinna Competitions</span>
      <h2 class="h2">Tournaments, run<br>like the pros.</h2>
      <p class="lead">Organisers build brackets, schedules and standings from the web. Players register, follow their matches and see confirmed results in the app.</p></div>
    <div class="card reveal">
      <div class="bracket">
        <div class="round"><span class="label">Quarterfinals</span>
          <div class="match"><div class="w"><span>Bellwoods Hoopers</span><span>21</span></div><div><span>Queen West Five</span><span>17</span></div></div>
          <div class="match"><div><span>Danforth Dime</span><span>15</span></div><div class="w"><span>Riverdale Run</span><span>21</span></div></div>
          <div class="match"><div class="w"><span>Harbour Heat</span><span>21</span></div><div><span>Annex Assist</span><span>19</span></div></div>
          <div class="match"><div><span>Junction Jumpers</span><span>12</span></div><div class="w"><span>North Court</span><span>21</span></div></div>
        </div>
        <div class="round"><span class="label">Semifinals</span>
          <div class="match"><div class="w"><span>Bellwoods Hoopers</span><span>21</span></div><div><span>Riverdale Run</span><span>18</span></div></div>
          <div class="match"><div><span>Harbour Heat</span><span>20</span></div><div class="w"><span>North Court</span><span>22</span></div></div>
        </div>
        <div class="round"><span class="label">Final · Sat 7:00 PM</span>
          <div class="match"><div><span>Bellwoods Hoopers</span><span>—</span></div><div><span>North Court</span><span>—</span></div></div>
        </div>
      </div>
    </div>
    <p class="small" style="margin-top:14px">Sample bracket. Single and double elimination, round robin, group stages, Swiss and seasonal leagues.</p>
  </div>
</section>

<section id="fantasy">
  <div class="wrap split">
    <div class="reveal">
      <span class="eyebrow">Cinna Fantasy</span>
      <h2 class="h2" style="margin-top:14px">Draft the players<br><span class="muted">from your own league.</span></h2>
      <p class="lead" style="margin-top:18px">Local fantasy turns real Cinna leagues into a season-long competition, scored from verified results, with the consent of every player involved.</p>
      <ul class="checklist">
        <li>Live draft rooms: snake, linear or auction.</li>
        <li>Lineups, trades, waivers and playoffs.</li>
        <li>Always free to play. No betting, no cash prizes.</li>
      </ul>
    </div>
    <div class="card reveal">
      <table class="table">
        <thead><tr><th>#</th><th>Manager</th><th>W–L</th><th>Points</th></tr></thead>
        <tbody>
          <tr><td>1</td><td>Court Vision</td><td>7–1</td><td>1,284.5</td></tr>
          <tr><td>2</td><td>Pick & Roll Club</td><td>6–2</td><td>1,221.0</td></tr>
          <tr><td>3</td><td>Full Court Press</td><td>5–3</td><td>1,198.5</td></tr>
          <tr><td>4</td><td>Bench Mob</td><td>4–4</td><td>1,102.0</td></tr>
          <tr><td>5</td><td>Glass Cleaners</td><td>2–6</td><td>987.5</td></tr>
        </tbody>
      </table>
      <p class="small" style="padding:0 16px 16px">Sample standings.</p>
    </div>
  </div>
</section>

<section style="background:var(--bg2)">
  <div class="wrap">
    <div class="section-head reveal"><span class="eyebrow">Trust</span>
      <h2 class="h2">Built for meeting<br>people in real life.</h2>
      <p class="lead">Three separate signals, each with a clear meaning.</p></div>
    <div class="grid g3">
      {feature("shield", "Verified identity", "Optional ID verification through a specialist provider. Cinna never stores your documents.")}
      {feature("building", "Verified business", "Facilities and clubs are checked before they can post official events.")}
      {feature("chart", "Star Status", "Shows how much someone plays and organises. It's earned, never bought.")}
    </div>
    <p class="small" style="margin-top:18px">None of these signals guarantees a person is safe. <a href="safety.html" style="color:var(--accent)">How Cinna approaches safety →</a></p>
  </div>
</section>

<section>
  <div class="wrap split">
    <div class="reveal" style="border-radius:var(--radius);overflow:hidden;aspect-ratio:4/3">
      <img src="{P('1517836357463-d25dfeac3438', 1400)}" alt="" style="width:100%;height:100%;object-fit:cover">
    </div>
    <div class="reveal">
      <span class="eyebrow">For business</span>
      <h2 class="h2" style="margin-top:14px">Fill your courts.<br><span class="muted">Grow your community.</span></h2>
      <p class="lead" style="margin-top:18px">Facilities, clubs, academies and organisers get a verified profile, official events, tournaments and a dashboard for every location.</p>
      <a class="btn ghost lg" href="business.html" style="margin-top:28px">Cinna for business</a>
    </div>
  </div>
</section>

<section id="download">
  <div class="wrap">
    <div class="card cta-band reveal">
      {LOGO}
      <h2 class="h2" style="margin-top:18px">Your next game is<br>closer than you think.</h2>
      <p class="lead" style="margin:18px auto 0">Cinna is in private beta on iPhone. Join through TestFlight and play this week.</p>
      <div style="display:flex;gap:12px;justify-content:center;margin-top:30px;flex-wrap:wrap">
        <a class="btn primary lg" href="{BETA}">Join the iPhone beta</a>
        <a class="btn ghost lg" href="discover.html">Browse games first</a>
      </div>
      <p class="small" style="margin-top:18px">App Store release coming soon. The beta link opens once Apple approves the first public build.</p>
    </div>
  </div>
</section>
"""

# ---------------------------------------------------------------- Competitions
_comp_start = home.index('<section id="competitions"'); _comp_end = home.index('<section', _comp_start + 10)
_fan_end = home.index('<section', _comp_end + 10)
competitions = (home[_comp_start:_comp_end].replace('id="competitions"', 'id="tournaments"')
  + home[_comp_end:_fan_end].replace('id="fantasy"', 'id="leagues"')
  + f"""<section id="create"><div class="wrap"><div class="card cta-band">
    <span class="eyebrow">Create a competition</span>
    <h2 class="h2" style="margin-top:14px">Run your own tournament or league.</h2>
    <p class="lead" style="margin:18px auto 0">Organiser tools for brackets, schedules, rosters and results open with Cinna accounts. Join the beta to be first in.</p>
    <div style="margin-top:28px"><a class="btn primary lg" href="{BETA}">Join the iPhone beta</a></div></div></div></section>""")
competitions = competitions.replace('<section id="tournaments"', '<section id="tournaments" style="padding-top:80px"', 1)

# ---------------------------------------------------------------- Discover
discover = """
<section style="padding-top:72px">
  <div class="wrap">
    <div class="section-head"><span class="eyebrow">Discover · Toronto</span>
      <h1 class="h2">Public games and places to play.</h1>
      <p class="lead">Browse what's on before you sign up. Join from the app to save your spot.</p></div>
    <div class="tabs"><button class="on" data-t="events">Games</button><button data-t="places">Places</button></div>
    <div class="toolbar"><input id="q" class="search" type="search" placeholder="Search games, parks and clubs" aria-label="Search"></div>
    <div class="toolbar" id="sport-chips"></div>
    <div class="grid g3" id="results"></div>
    <p class="notice" style="margin-top:28px">You're seeing sample games while Cinna is in beta. Only events their hosts mark as public appear here, and private games never do.</p>
  </div>
</section>
"""

# ---------------------------------------------------------------- Business
business = f"""
<section class="hero" style="min-height:72svh">
  <div class="bg"><img src="{P('1608245449230-4ac19066d2d0', 2200)}" alt=""></div>
  <div class="wrap">
    <span class="eyebrow" style="color:rgba(244,245,247,.6)">Cinna for business</span>
    <h1 class="display" style="margin-top:16px;font-size:clamp(40px,6.5vw,84px)">Where players<br>find your venue.</h1>
    <p class="lead">A verified home on Cinna for facilities, clubs, academies, universities and organisers.</p>
  </div>
</section>
<section>
  <div class="wrap">
    <div class="grid g3">
      {feature("building", "Verified business profile", "Logo, photography, locations, hours, sports and contact details, with a verified badge once checked.")}
      {feature("pin", "Every location, one dashboard", "Manage multiple sites, opening hours and facility details from a desktop dashboard.")}
      {feature("trophy", "Official events & tournaments", "Publish drop-ins, classes, leagues and tournaments, clearly marked as official.")}
      {feature("people", "Followers & announcements", "Players follow your venue, and your announcements appear in their feed.")}
      {feature("shield", "Staff roles & permissions", "Owner, admin, location manager, organiser, marketing and staff, each with the right access.")}
      {feature("chart", "Engagement insights", "See registrations, attendance and community growth across locations.")}
    </div>
  </div>
</section>
<section style="background:var(--bg2)">
  <div class="wrap split">
    <div><span class="eyebrow">Who it's for</span><h2 class="h2" style="margin-top:14px">Built for sport,<br>at every size.</h2></div>
    <p class="lead">Basketball complexes, soccer facilities, tennis and pickleball clubs, golf courses, gyms, boxing clubs, recreation centres, universities, academies, professional organisations, tournament organisers and community associations.</p>
  </div>
</section>
<section id="join">
  <div class="wrap"><div class="card cta-band">
    <h2 class="h2">Business workspaces open soon.</h2>
    <p class="lead" style="margin:18px auto 0">Organization profiles, venue claims with verification, staff permissions and official events open in the next stages of the platform. Create a personal Cinna account today: your business workspace will attach to it, so there's nothing to redo.</p>
    <div style="margin-top:28px;display:flex;gap:12px;justify-content:center;flex-wrap:wrap"><a class="btn primary lg" href="app/#/signup">Create your account</a><a class="btn ghost lg" href="{BETA}">Join the iPhone beta</a></div>
  </div></div>
</section>
"""


# ---------------------------------------------------------------- Motorsport
VENUES = [
  ("circuit", "Canadian Tire Motorsport Park", "Bowmanville", "3233 Concession Road 10", "Road course of about 4 km, plus a Driver Development Centre racing school.", "https://canadiantiremotorsportpark.com", "1572359642202-3cc832e60700"),
  ("circuit", "Calabogie Motorsports Park", "Calabogie", "Ottawa Valley", "A 5.05 km road course, among the longest in Canada; track days and club racing.", "https://calabogiemotorsports.com", "1557775692-91fa57f514a6"),
  ("circuit", "Shannonville Motorsport Park", "Shannonville", "7047 Old Highway 2", "Multi-layout road course of about 4 km, open since 1974.", "https://shannonville.com", "1467277378664-19a209d31b02"),
  ("drag", "Toronto Motorsports Park", "Cayuga", "1040 Kohler Road", "A drag strip plus a road course of about 3 km.", "https://torontomotorsportspark.com", "1759169955381-0d930b1b2067"),
  ("drag", "Grand Bend Motorplex", "Grand Bend", "70292 Grand Bend Line", "Quarter-mile drag strip and motocross, under an hour from London. Season runs May to October.", "https://grandbendmotorplex.com", "1635257600832-161522894a0c"),
  ("oval", "Delaware Speedway", "Delaware, near London", "1640 Gideon Drive", "Half-mile paved oval, open since 1952, with stock-car racing on summer Friday nights.", "https://delawarespeedway.com", "1623255405531-f605a7a39e4c"),
  ("karting", "3-S Go-Karts", "Sutton", "26346 Park Road", "A 1,000 m kart circuit that hosts championship events.", "https://3sgokartsinternational.com", "1505570554449-69ce7d4fa36b"),
  ("karting", "Warp Drive Race Park", "Windsor", "Next to Windsor Airport", "One of the largest outdoor concrete kart tracks in Canada. Seasonal, so check dates before you go.", "https://visitwindsoressex.com/places/warp-drive/", "1560990817-4dea4e44b52e"),
]
KIND = {"circuit": "Road course", "drag": "Drag strip", "oval": "Oval", "karting": "Karting"}
def venue_card(v):
    k, name, town, addr, line, url, ph = v
    return f"""<article class="card photo-card venue reveal" data-k="{k}">
  <div class="ph"><img loading="lazy" alt="" src="{P(ph, 900)}"><span class="tag">{KIND[k]}</span></div>
  <div class="body"><h3>{name}</h3><div class="sub">{town} · {addr}</div><p class="muted" style="font-size:14px;margin-top:10px">{line}</p>
  <div class="foot"><a class="btn ghost" href="{url}" rel="noopener">{"Venue info" if "visitwindsor" in url else "Official site"}</a></div></div></article>"""
motorsport = f"""
<section class="hero" style="min-height:78svh">
  <div class="bg"><img src="{P('1557775692-91fa57f514a6', 2200)}" alt=""></div>
  <div class="wrap">
    <span class="eyebrow" style="color:rgba(244,245,247,.6)">Motorsport on Cinna</span>
    <h1 class="display" style="margin-top:16px;font-size:clamp(44px,7vw,96px)">From the court<br>to the <span class="grad-text">circuit.</span></h1>
    <p class="lead">Track days, karting, drag nights and Cars &amp; Coffee. Find the places in Ontario where people who love driving meet, on closed courses.</p>
  </div>
</section>
<section style="padding-top:80px">
  <div class="wrap">
    <div class="section-head"><span class="eyebrow">Places to drive · Ontario</span>
      <h2 class="h2">Tracks and kart circuits.</h2>
      <p class="lead">Real facilities, listed with each one's official site for sessions, rules and tickets.</p></div>
    <div class="toolbar" id="vchips">
      <button class="chip on" data-k="all">All</button><button class="chip" data-k="circuit">Road courses</button><button class="chip" data-k="drag">Drag strips</button><button class="chip" data-k="karting">Karting</button><button class="chip" data-k="oval">Ovals</button>
    </div>
    <div class="grid g3" id="venues">{''.join(venue_card(v) for v in VENUES)}</div>
    <p class="notice" style="margin-top:24px">Cinna isn't affiliated with these facilities. Check each venue's site for current schedules, driver requirements and prices. Photos are illustrative and don't show these venues.</p>
  </div>
</section>
<section style="background:var(--bg2)">
  <div class="wrap">
    <div class="section-head"><span class="eyebrow">Coming with Cinna accounts</span><h2 class="h2">Your garage, your clubs,<br>your lap times.</h2></div>
    <div class="grid g3">
      {feature("camera", "Cinna Garage", "Showcase your cars and document every build. VINs, plates and where you keep a car are never required.")}
      {feature("people", "Car clubs and Cars &amp; Coffee", "Join marque and local clubs, and set up private track days or invite-only meets for your group.")}
      {feature("chart", "Driver history", "Lap times per track and configuration, kept apart from casual meets. Official results only from the organisers.")}
    </div>
  </div>
</section>
<section>
  <div class="wrap split">
    <div><span class="eyebrow">Safety first</span><h2 class="h2" style="margin-top:14px">Closed courses only.</h2></div>
    <div><p class="lead">Cinna lists driving events at authorised venues. We don't list street racing, timed public-road runs or unauthorised meets, and there are no public-road speed leaderboards. Group cruises follow the rules of the road and are never timed.</p>
      <a class="btn ghost lg" href="business.html#join" style="margin-top:24px">List your track or club</a></div>
  </div>
</section>
<script>
document.getElementById('vchips').addEventListener('click', (e) => {{ const b = e.target.closest('button'); if (!b) return;
  document.querySelectorAll('#vchips .chip').forEach((c) => c.classList.toggle('on', c === b));
  document.querySelectorAll('#venues .venue').forEach((v) => {{ v.style.display = b.dataset.k === 'all' || v.dataset.k === b.dataset.k ? '' : 'none'; }}); }});
</script>
"""

# ---------------------------------------------------------------- Accounts
def auth(name, title, route):
    """signin.html and signup.html predate the web app; they forward to it, keeping ?type=business."""
    html = f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title} — Cinna</title><meta name="robots" content="noindex"><link rel="icon" href="assets/icon.png">
<script>location.replace(new URLSearchParams(location.search).get('type') === 'business' ? 'app/#/signup?type=business' : 'app/#{route}');</script>
<meta http-equiv="refresh" content="1; url=app/#{route}">
</head><body style="font-family:-apple-system,sans-serif;background:#0C0D0F;color:#F4F5F7;padding:40px">
<p><a style="color:#7FAAEB" href="app/#{route}">Continue to {title.lower()}</a></p></body></html>"""
    (OUT / name).write_text(html)

# ---------------------------------------------------------------- Docs
help_doc = """
<span class="eyebrow">Help centre</span><h1>How can we help?</h1>
<p>Answers to the most common questions about Cinna. Can't find what you need? Use <b>Profile → Settings → Help</b> in the app.</p>
<h2>Getting started</h2>
<details><summary>What is Cinna?</summary><p>Cinna is the social network for sport. You can find games near you, join them, chat with the other players, follow people and venues, and build your sporting record.</p></details>
<details><summary>How do I get the app?</summary><p>Cinna is in private beta on iPhone through Apple's TestFlight. Install TestFlight from the App Store, then open the beta link on the home page. The App Store release is coming soon.</p></details>
<details><summary>Is Cinna free?</summary><p>Yes. Finding, joining and hosting games is free. Some venues may charge for their own sessions, and the price is always shown before you join.</p></details>
<h2>Games</h2>
<details><summary>How do I join a game?</summary><p>Open a game and tap Join. If it's full you can join the waitlist, and if the host approves players you'll send a request. Once you're confirmed you'll get access to the game chat.</p></details>
<details><summary>Does joining a game reserve the court?</summary><p>No. A community game only means players are meeting there. Unless a game says the facility is booked, the space is first come, first served.</p></details>
<details><summary>What if I can't make it?</summary><p>Leave the game before it starts so someone on the waitlist can take your spot.</p></details>
<h2>Star Status</h2>
<details><summary>How do I earn status?</summary><p>Play and host completed games. At the court, check in with the host's 4-digit code, which changes every 15 minutes. Hosts can also confirm who played for up to 48 hours after the game.</p></details>
<details><summary>Why didn't a game count?</summary><p>Only completed games where your attendance was confirmed count. Cancelled games, no-shows and games you only joined don't. A game you host counts once at least two other players are confirmed there.</p></details>
<details><summary>Can I buy status?</summary><p>No. Star Status can only be earned by playing.</p></details>
<h2>Account & privacy</h2>
<details><summary>Who can see my location?</summary><p>Nobody sees your exact location. Cinna uses your approximate area to show nearby games, and other players only see the general area you choose.</p></details>
<details><summary>How do I block or report someone?</summary><p>Open their profile, tap the menu, and choose Block or Report. Blocked people can't message you or see your games.</p></details>
<details><summary>How do I delete my account?</summary><p>Account deletion arrives with Cinna accounts. While in beta, all your data stays on your phone, and deleting the app removes it.</p></details>
"""

safety_doc = """
<span class="eyebrow">Safety & verification</span><h1>Playing safely with people you meet on Cinna.</h1>
<p>Cinna helps people meet in real life, so safety is built into how it works.</p>
<h2>Three separate trust signals</h2>
<ul>
<li><b>Verified identity.</b> The person completed an ID check with Cinna's verification provider. It confirms who they are, not whether they're safe or have a criminal record.</li>
<li><b>Verified business.</b> Cinna checked that the organisation is real. It isn't an endorsement.</li>
<li><b>Star Status.</b> Shows how many confirmed games someone has played and hosted. A Platinum player isn't automatically identity-verified.</li>
</ul>
<h2>Identity verification</h2>
<p>Verification will be optional and handled by a specialist provider such as Stripe Identity or Persona. Your ID documents stay with that provider. Cinna only stores your verification result. Nobody can give themselves the verified badge.</p>
<h2>Before you play</h2>
<ul>
<li>Meet in public places like parks, courts and facilities.</li>
<li>Check the host's profile, the game details and the venue.</li>
<li>Tell a friend where you're going.</li>
<li>Trust your instincts and leave if something feels wrong.</li>
</ul>
<h2>Report, block, get help</h2>
<p>You can report a person, a game or a message from its menu, and block anyone at any time. If you're in danger, call 911.</p>
"""

guidelines_doc = """
<span class="eyebrow">Community guidelines</span><h1>Play fair, on and off the court.</h1>
<h2>Respect everyone</h2><p>No harassment, hate, threats or discrimination of any kind. Disagreements over a call stay on the court.</p>
<h2>Show up</h2><p>If you join, come. If you can't, leave the game early so someone else can play. Repeated no-shows may limit your account.</p>
<h2>Be honest</h2><p>Use your real name and an accurate skill level. Don't create fake games, accounts or check-ins, or try to manipulate Star Status. Fraud can cost your status and your account.</p>
<h2>Keep it about sport</h2><p>No spam, unsolicited promotion, or sexual or violent content. Businesses must mark official events clearly.</p>
<h2>Protect privacy</h2><p>Don't share someone's personal information, private messages or exact location without their consent.</p>
<h2>Young athletes</h2><p>Cinna is for people aged 16 and over. Events involving minors must follow the venue's safeguarding rules.</p>
<h2>Enforcement</h2><p>We may remove content, limit features or close accounts that break these guidelines. You can appeal any decision through the Help centre.</p>
"""

privacy_doc = """
<span class="eyebrow">Privacy policy</span><h1>Privacy policy</h1>
<p class="small">Draft for beta. This will be reviewed by legal counsel before public launch.</p>
<h2>What we collect</h2>
<ul><li>Account details: your name, username, email and profile photo.</li><li>Sporting profile: the sports you play, your skill level, availability, and the games you join or host.</li>
<li>Approximate location, used to show nearby games. We don't share your precise location.</li><li>Content: posts, messages, reports and check-ins.</li>
<li>Verification result, if you choose to verify. Your ID documents stay with our verification provider.</li></ul>
<h2>How we use it</h2><p>To run Cinna: matching you with games, keeping events and chats working, recognising Star Status, preventing fraud and abuse, and keeping people safe.</p>
<h2>What others can see</h2><p>Your public profile and the activity you choose to share. Private accounts limit this to approved followers. You can hide your activity in Settings.</p>
<h2>Sharing</h2><p>We don't sell your personal information. We share data only with service providers that help us run Cinna (hosting, verification, messaging), when the law requires it, or to protect someone's safety.</p>
<h2>Your rights</h2><p>Under Canadian privacy law (PIPEDA), you can access, correct, export or delete your information. Contact us through the Help centre.</p>
<h2>Retention</h2><p>We keep your data while your account is open. When you delete your account, we delete or anonymise it, except where we're legally required to keep it.</p>
<h2>Beta note</h2><p>During the beta, the app stores its data only on your phone.</p>
"""

terms_doc = """
<span class="eyebrow">Terms of service</span><h1>Terms of service</h1>
<p class="small">Draft for beta. This will be reviewed by legal counsel before public launch.</p>
<h2>Using Cinna</h2><p>You must be 16 or older and give accurate information. You're responsible for your account and everything done with it.</p>
<h2>Games and real-world activity</h2><p>Cinna helps people organise and find sporting activity but doesn't run community games. Sport carries a risk of injury. You take part at your own risk, and you're responsible for following venue rules and local laws.</p>
<h2>Bookings and venues</h2><p>Unless a game says the facility is booked, joining a game doesn't reserve a space. Paid sessions are between you and the venue.</p>
<h2>Your content</h2><p>You own what you post. You give Cinna permission to display it so the service works. Don't post anything you don't have the right to share.</p>
<h2>Status, competitions and fantasy</h2><p>Star Status, tournament results and fantasy scores are based on confirmed activity. We may correct them if records are wrong or manipulated. Cinna Fantasy is free to play and offers no cash prizes or wagering.</p>
<h2>Termination</h2><p>You can stop using Cinna at any time. We may suspend accounts that break these terms or the community guidelines.</p>
<h2>Liability</h2><p>Cinna is provided as is. To the extent the law allows, we aren't liable for injuries, losses or disputes arising from activities you arrange through Cinna.</p>
<h2>Governing law</h2><p>These terms are governed by the laws of Ontario and the federal laws of Canada.</p>
"""


about_doc = f"""
<span class="eyebrow">About Cinna</span><h1>The world plays together.</h1>
<p>Cinna exists to bring people together through sport: to make it effortless to find a game, build real connections and grow as an athlete.</p>
<h2>Connect. Play. Perform. Compete. Belong.</h2>
<p><b>Connect</b> with people who play what you play, near you. <b>Play</b> more often, with games that are easy to find and join. <b>Perform</b> with an athletic record built from verified games, not self-reported numbers. <b>Compete</b> in leagues, tournaments and free-to-play fantasy. <b>Belong</b> to clubs and communities that meet in real life.</p>
<h2>What we measure</h2>
<p>Our North Star is the number of real-world games and sessions completed each week through Cinna, not time spent in the app. Technology is the bridge. Real life is the destination.</p>
<h2>Where we are</h2>
<p>Cinna is in beta. Accounts, profiles and the athlete dashboard are on the web now. Friends and messaging come next, then real games, business workspaces, the iPhone app connection, verified statistics and motorsport. We never show placeholder games or invented activity to make the platform look busy.</p>
<h2>Built in Ontario</h2>
<p>Cinna starts in London and Toronto, and its database is hosted in Canada.</p>
<p style="margin-top:28px;display:flex;gap:12px;flex-wrap:wrap"><a class="btn primary" href="app/#/signup">Create your account</a><a class="btn ghost" href="{BETA}">Join the iPhone beta</a></p>
"""

def build():
    if OUT.exists(): shutil.rmtree(OUT)
    (OUT / "assets").mkdir(parents=True)
    shutil.rmtree(OUT / "assets"); shutil.copytree(ROOT / "assets", OUT / "assets", ignore=shutil.ignore_patterns("home.html"))
    xp_head = """<link rel="stylesheet" href="assets/experience.css"><link rel="stylesheet" href="assets/vendor/maplibre-gl.css">
<script type="importmap">{"imports":{"three":"./assets/vendor/three/three.module.js","three/addons/":"./assets/vendor/three/addons/"}}</script>"""
    xp_tail = """<script src="assets/vendor/gsap.min.js"></script><script src="assets/vendor/ScrollTrigger.min.js"></script>
<script>gsap.registerPlugin(ScrollTrigger)</script><script src="assets/vendor/maplibre-gl.js" defer></script>
<script type="module" src="assets/experience.js"></script>"""
    page("index.html", "Cinna — The world plays together", (ROOT / "assets/home.html").read_text(),
         "Cinna is the athletic network. Find a game, meet people who play, and build your sporting identity.", head=xp_head, body_class="xp", tail=xp_tail)
    page("competitions.html", "Competitions — Cinna", competitions, "Tournaments, leagues and free-to-play fantasy on Cinna.")
    page("discover.html", "Discover games and places to play — Cinna", discover, "Browse public sporting events and places to play in Toronto on Cinna.", scripts=("discover.js",))
    page("motorsport.html", "Motorsport — Cinna", motorsport, "Track days, karting, drag strips and Cars & Coffee: motorsport venues in Ontario on Cinna.")
    page("business.html", "Cinna for business", business, "Verified business profiles, official events, tournaments and multi-location dashboards for sporting venues.")
    auth("signin.html", "Sign in", "/signin")
    auth("signup.html", "Create your account", "/signup")
    doc("about.html", "About Cinna", about_doc, "Cinna brings people together through sport. Our mission, our five pillars and what we measure.")
    build_app()
    doc("help.html", "Help centre", help_doc, "Answers to common questions about Cinna.")
    doc("safety.html", "Safety & verification", safety_doc, "How Cinna approaches safety, identity verification and trust.")
    doc("guidelines.html", "Community guidelines", guidelines_doc, "The rules for playing fair on Cinna.")
    doc("privacy.html", "Privacy policy", privacy_doc, "How Cinna collects, uses and protects your information.")
    doc("terms.html", "Terms of service", terms_doc, "The terms for using Cinna.")
    (OUT / ".nojekyll").write_text("")
    (OUT / "404.html").write_text((OUT / "index.html").read_text())

def build_app():
    """Builds the signed-in web app (app/, Vite + React + TypeScript) into site/app."""
    import json, os, subprocess
    cfg = json.loads((ROOT / "cinna.config.json").read_text()) if (ROOT / "cinna.config.json").exists() else {}
    env = dict(os.environ, VITE_SUPABASE_URL=os.environ.get("VITE_SUPABASE_URL", cfg.get("supabase_url", "")),
               VITE_SUPABASE_ANON_KEY=os.environ.get("VITE_SUPABASE_ANON_KEY", cfg.get("supabase_anon_key", "")),
               VITE_SITE_URL=os.environ.get("VITE_SITE_URL", cfg.get("site_url", "")),
               VITE_ENV_NAME=os.environ.get("VITE_ENV_NAME", cfg.get("env_name", "production")))
    subprocess.run(["npx", "vite", "build", "--outDir", str(OUT / "app"), "--emptyOutDir"], cwd=ROOT / "app", env=env, check=True, capture_output=True)

if __name__ == "__main__":
    build()
    print("built", len(list(OUT.glob('*.html'))), "pages")
