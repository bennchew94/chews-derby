/* One screen for everyone: the host page adds the QR code and controls, a phone adds its own choices. */
(function(){
  "use strict";
  var $ = function(id){ return document.getElementById(id); };
  var isHost = !Net.isJoin, SAVE = "chewsAvalon.game", HOST_UID = "host";
  var R = Rules.ROLES, view = null, card = null, cardStep = 0, failFirst = false, seenStep = 0, sheet = "";
  document.body.classList.toggle("host", isHost);

  function esc(x){ return String(x).replace(/[&<>"']/g, function(c){ return "&#" + c.charCodeAt(0) + ";"; }); }
  function put(id, html){ var el = $(id); if(el._h !== html){ el._h = html; el.innerHTML = html; } }
  function toast(msg){ var t = $("toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(t._t); t._t = setTimeout(function(){ t.classList.remove("show"); }, 2800); }
  function net(msg){ $("net").textContent = msg; $("net").classList.toggle("hidden", !msg); }
  function name(i){ return esc(view.players[i].name); }
  function names(a){ return a.map(name).join(", "); }
  function btn(act, label, cls, extra){ return '<button class="' + (cls || "big-btn") + '" data-act="' + act + '" ' + (extra || "") + '>' + label + '</button>'; }

  // ---------- game source ----------
  var game = null, link = null;
  function save(){ try{ localStorage.setItem(SAVE, JSON.stringify({ at:Date.now(), s:game })); }catch(e){} }
  function online(uid){ return uid === HOST_UID || /^bot/.test(uid) || !!link && link.online(uid); }
  function changed(){ if(!link) return; save(); link.push(); view = Rules.view(game, HOST_UID, online); render(); bots(); }
  // Computer players take a moment, so people can follow what happened.
  var botTimer = 0;
  function bots(){ clearTimeout(botTimer); botTimer = setTimeout(function(){ if(Rules.bot(game)) changed(); }, (window.__botPace || 1) * (/^(voted|quested)$/.test(game.phase) ? 6000 : 1500)); }
  function control(a){ var err = Rules.host(game, a); if(err) toast(err); changed(); }
  function act(a){
    a.step = view.step;
    if(!isHost) return link.act(a);
    var err = Rules.act(game, HOST_UID, a); if(err) toast(err); changed();
  }

  // ---------- drawing ----------
  function render(){
    if(!view) return;
    var v = view, me = v.me, lobby = v.phase === "lobby";
    if(cardStep !== v.step){ cardStep = v.step; card = null; failFirst = Math.random() < .5; }
    $("switch").classList.toggle("hidden", !isHost || !lobby);
    $("endBtn").classList.toggle("hidden", !isHost || lobby || v.phase === "over");
    document.body.classList.toggle("night", v.phase === "night");
    put("claims", isHost ? claims() : "");
    document.body.classList.toggle("lobbying", lobby);
    if(lobby){ drawLobby(v, me); tip({ host:isHost }); return; }
    cue(v, me);
    put("top", '<div class="card">' + track(v) + status(v) + '</div>');
    put("action", action(v, me));
    put("role", me && v.phase !== "over" ? secret(v, me) : "");
    put("table", v.phase === "over" || !isHost && v.phase === "team" && me && me.i === v.leader ? "" : '<div class="card"><h2>Players</h2>' + people(v) + '</div>');
    put("more", history(v) + (v.phase === "over" ? "" : '<div class="card"><h2>Roles in this game</h2><p class="hint" style="margin:0">' + deck(v.deck) + '</p></div>') + nameLink(v) + guideLink(v));
    tip({ host:isHost, card:card, seen:seenStep === v.step });
  }
  var cued = 0;
  function cue(v, me){                                 // a banner whenever the game starts waiting for this player
    var want = !me || cued === v.step ? "" : v.phase === "team" && me.i === v.leader ? "You lead" : v.phase === "vote" && me.vote === null ? "Time to vote" : v.phase === "quest" && v.team.indexOf(me.i) >= 0 && !me.played ? "You are on the quest" : v.phase === "assassin" && me.targets ? "Find Merlin" : "";
    if(want){ cued = v.step; Fx.cue(want); }
  }

  function claims(){
    return game.claims.map(function(c){
      return '<div class="card"><p class="ask">A new phone wants to play as ' + esc(game.players[c.i].name) + '</p><div class="choices" style="margin:0">' +
        btn("allow", "Allow", "small-btn", 'data-uid="' + c.uid + '"') + btn("deny", "No", "small-btn quiet", 'data-uid="' + c.uid + '"') + '</div></div>';
    }).join("");
  }
  function deck(list){
    var n = {}; list.forEach(function(r){ n[r] = (n[r] || 0) + 1; });
    return Object.keys(n).map(function(r){ return '<span class="nb">' + R[r].icon + " " + R[r].name + (n[r] > 1 ? " ×" + n[r] : "") + '</span>'; }).join(" ");
  }

  function drawLobby(v, me){
    var n = v.players.length, need = v.min - n;
    if(isHost){
      if(!sheet){
        var q = qrcode(0, "M"); q.addData(Net.joinUrl); q.make();
        sheet = q.createSvgTag({ cellSize:4, margin:2, scalable:true, alt:"QR code to join the game" });
      }
      put("top", '<div class="card lobby"><div class="qr">' + sheet + '</div><div class="side"><h3>Scan to join</h3>' +
        '<p class="hint" style="margin:0">' + v.min + ' to ' + v.max + ' players, one phone each. Your role stays secret on your phone. Keep this screen open during the game.</p>' +
        '<div class="btns">' + btn("share", "Share link", "small-btn") + '<button class="small-btn quiet" data-help>How to play</button></div></div></div>');
      put("action", startBtn(v) + Guide.toggle(v.guide, "Computer players fill the empty seats."));
      put("role", "");
      var room = Rules.EVIL[Math.max(v.min, n)];
      put("more", '<div class="card"><h2>Roles <span class="sub">' + (Math.max(v.min, n) - room) + ' good, ' + room + ' evil</span></h2><div class="toggles">' +
        '<button class="tog on" disabled>🧙 Merlin</button><button class="tog on" disabled>🗡️ Assassin</button>' +
        ["percival","morgana","mordred","oberon"].map(function(r){
          var on = v.deck.indexOf(r) >= 0, full = !on && !R[r].good && v.deck.indexOf("minion") < 0;
          return '<button class="tog' + (on ? " on" : "") + '" data-act="role" data-role="' + r + '" aria-pressed="' + on + '"' + (full ? " disabled" : "") + '>' + R[r].icon + " " + R[r].name + '</button>';
        }).join("") + '</div><p class="hint">Everyone else is a Loyal Servant or a Minion. These follow the number of players until you tap to change them.</p></div>');
    } else {
      put("top", ""); put("role", ""); put("more", "");
      put("action", me ? '<div class="card"><p class="ask" style="margin:0">You\'re in, ' + name(me.i) + '</p><p class="as">' + btn("rename", "Change name", "link-btn") + '</p><p class="hint" style="text-align:center">' +
          (need > 0 ? "Waiting for " + need + " more player" + (need > 1 ? "s" : "") + "." : "Waiting for the host to start.") + '</p></div>'
        : n >= v.max ? '<div class="card"><p class="ask" style="margin:0">The table is full</p></div>' : '<div class="card">' + nameForm("Join game", "big-btn") + '</div>');
    }
    put("table", '<div class="card"><h2>Players <span class="sub">' + n + '/' + v.max + '</span></h2>' +
      (n ? '<div class="people">' + v.players.map(function(p, i){
        return '<div class="p' + (p.online ? "" : " off") + (me && me.i === i ? " on" : "") + '"><span class="nm">' + esc(p.name) + '</span>' +
          (isHost && me && me.i === i ? btn("rename", "Edit", "link-btn", 'aria-label="Change your name" style="padding:4px 8px"') : "") + (isHost ? btn("remove", "✕", "x", 'data-i="' + i + '" aria-label="Remove ' + esc(p.name) + '"') : "") + '</div>';
      }).join("") + '</div>' : '<p class="hint" style="margin:0">Nobody has joined yet.</p>') +
      (isHost && !me && n < v.max ? '<p class="hint">Hosting on your own phone? Play from here too.</p>' + nameForm("Join", "small-btn", "host-play") : "") + '</div>');
  }
  function nameForm(label, cls, form){
    return '<form class="' + (form || "") + '" autocomplete="off"><input name="n" maxlength="14" placeholder="Your name" aria-label="Your name" required><button class="' + cls + '">' + label + '</button></form>';
  }

  function track(v){
    var h = '<div class="track">';
    v.sizes.forEach(function(size, i){
      var r = v.results[i], now = i === v.quest && !r;
      h += '<div class="q' + (r ? (r.ok ? " ok" : " bad") : now ? " now" : "") + '"><b>' + (r ? (r.ok ? "✓" : "✕") : size) + '</b>Quest ' + (i + 1) + (i === 3 && v.twoFails ? "<br>needs 2 fails" : "") + '</div>';
    });
    h += '</div>';
    if(v.rejects) h += '<div class="rejects">Rejected in a row ' + [1,2,3,4,5].map(function(k){ return '<i class="' + (k <= v.rejects ? "on" : "") + '"></i>'; }).join("") + ' ' + v.rejects + '/' + v.maxRejects + '</div>';
    return h;
  }
  function status(v){
    var r = v.results[v.results.length - 1], left = v.players.filter(function(p){ return !p.done; }).length, t = "", sub = "";
    var last = v.rejects === v.maxRejects - 1;
    switch(v.phase){
      case "night": t = "Check your secret role"; sub = "Waiting for " + left + " player" + (left > 1 ? "s" : "") + "."; break;
      case "team": t = name(v.leader) + " is choosing " + v.sizes[v.quest] + " players"; sub = last ? "Last chance: if this team is rejected, evil wins." : "Talk it over. Everyone votes on the team next."; break;
      case "vote": t = "Vote on the team: " + names(v.team); sub = (last ? "If this team is rejected, evil wins. " : "") + "Waiting for " + left + " vote" + (left > 1 ? "s" : "") + "."; break;
      case "voted": t = v.lastVote.ok ? "Team approved, " + v.lastVote.yes + " to " + v.lastVote.no : "Team rejected, " + v.lastVote.no + " to " + v.lastVote.yes;
        sub = v.lastVote.ok ? names(v.team) + " go on the quest." : v.rejects >= v.maxRejects ? "That is five in a row." : "The next player leads."; break;
      case "quest": t = "The quest is on"; var wait = v.team.filter(function(i){ return !v.players[i].done; }); sub = "Waiting for " + names(wait) + "."; break;
      case "quested": t = r.ok ? "Quest " + v.results.length + " succeeded" : "Quest " + v.results.length + " failed";
        sub = '<span class="cards">' + r.team.map(function(x, k){ return k < r.team.length - r.fails ? '<span>Success</span>' : '<span class="f">Fail</span>'; }).join("") + '</span>';
        break;
      case "assassin": t = "The Assassin is hunting Merlin"; sub = "Good won three quests. If the Assassin picks Merlin now, evil wins."; break;
      case "over": t = v.winner === "good" ? "🎉 Good wins" : "🗡️ Evil wins"; sub = v.reason + (v.guess != null ? " The Assassin picked " + name(v.guess) + "." : ""); break;
    }
    return '<div class="status">' + t + '</div>' + (sub ? '<p class="hint">' + sub + '</p>' : "");
  }

  function people(v){
    return '<div class="people">' + v.players.map(function(p, i){
      var tag = "", on = v.team.indexOf(i) >= 0;
      if(i === v.leader) tag += '<span class="tag lead">Leader</span>';
      if(v.lastVote) tag += v.lastVote.votes[i] ? '<span class="tag yes">Yes</span>' : '<span class="tag no">No</span>';
      else if(p.done) tag += '<span class="tag">Done</span>';
      return '<div class="p' + (on ? " on" : "") + (p.online ? "" : " off") + '"><span class="nm">' + esc(p.name) + (p.online ? "" : "<small>Phone offline</small>") + '</span><span class="tags">' + tag + '</span></div>';
    }).join("") + '</div>';
  }
  function pickList(v, list, act, on){
    return '<div class="people">' + list.map(function(i){
      return '<button class="p' + (on(i) ? " on" : "") + '" data-act="' + act + '" data-i="' + i + '" aria-pressed="' + on(i) + '"><span class="nm">' + name(i) + (v.me.i === i ? " (you)" : "") + '</span>' + (on(i) ? "✓" : "") + '</button>';
    }).join("") + '</div>';
  }

  function action(v, me){
    var size = v.sizes[v.quest];
    if(v.phase === "over") return '<div class="card"><h2>Who was who</h2><div class="people">' + v.players.map(function(p, i){
        var r = R[v.roles[i]]; return '<div class="p ' + (r.good ? "good" : "evil") + '"><span>' + r.icon + '</span><span class="nm">' + esc(p.name) + '<small>' + r.name + '</small></span></div>';
      }).join("") + '</div></div>' + (isHost ? btn("lobby", "Play again") : "");
    var next = (v.phase === "voted" || v.phase === "quested") && (isHost || me && me.i === v.leader) ? btn("next", "Continue") : "";
    if(isHost && !me) return next || (v.phase === "night" ? '<p style="text-align:center; margin:0">' + btn("next", "Start without waiting", "link-btn") + '</p>' : "");
    if(!me){
      if(isHost) return "";
      var free = v.players.map(function(p, i){ return i; }).filter(function(i){ return !v.players[i].online; });
      return '<div class="card"><p class="ask">The game has started</p>' + (v.claimed ? '<p class="hint" style="text-align:center">Asking the host to let you back in.</p>' :
        free.length ? '<p class="hint" style="margin:0 0 10px">If you were already playing, tap your name to get back in.</p><div class="people">' + free.map(function(i){ return btn("claim", '<span class="nm">' + name(i) + '</span>', "p", 'data-i="' + i + '"'); }).join("") + '</div>'
        : '<p class="hint" style="text-align:center">You can join the next one from this page.</p>') + '</div>';
    }
    if(next) return next;
    switch(v.phase){
      case "night":
        return (v.players[me.i].done ? "" : btn("seen", "I know my role", "big-btn", seenStep === v.step ? "" : "disabled")) +
          (isHost ? '<p style="text-align:center; margin:0">' + btn("next", "Start without waiting", "link-btn") + '</p>' : "");
      case "team":
        if(me.i !== v.leader) return "";
        return '<div class="card"><p class="ask">You lead. Pick ' + size + ' players</p>' + pickList(v, v.players.map(function(p, i){ return i; }), "pick", function(i){ return v.team.indexOf(i) >= 0; }) +
          btn("propose", v.team.length < size ? v.team.length + " of " + size + " picked" : "Call the vote", "big-btn", v.team.length === size ? "" : "disabled") + '</div>';
      case "vote":
        return '<div class="card"><p class="ask">Send ' + names(v.team) + '?</p><div class="choices" style="margin:0">' +
          btn("yes", "👍 Yes", "choice" + (me.vote === true ? " on" : "")) + btn("no", "👎 No", "choice" + (me.vote === false ? " on" : "")) + '</div>' +
          (me.vote === null ? "" : '<p class="hint" style="text-align:center">You can change your vote until everyone has voted.</p>') + '</div>';
      case "quest":
        if(v.team.indexOf(me.i) < 0) return "";
        if(me.played) return '<div class="card"><p class="ask" style="margin:0">Your card is in</p></div>';
        // Both cards always show, in a random order, so nobody can tell sides by watching a thumb.
        var c = [btn("ok", "Success", "choice" + (card === true ? " on" : "")), btn("fail", "Fail", "choice" + (card === false ? " on" : ""))];
        if(failFirst) c.reverse();
        return '<div class="card"><p class="ask">Pick your card in secret</p><div class="choices">' + c.join("") + '</div>' + btn("play", "Play card", "big-btn", card === null ? "disabled" : "") + '</div>';
      case "assassin":
        if(!me.targets) return "";
        return '<div class="card"><p class="ask">Who is Merlin?</p>' + pickList(v, me.targets, "aim", function(i){ return card === i; }) + btn("stab", "Confirm", "big-btn", card === null ? "disabled" : "") + '</div>';
    }
    return "";
  }

  function secret(v, me){
    var r = R[me.role], k = me.knows;
    return '<button class="secret" data-hold aria-label="Hold to see your secret role"><span class="shut">🤫 Hold to see your role<small>Keep your screen hidden</small></span><span class="open">' +
      '<h3 class="' + (r.good ? "good" : "evil") + '">' + r.icon + " " + r.name + '</h3><p>You are ' + (r.good ? "good" : "evil") + '. ' + r.text + '</p>' +
      (k.list.length ? '<ul>' + k.list.map(function(x){ return '<li>' + name(x.i) + ' <small>' + x.tag + '</small></li>'; }).join("") + '</ul>' : "") +
      (k.note ? '<p>' + k.note + '</p>' : "") + '</span></button>';
  }
  function history(v){
    if(!v.results.length) return "";
    return '<div class="card"><h2>Quests so far</h2><ul class="hist">' + v.results.map(function(r, i){
      return '<li><b>' + (i + 1) + '</b> ' + names(r.team) + ': ' + (r.ok ? "succeeded" : "failed") + (r.fails ? " with " + r.fails + " fail" + (r.fails > 1 ? "s" : "") : "") + '</li>';
    }).join("") + '</ul></div>';
  }

  function tip(ctx){ Guide.show(view.guide ? Tips(view, ctx) : null, isHost ? function(){ control({ do:"guide" }); } : null); }
  function startBtn(v){
    var n = v.players.length, need = v.min - n, add = v.guide && n ? Math.max(0, 5 - n) : 0;
    return btn("start", add ? "Start with " + add + " computer player" + (add > 1 ? "s" : "") : need > 0 ? "Need " + (v.guide ? 1 : need) + " more player" + (need > 1 && !v.guide ? "s" : "") : "Start game", "big-btn", need > 0 && !add ? "disabled" : "");
  }
  function nameLink(v){ return v.me ? '<p class="as">You are ' + name(v.me.i) + '.' + btn("rename", "Change name", "link-btn") + '</p>' : ""; }
  function rename(){
    var i = view.me.i;
    Rename.open({ name:view.players[i].name, max:14, taken:view.players.filter(function(p, k){ return k !== i; }).map(function(p){ return p.name; }), save:function(n){ act({ do:"join", name:n }); } });
  }
  function guideLink(v){ return isHost && !v.guide && v.phase !== "over" ? '<p style="text-align:center; margin:0">' + btn("guide", "🎓 Turn on tutorial tips", "link-btn") + '</p>' : ""; }

  // ---------- input ----------
  document.addEventListener("click", function(e){
    var b = e.target.closest("[data-act]"); if(!b || b.disabled) return;
    var i = +b.dataset.i;
    switch(b.dataset.act){
      case "share": share(); break;
      case "rename": rename(); break;
      case "guide": control({ do:"guide" }); break;
      case "start": control({ do:"start" }); break;
      case "role": control({ do:"role", role:b.dataset.role }); break;
      case "remove": control({ do:"remove", i:i }); break;
      case "lobby": control({ do:"lobby" }); break;
      case "allow": control({ do:"claim", uid:b.dataset.uid, ok:true }); break;
      case "deny": control({ do:"claim", uid:b.dataset.uid, ok:false }); break;
      case "next": isHost ? control({ do:"next", step:view.step }) : act({ do:"next" }); break;
      case "seen": case "propose": act({ do:b.dataset.act }); break;
      case "pick": case "claim": act({ do:b.dataset.act, i:i }); break;
      case "yes": case "no": act({ do:"vote", yes:b.dataset.act === "yes" }); break;
      case "ok": card = true; render(); break;
      case "fail": card = false; render(); break;
      case "aim": card = i; render(); break;
      case "play": act({ do:"card", ok:card }); break;
      case "stab": act({ do:"stab", i:card }); break;
    }
  });
  document.addEventListener("submit", function(e){
    e.preventDefault(); act({ do:"join", name:e.target.elements.n.value });
  });
  var armed = 0;
  $("endBtn").onclick = function(){
    if(Date.now() - armed > 3000){ armed = Date.now(); this.textContent = "Tap again to end"; setTimeout(function(){ $("endBtn").textContent = "End game"; }, 3000); return; }
    armed = 0; this.textContent = "End game"; control({ do:"lobby" });
  };
  function hold(on){
    document.body.classList.toggle("holding", on);
    if(on && view && seenStep !== view.step){ seenStep = view.step; render(); }
  }
  document.addEventListener("pointerdown", function(e){ awake(); if(e.target.closest("[data-hold]")) hold(true); });
  ["pointerup","pointercancel","blur"].forEach(function(t){ addEventListener(t, function(){ hold(false); }); });
  document.addEventListener("keydown", function(e){ if((e.key === " " || e.key === "Enter") && e.target.closest("[data-hold]")) hold(true); });
  document.addEventListener("keyup", function(){ hold(false); });
  document.addEventListener("contextmenu", function(e){ if(e.target.closest("[data-hold]")) e.preventDefault(); });

  function share(){
    if(navigator.share){ navigator.share({ title:"Chew's Avalon", url:Net.joinUrl }).catch(function(){}); return; }
    (navigator.clipboard ? navigator.clipboard.writeText(Net.joinUrl) : Promise.reject()).then(function(){ toast("Link copied"); }, function(){ prompt("Copy this link", Net.joinUrl); });
  }
  var lock = null;
  function awake(){ if(!lock && navigator.wakeLock) navigator.wakeLock.request("screen").then(function(l){ lock = l; l.addEventListener("release", function(){ lock = null; }); }, function(){}); }
  document.addEventListener("visibilitychange", function(){ document.hidden ? hold(false) : awake(); });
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
