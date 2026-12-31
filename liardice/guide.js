/* Tutorial tips for Chew's Liar Dice. */
var Tips = (function(){
  "use strict";
  return function(v, x){
    function esc(s){ return String(s).replace(/[&<>"']/g, function(c){ return "&#" + c.charCodeAt(0) + ";"; }); }
    function T(t, b, p){ return { t:t, b:b, p:p || "" }; }
    function nm(i){ return esc(v.players[i].name); }
    function say(b){ return "<b>" + Rules.say(b.n, b.f) + "</b>"; }
    var me = v.me && v.me.i, n = v.players.length;
    if(v.phase === "lobby"){
      if(!x.host) return v.me ? T("You're in", "The game starts when the host presses Start. These tips will then tell you what to press on each turn.") : T("Join the game", "Type your name, then press <b>Join game</b>.", "#action input");
      return n ? T("Start when everyone is in", "Players can still scan the code. With fewer than 3 people, computer players join in. Press <b>Start</b> when you're ready.", "[data-act=start]")
        : T("Get the players in", "Each player scans the code with their phone camera and types their name. Playing on this device too? Type your name below and press <b>Join</b>.", ".qr,.host-play input");
    }
    if(v.phase === "over") return T("That's the game", "Only one player still has lives, so they win." + (x.host ? " Press <b>Play again</b> for another." : ""), "[data-act=lobby]");
    var b = v.bid;
    // Says how to count, and leaves the result for the screen to reveal.
    if(v.phase === "reveal") return T("Count the glowing dice", "The bid was " + say(b) + ". " + (v.wild && b.f !== 1 ? "Ones are wild, so they count too. " : "") + "If there are at least " + b.n + ", the bid was true and " + nm(v.report.by) + " loses a life. If not, " + nm(b.p) + " does. Then press <b>Next round</b>.", "[data-act=next]");
    if(me == null) return T(nm(v.turn) + "'s move", b ? "They must bid higher than " + say(b) + ", or call " + nm(b.p) + " a liar." : "They start by bidding how many dice of one number are under all the cups together.");
    if(!v.players[me].left) return T("You're out, but keep watching", "You have no lives left. Watch who is bluffing. The last player with lives wins.");
    if(!x.up && !x.seen) return T("Look at your dice", "Tap the cup to lift it. Only you should see them, so keep your screen to yourself.", "[data-act=peek]");
    if(v.me.reroll && x.up && !x.host) return T("You can reshuffle", (v.me.reroll === "same" ? "All your dice are the same" : "You got the same dice as last round") + ", so you may shake again. Press <b>Reshuffle</b>, or keep them and carry on.", "[data-act=reroll]");
    if(!x.mine) return T(nm(v.turn) + "'s move", b && b.p === me ? "Your bid is " + say(b) + ". " + nm(v.turn) + " must now bid higher or call you a liar." : b ? "The bid is " + say(b) + " under all " + v.total + " dice. Do you believe it? You may have to answer it soon." : "They bid first. Listen for a number that matches your own dice.");
    // On the host screen everyone can read the tip, so it must not talk about this player's dice.
    if(x.host) return b ? T("Raise or call", "Do you believe " + say(b) + "? If not, press <b>Call liar</b>. If you do, choose a higher bid and press <b>Bid</b>.", "[data-act=liar],[data-act=bid]")
      : T("Make the first bid", "Choose a number on the dice, then how many you think are under all the cups together. Press <b>Bid</b>.", "[data-act=bid]");
    var m = Rules.advise(v.me.dice, v), own = b ? Rules.count(v.me.dice, b.f, v.wild) : 0;
    if(m.do === "liar") return T("Call it", "You have " + own + " of the " + b.n + " yourself, so the others would need " + (b.n - own) + " more. That is not likely. Press <b>Call liar</b>.", "[data-act=liar]");
    var why = "You have " + Rules.count(v.me.dice, m.f, v.wild) + (v.wild && m.f !== 1 ? ", counting ones as wild" : "") + ". The other " + (v.total - v.me.dice.length) + " dice could hold the rest.";
    if(x.f !== m.f) return T(b ? "Raise the bid" : "Make the first bid", "Try " + say(m) + ". " + why + " First tap the <b>" + m.f + "</b>.", '[data-act=face][data-i="' + m.f + '"]');
    if(x.n !== m.n) return T("How many?", "Press <b>" + (x.n < m.n ? "+" : "−") + "</b> until it says " + m.n + ". You are guessing the total under all the cups, not just yours.", x.n < m.n ? "[data-act=more]" : "[data-act=less]");
    return T("Make your bid", "Press <b>Bid</b>. The next player must go higher or call you a liar. You can also choose another bid and bluff.", "[data-act=bid]");
  };
})();
