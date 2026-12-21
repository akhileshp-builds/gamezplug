function game(ctx) {
  var kit = ctx.kit, S = kit.shape;
  var W = 360, H = 400;
  var BIG = 1000000;
  // Changed: read ctx.mode to switch between light and dark palettes instead of hardcoding dark only.
  var isLight = ctx && ctx.mode === "light";
  var PAL = isLight ? {
    bg: "#f5f7fc",
    panelAlt: "#dfe7f7",
    border: "#2f5d9f",
    text: "#182238",
    muted: "#4a5c7a",
    p1: "#c92a76",
    p2: "#5a46d6",
    accent: "#b85d19",
    tile: "#dce6f8",
    tileHi: "#c2d4f5",
    tint1: "#f7cfe2",
    tint2: "#dcd6fc",
    tintBoth: "#ead5f7"
  } : {
    bg: "#0e1528",
    panelAlt: "#263561",
    border: "#8bb8e8",
    text: "#f9f1e8",
    muted: "#c4d2ea",
    p1: "#ff7ab8",
    p2: "#c1b4ff",
    accent: "#ffe1c5",
    tile: "#2f4a82",
    tileHi: "#4f73c0",
    tint1: "#6a2f66",
    tint2: "#4a3f95",
    tintBoth: "#6f4f8f"
  };

  // Changed: tuned showTicks (~0.8-1.2s visibility) and balanced Level 3 (depth 5, cand 12, blunder 5).
  var LEVEL_CFG = [
    { level: 1, cols: 3, rows: 3, winLen: 3, mode: "first", aiName: "Easy", showTicks: 72, mult: 1.0, label: "3x3", depth: 0, cand: 0, blunder: 0 },
    { level: 2, cols: 3, rows: 6, winLen: 3, mode: "majority", aiName: "Medium", showTicks: 60, mult: 1.5, label: "3x6", depth: 3, cand: 10, blunder: 12 },
    { level: 3, cols: 3, rows: 9, winLen: 4, mode: "majority", aiName: "Hard", showTicks: 44, mult: 2.0, label: "3x9", depth: 5, cand: 12, blunder: 5 }
  ];

  var BOARD_RECT = { x: 46, y: 26, w: 268, h: 252 };
  var NEXT_BOX = { x: 70, y: 346, w: 220, h: 38 };

  var CONFETTI = [
    { x: 30, y: 24, dx: 1, dy: 1, w: 4, h: 3, c: PAL.p1 },
    { x: 92, y: 58, dx: -1, dy: 2, w: 3, h: 4, c: PAL.accent },
    { x: 175, y: 18, dx: 1, dy: 2, w: 4, h: 3, c: PAL.p2 },
    { x: 265, y: 36, dx: -1, dy: 1, w: 3, h: 4, c: PAL.accent },
    { x: 324, y: 74, dx: 1, dy: 2, w: 4, h: 3, c: PAL.p1 },
    { x: 26, y: 240, dx: 1, dy: 2, w: 3, h: 4, c: PAL.p2 },
    { x: 328, y: 260, dx: -1, dy: 2, w: 4, h: 3, c: PAL.accent },
    { x: 150, y: 318, dx: 1, dy: 1, w: 3, h: 3, c: PAL.p1 }
  ];

  var cache = {};

  function randInt(rand, min, max) {
    if (max <= min) return min;
    if (rand && typeof rand.int === "function") {
      var v = rand.int(min, max);
      if (typeof v === "number" && v >= min && v <= max) return Math.floor(v);
    }
    if (typeof rand === "function") {
      var f = rand();
      if (typeof f === "number" && isFinite(f)) {
        return min + Math.floor((Math.abs(f) % 1) * (max - min + 1));
      }
    }
    return min;
  }

  function cfgFor(level) {
    var idx = Math.max(0, Math.min(LEVEL_CFG.length - 1, (level || 1) - 1));
    return LEVEL_CFG[idx];
  }

  function makeBoxes(cfg) {
    var gap = cfg.cols >= 9 ? 3 : (cfg.cols >= 6 ? 4 : 7);
    var padX = 8, padY = 8;
    var innerW = BOARD_RECT.w - padX * 2;
    var innerH = BOARD_RECT.h - padY * 2;
    var cellW = (innerW - gap * (cfg.cols - 1)) / cfg.cols;
    var cellH = (innerH - gap * (cfg.rows - 1)) / cfg.rows;
    var boxes = [];
    for (var r = 0; r < cfg.rows; r++) {
      for (var c = 0; c < cfg.cols; c++) {
        boxes.push({
          x: BOARD_RECT.x + padX + c * (cellW + gap),
          y: BOARD_RECT.y + padY + r * (cellH + gap),
          w: cellW,
          h: cellH
        });
      }
    }
    return boxes;
  }

  function buildLines(cols, rows, winLen) {
    var lines = [];
    var dirs = [[0, 1], [1, 0], [1, 1], [1, -1]];
    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        for (var d = 0; d < dirs.length; d++) {
          var dr = dirs[d][0], dc = dirs[d][1];
          var endR = r + dr * (winLen - 1);
          var endC = c + dc * (winLen - 1);
          if (endR < 0 || endR >= rows || endC < 0 || endC >= cols) continue;
          var line = [];
          for (var k = 0; k < winLen; k++) {
            line.push((r + dr * k) * cols + (c + dc * k));
          }
          lines.push(line);
        }
      }
    }
    return lines;
  }

  function buildWeights(winLen) {
    var w = [0], x = 1;
    for (var k = 1; k <= winLen; k++) { w.push(x); x *= 5; }
    return w;
  }

  function setupFor(level) {
    var cfg = cfgFor(level);
    if (!cache[cfg.level]) {
      cache[cfg.level] = {
        boxes: makeBoxes(cfg),
        lines: buildLines(cfg.cols, cfg.rows, cfg.winLen),
        w: buildWeights(cfg.winLen)
      };
    }
    return cache[cfg.level];
  }

  function countRuns(board, lines, sym) {
    var n = 0;
    for (var i = 0; i < lines.length; i++) {
      var l = lines[i], ok = true;
      for (var k = 0; k < l.length; k++) if (board[l[k]] !== sym) { ok = false; break; }
      if (ok) n++;
    }
    return n;
  }

  function markRuns(board, lines) {
    var hl = [];
    for (var i = 0; i < board.length; i++) hl.push(0);
    for (var j = 0; j < lines.length; j++) {
      var l = lines[j], v = board[l[0]];
      if (!v) continue;
      var ok = true;
      for (var k = 1; k < l.length; k++) if (board[l[k]] !== v) { ok = false; break; }
      if (ok) for (var m = 0; m < l.length; m++) hl[l[m]] |= v;
    }
    return hl;
  }

  function isFull(b) {
    for (var i = 0; i < b.length; i++) if (!b[i]) return false;
    return true;
  }

  function validMoves(b) {
    var out = [];
    for (var i = 0; i < b.length; i++) if (!b[i]) out.push(i);
    return out;
  }

  // Changed: score tactical/blocking threats before distance-to-center ordering.
  function orderCandidateMoves(board, cfg, limit) {
    var setup = setupFor(cfg.level);
    var lines = setup.lines;
    var threat = [];
    for (var t = 0; t < board.length; t++) threat.push(0);

    for (var i = 0; i < lines.length; i++) {
      var line = lines[i], ai = 0, opp = 0, empty = -1;
      for (var k = 0; k < line.length; k++) {
        var idx = line[k];
        if (board[idx] === 2) ai++;
        else if (board[idx] === 1) opp++;
        else empty = idx;
      }
      if (empty >= 0) {
        if (ai === cfg.winLen - 1 && opp === 0) threat[empty] += 4;
        else if (opp === cfg.winLen - 1 && ai === 0) threat[empty] += 3;
        else if (ai === cfg.winLen - 2 && opp === 0) threat[empty] += 1;
        else if (opp === cfg.winLen - 2 && ai === 0) threat[empty] += 1;
      }
    }

    var moves = [], midR = Math.floor(cfg.rows / 2), midC = Math.floor(cfg.cols / 2);
    for (var m = 0; m < board.length; m++) {
      if (board[m] !== 0) continue;
      var r = Math.floor(m / cfg.cols), c = m % cfg.cols;
      moves.push({ idx: m, threat: threat[m], dist: Math.abs(r - midR) + Math.abs(c - midC) });
    }
    moves.sort(function (a, b) { return b.threat - a.threat || a.dist - b.dist || a.idx - b.idx; });
    if (limit && moves.length > limit) moves.length = limit;
    return moves.map(function (item) { return item.idx; });
  }

  // Changed: add a small bonus for intersections shared by multiple open lines.
  function scorePosition(board, lines, w) {
    var score = 0;
    var aiLines = [], oppLines = [];
    for (var i = 0; i < board.length; i++) { aiLines.push(0); oppLines.push(0); }

    for (var j = 0; j < lines.length; j++) {
      var l = lines[j], a = 0, o = 0;
      for (var k = 0; k < l.length; k++) {
        var v = board[l[k]];
        if (v === 2) a++;
        else if (v === 1) o++;
      }
      if (o === 0 && a > 0) {
        score += w[a];
        for (var m = 0; m < l.length; m++) aiLines[l[m]]++;
      } else if (a === 0 && o > 0) {
        score -= w[o];
        for (var n = 0; n < l.length; n++) oppLines[l[n]]++;
      }
    }

    for (var p = 0; p < board.length; p++) {
      if (aiLines[p] > 1) score += (aiLines[p] - 1) * 2;
      if (oppLines[p] > 1) score -= (oppLines[p] - 1) * 2;
    }
    return score;
  }

  function minimax(board, cfg, setup, depth, alpha, beta, isMax) {
    if (depth <= 0 || isFull(board)) return scorePosition(board, setup.lines, setup.w);
    var moves = orderCandidateMoves(board, cfg, cfg.cand);
    if (!moves.length) return scorePosition(board, setup.lines, setup.w);
    var i, idx, val;
    if (isMax) {
      var bestMax = -BIG;
      for (i = 0; i < moves.length; i++) {
        idx = moves[i];
        board[idx] = 2;
        val = minimax(board, cfg, setup, depth - 1, alpha, beta, false);
        board[idx] = 0;
        if (val > bestMax) bestMax = val;
        if (bestMax > alpha) alpha = bestMax;
        if (beta <= alpha) break;
      }
      return bestMax;
    }
    var bestMin = BIG;
    for (i = 0; i < moves.length; i++) {
      idx = moves[i];
      board[idx] = 1;
      val = minimax(board, cfg, setup, depth - 1, alpha, beta, true);
      board[idx] = 0;
      if (val < bestMin) bestMin = val;
      if (bestMin < beta) beta = bestMin;
      if (beta <= alpha) break;
    }
    return bestMin;
  }

  function chooseSearchMove(board, cfg, setup, rand) {
    var all = validMoves(board);
    if (!all.length) return -1;
    if (cfg.blunder && randInt(rand, 0, 99) < cfg.blunder) {
      return all[randInt(rand, 0, all.length - 1)];
    }
    var moves = orderCandidateMoves(board, cfg, 0);
    var bestScore = -BIG, bestMoves = [];
    for (var i = 0; i < moves.length; i++) {
      var idx = moves[i];
      board[idx] = 2;
      var score = minimax(board, cfg, setup, cfg.depth - 1, -BIG, BIG, false);
      board[idx] = 0;
      if (score > bestScore) { bestScore = score; bestMoves = [idx]; }
      else if (score === bestScore) bestMoves.push(idx);
    }
    return bestMoves.length ? bestMoves[randInt(rand, 0, bestMoves.length - 1)] : moves[0];
  }

  function firstWinner(b, lines) {
    for (var i = 0; i < lines.length; i++) {
      var l = lines[i], first = b[l[0]];
      if (!first) continue;
      var ok = true;
      for (var k = 1; k < l.length; k++) if (b[l[k]] !== first) { ok = false; break; }
      if (ok) return first;
    }
    return 0;
  }

  function findImmediateMove(b, lines, who) {
    var moves = validMoves(b);
    for (var i = 0; i < moves.length; i++) {
      var idx = moves[i];
      b[idx] = who;
      var won = firstWinner(b, lines) === who;
      b[idx] = 0;
      if (won) return idx;
    }
    return -1;
  }

  function roundOutcome(b, cfg, lines) {
    if (cfg.mode === "first") {
      var fw = firstWinner(b, lines);
      if (fw > 0) return { done: true, winner: fw, p1Lines: fw === 1 ? 1 : 0, p2Lines: fw === 2 ? 1 : 0 };
      if (isFull(b)) return { done: true, winner: 0, p1Lines: 0, p2Lines: 0 };
      return { done: false, winner: 0, p1Lines: 0, p2Lines: 0 };
    }
    if (!isFull(b)) return { done: false, winner: 0, p1Lines: 0, p2Lines: 0 };
    var p1 = countRuns(b, lines, 1), p2 = countRuns(b, lines, 2);
    return { done: true, winner: p1 > p2 ? 1 : (p2 > p1 ? 2 : 0), p1Lines: p1, p2Lines: p2 };
  }

  function chooseAiMove(board, cfg, setup, rand) {
    var moves = validMoves(board);
    if (!moves.length) return -1;
    if (cfg.mode === "first") {
      var winMove = findImmediateMove(board.slice(), setup.lines, 2);
      var blockMove = findImmediateMove(board.slice(), setup.lines, 1);
      if (winMove >= 0 && randInt(rand, 0, 99) < 70) return winMove;
      if (blockMove >= 0 && randInt(rand, 0, 99) < 35) return blockMove;
      return moves[randInt(rand, 0, moves.length - 1)];
    }
    return chooseSearchMove(board.slice(), cfg, setup, rand);
  }

  function perimeterPoint(rect, dist) {
    var pad = 6, x = rect.x - pad, y = rect.y - pad;
    var w = rect.w + pad * 2, h = rect.h + pad * 2;
    var perim = (w + h) * 2;
    var d = ((dist % perim) + perim) % perim;
    if (d < w) return { x: x + d, y: y };
    d -= w;
    if (d < h) return { x: x + w, y: y + d };
    d -= h;
    if (d < w) return { x: x + w - d, y: y + h };
    d -= w;
    return { x: x, y: y + h - d };
  }

  function playKitCue(s, cue) {
    if (typeof kit.sfx !== "function") return;
    kit.sfx(s, cue);
  }

  function emitCue(s, cue) {
    s.cue = cue;
    s.cueSeq = (s.cueSeq || 0) + 1;
    playKitCue(s, cue);
  }

  function freshRound(s) {
    var cfg = cfgFor(s.level);
    var total = cfg.cols * cfg.rows;
    s.board = [];
    s.shown = [];
    for (var i = 0; i < total; i++) { s.board.push(0); s.shown.push(0); }
    s.hl = [];
    s.turn = 1;
    s.wait = 0;
    s.phase = "play";
    s.bannerTitle = "";
    s.bannerSub = "";
    s.bannerDetail = "";
    s.roundWinner = 0;
    s.endGame = false;
    s.cleared = false;
    s.cue = null;
    s.inputLock = 4;
    s.pick = Math.floor(total / 2);
    s.status = "Your turn";
  }

  // Changed: mark each newly placed tile as visible for cfg.showTicks frames.
  function placeMark(s, idx, who, cfg) {
    var b = s.board.slice();
    var sh = s.shown.slice();
    b[idx] = who;
    sh[idx] = cfg.showTicks;
    s.board = b;
    s.shown = sh;
  }

  // Changed: decrement per-tile visibility timers each frame so marks fade to "?".
  function fadeMarks(s) {
    var sh = s.shown.slice();
    for (var i = 0; i < sh.length; i++) if (sh[i] > 0) sh[i]--;
    s.shown = sh;
  }

  function keyHit(input, name) {
    var h = input && input.hit;
    return !!(h && h[name]);
  }

  function pointerHit(input) {
    var p = input && input.pointer;
    return !!(p && p.hit && typeof p.x === "number" && typeof p.y === "number");
  }

  function inBox(x, y, r) {
    return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
  }

  function tallyText(cfg, outcome, fallback) {
    if (cfg.mode === "majority") return "Lines: You " + outcome.p1Lines + " - Kit " + outcome.p2Lines + " (outlined)";
    return fallback;
  }

  function finishRoundIfOver(s, cfg, lines) {
    var outcome = roundOutcome(s.board, cfg, lines);
    if (!outcome.done) return false;

    var who = outcome.winner;
    s.phase = "round_over";
    s.roundWinner = who;
    s.endGame = false;
    s.cleared = false;
    s.inputLock = 10;
    // Changed: compute highlighted scoring lines for the round-over board view.
    s.hl = markRuns(s.board, lines);

    if (who === 1) {
      var pts = Math.round(100 * cfg.mult);
      s.score += pts;
      s.wins++;
      if (s.level >= 3) {
        s.endGame = true;
        s.cleared = true;
        // Changed: use valid kit SFX cue ("win").
        emitCue(s, "win");
        s.bannerTitle = "ALL 3 LEVELS CLEARED!";
        s.bannerSub = "Final score: " + s.score;
        s.bannerDetail = tallyText(cfg, outcome, "You beat all three levels");
      } else {
        // Changed: use valid kit SFX cue ("coin").
        emitCue(s, "coin");
        s.bannerTitle = "YOU WIN! LEVEL UP";
        s.bannerSub = "+" + pts + " pts | Score: " + s.score;
        s.bannerDetail = tallyText(cfg, outcome, "Next: Level " + (s.level + 1));
      }
    } else if (who === 2) {
      // Changed: renamed from lives to hearts to avoid the empty 0x0 .g-life HUD slot.
      s.hearts--;
      s.aiWins++;
      if (s.hearts <= 0) {
        s.hearts = 0;
        s.endGame = true;
        // Changed: use valid kit SFX cue ("lose").
        emitCue(s, "lose");
        s.bannerTitle = "OUT OF LIVES!";
        s.bannerSub = "Final score: " + s.score;
        s.bannerDetail = tallyText(cfg, outcome, "Kit won the round");
      } else {
        // Changed: use valid kit SFX cue ("hit").
        emitCue(s, "hit");
        s.bannerTitle = "KIT WINS";
        s.bannerSub = "Lives left: " + s.hearts + "/3 | Score: " + s.score;
        s.bannerDetail = tallyText(cfg, outcome, "Ready for next round");
      }
    } else {
      var drawPts = Math.round(25 * cfg.mult);
      s.score += drawPts;
      // Changed: use valid kit SFX cue ("tick").
      emitCue(s, "tick");
      s.bannerTitle = "DRAW";
      s.bannerSub = "+" + drawPts + " pts | Score: " + s.score;
      s.bannerDetail = tallyText(cfg, outcome, "Replay round");
    }
    s.status = s.bannerTitle;
    return true;
  }

  return {
    width: W,
    height: H,
    controls: ["left", "up", "down", "right", "a"],
    action: "Place",
    // Changed: explain the memory mechanic ("marks turn into ?") in help.
    help: "Tic-tac-toe from memory: marks turn into ?, so remember which are yours. Tap a tile, or use arrows then Place. L1: first 3 in a row. L2/L3: most runs when the board fills. 3 lives.",
    pointer: true,
    start: function (rand, saved) {
      var s = {
        score: 0,
        over: false,
        won: false,
        hearts: 3,
        level: 1,
        wins: 0,
        aiWins: 0,
        tick: 0,
        cue: null,
        cueSeq: 0,
        endGame: false,
        cleared: false
      };
      freshRound(s);
      return s;
    },
    step: function (s, input, rand) {
      s.tick++;
      if (kit.fx && kit.fx.step) kit.fx.step(s);
      if (s.over) return s;
      if (s.phase === "play") fadeMarks(s);
      if (s.inputLock > 0) { s.inputLock--; return s; }

      var cfg = cfgFor(s.level);
      var setup = setupFor(s.level);
      var boxes = setup.boxes;
      var lines = setup.lines;

      if (s.phase === "round_over") {
        // Changed: use edge-triggered input.hit.a and pointer.hit so holding Space/click does not skip the banner.
        var next = keyHit(input, "a");
        if (!next && pointerHit(input)) next = inBox(input.pointer.x, input.pointer.y, NEXT_BOX);
        if (next) {
          if (s.endGame) {
            // Changed: finalize s.won and s.over so the card's end screen and Best update trigger.
            s.won = s.cleared;
            s.over = true;
            return s;
          }
          if (s.roundWinner === 1 && s.level < 3) s.level++;
          freshRound(s);
        }
        return s;
      }

      if (s.turn === 2) {
        s.wait--;
        if (s.wait > 0) return s;
        var move = chooseAiMove(s.board, cfg, setup, rand);
        if (move >= 0 && !s.board[move]) {
          placeMark(s, move, 2, cfg);
          playKitCue(s, "tick");
        }
        if (!finishRoundIfOver(s, cfg, lines)) {
          s.turn = 1;
          s.status = "Your turn";
        }
        return s;
      }

      // Changed: use edge-triggered keyHit (input.hit.*) to prevent arrow-key overshoot.
      var total = cfg.cols * cfg.rows;
      if (keyHit(input, "left") && s.pick % cfg.cols > 0) s.pick--;
      if (keyHit(input, "right") && s.pick % cfg.cols < cfg.cols - 1) s.pick++;
      if (keyHit(input, "up") && s.pick >= cfg.cols) s.pick -= cfg.cols;
      if (keyHit(input, "down") && s.pick + cfg.cols < total) s.pick += cfg.cols;

      var at = -1;
      if (pointerHit(input)) {
        var px = input.pointer.x, py = input.pointer.y;
        for (var bi = 0; bi < boxes.length; bi++) {
          if (inBox(px, py, boxes[bi])) {
            at = bi;
            s.pick = bi;
            break;
          }
        }
      } else if (keyHit(input, "a")) {
        at = s.pick;
      }

      if (at >= 0 && at < total && !s.board[at]) {
        placeMark(s, at, 1, cfg);
        playKitCue(s, "blip");
        if (!finishRoundIfOver(s, cfg, lines)) {
          s.turn = 2;
          s.wait = 30 - s.level * 4;
          s.status = cfg.aiName + " AI thinking...";
        }
      }
      return s;
    },
    draw: function (s) {
      var cfg = cfgFor(s.level);
      var boxes = setupFor(s.level).boxes;
      var isOver = s.phase === "round_over";
      var out = [S.rect(0, 0, W, H, PAL.bg)];

      // Changed: draw remaining lives inside the canvas as 3 dots using s.hearts.
      for (var li = 0; li < 3; li++) {
        out.push(S.circle(W / 2 - 18 + li * 18, 8, 4.5, li < s.hearts ? PAL.p1 : PAL.panelAlt));
      }

      if (isOver && s.roundWinner === 1) {
        for (var c = 0; c < CONFETTI.length; c++) {
          var p = CONFETTI[c];
          var fy = (p.y + s.tick * p.dy) % (H - 36);
          var fx = p.x + ((s.tick * p.dx) % 8) - 4;
          out.push(S.rect(fx, fy, p.w, p.h, p.c));
        }
      }

      var pulse = Math.floor(s.tick / 40) % 2;
      var auraPad = 5 + pulse * 2;
      out.push(
        S.rect(BOARD_RECT.x - auraPad, BOARD_RECT.y - auraPad, BOARD_RECT.w + auraPad * 2, BOARD_RECT.h + auraPad * 2, PAL.panelAlt),
        S.rect(BOARD_RECT.x - 3, BOARD_RECT.y - 3, BOARD_RECT.w + 6, BOARD_RECT.h + 6, PAL.border),
        S.rect(BOARD_RECT.x, BOARD_RECT.y, BOARD_RECT.w, BOARD_RECT.h, PAL.bg)
      );

      var bulbCount = 24, pad = 6;
      var perim = ((BOARD_RECT.w + pad * 2) + (BOARD_RECT.h + pad * 2)) * 2;
      var phase = Math.floor(s.tick / 30);
      for (var o = 0; o < bulbCount; o++) {
        var dist = s.tick + (o * perim) / bulbCount;
        var pt = perimeterPoint(BOARD_RECT, dist);
        var lit = ((o + phase) % 3) === 0;
        var col = lit ? (o % 2 === 0 ? PAL.accent : PAL.p1) : PAL.panelAlt;
        out.push(S.circle(pt.x, pt.y, lit ? 3.5 : 2.3, col));
      }

      for (var i = 0; i < boxes.length; i++) {
        var b = boxes[i];
        // Changed: reveal the full board and outline scoring lines on round_over.
        var hl = isOver ? (s.hl[i] || 0) : 0;
        var isPick = (s.phase === "play" && s.turn === 1 && s.pick === i);
        var tileCol = hl === 1 ? PAL.tint1 : (hl === 2 ? PAL.tint2 : (hl === 3 ? PAL.tintBoth : (isPick ? PAL.tileHi : PAL.tile)));
        if (hl) {
          out.push(S.rect(b.x - 2, b.y - 2, b.w + 4, b.h + 4, hl === 1 ? PAL.p1 : (hl === 2 ? PAL.p2 : PAL.accent)));
        }
        out.push(S.rect(b.x, b.y, b.w, b.h, tileCol));
        if (isPick) out.push(S.rect(b.x, b.y, b.w, 2, PAL.accent));

        var v = s.board[i];
        if (!v) continue;
        var mx = b.x + b.w / 2, my = b.y + b.h / 2;
        var r = Math.max(4, Math.min(b.w, b.h) * 0.28);
        var visible = isOver || s.shown[i] > 0;

        if (!visible) {
          out.push(S.text(mx, my + 4, "?", PAL.accent, r > 10 ? 14 : 10));
        } else if (v === 1) {
          out.push(S.circle(mx, my, r, PAL.p1), S.circle(mx, my, r * 0.48, tileCol));
        } else {
          out.push(
            S.line(mx - r * 0.75, my - r * 0.75, mx + r * 0.75, my + r * 0.75, PAL.p2, 3),
            S.line(mx + r * 0.75, my - r * 0.75, mx - r * 0.75, my + r * 0.75, PAL.p2, 3)
          );
        }
      }

      // Changed: keep result banner and Next/Finish button below the board so the revealed board stays unobstructed.
      if (isOver) {
        var nextLabel = s.endGame ? "Finish" : (s.roundWinner === 1 && s.level < 3 ? "Level Up" : "Next Round");
        out.push(
          S.text(W / 2, 304, s.bannerTitle, PAL.text, 13),
          S.text(W / 2, 320, s.bannerSub, PAL.accent, 10),
          S.text(W / 2, 334, s.bannerDetail, PAL.muted, 10),
          S.rect(NEXT_BOX.x, NEXT_BOX.y, NEXT_BOX.w, NEXT_BOX.h, PAL.p1),
          S.text(NEXT_BOX.x + NEXT_BOX.w / 2, NEXT_BOX.y + 24, nextLabel, PAL.bg, 11)
        );
      } else {
        out.push(
          S.text(W / 2, 304, "Level " + s.level + "/3 - " + cfg.aiName + " AI (" + cfg.label + ")", PAL.text, 11),
          S.text(W / 2, 320, "Marks turn into ? - remember yours!", PAL.accent, 10),
          S.text(W / 2, 334, "Tap a tile, or arrows + Place", PAL.muted, 10)
        );
      }

      if (kit.fx && kit.fx.draw) return kit.fx.draw(s, out);
      return out;
    }
  };
}
