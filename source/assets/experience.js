// Cinna — one continuous journey.
// A single WebGL world (arena → courts → pitch → track → aerial), one camera on one
// smooth path, one progress value P. The city map and the phone continue the same
// camera move. Every overlay, hotspot and the map are driven from P — no other timelines.
import * as THREE from 'three';
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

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
  { key: 'motorsport', name: 'Motorsport', photo: '1572359642202-3cc832e60700', line: 'Track days, karting and Cars & Coffee, on closed courses.' },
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
  motorsport: [],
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
  const places = k === 'motorsport' ? ['Canadian Tire Motorsport Park', 'Calabogie Motorsports Park', 'Grand Bend Motorplex', 'Toronto Motorsports Park'] : PLACES.filter((p) => p.sports.includes(k)).map((p) => p.name);
  $('#sel-panel').innerHTML = `<h4>Upcoming near Toronto</h4>${games || '<p class="demo-note" style="font-size:13px">Driving events open with Cinna accounts. See the tracks in Ontario.</p>'}
    <h4 style="margin-top:8px">Places to play</h4><p style="font-size:14px;color:rgba(244,245,247,.75)">${places.length ? esc(places.join(' · ')) : 'Clubs and facilities join as Cinna grows.'}</p>
    <div><a class="glass-btn solid" href="${k === 'motorsport' ? 'motorsport.html' : 'discover.html?sport=' + k}">Explore ${esc(s.name.toLowerCase())} <span class="arrow">→</span></a></div>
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
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', stencil: false });
  let dpr = Math.min(devicePixelRatio, 2);
  renderer.setPixelRatio(dpr);
  renderer.setSize(innerWidth, innerHeight, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envStudio = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x050506);
  scene.environment = envStudio;
  scene.fog = new THREE.FogExp2(0x050506, 0.01);
  const cam = new THREE.PerspectiveCamera(isMobile ? 60 : 42, innerWidth / innerHeight, 0.005, 4000);

  // ---------- sky: one dome whose colours move with the journey (night → day → sunset → dusk)
  const skyU = { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, gnd: { value: new THREE.Color(0x0b0d0c) },
    sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Color() }, sunAmt: { value: 0 } };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1800, 48, 24), new THREE.ShaderMaterial({
    uniforms: skyU, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: `varying vec3 vDir; void main(){ vec4 w = modelMatrix * vec4(position,1.); vDir = normalize(w.xyz - cameraPosition); gl_Position = projectionMatrix * viewMatrix * w; gl_Position.z = gl_Position.w; }`,
    fragmentShader: `uniform vec3 top, hor, gnd, sunDir, sunCol; uniform float sunAmt; varying vec3 vDir;
      void main(){ float h = vDir.y; vec3 c = mix(hor, top, pow(clamp(h,0.,1.), .5));
        c = mix(c, gnd, smoothstep(0.0, -0.12, h));
        float s = max(dot(normalize(vDir), normalize(sunDir)), 0.);
        c += sunCol * sunAmt * (pow(s, 1400.) * 18. + pow(s, 64.) * .45 + pow(s, 6.) * .18) * smoothstep(-0.08, 0.02, h);
        gl_FragColor = vec4(c, 1.); }` }));
  sky.renderOrder = -1; scene.add(sky);

  // ---------- textures (generated at high resolution; sharp under anisotropic filtering)
  const canvasTex = (w, h, draw, repeat) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso; if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); } return t; };
  const speckle = (g, w, h, n, a, cols) => { g.globalAlpha = a; for (let i = 0; i < n; i++) { g.fillStyle = cols[(Math.random() * cols.length) | 0]; g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2); } g.globalAlpha = 1; };
  const logoImg = new Image(); logoImg.src = 'assets/emblem.png';
  function hardwood(g, w, h) { // court along canvas x = world z; amber maple with grain
    const plank = h / 72;
    for (let y = 0; y < h; y += plank) for (let x = -Math.random() * 400; x < w; ) {
      const len = 380 + Math.random() * 520, l = 46 + Math.random() * 9, hue = 30 + Math.random() * 4;
      g.fillStyle = `hsl(${hue}, ${52 + Math.random() * 10}%, ${l}%)`; g.fillRect(x, y, len, plank - 1.2);
      g.globalAlpha = 0.16; for (let k = 0; k < 7; k++) { g.fillStyle = Math.random() > .5 ? '#6b3f18' : '#f3c98a'; g.fillRect(x, y + Math.random() * plank, len, 1); } g.globalAlpha = 1;
      g.fillStyle = 'rgba(60,32,10,.5)'; g.fillRect(x + len - 1, y, 1.5, plank); x += len;
    }
    const s = w / 28; g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = s * 0.05; const cx = w / 2, cy = h / 2;
    g.strokeRect(s * .3, s * .3, w - s * .6, h - s * .6);
    g.beginPath(); g.moveTo(cx, s * .3); g.lineTo(cx, h - s * .3); g.stroke(); g.beginPath(); g.arc(cx, cy, s * 1.8, 0, Math.PI * 2); g.stroke();
    for (const side of [0, 1]) {
      const x0 = side ? w - s * .3 : s * .3, dir = side ? -1 : 1;
      g.fillStyle = 'rgba(28,32,40,.86)'; g.fillRect(side ? x0 - s * 5.8 : x0, cy - s * 2.45, s * 5.8, s * 4.9); g.strokeRect(side ? x0 - s * 5.8 : x0, cy - s * 2.45, s * 5.8, s * 4.9);
      g.beginPath(); g.arc(x0 + dir * s * 5.8, cy, s * 1.8, -Math.PI / 2, Math.PI / 2, side === 0); g.stroke();
      g.beginPath(); g.arc(x0 + dir * s * 1.6, cy, s * 6.75, side ? Math.PI / 2 + .24 : -Math.PI / 2 + .24, side ? 3 * Math.PI / 2 - .24 : Math.PI / 2 - .24); g.stroke();
    }
    if (logoImg.complete && logoImg.naturalWidth) { g.globalAlpha = 0.2; g.save(); g.translate(cx, cy); g.rotate(-Math.PI / 2); const lw = s * 2.6, lh = lw * logoImg.height / logoImg.width; g.drawImage(logoImg, -lw / 2, -lh / 2, lw, lh); g.restore(); g.globalAlpha = 1; }
  }
  function tennis(g, w, h) { // forest-green hard court, crisp white lines
    g.fillStyle = '#1f553f'; g.fillRect(0, 0, w, h); speckle(g, w, h, 60000, .07, ['#ffffff', '#0b2a1d']);
    const k = w / 18.3, cx = w / 2, cy = h / 2;
    g.fillStyle = '#2d7a58'; g.fillRect(cx - 5.485 * k, cy - 11.885 * k, 10.97 * k, 23.77 * k); speckle(g, w, h, 20000, .04, ['#ffffff']);
    g.strokeStyle = '#f6f8f5'; g.lineWidth = 0.05 * k;
    g.strokeRect(cx - 5.485 * k, cy - 11.885 * k, 10.97 * k, 23.77 * k); g.strokeRect(cx - 4.115 * k, cy - 11.885 * k, 8.23 * k, 23.77 * k);
    g.beginPath(); g.moveTo(cx - 4.115 * k, cy - 6.4 * k); g.lineTo(cx + 4.115 * k, cy - 6.4 * k); g.moveTo(cx - 4.115 * k, cy + 6.4 * k); g.lineTo(cx + 4.115 * k, cy + 6.4 * k);
    g.moveTo(cx, cy - 6.4 * k); g.lineTo(cx, cy + 6.4 * k); g.moveTo(cx, cy - 11.885 * k); g.lineTo(cx, cy - 11.6 * k); g.moveTo(cx, cy + 11.885 * k); g.lineTo(cx, cy + 11.6 * k); g.stroke();
  }
  function pitch(g, w, h) { // natural grass with mowing stripes
    const k = w / 76; for (let i = 0; i < 22; i++) { g.fillStyle = i % 2 ? '#3d8a3a' : '#357c33'; g.fillRect(0, i * h / 22, w, h / 22 + 1); }
    speckle(g, w, h, 160000, .12, ['#5aa84f', '#24561f', '#7cc06a']);
    g.strokeStyle = 'rgba(248,250,246,.95)'; g.lineWidth = 0.12 * k; const ox = 4 * k, oy = 4 * k, pw = 68 * k, ph = 105 * k;
    g.strokeRect(ox, oy, pw, ph); g.beginPath(); g.moveTo(ox, oy + ph / 2); g.lineTo(ox + pw, oy + ph / 2); g.stroke();
    g.beginPath(); g.arc(ox + pw / 2, oy + ph / 2, 9.15 * k, 0, Math.PI * 2); g.stroke();
    g.strokeRect(ox + pw / 2 - 20.15 * k, oy, 40.3 * k, 16.5 * k); g.strokeRect(ox + pw / 2 - 20.15 * k, oy + ph - 16.5 * k, 40.3 * k, 16.5 * k);
    g.strokeRect(ox + pw / 2 - 9.16 * k, oy, 18.32 * k, 5.5 * k); g.strokeRect(ox + pw / 2 - 9.16 * k, oy + ph - 5.5 * k, 18.32 * k, 5.5 * k);
    g.beginPath(); g.arc(ox + pw / 2, oy + 11 * k, 9.15 * k, 0.29 * Math.PI, 0.71 * Math.PI); g.stroke(); g.beginPath(); g.arc(ox + pw / 2, oy + ph - 11 * k, 9.15 * k, 1.29 * Math.PI, 1.71 * Math.PI); g.stroke();
  }
  function pickle(g, w, h) { g.fillStyle = '#7f9a86'; g.fillRect(0, 0, w, h); speckle(g, w, h, 12000, .06, ['#fff', '#3a4a3c']); g.fillStyle = '#2c5f9e'; g.fillRect(w * .12, h * .1, w * .76, h * .8); g.fillStyle = '#3f7ab8'; g.fillRect(w * .12, h * .39, w * .76, h * .22); g.strokeStyle = '#f6f8f9'; g.lineWidth = w * .012; g.strokeRect(w * .12, h * .1, w * .76, h * .8); g.beginPath(); g.moveTo(w * .12, h / 2); g.lineTo(w * .88, h / 2); g.moveTo(w * .12, h * .39); g.lineTo(w * .88, h * .39); g.moveTo(w * .12, h * .61); g.lineTo(w * .88, h * .61); g.moveTo(w / 2, h * .1); g.lineTo(w / 2, h * .39); g.moveTo(w / 2, h * .61); g.lineTo(w / 2, h * .9); g.stroke(); }
  function sand(g, w, h) { g.fillStyle = '#d6b98a'; g.fillRect(0, 0, w, h); speckle(g, w, h, 60000, .22, ['#fff6e2', '#a88a5a', '#c9a874']); g.strokeStyle = '#1f5fa8'; g.lineWidth = w * .008; g.strokeRect(w * .15, h * .22, w * .7, h * .56); g.beginPath(); g.moveTo(w / 2, h * .22); g.lineTo(w / 2, h * .78); g.stroke(); }
  function grass(g, w, h) { g.fillStyle = '#3b6e33'; g.fillRect(0, 0, w, h); for (let i = 0; i < 26; i++) { const r = 40 + Math.random() * 160; const gr = g.createRadialGradient(0, 0, 0, 0, 0, r); const c = Math.random() > .5 ? '76,128,58' : '44,88,38'; gr.addColorStop(0, `rgba(${c},.35)`); gr.addColorStop(1, `rgba(${c},0)`); g.save(); g.translate(Math.random() * w, Math.random() * h); g.fillStyle = gr; g.fillRect(-r, -r, r * 2, r * 2); g.restore(); } speckle(g, w, h, 140000, .2, ['#5c9a48', '#264a20', '#7fb468', '#31602a']); }
  function concrete(g, w, h) { g.fillStyle = '#b9b6ae'; g.fillRect(0, 0, w, h); speckle(g, w, h, 40000, .14, ['#fff', '#7d7a73']); g.strokeStyle = 'rgba(90,88,82,.35)'; g.lineWidth = 2; for (let i = 0; i <= 8; i++) { g.beginPath(); g.moveTo(i * w / 8, 0); g.lineTo(i * w / 8, h); g.moveTo(0, i * h / 8); g.lineTo(w, i * h / 8); g.stroke(); } }
  const hiRes = !isMobile;
  const courtTex = canvasTex(hiRes ? 4096 : 2800, hiRes ? 2194 : 1500, hardwood);
  logoImg.onload = () => { hardwood(courtTex.image.getContext('2d'), courtTex.image.width, courtTex.image.height); courtTex.needsUpdate = true; };
  const tennisTex = canvasTex(hiRes ? 1536 : 1024, hiRes ? 3072 : 2048, tennis), pitchTex = canvasTex(hiRes ? 2048 : 1400, hiRes ? 3046 : 2082, pitch);
  const pickleTex = canvasTex(512, 1024, pickle), sandTex = canvasTex(1024, 640, sand);
  const grassTex = canvasTex(1024, 1024, grass, 140), concTex = canvasTex(512, 512, concrete, 6);

  // ---------- ground and facilities (one continuous sports park, metres)
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), new THREE.MeshStandardMaterial({ map: grassTex, roughness: 1, color: 0xdedede }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.03; ground.receiveShadow = true; scene.add(ground);
  const flat = (w, d, mat, x, z, y = 0, rot = 0) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat); m.rotation.x = -Math.PI / 2; m.rotation.z = rot; m.position.set(x, y, z); m.receiveShadow = true; scene.add(m); return m; };
  const poolTex = canvasTex(256, 256, (g, w, h) => { const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); gr.addColorStop(0, 'rgba(255,248,232,.6)'); gr.addColorStop(1, 'rgba(255,248,232,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
  const pools = [];
  const pool = (w, d, x, z, o = 0.35) => { const m = flat(w, d, new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: true }), x, z, 0.04); m.userData.o = o; pools.push(m); return m; };
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x2a2d31, roughness: 0.5, metalness: 0.6 });
  const headMat = new THREE.MeshStandardMaterial({ color: 0x222428, emissive: 0xfff6e6, emissiveIntensity: 0 });
  function poles(cx, cz, hw, hd, h = 11) {
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, h, 8), poleMat); pole.position.set(cx + sx * hw, h / 2, cz + sz * hd); pole.castShadow = true; scene.add(pole);
      const head = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.3, 0.6), headMat); head.position.set(pole.position.x, h + 0.15, pole.position.z); scene.add(head);
    }
  }
  const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.85, ...o });
  // plaza and paths in architectural concrete
  flat(40, 60, std({ map: concTex, roughness: 0.9 }), 0, 2, 0.0004);
  flat(4, 190, std({ map: concTex, roughness: 0.9 }), -10, -40, 0.0006);
  flat(120, 4, std({ map: concTex, roughness: 0.9 }), -40, 30, 0.0006);
  // arena: warm hardwood, architectural white columns and a lit ceiling
  const courtMat = new THREE.MeshStandardMaterial({ map: courtTex, color: 0xc2bab2, roughness: 0.46, metalness: 0.0, envMapIntensity: 0.5 });
  flat(28, 15, courtMat, 0, 0, 0.001, Math.PI / 2);
  flat(20, 36, std({ color: 0x23272c, roughness: 0.6 }), 0, 0, 0.0007);
  const archMat = std({ color: 0xd9d5ce, roughness: 0.8 });
  const slitMat = new THREE.MeshStandardMaterial({ color: 0x111, emissive: 0xf4f0e6, emissiveIntensity: 0 });
  for (let z = -15; z <= 21; z += 6) for (const x of [-11, 11]) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.7, 9, 0.7), archMat); col.position.set(x, 4.5, z); col.castShadow = true; scene.add(col);
    const slit = new THREE.Mesh(new THREE.BoxGeometry(0.04, 7, 0.04), slitMat); slit.position.set(x + (x < 0 ? 0.36 : -0.36), 4.5, z); scene.add(slit);
  }
  const stripMat = new THREE.MeshStandardMaterial({ color: 0x111, emissive: 0xfff3e2, emissiveIntensity: 0 });
  const roof = new THREE.Group();
  const roofTop = new THREE.Mesh(new THREE.BoxGeometry(24, 0.4, 40), std({ color: 0xeeebe5, roughness: 0.7 })); roofTop.position.set(0, 9.2, 3); roofTop.castShadow = true; roofTop.receiveShadow = true; roof.add(roofTop);
  for (let z = -14; z <= 20; z += 4.25) { const strip = new THREE.Mesh(new THREE.BoxGeometry(18, 0.05, 0.5), stripMat); strip.position.set(0, 8.98, z); roof.add(strip); }
  scene.add(roof);
  // hoop at the far end
  {
    const g = new THREE.Group(); const mat = new THREE.MeshStandardMaterial({ color: 0x202226, metalness: 0.6, roughness: 0.4 });
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3.3, 0.2), mat); post.position.set(0, 1.65, 0); post.castShadow = true; g.add(post);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 1.2), mat); arm.position.set(0, 3.25, 0.6); g.add(arm);
    const board = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.05, 0.04), new THREE.MeshPhysicalMaterial({ color: 0xffffff, transmission: 0.85, roughness: 0.05, thickness: 0.04, transparent: true, opacity: 0.55 })); board.position.set(0, 3.45, 1.2); g.add(board);
    const rimM = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.012, 8, 32), new THREE.MeshStandardMaterial({ color: 0xd2501f, metalness: 0.4, roughness: 0.4 })); rimM.rotation.x = Math.PI / 2; rimM.position.set(0, 3.05, 1.45); g.add(rimM);
    g.position.set(0, 0, -14.6); scene.add(g);
  }
  // second outdoor court beside the arena
  flat(28, 15, std({ map: courtTex, color: 0xc8c2bc, roughness: 0.5 }), 0, 40, 0.001, Math.PI / 2); pool(34, 40, 0, 40, 0.3); poles(0, 40, 9, 16);
  // tennis row (long axis z); the first court's sideline x = -26.5 runs into the pitch touchline
  const tennisMat = std({ map: tennisTex, roughness: 0.7 });
  const TENNIS = [-32, -50, -68], TZ = 50; // north of the track; the first sideline runs south over the track onto the touchline
  TENNIS.forEach((x) => {
    flat(18.3, 36.6, tennisMat, x, TZ, 0.002); pool(24, 44, x, TZ, 0.32); poles(x, TZ, 9.6, 18);
    const net = new THREE.Mesh(new THREE.BoxGeometry(12.8, 0.92, 0.03), new THREE.MeshStandardMaterial({ color: 0x15181a, roughness: 0.9, transparent: true, opacity: 0.78 })); net.position.set(x, 0.46, TZ); net.castShadow = true; scene.add(net);
    const tape = new THREE.Mesh(new THREE.BoxGeometry(12.8, 0.06, 0.04), std({ color: 0xffffff })); tape.position.set(x, 0.93, TZ); scene.add(tape);
  });
  const lineMat = std({ color: 0xf2f4f0, roughness: 0.6 });
  flat(0.06, 50.2, lineMat, -26.515, 13.0, 0.006); // painted path: tennis sideline → across the track → touchline
  // football pitch, x -94.5..-26.5 (touchline at -26.5), z -12..-117
  const PX = -60.5, PZ = -64.5;
  flat(76, 113, std({ map: pitchTex, roughness: 0.95 }), PX, PZ, 0.002);
  pool(90, 120, PX, PZ, 0.28);
  for (const gz of [PZ - 52.5, PZ + 52.5]) { const goal = new THREE.Mesh(new THREE.BoxGeometry(7.32, 2.44, 0.12), new THREE.MeshStandardMaterial({ color: 0xffffff, wireframe: true })); goal.position.set(PX, 1.22, gz); scene.add(goal); }
  // running track: stadium around the pitch, warm terracotta
  const R0 = 36.5, HL = 42.195, LANE = 1.22;
  function stadiumStrip(r0, r1, seg = 128) {
    const pts0 = [], pts1 = [];
    const add = (r, arr) => {
      for (let i = 0; i <= seg; i++) { const a = Math.PI * i / seg; arr.push([PX + Math.cos(a) * r, PZ - HL - Math.sin(a) * r]); }
      for (let i = 0; i <= seg; i++) { const a = Math.PI + Math.PI * i / seg; arr.push([PX + Math.cos(a) * r, PZ + HL - Math.sin(a) * r]); }
      arr.push(arr[0]);
    };
    add(r0, pts0); add(r1, pts1);
    const pos = [], idx = [], uv = [];
    for (let i = 0; i < pts0.length; i++) { pos.push(pts0[i][0], 0, pts0[i][1], pts1[i][0], 0, pts1[i][1]); uv.push(i * 0.5, 0, i * 0.5, 1); if (i < pts0.length - 1) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }
  const trackTex = canvasTex(512, 512, (g, w, h) => { g.fillStyle = '#b4563c'; g.fillRect(0, 0, w, h); speckle(g, w, h, 50000, .25, ['#d1735a', '#7d3424', '#e0896e']); }, 1);
  trackTex.repeat.set(1, 8);
  const track = new THREE.Mesh(stadiumStrip(R0, R0 + LANE * 8), std({ map: trackTex, roughness: 0.92, side: THREE.DoubleSide })); track.position.y = 0.003; track.receiveShadow = true; scene.add(track);
  for (let l = 0; l <= 8; l++) { const r = R0 + l * LANE; const m = new THREE.Mesh(stadiumStrip(r - 0.025, r + 0.025), std({ color: 0xf4f1ec, side: THREE.DoubleSide, roughness: 0.6 })); m.position.y = 0.005; m.receiveShadow = true; scene.add(m); }
  poles(PX, PZ, 48, 82, 18);
  // grandstand along the pitch's west side (architectural white)
  { const stand = new THREE.Mesh(new THREE.BoxGeometry(8, 6, 70), std({ color: 0xe9e6df, roughness: 0.7 })); stand.position.set(PX - 52, 3, PZ); stand.rotation.z = 0.28; stand.castShadow = stand.receiveShadow = true; scene.add(stand);
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(12, 0.3, 72), std({ color: 0xf4f2ee })); canopy.position.set(PX - 50, 9, PZ); canopy.castShadow = true; scene.add(canopy); }
  // pickleball on sage, beside a white pavilion
  const pickleMat = std({ map: pickleTex, roughness: 0.7 });
  flat(22, 38, std({ color: 0x8aa38e, roughness: 0.9 }), 30, 8, 0.0015);
  [[26, 0], [34, 0], [26, 16], [34, 16]].forEach(([x, z]) => flat(7.3, 14.6, pickleMat, x, z, 0.002)); pool(28, 40, 30, 8, 0.3); poles(30, 8, 9, 15);
  { const pav = new THREE.Mesh(new THREE.BoxGeometry(10, 4, 6), std({ color: 0xf1efea, roughness: 0.6 })); pav.position.set(48, 2, 8); pav.castShadow = pav.receiveShadow = true; scene.add(pav);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(9.6, 2.4, 0.05), new THREE.MeshPhysicalMaterial({ color: 0x9fc3dd, roughness: 0.05, metalness: 0.2, transmission: 0.3 })); glass.position.set(48, 1.7, 4.98); scene.add(glass); }
  // volleyball on warm sand by the water
  const sandMat = std({ map: sandTex, roughness: 1 });
  flat(26, 16, sandMat, 30, -26, 0.002); flat(26, 16, sandMat, 30, -46, 0.002); pool(34, 46, 30, -36, 0.3); poles(30, -36, 15, 21);
  for (const vz of [-26, -46]) { const vn = new THREE.Mesh(new THREE.BoxGeometry(0.03, 1, 9.5), new THREE.MeshStandardMaterial({ color: 0x15181a, transparent: true, opacity: 0.8 })); vn.position.set(30, 1.95, vz); scene.add(vn); }
  const water = new THREE.Mesh(new THREE.CircleGeometry(1, 64), new THREE.MeshStandardMaterial({ color: 0x1f5f8f, roughness: 0.06, metalness: 0.35, envMapIntensity: 1.4 }));
  water.rotation.x = -Math.PI / 2; water.scale.set(26, 46, 1); water.position.set(72, 0.008, -36); scene.add(water);
  flat(10, 60, std({ color: 0xd9bf93, roughness: 1 }), 50, -36, 0.0012); // beach
  // golf: fairway, green, bunker, flag
  const fair = new THREE.Mesh(new THREE.CircleGeometry(1, 64), std({ color: 0x4f9a3f, roughness: 0.95 })); fair.rotation.x = -Math.PI / 2; fair.rotation.z = 0.35; fair.scale.set(26, 70, 1); fair.position.set(30, 0.0015, -118); fair.receiveShadow = true; scene.add(fair);
  const green = new THREE.Mesh(new THREE.CircleGeometry(15, 64), std({ color: 0x5fb34a, roughness: 0.9 })); green.rotation.x = -Math.PI / 2; green.position.set(38, 0.003, -92); green.receiveShadow = true; scene.add(green);
  const bunker = new THREE.Mesh(new THREE.CircleGeometry(1, 48), std({ color: 0xe4cf9f, roughness: 1 })); bunker.rotation.x = -Math.PI / 2; bunker.scale.set(7, 4, 1); bunker.position.set(24, 0.004, -86); scene.add(bunker);
  const flag = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.2, 6), std({ color: 0xffffff })); flag.position.set(40, 1.1, -94); flag.castShadow = true; scene.add(flag);
  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.4), std({ color: 0x8c1f2c, side: THREE.DoubleSide })); cloth.position.set(40.3, 2.0, -94); scene.add(cloth);
  pool(44, 44, 37, -91, 0.22);
  // trees: natural landscape framing the park (instanced, varied greens)
  {
    const N = isMobile ? 220 : 420, canopyG = new THREE.IcosahedronGeometry(1, 2), trunkG = new THREE.CylinderGeometry(0.12, 0.18, 1, 6);
    const canopy = new THREE.InstancedMesh(canopyG, std({ roughness: 0.9 }), N), trunk = new THREE.InstancedMesh(trunkG, std({ color: 0x4a3626 }), N);
    canopy.castShadow = true; canopy.receiveShadow = true; trunk.castShadow = true;
    const keepOut = [[-110, -170, 20, 75], [-24, -30, 58, 64], [-14, -22, 14, 26], [14, -150, 62, 30], [52, -90, 100, 20]]; // x0,z0,x1,z1
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), col = new THREE.Color(); let i = 0, guard = 0;
    const greens = [0x2f5e2a, 0x3c7233, 0x497f3a, 0x2a5124, 0x5a8a3e, 0x3e6b2f];
    while (i < N && guard++ < 20000) {
      const x = -190 + Math.random() * 330, z = -230 + Math.random() * 360;
      if (keepOut.some(([a, b, c, d]) => x > a && x < c && z > b && z < d)) continue;
      const s = 2.4 + Math.random() * 3.2, hgt = 2 + Math.random() * 2;
      m.compose(new THREE.Vector3(x, hgt + s * 0.8, z), q.setFromEuler(new THREE.Euler(0, Math.random() * 6, 0)), new THREE.Vector3(s, s * (0.9 + Math.random() * 0.4), s)); canopy.setMatrixAt(i, m);
      col.setHex(greens[(Math.random() * greens.length) | 0]).multiplyScalar(0.85 + Math.random() * 0.3); canopy.setColorAt(i, col);
      m.compose(new THREE.Vector3(x, hgt / 2 + 0.2, z), q.identity(), new THREE.Vector3(1, hgt + s * 0.4, 1)); trunk.setMatrixAt(i, m); i++;
    }
    canopy.count = trunk.count = i; scene.add(canopy, trunk);
  }

  // ---------- emblem: brushed titanium, standing in the dark arena before the court
  const EMB = new THREE.Vector3(0, 2.7, 13);
  const emblem = new THREE.Group(); emblem.position.copy(EMB); scene.add(emblem);
  const brushed = canvasTex(1024, 1024, (g) => { g.fillStyle = '#808080'; g.fillRect(0, 0, 1024, 1024); for (let i = 0; i < 6000; i++) { const v = Math.random() > .5 ? 255 : 0; g.fillStyle = `rgba(${v},${v},${v},0.05)`; g.fillRect(0, Math.random() * 1024, 1024, Math.random() * 1.4); } });
  brushed.colorSpace = THREE.NoColorSpace;
  const titanium = new THREE.MeshPhysicalMaterial({ color: 0xc3c7cd, metalness: 1, roughness: 0.26, roughnessMap: brushed, clearcoat: 0.4, clearcoatRoughness: 0.2, envMapIntensity: 0.25 });
  fetch('assets/emblem.svg').then((r) => r.text()).then((txt) => {
    const shapes = new SVGLoader().parse(txt).paths.flatMap((p) => SVGLoader.createShapes(p));
    const geo = new THREE.ExtrudeGeometry(shapes, { depth: 26, bevelEnabled: true, bevelThickness: 7, bevelSize: 4.5, bevelSegments: 8, curveSegments: 16 }); geo.center();
    const mesh = new THREE.Mesh(geo, titanium); mesh.scale.set(0.011, -0.011, 0.011); mesh.castShadow = true; emblem.add(mesh);
  });
  const beam = new THREE.SpotLight(0xffffff, 0, 30, 0.3, 0.6, 1.2); beam.position.set(-7, 6, 20); beam.target = emblem; scene.add(beam);
  const rim = new THREE.PointLight(0x9fb4d8, 0, 16, 1.5); rim.position.set(3, 4, 9); scene.add(rim);

  // ---------- lights
  const hemi = new THREE.HemisphereLight(0xc8d6ff, 0x1a120a, 0.0); scene.add(hemi);
  const arenaSpots = [];
  for (const [x, z] of [[-6, -10], [6, -10], [-6, 9], [6, 9]]) { const sp = new THREE.SpotLight(0xffeedd, 0, 40, 0.95, 0.75, 1.2); sp.position.set(x, 8.7, z); sp.target.position.set(0, 0, z * 0.3); scene.add(sp, sp.target); arenaSpots.push(sp); }
  arenaSpots[1].castShadow = true; arenaSpots[1].shadow.mapSize.set(2048, 2048); arenaSpots[1].shadow.bias = -0.0004; arenaSpots[1].shadow.camera.near = 2; arenaSpots[1].shadow.camera.far = 25;
  const tennisSpot = new THREE.SpotLight(0xeefbf2, 0, 60, 0.85, 0.6, 1.1); tennisSpot.position.set(-30, 14, TZ + 10); tennisSpot.target.position.set(-32, 0, TZ - 4); scene.add(tennisSpot, tennisSpot.target);
  const sun = new THREE.DirectionalLight(0xffffff, 0);
  sun.castShadow = true; const SM = isMobile ? 2048 : 4096; sun.shadow.mapSize.set(SM, SM);
  Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 10, far: 600 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);

  // ---------- environment colour direction: a pure function of progress
  const C = (h) => new THREE.Color(h);
  const ENV = [ // p, sky top, horizon, sun colour, sun strength, sun elevation°, azimuth°, hemi sky, hemi ground, hemi, exposure, glass rgb, grade tint
    [0.000, C(0x020203), C(0x08090b), C(0xffffff), 0, 10, 0, C(0x8fa0b8), C(0x15100a), 0.02, 0.95, [150, 160, 176], C(0xf2f4ff)],
    [0.330, C(0x030304), C(0x0b0b0e), C(0xffffff), 0, 10, 0, C(0xffe6c8), C(0x2a1a0c), 0.02, 1.0, [196, 140, 82], C(0xfff1e2)],
    [0.336, C(0x5b8fc9), C(0xe2d7c4), C(0xffe3c0), 2.2, 18, 150, C(0xbfd5ee), C(0x3d4a2c), 0.7, 0.95, [74, 132, 104], C(0xfff6ea)],
    [0.400, C(0x2f74c4), C(0xcfe3f1), C(0xfff4e4), 3.4, 42, 160, C(0xbcd6f0), C(0x3a4a2a), 0.95, 1.0, [47, 107, 79], C(0xf4fbf6)],
    [0.490, C(0x1f63c8), C(0xb6d6f2), C(0xfff6ea), 3.8, 55, 170, C(0xb8d4f2), C(0x405a2c), 1.0, 1.0, [63, 138, 60], C(0xf2f8ff)],
    [0.535, C(0x2c5aa8), C(0xe9c29a), C(0xffd8a8), 3.0, 22, 205, C(0xd6d0c6), C(0x4a3a24), 0.8, 1.02, [181, 86, 59], C(0xfff1e0)],
    [0.580, C(0x2f3f7a), C(0xf2a35f), C(0xffae6a), 2.6, 8, 215, C(0xe8c4a0), C(0x3a2618), 0.62, 1.05, [196, 96, 58], C(0xffe9d4)],
    [0.625, C(0x3b4d86), C(0xf1b27c), C(0xffc690), 2.4, 13, 220, C(0xe9cfae), C(0x3c2c1c), 0.6, 1.02, [200, 164, 106], C(0xfff0de)],
    [0.664, C(0x34477f), C(0xeea873), C(0xffb07a), 1.9, 8, 222, C(0xe2c4a6), C(0x34261a), 0.55, 1.02, [190, 140, 96], C(0xffeedc)],
    [0.690, C(0x171c35), C(0x9a5a54), C(0xff9a6a), 0.7, 2, 225, C(0x8a7a8e), C(0x1c1418), 0.28, 1.0, [122, 46, 60], C(0xffe6e6)],
    [0.712, C(0x05060b), C(0x10131f), C(0xff9a6a), 0, -2, 225, C(0x6a7a9a), C(0x0a0a10), 0.08, 1.0, [143, 180, 214], C(0xeef4ff)],
    [1.000, C(0x05060b), C(0x10131f), C(0xff9a6a), 0, -2, 225, C(0x6a7a9a), C(0x0a0a10), 0.08, 1.0, [143, 180, 214], C(0xeef4ff)],
  ];
  const env = { top: new THREE.Color(), hor: new THREE.Color(), sunCol: new THREE.Color(), sun: 0, elev: 0, az: 0, hs: new THREE.Color(), hg: new THREE.Color(), hemi: 0, exp: 1, glass: [0, 0, 0], tint: new THREE.Color() };
  function envAt(t) {
    let i = 0; while (i < ENV.length - 2 && t > ENV[i + 1][0]) i++;
    const a = ENV[i], b = ENV[i + 1], k = ss(a[0], b[0], t);
    env.top.copy(a[1]).lerp(b[1], k); env.hor.copy(a[2]).lerp(b[2], k); env.sunCol.copy(a[3]).lerp(b[3], k);
    env.sun = lerp(a[4], b[4], k); env.elev = lerp(a[5], b[5], k); env.az = lerp(a[6], b[6], k);
    env.hs.copy(a[7]).lerp(b[7], k); env.hg.copy(a[8]).lerp(b[8], k); env.hemi = lerp(a[9], b[9], k); env.exp = lerp(a[10], b[10], k);
    env.glass = a[11].map((v, j) => Math.round(lerp(v, b[11][j], k))); env.tint.copy(a[12]).lerp(b[12], k);
    return env;
  }
  // daylight reflections: a soft sky environment, rebuilt only when the light changes a lot
  const envScene = new THREE.Scene(); const envSky = sky.clone(); envSky.material = sky.material.clone(); envSky.material.uniforms = THREE.UniformsUtils.clone(skyU); envScene.add(envSky);
  let envKey = '', envSkyTex = null;
  const dark = new THREE.Color(0x050506), warmTop = new THREE.Color(0x5a4c3e), warmHor = new THREE.Color(0xcdb595), tmpT = new THREE.Color(), tmpH = new THREE.Color();
  function refreshEnv(t) {
    // night: almost no ambient reflection; the arena warms it as its lights come up; outdoors it follows the sky
    let top, hor, sunAmt, key;
    if (t < 0.334) { const a = ss(0.075, 0.2, t); key = 'a' + Math.round(a * 16); tmpT.copy(dark).lerp(warmTop, a); tmpH.copy(dark).lerp(warmHor, a); top = tmpT; hor = tmpH; sunAmt = 0; }
    else { key = 'o' + Math.round(t * 60); top = env.top; hor = env.hor; sunAmt = env.sun * 0.35; }
    if (key === envKey) return; envKey = key;
    const u = envSky.material.uniforms; u.top.value.copy(top); u.hor.value.copy(hor); u.sunDir.value.copy(skyU.sunDir.value); u.sunCol.value.copy(env.sunCol); u.sunAmt.value = sunAmt;
    u.gnd.value.copy(t < 0.334 ? hor : new THREE.Color(0x2b3a22)).multiplyScalar(t < 0.334 ? 0.6 : 1);
    const rt = pmrem.fromScene(envScene, 0.02); if (envSkyTex) envSkyTex.dispose(); envSkyTex = rt; scene.environment = rt.texture;
  }
  titanium.envMap = envStudio; // the symbol keeps its studio reflections

  // ---------- post: gentle bloom on lights and highlights, then a cinematic grade
  const composer = new EffectComposer(renderer);
  composer.setPixelRatio(dpr); composer.setSize(innerWidth, innerHeight);
  composer.addPass(new RenderPass(scene, cam));
  const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.32, 0.55, 0.92);
  if (!isMobile) composer.addPass(bloom);
  const grade = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, tint: { value: new THREE.Color(1, 1, 1) }, vig: { value: 0.28 }, sat: { value: 1.06 }, time: { value: 0 }, grain: { value: 0.018 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
    fragmentShader: `uniform sampler2D tDiffuse; uniform vec3 tint; uniform float vig, sat, time, grain; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)) + time) * 43758.5453); }
      void main(){ vec4 c = texture2D(tDiffuse, vUv); vec3 col = c.rgb * tint;
        float l = dot(col, vec3(.2126,.7152,.0722)); col = mix(vec3(l), col, sat);
        vec2 d = vUv - .5; col *= 1. - vig * smoothstep(.25, .85, length(d * vec2(1.15, 1.)));
        col += (h(vUv * 1000.) - .5) * grain * (0.4 + l);
        gl_FragColor = vec4(col, c.a); }` });
  composer.addPass(grade);
  composer.addPass(new OutputPass());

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
  let last = performance.now(), slow = 0, frames = 0, intro = 0, glassKey = '';
  const rootStyle = document.documentElement.style;
  function setGlass(rgb) { const k = rgb.join(','); if (k === glassKey) return; glassKey = k; rootStyle.setProperty('--env', k); rootStyle.setProperty('--shade', rgb.map((v) => Math.round(v * 0.18)).join(',')); }

  function render(now) {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    // scroll inertia: frame-rate independent critically-damped follow, no hijacking
    const k = 1 - Math.exp(-dt * 7.5);
    let step = (T - P) * k;
    // on phones a hard flick can't rush the story: progress moves at most ~1/18 of the journey per second
    if (isMobile) { const cap = dt * 0.055; step = clamp(step, -cap * 1.6, cap); }
    P += step; if (Math.abs(T - P) < 1e-5) P = T;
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

      // light: one environment, revealed rather than switched — night arena → warm interior → day → sunset → dusk
      const E = envAt(t);
      const arena = ss(0.075, 0.2, t) * (1 - ss(TS - 0.002, TS, t));
      arenaSpots.forEach((s) => (s.intensity = 72 * arena));
      stripMat.emissiveIntensity = 1.6 * arena; slitMat.emissiveIntensity = 1.1 * arena + 0.15;
      tennisSpot.intensity = 0;
      hemi.color.copy(E.hs); hemi.groundColor.copy(E.hg); hemi.intensity = E.hemi + 0.55 * arena;
      const el = THREE.MathUtils.degToRad(E.elev), az = THREE.MathUtils.degToRad(E.az);
      const sd = skyU.sunDir.value.set(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)).normalize();
      skyU.top.value.copy(E.top); skyU.hor.value.copy(E.hor); skyU.sunCol.value.copy(E.sunCol); skyU.sunAmt.value = Math.min(1, E.sun / 2.5);
      sky.position.copy(camP);
      sun.color.copy(E.sunCol); sun.intensity = E.sun;
      const snap = (v) => Math.round(v / 4) * 4; // keeps shadow texels stable while the camera moves
      sun.target.position.set(snap(camT.x), 0, snap(camT.z)); sun.position.copy(sun.target.position).addScaledVector(sd, 300);
      const span = clamp(camP.y * 0.9, 45, 260); Object.assign(sun.shadow.camera, { left: -span, right: span, top: span, bottom: -span }); sun.shadow.camera.updateProjectionMatrix();
      const night = 1 - clamp(E.sun / 1.2);
      pools.forEach((m) => (m.material.opacity = m.userData.o * night));
      headMat.emissiveIntensity = 2.5 * night;
      scene.fog.color.copy(E.hor);
      scene.fog.density = (0.012 * Math.exp(-camP.y / 40)) * (1 - 0.85 * (1 - night)) + 0.00025;
      beam.intensity = 260 * intro * (1 - ss(0.09, 0.14, t)); rim.intensity = 18 * intro * (1 - ss(0.09, 0.14, t));
      beam.position.x = -7 + Math.sin(now / 2200) * 6; beam.position.y = 6 + Math.cos(now / 3300) * 1.5;
      titanium.envMapIntensity = 0.15 + 0.6 * intro;
      emblem.rotation.y = Math.sin(now / 4000) * 0.1 + sx * 0.12; emblem.position.y = EMB.y + Math.sin(now / 1300) * 0.03;
      renderer.toneMappingExposure = E.exp * lerp(0.9, 1.0, ss(0.075, 0.2, t));
      grade.uniforms.tint.value.copy(E.tint); grade.uniforms.time.value = (now % 10000) / 1000;
      setGlass(E.glass);
      refreshEnv(t);
      composer.render(dt);
      frames++;
      if (frames === 90 && slow / 90 > 0.024 && dpr > 1) { dpr = 1; renderer.setPixelRatio(1); composer.setPixelRatio(1); renderer.setSize(innerWidth, innerHeight, false); composer.setSize(innerWidth, innerHeight); bloom.enabled = false; }
      if (frames <= 90) slow += dt;

      // aerial hotspots stay pinned to their facilities
      const ha = win(t, 0.6, 0.618, 0.652, 0.664);
      HOT.forEach(([, , pos], i) => {
        proj.copy(pos).project(cam); const el = hsEls[i];
        const vis = ha > 0.01 && proj.z < 1 && Math.abs(proj.x) < 0.95 && Math.abs(proj.y) < 0.9;
        el.style.opacity = vis ? ha : 0; el.style.pointerEvents = vis && ha > 0.6 ? 'auto' : 'none';
        if (vis) el.style.transform = `translate(${((proj.x * 0.5 + 0.5) * innerWidth).toFixed(1)}px, ${((-proj.y * 0.5 + 0.5) * innerHeight).toFixed(1)}px) translate(-50%, -50%)`;
      });
    } else { hsEls.forEach((el) => { el.style.opacity = 0; el.style.pointerEvents = 'none'; }); setGlass(envAt(t).glass); }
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
    renderer.setSize(innerWidth, innerHeight, false); composer.setSize(innerWidth, innerHeight); layoutPhone(); readScroll(); lastMapT = -1;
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
