/* Tutorial mode: a card that tells each player what is happening, what to press and why.
   Each game's guide.js picks the tip: {t: title, b: text, p: selector of what to press}. */
var Guide = (function(){
  "use strict";
  var box = document.createElement("div"), hidden = false, last = null, exit = null;
  box.id = "guide"; box.hidden = true;
  document.querySelector("main,#guideSlot").before(box);
  function draw(tip){
    document.querySelectorAll(".point").forEach(function(e){ e.classList.remove("point"); });
    box.hidden = !tip;
    var html = !tip ? "" : hidden ? '<button class="g-show">🎓 Show tutorial tips</button>'
      : '<div class="g-card" role="status"><div class="g-top"><b>🎓 ' + tip.t + '</b><button class="g-exit">Exit tutorial</button></div><p>' + tip.b + '</p></div>';
    if(box._h !== html){ box._h = html; box.innerHTML = html; }
    if(tip && !hidden && tip.p) document.querySelectorAll(tip.p).forEach(function(e){ e.classList.add("point"); });
  }
  box.addEventListener("click", function(e){
    if(e.target.closest(".g-show")) hidden = false;
    else if(e.target.closest(".g-exit")){ if(exit) return exit(); hidden = true; }
    else return;
    draw(last);
  });
  return {
    // onExit: the host screen ends the tutorial for everyone. Without it, only this phone hides its tips.
    show:function(tip, onExit){ if(!tip) hidden = false; last = tip; exit = onExit || null; draw(tip); },
    toggle:function(on, seats){ return '<button class="g-toggle' + (on ? " on" : "") + '" data-act="guide" aria-pressed="' + !!on + '"><span class="g-sw"></span><span><b>🎓 Tutorial mode ' + (on ? "on" : "off") + '</b><small>Tips on every screen for what to press and why. ' + seats + '</small></span></button>'; }
  };
})();
