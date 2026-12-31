/* A short "Your turn" banner, so a player who has looked away knows the game is waiting for them. */
var Fx = (function(){
  "use strict";
  var el = null;
  function cue(text){
    if(!el){ el = document.createElement("div"); el.id = "cue"; el.setAttribute("aria-hidden", "true"); document.body.appendChild(el); }
    el.textContent = text; el.classList.remove("go"); void el.offsetWidth; el.classList.add("go");
    if(navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate(120);
  }
  return { cue:cue };
})();
