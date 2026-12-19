# JOLT

A wire puzzle for one player, played in a browser, in ChatGPT or in Claude.

A board of wire tiles sits between a battery on the left and a bulb on the right. Tap a tile, or move the cursor
and press Spin, to turn it a quarter turn; the charge only travels where two wire ends meet. Every circuit you light
scores a point and buys you a few more seconds, and the next board is bigger: three by three, then four, then five.

## Controls

- Tap or click a tile to spin it.
- Arrow keys move the cursor; Space or the Spin button spins the tile under it.
- P or Escape pauses.

## How it is made

`game.js` is one function, `game(ctx)`, written against the directory's framework (`framework/README.md`): no page,
no clock and no randomness of its own, so the checker can replay it. Boards are built from a wire path that starts at
the battery, crosses every column once and leaves at the bulb, so every board has a solution.

Free to play, MIT licensed. The same game, with the same rules, is on itch.io:
https://tamkeen-games.itch.io/jolt
