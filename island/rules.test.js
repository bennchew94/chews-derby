// Plays full random games and checks the rules. Run: node island/rules.test.js
const assert = require("assert"), R = require("./rules.js");
const rnd = n => Math.floor(Math.random() * n), pick = a => a[rnd(a.length)], sum = a => a.reduce((x, y) => x + y, 0);
const hand = (...a) => a;

function setup(n, goal){
  const s = R.create();
  for(let i = 0; i < n; i++) assert.equal(R.act(s, "p" + i, {do:"join", name:"P" + i}), null);
  if(goal) R.host(s, {do:"goal", n:goal});
  assert.equal(R.host(s, {do:"start"}), null);
  return s;
}
const act = (s, i, a) => R.act(s, s.players[i].uid, Object.assign({step:s.step, turn:s.turnNo}, a));
const ok = (s, i, a) => assert.equal(act(s, i, a), null, JSON.stringify(a));
const no = (s, i, a) => { const b = JSON.stringify(s); assert(act(s, i, a), "should be refused: " + JSON.stringify(a)); assert.equal(JSON.stringify(s), b, "a refused action changed the game"); };
const placeAll = s => { while(s.phase === "setup") R.host(s, {do:"skip", step:s.step}); };
// Gives a player exact resources, taking them from (or returning them to) the bank.
const give = (s, i, res) => res.forEach((x, r) => { s.bank[r] += s.d[i].res[r] - x; s.d[i].res[r] = x; });

function check(s){
  const c = R.SETS[s.size], g = R.map(s.size);
  for(let r = 0; r < 5; r++){
    assert(s.bank[r] >= 0); s.d.forEach(d => assert(d.res[r] >= 0));
    assert.equal(s.bank[r] + sum(s.d.map(d => d.res[r])), c.bank, "resources must never appear or vanish");
  }
  for(const v in s.homes) for(const u of g.verts[v].n) assert(!s.homes[u], "homes must be 2 apart");
  s.players.forEach((p, i) => {
    assert(Object.values(s.roads).filter(x => x === i).length <= 15);
    const h = Object.values(s.homes).filter(x => x.p === i);
    assert(h.filter(x => !x.town).length <= 5 && h.filter(x => x.town).length <= 4);
  });
  // Nobody's screen may contain another player's hand, cards or the deck order.
  s.players.concat({uid:null}).forEach((p, i) => {
    const v = R.view(s, p.uid), j = JSON.stringify(v);
    assert(!/"uid"|"d":/.test(j)); assert.equal(typeof v.deck, "number");
    v.players.forEach(q => assert.deepEqual(Object.keys(q).filter(k => !/^(name|bot|online|hand|cards|rangers|road|points|feasts)$/.test(k)), []));
    if(p.uid) assert.deepEqual(v.me.res, s.d[i].res); else assert.equal(v.me, null);
  });
}

// ---------- the map ----------
for(const [size, h, v, e] of [["small", 19, 54, 72], ["large", 30, 80, 109]]){
  const g = R.map(size);
  assert.deepEqual([g.hexes.length, g.verts.length, g.edges.length], [h, v, e]);
  for(let k = 0; k < 300; k++){
    const s = setup(size === "small" ? 4 : 6), used = s.board.jetties.flatMap(j => [g.edges[j.e].a, g.edges[j.e].b]);
    assert.equal(new Set(used).size, used.length, "jetties must not share a corner");
    assert.equal(s.board.hexes[s.board.monkey].r, R.JUNGLE);
    g.edges.forEach(e => assert(!(e.h.length === 2 && e.h.every(x => [6, 8].includes(s.board.hexes[x].n)))));
  }
}

// ---------- setup goes there and back, and the second house pays out ----------
{
  const s = setup(3), order = [];
  while(s.phase === "setup"){ order.push(s.turn); R.host(s, {do:"skip", step:s.step}); }
  assert.deepEqual(order, [0,0,1,1,2,2,2,2,1,1,0,0]);
  s.d.forEach(d => assert(sum(d.res) >= 1 && sum(d.res) <= 3));
  assert.equal(s.phase, "roll"); assert.equal(s.turn, 0); check(s);
  no(s, 1, {do:"roll"}); no(s, 0, {do:"end"}); no(s, 0, {do:"buy"});
}

// ---------- longest road ----------
{
  const s = setup(3), g = R.map("small"); placeAll(s); s.homes = {}; s.roads = {}; s.path = -1;
  const ring = g.hexes[9].e;                                         // a loop round the middle tile
  ring.slice(0, 4).forEach(e => s.roads[e] = 0); R.awardPath(s); assert.equal(s.path, -1);
  s.roads[ring[4]] = 0; R.awardPath(s); assert.equal(s.path, 0); assert.equal(R.pathLength(s, 0), 5);
  s.roads[ring[5]] = 0; assert.equal(R.pathLength(s, 0), 6);
  const far = g.hexes[0].e; far.forEach(e => { if(!(e in s.roads)) s.roads[e] = 1; });
  R.awardPath(s); assert.equal(R.pathLength(s, 1), 6); assert.equal(s.path, 0, "a tie does not take it");
  s.homes[g.hexes[9].v[0]] = {p:2, town:false}; assert.equal(R.pathLength(s, 0), 6, "a loop cut once is still 6 long");
  s.homes[g.hexes[9].v[3]] = {p:2, town:false}; assert.equal(R.pathLength(s, 0), 3);
  R.awardPath(s); assert.equal(s.path, 1);
}

// ---------- dice, bank, sevens ----------
{
  const s = setup(4); placeAll(s);
  const v = +Object.keys(s.homes).find(v => R.map("small").verts[v].h.some(h => s.board.hexes[h].n)), who = s.homes[v].p;
  const h = R.map("small").verts[v].h.find(h => s.board.hexes[h].n), {r, n} = s.board.hexes[h];
  s.homes = {[v]:{p:who, town:true}}; s.board.monkey = s.board.hexes.findIndex(x => x.r === R.JUNGLE);
  s.d.forEach((d, i) => give(s, i, hand(0,0,0,0,0)));
  const same = R.map("small").verts[v].h.filter(x => s.board.hexes[x].n === n && s.board.hexes[x].r === r).length;
  R.roll(s, n > 6 ? 6 : 1, n > 6 ? n - 6 : n - 1); assert.equal(s.d[who].res[r], 2 * same);
  s.d[who].res[r] += s.bank[r] - 1; s.bank[r] = 1; const had = s.d[who].res[r]; s.phase = "roll";
  R.roll(s, n > 6 ? 6 : 1, n > 6 ? n - 6 : n - 1); assert.equal(s.d[who].res[r], had + 1, "one player takes what is left");
  s.phase = "roll"; s.board.monkey = h; s.bank[r] += 5; s.d[who].res[r] -= 5; const b = s.d[who].res[r];
  R.roll(s, n > 6 ? 6 : 1, n > 6 ? n - 6 : n - 1); if(same === 1) assert.equal(s.d[who].res[r], b, "the monkey blocks its tile");
}
{
  const s = setup(3); placeAll(s); give(s, 0, hand(2,2,2,1,0)); give(s, 1, hand(3,3,3,0,0)); give(s, 2, hand(0,0,0,4,4));
  R.roll(s, 3, 4); assert.equal(s.phase, "discard"); assert.deepEqual(s.owe, {1:4, 2:4});
  no(s, 0, {do:"monkey", at:0}); no(s, 0, {do:"discard", res:hand(1,0,0,0,0)}); no(s, 1, {do:"discard", res:hand(3,0,0,0,0)}); no(s, 1, {do:"discard", res:hand(0,0,0,4,0)});
  ok(s, 1, {do:"discard", res:hand(2,2,0,0,0)}); ok(s, 2, {do:"discard", res:hand(0,0,0,2,2)}); assert.equal(s.phase, "monkey");
  no(s, 0, {do:"monkey", at:s.board.monkey}); check(s);
}

// ---------- trading ----------
{
  const s = setup(3); placeAll(s); s.phase = "main"; s.board.jetties = [];
  give(s, 0, hand(4,0,0,0,0)); give(s, 1, hand(0,2,0,0,0)); give(s, 2, hand(0,0,3,0,0));
  no(s, 0, {do:"offer", give:hand(5,0,0,0,0), want:hand(0,1,0,0,0)}); no(s, 0, {do:"offer", give:hand(1,0,0,0,0), want:hand(0,0,0,0,0)});
  no(s, 0, {do:"offer", give:hand(2,0,0,0,0), want:hand(1,0,0,0,0)}); no(s, 0, {do:"offer", give:hand(-1,0,0,0,0), want:hand(0,1,0,0,0)});
  ok(s, 0, {do:"offer", give:hand(2,0,0,0,0), want:hand(0,1,0,0,0)});
  const offer = s.offer.no;
  no(s, 2, {do:"reply", offer, yes:true}); no(s, 0, {do:"deal", offer, i:1});
  ok(s, 1, {do:"reply", offer, yes:true}); ok(s, 0, {do:"deal", offer, i:1});
  assert.deepEqual([s.d[0].res, s.d[1].res], [hand(2,1,0,0,0), hand(2,1,0,0,0)]);
  ok(s, 2, {do:"counter", give:hand(0,0,2,0,0), want:hand(1,0,0,0,0)});
  const old = s.counters[2].no; ok(s, 2, {do:"counter", give:hand(0,0,1,0,0), want:hand(1,0,0,0,0)});
  no(s, 0, {do:"take", i:2, offer:old});                              // they changed it while you were tapping
  ok(s, 0, {do:"take", i:2, offer:s.counters[2].no}); assert.deepEqual(s.d[0].res, hand(1,1,1,0,0));
  no(s, 0, {do:"bank", give:0, get:4}); give(s, 0, hand(4,0,0,0,0)); ok(s, 0, {do:"bank", give:0, get:4}); assert.deepEqual(s.d[0].res, hand(0,0,0,0,1));
  const v = +Object.keys(s.homes).find(v => s.homes[v].p === 0), e = R.map("small").verts[v].e[0];
  s.board.jetties = [{e, r:-1}]; assert.equal(R.rate(s, 0, 2), 3); s.board.jetties.push({e, r:2}); assert.equal(R.rate(s, 0, 2), 2); assert.equal(R.rate(s, 1, 2) >= 2, true);
  check(s);
}

// ---------- cards ----------
{
  const s = setup(3); placeAll(s); s.phase = "main"; give(s, 0, hand(0,0,1,1,1)); s.deck.push("harvest"); s.d[0].cards = [];
  ok(s, 0, {do:"buy"}); no(s, 0, {do:"play", card:"harvest", res:hand(1,1,0,0,0)});      // not on the turn you buy it
  s.turnNo++; no(s, 0, {do:"play", card:"harvest", res:hand(1,0,0,0,0)}); ok(s, 0, {do:"play", card:"harvest", res:hand(1,1,0,0,0)});
  s.d[0].cards.push({k:"market", t:0}); no(s, 0, {do:"play", card:"market", r:0});       // one a turn
  s.played = false; give(s, 1, hand(3,0,0,0,0)); give(s, 2, hand(2,1,0,0,0)); ok(s, 0, {do:"play", card:"market", r:0}); assert.equal(s.d[0].res[0], 6);
  s.played = false; s.d[0].cards.push({k:"crew", t:0}); s.phase = "roll"; const n = Object.keys(s.roads).length;
  ok(s, 0, {do:"play", card:"crew"}); assert.equal(s.phase, "roads"); ok(s, 0, {do:"build", kind:"road", at:R.spots(s, 0, "road")[0]}); ok(s, 0, {do:"build", kind:"road", at:R.spots(s, 0, "road")[0]});
  assert.equal(Object.keys(s.roads).length, n + 2); assert.equal(s.phase, "roll");       // back to rolling
  for(let k = 0; k < 3; k++){ s.d[0].cards.push({k:"ranger", t:0}); s.played = false; ok(s, 0, {do:"play", card:"ranger"}); while(s.phase !== "roll") R.host(s, {do:"skip", step:s.step}); }
  assert.equal(s.guard, 0); check(s);
}

// ---------- whole games with random but sensible players ----------
const wins = {}; let turns = 0;
for(let g = 0; g < 400; g++){
  const n = 2 + g % 5, goal = pick(R.GOALS), s = setup(n, goal); let guard = 0;
  while(s.phase !== "over"){
    assert(guard++ < 60000, "the game never ended");
    const me = s.turn, d = s.d[me], all = s.players.map((p, i) => i), v = R.view(s, s.players[me].uid);
    if(s.phase !== "main"){
      const c = d.cards.find(c => R.view(s, s.players[me].uid).me.cards.some(x => x.k === c.k && x.ok));
      if(s.phase === "roll" && c && c.k === "ranger" && rnd(2)) ok(s, me, {do:"play", card:"ranger"});
      else R.host(s, {do:"skip", step:s.step});
    } else {
      const kind = ["town", "house", "road"].find(k => v.me.can[k].length && R.COST[k].every((x, r) => d.res[r] >= x) && (k !== "road" || !v.me.can.house.length || !rnd(4)));
      const card = v.me.cards.find(c => c.ok), rich = d.res.findIndex((x, r) => x >= v.me.rate[r] + 1);
      if(kind) ok(s, me, {do:"build", kind, at:pick(v.me.can[kind])});
      else if(card && rnd(2)){ const r = act(s, me, {do:"play", card:card.k, r:rnd(5), res:[[1,1,0,0,0],[0,0,1,0,1],[0,0,0,0,2]][rnd(3)]}); assert(!r || /bank|nowhere/.test(r), r); if(r) ok(s, me, {do:"end"}); }
      else if(s.deck.length && R.COST.card.every((x, r) => d.res[r] >= x)) ok(s, me, {do:"buy"});
      else if(rich >= 0 && rnd(8)) act(s, me, {do:"bank", give:rich, get:(rich + 1 + rnd(4)) % 5});
      else if(!rnd(3)){
        const w = pick(all.filter(i => i !== me)), a = d.res.findIndex(x => x), b = s.d[w].res.findIndex((x, r) => x && r !== a);
        if(a >= 0 && b >= 0){ const g1 = [0,0,0,0,0], w1 = [0,0,0,0,0]; g1[a] = 1; w1[b] = 1; ok(s, me, {do:"offer", give:g1, want:w1}); ok(s, w, {do:"reply", offer:s.offer.no, yes:true}); ok(s, me, {do:"deal", offer:s.offer.no, i:w}); }
        else ok(s, me, {do:"end"});
      } else { turns++; ok(s, me, {do:"end"}); }
    }
    if(guard % 7 === 0 || s.phase === "over") check(s);
  }
  assert(R.points(s, s.winner, true) >= goal); s.players.forEach((p, i) => i === s.winner || assert(R.points(s, i, false) < goal + 3));
  wins[s.winner] = (wins[s.winner] || 0) + 1;
}
// Junk from a phone must never break the host.
{
  const s = setup(3); placeAll(s); s.phase = "main";
  for(const x of [null, 1, "x", {}, {do:"build"}, {do:"build", kind:"road", at:"__proto__"}, {do:"build", kind:"constructor", at:1}, {do:"offer"}, {do:"offer", give:[1], want:{}}, {do:"deal", i:"0"}, {do:"take", i:"__proto__"}, {do:"play", card:"__proto__"}, {do:"bank", give:9, get:0}, {do:"steal"}, {do:"monkey", at:1.5}, {do:"discard"}, {do:"reply"}])
    for(let i = 0; i < 3; i++){ const a = x && typeof x === "object" ? Object.assign({step:s.step, turn:s.turnNo}, x) : x; assert(R.act(s, s.players[i].uid, a)); }
  assert(R.act(s, "stranger", {do:"roll", step:s.step}));
}
// Tutorial mode: one person and computer players can finish a game, and the computers leave afterwards.
for(let g = 0; g < 40; g++){
  const s = R.create(); R.act(s, "p0", {do:"join", name:"P0"}); assert(R.host(s, {do:"start"}));
  R.host(s, {do:"guide"}); assert.equal(R.host(s, {do:"start"}), null); assert.equal(s.players.length, 3);
  let guard = 0; const me = () => s.players.findIndex(p => p.uid === "p0");
  while(s.phase !== "over"){ assert(guard++ < 20000, "stuck in " + s.phase); if(!R.bot(s)) assert.equal(R.host(s, {do:"skip", step:s.step}), null); }
  R.host(s, {do:"lobby"}); assert.deepEqual(s.players.map(p => p.uid), ["p0"]);
}
console.log("All rules hold. Wins by seat:", wins, "average turns per game:", Math.round(turns / 400));

// A player may change their name at any time, but not to someone else's, and nobody new gets in that way.
{
  const s = R.create(); for(let i = 0; i < 5; i++) R.act(s, "p" + i, {do:"join", name:"P" + i});
  assert.equal(R.act(s, "p1", {do:"join", name:"Mei"}), null); assert.equal(R.host(s, {do:"start"}), null);
  const at = s.players.findIndex(p => p.uid === "p1"), before = s.players.length;
  assert.equal(R.act(s, "p1", {do:"join", name:"Mei Ling"}), null); assert.equal(s.players[at].name, "Mei Ling");
  assert(R.act(s, "p1", {do:"join", name:"p2"})); assert(R.act(s, "p1", {do:"join", name:"  "})); assert(R.act(s, "px", {do:"join", name:"New"}));
  assert.equal(s.players[at].name, "Mei Ling"); assert.equal(s.players.length, before);
}
