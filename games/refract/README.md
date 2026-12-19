# Refract

A light puzzle for one player, played in a browser, in ChatGPT or in Claude.

An emitter on the edge of the board throws a beam across it, and the one crystal that beam belongs to sits somewhere
on the board. Every mirror in between can be flipped between two angles, and a beam turns a quarter circle at each one
it meets. Turn the mirrors until every beam reaches its own crystal.

The first boards carry a single colour and five squares a side. Then a second colour arrives, the boards grow to six
and seven, and walls close off the easy routes. There are forty boards, and the one you reach is kept for next time.

## Controls

- Tap or click a mirror to flip it.
- Arrow keys move the cursor; Space or the Turn button flips the mirror under it.
- P or Escape pauses.

## How it is made

`game.js` is one function, `game(ctx)`, written against the directory's framework (`framework/README.md`): no page,
no clock and no randomness of its own, so the checker can replay it. Each board is built from a path per colour that
runs from an emitter to its crystal, with a mirror at every turn, so every board has a solution; the mirrors are then
scrambled, and the player turns them back.

Free to play, MIT licensed. The same game, with the same rules, is on itch.io:
https://tamkeen-games.itch.io/refract
