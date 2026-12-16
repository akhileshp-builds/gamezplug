# Four Lanterns

Four in a row against an opponent that looks further ahead each round.

- Play: `npm run dev`, then http://localhost:8787/play/four-lanterns
- Shows: `kit.think` (the opponent: the game is four small functions, the kit looks ahead), `kit.tween` (the falling
  lantern), `kit.music` (the tune) and saved progress (`state.save` keeps the round reached; `start(rand, saved)`
  gets it back).
- The framework's tests check that the opponent takes a win and blocks one.
- Game and cover art: made for this repository, MIT.
