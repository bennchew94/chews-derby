/* The five tile patterns, drawn once as symbols and reused everywhere with Tiles.svg(kind). */
var Tiles = (function(){
  "use strict";
  function around(n, shape, off){ var o = ""; for(var i=0;i<n;i++) o += '<g transform="rotate(' + ((off || 0) + 360 / n * i) + ' 20 20)">' + shape + '</g>'; return o; }
  var ART = [
    // Jade: four leaves meeting in the middle
    '<rect width="40" height="40" fill="#1f8a70"/>' + around(4, '<path d="M20 20Q8 16 5 5Q16 8 20 20Z" fill="#d8f3dc"/><path d="M20 20L8 8" stroke="#1f8a70" stroke-width="1.5"/><circle cx="20" cy="4" r="2.6" fill="#ffd166"/>') + '<circle cx="20" cy="20" r="3.4" fill="#ffd166"/>',
    // Rose: a round flower
    '<rect width="40" height="40" fill="#fbd3dc"/>' + around(4, '<path d="M0 0H11A11 11 0 0 1 0 11Z" fill="#c2375f"/>') + around(8, '<ellipse cx="20" cy="11.5" rx="4.4" ry="6.5" fill="#e0567a" stroke="#fff" stroke-width="1"/>') + '<circle cx="20" cy="20" r="4.6" fill="#ffd166"/>',
    // Cobalt: nested diamonds
    '<rect width="40" height="40" fill="#f3f7ff"/>' + around(4, '<path d="M0 0H15L0 15Z" fill="#2453b3"/>') + '<path d="M20 5L35 20L20 35L5 20Z" fill="#2453b3"/><path d="M20 10.5L29.5 20L20 29.5L10.5 20Z" fill="#f3f7ff"/><path d="M20 15L25 20L20 25L15 20Z" fill="#2453b3"/>',
    // Saffron: a sun
    '<rect width="40" height="40" fill="#f6ae2d"/>' + around(8, '<path d="M20 2.5L24 13H16Z" fill="#a4351c"/>') + '<circle cx="20" cy="20" r="8" fill="#fff3d1"/><circle cx="20" cy="20" r="3.6" fill="#a4351c"/>',
    // Ebony: woven lattice
    '<rect width="40" height="40" fill="#2b2238"/><path d="M-4 20L20 -4M20 44L44 20M-4 20L20 44M20 -4L44 20" stroke="#d9c7f0" stroke-width="4"/><path d="M0 0L40 40M40 0L0 40" stroke="#8c6bb8" stroke-width="3"/><rect x="15" y="15" width="10" height="10" fill="#d9c7f0" transform="rotate(45 20 20)"/>'
  ];
  var box = document.createElement("div");
  box.innerHTML = '<svg width="0" height="0" style="position:absolute" aria-hidden="true">' + ART.map(function(a, i){ return '<symbol id="tile' + i + '" viewBox="0 0 40 40">' + a + '</symbol>'; }).join("") + '</svg>';
  document.body.insertBefore(box.firstChild, document.body.firstChild);
  return { svg:function(c){ return '<svg viewBox="0 0 40 40" aria-hidden="true"><use href="#tile' + c + '"/></svg>'; } };
})();
