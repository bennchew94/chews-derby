/* Tutorial tips for Chew's Island. */
var Tips = (function(){
  "use strict";
  var R = Rules.RES, C = Rules.COST;
  return function(v, x){
    function esc(s){ return String(s).replace(/[&<>"']/g, function(c){ return "&#" + c.charCodeAt(0) + ";"; }); }
    function T(t, b, p){ return { t:t, b:b, p:p || "" }; }
    function nm(i){ return esc(v.players[i].name); }
    function has(a, b){ return b.every(function(n, r){ return a[r] >= n; }); }
    function sum(a){ return a.reduce(function(p, q){ return p + q; }, 0); }
    function spot(i){ return 'g[data-act=spot][data-i="' + i + '"]'; }
    function need(k){ return C[k].map(function(n, r){ var m = n - v.me.res[r]; return m > 0 ? m + " " + R[r].name : ""; }).filter(Boolean).join(" and "); }
    var me = v.me && v.me.i, n = v.players.length, place = "Press the button to confirm, or tap somewhere else.";
    if(v.phase === "lobby"){
      if(!x.host) return v.me ? T("You're in", "The game starts when the host presses Start. These tips will then tell you what to press on each turn.") : T("Join the game", "Type your name, then press <b>Join game</b>.", "#action input");
      return n ? T("Start when everyone is in", "Players can still scan the code. With fewer than 3 people, computer players join in. For a first game, 8 points is a good length. Press <b>Start</b> when you're ready.", "[data-act=start]")
        : T("Get the players in", "Each player scans the code with their phone camera and types their name. Playing on this device too? Type your name below and press <b>Join</b>.", ".qr,.host-play input");
    }
    if(v.phase === "over") return T("That's the game", nm(v.winner) + " reached " + v.goal + " points first." + (x.host ? " Press <b>Play again</b> for another." : ""), "[data-act=lobby]");
    if(v.phase === "discard" && v.me && v.me.owe) return T("A 7 was rolled", "You held more than 7 resources, so half must go. Use <b>+</b> to pick " + v.me.owe + " you need least, then press <b>Discard</b>. Spending before a 7 comes up avoids this.", "[data-act=discard]");
    if(!x.mine) return other();
    switch(v.phase){
      case "setup":
        if(x.pick != null) return T("Good spot?", place, "[data-act=place]");
        if(v.kind === "house"){
          var b = Rules.bestCorner(v.size, v.board, v.me.can.house), t = Rules.map(v.size).verts[b].h.map(function(h){ return v.board.hexes[h]; }).filter(function(h){ return h.n; });
          return T("Place a house", "A house collects from every tile it touches. More dots means the number is rolled more often. Try the marked corner: " + t.map(function(h){ return R[h.r].icon + " on " + h.n; }).join(", ") + ".", spot(b));
        }
        return T("Now a road", "Roads lead to where you build next. Tap a glowing edge beside your new house, pointing at land you want.", "#board svg");
      case "roll": return T("Roll the dice", "Every tile with that number pays the houses around it, for all players. A 7 pays nobody and brings the monkey." + (v.me.cards.some(function(c){ return c.ok; }) ? " You may play a card first." : ""), "[data-act=roll]");
      case "monkey": return x.pick != null ? T("Send the monkey here?", place, "[data-act=place]") : T("Move the monkey", "Tap a tile. It pays nothing while the monkey sits there, and you take 1 resource from someone living beside it. Pick a tile the leader uses, not one of yours.", "#board svg");
      case "steal": return T("Take a resource", "Tap the player you want to take from. You get one at random.", "#action .row");
      case "roads": return x.pick != null ? T("Build here?", place, "[data-act=place]") : T("Free roads", "Tap a glowing edge. It joins roads or houses you already have.", "#board svg");
    }
    if(x.mode === "trade") return T("Make a trade", "Use <b>+</b> to choose what you give and what you get. <b>Ask players</b> shows it to everyone. <b>Swap with bank</b> lights up when you give the amount shown under the resource and ask for 1 back.", "#action .card:last-of-type .row");
    if(x.mode === "harvest" || x.mode === "market") return T("Use your card", "Choose what you want, then confirm.", "#action .row");
    if(x.mode) return x.pick != null ? T("Build here?", place, "[data-act=place]") : T("Choose a spot", x.mode === "town" ? "Tap one of your glowing houses. It becomes a town, worth 2 points, and collects double." : "Tap a glowing spot on the island.", "#board svg");
    var can = v.me.can, offers = Object.keys(v.counters);
    if(v.offer && Object.keys(v.offer.yes).some(function(i){ return v.offer.yes[i]; })) return T("Someone said yes", "Press <b>Trade</b> beside their name to do the deal, or <b>Cancel</b> it.", "[data-act=deal]");
    if(offers.length) return T(nm(offers[0]) + " offers you a trade", "Press <b>Accept</b> if it helps you. If not, just carry on.", "[data-act=take]");
    if(can.town.length && has(v.me.res, C.town)) return T("You can build a town", "It replaces a house, scores 1 more point and collects double. Press <b>Town</b>.", "[data-m=town]");
    if(can.house.length && has(v.me.res, C.house)) return T("You can build a house", "That's 1 point, and more tiles to collect from. Press <b>House</b>.", "[data-m=house]");
    if(!can.house.length && can.road.length && has(v.me.res, C.road)) return T("Build a road", "You have nowhere to put a new house yet. Houses must be 2 roads apart, so press <b>Road</b> and head for open land.", "[data-m=road]");
    if(v.deck && has(v.me.res, C.card)) return T("You can buy a card", "Cards give surprises: extra resources, free roads, a ranger to move the monkey, or a secret point. Press <b>Card</b>, or save up for a house.", "[data-act=buy]");
    var goal = can.house.length ? "house" : can.road.length ? "road" : "town", rich = v.me.res.some(function(q, r){ return q >= v.me.rate[r]; });
    return T(sum(v.me.res) > 1 ? "Trade or finish" : "Finish your turn", "For a " + goal + " you still need " + need(goal) + ". " + (sum(v.me.res) > 1 ? "Press <b>Trade</b> to ask the others" + (rich ? " or swap with the bank" : "") + ". Nothing useful? Press <b>End turn</b>." : "Nothing to trade yet, so press <b>End turn</b>."), sum(v.me.res) > 1 ? "[data-m=trade],[data-act=end]" : "[data-act=end]");

    function other(){
      var who = nm(v.turn);
      switch(v.phase){
        case "setup": return T(who + " is placing a " + v.kind, "Everyone places two houses and two roads before the game starts. " + (me != null ? "While you wait, look for a corner that touches three tiles with many dots." : "The second house gives its owner their first resources."));
        case "roll": return T(who + " rolls next", "Watch the number. " + (me != null ? "If one of your tiles has it, you collect too, even on someone else's turn." : "Every house beside a tile with that number collects."));
        case "discard": return T("A 7 was rolled", "Anyone holding more than 7 resources must discard half. Then the monkey moves.");
        case "monkey": case "steal": return T(who + " moves the monkey", "The tile it sits on pays nothing until it moves again.");
        case "roads": return T(who + " builds free roads", "They played the Road crew card.");
      }
      if(me == null) return T(who + " is trading and building", "Houses are worth 1 point and towns 2. The first to " + v.goal + " points wins.");
      if(x.mode === "trade") return T("Your offer to " + who, "Use <b>+</b> to choose what you give and what you get, then press <b>Send</b>.", "#action .row");
      if(v.offer && v.offer.yes[me] == null) return has(v.me.res, v.offer.want) ? T(who + " wants to trade", "Press <b>Yes</b> if you'd like what they give more than what they ask for. They then pick who to trade with.", "#action .choices") : T(who + " wants to trade", "You don't have what they want. Press <b>No</b>, or offer something else.", "[data-act=no]");
      return T(who + " is trading and building", "You can still trade: if you need something, press <b>Offer " + who + " a trade</b>. Your turn will come round.", "");
    }
  };
})();
