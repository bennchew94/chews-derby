/* One screen for everyone: the host page adds the QR code and controls, a phone adds its own board. */
(function(){
  "use strict";
  var $ = function(id){ return document.getElementById(id); };
  var isHost = !Net.isJoin, SAVE = "chewsLiarDice.game", HOST_UID = "host";
  var view = null, qr = "", pick = null, up = false, seen = 0, coverTimer = 0, cued = 0, called = null;
  document.body.classList.toggle("host", isHost);

  function esc(x){ return String(x).replace(/[&<>"']/g, function(c){ return "&#" + c.charCodeAt(0) + ";"; }); }
  function put(id, html){ var el = $(id); if(el._h !== html){ el._h = html; el.innerHTML = html; } }
  function toast(msg){ var t = $("toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(t._t); t._t = setTimeout(function(){ t.classList.remove("show"); }, 2800); }
  function net(msg){ $("net").textContent = msg; $("net").classList.toggle("hidden", !msg); }
  function name(i){ return esc(view.players[i].name); }
  function btn(act, label, cls, extra){ return '<button class="' + (cls || "big-btn") + '" data-act="' + act + '" ' + (extra || "") + '>' + label + '</button>'; }
  function plural(n, w){ return n + " " + w + (n === 1 ? "" : "s"); }

  // ---------- game source ----------
  var game = null, link = null;
  function save(){ try{ localStorage.setItem(SAVE, JSON.stringify({ at:Date.now(), s:game })); }catch(e){} }
  function online(uid){ return uid === HOST_UID || /^bot/.test(uid) || !!link && link.online(uid); }
  function changed(){ if(!link) return; save(); link.push(); view = JSON.parse(JSON.stringify(Rules.view(game, HOST_UID, online))); render(); bots(); }
  // Computer players take a moment, so people can follow what happened.
  var botTimer = 0;
  function bots(){ clearTimeout(botTimer); botTimer = setTimeout(function(){ if(Rules.bot(game)) changed(); }, (window.__botPace || 1) * (2200)); }
  function control(a){ var err = Rules.host(game, a); if(err) toast(err); changed(); }
  function act(a){
    a.step = view.step;
    if(!isHost) return link.act(a);
    var err = Rules.act(game, HOST_UID, a); if(err) toast(err); changed();
  }

  // ---------- drawing ----------
  function render(){
    if(!view) return;
    var v = view, me = v.me, lobby = v.phase === "lobby", mine = v.phase === "bid" && !!me && me.i === v.turn;
    if(v.phase !== "bid" || seen !== v.round) up = false;       // every round starts with the cup down
    if(!mine) pick = null; else choose(v);
    if(mine && cued !== v.step){ cued = v.step; Fx.cue("Your turn"); }
    if(called !== null && called !== v.step && v.phase === "reveal") Fx.cue("Liar!");
    called = v.step;
    $("switch").classList.toggle("hidden", !isHost || !lobby);
    $("endBtn").classList.toggle("hidden", !isHost || lobby || v.phase === "over");
    document.body.classList.toggle("play", !lobby); document.body.classList.toggle("lobbying", lobby);
    put("claims", isHost ? claims() : "");
    if(lobby){ put("mine", ""); drawLobby(v, me); tip({ host:isHost }); return; }
    put("top", '<div class="card awning">' + status(v, mine) + '</div>');
    put("mine", v.phase === "bid" && me && me.dice.length ? cup(v, me) : "");
    $("mine").classList.toggle("up", up);
    put("action", action(v, me, mine));
    put("table", '<div class="card">' + (v.phase === "over" ? places(v) : table(v, me)) + '</div>');
    put("more", (isHost && v.phase === "bid" ? '<p style="text-align:center; margin:0">' + btn("skip", name(v.turn) + " away? Play this turn for them", "link-btn") + '</p>' : "") + nameLink(v) + guideLink(v));
    tip({ host:isHost, mine:mine, up:up, seen:seen === v.round, n:pick && pick.n, f:pick && pick.f });
  }
  // The bid being put together. It always beats the last one.
  function choose(v){
    if(!pick || pick.step !== v.step){
      var f = v.bid ? v.bid.f : 2;
      pick = { step:v.step, f:f, n:v.bid ? v.bid.n + 1 : Math.max(1, Math.floor(v.total / 4)) };
      if(pick.n > v.total) pick = f < 6 ? { step:v.step, f:f + 1, n:v.bid.n } : { step:v.step, f:0, n:0 };   // f 0: nothing higher is left
    }
  }

  function claims(){
    return game.claims.map(function(c){
      return '<div class="card"><p class="ask">A new phone wants to play as ' + esc(game.players[c.i].name) + '</p><div class="choices" style="margin:0">' +
        btn("allow", "Allow", "small-btn", 'data-uid="' + c.uid + '"') + btn("deny", "No", "small-btn quiet", 'data-uid="' + c.uid + '"') + '</div></div>';
    }).join("");
  }
  function drawLobby(v, me){
    var n = v.players.length, need = v.min - n;
    if(isHost){
      if(!qr){
        var q = qrcode(0, "M"); q.addData(Net.joinUrl); q.make();
        qr = q.createSvgTag({ cellSize:4, margin:2, scalable:true, alt:"QR code to join the game" });
      }
      put("top", '<div class="card lobby"><div class="qr">' + qr + '</div><div class="side"><h3>Scan to join</h3>' +
        '<p class="hint" style="margin:0">' + v.min + ' to ' + v.max + ' players, one phone each. Bluff about the dice under your cup, and catch the others lying. Keep this screen open during the game.</p>' +
        '<div class="btns">' + btn("share", "Share link", "small-btn") + '<button class="small-btn quiet" data-help>How to play</button></div></div></div>');
      put("action", startBtn(v) + '<div class="toggles">' + tog("wild", "Wild ones", v.wild) + tog("quick", "Quick game: 3 lives each", v.quick) + '</div>' + Guide.toggle(v.guide, "Computer players fill the empty seats."));
    } else {
      put("top", "");
      put("action", me ? '<div class="card"><p class="ask" style="margin:0">You\'re in, ' + name(me.i) + '</p><p class="as">' + btn("rename", "Change name", "link-btn") + '</p><p class="hint" style="text-align:center">' + (need > 0 ? "Waiting for " + plural(need, "more player") + "." : "Waiting for the host to start.") + ' First time? Read <b>How to play</b> above.</p></div>'
        : n >= v.max ? '<div class="card"><p class="ask" style="margin:0">The table is full</p></div>' : '<div class="card">' + nameForm("Join game", "big-btn") + '</div>');
    }
    put("table", '<div class="card"><h2>Players <span class="sub">' + n + '/' + v.max + '</span></h2>' +
      (n ? '<div class="people">' + v.players.map(function(p, i){
        return '<div class="p' + (p.online ? "" : " off") + (me && me.i === i ? " on" : "") + '"><span class="nm">' + esc(p.name) + '</span>' +
          (isHost && me && me.i === i ? btn("rename", "Edit", "link-btn", 'aria-label="Change your name" style="padding:4px 8px"') : "") + (isHost ? btn("remove", "✕", "x", 'data-i="' + i + '" aria-label="Remove ' + esc(p.name) + '"') : "") + '</div>';
      }).join("") + '</div>' : '<p class="hint" style="margin:0">Nobody has joined yet.</p>') +
      (isHost && !me && n < v.max ? '<p class="hint" style="margin-bottom:8px">Hosting on your own phone? Play from here too.</p>' + nameForm("Join", "small-btn", "host-play") : "") + '</div>');
    put("more", "");
  }
  function tog(act, label, on){ return btn(act, (on ? "✓ " : "") + label, "tog" + (on ? " on" : ""), 'aria-pressed="' + !!on + '"'); }
  function nameForm(label, cls, form){
    return '<form class="' + (form || "") + '" autocomplete="off"><input name="n" maxlength="14" placeholder="Your name" aria-label="Your name" required><button class="' + cls + '">' + label + '</button></form>';
  }

  function die(f, cls){ return '<span class="die ' + (cls || "") + '">' + Dice.svg(f) + '</span>'; }
  function bidArt(b){ return '<div class="bidnow" role="img" aria-label="' + Rules.say(b.n, b.f) + '"><span>' + b.n + '</span><i>×</i>' + die(b.f) + '</div>'; }
  function status(v, mine){
    var b = v.bid, r = v.report;
    if(v.phase === "over") return '<div class="status">🎉 ' + name(v.winner) + ' wins</div><p class="hint">The last player with lives.</p>';
    if(v.phase === "reveal"){
      var truth = r.loser === r.by;
      return '<div class="status">' + name(r.by) + ' called ' + name(b.p) + ' a liar</div>' + bidArt(b) +
        '<div class="verdict late"><b>' + (r.count === 1 ? "There was 1" : "There were " + r.count) + '. ' + (truth ? "The bid was true!" : "It was a lie!") + '</b><br>' + name(r.loser) + (v.players[r.loser].left ? ' loses a life. ' + plural(v.players[r.loser].left, "life").replace("lifes", "lives") + ' left.' : ' loses the last life and is out.') + '</div>';
    }
    return '<div class="status">' + (mine ? "Your turn" : name(v.turn) + "'s turn") + '</div>' +
      (b ? bidArt(b) + '<p class="hint">' + (v.me && b.p === v.me.i ? "Your bid" : name(b.p) + "'s bid") + '. ' : '<p class="hint">Make the first bid of round ' + v.round + '. ') + plural(v.total, "die").replace("dies", "dice") + ' in play' + (v.wild ? ", ones are wild" : "") + '.</p>';
  }
  function cup(v, me){
    return '<button class="cup" data-act="peek" data-r="' + v.round + '" aria-label="Lift or cover your dice"><span class="under">' + me.dice.map(function(f){ return die(f); }).join("") + '</span>' +
      '<svg class="shell" viewBox="0 0 340 120" preserveAspectRatio="none" aria-hidden="true"><path d="M44 8Q46 0 58 0H282Q294 0 296 8L322 100H18Z" fill="#c81d32"/><path d="M58 0H110L92 100H18L44 8Q46 0 58 0Z" fill="#e2394c"/><path d="M40 24H300L304 38H36Z" fill="#ffc233"/><rect x="6" y="98" width="328" height="20" rx="10" fill="#9c1226"/></svg>' +
      '<span class="lbl down">Tap to lift your cup</span></button><p class="cuphint">' + (isHost ? "Everyone can see this screen, so the cup covers itself again." : "Tap the cup to cover or lift it.") + '</p>' +
      (me.reroll ? '<div class="again"><p>' + (me.reroll === "same" ? "All your dice are the same!" : "You got the same dice as last round!") + '</p>' + btn("reroll", "🎲 Reshuffle my dice", "small-btn") + '</div>' : "");
  }
  function lives(v, n){
    var all = v.quick ? Rules.QUICK : Rules.LIVES;
    return '<div class="lives" role="img" aria-label="Lives left: ' + n + '">' + new Array(n + 1).join("<span>♥\uFE0E</span>") + new Array(all - n + 1).join('<span class="spent">♥\uFE0E</span>') + '</div>';
  }
  function table(v, me){
    var show = v.phase === "reveal", b = v.bid, last = {};
    v.log.forEach(function(x){ last[x.p] = x; });
    return '<h2>' + (show ? "All the dice" : "Players") + (show && v.wild && b.f !== 1 ? '<span class="sub">Ones are wild</span>' : "") + '</h2><div class="seats' + (v.players.length > 6 ? " many" : "") + '">' + v.players.map(function(p, i){
      var hand = show ? v.hands[i] : null, gone = show ? !hand.length : !p.left, l = last[i];
      return '<div class="seat' + (gone ? " gone" : "") + (!show && i === v.turn ? " now" : "") + (show && v.report.loser === i ? " lost" : "") + '"><div class="who"><b>' + name(i) + (me && me.i === i ? " (you)" : "") + '</b>' +
        (gone ? "<small>Out</small>" : !show && !p.online ? "<small>offline</small>" : "") +
        (!show && !gone && v.rerolled.indexOf(i) >= 0 ? "<small>reshuffled</small>" : "") +
        (l && !gone ? '<span class="said' + (l === v.log[v.log.length - 1] ? " top" : "") + '">' + l.n + ' × ' + die(l.f) + '</span>' : "") + '</div>' +
        (gone ? "" : (show ? '<div class="dice">' + hand.map(function(f){ return die(f, Rules.hit(f, b.f, v.wild) ? "hit" : "miss"); }).join("") + '</div>' : lives(v, p.left))) + '</div>';
    }).join("") + '</div>';
  }
  function places(v){
    var ids = [v.winner].concat(v.out.slice().reverse());
    return '<h2>Final places</h2><ol class="places">' + ids.map(function(i, k){ return '<li><span>' + (["🥇","🥈","🥉"][k] || k + 1) + '</span><b>' + name(i) + '</b></li>'; }).join("") + '</ol>';
  }
  function action(v, me, mine){
    if(!me && !isHost && v.phase !== "over"){
      var free = v.players.map(function(p, i){ return i; }).filter(function(i){ return !v.players[i].online; });
      return '<div class="card"><p class="ask">The game has started</p>' + (v.claimed ? '<p class="hint" style="text-align:center">Asking the host to let you back in.</p>' :
        free.length ? '<p class="hint" style="margin:0 0 10px">If you were already playing, tap your name to get back in.</p><div class="people">' + free.map(function(i){ return btn("claim", '<span class="nm">' + name(i) + '</span>', "p", 'data-i="' + i + '"'); }).join("") + '</div>'
        : '<p class="hint" style="text-align:center">You can watch here, and join the next one from this page.</p>') + '</div>';
    }
    if(v.phase === "over") return isHost ? btn("lobby", "Play again") : "";
    if(v.phase === "reveal") return isHost || me ? '<div class="late">' + btn("next", v.players.filter(function(p){ return p.left; }).length > 1 ? "Next round" : "See the winner") + '</div>' : "";
    if(!mine) return me && !v.players[me.i].left ? '<div class="card"><p class="ask" style="margin:0">You\'re out. Enjoy the bluffing.</p></div>' : "";
    var call = v.bid ? btn("liar", "Call liar!", "big-btn liar") : "";
    if(!pick.f) return '<div class="card pad"><p class="ask">Nobody can bid higher than this</p>' + call + '</div>';
    var h = '<div class="card pad">' + (call ? call + '<p class="or">or bid higher</p>' : "") + '<div class="faces">';
    for(var f=1;f<=6;f++) h += btn("face", die(f), "face" + (f === pick.f ? " on" : ""), 'data-i="' + f + '" aria-pressed="' + (f === pick.f) + '" aria-label="' + Rules.MANY[f] + '"' + (Rules.least(f, v.bid) > v.total ? " disabled" : ""));
    return h + '</div><div class="step">' + btn("less", "−", "pm", 'aria-label="Fewer dice"' + (pick.n <= Rules.least(pick.f, v.bid) ? " disabled" : "")) + '<output>' + pick.n + '</output>' + btn("more", "+", "pm", 'aria-label="More dice"' + (pick.n >= v.total ? " disabled" : "")) + '</div>' +
      btn("bid", "Bid " + Rules.say(pick.n, pick.f)) + '</div>';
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
    var i = +b.dataset.i, d = b.dataset;
    switch(d.act){
      case "share": share(); break;
      case "rename": rename(); break;
      case "guide": control({ do:"guide" }); break;
      case "start": case "lobby": control({ do:d.act }); break;
      case "remove": control({ do:"remove", i:i }); break;
      case "allow": control({ do:"claim", uid:d.uid, ok:true }); break;
      case "deny": control({ do:"claim", uid:d.uid, ok:false }); break;
      case "skip": twice(b, "Tap again to play it for them", function(){ control({ do:"skip", step:view.step }); }); break;
      case "next": isHost ? control({ do:"next", step:view.step }) : act({ do:"next" }); break;
      case "claim": act({ do:"claim", i:i }); break;
      case "wild": case "quick": control({ do:d.act }); break;
      case "peek": peek(); break;
      case "face": pick.f = i; pick.n = Math.max(pick.n, Rules.least(i, view.bid)); render(); break;
      case "more": pick.n++; render(); break;
      case "less": pick.n--; render(); break;
      case "bid": act({ do:"bid", n:pick.n, f:pick.f }); break;
      case "reroll": act({ do:"reroll" }); break;
      case "liar": act({ do:"liar" }); break;
    }
  }
  function peek(){
    up = !up; seen = view.round; clearTimeout(coverTimer);
    if(up && isHost) coverTimer = setTimeout(function(){ up = false; render(); }, 4000);
    render();
  }
  document.addEventListener("click", function(e){ var b = e.target.closest("[data-act]"); if(b && !b.disabled) tap(b); });
  document.addEventListener("submit", function(e){ e.preventDefault(); act({ do:"join", name:e.target.elements.n.value }); });
  $("endBtn").onclick = function(){ twice(this, "Tap again to end", function(){ $("endBtn").textContent = "End game"; control({ do:"lobby" }); }); };

  function share(){
    if(navigator.share){ navigator.share({ title:"Chew's Liar Dice", url:Net.joinUrl }).catch(function(){}); return; }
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
