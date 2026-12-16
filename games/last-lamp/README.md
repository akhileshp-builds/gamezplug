# The Last Lamp

An illustrated interactive story: a dark lighthouse, a storm, and a ship steering for the reef.

- Play: `npm run dev`, then http://localhost:8787/play/last-lamp
- Shows: `kit.story`. The story is written in a subset of Ink's notation (knots, choices, conditions, variables and
  diverts) as a list of lines in `game.js`. Choices are taken by a tap (`pointer: true`) or with the keys.
- The page is the game's own: a painted scene for each place (the rock, the shed, the door, the cellar, the hall, the
  lamp room, and the rock again for the endings), a strip that shows how near the ship is to the reef, words that
  arrive a few letters at a time (any key or tap shows the rest), and the choices as buttons laid out with
  `kit.story.wrap`.
- Three endings, at the knots `saved`, `kept` and `wreck`. The last card shows which have been found; that is kept in
  `state.save` as three booleans (`saved`, `kept`, `wreck`). The best score is 135.
- `kit.music` plays four short tunes written for this game: the watch, the last miles, the light, and the morning
  after. `kit.sfx` and `kit.fx` mark the bell, the hatch, the rocket, the thunder and the lamp.
- The framework's tests walk every path of the story, so a divert to nowhere or a dead end fails. If you change the
  text, check that the longest page still fits between the picture and the buttons.
- Story, pictures, tunes and cover art: made for this repository, MIT.
