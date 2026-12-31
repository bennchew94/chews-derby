// Plays full random games and checks the rules. Run: node liardice/rules.test.js
const assert = require("assert"), R = require("./rules.js");
const rnd = n => Math.floor(Math.random() * n), sum = a => a.reduce((x, y) => x + y, 0);
const act = (s, i, a) => R.act(s, s.players[i].uid, Object.assign({step:s.step}, a));
function setup(n, opt){
  const s = R.create();
  for(let i = 0; i < n; i++) assert.equal(R.act(s, "p" + i, {do:"join", name:"P" + i}), null);
  (opt || []).forEach(o => R.host(s, {do:o}));
  assert.equal(R.host(s, {do:"start"}), null);
  return s;
}
const deal = (s, hands) => { s.hands = hands; s.total = sum(hands.map(h => h.length)); };

// Raising: more dice of any face, or the same number of a higher face.
{
  const b = {n:3, f:4};
  assert(R.beats(1, 1, null)); assert(R.beats(4, 1, b)); assert(R.beats(3, 5, b));
  assert(!R.beats(3, 4, b)); assert(!R.beats(3, 3, b)); assert(!R.beats(2, 6, b));
  for(let f = 1; f <= 6; f++) for(let n = 1; n < 9; n++) assert.equal(R.beats(n, f, b), n >= R.least(f, b));
}
// Ones count as every face only when they are wild.
assert.equal(R.count([1, 1, 4, 5], 4, true), 3); assert.equal(R.count([1, 1, 4, 5], 4, false), 1); assert.equal(R.count([1, 1, 4, 5], 1, true), 2);
assert(Math.abs(R.chance(1, 2, 1/6) - 11/36) < 1e-9); assert.equal(R.chance(0, 0, 1/3), 1); assert.equal(R.chance(3, 2, 1/3) < 1e-9, true);

// Calling: a true bid costs the caller a life, a false one costs the bidder. The loser starts the next round.
for(const [n, loser] of [[3, 1], [2, 1], [4, 0]]){
  const s = setup(3); deal(s, [[4, 4], [2, 3], [1, 6]]);
  assert(act(s, 0, {do:"liar"}), "nothing to call yet"); assert(act(s, 1, {do:"bid", n:1, f:2}), "not your turn");
  assert.equal(act(s, 0, {do:"bid", n, f:4}), null); assert(act(s, 1, {do:"bid", n, f:4}), "must go higher"); assert(act(s, 1, {do:"bid", n:7, f:2}), "more than all the dice");
  assert.equal(act(s, 1, {do:"liar"}), null);
  assert.deepEqual([s.phase, s.report], ["reveal", {by:1, count:3, loser}]); assert.equal(s.left[loser], 4);
  assert.equal(act(s, 2, {do:"next"}), null); assert.equal(s.turn, loser); assert(s.hands.every(h => h.length === 5), "everyone rolls 5 again");
}
// Someone who loses their last life is out, is skipped, and the player after them starts.
{
  const s = setup(3); deal(s, [[2], [3, 3], [5, 5]]); s.left[0] = 1;
  act(s, 0, {do:"bid", n:4, f:6}); act(s, 1, {do:"liar"}); assert.deepEqual(s.out, [0]);
  act(s, 1, {do:"next"}); assert.equal(s.turn, 1); act(s, 1, {do:"bid", n:1, f:3}); assert.equal(s.turn, 2);
  act(s, 2, {do:"bid", n:1, f:4}); assert.equal(s.turn, 1, "the player who is out is skipped");
}
// Reshuffling: only with five the same or last round's dice, once a round, before your first bid, and on anyone's turn.
{
  const s = setup(3), again = i => act(s, i, {do:"reroll"}), can = i => R.view(s, s.players[i].uid).me.reroll;
  deal(s, [[1, 2, 3, 4, 5], [4, 4, 4, 4, 4], [2, 2, 3, 3, 6]]);
  assert(again(0)); assert.deepEqual([0, 1, 2].map(can), [null, "same", null]);
  const step = s.step; assert.equal(again(1), null); assert.equal(s.step, step); assert.equal(s.hands[1].length, 5);
  assert.deepEqual(R.view(s, "p0").rerolled, [1]);
  s.hands[1] = [6, 6, 6, 6, 6]; assert(again(1), "once a round");
  s.hands[0] = [5, 5, 5, 5, 5]; assert.equal(can(0), "same"); act(s, 0, {do:"bid", n:3, f:5}); assert(again(0), "not after bidding");
  act(s, 1, {do:"liar"}); assert(again(2)); const old = s.hands.map(h => h.slice()); act(s, 0, {do:"next"});
  s.hands[2] = old[2].slice(); assert.equal(can(2), "repeat"); assert.equal(again(2), null);
  s.hands[1] = [1, 2, 2, 3, 4]; assert(again(1)); assert(R.act(s, "stranger", {do:"reroll", step:s.step}));
}
// Junk from a phone must never break the host.
{
  const s = setup(3); act(s, 0, {do:"bid", n:2, f:3}); const before = JSON.stringify(s);
  for(const x of [null, 1, "x", {}, {do:"bid"}, {do:"bid", n:"9", f:3}, {do:"bid", n:3.5, f:3}, {do:"bid", n:NaN, f:3}, {do:"bid", n:3, f:0}, {do:"bid", n:3, f:7}, {do:"bid", n:-1, f:3}, {do:"bid", n:99, f:3}, {do:"next"}, {do:"liar", step:0}])
    for(let i = 0; i < 3; i++) assert(R.act(s, "p" + i, x && typeof x === "object" ? Object.assign({step:s.step}, x) : x));
  assert.equal(JSON.stringify(s), before);
}
// Full games. No phone ever learns anyone else's dice before the call.
const rounds = [], bids = [];
for(let g = 0; g < 3000; g++){
  const n = 2 + g % 9, s = setup(n, [g % 2 && "wild", g % 5 === 0 && "quick"].filter(Boolean)); let guard = 0;
  assert.deepEqual(new Set(s.left), new Set([g % 5 === 0 ? 3 : 5])); assert.equal(s.wild, !(g % 2));
  while(s.phase !== "over"){
    assert(guard++ < 9000); assert(s.left.every(x => x >= 0));
    if(s.phase === "bid"){
      assert(s.left[s.turn] > 0); assert(s.hands.every((h, i) => h.length === (s.left[i] ? 5 : 0))); assert.equal(sum(s.hands.map(h => h.length)), s.total); assert(s.hands.every(h => h.every(d => d >= 1 && d <= 6)));
      if(guard % 7 === 0) for(let i = 0; i < n; i++){
        const v = R.view(s, "p" + i), at = s.players.findIndex(p => p.uid === "p" + i);
        assert.deepEqual(v.me.dice, s.hands[at]); assert(!("hands" in v)); assert(!/"uid"|hands/.test(JSON.stringify(v)));
      }
      assert(!("dice" in (R.view(s, "stranger").me || {}))); assert(!("hands" in R.view(s, "stranger")));
      if(g % 3 === 0) assert.equal(R.host(s, {do:"skip", step:s.step}), null);
      else if(s.bid && Math.random() < .3 || s.bid && s.bid.n === s.total) assert.equal(act(s, s.turn, {do:"liar"}), null);
      else { const f = 1 + rnd(6), k = R.least(f, s.bid); if(k <= s.total) assert.equal(act(s, s.turn, {do:"bid", n:k, f}), null); }
    } else {
      const r = s.report, b = s.bid; assert.equal(r.loser, r.count >= b.n ? r.by : b.p); bids.push(s.log.length);
      assert.equal(act(s, rnd(n), {do:"next"}), null);
    }
  }
  assert.equal(s.left.filter(Boolean).length, 1); assert(s.left[s.winner] > 0); assert.equal(new Set(s.out).size, n - 1);
  if(g % 3 === 0) rounds.push(s.round);
}
// Tutorial mode: one person and computer players can finish a game, and the computers leave afterwards.
let wins = 0;
for(let g = 0; g < 400; g++){
  const s = R.create(); R.act(s, "p0", {do:"join", name:"P0"}); assert(R.host(s, {do:"start"}));
  R.host(s, {do:"guide"}); assert.equal(R.host(s, {do:"start"}), null); assert.equal(s.players.length, 3);
  assert(R.act(s, "px", {do:"claim", i:s.players.findIndex(p => p.uid !== "p0")}), "a computer's seat can't be claimed");
  let guard = 0;
  while(s.phase !== "over"){ assert(guard++ < 9000, "stuck in " + s.phase); if(!R.bot(s)) assert.equal(R.host(s, {do:"skip", step:s.step}), null); }
  if(s.players[s.winner].uid === "p0") wins++;
  R.host(s, {do:"lobby"}); assert.deepEqual(s.players.map(p => p.uid), ["p0"]); assert(s.guide && s.wild);
}
// A player may change their name at any time, but not to someone else's, and nobody new gets in that way.
{
  const s = setup(5), at = s.players.findIndex(p => p.uid === "p1");
  assert.equal(R.act(s, "p1", {do:"join", name:"Mei Ling"}), null); assert.equal(s.players[at].name, "Mei Ling");
  assert(R.act(s, "p1", {do:"join", name:"p2"})); assert(R.act(s, "p1", {do:"join", name:"  "})); assert(R.act(s, "px", {do:"join", name:"New"}));
  assert.equal(s.players[at].name, "Mei Ling"); assert.equal(s.players.length, 5);
}
const avg = a => (sum(a) / a.length).toFixed(1);
console.log("All rules hold. Average rounds:", avg(rounds), "average bids a round:", avg(bids), "tutorial advice wins", (wins / 4).toFixed(0) + "% against 2 computers");
