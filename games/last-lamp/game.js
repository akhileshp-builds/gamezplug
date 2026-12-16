// The Last Lamp: a short interactive story written in Ink's notation for kit.story. The story is the text below;
// the rest moves the highlight, takes taps and paints the page under a picture of the lighthouse.
function game(ctx) {
  var kit = ctx.kit, T = kit.story, S = kit.shape;
  var W = 300, H = 420, ART = 112;
  var dark = ctx.mode === "dark";

  var story = T.parse([
    "VAR score = 0",
    "VAR miles = 6",
    "VAR oil = 0",
    "VAR wick = 0",
    "VAR key = 0",
    "VAR trust = 0",
    "VAR lit = 0",

    "=== shore ===",
    "The supply boat leaves you on the rock at dusk and does not wait. Above you the lighthouse stands dark, and a storm is walking in over the water.",
    "Far out, a ship's lantern blinks. It is steering for the reef.",
    "* [Climb straight to the door] -> door",
    "* [Search the boat shed first] -> shed",

    "=== shed ===",
    "~ miles = miles - 1",
    "~ oil = 1",
    "~ score = score + 10",
    "The shed smells of tar and old rope. Under a folded sail you find a sealed can of lamp oil, heavy and full.",
    "+ [Carry it up to the lighthouse] -> door",

    "=== door ===",
    "{miles <= 0: -> wreck}",
    "The door is iron and locked. {door > 1: It has not changed its mind.|A brass bell hangs beside it, green with salt.}",
    "* [Ring the bell] -> bell",
    "* {bell and not key} [Call up to the window again]",
    "  ~ miles = miles - 1",
    "  The shutter stays closed. The wind answers for her.",
    "+ {key} [Unlock the door] -> hall",
    "+ [Go round to the cellar hatch] -> hatch",

    "=== bell ===",
    "~ miles = miles - 1",
    "A shutter bangs open high above. An old woman leans out, white hair flying. 'The lamp is dead,' she shouts. 'Leave it dead. Go home.'",
    "* [Tell her about the ship] -> plead",
    "* [Order her to open the door] -> demand",

    "=== plead ===",
    "~ trust = 1",
    "~ key = 1",
    "~ score = score + 15",
    "You point out to sea. She looks for a long moment. Then something small and bright falls, and rings on the step: a key.",
    "+ [Unlock the door] -> hall",

    "=== demand ===",
    "'Thirty years I kept that light,' she says, 'and nobody ordered me.' The shutter slams.",
    "-> door",

    "=== hatch ===",
    "~ miles = miles - 1",
    "{miles <= 0: -> wreck}",
    "{hatch == 1: The hatch is rotten and gives at a kick. The cellar is knee deep in sea water, and something pale floats there: a coil of lamp wick, still dry in its wax paper.|You wade through the cellar once more.}",
    "{hatch == 1: -> take_wick}",
    "+ [Climb the cellar stairs] -> hall",

    "=== take_wick ===",
    "~ wick = 1",
    "~ score = score + 10",
    "+ [Take it and climb the cellar stairs] -> hall",

    "=== hall ===",
    "{miles <= 0: -> wreck}",
    "{hall == 1: Inside, the air is cold and still. The old keeper sits by a dead stove with a blanket over her knees.|The keeper has not moved from her stove.} {trust: She nods to you.|She does not look up.}",
    "* [Ask why the lamp is out] -> why",
    "* {oil == 0} [Ask her where the oil is kept]",
    "  ~ miles = miles - 2",
    "  ~ oil = 1",
    "  'Boat shed. Under the sail.' You run down the rock and back, and the can nearly takes your arm off.",
    "  -> hall",
    "* {wick == 0 and trust} [Ask her for a wick]",
    "  ~ wick = 1",
    "  She takes a coil of wick from her apron pocket, as if she had been keeping it warm.",
    "+ [Climb the stairs to the lamp] -> lamp",

    "=== why ===",
    "~ score = score + 10",
    "~ trust = 1",
    "'My brother's boat went on that reef with the lamp burning bright,' she says. 'A light does not save anyone. It only lets you watch.'",
    "You tell her that tonight it might. She says nothing, but she is listening now.",
    "-> hall",

    "=== lamp ===",
    "~ miles = miles - 1",
    "{miles <= 0: -> wreck}",
    "A hundred and forty steps. The lamp room is all glass and wind. The great lens waits, cold. {oil: You have oil.|The reservoir is dry, and you have no oil.} {wick: You have a wick.|The wick is burnt to nothing.}",
    "+ {oil and wick} [Fill the lamp and light it] -> saved",
    "* {oil and not wick} [Tear a strip from your coat for a wick]",
    "  ~ wick = 1",
    "  ~ miles = miles - 1",
    "  ~ score = score + 5",
    "  It is wool, and thick. It will smoke, but it will burn.",
    "+ {not (oil and wick)} [Go back down] -> hall",

    "=== saved ===",
    "~ lit = 1",
    "~ score = score + 50 + miles * 10",
    "The flame catches, shivers, and stands. The lens turns it into a blade of light that sweeps the rain.",
    "Out on the water the ship's lantern swings, slowly, away from the reef. {trust: Behind you the old keeper has climbed every step. 'Well,' she says. 'Trim it properly, then.'|Far below, a shutter opens.}",
    "{trust: -> kept}",
    "-> END",

    "=== kept ===",
    "~ score = score + 20",
    "-> END",

    "=== wreck ===",
    "A sound comes over the water that is not thunder. The ship's lantern tilts, and goes out.",
    "By morning there will be boats to launch and people to pull from the sea. There is a great deal to do, and none of it is the thing you came for.",
    "-> END",
  ]);

  function page(s) {
    var tale = s.tale;
    var shown = tale.ended ? { text: tale.text, choices: [{ label: tale.vars.lit ? "The light holds. The end." : "The end." }] } : tale;
    return { view: T.view(shown, { x: 12, y: ART + 12, w: W - 24, h: H - ART - 18 }, { size: 11, pick: s.pick }), count: shown.choices.length };
  }
  function take(s, n) {
    if (s.tale.ended) { s.over = true; s.won = Boolean(s.tale.vars.lit); kit.sfx(s, s.won ? "win" : "lose"); return; }
    T.choose(story, s.tale, n);
    s.pick = 0;
    s.score = s.tale.vars.score;
    s.status = s.tale.vars.lit ? "The lamp is lit" : s.tale.vars.miles > 0 ? "The ship is " + s.tale.vars.miles + " miles from the reef" : "The ship is on the reef";
    s.progress = kit.clamp(1 - s.tale.vars.miles / 6, 0, 1);
    kit.sfx(s, s.tale.vars.lit ? "power" : "blip");
    if (s.tale.vars.lit) kit.fx.flash(s, "#fff3b0", 0.6);
  }

  return {
    width: W,
    height: H,
    controls: ["up", "down", "a"],
    action: "Choose",
    pointer: true,
    help: "Read, then pick what to do: tap a choice, or use up and down and Choose. The ship will not wait for ever.",
    start: function () {
      var s = { score: 0, over: false, won: false, pick: 0, t: 0, progress: 0, status: "The ship is 6 miles from the reef" };
      s.tale = T.begin(story);
      return s;
    },
    step: function (s, input, rand) {
      kit.fx.step(s);
      s.t++;
      if (!s.tale.vars.lit && rand() < 0.004) { kit.fx.flash(s, "#cfd8ff", 0.15); kit.sfx(s, "boom", { pitch: 0.6 }); }
      var p = page(s);
      if (input.hit.down) s.pick = (s.pick + 1) % p.count;
      if (input.hit.up) s.pick = (s.pick + p.count - 1) % p.count;
      if (input.hit.down || input.hit.up) kit.sfx(s, "tick");
      if (input.hit.a) take(s, s.pick);
      else if (input.pointer.hit) {
        for (var n = 0; n < p.view.boxes.length; n++) if (kit.pointer.inside(input.pointer, p.view.boxes[n])) { take(s, n); break; }
      }
      return s;
    },
    draw: function (s) {
      var v = s.tale.vars, i;
      var sky = dark ? "#0d1226" : "#27345c";
      var out = [S.rect(0, 0, W, H, "card"), S.rect(0, 0, W, ART, sky)];
      // Rain, the sea and the rock.
      for (i = 0; i < 26; i++) out.push(S.line((i * 37 + s.t * 3) % W, (i * 53 + s.t * 7) % ART, (i * 37 + s.t * 3) % W - 3, (i * 53 + s.t * 7) % ART + 7, "#8fa3d955", 1));
      out.push(S.rect(0, ART - 26, W, 26, dark ? "#16244a" : "#31497f"));
      for (i = 0; i < 6; i++) out.push(S.rect((i * 61 + (s.t >> 2)) % (W + 20) - 20, ART - 20 + (i % 3) * 6, 18, 2, "#6f8fd0", 1));
      out.push(S.poly("#1b1b24", [150, ART, 176, ART - 30, 214, ART - 36, 246, ART - 28, 268, ART]));
      // The lighthouse, and its beam once the lamp is lit.
      if (v.lit) {
        var sweep = Math.sin(s.t * 0.03) * 30;
        out.push(S.poly("#fff3b03a", [210, 22, -10, 34 + sweep, -10, 4 + sweep]), S.poly("#fff3b03a", [210, 22, W + 10, 10 - sweep, W + 10, 40 - sweep]));
      }
      out.push(S.poly("#e9e4d8", [199, ART - 34, 203, 30, 217, 30, 221, ART - 34]), S.rect(201, ART - 62, 18, 8, "#c0392b"), S.rect(200, 20, 20, 10, "#2b2b36", 2), S.poly("#c0392b", [198, 20, 210, 10, 222, 20]));
      out.push(S.rect(204, 22, 12, 6, v.lit ? "#fff3b0" : "#3a3f55"));
      // The ship, nearer the reef with every mile lost.
      var sx = 20 + (6 - kit.clamp(v.miles, 0, 6)) * 19;
      if (v.miles > 0 || v.lit) out.push(S.poly("#0b0d14", [sx - 9, ART - 24, sx + 9, ART - 24, sx + 6, ART - 19, sx - 6, ART - 19]), S.line(sx, ART - 24, sx, ART - 36, "#0b0d14", 1.5), S.circle(sx, ART - 37, 1.6, "#ffd166"));
      page(s).view.shapes.forEach(function (c) { out.push(c); });
      return kit.fx.draw(s, out);
    },
  };
}
