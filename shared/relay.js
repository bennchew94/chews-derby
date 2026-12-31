/* Backup road between the phones and the big screen, for Wi-Fi that won't let devices reach each other.
   Messages go through a free public message server (MQTT over a secure WebSocket). They are encrypted
   with a key made from the join code, so the server only passes on scrambled text.
   The big screen listens on every server in the list; a phone uses the first one where the big screen answers.
   window.__relayUrls replaces the list in tests. */
var Relay = (function(){
  "use strict";
  var URLS = ["wss://broker.emqx.io:8084/mqtt", "wss://test.mosquitto.org:8081/mqtt"];
  var KEEP = 30, enc = new TextEncoder(), dec = new TextDecoder();

  function join(parts){
    var n = 0, at = 0; parts.forEach(function(p){ n += p.length; });
    var out = new Uint8Array(n); parts.forEach(function(p){ out.set(p, at); at += p.length; });
    return out;
  }
  function str(s){ var b = enc.encode(s); return join([[b.length >> 8, b.length & 255], b]); }
  function packet(head, body){
    var len = [], n = body.length;
    do { var d = n % 128; n = n >> 7; len.push(n ? d | 128 : d); } while(n);
    return join([[head], len, body]);
  }

  // The small part of MQTT 3.1.1 needed here: connect, subscribe to one topic, publish without receipts.
  function mqtt(url, topic, cb){
    var ws, up = false, over = false, buf = new Uint8Array(0), heard = Date.now(), timer;
    function end(){ if(over) return; over = true; up = false; clearInterval(timer); try{ ws.close(); }catch(e){} cb.down(); }
    function handle(type, body){
      if(type === 2){
        if(body[1] !== 0) return end();
        ws.send(packet(0x82, join([[0, 1], str(topic), [0]])));
      }
      else if(type === 9){ if(body[2] === 128) return end(); up = true; cb.up(); }
      else if(type === 3) cb.data(body.slice(2 + (body[0] << 8 | body[1])));
    }
    try{ ws = new WebSocket(url, "mqtt"); }catch(e){ setTimeout(end, 0); return { send:function(){}, close:end }; }
    ws.binaryType = "arraybuffer";
    ws.onopen = function(){
      var id = "chew" + Array.from(crypto.getRandomValues(new Uint8Array(8)), function(b){ return (b % 36).toString(36); }).join("");
      ws.send(packet(0x10, join([str("MQTT"), [4, 2, 0, KEEP], str(id)])));
    };
    ws.onmessage = function(e){
      heard = Date.now();
      buf = join([buf, new Uint8Array(e.data)]);
      while(buf.length > 1){                    // one WebSocket message can hold part of a packet, or several
        var n = 0, k = 0, b;
        do { if(1 + k >= buf.length) return; b = buf[1 + k]; n += (b & 127) << (7 * k); k++; } while(b & 128 && k < 4);
        if(buf.length < 1 + k + n) return;
        var type = buf[0] >> 4, body = buf.slice(1 + k, 1 + k + n);
        buf = buf.slice(1 + k + n);
        handle(type, body);
        if(over) return;
      }
    };
    ws.onclose = ws.onerror = end;
    timer = setInterval(function(){
      if(Date.now() - heard > (up ? KEEP * 1000 : 9000)) return end();
      if(up) ws.send(new Uint8Array([0xC0, 0]));
    }, 10000);
    return { close:end, send:function(to, bytes){
      if(up && ws.readyState === 1 && ws.bufferedAmount < 262144) ws.send(packet(0x30, join([str(to), bytes])));
    } };
  }

  function secrets(code){
    function sha(s){ return crypto.subtle.digest("SHA-256", enc.encode(s)); }
    return Promise.all([sha("room:" + code), sha("key:" + code)]).then(function(r){
      var room = Array.from(new Uint8Array(r[0]).slice(0, 16), function(b){ return (b + 256).toString(16).slice(1); }).join("");
      return crypto.subtle.importKey("raw", r[1], "AES-GCM", false, ["encrypt", "decrypt"]).then(function(key){ return { base:"chews/" + room, key:key }; });
    });
  }

  // One server. The queues keep messages in order while they are being encrypted and decrypted.
  function line(url, s, host, cb){
    var out = Promise.resolve(), inn = Promise.resolve();
    var m = mqtt(url, s.base + (host ? "/up" : "/down"), { up:cb.up, down:cb.down, data:function(b){
      inn = inn.then(function(){ return crypto.subtle.decrypt({ name:"AES-GCM", iv:b.slice(0, 12) }, s.key, b.slice(12)); })
        .then(function(p){ cb.data(JSON.parse(dec.decode(p))); }).catch(function(){});   // not ours, or damaged
    } });
    return { close:m.close, send:function(msg){
      var iv = crypto.getRandomValues(new Uint8Array(12)), text = enc.encode(JSON.stringify(msg));
      out = out.then(function(){ return crypto.subtle.encrypt({ name:"AES-GCM", iv:iv }, s.key, text); })
        .then(function(c){ m.send(s.base + (host ? "/down" : "/up"), join([iv, new Uint8Array(c)])); }).catch(function(){});
    } };
  }
  function urls(){ return window.__relayUrls || URLS; }
  function able(){ return !!(window.crypto && crypto.subtle && window.WebSocket); }

  // Big screen. cb: status(any server up), data(msg, reply)
  function host(code, cb){
    var lines = {}, up = {}, closed = false;
    function status(){ cb.status(Object.keys(up).length > 0); }
    if(able()) secrets(code).then(function(s){
      urls().forEach(function(url){
        var tries = 0;
        (function open(){
          if(closed) return;
          var l = lines[url] = line(url, s, true, {
            up:function(){ tries = 0; up[url] = 1; status(); },
            down:function(){ delete up[url]; status(); if(!closed) setTimeout(open, Math.min(30000, 2000 * Math.pow(2, tries++))); },
            data:function(m){ cb.data(m, function(x){ l.send(x); }, url); }
          });
        })();
      });
    });
    return {
      send:function(msg, only){ Object.keys(lines).forEach(function(u){ if(up[u] && only[u]) lines[u].send(msg); }); },
      close:function(){ closed = true; Object.keys(lines).forEach(function(u){ lines[u].close(); }); }
    };
  }

  // Phone. cb: up() when a server is ready (say hello then), data(msg), lost()
  function phone(code, cb){
    var l = null, closed = false, n = 0, answered = false, timer;
    function next(s){
      if(closed) return;
      answered = false;
      var mine = l = line(urls()[n++ % urls().length], s, false, {
        up:function(){ if(mine === l) cb.up(); },
        data:function(m){ if(mine === l && !closed){ answered = true; cb.data(m); } },
        down:function(){ if(mine !== l || closed) return; clearTimeout(timer); if(answered) cb.lost(); timer = setTimeout(function(){ next(s); }, 1500); }
      });
      clearTimeout(timer);
      timer = setTimeout(function(){ if(!answered && mine === l) mine.close(); }, 7000);   // no big screen here: try the next server
    }
    if(able()) secrets(code).then(next);
    return { send:function(m){ if(l) l.send(m); }, close:function(){ closed = true; clearTimeout(timer); if(l) l.close(); } };
  }
  return { host:host, phone:phone };
})();
