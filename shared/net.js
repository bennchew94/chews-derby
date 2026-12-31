/* Phones connect straight to the host screen over PeerJS (WebRTC), as in Chew's Derby.
   The host screen runs the game; each phone is only sent its own view of it.
   Each game names itself with <html data-game="...">, so games never share a join code. */
var Net = (function(){
  "use strict";
  var PING = 3000, DEAD = 10000, GAME = document.documentElement.dataset.game;
  function stored(key, make){
    var v = null; try{ v = localStorage.getItem(key); }catch(e){}
    if(!v){ v = make(); try{ localStorage.setItem(key, v); }catch(e){} }
    return v;
  }
  function token(n){ return Array.from(crypto.getRandomValues(new Uint8Array(n)), function(b){ return (b % 36).toString(36); }).join(""); }

  var isJoin = /^#join/.test(location.hash);
  var hostId = isJoin ? (location.hash.match(/^#join=([A-Za-z0-9_-]{6,64})/) || [])[1] : stored(GAME + ".hostId", function(){ return GAME.toLowerCase() + "-" + token(12); });
  var joinUrl = location.href.split("#")[0] + "#join=" + hostId;
  function opts(){ return window.__peerOpts || {}; }

  // cb: status(online), action(uid, action) -> error or null, view(uid) -> object
  function startHost(cb){
    var conns = {}, peer;
    function drop(c){ if(conns[c.peer] && conns[c.peer].c === c){ delete conns[c.peer]; cb.changed(); } }
    function send(x){ try{ x.c.send({ t:"view", v:cb.view(x.uid) }); }catch(e){} }
    function boot(){
      peer = new Peer(hostId, opts());
      peer.on("open", function(){ cb.status(true); });
      peer.on("connection", function(c){
        var uid = c.metadata && typeof c.metadata.uid === "string" && /^p[a-z0-9]{8,40}$/.test(c.metadata.uid) ? c.metadata.uid : null;
        if(!uid){ c.on("open", function(){ c.close(); }); return; }
        c.on("open", function(){ conns[c.peer] = { c:c, uid:uid, at:Date.now() }; cb.changed(); });
        c.on("data", function(m){
          var x = conns[c.peer]; if(!x || !m) return;
          x.at = Date.now();
          if(m.t === "ping"){ try{ c.send({ t:"pong" }); }catch(e){} }
          else if(m.t === "act"){
            var err = cb.action(uid, m.a);
            if(err){ try{ c.send({ t:"err", msg:err }); }catch(e){} send(x); }
          }
        });
        c.on("close", function(){ drop(c); });
        c.on("error", function(){ drop(c); });
      });
      // Losing the introduction server does not cut phones that are already connected, so only reconnect to it.
      peer.on("disconnected", function(){ cb.status(false); var p = peer; setTimeout(function(){ if(!p.destroyed && p.disconnected) p.reconnect(); }, 2000); });
      peer.on("close", function(){ cb.status(false); setTimeout(boot, 2500); });
      peer.on("error", function(e){ console.warn("peer", e.type); });
    }
    boot();
    setInterval(function(){
      Object.keys(conns).forEach(function(k){ var x = conns[k]; if(Date.now() - x.at > DEAD){ try{ x.c.close(); }catch(e){} drop(x.c); } });
    }, PING);
    addEventListener("pagehide", function(){ Object.keys(conns).forEach(function(k){ try{ conns[k].c.close(); }catch(e){} }); });
    return {
      push:function(){ Object.keys(conns).forEach(function(k){ send(conns[k]); }); },
      online:function(uid){ return Object.keys(conns).some(function(k){ return conns[k].uid === uid; }); }
    };
  }

  // cb: status(online), view(v), error(msg)
  function startPhone(cb){
    var uid = stored(GAME + ".uid", function(){ return "p" + token(20); });
    var peer = null, conn = null, heard = 0, tries = 0, timer = null;
    function connect(){
      clearTimeout(timer); timer = null;
      if(peer) try{ peer.destroy(); }catch(e){}
      conn = null; heard = Date.now();
      var p = peer = new Peer(opts());
      function lost(){ if(p === peer) retry(); }
      p.on("open", function(){
        if(p !== peer || conn) return;
        var c = conn = p.connect(hostId, { reliable:true, metadata:{ uid:uid } });
        c.on("open", function(){ tries = 0; heard = Date.now(); if(p === peer) cb.status(true); });
        c.on("data", function(m){
          if(p !== peer || !m) return;
          heard = Date.now();
          if(m.t === "view") cb.view(m.v);
          else if(m.t === "err") cb.error(m.msg);
        });
        c.on("close", lost); c.on("error", lost);
      });
      p.on("error", function(){ if(!(conn && conn.open)) lost(); });
    }
    function retry(){
      cb.status(false);
      if(!timer) timer = setTimeout(connect, Math.min(6000, 800 + 700 * tries++));
    }
    function check(){
      if(timer) return;
      if(conn && conn.open){ try{ conn.send({ t:"ping" }); }catch(e){} }
      if(Date.now() - heard > (conn && conn.open ? DEAD : 9000)) retry();
    }
    setInterval(check, PING);
    // A locked phone loses its connection; get it back as soon as the player looks again.
    document.addEventListener("visibilitychange", function(){
      if(document.hidden || Date.now() - heard < PING * 2) return;
      tries = 0; cb.status(false); connect();
    });
    connect();
    return { act:function(a){
      if(!conn || !conn.open){ cb.error("Reconnecting. Try again in a moment."); return; }
      conn.send({ t:"act", a:a });
    } };
  }
  return { isJoin:isJoin, hostId:hostId, joinUrl:joinUrl, startHost:startHost, startPhone:startPhone };
})();
