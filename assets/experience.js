// Cinna — cinematic home experience.
// One fixed WebGL stage (logo world + night courts) driven by scroll progress,
// with an accessible HTML layer for every headline, button and hotspot.
import * as THREE from 'three';
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const PHOTO = (id, w = 1800) => `https://images.unsplash.com/photo-${id}?w=${w}&q=74&auto=format&fit=crop`;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const isMobile = matchMedia('(max-width: 760px)').matches;

const SPORTS = [
  { key: 'basketball', name: 'Basketball', photo: '1546519638-68e109498ffc', alt: '1608245449230-4ac19066d2d0', line: 'Pickup runs, leagues and late-night courts.', to: 'ball' },
  { key: 'tennis', name: 'Tennis', photo: '1554068865-24cecd4e34b8', alt: '1545151414-8a948e1ea54f', line: 'Find a hitting partner at your level.', to: 'line' },
  { key: 'soccer', name: 'Football', photo: '1517747614396-d21a78b850e8', alt: '1574772135913-d519461c3996', line: 'Seven-a-side, pickup and Sunday leagues.', to: 'push' },
  { key: 'running', name: 'Running', photo: '1502904550040-7534597429ae', alt: '1461896836934-ffe607ba8211', line: 'Sunrise crews and city long runs.', to: 'line' },
  { key: 'pickleball', name: 'Pickleball', photo: '1711996151738-657bd95b7cdb', alt: '1659318006095-4d44845f3a1b', line: 'Drop-ins, ladders and doubles nights.', to: 'ball' },
  { key: 'golf', name: 'Golf', photo: '1500932334442-8761ee4810a7', alt: '1538648759472-7251f7cb2c2f', line: 'Tee times with people worth playing with.', to: 'push' },
  { key: 'volleyball', name: 'Volleyball', photo: '1547347298-4074fc3086f0', alt: '1612872087720-bb876e2e67d1', line: 'Beach and indoor, every level.', to: null },
];
const EXTRA = [
  { key: 'hockey', name: 'Hockey', photo: '1545471977-94cac22e71ed', line: 'Shinny, rec leagues and outdoor rinks.' },
  { key: 'boxing', name: 'Boxing', photo: '1517438322307-e67111335449', line: 'Classes, sparring and open gym.' },
  { key: 'fitness', name: 'Fitness', photo: '1517836357463-d25dfeac3438', line: 'Train together and stay consistent.' },
];

// Real public places in Toronto. Events shown for them are labelled samples.
const PLACES = [
  { name: 'Christie Pits Park', kind: 'Public park', lat: 43.6646, lng: -79.4206, sports: ['soccer', 'basketball', 'running'], color: '#2FA36D' },
  { name: 'Trinity Bellwoods Park', kind: 'Public park', lat: 43.6476, lng: -79.4140, sports: ['volleyball', 'soccer', 'tennis'], color: '#E1A93B' },
  { name: 'Riverdale Park East', kind: 'Public park', lat: 43.6705, lng: -79.3555, sports: ['running', 'soccer', 'tennis'], color: '#C74B6B' },
  { name: 'Withrow Park', kind: 'Public park', lat: 43.6745, lng: -79.3480, sports: ['basketball', 'hockey', 'soccer'], color: '#4C8FD6' },
  { name: 'Sorauren Park', kind: 'Public park', lat: 43.6475, lng: -79.4430, sports: ['soccer', 'tennis'], color: '#B9C23A' },
  { name: 'High Park', kind: 'Public park', lat: 43.6465, lng: -79.4637, sports: ['running', 'tennis'], color: '#C74B6B' },
  { name: 'Underpass Park', kind: 'Outdoor court', lat: 43.6560, lng: -79.3540, sports: ['basketball'], color: '#E0773A' },
];
const SAMPLE = {
  basketball: [['Underpass Evening Run', 'Tonight 7:00 PM · Underpass Park', 3], ['Withrow 3v3', 'Thu 6:00 PM · Withrow Park', 2], ['League night', 'Fri 7:00 PM · Downtown', 8]],
  tennis: [['Saturday Doubles Ladder', 'Sat 10:00 AM · Sorauren Park', 2], ['Hitting partner, 3.5', 'Sun 9:00 AM · High Park', 1]],
  soccer: [['Christie Pits 7v7', 'Tomorrow 6:30 PM · Christie Pits', 4], ['Sunday pickup', 'Sun 11:00 AM · Trinity Bellwoods', 6]],
  running: [['Riverdale Hill Repeats', 'Sat 7:00 AM · Riverdale Park East', 10], ['High Park 10K', 'Sun 8:00 AM · High Park', 14]],
  pickleball: [['Intro drop-in', 'Tonight 8:00 PM · Harbourfront', 5], ['Doubles night', 'Wed 7:00 PM · Downtown', 4]],
  golf: [['Twilight nine', 'Fri 5:30 PM · West end', 2]],
  volleyball: [['Bellwoods beach volleyball', 'Tomorrow 5:00 PM · Trinity Bellwoods', 2]],
  hockey: [['Withrow shinny', 'Sat 8:00 PM · Withrow Park', 4]],
  boxing: [['Fundamentals class', 'Thu 6:00 PM · Leslieville', 6]],
  fitness: [['Saturday circuit', 'Sat 9:00 AM · Downtown', 9]],
};

// ------------------------------------------------------------------ helpers
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ss = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

$$('img[data-photo]').forEach((im) => { im.loading = 'lazy'; im.src = PHOTO(im.dataset.photo, isMobile ? 1000 : 1800); });

function hasWebGL() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
}
const cinematic = !reduced && hasWebGL() && window.gsap && window.ScrollTrigger;
if (!cinematic) document.body.classList.add('static');

// ------------------------------------------------------------------ worlds (photo chapters)
const wf = $('#worlds-frame');
SPORTS.forEach((s, i) => {
  const d = document.createElement('div');
  d.className = 'world'; d.dataset.i = i;
  d.innerHTML = `<img alt="${s.name}" loading="${i < 2 ? 'eager' : 'lazy'}" src="${PHOTO(s.photo, isMobile ? 1100 : 2000)}">
    <div class="count">${String(i + 1).padStart(2, '0')} / ${String(SPORTS.length).padStart(2, '0')}</div>
    <div class="label"><div class="inner"><div><p class="kicker">Chapter two · A world of sport</p><div class="name">${s.name}</div></div><p class="line">${s.line}</p></div></div>`;
  wf.appendChild(d);
});
const worldEls = $$('.world', wf);
const blurline = $('#blurline');

function renderWorlds(p) {
  const n = SPORTS.length, f = clamp(p) * n - 0.0001;
  const i = Math.max(0, Math.floor(f));
  const local = f - i;
  worldEls.forEach((el, k) => {
    const img = el.firstElementChild;
    if (k < i || k > i + 1) { el.style.opacity = 0; return; }
    el.style.zIndex = k;
    if (k === i) {
      el.style.opacity = 1; el.style.clipPath = 'none'; el.style.transform = 'none';
      img.style.transform = `scale(${lerp(1.0, 1.08, local)}) translate3d(${lerp(-1.5, 1.5, local)}%, 0, 0)`;
    }
  });
  blurline.style.transform = 'scaleX(0)'; blurline.style.opacity = 0;
  const T = ss(0.72, 1, local), cur = worldEls[i], next = worldEls[i + 1];
  if (!next) return;
  const type = SPORTS[i].to;
  next.style.opacity = T > 0 ? 1 : 0;
  const nimg = next.firstElementChild;
  nimg.style.transform = `scale(${lerp(1.18, 1.0, T)})`;
  if (type === 'ball') {
    next.style.clipPath = `circle(${lerp(0, 78, T)}% at 50% 52%)`;
    cur.firstElementChild.style.transform += ` scale(${lerp(1, 1.25, T)})`;
  } else if (type === 'line') {
    const lineIn = ss(0, 0.35, T), open = ss(0.3, 1, T);
    blurline.style.opacity = 1 - open; blurline.style.transform = `scaleX(${lineIn})`;
    next.style.clipPath = `inset(${50 * (1 - open)}% 0 ${50 * (1 - open)}% 0)`;
  } else {
    next.style.clipPath = 'none';
    next.style.transform = `translate3d(0, ${lerp(100, 0, T)}%, 0)`;
    cur.style.transform = `translate3d(0, ${lerp(0, -22, T)}%, 0)`;
  }
}

// ------------------------------------------------------------------ sport selection
const ALL = [...SPORTS, ...EXTRA];
const bgs = $('#sel-bgs'), picks = $('#picks');
ALL.forEach((s, i) => {
  const im = document.createElement('img'); im.alt = ''; im.loading = 'lazy'; im.src = PHOTO(s.alt || s.photo, isMobile ? 1100 : 2000); im.dataset.k = s.key; bgs.appendChild(im);
  const b = document.createElement('button'); b.className = 'sport-pick'; b.textContent = s.name; b.dataset.k = s.key;
  b.setAttribute('role', 'tab');
  b.addEventListener('click', () => selectSport(s.key));
  b.addEventListener('mouseenter', () => { if (!isMobile) previewSport(s.key); });
  b.addEventListener('mouseleave', () => { if (!isMobile) previewSport(state.sport); });
  picks.appendChild(b);
});
const state = { chapter: 'open', sport: 'basketball', place: null };
function previewSport(k) { $$('img', bgs).forEach((im) => im.classList.toggle('on', im.dataset.k === k)); }
function selectSport(k) {
  state.sport = k;
  const s = ALL.find((x) => x.key === k);
  previewSport(k);
  $$('.sport-pick', picks).forEach((b) => { const on = b.dataset.k === k; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
  const t = $('#sel-title'); t.style.opacity = 0;
  setTimeout(() => { t.textContent = s.name + '.'; $('#sel-line').textContent = s.line; t.style.opacity = 1; }, 180);
  const games = (SAMPLE[k] || []).map(([a, b, c]) => `<div class="opp"><div><b>${esc(a)}</b><span>${esc(b)}</span></div><span class="spots">${c} spots</span></div>`).join('');
  const places = PLACES.filter((p) => p.sports.includes(k)).map((p) => p.name);
  $('#sel-panel').innerHTML = `
    <h4>Upcoming near Toronto</h4>${games || '<p class="demo-note">No sample games yet.</p>'}
    <h4 style="margin-top:8px">Places to play</h4><p style="font-size:14px;color:rgba(244,245,247,.75)">${places.length ? esc(places.join(' · ')) : 'Clubs and facilities join as Cinna grows.'}</p>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px"><a class="glass-btn solid" href="discover.html?sport=${k}">Explore ${esc(s.name.toLowerCase())} <span class="arrow">→</span></a></div>
    <p class="demo-note">Sample games while Cinna is in beta.</p>`;
}
selectSport('basketball');

// ------------------------------------------------------------------ network cards
$$('.ui-card').forEach((c) => c.addEventListener('click', () => {
  const open = !c.classList.contains('open');
  $$('.ui-card').forEach((x) => x.classList.remove('open'));
  if (open) c.classList.add('open');
}));
if (!isMobile) addEventListener('pointermove', (e) => {
  const x = e.clientX / innerWidth - 0.5, y = e.clientY / innerHeight - 0.5;
  $$('.ui-card').forEach((c) => { const d = +c.dataset.depth || 1; c.style.transform = `translate3d(${-x * 18 * d}px, ${-y * 14 * d}px, 0)`; });
});

// ------------------------------------------------------------------ map
let map = null, markers = [];
function initMap() {
  if (map || !window.maplibregl) return;
  map = new maplibregl.Map({
    container: 'map', style: 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json',
    center: [-79.40, 43.658], zoom: isMobile ? 11.3 : 12.1, pitch: 58, bearing: -18, attributionControl: { compact: true },
    cooperativeGestures: true,
  });
  PLACES.forEach((p, idx) => {
    const el = document.createElement('button');
    el.className = 'mk'; el.style.background = p.color; el.setAttribute('aria-label', p.name);
    el.addEventListener('click', (e) => { e.stopPropagation(); openPlace(idx); });
    markers.push(new maplibregl.Marker({ element: el }).setLngLat([p.lng, p.lat]).addTo(map));
  });
}
function openPlace(idx) {
  const p = PLACES[idx]; state.place = idx;
  markers.forEach((m, i) => m.getElement().classList.toggle('on', i === idx));
  map.flyTo({ center: [p.lng, p.lat], zoom: 15.2, pitch: 64, bearing: map.getBearing() + 25, speed: 0.8, curve: 1.4, essential: true });
  $('#pl-kind').textContent = p.kind; $('#pl-name').textContent = p.name;
  const names = p.sports.map((k) => ALL.find((s) => s.key === k).name);
  $('#pl-sports').textContent = names.join(' · ');
  const ev = p.sports.flatMap((k) => (SAMPLE[k] || []).filter((x) => x[1].includes(p.name.split(' ')[0])));
  $('#pl-events').innerHTML = (ev.length ? ev.slice(0, 2).map(([a, b, c]) => `<div class="opp"><div><b>${esc(a)}</b><span>${esc(b)}</span></div><span class="spots">${c} spots</span></div>`).join('') : '<p class="demo-note" style="font-size:13px">No sample games here yet.</p>') + '<p class="demo-note" style="margin-top:8px">Real place. Games shown are samples.</p>';
  $('#pl-explore').href = `discover.html?place=${encodeURIComponent(p.name)}`;
  $('#place').classList.add('on');
}
$('#place-close').addEventListener('click', () => { $('#place').classList.remove('on'); markers.forEach((m) => m.getElement().classList.remove('on')); });

// ------------------------------------------------------------------ finale montage
const mont = $('#montage');
[...SPORTS, ...EXTRA, SPORTS[0], SPORTS[2]].slice(0, 12).forEach((s, i) => {
  const d = document.createElement('div'); d.style.backgroundImage = `url(${PHOTO(i % 2 ? s.photo : (s.alt || s.photo), 700)})`; mont.appendChild(d);
});

// Static mode: show everything, enable the map, stop here.
if (!cinematic) {
  worldEls.forEach((el) => { el.style.opacity = 1; });
  $('#end').classList.add('on');
  const go = () => { initMap(); $('#map').classList.add('on'); };
  if (window.maplibregl) go(); else addEventListener('load', go);
  throw new Error('static');
}

// ================================================================== WebGL stage
const canvas = $('#stage');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, isMobile ? 1.5 : 2));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const pmrem = new THREE.PMREMGenerator(renderer);
const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

// ---------- Logo world: brushed-titanium emblem in a dark architectural space
const logoScene = new THREE.Scene();
logoScene.background = new THREE.Color(0x050506);
logoScene.environment = envTex;
logoScene.fog = new THREE.Fog(0x050506, 14, 40);
const logoCam = new THREE.PerspectiveCamera(isMobile ? 46 : 34, innerWidth / innerHeight, 0.05, 200);
const emblem = new THREE.Group(); logoScene.add(emblem);

function brushedTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d');
  g.fillStyle = '#808080'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 2600; i++) { const y = Math.random() * 512; g.fillStyle = `rgba(${Math.random() > .5 ? 255 : 0},${Math.random() > .5 ? 255 : 0},${Math.random() > .5 ? 255 : 0},0.05)`; g.fillRect(0, y, 512, Math.random() * 1.4); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 2); return t;
}
const titanium = new THREE.MeshPhysicalMaterial({ color: 0xb9bdc3, metalness: 1, roughness: 0.32, roughnessMap: brushedTexture(), clearcoat: 0.35, clearcoatRoughness: 0.25, envMapIntensity: 0 });
fetch('assets/emblem.svg').then((r) => r.text()).then((txt) => {
  const data = new SVGLoader().parse(txt);
  const shapes = data.paths.flatMap((p) => SVGLoader.createShapes(p));
  const geo = new THREE.ExtrudeGeometry(shapes, { depth: 26, bevelEnabled: true, bevelThickness: 7, bevelSize: 4.5, bevelSegments: 6, curveSegments: 10 });
  geo.center();
  const mesh = new THREE.Mesh(geo, titanium);
  mesh.scale.set(0.011, -0.011, 0.011); // SVG y points down
  emblem.add(mesh);
});
// architectural floor + back wall catching light
const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.MeshStandardMaterial({ color: 0x0b0c0e, roughness: 0.45, metalness: 0.2 }));
floor.rotation.x = -Math.PI / 2; floor.position.y = -3.2; logoScene.add(floor);
const wall = new THREE.Mesh(new THREE.PlaneGeometry(80, 30), new THREE.MeshStandardMaterial({ color: 0x0d0e10, roughness: 0.9 }));
wall.position.set(0, 8, -14); logoScene.add(wall);
const beam = new THREE.SpotLight(0xffffff, 0, 40, 0.22, 0.6, 1.2); beam.position.set(-8, 6, 9); beam.target = emblem; logoScene.add(beam);
const rim = new THREE.PointLight(0x9fb4d8, 0, 30); rim.position.set(4, 3, -5); logoScene.add(rim);
const fill = new THREE.AmbientLight(0xffffff, 0.0); logoScene.add(fill);

// ---------- Court world: night courts, floodlights, a basketball
const court = new THREE.Scene();
court.background = new THREE.Color(0x040505);
court.fog = new THREE.FogExp2(0x040505, 0.012);
court.environment = envTex;
const cam = new THREE.PerspectiveCamera(isMobile ? 58 : 42, innerWidth / innerHeight, 0.02, 900);

function canvasTex(w, h, draw, aniso = 8) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; return t;
}
const logoImg = new Image(); logoImg.src = 'assets/emblem.png';

function hardwood(g, w, h, withLines = true) {
  for (let y = 0; y < h; y += 22) for (let x = -Math.random() * 300; x < w; x += 260 + Math.random() * 200) {
    const l = 34 + Math.random() * 9; g.fillStyle = `hsl(30, 58%, ${l}%)`; g.fillRect(x, y, 300 + Math.random() * 200, 21);
  }
  g.globalAlpha = 0.08; for (let i = 0; i < 3000; i++) { g.fillStyle = '#3a2310'; g.fillRect(Math.random() * w, Math.random() * h, 30 + Math.random() * 60, 1); } g.globalAlpha = 1;
  if (!withLines) return;
  const s = w / 28; g.strokeStyle = 'rgba(255,255,255,.92)'; g.lineWidth = s * 0.05;
  const cx = w / 2, cy = h / 2;
  g.strokeRect(s * .3, s * .3, w - s * .6, h - s * .6);
  g.beginPath(); g.moveTo(cx, s * .3); g.lineTo(cx, h - s * .3); g.stroke();
  g.beginPath(); g.arc(cx, cy, s * 1.8, 0, Math.PI * 2); g.stroke();
  for (const side of [0, 1]) {
    const x0 = side ? w - s * .3 : s * .3, dir = side ? -1 : 1;
    g.fillStyle = 'rgba(20,24,30,.78)'; g.fillRect(side ? x0 - s * 5.8 : x0, cy - s * 2.45, s * 5.8, s * 4.9);
    g.strokeRect(side ? x0 - s * 5.8 : x0, cy - s * 2.45, s * 5.8, s * 4.9);
    g.beginPath(); g.arc(x0 + dir * s * 5.8, cy, s * 1.8, -Math.PI / 2, Math.PI / 2, side === 0); g.stroke();
    g.beginPath(); g.arc(x0 + dir * s * 1.6, cy, s * 6.75, side ? Math.PI / 2 + .24 : -Math.PI / 2 + .24, side ? 3 * Math.PI / 2 - .24 : Math.PI / 2 - .24); g.stroke();
  }
  if (logoImg.complete) { g.globalAlpha = 0.55; const lw = s * 2.6, lh = lw * logoImg.height / logoImg.width; g.drawImage(logoImg, cx - lw / 2, cy - lh / 2, lw, lh); g.globalAlpha = 1; }
}
function tennis(g, w, h) {
  g.fillStyle = '#1d4b43'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#2b6b5c'; g.fillRect(w * .12, h * .14, w * .76, h * .72);
  g.strokeStyle = '#eef3f0'; g.lineWidth = w * 0.006;
  g.strokeRect(w * .12, h * .14, w * .76, h * .72); g.strokeRect(w * .12, h * .23, w * .76, h * .54);
  g.beginPath(); g.moveTo(w / 2, h * .14); g.lineTo(w / 2, h * .86); g.stroke();
  g.beginPath(); g.moveTo(w * .31, h * .23); g.lineTo(w * .31, h * .77); g.moveTo(w * .69, h * .23); g.lineTo(w * .69, h * .77); g.moveTo(w * .31, h / 2); g.lineTo(w * .69, h / 2); g.stroke();
}
function pitch(g, w, h) {
  for (let i = 0; i < 12; i++) { g.fillStyle = i % 2 ? '#25602f' : '#2c6c36'; g.fillRect(i * w / 12, 0, w / 12 + 1, h); }
  g.strokeStyle = 'rgba(240,245,240,.9)'; g.lineWidth = w * .005;
  g.strokeRect(w * .04, h * .06, w * .92, h * .88); g.beginPath(); g.moveTo(w / 2, h * .06); g.lineTo(w / 2, h * .94); g.stroke();
  g.beginPath(); g.arc(w / 2, h / 2, h * .16, 0, Math.PI * 2); g.stroke();
  g.strokeRect(w * .04, h * .28, w * .13, h * .44); g.strokeRect(w * .83, h * .28, w * .13, h * .44);
}
const courtTex = canvasTex(2800, 1500, (g, w, h) => hardwood(g, w, h));
logoImg.onload = () => { hardwood(courtTex.image.getContext('2d'), 2800, 1500); courtTex.needsUpdate = true; };
const tennisTex = canvasTex(1200, 640, tennis), pitchTex = canvasTex(1400, 900, pitch), woodTex2 = canvasTex(1400, 750, (g, w, h) => hardwood(g, w, h));

const ground = new THREE.Mesh(new THREE.PlaneGeometry(1200, 1200), new THREE.MeshStandardMaterial({ color: 0x0a0c0d, roughness: 0.95 }));
ground.rotation.x = -Math.PI / 2; ground.position.y = -0.02; ground.receiveShadow = true; court.add(ground);

const mainCourt = new THREE.Mesh(new THREE.PlaneGeometry(28, 15), new THREE.MeshStandardMaterial({ map: courtTex, roughness: 0.38, metalness: 0.05 }));
mainCourt.rotation.x = -Math.PI / 2; mainCourt.rotation.z = Math.PI / 2; mainCourt.receiveShadow = true; court.add(mainCourt);
// apron around the main court
const apron = new THREE.Mesh(new THREE.PlaneGeometry(22, 36), new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.8 }));
apron.rotation.x = -Math.PI / 2; apron.position.y = -0.01; court.add(apron);

// glowing light pool (fakes floodlighting cheaply on the far courts)
const poolTex = canvasTex(256, 256, (g, w, h) => { const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); gr.addColorStop(0, 'rgba(255,250,235,.55)'); gr.addColorStop(1, 'rgba(255,250,235,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
const pools = [];
function addCourt(tex, x, z, w, d, rot = 0) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: tex, color: 0x9a9a9a }));
  m.rotation.x = -Math.PI / 2; m.rotation.z = rot; m.position.set(x, 0.005, z); court.add(m);
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.5, d * 1.5), new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 }));
  pool.rotation.x = -Math.PI / 2; pool.rotation.z = rot; pool.position.set(x, 0.05, z); court.add(pool); pools.push(pool);
  for (const [px, pz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 9, 6), new THREE.MeshStandardMaterial({ color: 0x1a1c1f }));
    const ox = (rot ? d : w) / 2 + 1, oz = (rot ? w : d) / 2 + 1;
    pole.position.set(x + px * ox, 4.5, z + pz * oz); court.add(pole);
    const head = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.25, 0.5), new THREE.MeshBasicMaterial({ color: 0xfffbf0 }));
    head.position.set(pole.position.x, 9.1, pole.position.z); court.add(head);
  }
}
// grid of facilities around the main court for the aerial reveal
const layout = [
  [tennisTex, -34, 0, 24, 11, Math.PI / 2], [tennisTex, -50, 0, 24, 11, Math.PI / 2], [tennisTex, 34, 0, 24, 11, Math.PI / 2],
  [pitchTex, 0, -48, 64, 40, 0], [woodTex2, 50, 0, 28, 15, Math.PI / 2], [tennisTex, -34, 36, 24, 11, Math.PI / 2],
  [tennisTex, -50, 36, 24, 11, Math.PI / 2], [woodTex2, 34, 36, 28, 15, Math.PI / 2], [pitchTex, 0, 52, 64, 40, 0],
  [tennisTex, -34, -40, 24, 11, Math.PI / 2], [woodTex2, 50, -40, 28, 15, Math.PI / 2], [tennisTex, 34, -40, 24, 11, Math.PI / 2],
  [pitchTex, -100, 0, 64, 40, Math.PI / 2], [pitchTex, 100, 10, 64, 40, Math.PI / 2],
];
layout.forEach((l) => addCourt(...l));

// main court floodlights (real lights with shadows)
const hemi = new THREE.HemisphereLight(0xbfd0ff, 0x1a120a, 0); court.add(hemi);
const spots = [];
for (const [x, z] of [[-8, -12], [8, -12], [-8, 12], [8, 12]]) {
  const sp = new THREE.SpotLight(0xfff4e2, 0, 60, 0.75, 0.55, 1.1);
  sp.position.set(x, 14, z); sp.target.position.set(0, 0, z * 0.25); court.add(sp, sp.target); spots.push(sp);
}
spots[0].castShadow = true; spots[0].shadow.mapSize.set(1024, 1024); spots[0].shadow.bias = -0.0004;
// hoops
function hoop(z, dir) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0x202226, metalness: 0.6, roughness: 0.4 });
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3.3, 0.2), mat); post.position.set(0, 1.65, 0); g.add(post);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 1.2), mat); arm.position.set(0, 3.25, dir * 0.6); g.add(arm);
  const board = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.05, 0.04), new THREE.MeshPhysicalMaterial({ color: 0xffffff, transmission: 0.85, roughness: 0.05, thickness: 0.04, transparent: true, opacity: 0.6 }));
  board.position.set(0, 3.45, dir * 1.2); g.add(board);
  const rimM = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.012, 8, 32), new THREE.MeshStandardMaterial({ color: 0xd2501f, metalness: 0.4, roughness: 0.4 }));
  rimM.rotation.x = Math.PI / 2; rimM.position.set(0, 3.05, dir * 1.45); g.add(rimM);
  g.position.set(0, 0, z); court.add(g);
}
hoop(-14.6, 1); hoop(14.6, -1);

// basketball: generated pebbled leather with accurate seam geometry
function ballTextures() {
  const W = 2048, H = 1024;
  const cc = document.createElement('canvas'); cc.width = W; cc.height = H; const g = cc.getContext('2d');
  const bc = document.createElement('canvas'); bc.width = W; bc.height = H; const gb = bc.getContext('2d');
  const col = g.createImageData(W, H), bmp = gb.createImageData(W, H);
  // Seams: equator (y=0), one meridian (z=0), and two curved loops around ±Z (56°).
  const cr = Math.cos(56 * Math.PI / 180);
  for (let y = 0; y < H; y++) {
    const th = (y + 0.5) / H * Math.PI, st = Math.sin(th), ct = Math.cos(th);
    for (let x = 0; x < W; x++) {
      const ph = (x + 0.5) / W * Math.PI * 2;
      const px = -Math.cos(ph) * st, py = ct, pz = Math.sin(ph) * st;
      const w = 0.0105;
      const seam = Math.abs(py) < w || Math.abs(pz) < w || Math.abs(Math.abs(pz) - cr) < w * 1.05;
      const i = (y * W + x) * 4;
      const n = Math.random();
      const pebble = n > 0.55 ? 1 : 0;
      if (seam) { col.data[i] = 22; col.data[i + 1] = 16; col.data[i + 2] = 12; bmp.data[i] = bmp.data[i + 1] = bmp.data[i + 2] = 40; }
      else {
        const base = 0.92 + n * 0.08 - pebble * 0.04;
        col.data[i] = 196 * base; col.data[i + 1] = 92 * base; col.data[i + 2] = 40 * base;
        const b = 170 + pebble * 70; bmp.data[i] = bmp.data[i + 1] = bmp.data[i + 2] = b;
      }
      col.data[i + 3] = bmp.data[i + 3] = 255;
    }
  }
  g.putImageData(col, 0, 0); gb.putImageData(bmp, 0, 0);
  const map = new THREE.CanvasTexture(cc); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const bump = new THREE.CanvasTexture(bc);
  return { map, bump };
}
const BR = 0.12;
const { map: ballMap, bump: ballBump } = ballTextures();
const ball = new THREE.Mesh(new THREE.SphereGeometry(BR, 96, 64), new THREE.MeshStandardMaterial({ map: ballMap, bumpMap: ballBump, bumpScale: 0.6, roughness: 0.72, metalness: 0, envMapIntensity: 0.6 }));
ball.castShadow = true; court.add(ball);
const ballKey = new THREE.SpotLight(0xffffff, 0, 6, 0.5, 0.8, 1.5); court.add(ballKey, ballKey.target);

// ------------------------------------------------------------------ chapter progress (scroll-driven)
const prog = { open: 0, game: 0, city: 0 };
const veil = $('#veil');
let intro = 0; // 0→1 on load

function setChapterProgress(name, p) { prog[name] = p; }
const chapters = $$('.chap');
chapters.forEach((sec) => {
  const name = sec.dataset.chapter;
  ScrollTrigger.create({
    trigger: sec, start: 'top top', end: 'bottom bottom', scrub: true,
    onUpdate: (st) => { setChapterProgress(name, st.progress); onChapter(name, st.progress); },
    onToggle: (st) => { if (st.isActive) { state.chapter = name; } },
  });
});

// Opening HTML timeline
const openTl = gsap.timeline({ delay: 0.3 });
openTl.to(veil, { opacity: 0, duration: 0.01 })
  .to({}, { duration: 2.0, onUpdate() { intro = this.progress(); } }, 0)
  .to('.open .wm', { opacity: 1, duration: 1.2, ease: 'power2.out' }, 1.2)
  .fromTo('.open .slogan', { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 1 }, 1.7)
  .fromTo('.open .actions', { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 1 }, 2.0)
  .to('.scroll-cue', { opacity: 1, duration: 1 }, 2.4);

function fadeSet(sel, v, y = 26) { $$(sel).forEach((el) => { el.style.opacity = v; el.style.transform = `translateY(${(1 - v) * y}px)`; }); }

function onChapter(name, p) {
  switch (name) {
    case 'open': {
      const out = 1 - ss(0.08, 0.32, p);
      $('.open .inner').style.opacity = out;
      $('.open .inner').style.transform = `scale(${lerp(1, 0.94, 1 - out)})`;
      break;
    }
    case 'game': { const v = ss(0.62, 0.78, p) * (1 - ss(0.95, 1, p)); fadeSet('.ch1 .fade-up', v); $('.ch1 .scrim').style.opacity = v; break; }
    case 'worlds': renderWorlds(p); break;
    case 'city': {
      fadeSet('.city .fade-up', ss(0.04, 0.16, p) * (1 - ss(0.5, 0.6, p)));
      if (p > 0.3) initMap();
      const mapOn = p > 0.46;
      $('#map').classList.toggle('on', mapOn);
      $('#map').style.pointerEvents = mapOn ? 'auto' : 'none';
      if (map && mapOn && !state.place) map.setBearing(lerp(-18, 12, ss(0.46, 1, p)));
      break;
    }
    case 'network': {
      fadeSet('.network .fade-up', ss(0.05, 0.2, p));
      $('.network .bg img').style.transform = `scale(${lerp(1.15, 1.0, p)})`;
      $$('.ui-card').forEach((c, i) => { c.style.opacity = ss(0.12 + i * 0.06, 0.28 + i * 0.06, p); });
      break;
    }
    case 'device': {
      const ip = $('#iphone');
      ip.style.transform = `rotateY(${lerp(-28, 16, p)}deg) rotateX(${lerp(10, -4, p)}deg) scale(${lerp(0.86, 1.06, ss(0, 0.5, p))})`;
      const idx = Math.min(3, Math.floor(p * 4));
      $$('.app-screen').forEach((s, i) => { s.classList.toggle('on', i === idx); s.style.transition = 'opacity .5s'; });
      $$('#steps div').forEach((s, i) => s.classList.toggle('on', i === idx));
      break;
    }
    case 'compete': fadeSet('.compete .fade-up', ss(0.05, 0.25, p)); $('.compete .bg img').style.transform = `scale(${lerp(1.15, 1.0, p)})`; break;
    case 'business': {
      fadeSet('.business .fade-up', ss(0.05, 0.25, p)); $('.business .bg img').style.transform = `scale(${lerp(1.15, 1.0, p)})`;
      $$('#bizchart i').forEach((b, i) => { b.style.transform = `scaleY(${ss(0.15 + i * 0.03, 0.35 + i * 0.03, p)})`; });
      break;
    }
    case 'finale': {
      const tiles = $$('#montage div');
      tiles.forEach((t, i) => { const d = (i % 4) * 0.02 + Math.floor(i / 4) * 0.03; t.style.transform = `scale(${lerp(1.15, 0.82, ss(0.3 + d, 0.62 + d, p))})`; t.style.opacity = 1 - ss(0.5 + d, 0.7 + d, p); });
      $('#shade').style.opacity = ss(0.08, 0.3, p) * 0.6 + ss(0.6, 0.72, p) * 0.4;
      $$('.finale .lines div').forEach((l, i) => { const a = ss(0.12 + i * 0.1, 0.22 + i * 0.1, p) * (1 - ss(0.66, 0.74, p)); l.style.opacity = a; l.style.transform = `translateY(${(1 - a) * 30}px)`; });
      const e = ss(0.76, 0.88, p); $('#end').style.opacity = e; $('#end').classList.toggle('on', e > 0.5);
      break;
    }
  }
}
['game', 'worlds', 'city', 'network', 'device', 'compete', 'business', 'finale'].forEach((n) => onChapter(n, 0));

// ------------------------------------------------------------------ render loop
const clock = new THREE.Clock();
const camPos = new THREE.Vector3(), camTgt = new THREE.Vector3(), curPos = new THREE.Vector3(0, 1.66, 0.75), curTgt = new THREE.Vector3(0, 1.6, 0);
let mx = 0, my = 0;
addEventListener('pointermove', (e) => { mx = e.clientX / innerWidth - 0.5; my = e.clientY / innerHeight - 0.5; });

function V(x, y, z) { return new THREE.Vector3(x, y, z); }
function keys(list, p) { // list of [p, vec]; smooth interpolation
  if (p <= list[0][0]) return list[0][1].clone();
  for (let i = 0; i < list.length - 1; i++) {
    const [a, va] = list[i], [b, vb] = list[i + 1];
    if (p <= b) { const t = ss(a, b, p); return va.clone().lerp(vb, t); }
  }
  return list[list.length - 1][1].clone();
}
const CAM_GAME = [[0, V(0, 1.68, 0.8)], [0.2, V(0.15, 1.5, 0.95)], [0.42, V(0.4, 0.35, 1.6)], [0.6, V(1.2, 0.45, -1.2)], [1, V(0, isMobile ? 16 : 12, isMobile ? 9 : 10)]];
const TGT_GAME = [[0, V(0, 1.6, 0)], [0.42, V(0, 0.2, -0.6)], [0.6, V(0, 0.4, -6)], [1, V(0, 0, -3)]];
const CAM_CITY = [[0, V(0, isMobile ? 16 : 12, isMobile ? 9 : 10)], [0.45, V(30, 170, 130)], [1, V(30, 190, 140)]];
const TGT_CITY = [[0, V(0, 0, -3)], [0.45, V(0, 0, 0)], [1, V(0, 0, 0)]];

function ballAt(p) {
  // hover → drop → bounce twice → roll toward the far hoop
  let y, z = 0, x = 0;
  if (p < 0.2) y = 1.6 + Math.sin(clock.elapsedTime * 1.4) * 0.015;
  else if (p < 0.34) { const t = (p - 0.2) / 0.14; y = lerp(1.6, BR, t * t); }
  else if (p < 0.44) { const t = (p - 0.34) / 0.1; y = BR + Math.sin(t * Math.PI) * 0.55; z = -t * 0.9; }
  else if (p < 0.5) { const t = (p - 0.44) / 0.06; y = BR + Math.sin(t * Math.PI) * 0.18; z = -0.9 - t * 0.6; }
  else { const t = (p - 0.5) / 0.5; y = BR; z = -1.5 - t * 6.5; }
  return V(x, y, z);
}

function frame() {
  const t = clock.getElapsedTime();
  const ch = state.chapter;
  const openActive = ch === 'open';
  const courtActive = ch === 'game' || (ch === 'city' && prog.city < 0.5);
  canvas.classList.toggle('off', !(openActive || courtActive));

  if (openActive) {
    const p = prog.open;
    const env = intro * 1.0;
    titanium.envMapIntensity = lerp(titanium.envMapIntensity, 0.35 + env * 0.65, 0.08);
    beam.intensity = 260 * intro; rim.intensity = 18 * intro; fill.intensity = 0.04 * intro;
    beam.position.x = Math.sin(t * 0.45) * 9; beam.position.y = 5 + Math.cos(t * 0.3) * 2;
    emblem.rotation.y = Math.sin(t * 0.25) * 0.12 + mx * 0.15; emblem.rotation.x = my * 0.08;
    emblem.position.y = 0.45 + Math.sin(t * 0.8) * 0.04;
    // dolly into the negative space at the upper-right of the star
    const d = ss(0.05, 0.95, p);
    logoCam.position.set(lerp(0, 1.15, d), lerp(0.6, 1.2, d), lerp(isMobile ? 17 : 13, 0.25, d));
    logoCam.lookAt(lerp(0, 1.15, d), lerp(0.45, 1.15, d), 0);
    veil.style.opacity = ss(0.72, 0.94, p);
    renderer.toneMappingExposure = 1.0;
    renderer.render(logoScene, logoCam);
  } else if (courtActive) {
    let p, posK, tgtK;
    if (ch === 'game') { p = prog.game; posK = CAM_GAME; tgtK = TGT_GAME; } else { p = prog.city; posK = CAM_CITY; tgtK = TGT_CITY; }
    const reveal = ch === 'game' ? ss(0.12, 0.45, p) : 1;
    spots.forEach((s) => (s.intensity = 160 * reveal));
    hemi.intensity = 0.06 + 0.25 * reveal;
    pools.forEach((pl) => (pl.material.opacity = (ch === 'game' ? ss(0.6, 1, p) : 1) * 0.42));
    ballKey.intensity = 14 * (1 - reveal * 0.7);
    const bp = ch === 'game' ? ballAt(p) : ballAt(1);
    ball.position.copy(bp);
    ball.rotation.x -= ch === 'game' && p > 0.34 ? 0.06 : 0.004; ball.rotation.y += 0.006;
    ballKey.position.set(bp.x + 0.6, bp.y + 1.2, bp.z + 0.8); ballKey.target.position.copy(bp);
    camPos.copy(keys(posK, p)); camTgt.copy(keys(tgtK, p));
    if (ch === 'game' && p < 0.42) { camTgt.copy(bp); camPos.y = Math.max(camPos.y, bp.y + 0.05); }
    camPos.x += mx * 0.15; camPos.y -= my * 0.1;
    curPos.lerp(camPos, 0.12); curTgt.lerp(camTgt, 0.12);
    cam.position.copy(curPos); cam.lookAt(curTgt);
    renderer.toneMappingExposure = lerp(0.6, 1.05, reveal);
    veil.style.opacity = ch === 'game' ? 1 - ss(0.0, 0.08, p) : 0;
    renderer.render(court, cam);
  } else {
    veil.style.opacity = 0;
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight);
  for (const c of [cam, logoCam]) { c.aspect = innerWidth / innerHeight; c.updateProjectionMatrix(); }
  ScrollTrigger.refresh();
});

// Explore / skip
$('#explore').addEventListener('click', (e) => { e.preventDefault(); const y = $('#ch1').offsetTop; scrollTo({ top: y + innerHeight * 0.1, behavior: 'smooth' }); });
$('#skip').addEventListener('click', (e) => { e.preventDefault(); scrollTo({ top: $('#select').offsetTop, behavior: 'auto' }); });
ScrollTrigger.create({ trigger: '#select', start: 'top 80%', onEnter: () => $('#skip').style.display = 'none', onLeaveBack: () => $('#skip').style.display = '' });
