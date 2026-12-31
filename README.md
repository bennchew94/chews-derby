# Chew's Derby

A 6-horse race for family gatherings. Open the page on the big screen, guests scan the QR code with their phones, type their name and pick a horse (up to 20 players). When the race ends, the screen shows who picked the winner.

- No accounts or sign-in needed. Phones connect straight to the big screen using PeerJS (WebRTC), so keep the game open on the big screen while people are betting.
- No phone? Add the player's name and pick on the big screen.
- Everything lives in `index.html`.

## Chew's Avalon

`avalon/` is The Resistance: Avalon for 5 to 10 players: https://bennchew94.github.io/chews-derby/avalon/

- Open it on the big screen, then everyone scans the QR code or opens the shared link. Roles, votes and quest cards stay on each player's phone. The host can also play from the host screen.
- `avalon/rules.js` holds all the rules, and decides what each phone is allowed to know. `net.js` connects the phones (PeerJS, same as the Derby). `ui.js` draws the screens.
- The host screen runs the game, so keep it open. If it reloads, the game carries on and the phones reconnect.
- With 2 to 4 players the lobby offers a test game, to try the phones and the flow. Real games need 5.
- Run the rule tests with `node avalon/rules.test.js`.
