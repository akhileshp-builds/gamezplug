// Chai Catcher: move the tray left and right to catch falling chai, biscuits, samosas,
// and golden kettles while dodging spicy chillies.
function game(ctx) {
  var kit = ctx.kit;
  var W = 240;
  var H = 320;
  var light = ctx.mode === "light";
  var MAX_LIVES = 5;

  function start(rand) {
    var s = {
      score: 0,
      over: false,
      won: false,
      lives: MAX_LIVES,
      level: 1,
      x: W / 2,
      drops: [],
      wait: 28,
      caught: 0,
      streak: 0,
      combo: 1,
      shield: 0,
      big: 0,
      magnet: 0,
      slow: 0,
    };
    kit.timer(s, "clock", 60);
    s.time = kit.secondsLeft(s, "clock");
    s.progress = 0;
    s.status = "Catch chai & snacks, dodge chillies!";
    return s;
  }

  function spawn(s, rand) {
    var r = rand();
    var t = "cup";
    var chiliCut = Math.max(0.68, 0.80 - s.level * 0.02);
    if (r > 0.97) t = "kettle";
    else if (r > 0.92) {
      var pups = ["shield", "big", "magnet", "slow"];
      t = pups[kit.int(rand, 0, pups.length - 1)];
    } else if (r > 0.85) t = "samosa";
    else if (r > 0.76) t = "bis";
    else if (r > chiliCut) t = "chili";

    s.drops.push({
      x: kit.int(rand, 14, W - 14),
      y: -10,
      t: t,
      v: (0.95 + s.level * 0.16 + rand() * 0.35),
    });
  }

  function loseLife(s) {
    if (s.shield > 0) {
      s.status = "Shield blocked!";
      return;
    }
    s.lives--;
    s.combo = 1;
    s.streak = 0;
    s.status = "Ouch! -1 life";
  }

  function step(s, input, rand) {
    var tw = s.big > 0 ? 84 : 54;
    if (input.left) s.x -= 5;
    if (input.right) s.x += 5;
    s.x = kit.clamp(s.x, tw / 2, W - tw / 2);

    if (s.shield > 0) s.shield--;
    if (s.big > 0) s.big--;
    if (s.magnet > 0) s.magnet--;
    if (s.slow > 0) s.slow--;

    var fever = s.streak >= 15;
    if (--s.wait <= 0) {
      s.wait = Math.max(18, kit.int(rand, 24, 42) - s.level * 2);
      spawn(s, rand);
    }

    var tray = { x: s.x - tw / 2, y: H - 28, w: tw, h: 12 };
    var speedMult = s.slow > 0 ? 0.5 : 1;

    s.drops = s.drops.filter(function (d) {
      d.y += d.v * speedMult;
      if (s.magnet > 0 && d.t !== "chili" && d.y > 40) {
        d.x += (s.x - d.x) * 0.08;
      }

      if (kit.circleBox(d.x, d.y, 7, tray)) {
        if (d.t === "chili") {
          loseLife(s);
        } else if (d.t === "shield" || d.t === "big" || d.t === "magnet" || d.t === "slow") {
          s[d.t] = 240;
          s.score += 5;
          s.status = "Power-up: " + d.t + "!";
        } else {
          var base = d.t === "kettle" ? 5 : d.t === "samosa" ? 4 : d.t === "bis" ? 3 : 1;
          var pts = base * s.combo * (fever ? 2 : 1);
          s.score += pts;
          s.caught++;
          s.streak++;
          if (s.streak % 5 === 0 && s.combo < 5) s.combo++;
          if (d.t === "kettle" && s.lives < MAX_LIVES) {
            s.lives++;
            s.status = "Golden Kettle! +1 life";
          } else if (fever) {
            s.status = "CHAI FEVER 2x! +" + pts;
          } else {
            s.status = "x" + s.combo + " streak " + s.streak;
          }
        }
        return false;
      }

      if (d.y > H + 10) {
        if (d.t === "cup" || d.t === "bis" || d.t === "samosa") {
          loseLife(s);
        }
        return false;
      }
      return true;
    });

    s.level = 1 + Math.floor(s.caught / 10);
    s.progress = (s.caught % 10) / 10;

    if (kit.tick(s, "clock")) {
      s.over = true;
      s.won = true;
      s.status = "Time up! Score: " + s.score;
    }
    if (s.lives <= 0) {
      s.over = true;
      s.status = "Chai spilled! Score: " + s.score;
    }
    s.time = kit.secondsLeft(s, "clock");
    return s;
  }

  function draw(s) {
    var out = [
      kit.shape.rect(0, 0, W, H, "bg"),
      kit.shape.rect(0, H - 14, W, 14, light ? "#e6d5b8" : "#2a1d17"),
    ];

    s.drops.forEach(function (d) {
      if (d.t === "cup") {
        // Chai cup: handle, body, cream top, steam
        out.push(kit.shape.circle(d.x + 7, d.y, 4, "#b5651d"));
        out.push(kit.shape.rect(d.x - 6, d.y - 5, 13, 12, "#c97b36", 3));
        out.push(kit.shape.rect(d.x - 5, d.y - 5, 11, 3, "#f3d9b1", 1));
        out.push(kit.shape.circle(d.x - 2, d.y - 9, 2, "#ffffff"));
        out.push(kit.shape.circle(d.x + 2, d.y - 11, 2, "#ffffff"));
      } else if (d.t === "bis") {
        // Biscuit with chocolate/bake dots
        out.push(kit.shape.rect(d.x - 7, d.y - 5, 14, 10, "#e8a838", 3));
        out.push(kit.shape.circle(d.x - 3, d.y - 1, 1.5, "#8c5319"));
        out.push(kit.shape.circle(d.x + 3, d.y + 1, 1.5, "#8c5319"));
      } else if (d.t === "samosa") {
        // Samosa triangle built from stacked rects
        out.push(kit.shape.rect(d.x - 2, d.y - 7, 4, 4, "#d48c28", 1));
        out.push(kit.shape.rect(d.x - 5, d.y - 3, 10, 4, "#d48c28", 1));
        out.push(kit.shape.rect(d.x - 8, d.y + 1, 16, 5, "#b87318", 2));
      } else if (d.t === "kettle") {
        // Golden kettle: handle, spout, body, lid
        out.push(kit.shape.rect(d.x - 9, d.y - 4, 5, 3, "#e6a800", 1));
        out.push(kit.shape.circle(d.x, d.y, 7, "#ffd43b"));
        out.push(kit.shape.rect(d.x + 5, d.y - 5, 4, 7, "#ffd43b", 2));
        out.push(kit.shape.rect(d.x - 3, d.y - 9, 6, 3, "#fff3bf", 1));
      } else if (d.t === "chili") {
        // Red chilli with green stem
        out.push(kit.shape.rect(d.x - 2, d.y - 9, 4, 4, "#2b8a3e", 1));
        out.push(kit.shape.rect(d.x - 4, d.y - 5, 8, 8, "#e03131", 3));
        out.push(kit.shape.rect(d.x - 2, d.y + 2, 5, 6, "#c92a2a", 2));
      } else {
        var col = d.t === "shield" ? "#4dabf7" : d.t === "big" ? "#74c0fc" : d.t === "magnet" ? "#b197fc" : "#63e6be";
        out.push(kit.shape.circle(d.x, d.y, 8, col));
        out.push(kit.shape.circle(d.x, d.y, 4, "#ffffff"));
      }
    });

    var tw = s.big > 0 ? 84 : 54;
    if (s.shield > 0) {
      out.push(kit.shape.rect(s.x - tw / 2 - 4, H - 32, tw + 8, 18, "#4dabf7", 6));
    }
    out.push(kit.shape.rect(s.x - tw / 2, H - 28, tw, 12, s.streak >= 15 ? "#ffd43b" : "a1", 4));
    return out;
  }

  return {
    width: W,
    height: H,
    controls: ["left", "right"],
    help: "Left and right move the chai tray.",
    start: start,
    step: step,
    draw: draw,
  };
}
