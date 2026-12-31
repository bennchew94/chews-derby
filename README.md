# Chew's Games

Party games for family gatherings: https://bennchew94.github.io/chews-derby/

The front page (`index.html`) is the game menu. Each game has its own folder:

| Game | Folder | Players |
| --- | --- | --- |
| Chew's Derby | `derby/` | up to 20 |
| Chew's Avalon | `avalon/` | 5 to 10 |
| Chew's Island | `island/` | 2 to 6 |

Open a game on the big screen, then everyone scans the QR code or opens the shared link. No accounts or sign-in needed. Phones connect straight to the big screen using PeerJS (WebRTC), so keep the game open there while people are playing.

## Chew's Derby

A 6-horse race. Guests type their name and pick a horse on their phones. When the race ends, the screen shows who picked the winner. No phone? Add the player on the big screen. Everything lives in `derby/index.html`. Join links from when the Derby was the front page still work.

## The board games

Each has a "How to play" button on every screen (the `<dialog id="help">` in its `index.html`).

- **Chew's Avalon** is a hidden-role game. Roles, votes and quest cards stay on each player's phone.
- **Chew's Island** is our own island trading and building game: roll for resources, trade, build roads, houses and towns, and race to 10 points. The island is different every game, and larger with 5 or 6 players.

How they are built:

- `rules.js` holds all the rules, and decides what each phone is allowed to know. `ui.js` draws the screens (and `island/board.js` the island).
- `shared/` has what they have in common: `net.js` connects the phones, `base.css` is the common look, `help.js` opens the instructions, and `vendor/` holds the PeerJS and QR code libraries.
- The host screen runs the game. If it reloads, the game carries on and the phones reconnect. The host can also play from the host screen.
- Run the rule tests with `node avalon/rules.test.js` and `node island/rules.test.js`.
