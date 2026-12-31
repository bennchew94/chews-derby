// Plays thousands of random games and checks the rules. Run: node avalon/rules.test.js
const assert = require("assert"), R = require("./rules.js");
const pick = a => a[Math.floor(Math.random() * a.length)];

function setup(n, opts){
  const s = R.create(); Object.assign(s.opts, opts || {});
  for(let i = 0; i < n; i++) assert.equal(R.act(s, "p" + i, {do:"join", name:"P" + i}), null);
  assert.equal(R.host(s, {do:"start"}), null);
  return s;
}
const act = (s, i, a) => R.act(s, "p" + i, Object.assign({step:s.step}, a));
const evil = (s, i) => !R.ROLES[s.roles[i]].good;

function checkKnowledge(s){
  s.roles.forEach((role, me) => {
    const v = R.view(s, "p" + me), sees = v.me.knows.list.map(k => s.roles[k.i]).sort();
    const others = f => s.roles.filter((r, i) => i !== me && f(r)).sort();
    const bad = r => !R.ROLES[r].good;
    const want = role === "merlin" ? others(r => bad(r) && r !== "mordred") : role === "percival" ? others(r => r === "merlin" || r === "morgana")
      : bad(role) && role !== "oberon" ? others(r => bad(r) && r !== "oberon") : [];
    assert.deepEqual(sees, want);
    assert.equal(v.roles, undefined);
  });
  assert(!/"(roles|role|knows|uid|cards|votes)":/.test(JSON.stringify(R.view(s, null)).replace(/"lastVote":\{.*?\}\}?/, "")));
}

const seen = {};
for(let g = 0; g < 6000; g++){
  const n = 5 + g % 6, opts = {};
  ["percival","morgana","mordred","oberon"].forEach(r => { if(Math.random() < .5) opts[r] = Math.random() < .5; });
  const s = setup(n, opts), pYes = pick([.3, .6, .9]), pFail = pick([.1, .5, 1]);
  assert.equal(s.roles.length, n);
  assert.equal(s.roles.filter(r => !R.ROLES[r].good).length, R.EVIL[n]);
  checkKnowledge(s);
  s.players.forEach((p, i) => assert.equal(act(s, i, {do:"seen"}), null));
  let guard = 0;
  while(s.phase !== "over"){
    assert(guard++ < 200);
    const all = s.players.map((p, i) => i);
    if(s.phase === "team"){
      const other = (s.leader + 1) % n;
      assert(act(s, other, {do:"pick", i:0}));
      assert(act(s, s.leader, {do:"propose"}));
      all.sort(() => Math.random() - .5).slice(0, R.TEAM[n][s.quest]).forEach(i => assert.equal(act(s, s.leader, {do:"pick", i}), null));
      assert.equal(act(s, s.leader, {do:"propose"}), null);
    } else if(s.phase === "vote"){
      const votes = all.map(() => Math.random() < pYes), before = s.rejects;
      const step = s.step; votes.forEach((yes, i) => assert.equal(R.act(s, "p" + i, {do:"vote", yes, step}), null));
      const ok = votes.filter(Boolean).length > n / 2;
      assert.equal(s.lastVote.ok, ok); assert.equal(s.rejects, ok ? 0 : before + 1);
      checkKnowledge(s);
    } else if(s.phase === "quest"){
      const step = s.step, q = s.quest; let fails = 0;
      const out = all.find(i => !s.team.includes(i)); assert(act(s, out, {do:"card", ok:true}));
      s.team.slice().forEach(i => {
        if(!evil(s, i)) assert(R.act(s, "p" + i, {do:"card", ok:false, step}));
        const ok = !(evil(s, i) && Math.random() < pFail); if(!ok) fails++;
        assert.equal(R.act(s, "p" + i, {do:"card", ok, step}), null);
      });
      assert.equal(s.results[q].ok, fails < (q === 3 && n >= 7 ? 2 : 1));
    } else if(s.phase === "voted" || s.phase === "quested"){
      const step = s.step; assert.equal(act(s, s.leader, {do:"next"}), null);
      assert(R.act(s, "p" + s.leader, {do:"next", step}));              // a double tap must not skip ahead
    } else if(s.phase === "assassin"){
      assert.equal(s.results.filter(r => r.ok).length, 3);
      const a = s.roles.indexOf("assassin"), t = R.view(s, "p" + a).me.targets;
      assert(t.includes(s.roles.indexOf("merlin")));
      assert.equal(act(s, a, {do:"stab", i:pick(t)}), null);
      assert.equal(s.winner, s.roles[s.guess] === "merlin" ? "evil" : "good");
    }
  }
  seen[s.winner + ": " + s.reason] = (seen[s.winner + ": " + s.reason] || 0) + 1;
  if(s.reason.startsWith("Three quests failed")) assert.equal(s.results.filter(r => !r.ok).length, 3);
}
assert.equal(Object.keys(seen).length, 4, "every ending should come up");

// lobby limits
const s = R.create(); for(let i = 0; i < 10; i++) R.act(s, "p" + i, {do:"join", name:"P" + i});
assert(R.act(s, "px", {do:"join", name:"late"})); assert(R.act(s, "p1", {do:"join", name:"p2"}));
const few = R.create(); for(let i = 0; i < 4; i++) R.act(few, "p" + i, {do:"join", name:"P" + i}); assert(R.host(few, {do:"start"}));
// getting a seat back needs the host
const c = setup(5); const role = c.roles[2];
assert.equal(R.act(c, "pnew", {do:"claim", i:2}), null); assert.equal(R.view(c, "pnew").me, null);
R.host(c, {do:"claim", uid:"pnew", ok:true}); assert.equal(R.view(c, "pnew").me.role, role); assert.equal(R.view(c, "p2").me, null);
// Tutorial mode: one person and computer players can finish a game, and the computers leave afterwards.
for(let g = 0; g < 300; g++){
  const s = R.create(); R.act(s, "p0", {do:"join", name:"P0"}); assert(R.host(s, {do:"start"}));
  R.host(s, {do:"guide"}); assert.equal(R.host(s, {do:"start"}), null); assert.equal(s.players.length, 5);
  let guard = 0; const me = () => s.players.findIndex(p => p.uid === "p0");
  while(s.phase !== "over"){ assert(guard++ < 20000, "stuck in " + s.phase); if(!R.bot(s)) { const i = me(), v = R.view(s, "p0");
    if(s.phase === "night") act(s, i, {do:"seen"}); else if(s.phase === "team"){ s.team = [0,1,2,3,4].slice(0, v.sizes[s.quest]); assert.equal(act(s, i, {do:"propose"}), null); }
    else if(s.phase === "vote") act(s, i, {do:"vote", yes:Math.random() < .7}); else if(s.phase === "quest") act(s, i, {do:"card", ok:true});
    else if(s.phase === "assassin") act(s, i, {do:"stab", i:v.me.targets[0]}); else R.host(s, {do:"next", step:s.step}); }; }
  R.host(s, {do:"lobby"}); assert.deepEqual(s.players.map(p => p.uid), ["p0"]);
}
console.log("ok", seen);

// A player may change their name at any time, but not to someone else's, and nobody new gets in that way.
{
  const s = R.create(); for(let i = 0; i < 5; i++) R.act(s, "p" + i, {do:"join", name:"P" + i});
  assert.equal(R.act(s, "p1", {do:"join", name:"Mei"}), null); assert.equal(R.host(s, {do:"start"}), null);
  const at = s.players.findIndex(p => p.uid === "p1"), before = s.players.length;
  assert.equal(R.act(s, "p1", {do:"join", name:"Mei Ling"}), null); assert.equal(s.players[at].name, "Mei Ling");
  assert(R.act(s, "p1", {do:"join", name:"p2"})); assert(R.act(s, "p1", {do:"join", name:"  "})); assert(R.act(s, "px", {do:"join", name:"New"}));
  assert.equal(s.players[at].name, "Mei Ling"); assert.equal(s.players.length, before);
}
