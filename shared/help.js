/* Opens and closes the page's <dialog id="help">. Any element with data-help opens it. */
(function(){
  "use strict";
  var d = document.getElementById("help");
  document.addEventListener("click", function(e){
    if(e.target.closest("[data-help]")){ d.showModal(); d.scrollTop = 0; }
    else if(e.target === d || e.target.closest("[data-help-close]")) d.close();
  });
})();
