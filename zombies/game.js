import * as THREE from './vendor/three.module.min.js';
import { Sim, WAVES, TYPES, HEARTS } from './sim.js';
import { Look } from './look.js';
import { EYE } from './track.js';
import { Net } from './net.js';
import { makeZombie, poseZombie, makeBlaster } from './zombie.js';
import { sfx, unlock } from './sound.js';

const $ = id => document.getElementById(id);
const CLIP = 10, RELOAD = 1.1, SHOT_GAP = .16;
const COLORS = [0xffd34a, 0x5fd6e8];
const inClaude = !!window.claude?.use;   // Claude's page frame blocks phone-to-phone links

// ---------- scene ----------
const renderer = new THREE.WebGLRenderer({ canvas: $('view'), alpha: true, antialias: true });
renderer.setPixelRatio(Math.min(2, devicePixelRatio));
// Nothing shows below the floor, so zombies can climb out of it
renderer.clippingPlanes = [new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)];
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, 1, .05, 30);
scene.add(camera);
const sky = new THREE.HemisphereLight(0xffffff, 0x8a7060, 2);
const sun = new THREE.DirectionalLight(0xffffff, 1.8);
sun.position.set(1.5, 4, 2);
scene.add(sky, sun);

const guns = COLORS.map(makeBlaster);
guns.forEach(g => { g.visible = false; camera.add(g); });

const discGeo = new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2);
const softDisc = (() => {
  const c = Object.assign(document.createElement('canvas'), { width: 64, height: 64 }), x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 4, 32, 32, 32);
  g.addColorStop(0, 'rgba(0,0,0,.65)'); g.addColorStop(.6, 'rgba(0,0,0,.35)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
})();
const shadowMat = new THREE.MeshBasicMaterial({ map: softDisc, transparent: true, depthWrite: false });
const holeMat = new THREE.MeshBasicMaterial({ color: 0x1b0d0a });
const rimMat = new THREE.MeshLambertMaterial({ color: 0x7a4a33 });
const rimGeo = new THREE.TorusGeometry(1, .13, 6, 18).rotateX(Math.PI / 2);

// Flying bits: goo and floor crumbs
const BITS = 160;
const bits = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.035), new THREE.MeshLambertMaterial(), BITS);
bits.frustumCulled = false;
const bitState = Array.from({ length: BITS }, () => ({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), size: 1 }));
let nextBit = 0;
for (let i = 0; i < BITS; i++) bits.setColorAt(i, new THREE.Color(1, 1, 1));
scene.add(bits);
const GOO = new THREE.Color(0xa6dc3a), CRUMB = new THREE.Color(0x9a7058);
function burst(at, color, count, speed) {
  for (let i = 0; i < count; i++) {
    const b = bitState[nextBit];
    b.life = .5 + Math.random() * .5;
    b.size = .6 + Math.random() * 1.3;
    b.p.copy(at);
    b.v.set(Math.random() - .5, Math.random() * .9 + .1, Math.random() - .5).multiplyScalar(speed);
    bits.setColorAt(nextBit, color);
    nextBit = (nextBit + 1) % BITS;
  }
  bits.instanceColor.needsUpdate = true;
}
const m4 = new THREE.Matrix4();
function moveBits(dt) {
  bitState.forEach((b, i) => {
    if (b.life > 0) {
      b.life -= dt;
      b.v.y -= 7 * dt;
      b.p.addScaledVector(b.v, dt);
      if (b.p.y < .03) { b.p.y = .03; b.v.set(0, 0, 0); }
    }
    const s = b.life > 0 ? b.size * Math.min(1, b.life * 4) : 0;
    bits.setMatrixAt(i, m4.makeScale(s, s, s).setPosition(b.p));
  });
  bits.instanceMatrix.needsUpdate = true;
}

// Dart trails, one for each player
const trails = COLORS.map(color => {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, 1, 6).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true }));
  m.visible = false;
  scene.add(m);
  return m;
});
function trail(player, from, to) {
  const m = trails[player];
  m.position.copy(from).lerp(to, .5);
  m.lookAt(to);
  m.scale.z = from.distanceTo(to);
  m.material.opacity = .9;
  m.visible = true;
}

// ---------- state ----------
const look = new Look($('cam'), $('feed'));
let sim = null;        // only on player 1's phone
let net = null;
let S = null;          // latest snapshot, on both phones
let me = 0;            // 0 = player 1
let screenName = 'home';
let linedUp = false;   // this phone has marked the start spot
let ammo = CLIP, reloading = 0, cooldown = 0, kick = 0;
let sendIn = 0, wake = null, shownPhase = '', shownCount = 0;
const views = new Map();

function show(name) {
  screenName = name;
  for (const id of ['home', 'lobby', 'end']) $(id).hidden = id !== name;
  $('hud').hidden = name !== 'play';
  $('cam').hidden = name !== 'play' || !look.hasCamera || look.tracked;
  $('feed').style.visibility = name === 'play' && look.tracked ? 'visible' : 'hidden';
  $('dark').hidden = name !== 'play' || look.hasCamera;
  guns.forEach((g, i) => g.visible = name === 'play' && i === me);
}
function say(id, text) { $(id).textContent = text; $(id).hidden = !text; }

function home(text = '') {
  net?.close();
  net = sim = S = null;
  clearViews();
  look.stop();
  wake?.release().catch(() => {});
  wake = null;
  say('homeMsg', text);
  for (const id of ['host', 'solo']) $(id).disabled = false;
  show('home');
  poster();
}

async function begin() {
  net?.close();
  net = null;
  unlock();
  say('homeMsg', 'Allow the camera and motion when your phone asks. The first start can take a moment.');
  for (const id of ['host', 'solo']) $(id).disabled = true;
  await look.start();
  look.tracker.onFrame = step;
  for (const id of ['host', 'solo']) $(id).disabled = false;
  say('homeMsg', '');
  navigator.wakeLock?.request('screen').then(w => { wake = w; }, () => {});
}
function enter() {
  clearViews();
  linedUp = false;
  shownPhase = '';
  ammo = CLIP;
  reloading = 0;
  show('play');
}

async function playSolo() {
  await begin();
  me = 0;
  sim = new Sim(1);
  S = sim.snapshot();
  enter();
}

async function hostGame() {
  await begin();
  me = 0;
  $('code').textContent = '';
  $('qr').replaceChildren();
  say('lobbyMsg', 'Making a game');
  show('lobby');
  net = new Net({
    code(code) {
      $('code').textContent = code;
      const qr = window.qrcode(0, 'M');
      qr.addData(location.href.split('#')[0] + '#join-' + code);
      qr.make();
      $('qr').innerHTML = qr.createSvgTag({ scalable: true, margin: 0 });
      say('lobbyMsg', 'Waiting for player 2');
    },
    up() {
      if (!sim) { sim = new Sim(2); S = sim.snapshot(); enter(); }
      else { sim.players = 2; shout('Player 2 is back', 1.5); }
    },
    down() {
      if (!sim) return;
      sim.players = 1;
      shout('Player 2 dropped out', 2);
    },
    message(m) {
      if (m.t === 'ready') sim.setReady(1);
      else if (m.t === 'shot') {
        partnerShot(m.to);
        if (Number.isInteger(m.id)) sim.hit(1, m.id, m.head === true);
      } else if (m.t === 'pos') sim.move(1, m.x, m.z, m.yaw);
      else if (m.t === 'again') playAgain();
    },
    fail(text) { home(text); },
  });
  net.host();
}

async function joinGame(code) {
  code = code.trim().toUpperCase();
  if (!/^[A-Z]{4}$/.test(code)) return say('homeMsg', 'Type the 4 letters shown on player 1\'s phone.');
  await begin();
  me = 1;
  say('homeMsg', 'Linking to player 1');
  net = new Net({
    up() { shout('', 0); },
    down() { shout('Lost player 1. Linking again', 60); },
    message(m) {
      if (m.t === 'state' && m.s && Array.isArray(m.s.zombies) && Array.isArray(m.s.pos) && WAVES[m.s.wave]) {
        const first = !S;
        S = m.s;
        if (first) { say('homeMsg', ''); enter(); }
      } else if (m.t === 'shot') partnerShot(m.to);
      else if (m.t === 'bye') home('Player 1 ended the game.');
    },
    fail(text) { home(text); },
  });
  net.join(code);
}

function quit() {
  if (me === 0) net?.send({ t: 'bye' });
  // Give the goodbye a moment to leave before the link closes
  const old = net;
  net = null;
  setTimeout(() => old?.close(), 300);
  home();
}
function playAgain() {
  if (me === 1) return net?.send({ t: 'again' });
  if (sim.phase === 'lose') sim.retry();
  else if (sim.phase === 'win') sim = new Sim(sim.players);
}

// ---------- shooting ----------
const from = new THREE.Vector3(), dir = new THREE.Vector3(), spot = new THREE.Vector3(), tmp = new THREE.Vector3();

// Distance along the aim line if it passes within r of the point, otherwise Infinity
function along(point, r) {
  tmp.copy(point).sub(from);
  const d = tmp.dot(dir);
  return d > .1 && tmp.addScaledVector(dir, -d).lengthSq() < r * r ? d : Infinity;
}
function target() {
  camera.getWorldPosition(from);
  camera.getWorldDirection(dir);
  let best = null, near = Infinity;
  for (const view of views.values()) {
    if (view.st === 'die') continue;
    const size = TYPES[view.type].size, ease = .02 * view.root.position.distanceTo(camera.position);   // small aim help at range
    let d = along(view.head.getWorldPosition(spot), .2 * size + ease), head = d < Infinity;
    if (!head) for (let h = .25; h <= 1.3; h += .21) {
      d = Math.min(d, along(spot.set(view.root.position.x, view.root.position.y + h * size, view.root.position.z), .27 * size + ease));
    }
    if (d < near) { near = d; best = { id: view.id, head, d, view }; }
  }
  return best;
}

function fire() {
  if (!S || S.phase !== 'play' || !linedUp || cooldown > 0 || reloading > 0) return;
  cooldown = SHOT_GAP;
  kick = 1;
  ammo--;
  sfx.shot();
  navigator.vibrate?.(25);
  const t = target();
  const to = from.clone().addScaledVector(dir, t ? t.d : 7);
  guns[me].getWorldPosition(tmp);
  trail(me, tmp, to);
  if (t) {
    burst(to, GOO, t.head ? 16 : 8, 2.2);
    t.view.flinch = 1;
    const pan = panOf(t.view);
    if (t.head) sfx.head(pan); else sfx.splat(pan);
    $('cross').classList.remove('hit');
    void $('cross').getBoundingClientRect();
    $('cross').classList.add('hit');
  }
  if (me === 0 && t) sim.hit(0, t.id, t.head);
  net?.send({ t: 'shot', id: t?.id, head: !!t?.head, to: to.toArray() });
  if (ammo <= 0) reload();
}
function reload() {
  if (reloading > 0 || ammo === CLIP) return;
  reloading = RELOAD;
  sfx.reload();
}
function partnerShot(to) {
  if (!Array.isArray(to) || to.length !== 3 || !to.every(Number.isFinite)) return;
  const p = S?.pos?.[1 - me];
  if (!p) return;
  // Until they walk apart, show player 2 on the right of player 1
  tmp.set(p.x + (me === 0 ? .5 : -.5), EYE - .15, p.z);
  trail(1 - me, tmp, spot.fromArray(to));
  sfx.partnerShot();
}

// ---------- zombies on screen ----------
function clearViews() {
  for (const v of views.values()) scene.remove(v.root, v.shadow, v.hole);
  views.clear();
}
function addView(z) {
  const parts = makeZombie(z.type, z.seed), size = TYPES[z.type].size;
  parts.root.scale.setScalar(size);
  const shadow = new THREE.Mesh(discGeo, shadowMat), hole = new THREE.Group();
  hole.add(new THREE.Mesh(discGeo, holeMat), new THREE.Mesh(rimGeo, rimMat));
  hole.children[0].position.y = .006;
  hole.scale.setScalar(.42 * size);
  shadow.scale.setScalar(.55 * size);
  hole.position.set(z.x, .004, z.z);
  scene.add(parts.root, shadow, hole);
  const view = { ...parts, id: z.id, type: z.type, st: '', x: z.x, z: z.z, hp: z.hp, walk: z.seed, reach: 0, flinch: 0, age: 0, shadow, hole, groanIn: Math.random() * 2, turn: 0, turned: false, homeX: z.x, homeZ: z.z };
  views.set(z.id, view);
  return view;
}
function panOf(view) {
  camera.worldToLocal(tmp.copy(view.root.position));
  return Math.max(-1, Math.min(1, tmp.x / (Math.abs(tmp.z) + Math.abs(tmp.x) + .01) * 1.4));
}
function updateViews(dt) {
  const seen = new Set();
  for (const z of S.zombies) {
    if (!TYPES[z.type]) continue;
    seen.add(z.id);
    const v = views.get(z.id) || addView(z), size = TYPES[z.type].size;
    if (z.hp < v.hp) { v.flinch = 1; v.hp = z.hp; }
    if (z.st !== v.st) {
      v.st = z.st;
      v.age = z.t;
      if (z.st === 'rise') burst(tmp.set(z.x, .05, z.z), CRUMB, 14, 2.4);
      if (z.st === 'die') { burst(tmp.set(v.root.position.x, size, v.root.position.z), GOO, 22, 3); sfx.die(panOf(v)); }
    }
    v.age += dt;
    // Ease between network updates; positions and legs both move on every frame
    const k = 1 - Math.exp(-dt * 10);
    const ox = v.x, oz = v.z;
    v.x += (z.x - v.x) * k;
    v.z += (z.z - v.z) * k;
    const moved = Math.hypot(v.x - ox, v.z - oz);
    v.walk += v.st === 'rise' ? dt * 5 : moved * 7.5 / size;
    const biting = v.st === 'bite' ? Math.max(0, Math.sin(Math.min(1, z.t / .9) * Math.PI * .5)) : 0;
    v.reach += (biting - v.reach) * k;
    v.flinch = Math.max(0, v.flinch - dt * 5);

    let y = 0, tip = 0;
    if (v.st === 'rise') y = -1.85 * size * (1 - Math.min(1, v.age / 1.5)) ** 1.6;
    if (v.st === 'die') { tip = Math.min(1, v.age / .45) ** 2 * 1.5; y = -Math.max(0, v.age - .75) * 1.1; }
    v.root.position.set(v.x, y, v.z);
    // Turn towards whichever player it is after
    const prey = S.pos.slice(0, S.players).sort((a, b) => Math.hypot(a.x - v.x, a.z - v.z) - Math.hypot(b.x - v.x, b.z - v.z))[0];
    const want = Math.atan2(prey.x - v.x, prey.z - v.z), off = Math.atan2(Math.sin(want - v.turn), Math.cos(want - v.turn));
    v.turn = v.turned ? v.turn + off * k : want;
    v.turned = true;
    v.root.rotation.set(-tip, v.turn, 0, 'YXZ');
    poseZombie(v, v.walk, v.reach, v.flinch);
    v.shadow.position.set(v.x, .012, v.z);
    v.shadow.visible = v.st !== 'rise' || v.age > .9;
    const open = Math.max(0, Math.min(1, v.age * 5, v.st === 'rise' ? 1 : 1 - v.age * 1.5)) * (v.st === 'rise' || v.st === 'walk' ? 1 : 0);
    v.hole.visible = open > .01;
    v.hole.scale.setScalar(Math.max(.01, .42 * size * open));

    if (v.st !== 'die' && (v.groanIn -= dt) < 0) {
      v.groanIn = 2.5 + Math.random() * 3;
      sfx.groan(panOf(v), 1 - Math.min(1, v.root.position.distanceTo(camera.position) / 5));
    }
  }
  for (const [id, v] of views) if (!seen.has(id)) { scene.remove(v.root, v.shadow, v.hole); views.delete(id); }
}

// ---------- on-screen information ----------
let shoutTimer;
function shout(text, seconds) {
  clearTimeout(shoutTimer);
  const el = $('shout');
  el.textContent = text;
  el.classList.remove('pop');
  void el.offsetWidth;
  if (text) { el.classList.add('pop'); shoutTimer = setTimeout(() => { el.textContent = ''; }, seconds * 1000); }
}
function setText(id, text) { if ($(id).textContent !== text) $(id).textContent = text; }
function pips(id, on, total) {
  const el = $(id);
  if (el.children.length !== total) el.replaceChildren(...Array.from({ length: total }, () => document.createElement('i')));
  [...el.children].forEach((p, i) => p.classList.toggle('off', i >= on));
}

function updateEdges() {
  const sides = { left: [], right: [] }, half = Math.tan(camera.fov * Math.PI / 360) * camera.aspect;
  for (const v of views.values()) {
    if (v.st === 'die') continue;
    camera.worldToLocal(tmp.copy(v.root.position).setY(EYE));
    if (tmp.z < 0 && Math.abs(tmp.x / tmp.z) < half) continue;
    sides[tmp.x < 0 ? 'left' : 'right'].push(Math.hypot(v.x - camera.position.x, v.z - camera.position.z));
  }
  for (const id in sides) {
    $(id).hidden = !sides[id].length;
    setTextOf($(id).querySelector('span'), String(sides[id].length));
    $(id).classList.toggle('near', Math.min(...sides[id]) < 2);
  }
}
function setTextOf(el, text) { if (el.textContent !== text) el.textContent = text; }

let lastHearts = HEARTS;
function updateHud() {
  const two = S.players > 1;
  setText('waveChip', S.phase === 'play' ? `Wave ${S.wave + 1} of 3, ${S.left} left` : `Wave ${S.wave + 1} of 3`);
  pips('hearts', S.hearts, HEARTS);
  $('hearts').ariaLabel = `${S.hearts} of ${HEARTS} lives left`;
  pips('ammo', reloading > 0 ? 0 : ammo, CLIP);
  const mine = S.score[me], theirs = S.score[1 - me];
  setText('team', two ? `You ${mine.k}, partner ${theirs.k}` : `${mine.k} down`);
  if (S.hearts < lastHearts) {
    sfx.bite();
    navigator.vibrate?.(120);
    $('hurt').classList.remove('on');
    void $('hurt').offsetWidth;
    $('hurt').classList.add('on');
  }
  lastHearts = S.hearts;

  // Both phones line up once, at the start spot. After that the players roam the house.
  const running = S.phase === 'aim' || S.phase === 'count' || S.phase === 'play', needAim = running && !linedUp;
  const waiting = S.phase === 'aim' && !needAim;
  $('aim').hidden = !(needAim || waiting);
  if (needAim || waiting) {
    setText('aimTitle', 'Go to your start spot');
    setText('aimText', (look.hasCamera ? '' : 'The camera is off, so you will see a plain dark room. To see your home, allow the camera for this page and reload. ')
      + (look.aims ? '' : 'Drag to look around and tap to fire. ')
      + (two
      ? 'Use the same spot every game. Stand together and both point the cross at the same thing, such as the front door. Hold the phone at chest height and tap Ready. Stay off the stairs and watch your step.'
      : 'Use the same spot every game. Point the cross at the same thing each time, such as the front door. Hold the phone at chest height and tap Ready. Stay off the stairs and watch your step.'));
    setText('ready', waiting ? 'Waiting for your partner' : 'Ready');
    $('ready').disabled = waiting;
  }

  if (S.phase !== shownPhase) {
    shownPhase = S.phase;
    shownCount = 0;
    if (S.phase === 'aim') { linedUp = false; ammo = CLIP; reloading = 0; if (screenName === 'end') enter(); }
    if (S.phase === 'play') { shout('Shoot!', 1); sfx.beep(true); }
    if (S.phase === 'clear') { shout(S.wave < 2 ? 'Wave clear!' : 'Last one down!', 2.8); sfx.win(); }
    if (S.phase === 'win' || S.phase === 'lose') ending();
  }
  if (S.phase === 'count') {
    const n = 3 - Math.floor(S.time);
    if (n > 0 && n !== shownCount) { shownCount = n; shout(String(n), 1); sfx.beep(false); }
  }
}

function ending() {
  const won = S.phase === 'win', two = S.players > 1;
  setText('endTitle', won ? 'House cleared' : 'They got you');
  setText('endText', won ? 'All 3 waves are down. Your home is safe again.' : `You fell in wave ${S.wave + 1} of 3.`);
  const cards = (two ? [me, 1 - me] : [0]).map(i => {
    const card = document.createElement('div'), n = document.createElement('span');
    n.className = 'big';
    n.textContent = S.score[i].k;
    card.append(n, `${two ? (i === me ? 'You' : 'Partner') + ', ' : 'Zombies, '}${S.score[i].h} by headshot`);
    return card;
  });
  $('scores').replaceChildren(...cards);
  setText('again', won ? 'Play again' : `Try wave ${S.wave + 1} again`);
  if (won) sfx.win(); else sfx.lose();
  clearViews();
  show('end');
}

// ---------- the poster on the first screen ----------
function poster() {
  look.light.setRGB(1, 1, 1);
  [['brute', 6, 0, -3.7], ['walker', 9, -.72, -2.9], ['runner', 4, .75, -2.8]].forEach(([type, seed, x, z], i) =>
    addView({ id: -1 - i, type, seed, x, z, hp: 1 }));
}
function drawPoster(time) {
  let i = 0;
  for (const v of views.values()) {
    v.root.position.set(v.homeX, 0, v.homeZ);
    v.root.rotation.set(0, Math.atan2(-v.homeX, -v.homeZ), 0);
    v.shadow.position.set(v.homeX, .012, v.homeZ);
    v.hole.visible = false;
    poseZombie(v, still ? 1 + i : time * 2.2 + i * 2, .15, 0);
    i++;
  }
  camera.position.set(0, 1.35, .35);
  camera.quaternion.identity();
  // Keep the trio in the middle on any screen shape
  camera.fov = innerWidth < innerHeight ? 62 : 44;
}
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- main loop ----------
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  // While tracking runs, it calls step() itself so our picture matches its camera picture
  if (!look.tracked || now - last > 300) step(now);
}
function step(now) {
  const dt = Math.min(.1, (now - last) / 1000);
  last = now;
  const w = innerWidth, h = innerHeight;
  camera.aspect = w / h;

  if (sim) {
    sim.move(0, look.goal.x, look.goal.z, look.facing);
    sim.step(dt);
    S = sim.snapshot();
    if ((sendIn -= dt) <= 0) { sendIn = .08; net?.send({ t: 'state', s: S }); }
  } else if (S && linedUp && (sendIn -= dt) <= 0) {
    sendIn = .12;
    net?.send({ t: 'pos', x: look.goal.x, z: look.goal.z, yaw: look.facing });
  }
  if (S && (screenName === 'play' || screenName === 'end')) updateHud();
  if (screenName === 'play') {
    camera.fov = look.fov(w, h);
    look.apply(camera.quaternion, dt);
    camera.position.copy(look.position);
    camera.updateMatrixWorld();
    updateViews(dt);
    cooldown -= dt;
    if (reloading > 0 && (reloading -= dt) <= 0) ammo = CLIP;
    const aimed = S.phase === 'play' && target();
    $('cross').classList.toggle('on', !!aimed);
    updateEdges();
    kick = Math.max(0, kick - dt * 7);
    const drop = reloading > 0 ? Math.sin((1 - reloading / RELOAD) * Math.PI) * .12 : 0;
    const low = Math.tan(camera.fov * Math.PI / 360) * .42;
    guns[me].position.set(Math.min(.09, low * camera.aspect * .5), -low * .95 - drop, -.52 + kick * .05);
    guns[me].rotation.set(kick * .25 - drop * 3, .06, 0);
  } else if (screenName === 'home') drawPoster(now / 1000);
  for (const t of trails) if (t.visible && (t.material.opacity -= dt * 7) <= 0) t.visible = false;
  moveBits(dt);
  sky.color.copy(look.light);
  sun.color.copy(look.light);
  camera.updateProjectionMatrix();
  if (screenName === 'home' || screenName === 'play') renderer.render(scene, camera);
}
function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  if (look.tracked) look.tracker.resize();
}
addEventListener('resize', resize);
resize();

// ---------- controls ----------
$('host').onclick = hostGame;
$('solo').onclick = playSolo;
$('joinForm').onsubmit = e => { e.preventDefault(); $('joinCode').blur(); joinGame($('joinCode').value); };
$('lobbyBack').onclick = () => home();
$('quit').onclick = quit;
$('endHome').onclick = quit;
$('again').onclick = playAgain;
$('ammo').onclick = reload;
$('ready').onclick = () => {
  look.recenter();
  linedUp = true;
  if (me === 0) sim.setReady(0);
  else net?.send({ t: 'ready' });
};
// The whole screen is the trigger. Without a motion sensor, dragging turns the view instead.
let drag = null;
addEventListener('pointerdown', e => {
  if (screenName !== 'play' || e.target.closest('button,.sheet')) return;
  unlock();
  look.steps.ignore(performance.now(), 180);
  if (look.aims) return fire();
  drag = { x: e.clientX, y: e.clientY, far: 0 };
});
addEventListener('pointermove', e => {
  if (!drag) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  drag = { x: e.clientX, y: e.clientY, far: drag.far + Math.abs(dx) + Math.abs(dy) };
  look.drag(dx, dy);
});
addEventListener('pointerup', () => { if (drag && drag.far < 8) fire(); drag = null; });
addEventListener('pointercancel', () => { drag = null; });
addEventListener('keydown', e => { if (e.code === 'Space' && screenName === 'play' && !e.repeat) { e.preventDefault(); fire(); } });
addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && screenName === 'play') navigator.wakeLock?.request('screen').then(w => { wake = w; }, () => {});
});

if (!inClaude) look.tracker.load();
if (inClaude) {
  $('host').hidden = $('joinForm').hidden = true;
  $('solo').className = 'btn';
}
const invited = location.hash.match(/^#join-([A-Za-z]{4})$/);
if (invited) $('joinCode').value = invited[1].toUpperCase();
poster();
requestAnimationFrame(frame);
