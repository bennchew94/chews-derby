/* The rules of Chew's Liar Dice, with no screen or network code.
   The host screen owns one state object `s`. The dice are secret, so phones are only ever sent
   view(s, uid), which holds that player's own dice and nobody else's until a bid is called. */
var Rules = (function(){
  "use strict";
  var MIN = 2, MAX = 10, DICE = 5, LIVES = 5, QUICK = 3;
  var ONE = ["", "one", "two", "three", "four", "five", "six"], MANY = ["", "ones", "twos", "threes", "fours", "fives", "sixes"];

  function rnd(n){                                     // every number equally likely
    var top = Math.floor(4294967296 / n) * n, x;
    do x = crypto.getRandomValues(new Uint32Array(1))[0]; while(x >= top);
    return x % n;
  }
  function shuffle(a){ a = a.slice(); for(var i=a.length-1;i>0;i--){ var j=rnd(i+1), t=a[i]; a[i]=a[j]; a[j]=t; } return a; }
  function cleanName(x){ return String(x == null ? "" : x).replace(/\s+/g," ").trim().slice(0,14); }
  function sum(a){ return a.reduce(function(t, x){ return t + x; }, 0); }
  function say(n, f){ return n + " " + (n === 1 ? ONE : MANY)[f]; }

  // Tutorial mode: computer players take the empty seats, and leave when the game ends.
  var BOTS = ["Robo Ali", "Robo Bee", "Robo Chong", "Robo Devi"];
  function isBot(p){ return /^bot/.test(p.uid); }
  function fill(s){ if(s.guide && s.players.length) for(var i=0;s.players.length<3;i++) s.players.push({ uid:"bot" + i, name:BOTS[i] }); }

  function create(){ return { phase:"lobby", step:1, guide:false, wild:true, quick:false, players:[], claims:[] }; }
  function seatOf(s, uid){ for(var i=0;i<s.players.length;i++) if(s.players[i].uid === uid) return i; return -1; }
  function go(s, phase){ s.phase = phase; s.step++; }

  function start(s){
    fill(s);
    if(s.players.length < MIN) return "You need at least " + MIN + " players.";
    s.players = shuffle(s.players);
    s.left = s.players.map(function(){ return s.quick ? QUICK : LIVES; });  // lives each player still has
    s.out = [];                                        // who is out, first out first
    s.round = 0; s.turn = 0; s.winner = null; s.claims = [];
    roll(s);
    return null;
  }
  function shake(){ var h = []; for(var i=0;i<DICE;i++) h.push(1 + rnd(6)); return h.sort(); }
  function roll(s){
    s.prev = s.round > 0 ? s.hands : null; s.rerolled = [];
    s.hands = s.left.map(function(n){ return n ? shake() : []; });
    s.total = sum(s.hands.map(function(h){ return h.length; })); s.bid = null; s.log = []; s.report = null; s.round++;
    go(s, "bid");
  }
  function after(s, i){ do i = (i + 1) % s.players.length; while(!s.left[i]); return i; }

  // A bid beats the last one with more dice, or with the same number of dice and a higher face.
  function beats(n, f, bid){ return !bid || n > bid.n || n === bid.n && f > bid.f; }
  function least(f, bid){ return !bid ? 1 : f > bid.f ? bid.n : bid.n + 1; }       // fewest dice you can bid on this face
  function hit(d, f, wild){ return d === f || wild && d === 1; }
  function count(dice, f, wild){ return dice.filter(function(d){ return hit(d, f, wild); }).length; }

  function bid(s, me, a){
    if(!Number.isInteger(a.n) || !Number.isInteger(a.f) || a.n < 1 || a.f < 1 || a.f > 6) return "Unknown bid.";
    if(a.n > s.total) return "There are only " + s.total + " dice.";
    if(!beats(a.n, a.f, s.bid)) return "Bid higher than " + say(s.bid.n, s.bid.f) + ".";
    s.bid = { p:me, n:a.n, f:a.f }; s.log.push(s.bid);
    s.turn = after(s, me); s.step++;
    return null;
  }
  // A player may shake again, once a round and before their first bid, if all their dice are the same
  // ("same") or they got exactly the dice they had last round ("repeat").
  function canReroll(s, me){
    var h = s.hands[me], old = s.prev && s.prev[me];
    if(s.phase !== "bid" || !h.length || (s.rerolled || []).indexOf(me) >= 0 || s.log.some(function(b){ return b.p === me; })) return null;
    return h.every(function(d){ return d === h[0]; }) ? "same" : old && old.join() === h.join() ? "repeat" : null;
  }
  // It leaves s.step alone, so it never disturbs the player who is busy bidding.
  function reroll(s, me){
    if(!canReroll(s, me)) return "You can't reshuffle these dice.";
    s.hands[me] = shake(); s.rerolled = (s.rerolled || []).concat(me);
    return null;
  }
  function liar(s, me){
    if(!s.bid) return "Nobody has bid yet.";
    var b = s.bid, real = sum(s.hands.map(function(h){ return count(h, b.f, s.wild); }));
    var loser = real >= b.n ? me : b.p;
    s.left[loser]--;
    if(!s.left[loser]) s.out.push(loser);
    s.report = { by:me, count:real, loser:loser };
    go(s, "reveal");
    return null;
  }
  function next(s){
    if(s.phase !== "reveal") return "Nothing to continue.";
    var l = s.report.loser, alive = s.left.filter(Boolean).length;
    if(alive === 1){ s.winner = s.left.findIndex(Boolean); go(s, "over"); return null; }
    s.turn = s.left[l] ? l : after(s, l);              // whoever lost the life bids first
    roll(s);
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
      if(me >= 0 || s.phase === "lobby" || !Number.isInteger(a.i) || !s.players[a.i] || isBot(s.players[a.i])) return "That seat is not free.";
      s.claims = s.claims.filter(function(c){ return c.uid !== uid; });
      if(s.claims.length < 10) s.claims.push({ uid:uid, i:a.i });
      return null;
    }
    if(me < 0) return "You are not in this game.";
    if(a.step !== s.step) return "The game has moved on.";
    if(a.do === "next") return next(s);
    if(a.do === "reroll") return reroll(s, me);
    if(s.phase !== "bid" || a.do !== "bid" && a.do !== "liar") return "You can't do that right now.";
    if(me !== s.turn) return "It's " + s.players[s.turn].name + "'s turn.";
    return a.do === "bid" ? bid(s, me, a) : liar(s, me);
  }

  // The chance that at least `need` of `n` hidden dice match.
  function chance(need, n, p){
    if(need <= 0) return 1;
    var t = 0, c = Math.pow(1 - p, n);                 // c = chance of exactly k
    for(var k=0;k<need && k<=n;k++){ t += c; c *= (n - k) / (k + 1) * p / (1 - p); }
    return Math.max(0, 1 - t);
  }
  // A sensible move for a player who knows only their own dice `h`. x = {total, bid, wild}; rand adds bluffs.
  function advise(h, x, rand){
    var best = null;
    function odds(n, f){ return chance(n - count(h, f, x.wild), x.total - h.length, x.wild && f !== 1 ? 1/3 : 1/6); }
    for(var f=1;f<=6;f++) for(var n=least(f, x.bid), top=x.bid ? n + 1 : x.total; n<=top && n<=x.total; n++){
      var o = odds(n, f);
      // Opening: the highest bid that is still likely to be true. Later: the raise most likely to be true.
      var worth = (x.bid ? o : o >= .6 ? 1 + n + o : o) + (rand ? rand() * .3 : 0);
      if(!best || worth > best.worth) best = { do:"bid", n:n, f:f, odds:o, worth:worth };
    }
    if(!x.bid) return best;
    var now = odds(x.bid.n, x.bid.f);
    // A raise often gets away even when it isn't true, so only call when that looks clearly better.
    return !best || 1 - now > .35 + .65 * best.odds ? { do:"liar", odds:1 - now } : best;
  }
  // Plays for someone who is away. It uses only what that player could see.
  function skip(s, rand){
    if(s.phase === "reveal") return next(s);
    if(s.phase !== "bid") return null;
    var m = advise(s.hands[s.turn], s, rand);
    return m.do === "liar" ? liar(s, s.turn) : bid(s, s.turn, m);
  }
  // Plays one step for a computer player. Returns false if the game is waiting for a person.
  function bot(s){ return s.phase === "bid" && isBot(s.players[s.turn]) && skip(s, Math.random) === null; }

  // An action from the host screen's own buttons.
  function host(s, a){
    if(a.do === "guide"){ s.guide = !s.guide; return null; }
    if(a.do === "wild" || a.do === "quick"){ if(s.phase === "lobby") s[a.do] = !s[a.do]; return null; }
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
      var keep = { guide:s.guide, wild:s.wild, quick:s.quick, players:s.players.filter(function(p){ return !isBot(p); }), step:s.step + 1 };
      Object.keys(s).forEach(function(k){ delete s[k]; });
      Object.assign(s, create(), keep);
      return null;
    }
    return "Unknown action.";
  }

  function view(s, uid, online){
    var me = uid == null ? -1 : seatOf(s, uid), lobby = s.phase === "lobby";
    var v = {
      phase:s.phase, step:s.step, guide:s.guide, wild:s.wild, quick:s.quick, min:MIN, max:MAX, me:me >= 0 ? { i:me } : null,
      players:s.players.map(function(p, i){
        var o = { name:p.name, bot:isBot(p), online:isBot(p) || (online ? !!online(p.uid) : true) };
        if(!lobby) o.left = s.left[i];
        return o;
      })
    };
    if(lobby) return v;
    v.round = s.round; v.turn = s.turn; v.total = s.total; v.bid = s.bid; v.log = s.log; v.out = s.out;
    v.rerolled = s.rerolled || [];                     // everyone is told who reshuffled, but not why
    if(me >= 0){ v.me.dice = s.hands[me]; v.me.reroll = canReroll(s, me); }
    else if(uid != null) v.claimed = s.claims.some(function(c){ return c.uid === uid; });
    if(s.phase !== "bid"){ v.hands = s.hands; v.report = s.report; v.winner = s.winner; }
    return v;
  }

  return { create:create, act:act, host:host, view:view, bot:bot, advise:advise, chance:chance, beats:beats, least:least, count:count, hit:hit, say:say,
    ONE:ONE, MANY:MANY, MIN:MIN, MAX:MAX, DICE:DICE, LIVES:LIVES, QUICK:QUICK };
})();
if(typeof module !== "undefined") module.exports = Rules;
