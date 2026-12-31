/* Tutorial tips for Chew's Shophouse. */
var Tips = (function(){
  "use strict";
  return function(v, x){
    function esc(s){ return String(s).replace(/[&<>"']/g, function(c){ return "&#" + c.charCodeAt(0) + ";"; }); }
    function T(t, b, p){ return { t:t, b:b, p:p || "" }; }
    function nm(i){ return esc(v.players[i].name); }
    function where(m){ return m.from === Rules.TABLE ? "on the table" : "in crate " + (m.from + 1); }
    function tiles(m){ return "<b>" + m.n + " " + Rules.TILES[m.c] + "</b>"; }
    var me = v.me && v.me.i, n = v.players.length;
    if(v.phase === "lobby"){
      if(!x.host) return v.me ? T("You're in", "The game starts when the host presses Start. These tips will then tell you what to press on each turn.") : T("Join the game", "Type your name, then press <b>Join game</b>.", "#action input");
      return n ? T("Start when everyone is in", "Players can still scan the code. With fewer than 3 people, computer players join in. Press <b>Start</b> when you're ready.", "[data-act=start]")
        : T("Get the players in", "Each player scans the code with their phone camera and types their name. Playing on this device too? Type your name below and press <b>Join</b>.", ".qr,.host-play input");
    }
    if(v.phase === "laid") return T("The floor is laid", "Every full row moved one tile across to the floor. The small numbers show what each new tile scored: 1 on its own, more when it touches others. Broken tiles cost points. Press <b>Next round</b>.", "[data-act=next]");
    if(v.phase === "over") return T("That's the game", "Someone finished a full row across, so the game ended and bonus points were added. The highest score wins." + (x.host ? " Press <b>Play again</b> for another." : ""), "[data-act=lobby]");
    if(me == null) return T(nm(v.turn) + " is choosing", "They take every tile of one pattern from one crate, or from the table. The rest of that crate slides onto the table.");
    if(!x.mine){
      return v.last && v.last.p === me ? T("Good. Now " + nm(v.turn) + " plays", "Your tiles are waiting on the left of your board. When a row is full, one tile moves to the floor at the end of the round.")
        : T(nm(v.turn) + " is choosing", "While you wait, look at your rows. Which patterns do you still need, and how many?");
    }
    var s = { b:v.players, crates:v.crates, table:v.table, cat:v.cat };
    if(!x.sel){
      var m = Rules.best(s, me);
      return T("Pick a pattern", "You get every tile of that pattern from one place. Try " + tiles(m) + " " + where(m) + (m.row < 0 ? ". They don't fit anywhere, but it is the smallest loss." : m.lost ? ". " + m.lost + " will break, but the other choices are worse." : m.gap ? ". They start filling row " + (m.row + 1) + "." : ". They fill row " + (m.row + 1) + " exactly.") + (m.from === Rules.TABLE && v.cat ? " You also get the lucky cat: you go first next round, for 1 point." : ""),
        '[data-act=tile][data-i="' + m.from + '"][data-c="' + m.c + '"]');
    }
    var mine = Rules.moves(s, me).filter(function(a){ return a.from === x.sel.from && a.c === x.sel.c; });
    if(!mine.length) return null;
    var b = Rules.best(s, me, mine);
    if(x.row === null) return T("Choose a row", "You picked " + tiles(b) + ". Tap a glowing row. " + (b.row < 0 ? "No row can take them, so they must go in <b>Broken</b>." : "Row " + (b.row + 1) + " is a good fit" + (b.lost ? ", though " + b.lost + " will break." : b.gap ? ", with " + b.gap + " more to go." : ".")) + " Wrong pattern? Tap another one.", '[data-act=row][data-i="' + b.row + '"]');
    return T("Check and place", "The faded tiles show where they will land. Extra tiles fall into <b>Broken</b> and cost points. Happy? Press <b>" + (x.row < 0 ? "Break" : "Place") + "</b>, or tap another row.", "[data-act=place]");
  };
})();
