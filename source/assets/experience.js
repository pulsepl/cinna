// Cinna — one continuous journey.
// A single WebGL world (arena → courts → pitch → track → aerial), one camera on one
// smooth path, one progress value P. The city map and the phone continue the same
// camera move. Every overlay, hotspot and the map are driven from P — no other timelines.
import * as THREE from 'three';
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const PHOTO = (id, w = 1800) => `https://images.unsplash.com/photo-${id}?w=${w}&q=74&auto=format&fit=crop`;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
let isMobile = matchMedia('(max-width: 760px)').matches;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ss = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const win = (v, a, b, c, d) => ss(a, b, v) * (1 - ss(c, d, v)); // fade in a→b, out c→d
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ------------------------------------------------------------------ content
const SPORTS = [
  { key: 'basketball', name: 'Basketball', photo: '1608245449230-4ac19066d2d0', line: 'Pickup runs, leagues and late-night courts.' },
  { key: 'tennis', name: 'Tennis', photo: '1545151414-8a948e1ea54f', line: 'Find a hitting partner at your level.' },
  { key: 'soccer', name: 'Football', photo: '1574772135913-d519461c3996', line: 'Seven-a-side, pickup and Sunday leagues.' },
  { key: 'running', name: 'Running', photo: '1461896836934-ffe607ba8211', line: 'Sunrise crews and city long runs.' },
  { key: 'pickleball', name: 'Pickleball', photo: '1659318006095-4d44845f3a1b', line: 'Drop-ins, ladders and doubles nights.' },
  { key: 'golf', name: 'Golf', photo: '1538648759472-7251f7cb2c2f', line: 'Tee times with people worth playing with.' },
  { key: 'volleyball', name: 'Volleyball', photo: '1612872087720-bb876e2e67d1', line: 'Beach and indoor, every level.' },
  { key: 'hockey', name: 'Hockey', photo: '1545471977-94cac22e71ed', line: 'Shinny, rec leagues and outdoor rinks.' },
  { key: 'boxing', name: 'Boxing', photo: '1517438322307-e67111335449', line: 'Classes, sparring and open gym.' },
  { key: 'fitness', name: 'Fitness', photo: '1517836357463-d25dfeac3438', line: 'Train together and stay consistent.' },
];
const PLACES = [ // real public places; games shown for them are labelled samples
  { name: 'Christie Pits Park', kind: 'Public park', lat: 43.6646, lng: -79.4206, sports: ['soccer', 'basketball', 'running'] },
  { name: 'Trinity Bellwoods Park', kind: 'Public park', lat: 43.6476, lng: -79.4140, sports: ['volleyball', 'soccer', 'tennis'] },
  { name: 'Riverdale Park East', kind: 'Public park', lat: 43.6705, lng: -79.3555, sports: ['running', 'soccer', 'tennis'] },
  { name: 'Withrow Park', kind: 'Public park', lat: 43.6745, lng: -79.3480, sports: ['basketball', 'hockey', 'soccer'] },
  { name: 'Sorauren Park', kind: 'Public park', lat: 43.6475, lng: -79.4430, sports: ['soccer', 'tennis'] },
  { name: 'High Park', kind: 'Public park', lat: 43.6465, lng: -79.4637, sports: ['running', 'tennis'] },
  { name: 'Underpass Park', kind: 'Outdoor court', lat: 43.6560, lng: -79.3540, sports: ['basketball'] },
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
const nameOf = (k) => SPORTS.find((s) => s.key === k).name;
$$('img[data-photo]').forEach((im) => { im.loading = 'lazy'; im.src = PHOTO(im.dataset.photo, isMobile ? 1000 : 1800); });

// ------------------------------------------------------------------ sport selection (after the journey)
const bgs = $('#sel-bgs'), picks = $('#picks');
SPORTS.forEach((s) => {
  const im = document.createElement('img'); im.alt = ''; im.loading = 'lazy'; im.src = PHOTO(s.photo, isMobile ? 1100 : 2000); im.dataset.k = s.key; bgs.appendChild(im);
  const b = document.createElement('button'); b.className = 'sport-pick'; b.textContent = s.name; b.dataset.k = s.key; b.setAttribute('role', 'tab');
  b.addEventListener('click', () => selectSport(s.key));
  b.addEventListener('mouseenter', () => { if (!isMobile) previewSport(s.key); });
  b.addEventListener('mouseleave', () => { if (!isMobile) previewSport(current); });
  picks.appendChild(b);
});
let current = 'basketball';
function previewSport(k) { $$('img', bgs).forEach((im) => im.classList.toggle('on', im.dataset.k === k)); }
function selectSport(k) {
  current = k; const s = SPORTS.find((x) => x.key === k); previewSport(k);
  $$('.sport-pick', picks).forEach((b) => { const on = b.dataset.k === k; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
  const t = $('#sel-title'); t.style.opacity = 0;
  setTimeout(() => { t.textContent = s.name + '.'; $('#sel-line').textContent = s.line; t.style.opacity = 1; }, 180);
  const games = (SAMPLE[k] || []).map(([a, b, c]) => `<div class="opp"><div><b>${esc(a)}</b><span>${esc(b)}</span></div><span class="spots">${c} spots</span></div>`).join('');
  const places = PLACES.filter((p) => p.sports.includes(k)).map((p) => p.name);
  $('#sel-panel').innerHTML = `<h4>Upcoming near Toronto</h4>${games}
    <h4 style="margin-top:8px">Places to play</h4><p style="font-size:14px;color:rgba(244,245,247,.75)">${places.length ? esc(places.join(' · ')) : 'Clubs and facilities join as Cinna grows.'}</p>
    <div><a class="glass-btn solid" href="discover.html?sport=${k}">Explore ${esc(s.name.toLowerCase())} <span class="arrow">→</span></a></div>
    <p class="demo-note">Sample games while Cinna is in beta.</p>`;
}
selectSport('basketball');

// ------------------------------------------------------------------ phone preview tabs
let manualTab = false;
function showTab(i) {
  $$('.app-tabs button').forEach((b, k) => b.classList.toggle('on', k === i));
  $$('.app-screen').forEach((s, k) => s.classList.toggle('on', k === i));
}
$$('.app-tabs button').forEach((b) => b.addEventListener('click', () => { manualTab = true; showTab(+b.dataset.s); }));

// ------------------------------------------------------------------ map
const ANCHOR = { lng: -79.4206, lat: 43.6646 }; // the aerial hands off over Christie Pits
const CITY = { lng: -79.40, lat: 43.658, zoom: 12.2 };
let map = null, markerEls = [], placeOpen = null;
function initMap() {
  if (map || !window.maplibregl) return;
  map = new maplibregl.Map({
    container: 'map', style: 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json',
    center: [ANCHOR.lng, ANCHOR.lat], zoom: 16, pitch: 0, bearing: 0, attributionControl: { compact: true },
    interactive: true, cooperativeGestures: true, fadeDuration: 0,
  });
  PLACES.forEach((p, i) => {
    const el = document.createElement('button');
    el.className = 'mk'; el.setAttribute('aria-label', `${p.name}, ${p.kind}`);
    el.addEventListener('click', (e) => { e.stopPropagation(); openPlace(i); });
    markerEls.push(el);
    new maplibregl.Marker({ element: el }).setLngLat([p.lng, p.lat]).addTo(map);
  });
}
function openPlace(i) {
  const p = PLACES[i]; placeOpen = i;
  markerEls.forEach((m, k) => m.classList.toggle('on', k === i));
  map.flyTo({ center: [p.lng, p.lat], zoom: 15.4, pitch: 62, bearing: map.getBearing() + 20, speed: 0.8, curve: 1.3, essential: true });
  $('#pl-kind').textContent = p.kind; $('#pl-name').textContent = p.name;
  $('#pl-sports').textContent = p.sports.map(nameOf).join(' · ');
  const first = p.name.split(' ')[0];
  const ev = p.sports.flatMap((k) => (SAMPLE[k] || []).filter((x) => x[1].includes(first)));
  $('#pl-events').innerHTML = (ev.length ? ev.slice(0, 2).map(([a, b, c]) => `<div class="opp"><div><b>${esc(a)}</b><span>${esc(b)}</span></div><span class="spots">${c} spots</span></div>`).join('')
    : '<p class="demo-note" style="font-size:13px;margin-top:10px">No sample games here yet.</p>') + '<p class="demo-note" style="margin-top:8px">Real place. Games shown are samples.</p>';
  $('#pl-explore').href = `discover.html?place=${encodeURIComponent(p.name)}`;
  $('#place').classList.add('on');
}
function closePlace(animated = true) {
  if (placeOpen === null) return;
  placeOpen = null; $('#place').classList.remove('on'); markerEls.forEach((m) => m.classList.remove('on'));
  if (map && animated) { const s = mapStateAt(P); map.easeTo({ ...s, duration: 1100 }); returning = performance.now() + 1150; }
}
let returning = 0;
$('#place-close').addEventListener('click', () => closePlace(true));

// ------------------------------------------------------------------ mode
function hasWebGL() { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; } }
const cinematic = !reduced && hasWebGL();
if (!cinematic) {
  document.body.classList.add('static');
  showTab(0);
  const go = () => { initMap(); markerEls.forEach((m) => (m.style.opacity = 1)); };
  if (window.maplibregl) go(); else addEventListener('load', go);
}

// ================================================================== the world
let P = 0, T = 0; // P = rendered progress (damped), T = scroll target
if (cinematic) buildJourney();

function buildJourney() {
  const canvas = $('#stage');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  let dpr = Math.min(devicePixelRatio, isMobile ? 1.5 : 2);
  renderer.setPixelRatio(dpr);
  renderer.setSize(innerWidth, innerHeight, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  const scene = new THREE.Scene();
  const BG = new THREE.Color(0x050506);
  scene.background = BG;
  scene.environment = envTex;
  scene.fog = new THREE.FogExp2(0x050506, 0.01);
  const cam = new THREE.PerspectiveCamera(isMobile ? 60 : 42, innerWidth / innerHeight, 0.005, 3000);

  // ---------- textures
  const canvasTex = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); return t; };
  const logoImg = new Image(); logoImg.src = 'assets/emblem.png';
  function hardwood(g, w, h) { // court along canvas x = world z
    for (let y = 0; y < h; y += 22) for (let x = -Math.random() * 300; x < w; x += 260 + Math.random() * 200) { g.fillStyle = `hsl(30, 58%, ${34 + Math.random() * 9}%)`; g.fillRect(x, y, 300 + Math.random() * 200, 21); }
    g.globalAlpha = 0.08; for (let i = 0; i < 3000; i++) { g.fillStyle = '#3a2310'; g.fillRect(Math.random() * w, Math.random() * h, 30 + Math.random() * 60, 1); } g.globalAlpha = 1;
    const s = w / 28; g.strokeStyle = 'rgba(255,255,255,.92)'; g.lineWidth = s * 0.05; const cx = w / 2, cy = h / 2;
    g.strokeRect(s * .3, s * .3, w - s * .6, h - s * .6);
    g.beginPath(); g.moveTo(cx, s * .3); g.lineTo(cx, h - s * .3); g.stroke(); g.beginPath(); g.arc(cx, cy, s * 1.8, 0, Math.PI * 2); g.stroke();
    for (const side of [0, 1]) {
      const x0 = side ? w - s * .3 : s * .3, dir = side ? -1 : 1;
      g.fillStyle = 'rgba(20,24,30,.8)'; g.fillRect(side ? x0 - s * 5.8 : x0, cy - s * 2.45, s * 5.8, s * 4.9); g.strokeRect(side ? x0 - s * 5.8 : x0, cy - s * 2.45, s * 5.8, s * 4.9);
      g.beginPath(); g.arc(x0 + dir * s * 5.8, cy, s * 1.8, -Math.PI / 2, Math.PI / 2, side === 0); g.stroke();
      g.beginPath(); g.arc(x0 + dir * s * 1.6, cy, s * 6.75, side ? Math.PI / 2 + .24 : -Math.PI / 2 + .24, side ? 3 * Math.PI / 2 - .24 : Math.PI / 2 - .24); g.stroke();
    }
    if (logoImg.complete && logoImg.naturalWidth) { g.globalAlpha = 0.22; g.save(); g.translate(cx, cy); g.rotate(-Math.PI / 2); const lw = s * 2.6, lh = lw * logoImg.height / logoImg.width; g.drawImage(logoImg, -lw / 2, -lh / 2, lw, lh); g.restore(); g.globalAlpha = 1; }
  }
  function tennis(g, w, h) { // 18.3 (x) by 36.6 (z): canvas x = world x
    g.fillStyle = '#1b4a40'; g.fillRect(0, 0, w, h);
    const k = w / 18.3, cx = w / 2, cy = h / 2;
    g.fillStyle = '#2a6d5c'; g.fillRect(cx - 5.485 * k, cy - 11.885 * k, 10.97 * k, 23.77 * k);
    g.strokeStyle = '#eef3f0'; g.lineWidth = 0.05 * k;
    g.strokeRect(cx - 5.485 * k, cy - 11.885 * k, 10.97 * k, 23.77 * k); g.strokeRect(cx - 4.115 * k, cy - 11.885 * k, 8.23 * k, 23.77 * k);
    g.beginPath(); g.moveTo(cx - 4.115 * k, cy - 6.4 * k); g.lineTo(cx + 4.115 * k, cy - 6.4 * k); g.moveTo(cx - 4.115 * k, cy + 6.4 * k); g.lineTo(cx + 4.115 * k, cy + 6.4 * k);
    g.moveTo(cx, cy - 6.4 * k); g.lineTo(cx, cy + 6.4 * k); g.stroke();
    g.globalAlpha = .06; for (let i = 0; i < 6000; i++) { g.fillStyle = Math.random() > .5 ? '#fff' : '#000'; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); } g.globalAlpha = 1;
  }
  function pitch(g, w, h) { // 76 (x) by 113 (z)
    const k = w / 76; for (let i = 0; i < 14; i++) { g.fillStyle = i % 2 ? '#244f2b' : '#2a5a31'; g.fillRect(0, i * h / 14, w, h / 14 + 1); }
    g.strokeStyle = 'rgba(240,245,240,.92)'; g.lineWidth = 0.12 * k; const ox = 4 * k, oy = 4 * k, pw = 68 * k, ph = 105 * k;
    g.strokeRect(ox, oy, pw, ph); g.beginPath(); g.moveTo(ox, oy + ph / 2); g.lineTo(ox + pw, oy + ph / 2); g.stroke();
    g.beginPath(); g.arc(ox + pw / 2, oy + ph / 2, 9.15 * k, 0, Math.PI * 2); g.stroke();
    g.strokeRect(ox + pw / 2 - 20.15 * k, oy, 40.3 * k, 16.5 * k); g.strokeRect(ox + pw / 2 - 20.15 * k, oy + ph - 16.5 * k, 40.3 * k, 16.5 * k);
    g.strokeRect(ox + pw / 2 - 9.16 * k, oy, 18.32 * k, 5.5 * k); g.strokeRect(ox + pw / 2 - 9.16 * k, oy + ph - 5.5 * k, 18.32 * k, 5.5 * k);
  }
  function pickle(g, w, h) { g.fillStyle = '#1f3550'; g.fillRect(0, 0, w, h); g.fillStyle = '#2f5d8a'; g.fillRect(w * .12, h * .1, w * .76, h * .8); g.strokeStyle = '#f2f5f7'; g.lineWidth = w * .012; g.strokeRect(w * .12, h * .1, w * .76, h * .8); g.beginPath(); g.moveTo(w * .12, h / 2); g.lineTo(w * .88, h / 2); g.moveTo(w * .12, h * .39); g.lineTo(w * .88, h * .39); g.moveTo(w * .12, h * .61); g.lineTo(w * .88, h * .61); g.moveTo(w / 2, h * .1); g.lineTo(w / 2, h * .39); g.moveTo(w / 2, h * .61); g.lineTo(w / 2, h * .9); g.stroke(); }
  function sand(g, w, h) { g.fillStyle = '#9c8458'; g.fillRect(0, 0, w, h); g.globalAlpha = .15; for (let i = 0; i < 9000; i++) { g.fillStyle = Math.random() > .5 ? '#fff' : '#4a3a20'; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); } g.globalAlpha = 1; g.strokeStyle = '#2d7fbf'; g.lineWidth = w * .008; g.strokeRect(w * .15, h * .22, w * .7, h * .56); g.beginPath(); g.moveTo(w / 2, h * .22); g.lineTo(w / 2, h * .78); g.stroke(); }
  function groundTex(g, w, h) { g.fillStyle = '#0c0e0f'; g.fillRect(0, 0, w, h); for (let i = 0; i < 26000; i++) { const v = 10 + Math.random() * 10; g.fillStyle = `rgb(${v},${v + 2},${v + 1})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); } }
  const courtTex = canvasTex(2800, 1500, hardwood);
  logoImg.onload = () => { hardwood(courtTex.image.getContext('2d'), 2800, 1500); courtTex.needsUpdate = true; };
  const tennisTex = canvasTex(900, 1800, tennis), pitchTex = canvasTex(1520, 2260, pitch), pickleTex = canvasTex(400, 800, pickle), sandTex = canvasTex(800, 500, sand);
  const gTex = canvasTex(1024, 1024, groundTex); gTex.wrapS = gTex.wrapT = THREE.RepeatWrapping; gTex.repeat.set(60, 60);

  // ---------- ground and facilities (one continuous sports park, metres)
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), new THREE.MeshStandardMaterial({ map: gTex, roughness: 0.95, color: 0x8a8a8a }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.03; ground.receiveShadow = true; scene.add(ground);
  const flat = (w, d, mat, x, z, y = 0, rot = 0) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat); m.rotation.x = -Math.PI / 2; m.rotation.z = rot; m.position.set(x, y, z); m.receiveShadow = true; scene.add(m); return m; };
  const poolTex = canvasTex(256, 256, (g, w, h) => { const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); gr.addColorStop(0, 'rgba(255,250,236,.55)'); gr.addColorStop(1, 'rgba(255,250,236,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
  const pool = (w, d, x, z, o = 0.35) => flat(w, d, new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, fog: true }), x, z, 0.04);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x1a1c1f, roughness: 0.6 });
  const headMat = new THREE.MeshBasicMaterial({ color: 0xfffaf0 });
  function poles(cx, cz, hw, hd, h = 11) {
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, h, 6), poleMat); pole.position.set(cx + sx * hw, h / 2, cz + sz * hd); scene.add(pole);
      const head = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.3, 0.6), headMat); head.position.set(pole.position.x, h + 0.15, pole.position.z); scene.add(head);
    }
  }
  // arena: main basketball court (long axis z) with dark architecture
  const courtMat = new THREE.MeshStandardMaterial({ map: courtTex, color: 0xa8a8a8, roughness: 0.62, metalness: 0.0 });
  flat(28, 15, courtMat, 0, 0, 0.001, Math.PI / 2);
  flat(20, 36, new THREE.MeshStandardMaterial({ color: 0x141619, roughness: 0.75 }), 0, 0, 0.0005);
  const archMat = new THREE.MeshStandardMaterial({ color: 0x0d0f11, roughness: 0.55, metalness: 0.3 });
  const slitMat = new THREE.MeshBasicMaterial({ color: 0xcfd6df });
  for (let z = -15; z <= 21; z += 6) for (const x of [-11, 11]) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.7, 9, 0.7), archMat); col.position.set(x, 4.5, z); col.castShadow = false; scene.add(col);
    const slit = new THREE.Mesh(new THREE.BoxGeometry(0.04, 7, 0.04), slitMat); slit.position.set(x + (x < 0 ? 0.36 : -0.36), 4.5, z); scene.add(slit);
  }
  // hoop at the far end
  {
    const g = new THREE.Group(); const mat = new THREE.MeshStandardMaterial({ color: 0x202226, metalness: 0.6, roughness: 0.4 });
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3.3, 0.2), mat); post.position.set(0, 1.65, 0); g.add(post);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 1.2), mat); arm.position.set(0, 3.25, 0.6); g.add(arm);
    const board = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.05, 0.04), new THREE.MeshPhysicalMaterial({ color: 0xffffff, transmission: 0.85, roughness: 0.05, thickness: 0.04, transparent: true, opacity: 0.55 })); board.position.set(0, 3.45, 1.2); g.add(board);
    const rimM = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.012, 8, 32), new THREE.MeshStandardMaterial({ color: 0xd2501f, metalness: 0.4, roughness: 0.4 })); rimM.rotation.x = Math.PI / 2; rimM.position.set(0, 3.05, 1.45); g.add(rimM);
    g.position.set(0, 0, -14.6); scene.add(g);
  }
  // second outdoor court beside the arena
  flat(28, 15, new THREE.MeshBasicMaterial({ map: courtTex, color: 0x8c8c8c }), 0, 40, 0.001, Math.PI / 2); pool(34, 40, 0, 40, 0.3); poles(0, 40, 9, 16);
  // tennis row (long axis z); the first court's sideline x = -26.5 runs into the pitch touchline
  const tennisMat = new THREE.MeshBasicMaterial({ map: tennisTex, color: 0xb4b4b4 });
  const TENNIS = [-32, -50, -68], TZ = 50; // north of the track; the first sideline runs south over the track onto the touchline
  TENNIS.forEach((x) => { flat(18.3, 36.6, tennisMat, x, TZ, 0.002); pool(24, 44, x, TZ, 0.32); poles(x, TZ, 9.6, 18); });
  const lineMat = new THREE.MeshBasicMaterial({ color: 0xe9eee9 });
  flat(0.06, 50.2, lineMat, -26.515, 13.0, 0.006); // painted path: tennis sideline → across the track → touchline
  // football pitch, x -94.5..-26.5 (touchline at -26.5), z -12..-117
  const PX = -60.5, PZ = -64.5;
  flat(76, 113, new THREE.MeshBasicMaterial({ map: pitchTex, color: 0x9c9c9c }), PX, PZ, 0.002);
  pool(90, 120, PX, PZ, 0.28);
  // running track: stadium around the pitch
  const R0 = 36.5, HL = 42.195, LANE = 1.22;
  function stadiumStrip(r0, r1, seg = 96) {
    const pts0 = [], pts1 = [];
    const add = (r, arr) => {
      for (let i = 0; i <= seg; i++) { const a = Math.PI * i / seg; arr.push([PX + Math.cos(a) * r, PZ - HL - Math.sin(a) * r]); }
      for (let i = 0; i <= seg; i++) { const a = Math.PI + Math.PI * i / seg; arr.push([PX + Math.cos(a) * r, PZ + HL - Math.sin(a) * r]); }
      arr.push(arr[0]);
    };
    add(r0, pts0); add(r1, pts1);
    const pos = [], idx = [];
    for (let i = 0; i < pts0.length; i++) { pos.push(pts0[i][0], 0, pts0[i][1], pts1[i][0], 0, pts1[i][1]); if (i < pts0.length - 1) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }
  const track = new THREE.Mesh(stadiumStrip(R0, R0 + LANE * 8), new THREE.MeshBasicMaterial({ color: 0x7a3a2c, side: THREE.DoubleSide })); track.position.y = 0.003; scene.add(track);
  for (let l = 0; l <= 8; l++) { const r = R0 + l * LANE; const m = new THREE.Mesh(stadiumStrip(r - 0.025, r + 0.025), new THREE.MeshBasicMaterial({ color: 0xece9e4, side: THREE.DoubleSide })); m.position.y = 0.005; scene.add(m); }
  poles(PX, PZ, 48, 82, 18);
  // pickleball, volleyball, golf
  const pickleMat = new THREE.MeshBasicMaterial({ map: pickleTex, color: 0xb0b0b0 });
  [[26, 0], [34, 0], [26, 16], [34, 16]].forEach(([x, z]) => flat(7.3, 14.6, pickleMat, x, z, 0.002)); pool(28, 40, 30, 8, 0.3); poles(30, 8, 9, 15);
  const sandMat = new THREE.MeshBasicMaterial({ map: sandTex, color: 0xa8a8a8 });
  flat(26, 16, sandMat, 30, -26, 0.002); flat(26, 16, sandMat, 30, -46, 0.002); pool(34, 46, 30, -36, 0.3); poles(30, -36, 15, 21);
  const green = new THREE.Mesh(new THREE.CircleGeometry(16, 48), new THREE.MeshBasicMaterial({ color: 0x2f6b34 })); green.rotation.x = -Math.PI / 2; green.position.set(38, 0.002, -92); scene.add(green);
  const fringe = new THREE.Mesh(new THREE.CircleGeometry(24, 48), new THREE.MeshBasicMaterial({ color: 0x1f4724 })); fringe.rotation.x = -Math.PI / 2; fringe.position.set(36, 0.001, -90); scene.add(fringe);
  const flag = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.2, 6), new THREE.MeshBasicMaterial({ color: 0xffffff })); flag.position.set(40, 1.1, -94); scene.add(flag);
  pool(44, 44, 37, -91, 0.22);

  // ---------- emblem: brushed titanium, standing in the dark arena before the court
  const EMB = new THREE.Vector3(0, 2.7, 13);
  const emblem = new THREE.Group(); emblem.position.copy(EMB); scene.add(emblem);
  const brushed = canvasTex(512, 512, (g) => { g.fillStyle = '#808080'; g.fillRect(0, 0, 512, 512); for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${Math.random() > .5 ? 255 : 0},${Math.random() > .5 ? 255 : 0},${Math.random() > .5 ? 255 : 0},0.05)`; g.fillRect(0, Math.random() * 512, 512, Math.random() * 1.4); } });
  brushed.colorSpace = THREE.NoColorSpace;
  const titanium = new THREE.MeshPhysicalMaterial({ color: 0xb9bdc3, metalness: 1, roughness: 0.3, roughnessMap: brushed, clearcoat: 0.35, clearcoatRoughness: 0.25, envMapIntensity: 0.25 });
  fetch('assets/emblem.svg').then((r) => r.text()).then((txt) => {
    const shapes = new SVGLoader().parse(txt).paths.flatMap((p) => SVGLoader.createShapes(p));
    const geo = new THREE.ExtrudeGeometry(shapes, { depth: 26, bevelEnabled: true, bevelThickness: 7, bevelSize: 4.5, bevelSegments: 6, curveSegments: 10 }); geo.center();
    const mesh = new THREE.Mesh(geo, titanium); mesh.scale.set(0.011, -0.011, 0.011); mesh.castShadow = true; emblem.add(mesh);
  });
  const beam = new THREE.SpotLight(0xffffff, 0, 30, 0.3, 0.6, 1.2); beam.position.set(-7, 6, 20); beam.target = emblem; scene.add(beam);
  const rim = new THREE.PointLight(0x9fb4d8, 0, 16, 1.5); rim.position.set(3, 4, 9); scene.add(rim);

  // ---------- lights
  const hemi = new THREE.HemisphereLight(0xc8d6ff, 0x1a120a, 0.0); scene.add(hemi);
  const arenaSpots = [];
  for (const [x, z] of [[-7, -10], [7, -10], [-7, 9], [7, 9]]) { const sp = new THREE.SpotLight(0xfff1dc, 0, 50, 0.8, 0.55, 1.15); sp.position.set(x, 13, z); sp.target.position.set(0, 0, z * 0.3); scene.add(sp, sp.target); arenaSpots.push(sp); }
  arenaSpots[1].castShadow = true; arenaSpots[1].shadow.mapSize.set(1024, 1024); arenaSpots[1].shadow.bias = -0.0004; arenaSpots[1].shadow.camera.near = 4; arenaSpots[1].shadow.camera.far = 30;
  const tennisSpot = new THREE.SpotLight(0xeefbf2, 0, 60, 0.85, 0.6, 1.1); tennisSpot.position.set(-30, 14, TZ + 10); tennisSpot.target.position.set(-32, 0, TZ - 4); scene.add(tennisSpot, tennisSpot.target);
  tennisSpot.castShadow = true; tennisSpot.shadow.mapSize.set(1024, 1024); tennisSpot.shadow.bias = -0.0004;

  // ---------- balls
  function basketballTex() {
    const W = 2048, H = 1024, cc = document.createElement('canvas'); cc.width = W; cc.height = H; const g = cc.getContext('2d');
    const bc = document.createElement('canvas'); bc.width = W; bc.height = H; const gb = bc.getContext('2d');
    const col = g.createImageData(W, H), bmp = gb.createImageData(W, H), cr = Math.cos(56 * Math.PI / 180), w = 0.0105;
    for (let y = 0; y < H; y++) { const th = (y + .5) / H * Math.PI, st = Math.sin(th), ct = Math.cos(th);
      for (let x = 0; x < W; x++) { const ph = (x + .5) / W * Math.PI * 2, py = ct, pz = Math.sin(ph) * st;
        const seam = Math.abs(py) < w || Math.abs(pz) < w || Math.abs(Math.abs(pz) - cr) < w * 1.05; const i = (y * W + x) * 4, n = Math.random(), pb = n > .55 ? 1 : 0;
        if (seam) { col.data[i] = 22; col.data[i + 1] = 16; col.data[i + 2] = 12; bmp.data[i] = bmp.data[i + 1] = bmp.data[i + 2] = 40; }
        else { const b = .92 + n * .08 - pb * .04; col.data[i] = 196 * b; col.data[i + 1] = 92 * b; col.data[i + 2] = 40 * b; bmp.data[i] = bmp.data[i + 1] = bmp.data[i + 2] = 170 + pb * 70; }
        col.data[i + 3] = bmp.data[i + 3] = 255; } }
    g.putImageData(col, 0, 0); gb.putImageData(bmp, 0, 0);
    const m = new THREE.CanvasTexture(cc); m.colorSpace = THREE.SRGBColorSpace; m.anisotropy = 8; return { map: m, bump: new THREE.CanvasTexture(bc) };
  }
  function tennisTexBall() {
    const W = 1024, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
    g.fillStyle = '#c8d93a'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 40000; i++) { const v = Math.random(); g.fillStyle = v > .5 ? 'rgba(255,255,220,.18)' : 'rgba(90,110,10,.18)'; g.fillRect(Math.random() * W, Math.random() * H, 2, 2); }
    g.fillStyle = '#f4f2e6';
    const a = 0.75, b = 0.25, k = 2 * Math.sqrt(a * b);
    for (let i = 0; i < 9000; i++) { const t = i / 9000 * Math.PI * 2; let x = a * Math.cos(t) + b * Math.cos(3 * t), y = a * Math.sin(t) - b * Math.sin(3 * t), z = k * Math.sin(2 * t); const L = Math.hypot(x, y, z); x /= L; y /= L; z /= L;
      const th = Math.acos(z), ph = Math.atan2(y, -x); const u = ((ph / (Math.PI * 2)) + 1) % 1; const r = 5 / Math.max(0.25, Math.sin(th)); g.beginPath(); g.ellipse(u * W, th / Math.PI * H, Math.min(r, 40), 5, 0, 0, Math.PI * 2); g.fill(); }
    const m = new THREE.CanvasTexture(c); m.colorSpace = THREE.SRGBColorSpace; return m;
  }
  const BR = 0.12, TR = 0.034;
  const bt = basketballTex();
  const bMat = new THREE.MeshStandardMaterial({ map: bt.map, bumpMap: bt.bump, bumpScale: 0.6, roughness: 0.72, envMapIntensity: 0.6 });
  const bball = new THREE.Mesh(new THREE.SphereGeometry(BR, 96, 64), bMat); bball.castShadow = true; scene.add(bball);
  const tball = new THREE.Mesh(new THREE.SphereGeometry(TR, 64, 48), new THREE.MeshStandardMaterial({ map: tennisTexBall(), roughness: 0.95, envMapIntensity: 0.4 })); tball.castShadow = true; scene.add(tball);
  const keyLight = new THREE.SpotLight(0xffffff, 0, 6, 0.5, 0.8, 1.5); scene.add(keyLight, keyLight.target);

  // ================================================================ the single camera path
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const TS = 0.335;            // object-matched swap: the basketball fills the frame, the tennis ball takes its place
  const TH = 0.665, TE = 0.705; // top-down reached; hand-off to the map completes

  function ballB(t) { // basketball: hover → drop → bounce → roll → bounce up into the lens
    if (t < 0.13) return V(0, 1.6 + Math.sin(t * 60) * 0.02, 0);
    if (t < 0.17) { const s = (t - 0.13) / 0.04; return V(0, lerp(1.6, BR, s * s), lerp(0, -0.5, s)); }
    if (t < 0.21) { const s = (t - 0.17) / 0.04; return V(0, BR + Math.sin(s * Math.PI) * 0.62, lerp(-0.5, -1.6, s)); }
    if (t < 0.235) { const s = (t - 0.21) / 0.025; return V(0, BR + Math.sin(s * Math.PI) * 0.2, lerp(-1.6, -2.3, s)); }
    if (t < 0.3) { const s = (t - 0.235) / 0.065; return V(0, BR, lerp(-2.3, -7.2, s)); }
    const s = (t - 0.3) / (TS - 0.3); return V(0.05 * s, lerp(BR, 0.9, Math.sin(s * Math.PI / 2)), lerp(-7.2, -9.15, s));
  }
  const T0 = V(-32.4, 1.15, TZ + 7.6); // tennis ball at the swap
  function ballT(t) {
    const u = clamp((t - TS) / 0.085), s = u * u; // starts from rest at the swap, then accelerates toward the net
    const x = lerp(T0.x, -31.0, s), z = lerp(T0.z, TZ - 9.5, s);
    let y = s < 0.62 ? lerp(T0.y, TR, Math.pow(s / 0.62, 1.6)) + Math.sin(s / 0.62 * Math.PI) * 0.35 : TR + Math.sin((s - 0.62) / 0.38 * Math.PI) * 0.75;
    if (t > TS + 0.085) { const r = clamp((t - TS - 0.085) / 0.05); return V(-31.0 + r * 0.6, TR + Math.sin(Math.min(1, r * 1.6) * Math.PI) * 0.28, TZ - 9.5 - r * 7); }
    return V(x, y, z);
  }
  // camera offset from the ball at the swap — identical framing on both sides of it
  const B1 = ballB(TS), OFF1 = V(-0.02, 0.015, -0.16);
  const C1 = B1.clone().add(OFF1), C2 = T0.clone().add(OFF1.clone().multiplyScalar(TR / BR));

  const BALL = 'ball';
  const SEG1 = [
    [0.000, isMobile ? V(0, 2.5, 29) : V(0, 2.65, 28), isMobile ? V(0, 1.85, 13) : V(0, 2.7, 13)],
    [0.030, isMobile ? V(0.45, 2.75, 21.5) : V(0.45, 2.8, 20.5), V(0.6, 2.85, 13)],
    [0.062, V(1.35, 3.2, 13.4), V(1.35, 3.15, 9)],   // through the star's upper-right negative space
    [0.085, V(0.75, 2.2, 5.2), BALL],
    [0.112, V(0.85, 1.74, 1.3), BALL],
    [0.140, V(1.32, 1.5, 0.15), BALL],               // orbit while moving forward
    [0.172, V(1.15, 0.62, -1.15), BALL],
    [0.212, V(0.6, 0.42, -3.4), BALL],
    [0.262, V(-0.9, 1.25, -11.2), V(0, 0.35, -4.5)],  // travel across the court, looking back
    [0.300, V(-0.35, 0.82, -9.9), BALL],
    [TS, C1, BALL],
  ];
  const SEG2 = [
    [TS, C2, BALL],
    [0.341, V(T0.x + 0.22, T0.y + 0.1, T0.z - 0.02), BALL],   // slide aside as the ball wakes up
    [0.352, V(T0.x + 0.45, T0.y + 0.32, T0.z + 0.9), BALL],    // and fall in behind it
    [0.368, V(-31.2, 1.9, TZ + 13), BALL],
    [0.385, V(-29.4, 3.3, TZ + 19), V(-32, 0.4, TZ - 4)], // the tennis court reveals itself
    [0.410, V(-27.6, 0.95, TZ + 13), V(-26.5, 0, TZ + 2)],
    [0.432, V(-26.5, 0.33, TZ + 6.5), V(-26.5, 0, TZ - 6)], // down onto the sideline
    [0.470, V(-26.5, 0.36, 12), V(-26.5, 0, -2)],          // the line runs on, across the track
    [0.500, V(-26.5, 0.33, -24), V(-26.5, 0, -38)],        // and becomes the touchline
    [0.527, V(-24.7, 0.4, -50), V(-23.4, 0.05, -64)],
    [0.555, V(-22.2, 0.45, -82), V(-22.2, 0.15, -99)],     // onto the track
    [0.580, V(-23.6, 1.3, -111), V(-33, 0.4, -128)],       // into the curve
    [0.606, V(-46, 10, -140), V(-58, 0, -108)],
    [0.636, V(-38, 78, -108), V(-22, 0, -50)],
    [TH, V(-20, 300, -42.01), V(-20, 0, -42)],             // straight down over the whole park
    [TE, V(-20, 820, -42.01), V(-20, 0, -42)],
  ];

  // monotone cubic (Fritsch–Carlson) per axis → C1-continuous position and velocity
  function mono(xs, ys) {
    const n = xs.length, d = [], m = new Array(n);
    for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
    m[0] = d[0]; m[n - 1] = d[n - 2];
    for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
    for (let i = 0; i < n - 1; i++) { if (d[i] === 0) { m[i] = m[i + 1] = 0; continue; } const a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b; if (s > 9) { const k = 3 / Math.sqrt(s); m[i] = k * a * d[i]; m[i + 1] = k * b * d[i]; } }
    return (x) => {
      if (x <= xs[0]) return ys[0]; if (x >= xs[n - 1]) return ys[n - 1];
      let i = 0; while (x > xs[i + 1]) i++;
      const h = xs[i + 1] - xs[i], t = (x - xs[i]) / h, t2 = t * t, t3 = t2 * t;
      return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * m[i + 1];
    };
  }
  function makePath(keys, ballFn) {
    const ts = keys.map((k) => k[0]);
    const pos = ['x', 'y', 'z'].map((a) => mono(ts, keys.map((k) => k[1][a])));
    const tgt = ['x', 'y', 'z'].map((a) => mono(ts, keys.map((k) => (k[2] === BALL ? ballFn(k[0]) : k[2])[a])));
    // blend weight toward the live ball position near "ball" keys so the lens tracks it exactly
    const ballW = mono(ts, keys.map((k) => (k[2] === BALL ? 1 : 0)));
    return (t, outP, outT) => {
      outP.set(pos[0](t), pos[1](t), pos[2](t));
      outT.set(tgt[0](t), tgt[1](t), tgt[2](t));
      const w = clamp(ballW(t)); if (w > 0) outT.lerp(ballFn(t), w);
    };
  }
  const path1 = makePath(SEG1, ballB), path2 = makePath(SEG2, ballT);

  // ================================================================ map hand-off geometry
  // ground metres visible vertically at height h with the current fov → matching map zoom
  const zoomForHeight = (h) => {
    const metres = 2 * h * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    const mpp = metres / innerHeight; // metres per CSS px
    return Math.log2(40075016.686 * Math.cos(ANCHOR.lat * Math.PI / 180) / (512 * mpp));
  };
  const heightAt = (t) => { const p = V(0, 0, 0), q = V(0, 0, 0); path2(t, p, q); return p.y; };
  // map state as a pure function of progress (also used to return after a place is closed)
  function mapStateAt(t) {
    if (t <= TE) { const h = heightAt(Math.max(t, TH)); return { center: [ANCHOR.lng, ANCHOR.lat], zoom: zoomForHeight(h), pitch: 0, bearing: 0 }; }
    const s = ss(TE, 0.79, t), z0 = zoomForHeight(heightAt(TE));
    const pitch = lerp(0, isMobile ? 45 : 56, ss(TE + 0.01, 0.79, t));
    const bearing = lerp(0, -18, s) + lerp(0, 10, ss(0.79, 0.97, t));
    return { center: [lerp(ANCHOR.lng, CITY.lng, s), lerp(ANCHOR.lat, CITY.lat, s)], zoom: lerp(z0, isMobile ? CITY.zoom - 0.6 : CITY.zoom, s), pitch, bearing };
  }
  window.mapStateAt = mapStateAt;

  // ================================================================ hotspots inside the aerial view
  const HOT = [
    ['basketball', 'Basketball', V(0, 0, 0)], ['tennis', 'Tennis', V(-50, 0, TZ)], ['soccer', 'Football', V(PX, 0, PZ)],
    ['running', 'Running', V(-21, 0, -100)], ['pickleball', 'Pickleball', V(30, 0, 8)], ['volleyball', 'Volleyball', V(30, 0, -36)], ['golf', 'Golf', V(38, 0, -92)],
  ];
  const hsWrap = $('#hotspots');
  const hsEls = HOT.map(([k, label]) => {
    const b = document.createElement('button'); b.className = 'hs'; b.textContent = label; b.setAttribute('aria-label', `Explore ${label}`);
    b.addEventListener('click', () => { selectSport(k); $('#select').scrollIntoView({ behavior: 'smooth' }); });
    hsWrap.appendChild(b); return b;
  });

  // ================================================================ overlays (pure functions of P)
  const ov = Object.fromEntries($$('.ov').map((el) => [el.dataset.ov, el]));
  function setOv(name, a, dy = 18, scale = 0) {
    const el = ov[name]; el.style.opacity = a.toFixed(3);
    el.style.transform = `translate3d(0, ${((1 - a) * dy).toFixed(1)}px, 0)${scale ? ` scale(${(1 - (1 - a) * scale).toFixed(4)})` : ''}`;
    el.classList.toggle('on', a > 0.6);
  }
  const CAPS = [[0.37, 0.445, 'tennis'], [0.485, 0.53, 'soccer'], [0.542, 0.598, 'running']];
  let capKey = '';
  const phoneLayer = $('#phone-layer'), iphone = $('#iphone'), app = $('.app'), mapEl = $('#map');
  function phoneRect() {
    const ph = Math.min(innerHeight * (isMobile ? 0.62 : 0.78), 680), pw = ph / 2.16;
    const cx = isMobile ? innerWidth / 2 : innerWidth * 0.36, cy = isMobile ? innerHeight * 0.6 : innerHeight / 2;
    return { pw, ph, l: cx - pw / 2, t: cy - ph / 2, r: innerWidth - (cx + pw / 2), b: innerHeight - (cy + ph / 2) };
  }
  function layoutPhone() { const r = phoneRect(); iphone.style.setProperty('--pw', r.pw + 'px'); iphone.style.setProperty('--ph', r.ph + 'px'); phoneLayer.style.placeItems = 'unset'; iphone.style.position = 'absolute'; iphone.style.left = r.l + 'px'; iphone.style.top = r.t + 'px'; }
  layoutPhone();

  let lastMapT = -1;
  function updateDOM(t) {
    setOv('intro', 1 - ss(0.012, 0.045, t), -24, 0.04);
    setOv('game', win(t, 0.236, 0.256, 0.296, 0.316));
    const cap = CAPS.find((c) => t >= c[0] - 0.012 && t <= c[1] + 0.012);
    if (cap) { if (capKey !== cap[2]) { capKey = cap[2]; $('#cap-name').textContent = nameOf(cap[2]); $('#cap-line').textContent = SPORTS.find((s) => s.key === cap[2]).line; } setOv('caption', win(t, cap[0] - 0.012, cap[0], cap[1], cap[1] + 0.012), 14); }
    else setOv('caption', 0);
    setOv('city', win(t, 0.735, 0.76, 0.84, 0.86));
    $('#map-hint').style.opacity = ss(0.77, 0.79, t);
    setOv('product', win(t, 0.905, 0.925, 0.955, 0.968));
    setOv('end', ss(0.972, 0.992, t), 20);
    $('#prog').style.transform = `scaleX(${t.toFixed(4)})`;

    // map: hand-off, then city, then it becomes the phone screen
    const mapA = ss(TH + 0.006, TE - 0.004, t) * (1 - ss(0.965, 0.985, t));
    mapEl.style.opacity = mapA.toFixed(3);
    mapEl.classList.toggle('live', t > 0.77 && t < 0.9 && mapA > 0.9);
    if (t > 0.6 && !map) initMap();
    markerEls.forEach((m) => { m.style.opacity = ss(0.75, 0.77, t) * (1 - ss(0.885, 0.9, t)); m.style.pointerEvents = t > 0.77 && t < 0.89 ? 'auto' : 'none'; });
    if (map && placeOpen === null && performance.now() > returning && Math.abs(t - lastMapT) > 1e-6 && mapA > 0) { map.jumpTo(mapStateAt(t)); lastMapT = t; }
    if (placeOpen !== null && (t < 0.74 || t > 0.9)) closePlace(false);

    const k = ss(0.865, 0.905, t), r = phoneRect(), rad = r.pw * 0.17;
    mapEl.style.clipPath = k > 0 ? `inset(${(r.t * k).toFixed(1)}px ${(r.r * k).toFixed(1)}px ${(r.b * k).toFixed(1)}px ${(r.l * k).toFixed(1)}px round ${(rad * k).toFixed(1)}px)` : 'none';
    const pa = ss(0.875, 0.905, t) * (1 - ss(0.962, 0.98, t));
    phoneLayer.style.opacity = pa.toFixed(3); phoneLayer.classList.toggle('on', pa > 0.8);
    app.style.opacity = ss(0.9, 0.915, t).toFixed(3);
    if (!manualTab && t > 0.9 && t < 0.96) showTab(Math.min(3, Math.floor(ss(0.915, 0.955, t) * 3.999)));
    $('#skip').style.display = t > 0.97 ? 'none' : '';
  }

  // ================================================================ render
  const camP = V(0, 0, 0), camT = V(0, 0, 0), proj = V(0, 0, 0);
  let mx = 0, my = 0, sx = 0, sy = 0;
  if (!isMobile) addEventListener('pointermove', (e) => { mx = e.clientX / innerWidth - 0.5; my = e.clientY / innerHeight - 0.5; }, { passive: true });
  const upY = V(0, 1, 0), upN = V(0, 0, -1);
  let last = performance.now(), slow = 0, frames = 0, intro = 0;

  function render(now) {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    // scroll inertia: frame-rate independent critically-damped follow, no hijacking
    const k = 1 - Math.exp(-dt * 7.5);
    P += (T - P) * k; if (Math.abs(T - P) < 1e-5) P = T;
    intro = Math.min(1, intro + dt / 2.2);
    sx += (mx - sx) * (1 - Math.exp(-dt * 3)); sy += (my - sy) * (1 - Math.exp(-dt * 3));
    const t = P;
    updateDOM(t);

    const show3D = t < TE + 0.002;
    canvas.style.opacity = (1 - ss(TH + 0.012, TE, t)).toFixed(3);
    if (show3D) {
      const seg1 = t < TS;
      (seg1 ? path1 : path2)(t, camP, camT);
      // subtle handheld parallax from the cursor, faded out near the swap and in the aerial
      const par = (1 - ss(0.3, TS, t)) * (1 - ss(0.58, 0.62, t)) + ss(TS + 0.02, TS + 0.04, t) * (1 - ss(0.58, 0.62, t));
      camP.x += sx * 0.18 * par; camP.y -= sy * 0.12 * par;
      cam.position.copy(camP);
      cam.up.copy(upY).lerp(upN, ss(0.61, TH, t)).normalize();
      cam.lookAt(camT);
      // near plane follows the ball so the close-up never clips
      const ballPos = seg1 ? ballB(t) : ballT(t), rr = seg1 ? BR : TR;
      const gap = camP.distanceTo(ballPos) - rr; cam.near = clamp(gap * 0.5, 0.002, 0.08); cam.updateProjectionMatrix();

      bball.visible = seg1; tball.visible = !seg1;
      if (seg1) { bball.position.copy(ballPos); bball.rotation.x -= (t > 0.165 ? 0.05 : 0.004) + ss(0.3, TS, t) * 0.25; bball.rotation.y += 0.005; }
      else { tball.position.copy(ballPos); tball.rotation.x -= 0.12; }
      // the basketball warms toward felt-yellow as it fills the lens (object-matched handoff)
      bMat.color.setRGB(1, lerp(1, 1.7, ss(TS - 0.012, TS, t)), lerp(1, 0.9, ss(TS - 0.012, TS, t)));
      keyLight.position.copy(ballPos).add(V(0.6, 1.2, 0.8)); keyLight.target.position.copy(ballPos);
      keyLight.intensity = (seg1 ? 14 : 4) * (1 - ss(0.12, 0.2, t) * 0.7);

      // light: one environment, revealed rather than switched
      const arena = ss(0.075, 0.2, t);
      arenaSpots.forEach((s) => (s.intensity = 70 * arena));
      tennisSpot.intensity = 120 * ss(TS - 0.01, TS + 0.03, t);
      hemi.intensity = 0.04 + 0.22 * arena;
      beam.intensity = 260 * intro * (1 - ss(0.09, 0.14, t)); rim.intensity = 18 * intro * (1 - ss(0.09, 0.14, t));
      beam.position.x = -7 + Math.sin(now / 2200) * 6; beam.position.y = 6 + Math.cos(now / 3300) * 1.5;
      titanium.envMapIntensity = 0.15 + 0.6 * intro;
      emblem.rotation.y = Math.sin(now / 4000) * 0.1 + sx * 0.12; emblem.position.y = EMB.y + Math.sin(now / 1300) * 0.03;
      renderer.toneMappingExposure = lerp(0.85, 1.05, arena);
      // fog thins with altitude so the aerial stays clear and the ground level stays atmospheric
      scene.fog.density = 0.012 * Math.exp(-camP.y / 40) + 0.0006;
      renderer.render(scene, cam);
      frames++;
      if (frames === 90 && slow / 90 > 0.024 && dpr > 1) { dpr = 1; renderer.setPixelRatio(1); renderer.setSize(innerWidth, innerHeight, false); }
      if (frames <= 90) slow += dt;

      // aerial hotspots stay pinned to their facilities
      const ha = win(t, 0.6, 0.618, 0.652, 0.664);
      HOT.forEach(([, , pos], i) => {
        proj.copy(pos).project(cam); const el = hsEls[i];
        const vis = ha > 0.01 && proj.z < 1 && Math.abs(proj.x) < 0.95 && Math.abs(proj.y) < 0.9;
        el.style.opacity = vis ? ha : 0; el.style.pointerEvents = vis && ha > 0.6 ? 'auto' : 'none';
        if (vis) el.style.transform = `translate(${((proj.x * 0.5 + 0.5) * innerWidth).toFixed(1)}px, ${((-proj.y * 0.5 + 0.5) * innerHeight).toFixed(1)}px) translate(-50%, -50%)`;
      });
    } else hsEls.forEach((el) => { el.style.opacity = 0; el.style.pointerEvents = 'none'; });
    requestAnimationFrame(render);
  }

  // ================================================================ scroll → target progress (the only scroll listener)
  const journey = $('#journey');
  function readScroll() { const r = journey.getBoundingClientRect(); const span = r.height - innerHeight; T = clamp(-r.top / span); }
  addEventListener('scroll', readScroll, { passive: true });
  readScroll(); P = T;
  addEventListener('resize', () => {
    isMobile = matchMedia('(max-width: 760px)').matches;
    cam.fov = isMobile ? 60 : 42; cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight, false); layoutPhone(); readScroll(); lastMapT = -1;
  });
  const toP = (p) => { const r = journey.getBoundingClientRect(); return scrollY + r.top + p * (r.height - innerHeight); };
  $('#explore').addEventListener('click', (e) => { e.preventDefault(); scrollTo({ top: toP(0.11), behavior: 'smooth' }); });
  $('#skip').addEventListener('click', (e) => { e.preventDefault(); scrollTo({ top: $('#select').getBoundingClientRect().top + scrollY, behavior: 'auto' }); });
  // warm the map early so its tiles are ready before the hand-off
  const warm = () => setTimeout(initMap, 1500);
  if (window.maplibregl) warm(); else addEventListener('load', warm);
  requestAnimationFrame(render);
  window.__cinna = { setP: (p) => { T = P = p; }, get P() { return P; },
    probe: (t) => { const a = V(0,0,0), b = V(0,0,0); (t < TS ? path1 : path2)(t, a, b); const bp = t < TS ? ballB(t) : ballT(t); return { cam: a.toArray().map((v) => +v.toFixed(4)), tgt: b.toArray().map((v) => +v.toFixed(4)), ball: bp.toArray().map((v) => +v.toFixed(4)), d: +a.distanceTo(bp).toFixed(4) }; } };
}
