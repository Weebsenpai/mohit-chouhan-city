import './style.css';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import gsap from 'gsap';
import { SplitText } from 'gsap/SplitText';
import { ScrambleTextPlugin } from 'gsap/ScrambleTextPlugin';
import { buildCity } from './city.js';
import { pickFestival, createFestival } from './festivals/index.js';

gsap.registerPlugin(SplitText, ScrambleTextPlugin);
// slow machines and background tabs drop frames; let tweens keep real time instead of slowing down
gsap.ticker.lagSmoothing(0);

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const html = document.documentElement;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const isSmall = () => innerWidth <= 760;
const lerp = (a, b, t) => a + (b - a) * t;

// ---------------------------------------------------------------- renderer (optional)
const canvas = $('#gl');
let renderer = null;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
} catch (err) {
  html.classList.add('no-gl');
}
const gl = !!renderer;

let scene, camera, controls, city;
let fest = null, festDef = null; // the current festival's decorations, if any
if (gl) {
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 0.95;
  scene = new THREE.Scene();
  city = buildCity();
  scene.add(city.root);
  // decorate for the festival that is on today (?festival=christmas forces one, ?festival=off removes it)
  festDef = pickFestival(new Date(), new URLSearchParams(location.search).get('festival'));
  if (festDef) fest = createFestival(city, festDef);
  camera = new THREE.PerspectiveCamera(30, 1, 0.5, 400);
  controls = new OrbitControls(camera, canvas);
  Object.assign(controls, {
    enableDamping: true, dampingFactor: 0.07, enablePan: false, zoomSpeed: 0.8, rotateSpeed: 0.7,
    minDistance: 9, minPolarAngle: 0.45, maxPolarAngle: 1.3, autoRotate: !reduce, autoRotateSpeed: 0.45
  });
}

// ---------------------------------------------------------------- content from the hidden store
const articles = $$('#store [data-panel]');
const order = articles.map((a, i) => ({ id: a.dataset.panel, label: a.dataset.label, kicker: a.dataset.kicker, num: String(i + 1).padStart(2, '0'), node: a }));
const byId = Object.fromEntries(order.map((o) => [o.id, o]));
const cityOf = (id) => (city ? city.buildings.find((b) => b.id === id) : null);

// ---------------------------------------------------------------- camera poses and screen offset
const OV_TARGET = new THREE.Vector3(0, 1.2, 0);
const dirO = new THREE.Vector3(1, 0.85, 1).normalize();
const dirF = new THREE.Vector3(0.58, 0.5, 0.64).normalize();
const overviewDist = () => Math.max(68, 24 / (0.536 * (innerWidth / innerHeight)));
const view = { x: 0, y: 0 };
let activeId = null;
let hoveredId = null;

function viewFor(open) {
  const W = innerWidth, H = innerHeight;
  if (isSmall()) return { x: 0, y: open ? H * 0.275 : -H * 0.1 };
  return { x: open ? Math.min(520, W * 0.42) / 2 : -W * 0.15, y: 0 };
}
function applyView() {
  if (!gl) return;
  const W = innerWidth, H = innerHeight;
  camera.aspect = W / H;
  camera.setViewOffset(W, H, view.x, view.y, W, H);
  camera.updateProjectionMatrix();
}
function setView(open, animate = true) {
  const to = viewFor(open);
  gsap.killTweensOf(view);
  if (!animate || reduce) { Object.assign(view, to); applyView(); return; }
  gsap.to(view, { ...to, duration: 1.2, ease: 'power3.inOut', onUpdate: applyView });
}

let flight = null;
function fly(toTarget, toOffset, dur = 1.4) {
  if (!gl) return;
  flight?.kill();
  const from = new THREE.Spherical().setFromVector3(new THREE.Vector3().subVectors(camera.position, controls.target));
  const to = new THREE.Spherical().setFromVector3(toOffset);
  let dTheta = to.theta - from.theta;
  dTheta = Math.atan2(Math.sin(dTheta), Math.cos(dTheta));
  const t0 = controls.target.clone();
  const sph = new THREE.Spherical();
  const apply = (p) => {
    sph.set(lerp(from.radius, to.radius, p) * (1 + 0.18 * Math.sin(Math.PI * p)), lerp(from.phi, to.phi, p), from.theta + dTheta * p);
    controls.target.lerpVectors(t0, toTarget, p);
    camera.position.setFromSpherical(sph).add(controls.target);
  };
  if (reduce || !dur) { apply(1); return; }
  const o = { p: 0 };
  flight = gsap.to(o, { p: 1, duration: dur, ease: 'power3.inOut', onUpdate: () => apply(o.p) });
}
const flyOverview = (dur) => fly(OV_TARGET, dirO.clone().multiplyScalar(overviewDist()), dur);
const flyTo = (b, dur) => fly(b.focus, dirF.clone().multiplyScalar(b.dist * (isSmall() ? 3.1 : 2.2)), dur);

function stopAuto() { if (gl) controls.autoRotate = false; }
if (gl) {
  controls.addEventListener('start', () => { flight?.kill(); stopAuto(); });
  controls.maxDistance = overviewDist() * 1.3;
  camera.position.copy(dirO).multiplyScalar(overviewDist()).add(OV_TARGET);
  controls.target.copy(OV_TARGET);
  Object.assign(view, viewFor(false));
}

// ---------------------------------------------------------------- directory bar and pins
const dir = $('#dir');
const pinsBox = $('#pins');
const dirBtns = {}, pins = {};
order.forEach((o) => {
  const b = document.createElement('button');
  b.type = 'button'; b.dataset.id = o.id;
  b.innerHTML = `<span class="n">${o.num}</span>${o.label}`;
  dir.append(b); dirBtns[o.id] = b;

  const p = document.createElement('button');
  p.type = 'button'; p.className = 'pin'; p.tabIndex = -1; p.dataset.id = o.id;
  p.innerHTML = `<span class="n">${o.num}</span><span class="t">${o.label}</span>`;
  pinsBox.append(p); pins[o.id] = p;
});
if (!gl) pinsBox.hidden = true;

function refreshHighlight() {
  order.forEach((o) => {
    const hot = o.id === hoveredId;
    const on = hot || o.id === activeId;
    const b = cityOf(o.id);
    if (b) b.target = on ? 1 : 0;
    dirBtns[o.id].classList.toggle('is-hot', hot);
    dirBtns[o.id].setAttribute('aria-current', o.id === activeId ? 'true' : 'false');
    pins[o.id].classList.toggle('is-hot', hot);
    pins[o.id].classList.toggle('is-active', o.id === activeId);
  });
}
function hover(id) {
  if (hoveredId === id) return;
  hoveredId = id;
  if (gl) canvas.style.cursor = id ? 'pointer' : '';
  refreshHighlight();
}
dir.addEventListener('pointerover', (e) => { const b = e.target.closest('button'); if (b) hover(b.dataset.id); });
dir.addEventListener('pointerleave', () => hover(null));
dir.addEventListener('focusin', (e) => { const b = e.target.closest('button'); if (b) hover(b.dataset.id); });
dir.addEventListener('focusout', () => hover(null));
dir.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) openPanel(b.dataset.id, b); });
pinsBox.addEventListener('pointerover', (e) => { const b = e.target.closest('.pin'); if (b) hover(b.dataset.id); });
pinsBox.addEventListener('pointerleave', () => hover(null));
pinsBox.addEventListener('click', (e) => { const b = e.target.closest('.pin'); if (b) openPanel(b.dataset.id, b); });

const v3 = new THREE.Vector3();
let W = innerWidth, H = innerHeight;
function placePins() {
  order.forEach((o) => {
    const b = cityOf(o.id);
    const el = pins[o.id];
    v3.copy(b.anchor); v3.y += b.group.position.y; v3.project(camera);
    if (v3.z > 1) { el.style.visibility = 'hidden'; return; }
    el.style.visibility = '';
    el.style.transform = `translate3d(${(v3.x * 0.5 + 0.5) * W - 14}px, ${(-v3.y * 0.5 + 0.5) * H - 14}px, 0)`;
  });
}

// ---------------------------------------------------------------- picking in the 3D view
const pickables = [];
if (gl) {
  city.buildings.forEach((b) => b.group.traverse((o) => {
    if (o.isMesh && !(o.material && o.material.isMeshBasicMaterial)) pickables.push(o);
  }));
}
const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
function pickAt(e) {
  const r = canvas.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObjects(pickables, false)[0];
  if (!hit) return null;
  let o = hit.object;
  while (o && !o.userData.bid) o = o.parent;
  return o ? o.userData.bid : null;
}
if (gl) {
  let down = null;
  canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
  canvas.addEventListener('pointerup', (e) => {
    if (!down) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    const quick = performance.now() - down.t < 500;
    down = null;
    if (moved < 6 && quick) { const id = pickAt(e); if (id) openPanel(id); }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || e.buttons) return;
    hover(pickAt(e));
  });
  canvas.addEventListener('pointerleave', () => hover(null));
}

// ---------------------------------------------------------------- side panel
const panel = $('#panel');
const body = $('#panelBody');
const kicker = $('#kicker');
let returnFocus = null;

function fillPanel(id) {
  const o = byId[id];
  body.innerHTML = o.node.innerHTML;
  kicker.innerHTML = `<b>${o.num}</b>${o.kicker}`;
  body.scrollTop = 0;
}
function animateIn(wasOpen) {
  if (reduce) return;
  gsap.fromTo(body.children, { y: 18, opacity: 0 }, { y: 0, opacity: 1, duration: 0.7, stagger: 0.06, ease: 'power3.out', delay: wasOpen ? 0.25 : 0.35, clearProps: 'transform,opacity' });
  if (!wasOpen) gsap.fromTo(panel, { x: isSmall() ? 0 : 36, y: isSmall() ? 60 : 0, opacity: 0 }, { x: 0, y: 0, opacity: 1, duration: 0.7, ease: 'power3.out', clearProps: 'transform,opacity' });
}
function openPanel(id, fromEl, instant = false) {
  if (!byId[id]) return;
  const wasOpen = activeId !== null;
  if (!wasOpen) returnFocus = fromEl || document.activeElement;
  activeId = id;
  fillPanel(id);
  panel.hidden = false;
  html.dataset.open = id;
  stopAuto();
  refreshHighlight();
  if (gl) { flyTo(cityOf(id), instant ? 0 : 1.4); setView(true, !instant); }
  if (!instant) animateIn(wasOpen);
  history.replaceState(null, '', '#' + id);
  body.focus({ preventScroll: true });
}
function closePanel() {
  if (activeId === null) return;
  activeId = null;
  panel.hidden = true;
  delete html.dataset.open;
  refreshHighlight();
  if (gl) { flyOverview(1.4); setView(false); }
  history.replaceState(null, '', location.pathname + location.search);
  if (returnFocus && returnFocus.focus) returnFocus.focus({ preventScroll: true });
  returnFocus = null;
  hover(null);
}
function step(d) {
  const i = order.findIndex((o) => o.id === activeId);
  openPanel(order[(i + d + order.length) % order.length].id);
}
$('#prev').addEventListener('click', () => step(-1));
$('#next').addEventListener('click', () => step(1));
$('#close').addEventListener('click', closePanel);
document.addEventListener('keydown', (e) => {
  if (activeId === null) return;
  if (e.key === 'Escape') closePanel();
  else if (e.key === 'ArrowRight' && !e.target.closest('input, textarea')) step(1);
  else if (e.key === 'ArrowLeft' && !e.target.closest('input, textarea')) step(-1);
});
// any element with data-open="id" (hero button, in-panel links) opens that building
document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-open]');
  if (t) openPanel(t.dataset.open, t);
});
addEventListener('hashchange', () => {
  const id = location.hash.slice(1);
  if (byId[id] && id !== activeId) openPanel(id);
  else if (!id) closePanel();
});

// ---------------------------------------------------------------- day / night
const toggle = $('#theme');
const night = { v: 0 };
const metaTheme = $('meta[name="theme-color"]');
function setTheme(t, animate) {
  html.dataset.theme = t;
  try { localStorage.setItem('theme', t); } catch (err) { /* private mode */ }
  const dark = t === 'dark';
  toggle.setAttribute('aria-pressed', String(dark));
  toggle.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
  if (metaTheme) metaTheme.content = dark ? '#121211' : '#f3f3f1';
  gsap.killTweensOf(night);
  if (!gl) return;
  if (!animate || reduce) { night.v = dark ? 1 : 0; applyNight(); return; }
  gsap.to(night, { v: dark ? 1 : 0, duration: 0.9, ease: 'power2.inOut', onUpdate: applyNight });
}
function applyNight() { city.setNight(night.v); fest?.setNight(night.v); }
toggle.addEventListener('click', () => setTheme(html.dataset.theme === 'dark' ? 'light' : 'dark', true));
setTheme(html.dataset.theme === 'dark' ? 'dark' : 'light', false);

// ---------------------------------------------------------------- festival decorations on / off
const festBtn = $('#fest');
if (fest) {
  let on = true;
  try { on = localStorage.getItem('festive') !== 'off'; } catch (err) { /* private mode */ }
  const setFest = (v) => {
    on = v;
    fest.setEnabled(v);
    festBtn.setAttribute('aria-pressed', String(v));
    festBtn.title = v ? 'Turn the decorations off' : 'Turn the decorations on';
    try { localStorage.setItem('festive', v ? 'on' : 'off'); } catch (err) { /* private mode */ }
  };
  $('#festLabel').textContent = festDef.greeting;
  festBtn.hidden = false;
  festBtn.addEventListener('click', () => setFest(!on));
  setFest(on);
  fest.setNight(night.v);
}

// ---------------------------------------------------------------- resize + loop
function resize() {
  W = innerWidth; H = innerHeight;
  if (!gl) return;
  renderer.setSize(W, H, false);
  controls.maxDistance = overviewDist() * 1.3;
  if (activeId === null) Object.assign(view, viewFor(false)); else Object.assign(view, viewFor(true));
  applyView();
}
addEventListener('resize', resize);
resize();
if (gl) {
  const timer = new THREE.Timer();
  const frame = (now) => {
    timer.update(now);
    const dt = Math.min(timer.getDelta(), 0.05);
    const elapsed = reduce ? 0 : timer.getElapsed();
    city.update(elapsed, dt, camera);
    fest?.update(elapsed, dt, camera);
    controls.update();
    renderer.render(scene, camera);
    placePins();
    requestAnimationFrame(frame);
  };
  if (!reduce) city.buildings.forEach((b) => { b.group.scale.y = 0.001; });
  frame();
}

// ---------------------------------------------------------------- intro
function intro() {
  html.classList.add('is-ready');
  if (!reduce) {
    if (gl) gsap.to(city.buildings.map((b) => b.group.scale), { y: 1, duration: 1.6, stagger: 0.11, ease: 'expo.out', delay: 0.15 });
    const split = SplitText.create('.hero h1 .ln', { type: 'chars' });
    gsap.from(split.chars, { yPercent: 110, duration: 1, stagger: 0.03, ease: 'expo.out', delay: 0.2 });
    gsap.from('.eyebrow, .role, .blurb, .cta, .bar, .dir, .pin', { y: 14, opacity: 0, duration: 0.9, stagger: 0.07, ease: 'power3.out', delay: 0.5, clearProps: 'transform,opacity' });
    gsap.to('.role .sc', { duration: 1.3, delay: 0.55, scrambleText: { text: 'Software Engineer - I', chars: 'upperCase', speed: 0.7 } });
  }
  const id = location.hash.slice(1);
  if (byId[id]) openPanel(id, null, true);
}
const fontsReady = document.fonts ? Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 700))]) : Promise.resolve();
fontsReady.then(intro);
