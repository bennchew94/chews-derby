/* The rules of Chew's Shophouse, with no screen or network code.
   The host screen owns one state object `s`. Nothing here is secret, so view(s, uid) shows every
   board to everyone and only leaves out what is still in the bag. */
var Rules = (function(){
  "use strict";
  var MIN = 2, MAX = 6, N = 5, TABLE = -1, BROKEN = -1;
  var TILES = ["Jade", "Rose", "Cobalt", "Saffron", "Ebony"];
  var LOSS = [1, 1, 2, 2, 3, 3];                       // points lost for each broken tile, in order
  var BONUS = { row:3, col:6, tile:10 };

  function rnd(n){ return crypto.getRandomValues(new Uint32Array(1))[0] % n; }
  function shuffle(a){ a = a.slice(); for(var i=a.length-1;i>0;i--){ var j=rnd(i+1), t=a[i]; a[i]=a[j]; a[j]=t; } return a; }
  function cleanName(x){ return String(x == null ? "" : x).replace(/\s+/g," ").trim().slice(0,14); }
  // The floor pattern: every tile once in each row and column, stepping two along each row.
  function colOf(row, c){ return (c + 2 * row) % N; }
  function tileAt(row, col){ return (col + 3 * row) % N; }
  function int(x, lo, hi){ return Number.isInteger(x) && x >= lo && x <= hi; }

  // Tutorial mode: computer players take the empty seats, and leave when the game ends.
  var BOTS = ["Robo Ali", "Robo Bee", "Robo Chong", "Robo Devi"];
  function isBot(p){ return /^bot/.test(p.uid); }
  function fill(s){ if(s.guide && s.players.length) for(var i=0;s.players.length<3;i++) s.players.push({ uid:"bot" + i, name:BOTS[i] }); }

  function create(){ return { phase:"lobby", step:1, guide:false, players:[], claims:[] }; }
  function seatOf(s, uid){ for(var i=0;i<s.players.length;i++) if(s.players[i].uid === uid) return i; return -1; }
  function go(s, phase){ s.phase = phase; s.step++; }

  function start(s){
    fill(s);
    var n = s.players.length, each = n > 4 ? 40 : 20;
    if(n < MIN) return "You need at least " + MIN + " players.";
    s.players = shuffle(s.players);
    s.bag = []; s.used = [];
    for(var c=0;c<N;c++) for(var i=0;i<each;i++) s.bag.push(c);
    s.bag = shuffle(s.bag);
    s.b = s.players.map(function(){
      return { rows:[0,1,2,3,4].map(function(){ return { c:-1, n:0 }; }), floor:[0,1,2,3,4].map(function(){ return [0,0,0,0,0]; }), broken:[], score:0 };
    });
    s.round = 0; s.first = 0; s.last = null; s.report = null; s.winners = null; s.claims = [];
    deal(s);
    return null;
  }
  // Fills the crates for a new round. Returns false if there are no tiles left at all.
  function deal(s){
    var crates = 2 * s.players.length + 1;
    s.crates = [];
    for(var i=0;i<crates;i++){
      var t = [];
      while(t.length < 4){
        if(!s.bag.length){ if(!s.used.length) break; s.bag = shuffle(s.used); s.used = []; }
        t.push(s.bag.pop());
      }
      s.crates.push(t.sort());
    }
    if(!s.crates[0].length) return false;
    s.table = [0,0,0,0,0]; s.cat = true;               // the lucky cat waits on the table for the first to take from it
    s.round++; s.turn = s.first; s.last = null;
    go(s, "take");
    return true;
  }

  function fits(b, row, c){
    if(row === BROKEN) return true;
    var r = b.rows[row];
    return r.n <= row && (r.n === 0 || r.c === c) && !b.floor[row][colOf(row, c)];
  }
  function take(s, me, a){
    if(!int(a.from, TABLE, s.crates.length - 1) || !int(a.c, 0, N - 1) || !int(a.row, BROKEN, N - 1)) return "Unknown move.";
    var b = s.b[me], crate = a.from === TABLE ? null : s.crates[a.from];
    var n = crate ? crate.filter(function(x){ return x === a.c; }).length : s.table[a.c];
    if(!n) return "Those tiles are gone.";
    if(!fits(b, a.row, a.c)) return "Those tiles don't fit in that row.";
    var cat = !crate && s.cat;
    if(crate){ crate.forEach(function(x){ if(x !== a.c) s.table[x]++; }); s.crates[a.from] = []; }
    else {
      s.table[a.c] = 0;
      if(cat){ s.cat = false; s.first = me; b.broken.push("cat"); }
    }
    var fit = 0;
    if(a.row !== BROKEN){ var r = b.rows[a.row]; fit = Math.min(n, a.row + 1 - r.n); r.c = a.c; r.n += fit; }
    for(var k=fit;k<n;k++) b.broken.push(a.c);
    s.last = { p:me, c:a.c, n:n, row:a.row, from:a.from, cat:cat };
    if(s.crates.some(function(t){ return t.length; }) || s.table.some(Boolean)){ s.turn = (s.turn + 1) % s.players.length; s.step++; }
    else layFloors(s);
    return null;
  }

  function run(f, row, col, dr, dc){
    var n = 0;
    for(var r=row+dr, c=col+dc; r>=0 && c>=0 && r<N && c<N && f[r][c]; r+=dr, c+=dc) n++;
    return n;
  }
  function gain(f, row, col){                          // points for the tile just laid
    var h = run(f, row, col, 0, 1) + run(f, row, col, 0, -1), v = run(f, row, col, 1, 0) + run(f, row, col, -1, 0);
    return (h ? h + 1 : 0) + (v ? v + 1 : 0) || 1;
  }
  function lossOf(broken){ return broken.reduce(function(t, _, i){ return t + (LOSS[i] || 0); }, 0); }
  function rowsDone(b){ return b.floor.filter(function(r){ return r.every(Boolean); }).length; }
  function bonus(b){
    var cols = 0, sets = 0;
    for(var i=0;i<N;i++){
      if(b.floor.every(function(r){ return r[i]; })) cols++;
      if(b.floor.every(function(r, k){ return r[colOf(k, i)]; })) sets++;
    }
    return { rows:rowsDone(b), cols:cols, sets:sets, total:rowsDone(b) * BONUS.row + cols * BONUS.col + sets * BONUS.tile };
  }
  // End of a round: every full row lays one tile, then broken tiles cost points.
  function layFloors(s){
    s.report = s.b.map(function(b){
      var won = 0, laid = [];
      b.rows.forEach(function(r, k){
        if(r.n !== k + 1) return;
        var col = colOf(k, r.c); b.floor[k][col] = 1;
        var g = gain(b.floor, k, col); won += g; laid.push([k, col, g]);
        for(var i=0;i<k;i++) s.used.push(r.c);
        r.c = -1; r.n = 0;
      });
      var lost = lossOf(b.broken), before = b.score;
      b.broken.forEach(function(x){ if(x !== "cat") s.used.push(x); });
      b.broken = []; b.score = Math.max(0, b.score + won - lost);
      return { won:won, lost:lost, laid:laid, before:before };
    });
    if(s.b.some(rowsDone)) finish(s); else go(s, "laid");
  }
  function finish(s){
    s.final = s.b.map(function(b){ var x = bonus(b); b.score += x.total; return x; });
    var best = s.b.map(function(b, i){ return i; }).sort(function(i, j){ return s.b[j].score - s.b[i].score || s.final[j].rows - s.final[i].rows; });
    s.winners = best.filter(function(i){ return s.b[i].score === s.b[best[0]].score && s.final[i].rows === s.final[best[0]].rows; });
    go(s, "over");
  }
  function next(s){ if(s.phase !== "laid") return "Nothing to continue."; if(!deal(s)) finish(s); return null; }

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
    if(a.step !== s.step) return "The game has moved on.";
    if(a.do === "next") return next(s);
    if(a.do !== "take" || s.phase !== "take") return "You can't do that right now.";
    if(me !== s.turn) return "It's " + s.players[s.turn].name + "'s turn.";
    return take(s, me, a);
  }

  function moves(s, me){
    var out = [];
    function add(from, c){ for(var r=BROKEN;r<N;r++) if(fits(s.b[me], r, c)) out.push({ do:"take", from:from, c:c, row:r }); }
    s.crates.forEach(function(t, i){ t.forEach(function(c, k){ if(t.indexOf(c) === k) add(i, c); }); });
    s.table.forEach(function(n, c){ if(n) add(TABLE, c); });
    return out;
  }
  // The move that breaks the fewest tiles and leaves the fewest gaps. `list` narrows the choice.
  function best(s, me, list){
    var out = null, low = 1e9;
    (list || moves(s, me)).forEach(function(m){
      var n = m.from === TABLE ? s.table[m.c] : s.crates[m.from].filter(function(x){ return x === m.c; }).length;
      var room = m.row === BROKEN ? 0 : m.row + 1 - s.b[me].rows[m.row].n, lost = Math.max(0, n - room), gap = Math.max(0, room - n);
      var cost = lost * 10 + gap * 2 - (m.row === BROKEN ? 0 : m.row * .3) + (m.from === TABLE && s.cat ? 1 : 0);
      if(cost < low){ low = cost; out = { do:"take", from:m.from, c:m.c, row:m.row, n:n, lost:lost, gap:gap }; }
    });
    return out;
  }
  // Plays for someone who is away.
  function skip(s){
    if(s.phase === "laid") return next(s);
    return s.phase === "take" ? take(s, s.turn, best(s, s.turn)) : null;
  }
  // Plays one step for a computer player. Returns false if the game is waiting for a person.
  function bot(s){ return s.phase === "take" && isBot(s.players[s.turn]) && skip(s) === null; }

  // An action from the host screen's own buttons.
  function host(s, a){
    if(a.do === "guide"){ s.guide = !s.guide; return null; }
    if(a.do === "remove"){ if(s.phase === "lobby") s.players.splice(a.i, 1); return null; }
    if(a.do === "start") return s.phase === "lobby" ? start(s) : null;
    if(a.do === "next") return a.step === s.step ? next(s) : null;
    if(a.do === "skip") return a.step === s.step ? skip(s) : null;
    if(a.do === "claim"){
      var c = s.claims.filter(function(c){ return c.uid === a.uid; })[0];
      s.claims = s.claims.filter(function(c){ return c.uid !== a.uid; });
      if(c && a.ok && s.players[c.i]) s.players[c.i].uid = c.uid;
      return null;
    }
    if(a.do === "lobby"){
      var keep = { guide:s.guide, players:s.players.filter(function(p){ return !isBot(p); }), step:s.step + 1 };
      Object.keys(s).forEach(function(k){ delete s[k]; });
      Object.assign(s, create(), keep);
      return null;
    }
    return "Unknown action.";
  }

  function view(s, uid, online){
    var me = uid == null ? -1 : seatOf(s, uid);
    var v = {
      phase:s.phase, step:s.step, guide:s.guide, min:MIN, max:MAX, me:me >= 0 ? { i:me } : null,
      players:s.players.map(function(p, i){
        var o = { name:p.name, bot:isBot(p), online:isBot(p) || (online ? !!online(p.uid) : true) };
        return s.phase === "lobby" ? o : Object.assign(o, s.b[i]);
      })
    };
    if(s.phase === "lobby") return v;
    v.crates = s.crates; v.table = s.table; v.cat = s.cat; v.round = s.round; v.turn = s.turn; v.first = s.first; v.last = s.last;
    if(s.phase === "laid" || s.phase === "over") v.report = s.report;
    if(s.phase === "over"){ v.winners = s.winners; v.final = s.final; }
    if(me < 0 && uid != null) v.claimed = s.claims.some(function(c){ return c.uid === uid; });
    return v;
  }

  return { create:create, act:act, host:host, view:view, bot:bot, best:best, fits:fits, moves:moves, gain:gain, bonus:bonus, colOf:colOf, tileAt:tileAt, lossOf:lossOf,
    TILES:TILES, LOSS:LOSS, BONUS:BONUS, N:N, TABLE:TABLE, BROKEN:BROKEN, MIN:MIN, MAX:MAX };
})();
if(typeof module !== "undefined") module.exports = Rules;
