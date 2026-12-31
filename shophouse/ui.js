/* One screen for everyone: the host page adds the QR code and controls, a phone adds its own board. */
(function(){
  "use strict";
  var $ = function(id){ return document.getElementById(id); };
  var isHost = !Net.isJoin, SAVE = "chewsShophouse.game", HOST_UID = "host", N = Rules.N, TABLE = Rules.TABLE, BROKEN = Rules.BROKEN;
  var view = null, qr = "", sel = null, row = null, lastStep = 0, cued = 0;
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
  function bots(){ clearTimeout(botTimer); botTimer = setTimeout(function(){ if(Rules.bot(game)) changed(); }, (window.__botPace || 1) * (1600)); }
  function control(a){ var err = Rules.host(game, a); if(err) toast(err); changed(); }
  function act(a){
    a.step = view.step;
    if(!isHost) return link.act(a);
    var err = Rules.act(game, HOST_UID, a); if(err) toast(err); changed();
  }

  // ---------- drawing ----------
  function render(){
    if(!view) return;
    var v = view, me = v.me, lobby = v.phase === "lobby", mine = v.phase === "take" && !!me && me.i === v.turn;
    if(v.step !== lastStep){ lastStep = v.step; sel = null; row = null; }
    if(mine && cued !== v.step){ cued = v.step; Fx.cue("Your turn"); }
    $("switch").classList.toggle("hidden", !isHost || !lobby);
    $("endBtn").classList.toggle("hidden", !isHost || lobby || v.phase === "over");
    document.body.classList.toggle("play", !lobby); document.body.classList.toggle("lobbying", lobby);
    put("claims", isHost ? claims() : "");
    if(lobby){ put("crates", ""); put("mine", ""); drawLobby(v, me); tip({ host:isHost }); return; }
    put("top", '<div class="card">' + status(v, me, mine) + '</div>');
    put("crates", v.phase === "take" ? crates(v, mine) : '<div class="card">' + summary(v) + '</div>');
    put("mine", me ? '<div class="card">' + board(v, me.i, mine) + '</div>' : "");
    put("action", action(v, me, mine));
    put("table", others(v, me));
    put("more", (isHost && v.phase === "take" ? '<p style="text-align:center; margin:0">' + btn("skip", name(v.turn) + " away? Play this turn for them", "link-btn") + '</p>' : "") + nameLink(v) + guideLink(v));
    tip({ host:isHost, mine:mine, sel:sel, row:row });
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
        '<p class="hint" style="margin:0">' + v.min + ' to ' + v.max + ' players, one phone each. Collect patterned tiles and lay the finest floor. Keep this screen open during the game.</p>' +
        '<div class="btns">' + btn("share", "Share link", "small-btn") + '<button class="small-btn quiet" data-help>How to play</button></div></div></div>');
      put("action", startBtn(v) + Guide.toggle(v.guide, "Computer players fill the empty seats."));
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
  function nameForm(label, cls, form){
    return '<form class="' + (form || "") + '" autocomplete="off"><input name="n" maxlength="14" placeholder="Your name" aria-label="Your name" required><button class="' + cls + '">' + label + '</button></form>';
  }

  function lastMove(v){
    var l = v.last; if(!l) return "Round " + v.round + ". " + name(v.first) + " goes first.";
    return name(l.p) + " took " + l.n + " " + Rules.TILES[l.c] + (l.cat ? " and the lucky cat" : "") + (l.row === BROKEN ? ", all broken" : "") + ".";
  }
  function status(v, me, mine){
    var t = "", sub = "";
    if(v.phase === "take"){
      t = mine ? "Your turn" : name(v.turn) + "'s turn";
      sub = mine ? (sel ? "Now tap a glowing row on your board." : "Tap a pattern in a crate or on the table.") : lastMove(v);
    } else if(v.phase === "laid"){ t = "Round " + v.round + " finished"; sub = "Full rows are laid on the floor."; }
    else { t = "🎉 " + v.winners.map(name).join(" and ") + (v.winners.length > 1 ? " share the win" : " wins"); sub = "The floor is finished."; }
    return '<div class="status">' + t + '</div><p class="hint">' + sub + '</p>';
  }

  function crates(v, mine){
    function on(from, c){ return sel && sel.from === from && sel.c === c; }
    var left = v.crates.some(function(t){ return t.length; });
    return '<div class="card">' + (left ? '<div class="crates">' + v.crates.map(function(t, i){
      return '<div class="crate' + (t.length ? "" : " empty") + '">' + t.map(function(c){
        var cls = "t" + (on(i, c) ? " on" : sel && sel.from === i ? " dim" : "");
        return mine ? btn("tile", Tiles.svg(c), cls + " pickable", 'data-i="' + i + '" data-c="' + c + '" aria-label="' + Rules.TILES[c] + ' from crate ' + (i + 1) + '"') : '<span class="' + cls + '">' + Tiles.svg(c) + '</span>';
      }).join("") + '</div>';
    }).join("") + '</div>' : "") + '<div class="heap"' + (left ? "" : ' style="margin-top:0"') + '>' + (v.cat ? '<span class="cat" title="Lucky cat">🐱</span>' : "") + (v.table.some(Boolean) ? v.table.map(function(n, c){
      if(!n) return "";
      var h = '<span class="t">' + Tiles.svg(c) + '</span>×' + n, cls = "stack" + (on(TABLE, c) ? " on" : "");
      return mine ? btn("tile", h, cls + " pickable", 'data-i="' + TABLE + '" data-c="' + c + '" aria-label="' + n + " " + Rules.TILES[c] + ' from the table"') : '<span class="' + cls + '">' + h + '</span>';
    }).join("") : "<span>Leftover tiles land here</span>") + '</div></div>';
  }
  function count(){ return sel.from === TABLE ? view.table[sel.c] : view.crates[sel.from].filter(function(c){ return c === sel.c; }).length; }

  // One board. While choosing, `mine` adds the rows that can be tapped and a preview of the result.
  function board(v, i, mine, label){
    var p = v.players[i], rep = v.report && v.report[i], choose = mine && sel, extra = [], fresh = {};
    if(rep) rep.laid.forEach(function(l){ fresh[l[0] + "," + l[1]] = l[2]; });
    var h = '<div class="head"><b>' + (label || "Your board") + '</b>' + (v.phase === "take" && v.first === i && !v.cat ? '<span class="cat" style="font-size:20px" title="Goes first next round">🐱</span>' : "") + (p.online ? "" : "<small>offline</small>") + '<span class="pts">' + p.score + '</span></div><div class="bd">';
    p.rows.forEach(function(r, k){
      var can = choose && Rules.fits(p, k, sel.c), on = can && row === k, add = on ? Math.min(count(), k + 1 - r.n) : 0;
      if(on) for(var x=add;x<count();x++) extra.push(sel.c);
      h += '<div class="brow' + (can ? " can" : "") + (on ? " on" : "") + '"' + (can ? ' data-act="row" data-i="' + k + '" role="button" tabindex="0" aria-label="Row ' + (k + 1) + '"' : "") + '>';
      for(x=N-1;x>=0;x--) h += x > k ? '<span class="none"></span>' : x < r.n ? '<span class="t">' + Tiles.svg(r.c) + '</span>' : x < r.n + add ? '<span class="t ghost">' + Tiles.svg(sel.c) + '</span>' : '<span class="hole"></span>';
      h += '<i>▸</i>';
      for(x=0;x<N;x++){ var key = k + "," + x; h += '<span class="t' + (p.floor[k][x] ? (key in fresh ? " new" : "") : " want") + '">' + Tiles.svg(Rules.tileAt(k, x)) + (key in fresh ? '<span class="plus">+' + fresh[key] + '</span>' : "") + '</span>'; }
      h += '</div>';
    });
    if(choose && row === BROKEN) for(var y=0;y<count();y++) extra.push(sel.c);
    if(choose && row !== null && sel.from === TABLE && v.cat) extra.unshift("cat");
    var all = p.broken.concat(extra), slots = Math.max(Rules.LOSS.length, Math.min(all.length, 7));
    h += '</div><div class="brk' + (choose ? " can" : "") + (choose && row === BROKEN ? " on" : "") + '"' + (choose ? ' data-act="row" data-i="' + BROKEN + '" role="button" tabindex="0" aria-label="Break these tiles"' : "") + '>' + (label ? "" : "Broken");
    for(var z=0;z<slots;z++) h += '<span class="slot">' + (all[z] === "cat" ? '<span class="cat">🐱</span>' : z < all.length ? '<span class="t' + (z >= p.broken.length ? " ghost" : "") + '">' + Tiles.svg(all[z]) + '</span>' : '<span class="hole"></span>') + (Rules.LOSS[z] ? "−" + Rules.LOSS[z] : "0") + '</span>';
    return h + '</div>';
  }
  function others(v, me){
    var list = v.players.map(function(p, i){ return i; }).filter(function(i){ return !me || i !== me.i; });
    return '<div class="card"><h2>' + (me ? "Other floors" : "The floors") + '</h2><div class="others' + (list.length > 4 ? " crowd" : "") + '">' + list.map(function(i){
      return '<div class="other' + (v.phase === "take" && i === v.turn || v.phase === "over" && v.winners.indexOf(i) >= 0 ? " now" : "") + (v.players[i].online ? "" : " off") + '">' + board(v, i, false, name(i)) + '</div>';
    }).join("") + '</div></div>';
  }
  function summary(v){
    var over = v.phase === "over", ids = v.players.map(function(p, i){ return i; }).sort(function(a, b){ return v.players[b].score - v.players[a].score; });
    return '<table class="sum"><tr><th>Player</th><th>Laid</th><th>Broken</th>' + (over ? "<th>Bonus</th>" : "") + '<th>Score</th></tr>' + ids.map(function(i){
      var r = v.report[i];
      return '<tr><td>' + name(i) + '</td><td>+' + r.won + '</td><td>' + (r.lost ? "−" + r.lost : "0") + '</td>' + (over ? "<td>+" + v.final[i].total + "</td>" : "") + '<td>' + v.players[i].score + '</td></tr>';
    }).join("") + '</table>' + (over ? '<p class="hint">Bonus: 3 for each full row, 6 for each full column, 10 for all five of a pattern.</p>' : "");
  }
  function action(v, me, mine){
    if(!me && !isHost && v.phase !== "over"){
      var free = v.players.map(function(p, i){ return i; }).filter(function(i){ return !v.players[i].online; });
      return '<div class="card"><p class="ask">The game has started</p>' + (v.claimed ? '<p class="hint" style="text-align:center">Asking the host to let you back in.</p>' :
        free.length ? '<p class="hint" style="margin:0 0 10px">If you were already playing, tap your name to get back in.</p><div class="people">' + free.map(function(i){ return btn("claim", '<span class="nm">' + name(i) + '</span>', "p", 'data-i="' + i + '"'); }).join("") + '</div>'
        : '<p class="hint" style="text-align:center">You can watch here, and join the next one from this page.</p>') + '</div>';
    }
    if(v.phase === "over") return isHost ? btn("lobby", "Play again") : "";
    if(v.phase === "laid") return btn("next", "Next round");
    if(!mine || !sel || row === null) return "";
    var n = count(), room = row === BROKEN ? 0 : row + 1 - v.players[me.i].rows[row].n, lost = Math.max(0, n - room);
    return '<div class="sticky">' + btn("place", row === BROKEN ? "Break " + plural(n, "tile") : "Place " + n + " " + Rules.TILES[sel.c] + (lost ? ", " + lost + " will break" : "")) + '</div>';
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
      case "tile": sel = sel && sel.from === i && sel.c === +d.c ? null : { from:i, c:+d.c }; row = null; render(); break;
      case "row": row = row === i ? null : i; render(); break;
      case "place": act({ do:"take", from:sel.from, c:sel.c, row:row }); break;
    }
  }
  document.addEventListener("click", function(e){ var b = e.target.closest("[data-act]"); if(b && !b.disabled) tap(b); });
  document.addEventListener("keydown", function(e){ var b = e.target.closest && e.target.closest("[role=button][data-act]"); if(b && (e.key === "Enter" || e.key === " ")){ e.preventDefault(); tap(b); } });
  document.addEventListener("submit", function(e){ e.preventDefault(); act({ do:"join", name:e.target.elements.n.value }); });
  $("endBtn").onclick = function(){ twice(this, "Tap again to end", function(){ $("endBtn").textContent = "End game"; control({ do:"lobby" }); }); };

  function share(){
    if(navigator.share){ navigator.share({ title:"Chew's Shophouse", url:Net.joinUrl }).catch(function(){}); return; }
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
