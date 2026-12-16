# The Last Lamp

A short interactive story: a dark lighthouse, a storm, and a ship steering for the reef.

- Play: `npm run dev`, then http://localhost:8787/play/last-lamp
- Shows: `kit.story`. The story is written in a subset of Ink's notation (knots, choices, conditions, variables and
  diverts) as a list of lines in `game.js`. Choices are taken by a tap (`pointer: true`) or with the keys.
- The framework's tests walk every path of the story, so a divert to nowhere or a dead end fails.
- Story and cover art: made for this repository, MIT.
