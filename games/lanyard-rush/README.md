# Lanyard Rush

A 3D roller coaster through a conference park at golden hour. One ride lasts about a minute: a chain lift, a 36-metre
drop, a loop, a helix over a lake, a tunnel and twelve lane gates, with the light going from golden hour to dusk as you
ride.

- **Lean** (left and right, or A and D) to line up a lane through each gate. Lit lanes pay, closed lanes bump and break
  the combo.
- **Hands up** (Space, Enter, X or Z, or the Hands up button) on the drops builds the scream multiplier. Keep them up
  into a sharp banked turn and it is gone. Hands up also makes leaning slower, so pick the lane first.
- **Boost** (up, or W) spends a meter that gates and screams refill. Above 100 km/h the speed scores on its own.
- The finish shows the score, the gates hit, the top speed, the best combo and the longest scream. 10,000 points is a
  gold pass.

## Whose ride it is

The game is its own ride by default. A host may hand it an identity as plain data, `ctx.brand`
([framework/README.md](../../framework/README.md#whose-game-it-is-brand)): a name, a tagline, five colours, a logo and
up to twelve sponsors, each with an optional logo. They are drawn on the entrance sign, the billboards along the track
and the results panel, and the colours paint the train, the gates and the HUD. The game loads nothing: a logo is a
picture the host hands the runtime under the name the brand gives, and the game only names it.

## Run locally

From the GamezPlug root: `npm run dev`, then http://localhost:8787/play/lanyard-rush. Try a made-up brand with
`?brand=demo`. Check with `npm run check -- games/lanyard-rush`.

## How it is drawn

The ride is one scene for `kit.three`, painted by WebGL with light, shadows and haze. The track, the trees and the
mountains are each one geometry, made once when the game loads; every frame places them with the train, the halls, the
gates and the billboards, and puts the camera on the track's own frame, so it banks with the turns and rolls through the
loop. Names on the signs are geometry too, letters made of strokes, so a hall in front of a sign hides it. A name with a
letter that font does not have is written over the scene instead. Where there is no WebGL, the same scene is painted as
flat faces.

The models are in [artwork/lanyard-rush](../../artwork/lanyard-rush/): `models.mjs` writes the `.obj` and `.mtl` files,
`npm run models -- lanyard-rush` packs them into `data.txt`, `pictures.mjs` makes the grass and `cover.mjs` draws the
cover from a moment of the game.

MIT. The game, its track, its park and its cover are original work made for this repository.
