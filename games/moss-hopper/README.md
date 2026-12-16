# Moss Hopper

A platformer in five hand-drawn valleys: chain fireflies, bounce off beetles and dragonflies, and find three moss
stars in each.

- Play: `npm run dev`, then http://localhost:8787/play/moss-hopper
- Shows: `kit.physics` (the frog is a body with gravity; coyote time, jump buffering and a jump cut short when the
  button is let go are a few lines on top), `kit.tiles` (each valley is a tile map written as rows of text, seen
  through a camera with `tiles.view`), `kit.pixel` (the frog, the beetles, the urchins and the dragonflies are sprites
  written as text), `kit.music` (a tune for the map, two for the valleys, one for a cleared valley and one for the
  end), `kit.fx` and `kit.sfx`, and `state.save` (the valley reached and the stars found, as numbers).
- The valleys are in `game.js` as rows: `#` ground, `-` plank, `^` thorns, `S` start, `D` door, `o` firefly, `*` moss
  star, `b` beetle, `u` urchin, `z` `x` dragonflies, `m` bounce mushroom, `h` `H` `v` lily pads that move. Change a
  row and the valley changes.
- Lily pads, mushrooms and creatures are not tiles: they are a few lines each in `step` (a pad carries a frog that
  lands on it from above; `kit.physics` only knows the map).
- Nothing in a valley depends on `rand`, so a run can be replayed: every valley has been finished, with all three
  stars and without a hurt, by a search that drives the game function itself.
- Cover art: made for this repository, MIT.
