/* The Avalon rules, with no screen or network code.
   The host screen owns one state object `s`. Everyone else only ever gets view(s, uid),
   which leaves out anything that player should not know. */
var Rules = (function(){
  "use strict";
  var MIN = 5, MAX = 10;
  var EVIL = {5:2, 6:2, 7:3, 8:3, 9:3, 10:4};
  var TEAM = {5:[2,3,2,3,3], 6:[2,3,4,3,4], 7:[2,3,3,4,4], 8:[3,4,4,5,5], 9:[3,4,4,5,5], 10:[3,4,4,5,5]};
  var MAX_REJECTS = 5;
  var ROLES = {
    merlin:  {name:"Merlin", icon:"🧙", good:true, text:"You know who is evil. Guide the good side, but if the Assassin works out who you are, evil wins."},
    percival:{name:"Percival", icon:"🛡️", good:true, text:"You know who Merlin is. Help protect them."},
    servant: {name:"Loyal Servant", icon:"⚔️", good:true, text:"You only know that you are good. Watch the votes and find the evil players."},
    assassin:{name:"Assassin", icon:"🗡️", good:false, text:"Make quests fail. If good wins three quests, you get one guess at who Merlin is."},
    morgana: {name:"Morgana", icon:"🔮", good:false, text:"Make quests fail. You look like Merlin to Percival."},
    mordred: {name:"Mordred", icon:"👑", good:false, text:"Make quests fail. Merlin does not know that you are evil."},
    oberon:  {name:"Oberon", icon:"🌫️", good:false, text:"Make quests fail. You and the other evil players do not know each other."},
    minion:  {name:"Minion of Mordred", icon:"👹", good:false, text:"Make quests fail without being caught."}
  };

  function rnd(n){ return crypto.getRandomValues(new Uint32Array(1))[0] % n; }
  function shuffle(a){ a = a.slice(); for(var i=a.length-1;i>0;i--){ var j=rnd(i+1), t=a[i]; a[i]=a[j]; a[j]=t; } return a; }
  function cleanName(x){ return String(x == null ? "" : x).replace(/\s+/g," ").trim().slice(0,14); }

  // Tutorial mode: computer players take the empty seats, and leave when the game ends.
  var BOTS = ["Robo Ali", "Robo Bee", "Robo Chong", "Robo Devi"];
  function isBot(p){ return /^bot/.test(p.uid); }
  function fill(s){ if(s.guide && s.players.length) for(var i=0;s.players.length<MIN;i++) s.players.push({ uid:"bot" + i, name:BOTS[i] }); }

  function create(){ return { phase:"lobby", step:1, guide:false, players:[], opts:{}, claims:[] }; }

  // opts holds only what the host changed; everything else follows the player count.
  function isOn(opts, role, n){
    if(typeof opts[role] === "boolean") return opts[role];
    return role === "mordred" ? n >= 7 : role === "oberon" ? n >= 10 : true;
  }
  function roleList(n, opts){
    n = Math.max(MIN, Math.min(MAX, n));
    var evil = ["assassin"], good = ["merlin"];
    ["morgana","mordred","oberon"].forEach(function(r){ if(isOn(opts, r, n) && evil.length < EVIL[n]) evil.push(r); });
    while(evil.length < EVIL[n]) evil.push("minion");
    if(isOn(opts, "percival", n)) good.push("percival");
    while(good.length < n - EVIL[n]) good.push("servant");
    return good.concat(evil);
  }

  function go(s, phase){ s.phase = phase; s.step++; }
  function newTeam(s){ s.team = []; s.votes = {}; s.cards = {}; go(s, "team"); }
  function nextLeader(s){ s.leader = (s.leader + 1) % s.players.length; }
  function end(s, winner, reason){ s.winner = winner; s.reason = reason; go(s, "over"); }
  function teamSize(s){ return TEAM[s.players.length][s.quest]; }
  function failsNeeded(n, quest){ return n >= 7 && quest === 3 ? 2 : 1; }
  function wins(s, ok){ return s.results.filter(function(r){ return r.ok === ok; }).length; }
  function seatOf(s, uid){ for(var i=0;i<s.players.length;i++) if(s.players[i].uid === uid) return i; return -1; }
  function count(o){ return Object.keys(o).length; }

  function start(s){
    fill(s);
    var n = s.players.length;
    if(n < MIN) return "You need at least " + MIN + " players.";
    s.deck = roleList(n, s.opts);
    s.roles = shuffle(s.deck);
    s.leader = rnd(n); s.quest = 0; s.rejects = 0; s.results = [];
    s.seen = {}; s.team = []; s.votes = {}; s.cards = {}; s.lastVote = null;
    s.winner = s.reason = s.guess = null; s.claims = [];
    go(s, "night");
    return null;
  }

  // Moves past a result screen (or past the role reveal if someone is stuck).
  function advance(s){
    if(s.phase === "night"){ newTeam(s); return null; }
    if(s.phase === "voted"){
      if(s.lastVote.ok) go(s, "quest");
      else if(s.rejects >= MAX_REJECTS) end(s, "evil", "Five teams in a row were rejected.");
      else { nextLeader(s); newTeam(s); }
      return null;
    }
    if(s.phase === "quested"){
      if(wins(s, false) >= 3) end(s, "evil", "Three quests failed.");
      else if(wins(s, true) >= 3) go(s, "assassin");
      else { s.quest++; nextLeader(s); newTeam(s); }
      return null;
    }
    return "Nothing to continue.";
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
    var me = seatOf(s, uid), n = s.players.length;
    if(a.do === "claim"){
      if(me >= 0 || s.phase === "lobby" || !Number.isInteger(a.i) || !s.players[a.i]) return "That seat is not free.";
      s.claims = s.claims.filter(function(c){ return c.uid !== uid; });
      if(s.claims.length < 10) s.claims.push({ uid:uid, i:a.i });
      return null;
    }
    if(me < 0) return "You are not in this game.";
    if(a.do === "leave"){ if(s.phase !== "lobby") return "The game has already started."; s.players.splice(me, 1); return null; }
    if(a.step !== s.step) return "The game has moved on.";
    var leader = me === s.leader;
    switch(a.do){
      case "seen":
        if(s.phase !== "night") return "Too late.";
        s.seen[me] = 1;
        if(count(s.seen) === n) newTeam(s);
        return null;
      case "pick":
        if(s.phase !== "team" || !leader) return "Only the leader picks the team.";
        if(!Number.isInteger(a.i) || !s.players[a.i]) return "Unknown player.";
        var at = s.team.indexOf(a.i);
        if(at >= 0) s.team.splice(at, 1);
        else if(s.team.length >= teamSize(s)) return "The team is full. Tap someone to take them off.";
        else s.team.push(a.i);
        return null;
      case "propose":
        if(s.phase !== "team" || !leader) return "Only the leader picks the team.";
        if(s.team.length !== teamSize(s)) return "Pick " + teamSize(s) + " players.";
        go(s, "vote");
        return null;
      case "vote":
        if(s.phase !== "vote") return "Voting is closed.";
        s.votes[me] = a.yes === true;
        if(count(s.votes) === n){
          var yes = Object.keys(s.votes).filter(function(k){ return s.votes[k]; }).length;
          var ok = yes * 2 > n;                       // a tie is a rejection
          s.lastVote = { ok:ok, yes:yes, no:n - yes, votes:s.votes };
          s.rejects = ok ? 0 : s.rejects + 1;
          go(s, "voted");
        }
        return null;
      case "card":
        if(s.phase !== "quest" || s.team.indexOf(me) < 0) return "You are not on this quest.";
        if(me in s.cards) return "You have already played your card.";
        if(a.ok !== true && ROLES[s.roles[me]].good) return "Good players must play Success.";
        s.cards[me] = a.ok === true;
        if(count(s.cards) === s.team.length){
          var fails = Object.keys(s.cards).filter(function(k){ return !s.cards[k]; }).length;
          s.results.push({ ok:fails < failsNeeded(n, s.quest), fails:fails, team:s.team.slice().sort(function(x,y){ return x-y; }), leader:s.leader });
          go(s, "quested");
        }
        return null;
      case "next":
        if(!leader || (s.phase !== "voted" && s.phase !== "quested")) return "Only the leader can continue.";
        return advance(s);
      case "stab":
        if(s.phase !== "assassin" || s.roles[me] !== "assassin") return "Only the Assassin chooses.";
        if(targets(s, me).indexOf(a.i) < 0) return "Pick another player.";
        s.guess = a.i;
        if(s.roles[a.i] === "merlin") end(s, "evil", "The Assassin found Merlin.");
        else end(s, "good", "Three quests succeeded and Merlin stayed hidden.");
        return null;
    }
    return "Unknown action.";
  }

  // Plays one step for a computer player. Returns false if the game is waiting for a person.
  function bot(s){
    var n = s.players.length, last = s.rejects === MAX_REJECTS - 1;
    var free = s.players.map(function(p, i){ return i; }).filter(function(i){ return isBot(s.players[i]); });
    function evil(i){ return !ROLES[s.roles[i]].good; }
    function go1(i, a){ a.step = s.step; return act(s, s.players[i].uid, a) === null; }
    var i, lead = free.indexOf(s.leader) >= 0;
    if(s.phase === "night"){ i = free.filter(function(i){ return !s.seen[i]; })[0]; return i != null && go1(i, { do:"seen" }); }
    if(s.phase === "team" && lead){
      var bad = knows(s, s.leader).list.filter(function(k){ return k.tag === "Evil"; }).map(function(k){ return k.i; });
      var rest = shuffle(s.players.map(function(p, i){ return i; }).filter(function(i){ return i !== s.leader; }));
      rest.sort(function(a, b){ return bad.indexOf(a) >= 0 ? 1 : bad.indexOf(b) >= 0 ? -1 : 0; });
      s.team = [s.leader].concat(rest).slice(0, teamSize(s));
      return go1(s.leader, { do:"propose" });
    }
    if(s.phase === "vote"){
      i = free.filter(function(i){ return !(i in s.votes); })[0]; if(i == null) return false;
      var on = s.team.some(evil), yes = last || (evil(i) ? on || rnd(10) < 4 : s.roles[i] === "merlin" ? !on || rnd(10) < 3 : s.team.indexOf(i) >= 0 || rnd(10) < 6);
      return go1(i, { do:"vote", yes:yes });
    }
    if(s.phase === "quest"){ i = free.filter(function(i){ return s.team.indexOf(i) >= 0 && !(i in s.cards); })[0]; return i != null && go1(i, { do:"card", ok:!evil(i) || rnd(10) < 3 }); }
    if((s.phase === "voted" || s.phase === "quested") && lead) return go1(s.leader, { do:"next" });
    if(s.phase === "assassin"){ i = free.filter(function(i){ return s.roles[i] === "assassin"; })[0]; if(i == null) return false; var t = targets(s, i); return go1(i, { do:"stab", i:t[rnd(t.length)] }); }
    return false;
  }

  // An action from the host screen's own buttons.
  function host(s, a){
    if(a.do === "guide"){ s.guide = !s.guide; return null; }
    if(a.do === "remove"){ if(s.phase === "lobby") s.players.splice(a.i, 1); return null; }
    if(a.do === "role"){ if(s.phase === "lobby") s.opts[a.role] = !isOn(s.opts, a.role, Math.max(MIN, s.players.length)); return null; }
    if(a.do === "start") return s.phase === "lobby" ? start(s) : null;
    if(a.do === "next") return a.step === s.step ? advance(s) : null;
    if(a.do === "claim"){
      var c = s.claims.filter(function(c){ return c.uid === a.uid; })[0];
      s.claims = s.claims.filter(function(c){ return c.uid !== a.uid; });
      if(c && a.ok) s.players[c.i].uid = c.uid;
      return null;
    }
    if(a.do === "lobby"){
      var keep = { guide:s.guide, players:s.players.filter(function(p){ return !isBot(p); }), opts:s.opts, step:s.step + 1 };
      Object.keys(s).forEach(function(k){ delete s[k]; });
      Object.assign(s, create(), keep);
      return null;
    }
    return "Unknown action.";
  }

  // What each role learns at the start: [{i, tag}] plus a note about what stays hidden.
  function knows(s, me){
    var role = s.roles[me], list = [], note = "";
    function add(test, tag){ s.roles.forEach(function(r, i){ if(i !== me && test(r)) list.push({ i:i, tag:tag }); }); }
    var has = function(r){ return s.roles.indexOf(r) >= 0; };
    if(role === "merlin"){
      add(function(r){ return !ROLES[r].good && r !== "mordred"; }, "Evil");
      if(has("mordred")) note = "Mordred is also evil, but hidden from you.";
    } else if(role === "percival"){
      add(function(r){ return r === "merlin" || r === "morgana"; }, has("morgana") ? "Merlin or Morgana" : "Merlin");
    } else if(!ROLES[role].good && role !== "oberon"){
      add(function(r){ return !ROLES[r].good && r !== "oberon"; }, "Evil with you");
      if(has("oberon")) note = "Oberon is also evil, but hidden from you.";
    }
    return { list:list, note:note };
  }
  function targets(s, me){
    var known = knows(s, me).list.map(function(k){ return k.i; });
    return s.players.map(function(p, i){ return i; }).filter(function(i){ return i !== me && known.indexOf(i) < 0; });
  }

  // Everything one screen may show. uid null = the shared screen.
  function view(s, uid, online){
    var n = s.players.length, me = uid == null ? -1 : seatOf(s, uid);
    var done = s.phase === "night" ? s.seen : s.phase === "vote" ? s.votes : s.phase === "quest" ? s.cards : {};
    var v = {
      phase:s.phase, step:s.step, guide:s.guide, min:MIN, max:MAX,
      players:s.players.map(function(p, i){ return { name:p.name, bot:isBot(p), online:isBot(p) || (online ? !!online(p.uid) : true), done:i in done }; }),
      me:null
    };
    if(s.phase === "lobby"){
      v.deck = roleList(n, s.opts);
      if(me >= 0) v.me = { i:me };
      return v;
    }
    v.deck = s.deck; v.leader = s.leader; v.quest = s.quest; v.rejects = s.rejects; v.maxRejects = MAX_REJECTS;
    v.sizes = TEAM[n]; v.twoFails = failsNeeded(n, 3) === 2; v.team = s.team; v.results = s.results;
    v.lastVote = s.phase === "voted" ? s.lastVote : null;
    if(s.phase === "over"){ v.winner = s.winner; v.reason = s.reason; v.guess = s.guess; v.roles = s.roles; }
    if(me >= 0){
      v.me = { i:me, role:s.roles[me], knows:knows(s, me), vote:me in s.votes ? s.votes[me] : null, played:me in s.cards };
      if(s.phase === "assassin" && s.roles[me] === "assassin") v.me.targets = targets(s, me);
    } else if(uid != null){
      v.claimed = s.claims.some(function(c){ return c.uid === uid; });
    }
    return v;
  }

  return { create:create, act:act, host:host, view:view, bot:bot, roleList:roleList, isOn:isOn, ROLES:ROLES, EVIL:EVIL, TEAM:TEAM, MIN:MIN, MAX:MAX };
})();
if(typeof module !== "undefined") module.exports = Rules;
