# Stone Garden

A pushing puzzle in twelve gardens: stones onto gold plates, across ponds, over ice and through a gate.

- Play: `npm run dev`, then http://localhost:8787/play/stone-garden
- Shows: `kit.rules`. The whole game is six rewrite rules in the way of PuzzleScript (push, a pond that a stone
  fills, ice that a stone slides over, a gate held open by weight on a switch), and its levels are text.
- Also: `kit.tween` (the gardener and the stones glide), `kit.ui` (the map of gardens, the menu and the panel after a
  garden), `kit.pointer` (swipes, taps on the board and on buttons), `kit.music`, and `state.save` (stars and best
  move counts, as numbers).
- Stars: three for the fewest moves possible plus an eighth, two for half as many again plus two. `PAR` in `game.js`
  holds the fewest moves of each garden, found by a breadth-first search over the rules.
- Every level is solved by the framework's tests, so a change to the rules or a level that makes one impossible fails.
  A new level needs its solution in `test/framework.test.js` and its fewest moves in `PAR`.
- Cover art: made for this repository, MIT.
