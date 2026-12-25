# Chew's Derby

A 6-horse race for family gatherings. Open the page on the big screen, guests scan the QR code with their phones, type their name and pick a horse (up to 20 players). When the race ends, the screen shows who picked the winner.

- No accounts or sign-in needed. Phones connect straight to the big screen using PeerJS (WebRTC), so keep the game open on the big screen while people are betting.
- No phone? Add the player's name and pick on the big screen.
- Everything lives in `index.html`.

## Chew's Zombies

`zombies/` is a camera AR zombie shooter for one or two iPhones or Android phones: https://bennchew94.github.io/chews-derby/zombies/

- Player 1 starts a game and player 2 scans the QR code. The phones talk directly to each other (PeerJS), and player 1's phone runs the game.
- Both phones line up once at the start spot. Turning uses the phone's motion sensor. Walking is estimated from footsteps, because iPhone web pages get no position tracking.
- Waves, zombie health and speeds are at the top of `zombies/sim.js`. Step length is at the top of `zombies/steps.js`.
