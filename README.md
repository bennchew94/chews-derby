# Chew's Games

Party games for family gatherings: https://bennchew94.github.io/chews-derby/

The front page (`index.html`) is the game menu. Each game has its own folder:

| Game | Folder | Players |
| --- | --- | --- |
| Chew's Derby | `derby/` | up to 20 |
| Chew's Avalon | `avalon/` | 5 to 10 |
| Chew's Island | `island/` | 2 to 6 |
| Chew's Shophouse | `shophouse/` | 2 to 6 |
| Chew's Liar Dice | `liardice/` | 2 to 10 |

Open a game on the big screen, then everyone scans the QR code or opens the shared link. No accounts or sign-in needed. Phones connect straight to the big screen using PeerJS (WebRTC), so keep the game open there while people are playing.

## Tutorial mode

Every game has a Tutorial mode switch on the big screen. While it is on, each screen shows what is happening, what to press and why, and computer players ("Robo Ali" and friends) fill the empty seats. A phone can hide its own tips at any time, and the big screen can end the tutorial for everyone without stopping the game. `shared/guide.js` draws the tips; each board game's `guide.js` picks the right one (the Derby's are in its `index.html`).

Players can change their name at any time, before or during a game (`shared/rename.js`).

## Chew's Derby

A 6-horse race. Guests type their name and pick a horse on their phones, which show each horse's gate, running style and Form stars, and then the race itself, live. The big screen runs the race and sends it to the phones (`Live`). Style and Form are only a small hint: `BALANCE` and `LUCK` keep the winner hard to predict, so if you change the race, check the win rate of each style again. When the race ends, the screen shows who picked the winner. No phone? Add the player on the big screen. Everything lives in `derby/index.html`. Join links from when the Derby was the front page still work.

Phones try the direct connection first. If the Wi-Fi blocks it, they switch after about 4 seconds to the backup in `shared/relay.js`, which passes encrypted messages through free public MQTT servers. Only the Derby uses the backup so far.

## The board games

Each has a "How to play" button on every screen (the `<dialog id="help">` in its `index.html`).

- **Chew's Avalon** is a hidden-role game. Roles, votes and quest cards stay on each player's phone.
- **Chew's Island** is our own island trading and building game: roll for resources, trade, build roads, houses and towns, and race to 10 points. The island is different every game, and larger with 5 or 6 players.
- **Chew's Shophouse** is our own tile drafting game: take tiles from the crates, fill your rows and lay the best shophouse floor.
- **Chew's Liar Dice** is a bluffing game: bid on how many dice of one number are under all the cups, or call the last bidder a liar. Everyone rolls 5 dice every round, a wrong call or a caught lie costs a life, and the last player with lives wins. Your dice stay on your own phone until someone calls. A player whose dice are all the same, or the same as last round, may reshuffle once before bidding. The host can turn off wild ones, or play a quick game with 3 lives each.

How they are built:

- `rules.js` holds all the rules, and decides what each phone is allowed to know. `ui.js` draws the screens (and `island/board.js` the island).
- `shared/` has what they have in common: `net.js` connects the phones, `base.css` is the common look (each game's `style.css` sets its theme), `help.js` opens the instructions, `fx.js` shows "Your turn", `covers/` has the menu pictures, `fonts/` the theme fonts (SIL Open Font License), and `vendor/` holds the PeerJS and QR code libraries.
- The host screen runs the game. If it reloads, the game carries on and the phones reconnect. The host can also play from the host screen.
- Run the rule tests with `node avalon/rules.test.js`, `node island/rules.test.js`, `node shophouse/rules.test.js` and `node liardice/rules.test.js`.
