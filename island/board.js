/* Draws the island as one SVG. spots = {kind, at:[...], pick} are the places this player may tap. */
var Board = (function(){
  "use strict";
  var U = 100, LAND = ["#2f8a57", "#b85a3e", "#b7d468", "#ffb44a", "#8fa0bd"], WILD = "#1d4a3c";
  var COLORS = ["#e5383b", "#2f7bff", "#ffffff", "#8e44ec", "#ff7ac6", "#1d1f26"];
  function f(n){ return Math.round(n * 10) / 10; }
  function line(i){ return i === 5 ? "#fff" : "#10222b"; }

  // A house on stilts, or a town: a taller house with a wing and a flag. Drawn around its own centre.
  function home(x, y, p, town){
    var a = ' fill="' + COLORS[p] + '" stroke="' + line(p) + '" stroke-width="5" stroke-linejoin="round"', leg = ' stroke="' + line(p) + '" stroke-width="6"';
    return '<g transform="translate(' + f(x) + ' ' + f(y) + ')">' + (town
      ? '<path d="M-30 16V32M-4 16V32M28 16V32"' + leg + '/><path d="M4 18V-2H34V18Z"' + a + '/><path d="M-32 18V-12L-13 -32L6 -12V18Z"' + a + '/><path d="M-13 -32V-54L8 -46L-13 -38" ' + a + '/>'
      : '<path d="M-15 12V26M15 12V26"' + leg + '/><path d="M-17 14V-6H-27L0 -30L27 -6H17V14Z"' + a + '/>') + '</g>';
  }
  function road(g, e, p, cls){
    var a = g.verts[g.edges[e].a], b = g.verts[g.edges[e].b], t = .2;
    var d = 'x1="' + f((a.x + (b.x - a.x) * t) * U) + '" y1="' + f((a.y + (b.y - a.y) * t) * U) + '" x2="' + f((b.x + (a.x - b.x) * t) * U) + '" y2="' + f((b.y + (a.y - b.y) * t) * U) + '" stroke-linecap="round"';
    return cls ? '<line class="' + cls + '" ' + d + '/>' : '<line ' + d + ' stroke="' + line(p) + '" stroke-width="24"/><line ' + d + ' stroke="' + COLORS[p] + '" stroke-width="14"/>';
  }
  function hexPath(g, h, k){
    return h.v.map(function(v){ var q = g.verts[v]; return f((h.x + (q.x - h.x) * k) * U) + "," + f((h.y + (q.y - h.y) * k) * U); }).join(" ");
  }

  function draw(v, spots){
    var g = Rules.map(v.size), R = Rules.RES, hit = v.dice && v.phase !== "over" ? v.dice[0] + v.dice[1] : 0;
    var mx = Math.max.apply(null, g.verts.map(function(q){ return q.x; })) + .93, my = Math.max.apply(null, g.verts.map(function(q){ return q.y; })) + .65;
    var o = '<svg viewBox="' + [-mx * U, -my * U, 2 * mx * U, 2 * my * U].map(f).join(" ") + '" role="img" aria-label="The island">';
    g.hexes.forEach(function(h){ o += '<polygon points="' + hexPath(g, h, 1) + '" fill="#f3dfa8" stroke="#f3dfa8" stroke-width="34" stroke-linejoin="round"/>'; });

    v.board.jetties.forEach(function(j){
      var e = g.edges[j.e], a = g.verts[e.a], b = g.verts[e.b], h = g.hexes[e.h[0]], cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
      var dx = cx - h.x, dy = cy - h.y, l = Math.hypot(dx, dy), x = (cx + dx / l * .5) * U, y = (cy + dy / l * .5) * U;
      o += [a, b].map(function(q){ return '<line x1="' + f(q.x * U) + '" y1="' + f(q.y * U) + '" x2="' + f(x) + '" y2="' + f(y) + '" stroke="#8a5a34" stroke-width="10" stroke-dasharray="12 5"/>'; }).join("") +
        '<rect x="' + f(x - 38) + '" y="' + f(y - 21) + '" width="76" height="42" rx="12" fill="#fff"/><text class="jt" x="' + f(x) + '" y="' + f(y + 10) + '">' + (j.r < 0 ? "3 : 1" : "2 " + R[j.r].icon) + '</text>';
    });

    v.board.hexes.forEach(function(t, i){
      var h = g.hexes[i], x = h.x * U, y = h.y * U, ape = v.board.monkey === i, on = hit && t.n === hit && !ape, big = t.n === 6 || t.n === 8;
      o += '<polygon points="' + hexPath(g, h, .87) + '" fill="' + (t.r < 0 ? WILD : LAND[t.r]) + '" stroke="' + (on ? "#fff" : t.r < 0 ? WILD : LAND[t.r]) + '" stroke-width="' + (on ? 14 : 10) + '" stroke-linejoin="round"/>';
      o += '<text class="em" x="' + f(x) + '" y="' + f(y - 14) + '">' + (t.r < 0 ? "🌴" : R[t.r].icon) + '</text>';
      if(t.n){
        o += '<rect x="' + f(x - 32) + '" y="' + f(y + 2) + '" width="64" height="54" rx="16" fill="' + (big ? "#ffd166" : "#10222b") + '"' + (ape ? ' opacity=".45"' : "") + '/><text class="num" x="' + f(x) + '" y="' + f(y + 35) + '" fill="' + (big ? "#10222b" : "#fff") + '">' + t.n + '</text>';
        for(var k=0, n=6 - Math.abs(7 - t.n);k<n;k++) o += '<circle cx="' + f(x + (k - (n - 1) / 2) * 10) + '" cy="' + f(y + 46) + '" r="3.4" fill="' + (big ? "#10222b" : "#fff") + '"/>';
      }
      if(ape) o += '<circle cx="' + f(x) + '" cy="' + f(y - 33) + '" r="37" fill="#10222b" stroke="#fff" stroke-width="5"/><text class="ape" x="' + f(x) + '" y="' + f(y - 15) + '">🐒</text>';
    });

    var s = spots || { at:[] };
    Object.keys(v.roads).forEach(function(e){ o += road(g, e, v.roads[e]); });
    if(s.kind === "road" && s.pick != null) o += road(g, s.pick, v.turn);
    Object.keys(v.homes).forEach(function(k){
      var q = g.verts[k], h = v.homes[k]; o += home(q.x * U, q.y * U, h.p, h.town || s.kind === "town" && s.pick === +k);
    });
    if(s.kind === "house" && s.pick != null) o += home(g.verts[s.pick].x * U, g.verts[s.pick].y * U, v.turn, false);

    s.at.forEach(function(i){
      var x, y, mark, r = 40, on = s.pick === i;
      if(s.kind === "monkey"){ x = g.hexes[i].x; y = g.hexes[i].y; r = 80; mark = '<polygon class="spot' + (on ? " on" : "") + '" points="' + hexPath(g, g.hexes[i], .87) + '"/>'; }
      else if(s.kind === "road"){ var e = g.edges[i], a = g.verts[e.a], b = g.verts[e.b]; x = (a.x + b.x) / 2; y = (a.y + b.y) / 2; mark = on ? "" : road(g, i, 0, "spot"); }
      else { x = g.verts[i].x; y = g.verts[i].y; mark = '<circle class="spot' + (on ? " on" : "") + '" cx="' + f(x * U) + '" cy="' + f(y * U) + '" r="' + (on || s.kind === "town" ? 44 : 20) + '"/>'; }
      o += '<g class="tap" data-act="spot" data-i="' + i + '" role="button" tabindex="0" aria-label="Spot ' + (i + 1) + '">' + mark + '<circle cx="' + f(x * U) + '" cy="' + f(y * U) + '" r="' + r + '" fill="transparent"/></g>';
    });
    return o + '</svg>';
  }
  return { draw:draw, COLORS:COLORS };
})();
