# Four Lanterns

Four in a row at a night festival, against five keepers who each think further ahead.

- Play: `npm run dev`, then http://localhost:8787/play/four-lanterns
- Shows: `kit.think` (the opponent: the game is four small functions, the kit looks ahead), `kit.tween` (the falling
  lantern and its hop), `kit.music` (a tune that lifts in rounds 3 and 5), `kit.fx` and saved progress (`state.save`
  keeps `round`, the furthest round `reach` and the stars `m` of each round, numbers only; `start(rand, saved)` gets
  them back).
- The keepers: Dozy looks 1 turn ahead, without forced moves, and plays a random column a quarter of the time; Wick
  looks 2, Ember 4, Soot up to 7 and Flint up to 12. A keeper thinks one turn deeper on every step while its lantern
  hovers (each look is one `kit.think.best` call, stopped after 15,000 positions and then thrown away), so the
  slowest step measured about 16 ms. `moves` lists a winning or a blocking column alone and leaves out columns that
  hand the other side four; `play` keeps the position's worth up to date from the lines the new lantern touches;
  `score` adds who will get the threes that cannot be filled yet (odd and even rows).
- Rounds 1 and 2 mark the hook where the keeper must be blocked, and round 1 the hook where you can make four.
- Three tries a game. A round is worth 100 times its number, plus 15 for every lantern under 21 that you needed;
  stars go by how few lanterns you needed, and a try left at the end is worth 100.
- The framework's tests check that the opponent takes a win and blocks one, and that the saved round is used.
- Game and cover art: made for this repository, MIT.
