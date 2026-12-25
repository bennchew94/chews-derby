// The 3D models: zombies and the toy blaster. All meshes share geometry and materials.
import * as THREE from './vendor/three.module.min.js';

const toon = (color, extra) => new THREE.MeshLambertMaterial({ color, ...extra });
const skins = [0x8fbf4d, 0x79ad62, 0xa3b84a].map(c => toon(c));
const shirts = [0x3f6ea8, 0xe0a92e, 0x7a4a8c, 0xd9d2c0].map(c => toon(c));
const pants = [0x3b3340, 0x5a4632, 0x2f4550].map(c => toon(c));
const bruteShirt = toon(0xb23a2a);
const hair = toon(0x2a1c18);
const mouth = toon(0x3a0f12);
const tooth = toon(0xf4ecd0);
const eye = new THREE.MeshBasicMaterial({ color: 0xfff27a });
const pupil = new THREE.MeshBasicMaterial({ color: 0x1a0d0a });

const G = {
  head: new THREE.SphereGeometry(.19, 20, 16),
  jaw: new THREE.SphereGeometry(.13, 16, 10),
  eye: new THREE.SphereGeometry(.052, 12, 10),
  pupil: new THREE.SphereGeometry(.02, 8, 8),
  torso: new THREE.CapsuleGeometry(.2, .32, 6, 14),
  arm: new THREE.CapsuleGeometry(.055, .24, 4, 10),
  hand: new THREE.SphereGeometry(.075, 10, 8),
  leg: new THREE.CapsuleGeometry(.08, .26, 4, 10),
  shoe: new THREE.SphereGeometry(.1, 10, 8),
  box: new THREE.BoxGeometry(1, 1, 1),
  cone: new THREE.ConeGeometry(.05, .13, 6),
  tube: new THREE.CylinderGeometry(1, 1, 1, 16),
};

function add(parent, geo, mat, x = 0, y = 0, z = 0, sx = 1, sy = sx, sz = sx) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  parent.add(m);
  return m;
}
function joint(parent, x, y, z) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}
const pick = (list, n) => list[n % list.length];

// Faces +Z, feet at y = 0, about 1.7 m tall at scale 1.
export function makeZombie(type, seed) {
  const root = new THREE.Group();
  const skin = pick(skins, seed), shirt = type === 'brute' ? bruteShirt : pick(shirts, seed >> 2), trouser = pick(pants, seed >> 1);
  const wide = type === 'brute' ? 1.45 : type === 'runner' ? .85 : 1;

  const hips = joint(root, 0, .78, 0);
  const spine = joint(hips, 0, 0, 0);
  add(spine, G.torso, shirt, 0, .32, 0, wide, 1, wide * .85);
  add(spine, G.torso, trouser, 0, .06, 0, wide * .94, .45, wide * .82);
  // Torn shirt hem and a bare patch of belly
  for (let i = 0; i < 5; i++) add(spine, G.cone, shirt, (i - 2) * .075 * wide, .08, .13 * wide, 1, 1, .6).rotation.x = Math.PI;
  add(spine, G.hand, skin, .07 * wide, .24, .135 * wide, 1, 1.2, .5);

  const head = joint(spine, 0, .72, .05);
  add(head, G.head, skin, 0, .04, 0, 1, 1.12, 1);
  add(head, G.jaw, skin, 0, -.1, .06);
  add(head, G.jaw, mouth, 0, -.075, .1, .72, .5, .75);
  for (const x of [-.045, .01, .055]) add(head, G.cone, tooth, x, -.045, .18, .4, .4, .4).rotation.x = Math.PI;
  const big = seed % 2 ? 1 : -1;
  add(head, G.eye, eye, .075 * big, .06, .155, 1.25);
  add(head, G.eye, eye, -.075 * big, .05, .16, .85);
  add(head, G.pupil, pupil, .078 * big, .055, .218);
  add(head, G.pupil, pupil, -.07 * big, .05, .203);
  add(head, G.hand, skin, .19, .02, 0, .7, .9, .5);
  add(head, G.hand, skin, -.19, .02, 0, .7, .9, .5);
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * 6.28 + seed, tuft = add(head, G.cone, hair, Math.cos(a) * .09, .23, Math.sin(a) * .09 - .03, 1.2, 1.1, 1.2);
    tuft.rotation.set(Math.sin(a) * .8, 0, -Math.cos(a) * .8);
  }

  const arms = [-1, 1].map(s => {
    const shoulder = joint(spine, s * .24 * wide, .52, 0);
    add(shoulder, G.arm, shirt, 0, -.12, 0, 1.25 * wide, .8, 1.25 * wide);
    const elbow = joint(shoulder, 0, -.28, 0);
    add(elbow, G.arm, skin, 0, -.12, 0, wide, 1, wide);
    add(elbow, G.hand, skin, 0, -.32, 0, wide, 1.1, wide * .7);
    return { shoulder, elbow };
  });
  const legs = [-1, 1].map(s => {
    const hip = joint(hips, s * .1 * wide, 0, 0);
    add(hip, G.leg, trouser, 0, -.18, 0, wide);
    const knee = joint(hip, 0, -.36, 0);
    add(knee, G.leg, s === big ? skin : trouser, 0, -.17, 0, wide * .85, .9, wide * .85);
    add(knee, G.shoe, hair, 0, -.36, .05, wide, .6, 1.4 * wide);
    return { hip, knee };
  });
  return { root, hips, spine, head, arms, legs };
}

// t: walk phase, reach: 0 shambling to 1 biting
export function poseZombie(z, t, reach, flinch) {
  const s = Math.sin(t);
  z.legs[0].hip.rotation.x = s * .5;
  z.legs[1].hip.rotation.x = -s * .5;
  z.legs[0].knee.rotation.x = Math.max(0, -Math.cos(t)) * .8;
  z.legs[1].knee.rotation.x = Math.max(0, Math.cos(t)) * .8;
  z.hips.position.y = .78 - Math.abs(s) * .035;
  z.spine.rotation.set(.16 + reach * .2 - flinch * .6, s * .1, s * .08);
  z.head.rotation.set(-.12 - flinch * .5, -s * .1, .18 + Math.sin(t * .5) * .14);
  z.arms[0].shoulder.rotation.x = -1.35 + s * .12 - reach * .45;
  z.arms[1].shoulder.rotation.x = -1.1 - s * .16 - reach * .6;
  z.arms[0].elbow.rotation.x = z.arms[1].elbow.rotation.x = -.25 + reach * .2;
}

// Toy blaster, pointing down -Z
export function makeBlaster(accent) {
  const g = new THREE.Group(), body = toon(0xe8562f), trim = toon(accent), dark = toon(0x33211c);
  add(g, G.box, body, 0, 0, 0, .05, .06, .2);
  add(g, G.box, trim, 0, .038, -.01, .026, .018, .16);
  add(g, G.box, dark, 0, -.07, .06, .036, .1, .045).rotation.x = .3;
  add(g, G.box, trim, 0, -.055, -.05, .034, .06, .05);
  add(g, G.tube, dark, 0, .006, -.14, .018, .09, .018).rotation.x = Math.PI / 2;
  add(g, G.tube, trim, 0, .006, -.19, .025, .025, .025).rotation.x = Math.PI / 2;
  return g;
}
