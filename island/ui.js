/* One screen for everyone: the host page adds the QR code and controls, a phone adds its own hand and choices. */
(function(){
  "use strict";
  var $ = function(id){ return document.getElementById(id); };
  var isHost = !Net.isJoin, SAVE = "chewsIsland.game", HOST_UID = "host";
  var RES = Rules.RES, view = null, qr = "", lastTurn = -1, lastStep = 0, cueSetup = -1, lastRoll = "", rolledAt = 0;
  var mode = "", pick = null, give = none(), want = none();        // what this player is part-way through choosing
  document.body.classList.toggle("host", isHost);

  function none(){ return [0,0,0,0,0]; }
  function sum(a){ return a.reduce(function(x, y){ return x + y; }, 0); }
  function reset(){ mode = ""; pick = null; give = none(); want = none(); }
  function esc(x){ return String(x).replace(/[&<>"']/g, function(c){ return "&#" + c.charCodeAt(0) + ";"; }); }
  function put(id, html){ var el = $(id); if(el._h !== html){ el._h = html; el.innerHTML = html; } }
  function toast(msg){ var t = $("toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(t._t); t._t = setTimeout(function(){ t.classList.remove("show"); }, 2800); }
  function net(msg){ $("net").textContent = msg; $("net").classList.toggle("hidden", !msg); }
  function name(i){ return esc(view.players[i].name); }
  function btn(act, label, cls, extra){ return '<button class="' + (cls || "big-btn") + '" data-act="' + act + '" ' + (extra || "") + '>' + label + '</button>'; }
  function dot(i){ return '<i class="dot" style="background:' + Board.COLORS[i] + '"></i>'; }
  function pay(a){ return a.map(function(n, r){ return n ? '<span class="pay">' + (n > 1 ? n + " " : "") + RES[r].icon + '</span>' : ""; }).filter(Boolean).join(" "); }
  function plural(n, w){ return n + " " + w + (n === 1 ? "" : "s"); }

  // ---------- game source ----------
  var game = null, link = null;
  function save(){ try{ localStorage.setItem(SAVE, JSON.stringify({ at:Date.now(), s:game })); }catch(e){} }
  function online(uid){ return uid === HOST_UID || /^bot/.test(uid) || !!link && link.online(uid); }
  // Views go through JSON so the host's own screen can never change the game by accident.
  function changed(){ if(!link) return; save(); link.push(); view = JSON.parse(JSON.stringify(Rules.view(game, HOST_UID, online))); render(); bots(); }
  // Computer players take a moment, so people can follow what happened.
  var botTimer = 0;
  function bots(){ clearTimeout(botTimer); botTimer = setTimeout(function(){ if(Rules.bot(game)) changed(); }, (window.__botPace || 1) * (1600)); }
  function control(a){ var err = Rules.host(game, a); if(err) toast(err); changed(); }
  function act(a){
    a.step = view.step; a.turn = view.turnNo;
    if(!isHost) return link.act(a);
    var err = Rules.act(game, HOST_UID, a); if(err) toast(err); changed();
  }

  // ---------- drawing ----------
  function render(){
    if(!view) return;
    var v = view, me = v.me, lobby = v.phase === "lobby", mine = !lobby && me && me.i === v.turn && v.phase !== "over";
    if(v.turnNo !== lastTurn){
      lastTurn = v.turnNo; reset(); cueSetup = v.turn;
      if(mine) Fx.cue("Your turn");
    } else if(v.step !== lastStep && (mine || v.phase !== "main")) reset();
    if(v.phase === "setup" && cueSetup !== v.turn){ cueSetup = v.turn; if(mine) Fx.cue("Your turn"); }
    lastStep = v.step;
    var rolled = v.dice ? v.turnNo + ":" + v.dice : ""; if(rolled !== lastRoll){ lastRoll = rolled; rolledAt = Date.now(); }
    if(mine){
      if(v.phase === "setup") mode = v.kind;
      else if(v.phase === "roads") mode = "road";
      else if(v.phase === "monkey") mode = "monkey";
    }
    $("switch").classList.toggle("hidden", !isHost || !lobby);
    $("endBtn").classList.toggle("hidden", !isHost || lobby || v.phase === "over");
    document.body.classList.toggle("play", !lobby); document.body.classList.toggle("lobbying", lobby);
    put("claims", isHost ? claims() : "");
    if(lobby){ put("board", ""); put("hand", ""); drawLobby(v, me); tip({ host:isHost }); return; }
    put("board", Board.draw(v, mine ? spots(v, me) : null));
    put("top", status(v, me, mine));
    put("hand", me && v.phase !== "over" ? hand(v, me) : "");
    put("action", me ? (v.phase === "over" ? "" : action(v, me, mine)) : visitor(v));
    put("table", players(v));
    put("more", '<div class="card"><h2>What happened</h2><ul class="log">' + v.log.map(function(l){ return '<li>' + esc(l.t) + '</li>'; }).join("") + '</ul></div>' +
      (isHost && v.phase !== "over" ? '<p style="text-align:center; margin:0">' + btn("skip", v.phase === "discard" ? "Someone away? Discard for them" : name(v.turn) + " away? Play this step for them", "link-btn") + '</p>' : "") + nameLink(v) + guideLink(v));
    tip({ host:isHost, mine:mine, mode:mode, pick:pick });
  }
  function spots(v, me){
    if(mode === "monkey") return { kind:mode, pick:pick, at:v.board.hexes.map(function(h, i){ return i; }).filter(function(i){ return i !== v.board.monkey; }) };
    return mode === "road" || mode === "house" || mode === "town" ? { kind:mode, pick:pick, at:me.can[mode] } : null;
  }

  function claims(){
    return game.claims.map(function(c){
      return '<div class="card"><p class="ask">A new phone wants to play as ' + esc(game.players[c.i].name) + '</p><div class="choices" style="margin:0">' +
        btn("allow", "Allow", "small-btn", 'data-uid="' + c.uid + '"') + btn("deny", "No", "small-btn quiet", 'data-uid="' + c.uid + '"') + '</div></div>';
    }).join("");
  }

  function drawLobby(v, me){
    var n = v.players.length, need = v.min - n;
    var wait = need > 0 ? "Waiting for " + plural(need, "more player") + "." : "Waiting for the host to start.";
    if(isHost){
      if(!qr){
        var q = qrcode(0, "M"); q.addData(Net.joinUrl); q.make();
        qr = q.createSvgTag({ cellSize:4, margin:2, scalable:true, alt:"QR code to join the game" });
      }
      put("top", '<div class="card lobby"><div class="qr">' + qr + '</div><div class="side"><h3>Scan to join</h3>' +
        '<p class="hint" style="margin:0">' + v.min + ' to ' + v.max + ' players, one phone each. Roll dice, collect resources, trade and build. Keep this screen open during the game.</p>' +
        '<div class="btns">' + btn("share", "Share link", "small-btn") + '<button class="small-btn quiet" data-help>How to play</button></div></div></div>');
      put("action", startBtn(v) + Guide.toggle(v.guide, "Computer players fill the empty seats."));
      put("more", '<div class="card"><h2>Points to win</h2><div class="toggles">' + Rules.GOALS.map(function(g, k){
        return '<button class="tog' + (g === v.goal ? " on" : "") + '" data-act="goal" data-i="' + g + '" aria-pressed="' + (g === v.goal) + '">' + g + " " + ["Short", "Normal", "Long"][k] + '</button>'; }).join("") + '</div></div>');
    } else {
      put("top", ""); put("more", "");
      put("action", me ? '<div class="card"><p class="ask" style="margin:0">You\'re in, ' + name(me.i) + '</p><p class="as">' + btn("rename", "Change name", "link-btn") + '</p><p class="hint" style="text-align:center">' + wait + ' First time? Read <b>How to play</b> above.</p></div>'
        : n >= v.max ? '<div class="card"><p class="ask" style="margin:0">The table is full</p></div>' : '<div class="card">' + nameForm("Join game", "big-btn") + '</div>');
    }
    put("table", '<div class="card"><h2>Players <span class="sub">' + n + '/' + v.max + '</span></h2>' +
      (n ? '<div class="people">' + v.players.map(function(p, i){
        return '<div class="p' + (p.online ? "" : " off") + (me && me.i === i ? " on" : "") + '"><span class="nm">' + esc(p.name) + '</span>' +
          (isHost && me && me.i === i ? btn("rename", "Edit", "link-btn", 'aria-label="Change your name" style="padding:4px 8px"') : "") + (isHost ? btn("remove", "✕", "x", 'data-i="' + i + '" aria-label="Remove ' + esc(p.name) + '"') : "") + '</div>';
      }).join("") + '</div>' : '<p class="hint" style="margin:0">Nobody has joined yet.</p>') +
      (isHost && !me && n < v.max ? '<p class="hint">Hosting on your own phone? Play from here too. Your resources will show on this screen.</p>' + nameForm("Join", "small-btn", "host-play") : "") + '</div>');
  }
  function nameForm(label, cls, form){
    return '<form class="' + (form || "") + '" autocomplete="off"><input name="n" maxlength="14" placeholder="Your name" aria-label="Your name" required><button class="' + cls + '">' + label + '</button></form>';
  }

  var PIPS = { 1:"4", 2:"08", 3:"048", 4:"0268", 5:"02468", 6:"023568" };
  function die(n){ var h = ""; for(var i=0;i<9;i++) h += '<i' + (PIPS[n].indexOf(i) < 0 ? ' class="o"' : "") + '></i>'; return '<span class="die" role="img" aria-label="' + n + '">' + h + '</span>'; }
  function status(v, me, mine){
    var who = mine ? "You" : name(v.turn), is = mine ? " are" : " is", t = "", sub = "";
    switch(v.phase){
      case "setup": t = mine ? "Your turn: place a " + v.kind : who + is + " placing a " + v.kind; sub = v.kind === "house" ? "Pick a corner that touches good numbers." : "The road starts at the new house."; break;
      case "roll": t = mine ? "Your turn: roll the dice" : who + is + " about to roll"; break;
      case "discard": t = "A 7! Too many resources"; sub = "Waiting for " + v.owe.map(name).join(", ") + " to discard half."; break;
      case "monkey": t = mine ? "Move the monkey" : who + is + " moving the monkey"; sub = "Its tile stops paying out."; break;
      case "steal": t = mine ? "Who do you take from?" : who + is + " choosing who to take from"; break;
      case "roads": t = mine ? "Place " + plural(v.free, "free road") : who + is + " placing free roads"; break;
      case "main": t = mine ? "Your turn: trade and build" : who + "'s turn"; sub = v.dice && v.gain && !v.gain.some(sum) ? "Nobody collected anything." : ""; break;
      case "over": t = "🎉 " + name(v.winner) + " wins"; sub = v.players[v.winner].points + " points."; break;
    }
    return '<div class="card"><div class="turn' + (mine ? " mine" : "") + '">' + (v.phase === "over" ? "" : dot(v.turn)) + '<div style="flex:1; min-width:0"><div class="status">' + t + '</div>' + (sub ? '<p class="hint">' + sub + '</p>' : "") + '</div>' +
      (v.dice ? '<span class="dice' + (Date.now() - rolledAt < 600 ? " roll" : "") + '">' + die(v.dice[0]) + die(v.dice[1]) + '</span>' : "") + '</div></div>' + (v.phase === "over" && isHost ? btn("lobby", "Play again", "big-btn", 'style="margin-bottom:12px"') : "");
  }
  function hand(v, me){
    return '<div class="card"><h2>You have <span class="sub">' + me.points + ' of ' + v.goal + ' points</span></h2><div class="res">' + me.res.map(function(n, r){
      return '<div class="r' + (n ? "" : " zero") + '"><b>' + RES[r].icon + " " + n + '</b>' + RES[r].name + '</div>'; }).join("") + '</div>' + (me.note ? '<p class="note">' + esc(me.note) + '</p>' : "") + '</div>';
  }

  // A row of plus and minus buttons, one per resource. max = the most of each that can be chosen.
  function steppers(which, a, max, foot){
    return '<div class="res">' + a.map(function(n, r){
      return '<div class="r' + (n ? " on" : "") + '"><b>' + RES[r].icon + " " + n + '</b><span class="pm">' +
        btn("less", "−", "", 'data-w="' + which + '" data-i="' + r + '" aria-label="Less ' + RES[r].name + '"' + (n ? "" : " disabled")).replace('class="big-btn"', "") +
        btn("moreof", "+", "", 'data-w="' + which + '" data-i="' + r + '" aria-label="More ' + RES[r].name + '"' + (n < max[r] ? "" : " disabled")).replace('class="big-btn"', "") + '</span>' + (foot ? foot(r) : RES[r].name) + '</div>';
    }).join("") + '</div>';
  }
  function maxes(v, me, which){
    if(which === "want") return mode === "harvest" ? v.bank.map(function(b){ return sum(want) < Math.min(2, sum(v.bank)) ? b : 0; }) : want.map(function(_, r){ return give[r] ? 0 : 19; });
    return me.res.map(function(n, r){ return mode !== "trade" ? (sum(give) < me.owe ? n : 0) : want[r] ? 0 : n; });
  }
  function bankSwap(me){                               // the bank deal these choices describe, if any
    var g = give.findIndex(function(n){ return n; }), w = want.findIndex(function(n){ return n; });
    return g >= 0 && w >= 0 && sum(want) === 1 && give[g] === sum(give) && give[g] === me.rate[g] ? { give:g, get:w } : null;
  }
  function tradeForm(v, me, mine){
    var ready = sum(give) && sum(want), swap = bankSwap(me);
    return '<div class="card"><p class="lbl">You give</p>' + steppers("give", give, maxes(v, me, "give"), mine ? function(r){ return "Bank " + me.rate[r] + ":1"; } : null) +
      '<p class="lbl">You get</p>' + steppers("want", want, maxes(v, me, "want")) +
      '<div class="row">' + (mine ? btn("offer", "Ask players", "big-btn", ready ? "" : "disabled") + btn("swap", "Swap with bank", "big-btn", swap && v.bank[swap.get] ? "" : "disabled") : btn("counter", "Send to " + name(v.turn), "big-btn", ready ? "" : "disabled") + btn("cancel", "Cancel", "big-btn quiet")) + '</div>' +
      (mine ? '<div style="text-align:center; margin-top:6px">' + btn("cancel", "Back", "link-btn") + '</div>' : "") + '</div>';
  }
  function has(res, a){ return a.every(function(n, r){ return res[r] >= n; }); }

  function action(v, me, mine){
    if(v.phase === "discard"){
      if(!me.owe) return "";
      return '<div class="card"><p class="ask">Discard ' + me.owe + ' of your resources</p>' + steppers("give", give, maxes(v, me, "give")) + '<div class="row" style="grid-template-columns:1fr">' + btn("discard", sum(give) + " of " + me.owe + " picked. Discard", "big-btn", sum(give) === me.owe ? "" : "disabled") + '</div></div>';
    }
    if(!mine) return (v.phase === "main" ? answer(v, me) : "") + cards(v, me);
    if(mode === "road" || mode === "house" || mode === "town" || mode === "monkey"){
      var free = v.phase !== "main", what = mode === "monkey" ? "Move the monkey here" : mode === "town" ? "Make this a town" : "Build " + mode + " here";
      return '<div class="card">' + (pick == null ? '<p class="ask" style="margin:0">' + (mode === "monkey" ? "Tap a tile on the island" : mode === "town" ? "Tap one of your houses" : "Tap a glowing spot on the island") + '</p>' : btn("place", what)) +
        (free ? "" : '<div style="text-align:center; margin-top:6px">' + btn("cancel", "Back", "link-btn") + '</div>') + '</div>';
    }
    if(mode === "harvest") return '<div class="card"><p class="ask">Take any 2 resources</p>' + steppers("want", want, maxes(v, me, "want")) + '<div class="row">' + btn("harvest", "Take them", "big-btn", sum(want) === Math.min(2, sum(v.bank)) ? "" : "disabled") + btn("cancel", "Cancel", "big-btn quiet") + '</div></div>';
    if(mode === "market") return '<div class="card"><p class="ask">Which resource will you collect?</p><div class="res">' + RES.map(function(r, i){ return btn("aim", '<b>' + r.icon + '</b>' + r.name, "r" + (pick === i ? " on" : ""), 'data-i="' + i + '" aria-pressed="' + (pick === i) + '"'); }).join("") + '</div><div class="row">' + btn("market", "Collect", "big-btn", pick == null ? "disabled" : "") + btn("cancel", "Cancel", "big-btn quiet") + '</div></div>';
    if(v.phase === "steal") return '<div class="card"><div class="row" style="margin:0">' + v.victims.map(function(i){ return btn("steal", name(i) + '<small>' + plural(v.players[i].hand, "resource") + '</small>', "make", 'data-i="' + i + '"'); }).join("") + '</div></div>';
    if(v.phase === "roll") return btn("roll", "🎲 Roll dice") + cards(v, me);
    if(mode === "trade") return offers(v, me) + tradeForm(v, me, true);
    var C = Rules.COST;
    function make(kind, label, open){ return btn(kind === "card" ? "buy" : "mode", label + '<small>' + pay(C[kind]) + '</small>', "make", 'data-m="' + kind + '"' + (open && has(me.res, C[kind]) ? "" : " disabled")); }
    return offers(v, me) + '<div class="card"><h2>Build</h2><div class="row" style="margin:0">' + make("road", "Road", me.can.road.length) + make("house", "House", me.can.house.length) + make("town", "Town", me.can.town.length) + make("card", "Card", v.deck) + '</div>' +
      '<div class="row">' + btn("mode", "🤝 Trade", "big-btn quiet", 'data-m="trade"') + btn("end", "End turn") + '</div></div>' + cards(v, me);
  }
  // The active player's open offer, plus offers the others have sent.
  function offers(v, me){
    var h = "", o = v.offer;
    if(o){
      h += '<div class="deal"><span>You offer ' + pay(o.give) + ' for ' + pay(o.want) + '</span>' + btn("unoffer", "Cancel", "small-btn quiet") + '</div>';
      v.players.forEach(function(p, i){
        if(i === me.i) return;
        h += '<div class="deal"><span>' + name(i) + (o.yes[i] === true ? " says yes" : o.yes[i] === false ? " says no" : " is thinking") + '</span>' + (o.yes[i] === true ? btn("deal", "Trade", "small-btn", 'data-i="' + i + '" data-o="' + o.no + '"') : "") + '</div>';
      });
    }
    Object.keys(v.counters).forEach(function(i){
      var c = v.counters[i];
      h += '<div class="deal"><span>' + name(i) + ' gives you ' + pay(c.give) + ' for ' + pay(c.want) + '</span>' + btn("take", "Accept", "small-btn", 'data-i="' + i + '" data-o="' + c.no + '"' + (has(me.res, c.want) ? "" : " disabled")) + '</div>';
    });
    return h ? '<div class="card"><h2>Offers</h2>' + h + '</div>' : "";
  }
  function answer(v, me){
    var o = v.offer, c = v.counters[me.i], h = "";
    if(mode === "trade") return tradeForm(v, me, false);
    if(o) h += '<p class="ask">' + name(v.turn) + ' gives ' + pay(o.give) + ' for your ' + pay(o.want) + '</p><div class="choices" style="margin:0 0 10px">' +
      btn("yes", "👍 Yes", "choice" + (o.yes[me.i] === true ? " on" : ""), 'data-o="' + o.no + '"' + (has(me.res, o.want) ? "" : " disabled")) + btn("no", "👎 No", "choice" + (o.yes[me.i] === false ? " on" : ""), 'data-o="' + o.no + '"') + '</div>';
    if(c) h += '<div class="deal"><span>Your offer: ' + pay(c.give) + ' for ' + pay(c.want) + '</span>' + btn("uncounter", "Cancel", "small-btn quiet") + '</div>';
    else h += btn("mode", o ? "Offer something else" : "🤝 Offer " + name(v.turn) + " a trade", "big-btn quiet", 'data-m="trade"');
    return '<div class="card">' + h + '</div>';
  }
  function cards(v, me){
    if(!me.cards.length) return "";
    return '<div class="card"><h2>Your cards</h2>' + me.cards.map(function(c){
      var k = Rules.CARDS[c.k];
      return '<div class="cardrow"><span><b>' + k.icon + " " + k.name + '</b>' + k.text + (c.fresh && c.k !== "feast" ? " You can play it from your next turn." : "") + '</span>' + (c.ok ? btn("card", "Play", "small-btn", 'data-k="' + c.k + '"') : "") + '</div>';
    }).join("") + '</div>';
  }
  function visitor(v){
    if(isHost || v.phase === "over") return "";
    var free = v.players.map(function(p, i){ return i; }).filter(function(i){ return !v.players[i].online; });
    return '<div class="card"><p class="ask">The game has started</p>' + (v.claimed ? '<p class="hint" style="text-align:center">Asking the host to let you back in.</p>' :
      free.length ? '<p class="hint" style="margin:0 0 10px">If you were already playing, tap your name to get back in.</p><div class="people">' + free.map(function(i){ return btn("claim", '<span class="nm">' + name(i) + '</span>', "p", 'data-i="' + i + '"'); }).join("") + '</div>'
      : '<p class="hint" style="text-align:center">You can watch here, and join the next one from this page.</p>') + '</div>';
  }
  function players(v){
    return '<div class="card"><h2>Players <span class="sub">first to ' + v.goal + '</span></h2>' + v.players.map(function(p, i){
      var x = [plural(p.hand, "resource")]; if(p.cards) x.push(plural(p.cards, "card")); if(p.rangers) x.push(plural(p.rangers, "ranger"));
      if(v.path === i) x.push("🛤️ longest road (" + p.road + ")"); if(v.guard === i) x.push("🧑‍🌾 most rangers"); if(p.feasts) x.push(plural(p.feasts, "feast")); if(!p.online) x.push("phone offline");
      var g = v.gain && v.phase !== "over" && sum(v.gain[i]) ? '<span class="gain">+ ' + pay(v.gain[i]) + '</span>' : "";
      return '<div class="pl' + (i === (v.phase === "over" ? v.winner : v.turn) ? " now" : "") + (p.online ? "" : " off") + '">' + dot(i) + '<div class="who"><b>' + name(i) + (v.me && v.me.i === i ? " (you)" : "") + '</b><small>' + x.join(", ") + '</small></div>' + g + '<span class="pts" aria-label="' + plural(p.points, "point") + '">' + p.points + '</span></div>';
    }).join("") + '</div>';
  }

  function tip(ctx){ Guide.show(view.guide ? Tips(view, ctx) : null, isHost ? function(){ control({ do:"guide" }); } : null); }
  function startBtn(v){
    var n = v.players.length, need = v.min - n, add = v.guide && n ? Math.max(0, 3 - n) : 0;
    return btn("start", add ? "Start with " + add + " computer player" + (add > 1 ? "s" : "") : need > 0 ? "Need " + (v.guide ? 1 : need) + " more player" + (need > 1 && !v.guide ? "s" : "") : "Start game", "big-btn", need > 0 && !add ? "disabled" : "");
  }
  function nameLink(v){ return v.me ? '<p class="as">You are ' + name(v.me.i) + '.' + btn("rename", "Change name", "link-btn") + '</p>' : ""; }
  function rename(){
    var i = view.me.i;
    Rename.open({ name:view.players[i].name, max:14, taken:view.players.filter(function(p, k){ return k !== i; }).map(function(p){ return p.name; }), save:function(n){ act({ do:"join", name:n }); } });
  }
  function guideLink(v){ return isHost && !v.guide && v.phase !== "over" ? '<p style="text-align:center; margin:0">' + btn("guide", "🎓 Turn on tutorial tips", "link-btn") + '</p>' : ""; }

  // ---------- input ----------
  var armed = {};
  function twice(b, msg, run){                         // needs a second tap, for things that can't be undone
    var k = b.id || b.dataset.act, old = b.textContent;
    if(Date.now() - (armed[k] || 0) < 3000){ armed[k] = 0; run(); return; }
    armed[k] = Date.now(); b.textContent = msg; setTimeout(function(){ if(b.textContent === msg) b.textContent = old; }, 3000);
  }
  function tap(b){
    var i = +b.dataset.i, d = b.dataset, a = d.w === "give" ? give : want;
    switch(d.act){
      case "share": share(); break;
      case "rename": rename(); break;
      case "guide": control({ do:"guide" }); break;
      case "start": control({ do:"start" }); break;
      case "goal": control({ do:"goal", n:i }); break;
      case "remove": control({ do:"remove", i:i }); break;
      case "lobby": control({ do:"lobby" }); break;
      case "allow": control({ do:"claim", uid:d.uid, ok:true }); break;
      case "deny": control({ do:"claim", uid:d.uid, ok:false }); break;
      case "skip": twice(b, "Tap again to play it for them", function(){ control({ do:"skip", step:view.step }); }); break;
      case "claim": case "steal": act({ do:d.act, i:i }); break;
      case "roll": case "buy": case "end": case "unoffer": act({ do:d.act }); break;
      case "mode": reset(); mode = d.m; render(); break;
      case "cancel": reset(); render(); break;
      case "spot": case "aim": pick = i; render(); break;
      case "place": act(mode === "monkey" ? { do:"monkey", at:pick } : { do:"build", kind:mode, at:pick }); break;
      case "less": a[i]--; render(); break;
      case "moreof": a[i]++; render(); break;
      case "discard": act({ do:"discard", res:give }); break;
      case "offer": act({ do:"offer", give:give, want:want }); break;
      case "swap": var w = bankSwap(view.me); if(w) act({ do:"bank", give:w.give, get:w.get }); break;
      case "counter": var c = { do:"counter", give:give, want:want }; reset(); act(c); render(); break;
      case "uncounter": act({ do:"counter" }); break;
      case "yes": case "no": act({ do:"reply", offer:+d.o, yes:d.act === "yes" }); break;
      case "deal": case "take": act({ do:d.act, i:i, offer:+d.o }); break;
      case "card": if(d.k === "harvest" || d.k === "market"){ reset(); mode = d.k; render(); } else act({ do:"play", card:d.k }); break;
      case "harvest": act({ do:"play", card:"harvest", res:want }); break;
      case "market": act({ do:"play", card:"market", r:pick }); break;
    }
  }
  document.addEventListener("click", function(e){ var b = e.target.closest("[data-act]"); if(b && !b.disabled) tap(b); });
  document.addEventListener("keydown", function(e){ var b = e.target.closest && e.target.closest("g[data-act]"); if(b && (e.key === "Enter" || e.key === " ")){ e.preventDefault(); tap(b); } });
  document.addEventListener("submit", function(e){ e.preventDefault(); act({ do:"join", name:e.target.elements.n.value }); });
  $("endBtn").onclick = function(){ twice(this, "Tap again to end", function(){ $("endBtn").textContent = "End game"; control({ do:"lobby" }); }); };

  function share(){
    if(navigator.share){ navigator.share({ title:"Chew's Island", url:Net.joinUrl }).catch(function(){}); return; }
    (navigator.clipboard ? navigator.clipboard.writeText(Net.joinUrl) : Promise.reject()).then(function(){ toast("Link copied"); }, function(){ prompt("Copy this link", Net.joinUrl); });
  }
  var lock = null;
  function awake(){ if(!lock && navigator.wakeLock) navigator.wakeLock.request("screen").then(function(l){ lock = l; l.addEventListener("release", function(){ lock = null; }); }, function(){}); }
  document.addEventListener("pointerdown", awake);
  document.addEventListener("visibilitychange", function(){ if(!document.hidden) awake(); });
  addEventListener("hashchange", function(){ location.reload(); });
  addEventListener("pageshow", function(e){ if(e.persisted) location.reload(); });

  // ---------- start ----------
  if(isHost){
    try{ var old = JSON.parse(localStorage.getItem(SAVE)); if(old && Date.now() - old.at < 12 * 3600e3) game = old.s; }catch(e){}
    game = game || Rules.create();
    net("Getting the join code ready…");
    link = Net.startHost({
      status:function(ok){ net(ok ? "" : "Reconnecting to the internet. New phones can't join yet."); },
      changed:changed,
      view:function(uid){ return Rules.view(game, uid, online); },
      action:function(uid, a){ var err = Rules.act(game, uid, a); if(!err) changed(); return err; }
    });
    changed();
  } else if(!Net.hostId){
    net("This link is incomplete. Scan the code on the host screen again.");
  } else {
    net("Connecting to the host screen…");
    link = Net.startPhone({
      status:function(ok){ net(ok ? "" : "Reconnecting to the host screen…"); },
      view:function(v){ view = v; render(); },
      error:toast
    });
  }
})();
