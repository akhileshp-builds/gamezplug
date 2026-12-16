// The Last Lamp: a short illustrated story written in Ink's notation for kit.story. The story is the text below;
// the rest paints a picture of where you are above it, lets the words arrive, and takes the choices.
function game(ctx) {
  var kit = ctx.kit, T = kit.story, fx = kit.fx, clamp = kit.clamp;
  var W = 300, H = 444, A = 126, M = 22, TY = A + M + 9, LH = 16, CH = 40;
  var dark = ctx.mode === "dark";

  var story = T.parse([
    "VAR score = 0",
    "VAR miles = 6",
    "VAR oil = 0",
    "VAR wick = 0",
    "VAR rocket = 0",
    "VAR trust = 0",
    "VAR lit = 0",

    "=== shore ===",
    "The supply boat leaves you on the rock at dusk and does not wait. Above you the lighthouse stands dark, and a storm is walking in over the water.",
    "Far out, a single lantern rides the swell: a ship, steering for the reef as if nothing were there.",
    "* [Climb straight to the door] -> door",
    "* [Search the boat shed first] -> shed",
    "* [Shout to the ship]",
    "  You shout until your throat is raw. The wind folds your voice up and puts it away. Only a light will reach her.",

    "=== shed ===",
    "~ miles = miles - 1",
    "~ oil = 1",
    "~ score = score + 10",
    "The shed smells of tar and old rope. Under a folded sail you find a sealed can of lamp oil, heavy and full.",
    "* [Search the shelves as well]",
    "  ~ miles = miles - 1",
    "  ~ rocket = 1",
    "  Fish hooks, a cracked sextant, and a signal rocket in a tin tube, its paper gone soft. It may still fire.",
    "+ [Carry {rocket: it all|the oil} up to the lighthouse] -> door",

    "=== door ===",
    "{miles <= 0: -> wreck}",
    "The door is iron, and locked. {door > 1: It has not changed its mind.|A brass bell hangs beside it, green with salt.}",
    "* [Ring the bell] -> bell",
    "* {demand} [Call up that you are sorry] -> sorry",
    "+ [Go round to the cellar hatch] -> hatch",

    "=== bell ===",
    "~ miles = miles - 1",
    "A shutter bangs open high above. An old woman leans out, white hair flying. 'The lamp is dead,' she shouts. 'Leave it dead. Go home.'",
    "* [Tell her about the ship] -> plead",
    "* [Order her to open the door] -> demand",

    "=== plead ===",
    "~ trust = 1",
    "~ score = score + 15",
    "You point out to sea. She looks for a long moment, and her face changes. Then something small and bright falls, and rings on the step: a key.",
    "+ [Unlock the door] -> hall",

    "=== demand ===",
    "'Thirty years I kept that light,' she says, 'and nobody ordered me.' The shutter slams.",
    "-> door",

    "=== sorry ===",
    "~ miles = miles - 1",
    "'I am sorry,' you shout into the rain. 'There is a ship!' For a while there is only the wind. Then the shutter opens a hand's width.",
    "-> plead",

    "=== hatch ===",
    "~ miles = miles - 1",
    "{miles <= 0: -> wreck}",
    "~ wick = 1",
    "~ score = score + 10",
    "The hatch is rotten and gives at a kick. The cellar is knee deep in sea water, and something pale floats there: a coil of lamp wick, still dry in its wax paper.",
    "+ [Pocket the wick and climb the cellar stairs] -> hall",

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
    "* [Read the logbook on the table]",
    "  The last entry is eleven days old, in a careful hand: 'Oil in the boat shed. Spare wick in the cellar. Lamp out. Let it stay out.'",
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
    "{lamp == 1: A hundred and forty steps.|The stairs again.} The lamp room is all glass and wind. The great lens waits, cold. {oil: You have oil.|The reservoir is dry, and you have no oil.} {wick: You have a wick.|The wick is burnt to nothing.}",
    "+ {oil and wick} [Fill the lamp and light it] -> saved",
    "* {oil and not wick} [Tear a strip from your coat for a wick]",
    "  ~ wick = 1",
    "  ~ miles = miles - 1",
    "  ~ score = score + 5",
    "  It is wool, and thick. It will smoke, but it will burn.",
    "* {rocket} [Fire the signal rocket from the gallery]",
    "  ~ rocket = 0",
    "  ~ miles = miles + 2",
    "  You wedge the tube in the rail and strike. The rocket climbs crooked and bursts red under the cloud. Out on the water the lantern checks: she is shortening sail. You have bought a little time.",
    "+ {not (oil and wick)} [Go back down] -> hall",

    "=== saved ===",
    "~ lit = 1",
    "~ score = score + 40 + miles * 10",
    "The flame catches, shivers, and stands. The lens gathers it into a blade of light that sweeps the rain.",
    "Out on the water the ship's lantern swings, slowly, away from the reef.",
    "{trust: -> kept}",
    "Far below, a shutter opens, and stays open.",
    "-> END",

    "=== kept ===",
    "~ score = score + 20",
    "Behind you the old keeper has climbed every one of the steps. She looks at the flame for a long time. 'Well,' she says. 'Trim it properly, then.'",
    "-> END",

    "=== wreck ===",
    "A sound comes over the water that is not thunder. The ship's lantern tilts, and goes out.",
    "By morning there will be boats to launch and people to pull from the sea. There is a great deal to do, and none of it is the thing you came for.",
    "-> END",
  ]);

  // Where each knot is painted, and the three endings.
  var SCENE = { shore: 0, shed: 1, door: 2, bell: 2, plead: 2, demand: 2, sorry: 2, hatch: 3, hall: 4, why: 4, lamp: 5, saved: 5, kept: 5, wreck: 6 };
  var ENDS = ["saved", "kept", "wreck"];
  var TITLE = ["The Light Holds", "The Keeper's Light", "The Reef"];
  var SUB = ["You lit the lamp, alone on the rock.", "You lit it, and she came back to keep it.", "The lamp stayed dark, and the ship was lost."];
  var NAME = ["Alone", "Together", "The reef"];
  var HINT = ["What if she never came to trust you?", "She might climb the stairs, for a friend.", "And if nobody lights the lamp in time?"];

  // Four tunes of my own: the watch, the last miles, the light, the morning after.
  var CALM = ["E4:3 -:1 A4:2 G4:2 E4:3 -:1 D4:2 C4:2 E4:4 -:4 A3:2 C4:2 B3:4", "A2:8 F2:8 C3:8 E2:8"];
  var TENSE = ["E4:2 A4:1 G4:1 E4:2 D4:1 C4:1 E4:2 -:2 A3:1 C4:1 B3:2", "A2 - A2 - F2 - F2 - C3 - C3 - E2 - E2 -"];
  var WARM = ["C4:2 E4:2 G4:3 -:1 A4:2 G4:2 E4:4 F4:2 A4:2 G4:2 E4:2 D4:2 E4:2 C4:4", "C3:8 F2:8 C3:8 G2:4 C3:4", "-:4 G3:4 -:4 C4:4 -:4 E4:4 -:4 G3:4"];
  var GRIEF = ["A3:4 -:2 G3:2 F3:4 -:4 E3:6 -:2 A3:4 -:4", "A1:8 F1:8 E1:8 A1:8"];

  var SKY = dark ? ["#060914", "#0a1024", "#0f1833", "#152243"] : ["#18213f", "#1f2b52", "#283866", "#33477b"];
  var SEA = dark ? ["#0c1836", "#102147", "#152b5a"] : ["#1f3266", "#273d7a", "#30498d"];
  var ROCK = dark ? "#0a0b12" : "#10121c";
  var RAIN = dark ? "#9db0e04d" : "#c4d0f24d";
  var GOLD = "#ffd166";

  var o = [];
  function R(x, y, w, h, c, r) { o.push(r ? ["rect", x, y, w, h, c, r] : ["rect", x, y, w, h, c]); }
  function C(x, y, r, c) { o.push(["circle", x, y, r, c]); }
  function L(x1, y1, x2, y2, c, w) { o.push(["line", x1, y1, x2, y2, c, w || 1]); }
  function P(c, pts) { o.push(["poly", c].concat(pts)); }
  function X(x, y, t, c, size, align) { o.push(["text", x, y, t, c, size, align || "center"]); }
  function al(hex, t) { var n = Math.round(clamp(t, 0, 1) * 255); return hex + (n < 16 ? "0" : "") + n.toString(16); }
  function turn(pts, cx, cy, a) {
    var out = [], c = Math.cos(a), s = Math.sin(a);
    for (var i = 0; i < pts.length; i += 2) out.push(cx + (pts[i] - cx) * c - (pts[i + 1] - cy) * s, cy + (pts[i] - cx) * s + (pts[i + 1] - cy) * c);
    return out;
  }
  function glow(x, y, r, c, k) { C(x, y, r, al(c, 0.1 * k)); C(x, y, r * 0.6, al(c, 0.16 * k)); C(x, y, r * 0.3, al(c, 0.3 * k)); }

  function rain(x, y, w, h, t, n) {
    for (var i = 0; i < n; i++) {
      var px = x + w - ((i * 47 + t * (2 + (i % 3))) % (w - 3)), py = y + ((i * 71 + t * (6 + (i % 4))) % (h - 8));
      L(px, py, px - 3, py + 8, RAIN, 1);
    }
  }
  function sea(x, y, w, h, t, n) {
    R(x, y, w, h, SEA[0]); R(x, y + h * 0.3, w, h * 0.7, SEA[1]); R(x, y + h * 0.62, w, h * 0.38, SEA[2]);
    for (var i = 0; i < n; i++) {
      var row = i % 4, wl = 5 + row * 4, wy = y + 3 + row * (h - 5) / 4 + Math.sin(t * 0.05 + i) * 1.2;
      var wx = x + ((i * 53 + t * (0.15 + row * 0.12)) % (w + wl)) - wl;
      var x0 = Math.max(x, wx), x1 = Math.min(x + w, wx + wl);
      if (x1 > x0 && wy < y + h - 1) L(x0, wy, x1, wy, "#8fa9e060", 1);
    }
  }
  // The ship: a hull, a mast, a scrap of sail and the lantern everything turns on.
  function ship(cx, cy, k, t, lamp, tilt) {
    cy += Math.sin(t * 0.07) * k * 0.8;
    var a = tilt + Math.sin(t * 0.05) * 0.06;
    P("#04060b", turn([cx - 9 * k, cy - 3 * k, cx + 10 * k, cy - 3 * k, cx + 7 * k, cy + 1.5 * k, cx - 7 * k, cy + 1.5 * k], cx, cy, a));
    P("#04060b", turn([cx - 0.7 * k, cy - 3 * k, cx - 0.7 * k, cy - 15 * k, cx + 0.7 * k, cy - 15 * k, cx + 0.7 * k, cy - 3 * k], cx, cy, a));
    P("#1c2236", turn([cx + 1.5 * k, cy - 13 * k, cx + 7 * k, cy - 5 * k, cx + 1.5 * k, cy - 5 * k], cx, cy, a));
    if (lamp) {
      var p = turn([cx - 5 * k, cy - 6 * k], cx, cy, a);
      glow(p[0], p[1], 7 * k + Math.sin(t * 0.2) * k, GOLD, 1);
      C(p[0], p[1], Math.max(1, 1.2 * k), GOLD);
    }
  }
  function reef(x, y, k, t) {
    P(ROCK, [x - 9 * k, y + 3 * k, x - 5 * k, y - 3 * k, x - 1 * k, y + 1 * k, x + 3 * k, y - 5 * k, x + 8 * k, y + 3 * k]);
    P(ROCK, [x + 9 * k, y + 3 * k, x + 13 * k, y - 2 * k, x + 17 * k, y + 3 * k]);
    var f = 0.3 + 0.2 * Math.sin(t * 0.08);
    L(x - 10 * k, y + 3 * k, x + 18 * k, y + 3 * k, al("#dfe8ff", f), 1);
  }
  // The sea through a door, a window or the lamp room's glass, with the ship as near as it is.
  function view(x, y, w, h, s, n) {
    var hy = y + h * 0.56, f = 1 - s.sm / 6, k = w / 190 + 0.35;
    R(x, y, w, hy - y, SKY[2]); R(x, y, w, (hy - y) * 0.5, SKY[1]);
    if (s.bolt > 6) R(x, y, w, hy - y, "#cfd8ff40");
    sea(x, hy, w, y + h - hy, s.t, n);
    reef(x + w * 0.84, hy + 4 * k, k * 0.8, s.t);
    if (s.tale.vars.lit) P("#fff3b030", [x + w, y, x + w, y + h * 0.3, x + w * (0.1 + 0.2 * Math.sin(s.t * 0.03)), hy]);
    ship(x + w * (0.1 + 0.62 * f), hy + 2 * k, k * 0.62, s.t, true, 0);
    rain(x, y, w, h, s.t, n);
  }

  // The rock from the water: 0 dark, 1 the lamp lit, 2 the morning after the wreck.
  function outside(s, md) {
    var t = s.t, i, f = 1 - s.sm / 6;
    for (i = 0; i < 4; i++) R(0, i * 22, W, 23, SKY[i]);
    if (md === 2) { R(0, 50, W, 38, "#8a6f8a2e"); R(0, 70, W, 18, "#d9a07a2e"); }
    for (i = 0; i < 8; i++) C(((i * 67 + t * (0.05 + (i % 3) * 0.03)) % (W + 90)) - 45, 6 + ((i * 13) % 28), 20 + ((i * 7) % 14), s.bolt > 6 ? "#3a4670" : i % 2 ? "#0c1226b0" : "#161d38b0");
    if (s.bolt > 6) {
      var bx = s.bx, by = 18;
      for (i = 0; i < 5; i++) { var nx = bx + (((i * 29 + Math.floor(s.bx)) % 15) - 7), ny = by + 13; L(bx, by, nx, ny, "#f1f4ff", 1.6); bx = nx; by = ny; }
    }
    sea(0, 86, W, A - 86, t, 24);
    reef(152, 97, 1.5, t);
    if (md === 1) {
      var d = Math.cos(t * 0.022), ax = 238 + d * 280;
      P("#fff3b02e", [238, 29, ax, 20 - Math.abs(d) * 14, ax, 46 + Math.abs(d) * 22]);
      P("#fff3b01c", [238, 29, 238 - d * 90, 22, 238 - d * 90, 38]);
    }
    if (md === 2) ship(150, 97, 1, 0, false, 0.5);
    else ship(md === 1 ? 108 - Math.min(64, s.et * 0.06) : 22 + f * 112, 94, 1, t, true, md === 1 ? -0.08 : 0);
    P(ROCK, [166, A, 180, 106, 198, 96, 214, 86, 262, 85, 284, 96, W, 102, W, A]);
    P(dark ? "#171a2a" : "#22263c", [198, 96, 214, 86, 262, 85, 250, 91, 220, 92]);
    R(186, 98, 13, 8, "#1d1a1a"); P("#2a2424", [184, 98, 192.5, 92, 201, 98]);
    var wall = md === 1 ? "#efe9da" : dark ? "#a9a69c" : "#c9c5b8";
    P(wall, [226, 86, 230, 36, 246, 36, 250, 86]);
    P("#00000038", [240, 36, 246, 36, 250, 86, 242, 86]);
    R(228.4, 56, 19.2, 7, "#9c3327"); R(227, 74, 22, 6, "#9c3327");
    R(236, 78, 4, 8, "#1a1a22"); R(237, 44, 2.5, 4, "#1a1a22");
    R(226, 33, 24, 3, "#20212c"); R(231, 23, 14, 10, md === 1 ? "#fff3b0" : "#272d44");
    L(235.5, 23, 235.5, 33, "#20212c", 1); L(240.5, 23, 240.5, 33, "#20212c", 1);
    P("#8f2f25", [229, 23, 238, 14, 247, 23]); L(238, 14, 238, 9, "#20212c", 1);
    if (md === 1) { glow(238, 28, 26 + Math.sin(t * 0.1) * 2, "#fff3b0", 1.3); if (s.tale.vars.trust) { R(232, 28, 2, 5, "#1a1a22"); R(243, 28, 2, 5, "#1a1a22"); } }
    if (md !== 2) rain(0, 0, W, A, t, md === 1 ? 20 : 32);
    var pts = [0, A];
    for (i = 0; i <= 6; i++) pts.push(i * 30, A - 7 - Math.sin(t * 0.04 + i * 1.3) * 3);
    pts.push(180, A);
    P(dark ? "#070d20" : "#16234c", pts);
  }

  function shed(s) {
    var i, t = s.t;
    R(0, 0, W, A, "#16110c");
    for (i = 0; i < 15; i++) L(i * 21 + 6, 0, i * 21 + 6, A, "#221a12", 1);
    view(16, 16, 74, A - 30, s, 7);
    R(12, 12, 82, 4, "#0b0806"); R(12, 12, 4, A - 26, "#0b0806"); R(90, 12, 4, A - 26, "#0b0806");
    R(0, A - 14, W, 14, "#0d0a07");
    P("#6f8fd018", [16, A - 14, 90, A - 14, 150, A, 0, A]);
    R(160, 38, 128, 3, "#33271a"); R(160, 70, 128, 3, "#33271a"); L(286, 20, 286, 73, "#33271a", 2);
    R(170, 24, 9, 14, "#3d5a5a"); R(184, 28, 12, 10, "#4a3a2a"); C(212, 31, 7, "#4d4433"); C(212, 31, 3.5, "#16110c");
    R(232, 58, 16, 12, "#2f3b4a"); C(262, 62, 8, "#5a4a2f"); C(262, 62, 4.5, "#16110c"); L(262, 54, 262, 70, "#5a4a2f", 1);
    if (!s.tale.used["shed/0"]) { R(172, 62, 30, 8, "#7d8791", 2); R(196, 62, 6, 8, "#b5482f", 2); }
    L(128, 0, 128, 22, "#4d4433", 1); C(128, 30, 8, "#4d4433"); C(128, 30, 5.5, "#16110c");
    P("#716a5a", [98, A - 14, 110, 96, 136, 86, 170, 92, 190, A - 14]);
    P("#8b8370", [110, 96, 136, 86, 150, 89, 124, 101]);
    L(124, 101, 150, 89, "#514b3f", 1); L(140, 104, 172, 94, "#514b3f", 1);
    R(140, 92, 17, 20, "#b8862f", 2); R(140, 92, 5, 20, "#d9a441", 2); R(145, 87, 7, 6, "#8a6420", 1); L(150, 90, 160, 86, "#8a6420", 2);
    glow(148, 100, 16 + Math.sin(t * 0.1) * 2, GOLD, 0.8);
  }

  function door(s) {
    var i, t = s.t, kn = s.tale.knot, open = kn === "bell" || kn === "plead";
    view(0, 0, 112, A, s, 9);
    var stone = dark ? "#343745" : "#4b4f62", joint = dark ? "#262835" : "#383b4c";
    P(stone, [98, A, 106, 0, W, 0, W, A]);
    for (i = 0; i < 7; i++) {
      L(99 + i, i * 18 + 6, W, i * 18 + 6, joint, 1);
      for (var j = 0; j < 5; j++) L(124 + j * 42 + (i % 2) * 20, i * 18 + 6, 124 + j * 42 + (i % 2) * 20, i * 18 + 24, joint, 1);
    }
    P("#00000030", [236, 0, W, 0, W, A, 250, A]);
    R(162, A - 9, 84, 9, dark ? "#23252f" : "#2f3240");
    C(204, 58, 28, "#0d0e13"); R(176, 58, 56, A - 67, "#0d0e13");
    C(204, 58, 24, "#1b1d26"); R(180, 58, 48, A - 67, "#1b1d26");
    R(180, 68, 48, 4, "#2b2e3a"); R(180, 98, 48, 4, "#2b2e3a");
    for (i = 0; i < 4; i++) { C(186 + i * 12, 70, 1.2, "#555a6c"); C(186 + i * 12, 100, 1.2, "#555a6c"); }
    C(220, 86, 2.6, "#555a6c"); R(219.3, 86, 1.4, 5, "#0d0e13");
    // The bell on its bracket, swinging when it has been rung.
    var sw = Math.sin(s.ring * 0.45) * (s.ring / 50) * 0.6;
    L(244, 36, 264, 36, "#20212c", 2.5); L(244, 36, 244, 48, "#20212c", 2.5);
    P("#5f9a7a", turn([258, 38, 266, 38, 271, 56, 253, 56], 262, 36, sw));
    P("#7fbb98", turn([258, 38, 261, 38, 258, 56, 253, 56], 262, 36, sw));
    var cl = turn([262, 59], 262, 36, sw * 1.6); C(cl[0], cl[1], 2.2, "#2c4a3a");
    L(cl[0], cl[1], cl[0] + 1, cl[1] + 16, "#6b5a3a", 1);
    // Her window, high in the wall.
    R(124, 10, 36, 34, "#0d0e13", 3);
    if (open) {
      R(127, 13, 30, 28, "#e0a85a");
      glow(142, 27, 30, "#e0a85a", 0.9);
      P("#2f2a3d", [132, 41, 135, 30, 149, 30, 152, 41]); C(142, 23, 6.4, "#eeeef4"); C(142, 26, 4.6, "#d9c3ae"); C(140.4, 25.6, 0.7, "#1a1a22"); C(143.6, 25.6, 0.7, "#1a1a22");
      L(137, 22, 131 + Math.sin(t * 0.3) * 2, 17, "#eeeef4", 1.5); L(139, 20, 135 + Math.sin(t * 0.25 + 1) * 2, 13, "#eeeef4", 1.5);
      R(114, 11, 10, 32, "#4a3a2a"); R(160, 11, 10, 32, "#4a3a2a");
    } else {
      R(127, 13, 30, 28, "#4a3a2a");
      for (i = 0; i < 5; i++) L(128, 17 + i * 5, 156, 17 + i * 5, "#33271a", 1);
      L(142, 13, 142, 41, "#33271a", 1.5);
    }
    if (kn === "plead") {
      var ky = A - 12;
      glow(198, ky, 9 + Math.sin(t * 0.2) * 2, GOLD, 1.4);
      C(194, ky, 2.6, GOLD); C(194, ky, 1.1, "#1b1d26"); L(196, ky, 204, ky, GOLD, 1.6); L(202, ky, 202, ky + 2.5, GOLD, 1.4);
    }
    rain(0, 0, W, A, t, 26);
  }

  function cellar(s) {
    var i, t = s.t;
    R(0, 0, W, A, "#090c11");
    C(120, 110, 104, "#10141c"); C(120, 110, 86, "#0c1016");
    for (i = 0; i < 5; i++) L(30 + i * 8, 22 + i * 14, 210 - i * 8, 22 + i * 14, "#161b25", 1);
    P("#8fa3d91c", [14, 0, 62, 0, 124, A, 40, A]); P("#8fa3d914", [24, 0, 50, 0, 100, A, 60, A]);
    R(8, 0, 60, 4, "#2a2118"); P("#2a2118", [8, 4, 16, 4, 30, 22, 24, 24]);
    rain(18, 0, 60, 92, t, 6);
    R(274, 0, 26, 28, "#e0a85a26"); glow(288, 16, 22, "#e0a85a", 0.6);
    for (i = 0; i < 7; i++) { R(190 + i * 16, 104 - i * 14, W, 15, "#20242e"); L(190 + i * 16, 104 - i * 14, W, 104 - i * 14, "#3a4050", 1); }
    R(144, 70, 26, 34, "#2b2118", 4); R(144, 78, 26, 3, "#4a3a2a"); R(144, 92, 26, 3, "#4a3a2a");
    R(0, 90, W, A - 90, "#0e2a40e0"); R(0, 104, W, A - 104, "#0a2033a0");
    for (i = 0; i < 9; i++) {
      var wx = (i * 41 + t * 0.2) % (W + 20) - 20, wy = 94 + (i % 4) * 8 + Math.sin(t * 0.06 + i) * 1;
      L(Math.max(0, wx), wy, Math.min(W, wx + 14 + (i % 3) * 6), wy, "#7fb3d045", 1);
    }
    var by = 92 + Math.sin(t * 0.06) * 1.5;
    glow(86, by, 20 + Math.sin(t * 0.12) * 2, "#f3ead0", 1);
    C(86, by, 9, "#efe5c8"); C(86, by, 6, "#b3a682"); C(86, by, 3.4, "#efe5c8"); C(86, by, 1.4, "#b3a682");
    L(70, by + 8, 102, by + 8, "#7fb3d060", 1);
  }

  function keeper(x, y, turned, warm) {
    P("#3a2f24", [x - 14, y + 44, x - 14, y - 2, x - 10, y - 2, x - 10, y + 44]);
    P(warm ? "#4b4566" : "#353149", [x - 11, y + 30, x - 8, y + 8, x + 6, y + 6, x + 10, y + 30]);
    P("#7a4f3c", [x - 10, y + 22, x + 16, y + 20, x + 20, y + 44, x - 10, y + 44]);
    L(x - 6, y + 28, x + 17, y + 26, "#a8745a", 1.5); L(x - 7, y + 36, x + 19, y + 34, "#a8745a", 1.5);
    var hy = turned ? y : y + 3, hx = turned ? x - 1 : x + 2;
    C(hx, hy, 5.5, "#d9c3ae"); C(hx + (turned ? 1.5 : 0.5), hy - 2.6, 5.6, "#eeeef4"); C(hx + 5, hy - 3, 3, "#eeeef4");
    if (turned) { C(hx - 2.6, hy + 0.6, 0.8, "#1a1a22"); C(hx + 0.4, hy + 0.8, 0.8, "#1a1a22"); }
  }
  function hall(s) {
    var i, t = s.t, v = s.tale.vars, fl = Math.sin(t * 0.3) + Math.sin(t * 0.17);
    R(0, 0, W, A, dark ? "#1a1c29" : "#242739");
    P("#00000040", [0, 0, 34, 0, 20, A, 0, A]); P("#00000040", [W, 0, W - 30, 0, W - 16, A, W, A]);
    P("#14121a", [0, 96, W, 96, W, A, 0, A]);
    for (i = 0; i < 7; i++) L(i * 50 - 10, A, i * 44 + 14, 96, "#1f1c27", 1);
    for (i = 0; i < 4; i++) { R(0, 80 - i * 18, 30 - i * 6, 18, "#262935"); L(0, 80 - i * 18, 30 - i * 6, 80 - i * 18, "#3a3f52", 1); }
    R(48, 16, 68, 56, "#0b0c12", 3);
    view(52, 20, 60, 48, s, 6);
    L(82, 20, 82, 68, "#0b0c12", 2); L(52, 44, 112, 44, "#0b0c12", 2); R(44, 72, 76, 4, "#30333f");
    R(140, 6, 8, 60, "#0e0f15"); R(128, 62, 34, 38, "#0e0f15", 3); R(134, 74, 22, 14, "#191b24", 2);
    for (i = 0; i < 4; i++) L(137 + i * 5.4, 76, 137 + i * 5.4, 86, "#0e0f15", 1.5);
    R(126, 98, 6, 8, "#0e0f15"); R(158, 98, 6, 8, "#0e0f15");
    glow(264, 70, 46 + fl, "#ffb45a", 0.45);
    R(232, 82, 60, 4, "#4a3a2a"); R(238, 86, 4, 22, "#33271a"); R(282, 86, 4, 22, "#33271a");
    P("#e8dfc8", [240, 82, 244, 77, 262, 77, 266, 82]); L(253, 77, 253, 82, "#a79c80", 1);
    R(274, 70, 4, 12, "#efe9da"); P("#ffcf5a", [274, 70, 276, 63 - fl, 278, 70]); C(276, 68.5, 1.6, "#fff7d0");
    keeper(196, 58, v.trust, true);
  }

  function lamp(s) {
    var i, t = s.t, v = s.tale.vars;
    view(0, 0, W, 98, s, 20);
    if (s.red > 0) { R(0, 0, W, 98, al("#ff5a3c", 0.25 * s.red / 60)); glow(70, 22, 30, "#ff6a4a", 2 * s.red / 60); }
    R(0, 96, W, 30, "#12141d"); R(0, 92, W, 5, "#0a0b11"); R(0, 0, W, 5, "#0a0b11");
    for (i = 0; i < 7; i++) R(i * 50 - 2, 0, 4, 96, "#0a0b11");
    for (i = 0; i < 6; i++) L(i * 60, A, i * 44 + 40, 98, "#1c1f2b", 1);
    if (v.lit) {
      var d = Math.cos(t * 0.03), k = Math.abs(d);
      P(al("#fff3b0", 0.1 + 0.22 * k), [150, 58, 150 + d * 220, 34, 150 + d * 220, 86]);
      P(al("#fff3b0", 0.06 + 0.12 * k), [150, 58, 150 - d * 220, 40, 150 - d * 220, 80]);
      glow(150, 58, 58 + Math.sin(t * 0.15) * 3, "#fff3b0", 1.5);
    }
    R(130, 94, 40, 22, "#262936", 3); R(124, 112, 52, 8, "#1b1d27", 2);
    P(v.lit ? "#e9f4ffb0" : "#5e8299a0", [130, 26, 170, 26, 181, 58, 170, 92, 130, 92, 119, 58]);
    P(v.lit ? "#ffffff60" : "#a9cbe040", [130, 26, 140, 26, 131, 58, 140, 92, 130, 92, 119, 58]);
    for (i = 0; i < 6; i++) { var ly = 32 + i * 11, in0 = Math.abs(ly - 58) * 0.33; L(121 + in0, ly, 179 - in0, ly, v.lit ? "#ffffff90" : "#cfe6f450", 1); }
    C(150, 58, 11, v.lit ? "#fff7d0" : "#34495a"); C(150, 58, 6, v.lit ? "#ffffff" : "#22323f");
    R(128, 22, 44, 5, "#b8862f", 2); R(128, 90, 44, 5, "#b8862f", 2);
    if (v.lit) P("#ffcf5a", [146, 62, 150, 48 - Math.sin(t * 0.3) * 2, 154, 62]);
    if (s.tale.knot === "kept") {
      var x = 246, y = 66;
      P("#4b4566", [x - 10, A, x - 7, y + 8, x + 7, y + 8, x + 11, A]); L(x - 7, y + 12, x - 16, y + 30, "#4b4566", 4);
      C(x, y, 6, "#e6cfb8"); C(x + 1.5, y - 2.8, 6.2, "#f4f4f8"); C(x + 6, y - 3, 3.2, "#f4f4f8");
      C(x - 3, y + 0.6, 0.8, "#1a1a22"); L(x - 16, y + 30, x - 16, A, "#6b5a3a", 2);
    }
  }

  function paint(s, sc) {
    if (sc === 0) outside(s, 0);
    else if (sc === 1) shed(s);
    else if (sc === 2) door(s);
    else if (sc === 3) cellar(s);
    else if (sc === 4) hall(s);
    else if (sc === 5) lamp(s);
    else outside(s, sc === 7 ? 1 : 2);
  }

  function near(v) {
    var m = v.miles;
    return v.lit ? "Turned away" : m <= 0 ? "On the reef" : m === 1 ? "Very close" : m === 2 ? "Close" : m <= 4 ? "Closing" : "Far off";
  }
  // The strip under the picture: how far the ship is from the reef, as a place on a line and a word.
  function meter(s) {
    var v = s.tale.vars, x0 = 96, x1 = 258, y = A + 12, i, hot = !v.lit && v.miles <= 2;
    R(0, A, W, M, "card2"); L(0, A, W, A, "line", 1);
    X(12, y, near(v), hot ? "a2" : "fg", 9.5, "left");
    L(x0, y + 3, x1, y + 3, "line", 2);
    for (i = 0; i <= 6; i++) R(x0 + (x1 - x0) * i / 6 - 0.75, y + 1, 1.5, 5, "muted");
    P("fg", [x1 + 4, y + 6, x1 + 9, y - 5, x1 + 13, y + 1, x1 + 17, y - 7, x1 + 24, y + 6]);
    L(x1 + 2, y + 6, x1 + 28, y + 6, "muted", 1);
    var mx = x0 + (x1 - x0) * clamp(1 - s.sm / 6, 0, 1), pulse = hot ? 1 + Math.sin(s.t * 0.25) * 0.5 : 1;
    C(mx - 2, y - 4, 3.4 * pulse, al("#ffb703", 0.35));
    P("fg", [mx - 7, y - 1, mx + 7, y - 1, mx + 4.5, y + 3, mx - 4.5, y + 3]); L(mx, y - 1, mx, y - 8, "fg", 1.2);
    C(mx - 2, y - 4, 1.6, "#ffb703");
  }

  function labels(s) {
    if (s.end) return ["Finish"];
    if (s.tale.ended) return [s.tale.vars.lit ? "Watch the light" : "Wait for morning"];
    return s.tale.choices.map(function (c) { return c.label; });
  }
  // Lays the page out once for every turn: the lines of the text from the top, the choices as buttons from the bottom.
  function layout(s) {
    var lines = [], btn = [], y = H - 6, n = 0, list = labels(s), i;
    for (i = list.length - 1; i >= 0; i--) {
      var bl = T.wrap(list[i], CH - 4).slice(0, 3), h = bl.length * 15 + 11;
      y -= h + 5;
      btn[i] = { x: 12, y: y, w: W - 24, h: h, lines: bl };
    }
    var ty = TY;
    if (!s.end) s.tale.text.forEach(function (para, k) {
      if (k) ty += 7;
      T.wrap(para, CH).forEach(function (line) { lines.push({ t: line, y: ty + LH / 2 }); ty += LH; n += line.length; });
    });
    // A page that is too long loses its oldest lines (no page of the story is: test it when you change the text).
    var over = Math.ceil((ty - (y - 4)) / LH);
    if (over > 0) { var cut = lines.splice(0, over), up = lines.length ? lines[0].y - TY - LH / 2 : 0; cut.forEach(function (c) { n -= c.t.length; }); lines.forEach(function (ln) { ln.y -= up; }); }
    s.lay = { lines: lines, btn: btn, n: n };
    s.rev = 0; s.ch = 0; s.pick = 0;
  }

  function mood(s) {
    var v = s.tale.vars;
    if (s.tale.ended) kit.music(s, v.lit ? WARM : GRIEF, { tempo: v.lit ? 84 : 52, wave: v.lit ? "triangle" : "sine", volume: 0.3 });
    else if (v.miles <= 2) kit.music(s, TENSE, { tempo: 96, wave: "triangle", volume: 0.3 });
    else kit.music(s, CALM, { tempo: 66, wave: "sine", volume: 0.3 });
    s.score = v.score;
    s.progress = v.lit ? 1 : clamp(1 - v.miles / 6, 0, 1);
    s.status = v.lit ? "The lamp is lit. The ship has turned away." : v.miles <= 0 ? "The ship is on the reef." : "The ship: " + near(v).toLowerCase() + ". The lamp is dark.";
  }

  function take(s, n) {
    var v = s.tale.vars, m = v.miles, sc = v.score, oil = v.oil, wick = v.wick, rk = v.rocket, was = SCENE[s.tale.knot];
    if (s.end) { s.over = true; s.won = Boolean(v.lit); return; }
    if (s.tale.ended) {
      s.end = 1; s.et = 0; s.fade = 26;
      kit.sfx(s, v.lit ? "win" : "lose");
      layout(s);
      return;
    }
    s.tale = T.choose(story, s.tale, n);
    v = s.tale.vars;
    var kn = s.tale.knot;
    kit.sfx(s, "blip");
    if (SCENE[kn] !== was) s.fade = 22;
    if (kn === "bell") { s.ring = 50; kit.sfx(s, "coin", { pitch: 0.6 }); }
    if (kn === "door" && s.tale.seen.demand && !s.slam) { s.slam = 1; kit.sfx(s, "hit", { pitch: 0.6 }); fx.shake(s, 3, 0.25); }
    if (kn === "hatch") { kit.sfx(s, "boom", { pitch: 1.5 }); fx.shake(s, 4, 0.3); }
    if (v.oil > oil || v.wick > wick || v.rocket > rk || kn === "plead") kit.sfx(s, "coin", { pitch: kn === "plead" ? 1.5 : 1 });
    if (rk && !v.rocket) {
      s.red = 60;
      kit.sfx(s, "shoot"); kit.sfx(s, "boom", { pitch: 1.6 });
      fx.burst(s, 70, 22, { colours: ["#ff5a3c", "#ffb38a", "#fff3b0"], count: 30, speed: 1.1, gravity: 0.02, seconds: 1.1, size: 2 });
      fx.flash(s, "#ff6a4a", 0.4);
    }
    if (v.score > sc) fx.pop(s, 266, A - 10, "+" + (v.score - sc), { colour: GOLD, size: 13, seconds: 1.1 });
    if (v.miles !== m && !s.tale.ended) fx.pop(s, 96 + 162 * clamp(1 - v.miles / 6, 0, 1), A + 4, v.miles < m ? "nearer" : "slower", { colour: v.miles < m ? "#ff8a6a" : "#8fe0a8", size: 9, rise: 12, seconds: 1 });
    if (s.tale.ended) {
      var e = ENDS.indexOf(kn);
      s.fresh = !s.found[e];
      s.found[e] = 1;
      s.save = { saved: s.found[0] === 1, kept: s.found[1] === 1, wreck: s.found[2] === 1 };
      if (v.lit) { kit.sfx(s, "power"); fx.flash(s, "#fff3b0", 0.7); fx.burst(s, 150, 58, { colour: "#fff3b0", count: 22, speed: 2.4, seconds: 0.9 }); }
      else { kit.sfx(s, "boom", { pitch: 0.5 }); fx.shake(s, 6, 0.6); }
    }
    mood(s);
    layout(s);
  }

  // The last card: which ending this was, and the ones still to find.
  function card(s) {
    var v = s.tale.vars, e = ENDS.indexOf(s.tale.knot), i, n = s.found[0] + s.found[1] + s.found[2], k = clamp(s.et / 30, 0, 1), y = TY + 4;
    X(W / 2, y + 12, TITLE[e], v.lit ? "a1" : "fg", 19);
    X(W / 2, y + 32, SUB[e], "muted", 10);
    L(60, y + 46, W - 60, y + 46, "line", 1);
    X(W / 2 - 8, y + 62, "Score", "muted", 10, "right"); X(W / 2 + 2, y + 62, String(Math.round(v.score * k)), "fg", 15, "left");
    if (v.lit) X(W / 2, y + 79, v.miles > 0 ? "with " + v.miles + (v.miles === 1 ? " mile" : " miles") + " of sea to spare" : "with no sea to spare at all", "muted", 9.5);
    for (i = 0; i < 3; i++) {
      var cx = 70 + i * 80, cy = y + 116, on = s.found[i] === 1;
      C(cx, cy, 19, on ? (i === e ? "a1" : "fg") : "line"); C(cx, cy, 16.5, on ? "card" : "card2");
      if (!on) X(cx, cy + 1, "?", "muted", 16);
      else if (i === 0) { P(GOLD, [cx - 5, cy + 8, cx, cy - 10, cx + 5, cy + 8]); C(cx, cy + 5, 5, GOLD); C(cx, cy + 5, 2.2, "#fff7d0"); }
      else if (i === 1) { C(cx - 6, cy, 5, GOLD); C(cx - 6, cy, 2.2, "card"); L(cx - 1, cy, cx + 10, cy, GOLD, 2.4); L(cx + 6, cy, cx + 6, cy + 5, GOLD, 2); L(cx + 9.5, cy, cx + 9.5, cy + 4, GOLD, 2); }
      else { P("#7f9ad8", turn([cx - 9, cy + 1, cx + 9, cy + 1, cx + 6, cy + 5, cx - 6, cy + 5], cx, cy, 0.5)); P("#7f9ad8", turn([cx - 0.8, cy + 1, cx - 0.8, cy - 10, cx + 0.8, cy - 10, cx + 0.8, cy + 1], cx, cy, 0.5)); L(cx - 12, cy + 9, cx + 12, cy + 9, "#7f9ad8", 1.5); }
      X(cx, cy + 30, on ? NAME[i] : "Not found", on ? "fg" : "muted", 9.5);
    }
    X(W / 2, y + 168, n + " of 3 endings found" + (s.fresh ? "  -  a new one!" : ""), s.fresh ? "a1" : "fg", 11);
    var h = n === 3 ? "You have seen every night this rock can have." : HINT[s.found[1] ? (s.found[2] ? 0 : 2) : 1];
    X(W / 2, y + 186, h, "muted", 9.5);
  }

  return {
    width: W,
    height: H,
    controls: ["up", "down", "a"],
    action: "Choose",
    pointer: true,
    help: "Read, then pick what to do: tap a choice, or use up and down and Choose. The ship keeps coming while you decide.",
    start: function (rand, saved) {
      var ok = saved && typeof saved === "object";
      var s = { score: 0, over: false, won: false, pick: 0, t: 0, progress: 0, status: "", sm: 6, fade: 0, ring: 0, bolt: 0, bx: 80, red: 0, end: 0, et: 0, slam: 0, fresh: false, rev: 0, ch: 0 };
      s.found = [ok && saved.saved === true ? 1 : 0, ok && saved.kept === true ? 1 : 0, ok && saved.wreck === true ? 1 : 0];
      s.tale = T.begin(story);
      mood(s);
      layout(s);
      return s;
    },
    step: function (s, input, rand) {
      if (s.over) return s;
      fx.step(s);
      s.t++;
      var v = s.tale.vars, hit = input.hit, p = input.pointer, press = hit.a || hit.up || hit.down || (p && p.hit);
      s.sm += (clamp(v.miles, 0, 6) - s.sm) * 0.035;
      if (s.fade > 0) s.fade--;
      if (s.ring > 0) s.ring--;
      if (s.bolt > 0) s.bolt--;
      if (s.red > 0) s.red--;
      if (s.end) s.et++;
      // Thunder, more often as the ship comes in; none once the story is told.
      if (!s.tale.ended && s.bolt <= 0 && rand() < 0.002 + (6 - clamp(v.miles, 0, 6)) * 0.0006) {
        s.bolt = 16; s.bx = 30 + rand() * 110;
        fx.flash(s, "#cfd8ff", 0.2);
        kit.sfx(s, "boom", { pitch: 0.6 });
      }
      var lay = s.lay;
      if (s.rev < lay.n) {
        // The words arrive; any key or tap brings the rest at once.
        s.rev = press ? lay.n : Math.min(lay.n, s.rev + 2.4);
        return s;
      }
      // The choices slide in, and take no key or tap until they have: a press meant for the words is not a choice.
      if (s.ch < 1) { s.ch = Math.min(1, s.ch + 0.07); return s; }
      var count = lay.btn.length;
      if (hit.down) s.pick = (s.pick + 1) % count;
      if (hit.up) s.pick = (s.pick + count - 1) % count;
      if ((hit.down || hit.up) && count > 1) kit.sfx(s, "tick");
      if (hit.a) take(s, s.pick);
      else if (p && p.hit) {
        for (var n = 0; n < count; n++) if (kit.pointer.inside(p, lay.btn[n])) { take(s, n); break; }
      }
      return s;
    },
    draw: function (s) {
      var i, lay = s.lay, left = Math.floor(s.rev);
      o = [];
      paint(s, s.end ? (s.tale.vars.lit ? 7 : 6) : SCENE[s.tale.knot]);
      if (s.fade > 0) R(0, 0, W, A, al("#000000", s.fade / 22));
      R(0, A, W, H - A, "card");
      meter(s);
      if (s.end) card(s);
      for (i = 0; i < lay.lines.length && left > 0; i++) {
        var ln = lay.lines[i];
        X(14, ln.y, left >= ln.t.length ? ln.t : ln.t.slice(0, left), "fg", 12, "left");
        left -= ln.t.length;
      }
      if (s.rev >= lay.n) {
        var e = kit.ease.out(s.ch), off = (1 - e) * 8;
        for (i = 0; i < lay.btn.length; i++) {
          var b = lay.btn[i], on = i === s.pick;
          R(b.x, b.y + off, b.w, b.h, on ? "a1" : "card2", 7);
          if (on) P("ink", [b.x + 9, b.y + off + b.h / 2 - 4.5, b.x + 15, b.y + off + b.h / 2, b.x + 9, b.y + off + b.h / 2 + 4.5]);
          else C(b.x + 11.5, b.y + off + b.h / 2, 1.8, "muted");
          for (var r = 0; r < b.lines.length; r++) X(b.x + 22, b.y + off + 6 + 15 * (r + 0.5), b.lines[r], on ? "ink" : "fg", 12, "left");
        }
      } else if (s.t % 40 < 26) P("muted", [W - 22, H - 16, W - 12, H - 16, W - 17, H - 10]);
      var out = fx.draw(s, o);
      o = [];
      return out;
    },
  };
}
