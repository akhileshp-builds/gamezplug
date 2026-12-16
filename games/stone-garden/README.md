# Stone Garden

A pushing puzzle: roll every stone onto a gold plate, and fill the ponds to cross them.

- Play: `npm run dev`, then http://localhost:8787/play/stone-garden
- Shows: `kit.rules`. The game's rules are three lines of rewrite rules in the way of PuzzleScript, and its levels
  are text. It also takes swipes (`pointer: true`, `kit.pointer.swipe`).
- Every level is solved by the framework's tests, so a change to the rules or a level that makes one impossible fails.
- Cover art: made for this repository, MIT.
