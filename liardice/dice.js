/* Draws one die. As on dice from this part of the world, the 1 and the 4 are red. */
var Dice = (function(){
  "use strict";
  var P = { 1:[[50,50]], 2:[[28,28],[72,72]], 3:[[26,26],[50,50],[74,74]], 4:[[29,29],[71,29],[29,71],[71,71]], 5:[[27,27],[73,27],[50,50],[27,73],[73,73]], 6:[[29,25],[29,50],[29,75],[71,25],[71,50],[71,75]] };
  return { svg:function(f){
    var red = f === 1 || f === 4;
    return '<svg viewBox="0 0 100 100" aria-hidden="true"><rect x="3" y="7" width="94" height="92" rx="20" fill="#c9b89a"/><rect x="3" y="2" width="94" height="92" rx="20" fill="#fffdf6" stroke="#d8c8a8" stroke-width="2"/>' +
      P[f].map(function(p){ return '<circle cx="' + p[0] + '" cy="' + (p[1] - 2) + '" r="' + (f === 1 ? 17 : 10) + '" fill="' + (red ? "#d21f30" : "#1d2233") + '"/>'; }).join("") + '</svg>';
  } };
})();
