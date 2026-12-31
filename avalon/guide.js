/* Tutorial tips for Chew's Avalon. Phones lie on the table, so a tip must never give away a role. */
var Tips = (function(){
  "use strict";
  return function(v, x){
    function esc(s){ return String(s).replace(/[&<>"']/g, function(c){ return "&#" + c.charCodeAt(0) + ";"; }); }
    function T(t, b, p){ return { t:t, b:b, p:p || "" }; }
    function nm(i){ return esc(v.players[i].name); }
    var me = v.me && v.me.i, n = v.players.length, size = v.sizes && v.sizes[v.quest], lead = me != null && me === v.leader;
    var go = x.host || lead ? " Press <b>Continue</b>." : " " + (v.leader != null ? nm(v.leader) : "The leader") + " or the host screen moves the game on.";
    switch(v.phase){
      case "lobby":
        if(!x.host) return v.me ? T("You're in", "The game starts when the host presses Start. These tips will then tell you what to press at each step.") : T("Join the game", "Type your name, then press <b>Join game</b>.", "#action input");
        return n ? T("Start when everyone is in", "Players can still scan the code. This game needs 5, so computer players take any empty seats. Press <b>Start</b> when you're ready.", "[data-act=start]")
          : T("Get the players in", "Each player scans the code with their phone camera and types their name. Playing on this device too? Type your name below and press <b>Join</b>.", ".qr,.host-play input");
      case "night":
        if(me == null) return T("Everyone checks their role", "Each phone has a secret card. Hold it to read it, and let go to hide it. Most players are good. A few are evil and know each other.");
        if(v.players[me].done) return T("Keep it secret", "You can hold your card again at any time to check it. Next, the leader picks a team.");
        return x.seen ? T("Read it? Then confirm", "Remember your side and any names you were shown. Then press <b>I know my role</b>.", "[data-act=seen]")
          : T("Find out who you are", "Make sure nobody can see your screen. Then <b>press and hold</b> the dark card. It hides as soon as you let go.", "[data-hold]");
      case "team":
        if(!lead) return T(nm(v.leader) + " is picking a team", "Talk about it out loud. Good players want a team with no evil in it. Evil players want to get on without looking suspicious.");
        return v.team.length < size ? T("You lead: pick " + size + " players", "Tap the names of people you trust. You can pick yourself. " + (v.results.length ? "Check who was on the quests that failed." : "Nobody knows much yet, so the first team is mostly a guess."), "#action .people")
          : T("Team ready", "Tell everyone why you chose them, then press <b>Call the vote</b>.", "[data-act=propose]");
      case "vote":
        if(me == null) return T("Everyone votes on the team", "More than half must say Yes. If not, the next player leads and picks a new team.");
        return v.me.vote === null ? T("Do you trust this team?", "Press <b>Yes</b> to send them, or <b>No</b> to pass the lead to the next player. Everyone will see how you voted. " + (v.rejects === v.maxRejects - 1 ? "Careful: one more rejected team and evil wins." : "Five rejected teams in a row means evil wins."), "#action .choices")
          : T("Vote is in", "You can still change it until everyone has voted.");
      case "voted": return T(v.lastVote.ok ? "The team goes" : "The team was rejected", "Look at who voted Yes and who voted No. It often tells you who wants what." + go, "[data-act=next]");
      case "quest":
        if(me == null || v.team.indexOf(me) < 0) return T("The team is on the quest", "Each of them secretly plays Success or Fail. " + (v.quest === 3 && v.twoFails ? "This quest needs two Fails to fail." : "One Fail is enough to fail it."));
        if(v.me.played) return T("Card played", "Nobody will know which card was yours. They only see how many Fails there were.");
        return x.card === null ? T("Pick a card in secret", "If you are good, you must pick <b>Success</b>. If you are evil, you choose: Fail hurts the good side, but Success keeps you hidden.", "#action .choices")
          : T("Ready?", "You can still switch. Press <b>Play card</b> when you're sure.", "[data-act=play]");
      case "quested": var r = v.results[v.results.length - 1]; return T(r.ok ? "It worked" : "It failed", (r.ok ? "Nobody played Fail, or not enough did. An evil player may still be hiding in that team." : r.fails + " of the " + r.team.length + " played Fail, so there is evil in that team. Ask them questions.") + " Three of the same result decides the game." + go, "[data-act=next]");
      case "assassin": return v.me && v.me.targets ? T("Your last chance", "Who seemed to know too much? Tap the player you think is <b>Merlin</b>, then press <b>Confirm</b>. If you're right, evil wins.", x.card === null ? "#action .people" : "[data-act=stab]")
        : T("One last twist", "Good won three quests, but the Assassin now guesses who Merlin is. Don't react to anything they say.");
      case "over": return T("That's the game", "All the roles are shown below. Work out who fooled you." + (x.host ? " Press <b>Play again</b> for another." : ""), "[data-act=lobby]");
    }
    return null;
  };
})();
