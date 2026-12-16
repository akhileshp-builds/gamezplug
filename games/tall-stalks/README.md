# Tall Stalks

A push-your-luck card game for one: flip cards to grow three stalks of rising cards, harvest them before a low card
snaps one.

- Play: `npm run dev`, then http://localhost:8787/play/tall-stalks
- Shows: `kit.cards` (the deck, `cards.draw` for faces, backs and empty places), `kit.shuffle`, `kit.tween` (the card
  turning over, sliding to its stalk and dropping after a snap), `kit.ui` (the plot menu, once a second plot is open),
  `kit.fx`, `kit.sfx`, `kit.music` (three moods: calm, a streak of three, the last life) and saved progress
  (`state.save` keeps the plots opened, the stars of each and the best streak, as numbers).
- The rules are the game's own: a stalk of n cards is worth n x n x 10, plus 25 for each pair of neighbours of one
  suit and 140 for a full stalk of six, times the streak (1 to 5). Stars are at the target, 1.4 and 1.8 times it.
- Game and cover art: made for this repository, MIT.
