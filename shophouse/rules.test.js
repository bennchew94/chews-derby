// Plays full random games and checks the rules. Run: node shophouse/rules.test.js
const assert = require("assert"), R = require("./rules.js");
const rnd = n => Math.floor(Math.random() * n), pick = a => a[rnd(a.length)], sum = a => a.reduce((x, y) => x + y, 0);
const act = (s, i, a) => R.act(s, s.players[i].uid, Object.assign({step:s.step}, a));
function setup(n){
  const s = R.create();
  for(let i = 0; i < n; i++) assert.equal(R.act(s, "p" + i, {do:"join", name:"P" + i}), null);
  assert.equal(R.host(s, {do:"start"}), null);
  return s;
}
function total(s){
  return s.bag.length + s.used.length + sum(s.crates.map(c => c.length)) + sum(s.table) +
    sum(s.b.map(b => sum(b.rows.map(r => r.n)) + sum(b.floor.flat()) + b.broken.filter(x => x !== "cat").length));
}

// The pattern has every tile once in each row and column, and the two lookups agree.
for(let r = 0; r < 5; r++){
  assert.equal(new Set([0,1,2,3,4].map(c => R.colOf(r, c))).size, 5);
  assert.equal(new Set([0,1,2,3,4].map(k => R.tileAt(k, r))).size, 5);
  for(let c = 0; c < 5; c++) assert.equal(R.tileAt(r, R.colOf(r, c)), c);
}
// Scoring a tile: alone 1, in a line the length of the line, in two lines both.
{
  const f = [0,1,2,3,4].map(() => [0,0,0,0,0]);
  f[2][2] = 1; assert.equal(R.gain(f, 2, 2), 1);
  f[2][1] = 1; assert.equal(R.gain(f, 2, 2), 2); f[2][4] = 1; assert.equal(R.gain(f, 2, 2), 2);
  f[2][3] = 1; assert.equal(R.gain(f, 2, 2), 4); f[1][2] = f[3][2] = 1; assert.equal(R.gain(f, 2, 2), 4 + 3);
  assert.equal(R.lossOf([0, 0, 0]), 4); assert.equal(R.lossOf(Array(9).fill(0)), 12);
  const b = {floor:f.map(() => [1,1,1,1,1])}; assert.deepEqual(R.bonus(b), {rows:5, cols:5, sets:5, total:5 * 19});
}
// Taking tiles: the rest go to the table, extras break, and the first to the table gets the cat.
{
  const s = setup(2), other = 1 - s.turn; assert.equal(s.crates.length, 5);
  s.crates[0] = [1, 1, 1, 3];
  assert(act(s, other, {do:"take", from:0, c:1, row:1})); assert(act(s, 0, {do:"take", from:0, c:2, row:1})); assert(act(s, 0, {do:"take", from:R.TABLE, c:1, row:1}));
  assert.equal(act(s, 0, {do:"take", from:0, c:1, row:1}), null);
  assert.deepEqual([s.b[0].rows[1], s.b[0].broken, s.table], [{c:1, n:2}, [1], [0,0,0,1,0]]);
  assert.equal(act(s, 1, {do:"take", from:R.TABLE, c:3, row:0}), null); assert.deepEqual(s.b[1].broken, ["cat"]); assert.equal(s.first, 1);
  s.b[0].floor[3][R.colOf(3, 0)] = 1; s.crates[1] = [0, 0, 2, 2];
  assert(act(s, 0, {do:"take", from:1, c:0, row:3}), "already on that floor row"); assert(act(s, 0, {do:"take", from:1, c:0, row:1}), "row is full of something else");
}
// Junk from a phone must never break the host.
{
  const s = setup(3), before = JSON.stringify(s);
  for(const x of [null, 1, "x", {}, {do:"take"}, {do:"take", from:"0", c:0, row:0}, {do:"take", from:-2, c:0, row:0}, {do:"take", from:0, c:9, row:0}, {do:"take", from:0, c:0, row:7}, {do:"take", from:"__proto__", c:0, row:0}, {do:"next"}])
    for(let i = 0; i < 3; i++) assert(R.act(s, "p" + i, x && typeof x === "object" ? Object.assign({step:s.step}, x) : x));
  assert.equal(JSON.stringify(s), before);
}
const rounds = [], scores = [];
for(let g = 0; g < 3000; g++){
  const n = 2 + g % 5, s = setup(n), tiles = n > 4 ? 200 : 100; let guard = 0;
  while(s.phase !== "over"){
    assert(guard++ < 5000);
    if(s.phase === "laid"){ s.b.forEach((b, i) => assert.equal(b.score, Math.max(0, s.report[i].before + s.report[i].won - s.report[i].lost))); assert.equal(act(s, 0, {do:"next"}), null); }
    else if(g % 3 === 0) assert.equal(R.host(s, {do:"skip", step:s.step}), null);
    else { const all = R.moves(s, s.turn), m = all.filter(m => m.row >= 0); assert.equal(act(s, s.turn, pick(m.length ? m : all)), null); }
    if(guard % 5 === 0 || s.phase === "over") assert.equal(total(s), tiles, "tiles must never appear or vanish");
  }
  assert(s.winners.length >= 1); assert(!/"uid"|"bag"/.test(JSON.stringify(R.view(s, "p0"))));
  s.b.forEach((b, i) => assert(b.score <= s.b[s.winners[0]].score));
  if(g % 3 === 0){ rounds.push(s.round); scores.push(s.b[s.winners[0]].score); }
}
const avg = a => (sum(a) / a.length).toFixed(1);
// Tutorial mode: one person and computer players can finish a game, and the computers leave afterwards.
for(let g = 0; g < 200; g++){
  const s = R.create(); R.act(s, "p0", {do:"join", name:"P0"}); assert(R.host(s, {do:"start"}));
  R.host(s, {do:"guide"}); assert.equal(R.host(s, {do:"start"}), null); assert.equal(s.players.length, 3);
  let guard = 0; const me = () => s.players.findIndex(p => p.uid === "p0");
  while(s.phase !== "over"){ assert(guard++ < 20000, "stuck in " + s.phase); if(!R.bot(s)) assert.equal(R.host(s, {do:"skip", step:s.step}), null); }
  R.host(s, {do:"lobby"}); assert.deepEqual(s.players.map(p => p.uid), ["p0"]);
}
console.log("All rules hold. Average rounds:", avg(rounds), "average winning score:", avg(scores));

// A player may change their name at any time, but not to someone else's, and nobody new gets in that way.
{
  const s = R.create(); for(let i = 0; i < 5; i++) R.act(s, "p" + i, {do:"join", name:"P" + i});
  assert.equal(R.act(s, "p1", {do:"join", name:"Mei"}), null); assert.equal(R.host(s, {do:"start"}), null);
  const at = s.players.findIndex(p => p.uid === "p1"), before = s.players.length;
  assert.equal(R.act(s, "p1", {do:"join", name:"Mei Ling"}), null); assert.equal(s.players[at].name, "Mei Ling");
  assert(R.act(s, "p1", {do:"join", name:"p2"})); assert(R.act(s, "p1", {do:"join", name:"  "})); assert(R.act(s, "px", {do:"join", name:"New"}));
  assert.equal(s.players[at].name, "Mei Ling"); assert.equal(s.players.length, before);
}
