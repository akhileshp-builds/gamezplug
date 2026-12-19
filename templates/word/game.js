// Daily Letters: the template for word games (npm run new -- my-game --template word).
//
// It shows the parts of kit 2.4:
//   - data.txt, which the game gets as ctx.data: here a word list, read with kit.part and kit.words;
//   - the day (the third value start gets): every player has the same puzzle on the same day, from kit.days.rand;
//   - letters: true, so the keyboard types letters (input.typed, and input.hit.back for Backspace), and
//     keyboard: false, because the game draws its own letters to tap, so the runtime shows no keyboard of its own;
//   - a streak of days played, kept in state.save with kit.days.streak.
function game(ctx) {
  var kit = ctx.kit;
  var W = 320;
  var H = 420;
  var SECONDS = 120;
  var WORDS = kit.words(kit.part(ctx.data, "words"), { min: 3, max: 6 });
  var BASES = kit.words(kit.part(ctx.data, "bases"), { min: 6, max: 6 }).words.filter(WORDS.has);
  var TILE = { y: 262, r: 21 };
  var BUTTONS = [
    { id: "erase", label: "Erase", x: 14, y: 318, w: 92, h: 40 },
    { id: "mix", label: "Mix", x: 114, y: 318, w: 92, h: 40 },
    { id: "enter", label: "Enter", x: 214, y: 318, w: 92, h: 40 },
  ];
  var dark = ctx.mode === "dark";
  var GOLD = dark ? "#ffcf5a" : "#b7791f";
  var RED = dark ? "#ff7a7a" : "#c53030";

  function counts(w) {
    var c = {};
    for (var i = 0; i < w.length; i++) c[w.charAt(i)] = (c[w.charAt(i)] || 0) + 1;
    return c;
  }
  /** Every word of the list that the letters make, longest first. */
  function answers(letters) {
    var have = counts(letters.join(""));
    return WORDS.words
      .filter(function (w) {
        var c = counts(w);
        for (var k in c) if (!(have[k] >= c[k])) return false; // the keys are capital letters only
        return true;
      })
      .sort(function (a, b) {
        return b.length - a.length || (a < b ? -1 : 1);
      });
  }
  function tileX(i) {
    return 35 + i * 50;
  }
  function points(w) {
    return 10 * (w.length - 2) + (w.length === 6 ? 30 : 0);
  }

  function start(rand, saved, info) {
    var day = info && Number.isInteger(info.day) ? info.day : 0;
    // The day's puzzle comes from the day's own random numbers, so it is the same for everyone.
    var r = kit.days.rand(day);
    var base = BASES.length ? BASES[Math.floor(r() * BASES.length)] : "PLANET";
    var letters = kit.shuffle(r, base.split(""));
    var streak = saved && typeof saved === "object" && typeof saved.day === "number" && typeof saved.streak === "number" ? { day: saved.day, streak: saved.streak } : null;
    var s = {
      score: 0, over: false, won: false, day: day, letters: letters, used: [], found: [], answers: answers(letters),
      streak: streak, status: kit.days.label(day) + (streak && streak.day >= day - 1 ? " · streak " + streak.streak : ""),
      progress: 0,
    };
    kit.timer(s, "t", SECONDS);
    s.time = SECONDS;
    return s;
  }

  function word(s) {
    return s.used.map(function (i) {
      return s.letters[i];
    }).join("");
  }
  function add(s, ch) {
    for (var i = 0; i < s.letters.length; i++) {
      if (s.letters[i] === ch && s.used.indexOf(i) < 0) {
        s.used.push(i);
        kit.sfx(s, "blip", { pitch: 0.9 + s.used.length * 0.08 });
        return;
      }
    }
  }
  function enter(s) {
    var w = word(s);
    if (w.length < 3) return;
    if (s.found.indexOf(w) >= 0) {
      s.status = w + " is found already";
      kit.sfx(s, "tick");
    } else if (s.answers.indexOf(w) >= 0) {
      s.found.push(w);
      s.score += points(w);
      s.progress = s.found.length / s.answers.length;
      s.status = w + " +" + points(w);
      kit.fx.pop(s, W / 2, 210, "+" + points(w), { colour: GOLD, size: 18 });
      kit.fx.burst(s, W / 2, 210, { colour: GOLD, count: 10 + w.length * 2 });
      kit.sfx(s, w.length === 6 ? "win" : "coin");
      // The streak counts a day once a word is found on it.
      if (s.found.length === 1) {
        s.streak = kit.days.streak(s.streak, s.day);
        s.save = { day: s.streak.day, streak: s.streak.streak };
      }
      if (s.found.length === s.answers.length) {
        s.over = true;
        s.won = true;
      }
    } else {
      s.status = w + " is not in the list";
      kit.fx.shake(s, 3, 0.2);
      kit.sfx(s, "hit");
    }
    s.used = [];
  }
  function press(s, id, rand) {
    if (id === "erase") s.used.pop();
    else if (id === "enter") enter(s);
    else if (id === "mix") {
      s.letters = kit.shuffle(rand, s.letters);
      s.used = [];
    }
  }

  function step(s, input, rand) {
    kit.fx.step(s);
    if (input.typed) add(s, input.typed);
    if (input.hit.back) s.used.pop();
    if (input.hit.a) enter(s);
    var p = input.pointer;
    if (p.hit) {
      for (var i = 0; i < s.letters.length; i++) {
        var dx = p.x - tileX(i);
        var dy = p.y - TILE.y;
        if (dx * dx + dy * dy <= TILE.r * TILE.r && s.used.indexOf(i) < 0) {
          s.used.push(i);
          kit.sfx(s, "blip", { pitch: 0.9 + s.used.length * 0.08 });
        }
      }
      BUTTONS.forEach(function (b) {
        if (kit.pointer.inside(p, b)) press(s, b.id, rand);
      });
    }
    if (kit.tick(s, "t")) s.over = true;
    s.time = kit.secondsLeft(s, "t");
    return s;
  }

  function draw(s) {
    var out = [["rect", 0, 0, W, H, "bg"]];
    // The words to find, by length: found ones in full, the others as blanks.
    var x = 14;
    var y = 22;
    s.answers.slice(0, 48).forEach(function (w) {
      var got = s.found.indexOf(w) >= 0;
      var shown = got || s.over ? w : new Array(w.length + 1).join("_ ").trim();
      var width = 12 + w.length * 9;
      if (x + width > W - 10) {
        x = 14;
        y += 18;
      }
      out.push(["text", x, y, shown, got ? "fg" : s.over ? "muted" : "line", 13, "left"]);
      x += width + 8;
    });
    // The word being made.
    out.push(["rect", 30, 196, W - 60, 36, "card", 8]);
    out.push(["text", W / 2, 214, word(s) || (s.over ? "" : "Type or tap"), word(s) ? "fg" : "muted", word(s) ? 20 : 13]);
    // The letters to tap.
    s.letters.forEach(function (ch, i) {
      var on = s.used.indexOf(i) >= 0;
      out.push(["circle", tileX(i), TILE.y, TILE.r, on ? "card2" : "a1"]);
      out.push(["text", tileX(i), TILE.y + 1, ch, on ? "muted" : "ink", 20]);
    });
    BUTTONS.forEach(function (b) {
      out.push(["rect", b.x, b.y, b.w, b.h, b.id === "enter" ? "a2" : "card", 8]);
      out.push(["text", b.x + b.w / 2, b.y + b.h / 2, b.label, b.id === "enter" ? "ink" : "fg", 14]);
    });
    out.push(["text", W / 2, 384, s.found.length + " of " + s.answers.length + " words", "muted", 12]);
    if (s.status && s.status.indexOf("not in") >= 0) out.push(["text", W / 2, 404, s.status, RED, 12]);
    return kit.fx.draw(s, out);
  }

  return {
    width: W, height: H, controls: ["a"], action: "Enter", pointer: true, letters: true, keyboard: false,
    help: "Make words of three letters or more from the six letters. Type them or tap the letters, then Enter.",
    start: start, step: step, draw: draw,
  };
}
