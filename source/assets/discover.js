// Public discovery. Sample data mirrors the app's demo city (Toronto) until the
// shared backend is live; then this reads public events and places from it.
(() => {
  const SPORTS = {
    basketball: { name: 'Basketball', color: '#E0773A', photos: ['1546519638-68e109498ffc', '1608245449230-4ac19066d2d0', '1577416412292-747c6607f055'] },
    soccer: { name: 'Soccer', color: '#2FA36D', photos: ['1517747614396-d21a78b850e8', '1546717003-caee5f93a9db', '1574772135913-d519461c3996'] },
    tennis: { name: 'Tennis', color: '#B9C23A', photos: ['1554068865-24cecd4e34b8', '1545151414-8a948e1ea54f'] },
    pickleball: { name: 'Pickleball', color: '#3FA7B5', photos: ['1711996151738-657bd95b7cdb', '1659318006095-4d44845f3a1b'] },
    volleyball: { name: 'Volleyball', color: '#E1A93B', photos: ['1547347298-4074fc3086f0', '1612872087720-bb876e2e67d1'] },
    running: { name: 'Running', color: '#C74B6B', photos: ['1502904550040-7534597429ae', '1461896836934-ffe607ba8211'] },
    boxing: { name: 'Boxing', color: '#B8433A', photos: ['1517438322307-e67111335449', '1549719386-74dfcbf7dbed'] },
    fitness: { name: 'Fitness', color: '#7A6FD8', photos: ['1517836357463-d25dfeac3438', '1526506118085-60ce8714f8c5'] },
    golf: { name: 'Golf', color: '#5E9C4F', photos: ['1500932334442-8761ee4810a7', '1538648759472-7251f7cb2c2f'] },
    hockey: { name: 'Hockey', color: '#4C8FD6', photos: ['1545471977-94cac22e71ed', '1580748141549-71748dbe0bdc'] },
  };

  const PLACES = [
    { name: 'Christie Pits Park', hood: 'Seaton Village', kind: 'Public park', sports: ['soccer', 'basketball', 'running'] },
    { name: 'Trinity Bellwoods Park', hood: 'Trinity–Bellwoods', kind: 'Public park', sports: ['volleyball', 'soccer', 'tennis'] },
    { name: 'Riverdale Park East', hood: 'Riverdale', kind: 'Public park', sports: ['running', 'soccer', 'tennis'] },
    { name: 'Withrow Park', hood: 'Riverdale', kind: 'Public park', sports: ['basketball', 'hockey', 'soccer'] },
    { name: 'Sorauren Park', hood: 'Roncesvalles', kind: 'Public park', sports: ['soccer', 'tennis'] },
    { name: 'High Park', hood: 'High Park', kind: 'Public park', sports: ['running', 'tennis'] },
    { name: 'Underpass Park', hood: 'West Don Lands', kind: 'Outdoor court', sports: ['basketball'] },
    { name: 'North Court Athletic Club', hood: 'Downtown', kind: 'Sample business', sports: ['basketball', 'volleyball', 'fitness'], sample: true },
    { name: 'Harbour Pickleball House', hood: 'Harbourfront', kind: 'Sample business', sports: ['pickleball', 'tennis'], sample: true },
    { name: 'Eastside Boxing Co.', hood: 'Leslieville', kind: 'Sample business', sports: ['boxing', 'fitness'], sample: true },
  ];

  const day = (offset, h, m = 0) => { const d = new Date(); d.setDate(d.getDate() + offset); d.setHours(h, m, 0, 0); return d; };
  const EVENTS = [
    { title: 'Underpass Evening Run', sport: 'basketball', place: 'Underpass Park', start: day(0, 19), spots: 3, format: 'Pickup', host: 'Community' },
    { title: 'Intro Pickleball Drop-in', sport: 'pickleball', place: 'Harbour Pickleball House', start: day(0, 20), spots: 5, format: 'Casual', host: 'Official' },
    { title: 'Christie Pits 7v7', sport: 'soccer', place: 'Christie Pits Park', start: day(1, 18, 30), spots: 4, format: 'Pickup', host: 'Community' },
    { title: 'Bellwoods Beach Volleyball', sport: 'volleyball', place: 'Trinity Bellwoods Park', start: day(1, 17), spots: 2, format: 'Casual', host: 'Community' },
    { title: 'Riverdale Hill Repeats', sport: 'running', place: 'Riverdale Park East', start: day(2, 7), spots: 10, format: 'Running group', host: 'Community' },
    { title: 'Fundamentals Boxing Class', sport: 'boxing', place: 'Eastside Boxing Co.', start: day(2, 18), spots: 6, format: 'Training', host: 'Official' },
    { title: 'Withrow Shinny', sport: 'hockey', place: 'Withrow Park', start: day(3, 20), spots: 4, format: 'Pickup', host: 'Community' },
    { title: 'Saturday Doubles Ladder', sport: 'tennis', place: 'Sorauren Park', start: day(4, 10), spots: 2, format: 'Competitive', host: 'Community' },
    { title: 'North Court 5v5 League Night', sport: 'basketball', place: 'North Court Athletic Club', start: day(5, 19), spots: 8, format: 'League', host: 'Official' },
  ];

  const fmt = (d) => d.toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' });
  const photo = (s, i = 0) => window.CINNA_PHOTO(SPORTS[s].photos[i % SPORTS[s].photos.length], 900);
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const params = new URLSearchParams(location.search);
  const state = { tab: params.get('place') ? 'places' : 'events', sport: SPORTS[params.get('sport')] ? params.get('sport') : 'all', q: (params.get('place') || '').toLowerCase() };
  const grid = document.getElementById('results');
  const chips = document.getElementById('sport-chips');
  if (!grid) return;

  chips.innerHTML = ['all', ...Object.keys(SPORTS)].map((s) =>
    `<button class="chip${s === state.sport ? ' on' : ''}" data-s="${s}">${s === 'all' ? 'All sports' : SPORTS[s].name}</button>`).join('');
  chips.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    state.sport = b.dataset.s; chips.querySelectorAll('.chip').forEach((c) => c.classList.toggle('on', c === b)); render();
  });
  document.getElementById('q').value = params.get('place') || '';
  document.querySelectorAll('.tabs button').forEach((x) => x.classList.toggle('on', x.dataset.t === state.tab));
  document.getElementById('q').addEventListener('input', (e) => { state.q = e.target.value.toLowerCase(); render(); });
  document.querySelectorAll('.tabs button').forEach((b) => b.addEventListener('click', () => {
    state.tab = b.dataset.t; document.querySelectorAll('.tabs button').forEach((x) => x.classList.toggle('on', x === b)); render();
  }));

  function render() {
    const match = (text) => !state.q || text.toLowerCase().includes(state.q);
    let html = '';
    if (state.tab === 'events') {
      const list = EVENTS.filter((e) => (state.sport === 'all' || e.sport === state.sport) && match(e.title + ' ' + e.place))
        .sort((a, b) => a.start - b.start);
      html = list.map((e, i) => `
        <article class="card photo-card reveal in">
          <div class="ph"><img loading="lazy" alt="" src="${photo(e.sport, i)}"><span class="tag"><span class="dot" style="background:${SPORTS[e.sport].color}"></span>${SPORTS[e.sport].name}</span></div>
          <div class="body">
            <div class="eyebrow">${e.host === 'Official' ? 'Official event' : 'Community game'} · ${esc(e.format)}</div>
            <h3 style="margin-top:6px">${esc(e.title)}</h3>
            <div class="sub">${fmt(e.start)} · ${esc(e.place)}</div>
            <div class="foot"><span class="spots">${e.spots} spots left</span><a class="btn ghost" href="index.html#download">Join in the app</a></div>
          </div>
        </article>`).join('');
      if (!list.length) html = '<p class="muted">No public games match. Try another sport.</p>';
    } else {
      const list = PLACES.filter((p) => (state.sport === 'all' || p.sports.includes(state.sport)) && match(p.name + ' ' + p.hood));
      html = list.map((p, i) => `
        <article class="card photo-card reveal in">
          <div class="ph"><img loading="lazy" alt="" src="${photo(p.sports[0], i + 1)}"><span class="tag">${esc(p.kind)}</span></div>
          <div class="body">
            <h3>${esc(p.name)}</h3>
            <div class="sub">${esc(p.hood)}, Toronto</div>
            <div class="foot"><span class="muted">${p.sports.map((s) => SPORTS[s].name).join(' · ')}</span></div>
          </div>
        </article>`).join('');
      if (!list.length) html = '<p class="muted">No places match. Try another sport.</p>';
    }
    grid.innerHTML = html;
  }
  render();
})();
