# Chew's Derby

A 6-horse race for family gatherings. Open the page on the big screen, guests scan the QR code with their phones, type their name and pick a horse (up to 20 players). When the race ends, the screen shows who picked the winner.

- No accounts or sign-in needed. Phones connect straight to the big screen using PeerJS (WebRTC), so keep the game open on the big screen while people are betting.
- No phone? Add the player's name and pick on the big screen.
- Everything lives in `index.html`.

## Chew's Zombies

`zombies/` is a camera AR zombie shooter for one or two iPhones or Android phones: https://bennchew94.github.io/chews-derby/zombies/

- Player 1 starts a game and player 2 scans the QR code. The phones talk directly to each other (PeerJS), and player 1's phone runs the game.
- Both phones line up once at the start spot. After that the camera tracks each player's real position (`zombies/track.js`). If tracking can't run, the game uses the motion sensor and counts footsteps instead (`zombies/steps.js`).
- Waves, zombie health and speeds are at the top of `zombies/sim.js`. Distances assume the phone is held 1.4 m above the floor (`EYE` in `zombies/track.js`).
- Position tracking is the 8th Wall XR Engine, copyright 2026 Niantic Spatial, Inc. It is closed source, free to use in this game, and must stay unmodified. See `zombies/vendor/8thwall/LICENSE`.
