/* The rules of Chew's Island, with no screen or network code.
   The host screen owns one state object `s`. Everyone else only ever gets view(s, uid),
   which leaves out other players' resources and cards. */
var Rules = (function(){
  "use strict";
  var MIN = 2, MAX = 6, GOALS = [8, 10, 12];
  var RES = [                                          // resource ids are indexes into this list
    { name:"Timber", icon:"🪵", land:"Forest" },
    { name:"Clay",   icon:"🧱", land:"Riverbank" },
    { name:"Rice",   icon:"🌾", land:"Paddy field" },
    { name:"Fruit",  icon:"🥭", land:"Orchard" },
    { name:"Tin",    icon:"⛏️", land:"Mine" }
  ];
  var JUNGLE = -1, ANY = -1;
  var COST = { road:[1,1,0,0,0], house:[1,1,1,1,0], town:[0,0,2,0,3], card:[0,0,1,1,1] };
  var STOCK = { road:15, house:5, town:4 };
  var CARDS = {
    ranger: { name:"Ranger", icon:"🧑‍🌾", text:"Move the monkey and take 1 resource from someone beside it." },
    crew:   { name:"Road crew", icon:"🚧", text:"Build 2 roads for free." },
    harvest:{ name:"Big harvest", icon:"🧺", text:"Take any 2 resources from the bank." },
    market: { name:"Market day", icon:"🏪", text:"Name a resource. Everyone gives you all they have of it." },
    feast:  { name:"Feast", icon:"🎉", text:"Worth 1 point. It counts by itself and stays hidden until the game ends." }
  };
  var SETS = {
    small:{ rows:[3,4,5,4,3], land:[4,3,4,4,3], jungle:1, bank:19, any:4, deck:{ranger:14, crew:2, harvest:2, market:2, feast:5},
      nums:[2,3,3,4,4,5,5,6,6,8,8,9,9,10,10,11,11,12] },
    large:{ rows:[3,4,5,6,5,4,3], land:[6,5,6,6,5], jungle:2, bank:24, any:5, deck:{ranger:20, crew:3, harvest:3, market:3, feast:5},
      nums:[2,2,3,3,3,4,4,4,5,5,5,6,6,6,8,8,8,9,9,9,10,10,10,11,11,11,12,12] }
  };

  function rnd(n){ return crypto.getRandomValues(new Uint32Array(1))[0] % n; }
  function shuffle(a){ a = a.slice(); for(var i=a.length-1;i>0;i--){ var j=rnd(i+1), t=a[i]; a[i]=a[j]; a[j]=t; } return a; }
  function cleanName(x){ return String(x == null ? "" : x).replace(/\s+/g," ").trim().slice(0,14); }
  function sum(a){ return a.reduce(function(x, y){ return x + y; }, 0); }
  function has(a, b){ return b.every(function(x, i){ return a[i] >= x; }); }
  function move(from, to, a){ a.forEach(function(x, i){ from[i] -= x; to[i] += x; }); }
  function isList(a){ return Array.isArray(a) && a.length === 5 && a.every(function(x){ return Number.isInteger(x) && x >= 0 && x <= 99; }); }
  function isRes(r){ return Number.isInteger(r) && r >= 0 && r < 5; }

  // ---------- the map: corners and edges shared between hexes (unit = hex side) ----------
  var maps = {};
  function map(size){
    if(maps[size]) return maps[size];
    var rows = SETS[size].rows, W = Math.sqrt(3), g = { hexes:[], verts:[], edges:[] }, vk = {}, ek = {};
    rows.forEach(function(n, r){
      for(var i=0;i<n;i++) g.hexes.push({ x:(i - (n - 1) / 2) * W, y:(r - (rows.length - 1) / 2) * 1.5, v:[], e:[] });
    });
    g.hexes.forEach(function(h, hi){
      for(var k=0;k<6;k++){
        var a = Math.PI / 180 * (60 * k - 90), x = h.x + Math.cos(a), y = h.y + Math.sin(a), key = Math.round(x * 50) + "," + Math.round(y * 50);
        if(!(key in vk)){ vk[key] = g.verts.length; g.verts.push({ x:x, y:y, h:[], e:[], n:[] }); }
        h.v.push(vk[key]); g.verts[vk[key]].h.push(hi);
      }
      for(k=0;k<6;k++){
        var p = Math.min(h.v[k], h.v[(k + 1) % 6]), q = Math.max(h.v[k], h.v[(k + 1) % 6]); key = p + "-" + q;
        if(!(key in ek)){
          ek[key] = g.edges.length; g.edges.push({ a:p, b:q, h:[] });
          g.verts[p].e.push(ek[key]); g.verts[q].e.push(ek[key]); g.verts[p].n.push(q); g.verts[q].n.push(p);
        }
        h.e.push(ek[key]); g.edges[ek[key]].h.push(hi);
      }
    });
    // Coast edges in order around the island, for spacing out the jetties.
    g.coast = g.edges.map(function(e, i){ return i; }).filter(function(i){ return g.edges[i].h.length === 1; }).sort(function(i, j){ return angle(i) - angle(j); });
    function angle(i){ var e = g.edges[i]; return Math.atan2(g.verts[e.a].y + g.verts[e.b].y, g.verts[e.a].x + g.verts[e.b].x); }
    return maps[size] = g;
  }

  function makeBoard(size){
    var c = SETS[size], g = map(size), land = [], hexes, ok;
    c.land.forEach(function(n, r){ while(n--) land.push(r); });
    for(var j=0;j<c.jungle;j++) land.push(JUNGLE);
    land = shuffle(land);
    do {                                               // the busiest numbers, 6 and 8, never touch
      var nums = shuffle(c.nums);
      hexes = land.map(function(r){ return { r:r, n:r === JUNGLE ? 0 : nums.pop() }; });
      ok = g.edges.every(function(e){ return e.h.length < 2 || !e.h.every(function(h){ return hexes[h].n === 6 || hexes[h].n === 8; }); });
    } while(!ok);
    var kinds = shuffle([0,1,2,3,4].concat(Array(c.any).fill(ANY))), at = rnd(g.coast.length);
    return { hexes:hexes, monkey:land.indexOf(JUNGLE), jetties:kinds.map(function(r, k){
      return { e:g.coast[(at + Math.floor(k * g.coast.length / kinds.length)) % g.coast.length], r:r };
    }) };
  }

  // ---------- state ----------
  // Tutorial mode: computer players take the empty seats, and leave when the game ends.
  var BOTS = ["Robo Ali", "Robo Bee", "Robo Chong", "Robo Devi"];
  function isBot(p){ return /^bot/.test(p.uid); }
  function fill(s){ if(s.guide && s.players.length) for(var i=0;s.players.length<3;i++) s.players.push({ uid:"bot" + i, name:BOTS[i] }); }

  function create(){ return { phase:"lobby", step:1, guide:false, players:[], goal:10, claims:[] }; }
  function seatOf(s, uid){ for(var i=0;i<s.players.length;i++) if(s.players[i].uid === uid) return i; return -1; }
  function nm(s, i){ return s.players[i].name; }
  function log(s, text, i){ s.log.unshift({ t:text, p:i == null ? -1 : i }); s.log.length = Math.min(s.log.length, 40); }
  function go(s, phase){ s.phase = phase; s.step++; }
  function each(s){ return s.players.map(function(p, i){ return i; }); }

  function start(s){
    fill(s);
    var n = s.players.length;
    if(n < MIN) return "You need at least " + MIN + " players.";
    s.size = n > 4 ? "large" : "small";
    var c = SETS[s.size];
    s.players = shuffle(s.players);                    // random turn order
    s.board = makeBoard(s.size);
    s.bank = c.bank ? [c.bank,c.bank,c.bank,c.bank,c.bank] : null;
    s.deck = []; Object.keys(c.deck).forEach(function(k){ for(var i=0;i<c.deck[k];i++) s.deck.push(k); });
    s.deck = shuffle(s.deck);
    s.d = s.players.map(function(){ return { res:[0,0,0,0,0], cards:[], rangers:0, note:"" }; });
    s.roads = {}; s.homes = {};                        // edge -> seat, corner -> {p, town}
    s.turn = 0; s.turnNo = 0; s.setup = 0; s.lastHome = -1; s.back = "main"; s.played = false; s.free = 0;
    s.dice = null; s.gain = null; s.owe = {}; s.offer = null; s.offerNo = 0; s.counters = {};
    s.path = -1; s.guard = -1; s.winner = null; s.log = []; s.claims = [];
    log(s, "The island is ready. " + nm(s, 0) + " goes first.");
    go(s, "setup");
    return null;
  }

  // ---------- what can be built where ----------
  function left(s, i, kind){
    if(kind === "road") return STOCK.road - each2(s.roads, function(p){ return p === i; });
    return STOCK[kind] - each2(s.homes, function(h){ return h.p === i && h.town === (kind === "town"); });
  }
  function each2(o, f){ return Object.keys(o).filter(function(k){ return f(o[k]); }).length; }
  function spaced(s, v){ return !s.homes[v] && map(s.size).verts[v].n.every(function(u){ return !s.homes[u]; }); }
  function spots(s, i, kind){
    var g = map(s.size), out = [];
    if(left(s, i, kind) <= 0) return out;
    if(kind === "town") return Object.keys(s.homes).map(Number).filter(function(v){ return s.homes[v].p === i && !s.homes[v].town; });
    if(kind === "house") g.verts.forEach(function(x, v){
      if(spaced(s, v) && (s.phase === "setup" || x.e.some(function(e){ return s.roads[e] === i; }))) out.push(v);
    });
    if(kind === "road") g.edges.forEach(function(e, k){
      if(k in s.roads) return;
      if(s.phase === "setup"){ if(e.a === s.lastHome || e.b === s.lastHome) out.push(k); return; }
      if([e.a, e.b].some(function(v){                  // joins my home, or my road unless someone else's home blocks it
        return s.homes[v] ? s.homes[v].p === i : g.verts[v].e.some(function(o){ return s.roads[o] === i; });
      })) out.push(k);
    });
    return out;
  }
  function rate(s, i, r){                              // how many of r the bank wants for 1 of anything else
    var g = map(s.size), best = 4;
    s.board.jetties.forEach(function(j){
      var e = g.edges[j.e], mine = [e.a, e.b].some(function(v){ return s.homes[v] && s.homes[v].p === i; });
      if(mine) best = Math.min(best, j.r === r ? 2 : j.r === ANY ? 3 : 4);
    });
    return best;
  }

  // ---------- points ----------
  function pathLength(s, i){
    var g = map(s.size), best = 0, used = {};
    function walk(v, len){
      best = Math.max(best, len);
      if(s.homes[v] && s.homes[v].p !== i) return;     // someone else's home cuts the path
      g.verts[v].e.forEach(function(e){
        if(s.roads[e] !== i || used[e]) return;
        used[e] = 1; walk(g.edges[e].a === v ? g.edges[e].b : g.edges[e].a, len + 1); used[e] = 0;
      });
    }
    Object.keys(s.roads).forEach(function(k){
      if(s.roads[k] !== i) return;
      [g.edges[k].a, g.edges[k].b].forEach(function(v){
        used[k] = 1; walk(v, 1); used[k] = 0;
      });
    });
    return best;
  }
  function awardPath(s){
    var len = each(s).map(function(i){ return pathLength(s, i); }), top = Math.max.apply(null, len);
    s.len = len;
    if(s.path >= 0 && len[s.path] === top && top >= 5) return;
    var who = each(s).filter(function(i){ return len[i] === top; }), next = top >= 5 && who.length === 1 ? who[0] : -1;
    if(next !== s.path){ s.path = next; if(next >= 0) log(s, nm(s, next) + " has the longest road (" + top + ")", next); else log(s, "Nobody holds the longest road now."); }
  }
  function awardGuard(s, i){
    if(s.d[i].rangers >= 3 && s.guard !== i && (s.guard < 0 || s.d[i].rangers > s.d[s.guard].rangers)){ s.guard = i; log(s, nm(s, i) + " has the most rangers", i); }
  }
  function points(s, i, all){
    var p = (s.path === i ? 2 : 0) + (s.guard === i ? 2 : 0);
    Object.keys(s.homes).forEach(function(v){ if(s.homes[v].p === i) p += s.homes[v].town ? 2 : 1; });
    if(all) p += s.d[i].cards.filter(function(c){ return c.k === "feast"; }).length;
    return p;
  }
  function checkWin(s){
    if(s.phase === "setup" || s.phase === "over" || points(s, s.turn, true) < s.goal) return;
    s.winner = s.turn; s.offer = null; s.counters = {};
    log(s, nm(s, s.turn) + " wins with " + points(s, s.turn, true) + " points", s.turn);
    go(s, "over");
  }

  // ---------- turns ----------
  function newTurn(s, i){
    s.turn = i; s.turnNo++; s.played = false; s.dice = null; s.gain = null; s.offer = null; s.counters = {}; s.free = 0;
    s.d.forEach(function(d){ d.note = ""; });
    go(s, "roll");
    checkWin(s);
  }
  function roll(s, a, b){
    s.dice = [a, b]; s.gain = null;
    var n = a + b;
    log(s, nm(s, s.turn) + " rolled " + n, s.turn);
    if(n !== 7){ produce(s, n); go(s, "main"); return; }
    s.owe = {}; s.back = "main";
    s.d.forEach(function(d, i){ var c = sum(d.res); if(c > 7) s.owe[i] = Math.floor(c / 2); });
    go(s, Object.keys(s.owe).length ? "discard" : "monkey");
  }
  function produce(s, n){
    var g = map(s.size), want = s.d.map(function(){ return [0,0,0,0,0]; });
    s.board.hexes.forEach(function(h, k){
      if(h.n !== n || k === s.board.monkey) return;
      g.hexes[k].v.forEach(function(v){ var x = s.homes[v]; if(x) want[x.p][h.r] += x.town ? 2 : 1; });
    });
    RES.forEach(function(_, r){
      var who = want.filter(function(w){ return w[r]; }), need = who.reduce(function(t, w){ return t + w[r]; }, 0);
      if(need <= s.bank[r]) return;                    // short bank: one player takes what is left, several get none
      who.forEach(function(w){ w[r] = who.length === 1 ? s.bank[r] : 0; });
      log(s, "The bank has run short of " + RES[r].name + ".");
    });
    want.forEach(function(w, i){ move(s.bank, s.d[i].res, w); });
    s.gain = want;
  }
  function victims(s, hex){
    var out = [];
    map(s.size).hexes[hex].v.forEach(function(v){
      var x = s.homes[v]; if(x && x.p !== s.turn && out.indexOf(x.p) < 0 && sum(s.d[x.p].res)) out.push(x.p);
    });
    return out;
  }
  function steal(s, from){
    var hand = [], t = s.turn;
    s.d[from].res.forEach(function(n, r){ while(n--) hand.push(r); });
    var r = hand[rnd(hand.length)];
    s.d[from].res[r]--; s.d[t].res[r]++;
    s.d[t].note = "You took 1 " + RES[r].name + " from " + nm(s, from) + ".";
    s.d[from].note = nm(s, t) + " took 1 " + RES[r].name + " from you.";
    log(s, nm(s, t) + " took a resource from " + nm(s, from), t);
  }
  function placeSetup(s, kind, at){
    var n = s.players.length, g = map(s.size);
    if(kind === "house"){
      s.homes[at] = { p:s.turn, town:false }; s.lastHome = at;
      if(s.setup >= n) g.verts[at].h.forEach(function(h){  // the second house brings in its first resources
        var r = s.board.hexes[h].r; if(r !== JUNGLE){ s.bank[r]--; s.d[s.turn].res[r]++; }
      });
      s.step++;
      return;
    }
    s.roads[at] = s.turn; s.lastHome = -1; s.setup++;
    if(s.setup === 2 * n){ awardPath(s); newTurn(s, 0); return; }
    s.turn = s.setup < n ? s.setup : 2 * n - 1 - s.setup;
    s.step++;
  }
  function setupKind(s){ return s.lastHome < 0 ? "house" : "road"; }
  function swap(s, a, b, give, want){                  // a hands over `give` and gets `want` from b
    move(s.d[a].res, s.d[b].res, give); move(s.d[b].res, s.d[a].res, want);
    s.offer = null; s.counters = {};
    log(s, nm(s, a) + " traded " + words(give) + " for " + words(want) + " with " + nm(s, b), a);
  }
  function words(a){ return a.map(function(n, r){ return n ? n + " " + RES[r].name : ""; }).filter(Boolean).join(" + "); }
  function badDeal(give, want){
    if(!isList(give) || !isList(want)) return "Unknown trade.";
    if(!sum(give) || !sum(want)) return "Both sides must give something.";
    if(give.some(function(x, r){ return x && want[r]; })) return "You can't swap a resource for itself.";
    return null;
  }

  function join(s, uid, name){
    name = cleanName(name);
    if(!name) return "Type your name first.";
    var me = seatOf(s, uid);
    if(me < 0 && s.phase !== "lobby") return "The game has already started.";
    if(s.players.some(function(p, i){ return i !== me && p.name.toLowerCase() === name.toLowerCase(); })) return "That name is taken. Try another one.";
    if(me >= 0){ s.players[me].name = name; return null; }   // a player may change their name at any time
    if(s.players.length >= MAX) return "The table is full (" + MAX + " players).";
    s.players.push({ uid:uid, name:name });
    return null;
  }

  // An action from a player. Returns null when accepted, or a message for that player.
  function act(s, uid, a){
    if(!a || typeof a !== "object") return "Unknown action.";
    if(a.do === "join") return join(s, uid, a.name);
    var me = seatOf(s, uid);
    if(a.do === "claim"){
      if(me >= 0 || s.phase === "lobby" || !Number.isInteger(a.i) || !s.players[a.i]) return "That seat is not free.";
      s.claims = s.claims.filter(function(c){ return c.uid !== uid; });
      if(s.claims.length < 10) s.claims.push({ uid:uid, i:a.i });
      return null;
    }
    if(me < 0) return "You are not in this game.";
    if(s.phase === "lobby" || s.phase === "over") return "The game is not running.";
    var d = s.d[me];

    // Things other players may do while someone else has the turn.
    if(a.do === "discard"){
      if(s.phase !== "discard" || !s.owe[me]) return "You don't need to discard.";
      if(!isList(a.res) || sum(a.res) !== s.owe[me] || !has(d.res, a.res)) return "Pick " + s.owe[me] + " to discard.";
      move(d.res, s.bank, a.res); delete s.owe[me];
      log(s, nm(s, me) + " discarded " + sum(a.res), me);
      if(!Object.keys(s.owe).length) go(s, "monkey");
      return null;
    }
    if(a.do === "reply"){
      if(!s.offer || s.offer.no !== a.offer || me === s.turn) return "That offer is gone.";
      if(a.yes === true && !has(d.res, s.offer.want)) return "You don't have what they want.";
      s.offer.yes[me] = a.yes === true;
      return null;
    }
    if(a.do === "counter"){
      if(s.phase !== "main" || me === s.turn || a.turn !== s.turnNo) return "It's too late for that trade.";
      if(!a.give){ delete s.counters[me]; return null; }
      var bad = badDeal(a.give, a.want); if(bad) return bad;
      if(!has(d.res, a.give)) return "You don't have that.";
      s.counters[me] = { give:a.give, want:a.want, no:++s.offerNo };
      return null;
    }

    if(me !== s.turn) return "It's " + nm(s, s.turn) + "'s turn.";
    if(a.step !== s.step) return "The game has moved on.";
    var err = turnAct(s, me, d, a);
    if(!err) checkWin(s);
    return err;
  }

  function turnAct(s, me, d, a){
    var main = s.phase === "main", k = a.kind, err;
    switch(a.do){
      case "roll":
        if(s.phase !== "roll") return "You have already rolled.";
        roll(s, 1 + rnd(6), 1 + rnd(6));
        return null;
      case "build":
        if(k !== "road" && k !== "house" && k !== "town") return "Unknown action.";
        if(s.phase === "setup"){
          if(k !== setupKind(s) || spots(s, me, k).indexOf(a.at) < 0) return "You can't build there.";
          placeSetup(s, k, a.at);
          return null;
        }
        var free = s.phase === "roads" && k === "road";
        if(!main && !free) return "You can't build right now.";
        if(!free && !has(d.res, COST[k])) return "You don't have enough resources.";
        if(spots(s, me, k).indexOf(a.at) < 0) return "You can't build there.";
        if(!free) move(d.res, s.bank, COST[k]);
        if(k === "road") s.roads[a.at] = me; else s.homes[a.at] = { p:me, town:k === "town" };
        log(s, nm(s, me) + " built a " + k, me);
        awardPath(s);                                  // a new house can also cut someone's road
        s.offer = null; s.step++;
        if(free && (--s.free <= 0 || !spots(s, me, "road").length)){ s.free = 0; go(s, s.back); }
        return null;
      case "buy":
        if(!main) return "You can't buy right now.";
        if(!s.deck.length) return "No cards left.";
        if(!has(d.res, COST.card)) return "You don't have enough resources.";
        move(d.res, s.bank, COST.card);
        var got = s.deck.pop();
        d.cards.push({ k:got, t:s.turnNo }); d.note = "You bought " + CARDS[got].name + ".";
        log(s, nm(s, me) + " bought a card", me); s.offer = null; s.step++;
        return null;
      case "play": return play(s, me, d, a);
      case "monkey":
        if(s.phase !== "monkey") return "The monkey stays put.";
        if(!Number.isInteger(a.at) || !s.board.hexes[a.at] || a.at === s.board.monkey) return "Pick a different tile.";
        s.board.monkey = a.at;
        var v = victims(s, a.at);
        log(s, nm(s, me) + " moved the monkey", me);
        if(v.length > 1){ go(s, "steal"); return null; }
        if(v.length) steal(s, v[0]);
        go(s, s.back);
        return null;
      case "steal":
        if(s.phase !== "steal" || victims(s, s.board.monkey).indexOf(a.i) < 0) return "Pick someone beside the monkey.";
        steal(s, a.i); go(s, s.back);
        return null;
      case "bank":
        if(!main) return "You can't trade right now.";
        if(!isRes(a.give) || !isRes(a.get) || a.give === a.get) return "Pick two different resources.";
        var r = rate(s, me, a.give);
        if(d.res[a.give] < r) return "You need " + r + " " + RES[a.give].name + ".";
        if(!s.bank[a.get]) return "The bank has no " + RES[a.get].name + " left.";
        d.res[a.give] -= r; s.bank[a.give] += r; d.res[a.get]++; s.bank[a.get]--;
        log(s, nm(s, me) + " swapped " + r + " " + RES[a.give].name + " for 1 " + RES[a.get].name + " at the bank", me);
        s.offer = null; s.step++;
        return null;
      case "offer":
        if(!main) return "You can't trade right now.";
        err = badDeal(a.give, a.want); if(err) return err;
        if(!has(d.res, a.give)) return "You don't have that.";
        s.offer = { give:a.give, want:a.want, yes:{}, no:++s.offerNo }; s.step++;
        return null;
      case "unoffer": s.offer = null; s.step++; return null;
      case "deal":
        if(!main || !s.offer || s.offer.no !== a.offer || !Number.isInteger(a.i) || s.offer.yes[a.i] !== true) return "That offer is gone.";
        if(!has(d.res, s.offer.give) || !has(s.d[a.i].res, s.offer.want)) return "One of you no longer has those resources.";
        swap(s, me, a.i, s.offer.give, s.offer.want); s.step++;
        return null;
      case "take":                                     // accept another player's own offer
        var c = main && Number.isInteger(a.i) && s.counters[a.i];
        if(!c || c.no !== a.offer) return "That offer is gone.";
        if(!has(d.res, c.want) || !has(s.d[a.i].res, c.give)) return "One of you no longer has those resources.";
        swap(s, me, a.i, c.want, c.give); s.step++;
        return null;
      case "end":
        if(!main) return "You can't end your turn yet.";
        newTurn(s, (me + 1) % s.players.length);
        return null;
    }
    return "Unknown action.";
  }

  function canPlay(s, c){ return c.k !== "feast" && !s.played && c.t !== s.turnNo && (s.phase === "roll" || s.phase === "main"); }
  function play(s, me, d, a){
    if(s.phase !== "roll" && s.phase !== "main") return "You can't play a card right now.";
    if(s.played) return "You can only play 1 card each turn.";
    var at = d.cards.findIndex(function(c){ return c.k === a.card && canPlay(s, c); });
    if(at < 0) return "You can't play that card this turn.";
    var back = s.phase, i;
    if(a.card === "harvest"){
      if(!isList(a.res)) return "Pick 2 resources.";
      if(sum(a.res) !== Math.min(2, sum(s.bank))) return "Pick 2 resources.";
      if(!has(s.bank, a.res)) return "The bank doesn't have that.";
    }
    if(a.card === "market" && !isRes(a.r)) return "Pick a resource.";
    if(a.card === "crew" && !spots(s, me, "road").length) return "You have nowhere to build a road.";
    d.cards.splice(at, 1); s.played = true; s.back = back; s.offer = null;
    log(s, nm(s, me) + " played " + CARDS[a.card].name, me);
    if(a.card === "ranger"){ d.rangers++; awardGuard(s, me); go(s, "monkey"); }
    else if(a.card === "crew"){ s.free = Math.min(2, left(s, me, "road")); go(s, "roads"); }
    else if(a.card === "harvest"){ move(s.bank, d.res, a.res); s.step++; }
    else {
      var got = 0;
      for(i=0;i<s.d.length;i++) if(i !== me){ got += s.d[i].res[a.r]; d.res[a.r] += s.d[i].res[a.r]; s.d[i].res[a.r] = 0; }
      log(s, nm(s, me) + " collected " + got + " " + RES[a.r].name, me); s.step++;
    }
    return null;
  }

  // Finishes whatever the game is waiting for, so one missing player can't stop it.
  function skip(s){
    var me = s.turn, uid = s.players[me].uid, pick = function(a){ return a[rnd(a.length)]; }, k;
    function go1(a){ a.step = s.step; return act(s, uid, a); }
    switch(s.phase){
      case "setup": k = setupKind(s); return go1({ do:"build", kind:k, at:pick(spots(s, me, k)) });
      case "roll": return go1({ do:"roll" });
      case "discard":
        Object.keys(s.owe).forEach(function(i){
          var hand = [], out = [0,0,0,0,0];
          s.d[i].res.forEach(function(n, r){ while(n--) hand.push(r); });
          shuffle(hand).slice(0, s.owe[i]).forEach(function(r){ out[r]++; });
          act(s, s.players[i].uid, { do:"discard", res:out });
        });
        return null;
      case "monkey": return go1({ do:"monkey", at:pick(s.board.hexes.map(function(h, i){ return i; }).filter(function(i){ return i !== s.board.monkey; })) });
      case "steal": return go1({ do:"steal", i:pick(victims(s, s.board.monkey)) });
      case "roads": s.free = 0; go(s, s.back); return null;
      case "main": return go1({ do:"end" });
    }
    return null;
  }

  // How good a corner is: the dots on the tiles it touches, and a little more for different kinds of land.
  function worth(size, board, v){
    var kinds = {}, t = 0;
    map(size).verts[v].h.forEach(function(h){ var x = board.hexes[h]; if(x.n){ t += 6 - Math.abs(7 - x.n); kinds[x.r] = 1; } });
    return t + Object.keys(kinds).length * .5;
  }
  function bestCorner(size, board, list){ return list.slice().sort(function(a, b){ return worth(size, board, b) - worth(size, board, a); })[0]; }

  // Plays one step for a computer player. Returns false if the game is waiting for a person.
  function bot(s){
    var free = each(s).filter(function(i){ return isBot(s.players[i]); }), me = s.turn, d = s.d && s.d[me], i, list;
    function go1(i, a){ a.step = s.step; a.turn = s.turnNo; return act(s, s.players[i].uid, a) === null; }
    if(s.phase === "discard"){
      i = free.filter(function(i){ return s.owe[i]; })[0]; if(i == null) return false;
      var out = none(), res = s.d[i].res.slice();
      for(var k=0;k<s.owe[i];k++){ var top = res.indexOf(Math.max.apply(null, res)); res[top]--; out[top]++; }
      return go1(i, { do:"discard", res:out });
    }
    if(s.offer && free.indexOf(me) < 0){
      i = free.filter(function(i){ return !(i in s.offer.yes); })[0];
      return i != null && go1(i, { do:"reply", offer:s.offer.no, yes:has(s.d[i].res, s.offer.want) && sum(s.offer.give) >= sum(s.offer.want) });
    }
    if(s.phase === "over" || s.phase === "lobby" || free.indexOf(me) < 0) return false;
    if(s.phase === "setup" && setupKind(s) === "house") return go1(me, { do:"build", kind:"house", at:bestCorner(s.size, s.board, shuffle(spots(s, me, "house"))) });
    if(s.phase === "monkey"){
      list = s.board.hexes.map(function(h, i){ return i; }).filter(function(i){
        var on = map(s.size).hexes[i].v.map(function(v){ return s.homes[v]; }).filter(Boolean);
        return i !== s.board.monkey && on.length && on.every(function(h){ return h.p !== me; });
      });
      if(list.length) return go1(me, { do:"monkey", at:list[rnd(list.length)] });
    }
    if(s.phase === "main"){
      var houses = spots(s, me, "house"), kind = ["town", "house", "road"].filter(function(k){ return has(d.res, COST[k]) && spots(s, me, k).length && (k !== "road" || !houses.length); })[0];
      if(kind){ list = shuffle(spots(s, me, kind)); return go1(me, { do:"build", kind:kind, at:kind === "road" ? list[0] : bestCorner(s.size, s.board, list) }); }
      if(s.deck.length && has(d.res, COST.card)) return go1(me, { do:"buy" });
      var give = d.res.findIndex(function(n, r){ return n > rate(s, me, r); }), get = d.res.findIndex(function(n, r){ return !n && s.bank[r]; });
      if(give >= 0 && get >= 0) return go1(me, { do:"bank", give:give, get:get });
      var c = d.cards.filter(function(c){ return c.k === "ranger" && canPlay(s, c); })[0];
      if(c) return go1(me, { do:"play", card:"ranger" });
    }
    return skip(s) === null;
  }
  function none(){ return [0,0,0,0,0]; }

  // An action from the host screen's own buttons.
  function host(s, a){
    if(a.do === "guide"){ s.guide = !s.guide; return null; }
    if(a.do === "remove"){ if(s.phase === "lobby") s.players.splice(a.i, 1); return null; }
    if(a.do === "goal"){ if(s.phase === "lobby" && GOALS.indexOf(a.n) >= 0) s.goal = a.n; return null; }
    if(a.do === "start") return s.phase === "lobby" ? start(s) : null;
    if(a.do === "skip") return a.step === s.step ? skip(s) : null;
    if(a.do === "claim"){
      var c = s.claims.filter(function(c){ return c.uid === a.uid; })[0];
      s.claims = s.claims.filter(function(c){ return c.uid !== a.uid; });
      if(c && a.ok && s.players[c.i]) s.players[c.i].uid = c.uid;
      return null;
    }
    if(a.do === "lobby"){
      var keep = { guide:s.guide, players:s.players.filter(function(p){ return !isBot(p); }), goal:s.goal, step:s.step + 1 };
      Object.keys(s).forEach(function(k){ delete s[k]; });
      Object.assign(s, create(), keep);
      return null;
    }
    return "Unknown action.";
  }

  // Everything one screen may show. uid null = a screen with no seat.
  function view(s, uid, online){
    var me = uid == null ? -1 : seatOf(s, uid), over = s.phase === "over", play = s.phase !== "lobby";
    var v = {
      phase:s.phase, step:s.step, guide:s.guide, min:MIN, max:MAX, goal:s.goal, me:null,
      players:s.players.map(function(p, i){
        var o = { name:p.name, bot:isBot(p), online:isBot(p) || (online ? !!online(p.uid) : true) };
        if(play){
          var d = s.d[i];
          o.hand = sum(d.res); o.cards = d.cards.length; o.rangers = d.rangers; o.road = s.len ? s.len[i] : 0; o.points = points(s, i, over);
          if(over) o.feasts = d.cards.filter(function(c){ return c.k === "feast"; }).length;
        }
        return o;
      })
    };
    if(!play){ if(me >= 0) v.me = { i:me }; return v; }
    v.size = s.size; v.board = s.board; v.roads = s.roads; v.homes = s.homes; v.turn = s.turn; v.turnNo = s.turnNo;
    v.dice = s.dice; v.gain = s.gain; v.path = s.path; v.guard = s.guard; v.log = s.log.slice(0, 12); v.bank = s.bank; v.deck = s.deck.length;
    v.owe = Object.keys(s.owe).map(Number); v.winner = s.winner; v.offer = s.offer; v.counters = s.counters; v.free = s.free;
    if(s.phase === "setup") v.kind = setupKind(s);
    if(s.phase === "steal") v.victims = victims(s, s.board.monkey);
    if(me >= 0){
      var d = s.d[me], mine = me === s.turn, m = v.me = { i:me, res:d.res, points:points(s, me, true), note:d.note, owe:s.owe[me] || 0 };
      m.cards = d.cards.map(function(c){ return { k:c.k, ok:mine && canPlay(s, c), fresh:c.t === s.turnNo }; });
      m.rate = RES.map(function(_, r){ return rate(s, me, r); });
      m.can = {};
      if(mine) ["road","house","town"].forEach(function(k){
        var on = s.phase === "setup" ? k === v.kind : s.phase === "main" || s.phase === "roads" && k === "road";
        m.can[k] = on ? spots(s, me, k) : [];
      });
    } else if(uid != null){
      v.claimed = s.claims.some(function(c){ return c.uid === uid; });
    }
    return v;
  }

  return { create:create, act:act, host:host, view:view, bot:bot, worth:worth, bestCorner:bestCorner, map:map, roll:roll, points:points, pathLength:pathLength, spots:spots, rate:rate, awardPath:awardPath,
    RES:RES, CARDS:CARDS, COST:COST, STOCK:STOCK, SETS:SETS, GOALS:GOALS, JUNGLE:JUNGLE, MIN:MIN, MAX:MAX };
})();
if(typeof module !== "undefined") module.exports = Rules;
