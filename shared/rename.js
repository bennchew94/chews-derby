/* "Change name" box, used by every game.
   Rename.open({name: current name, max: longest name, taken: other players' names, save: function(newName)}) */
var Rename = (function(){
  "use strict";
  var d = document.createElement("dialog"), o = null;
  d.id = "rename"; d.setAttribute("aria-labelledby", "renameTitle");
  d.innerHTML = '<form autocomplete="off"><h2 id="renameTitle">Change your name</h2><input aria-label="Your name" placeholder="Your name" aria-describedby="renameErr"><p id="renameErr" role="alert"></p>' +
    '<div class="rn-btns"><button type="button" class="rn-no">Cancel</button><button class="rn-ok">Save</button></div></form>';
  document.body.appendChild(d);
  var input = d.querySelector("input"), err = d.querySelector("#renameErr");
  d.querySelector("form").addEventListener("submit", function(e){
    e.preventDefault(); e.stopPropagation();           // the page's own forms join the game
    var n = input.value.replace(/\s+/g, " ").trim();
    if(!n) err.textContent = "Type a name first.";
    else if(o.taken.some(function(t){ return t.toLowerCase() === n.toLowerCase(); })) err.textContent = "That name is taken. Try another one.";
    else { d.close(); if(n !== o.name) o.save(n); }
  });
  d.addEventListener("click", function(e){ if(e.target === d || e.target.closest(".rn-no")) d.close(); });
  input.addEventListener("input", function(){ err.textContent = ""; });
  return { open:function(opts){ o = opts; input.maxLength = o.max; input.value = o.name; err.textContent = ""; d.showModal(); input.focus(); input.select(); } };
})();
