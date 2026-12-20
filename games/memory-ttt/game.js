function game(ctx) {
  var kit = ctx.kit, S = kit.shape;
  var W = 360, H = 400;
  var BIG = 1000000;
  var PAL = {
    bg: "#0e1528",
    panel: "#182442",
    panelAlt: "#263561",
    border: "#8bb8e8",
    text: "#f9f1e8",
    muted: "#b8c7e0",
    p1: "#e85d9f",
    p2: "#9b87f5",
    accent: "#ffe1c5",
    tile: "#141f3a",
    tileHi: "#22325c"
  };

  var LEVEL_CFG = [
    { level: 1, cols: 3, rows: 3, winLen: 3, mode: "first", aiName: "Easy", peekTicks: 28, mult: 1.0, label: "L1 3x3" },
    { level: 2, cols: 3, rows: 6, winLen: 3, mode: "majority", aiName: "Medium", peekTicks: 18, mult: 1.5, label: "L2 3x6" },
    { level: 3, cols: 3, rows: 9, winLen: 4, mode: "majority", aiName: "Hard", peekTicks: 10, mult: 2.0, label: "L3 3x9" }
  ];

  var BOARD_RECT = { x: 46, y: 84, w: 268, h: 228 };
  var SHOW_BOARD_BOX = { x: 44, y: 342, w: 128, h: 40 };
  var NEXT_BOX = { x: 188, y: 342, w: 128, h: 40 };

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

  function setupFor(level) {
    var cfg = cfgFor(level);
    if (!cache[cfg.level]) {
      cache[cfg.level] = {
        boxes: makeBoxes(cfg),
        lines: buildLines(cfg.cols, cfg.rows, cfg.winLen)
      };
    }
    return cache[cfg.level];
  }

  function countRunsInBoard(board, cols, rows, winLen, symbol) {
    var count = 0;
    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        if (board[r * cols + c] !== symbol) continue;
        if (c + winLen - 1 < cols) {
          var okH = true;
          for (var k = 1; k < winLen; k++) if (board[r * cols + (c + k)] !== symbol) { okH = false; break; }
          if (okH) count++;
        }
        if (r + winLen - 1 < rows) {
          var okV = true;
          for (var k2 = 1; k2 < winLen; k2++) if (board[(r + k2) * cols + c] !== symbol) { okV = false; break; }
          if (okV) count++;
        }
        if (r + winLen - 1 < rows && c + winLen - 1 < cols) {
          var okD1 = true;
          for (var k3 = 1; k3 < winLen; k3++) if (board[(r + k3) * cols + (c + k3)] !== symbol) { okD1 = false; break; }
          if (okD1) count++;
        }
        if (r + winLen - 1 < rows && c - (winLen - 1) >= 0) {
          var okD2 = true;
          for (var k4 = 1; k4 < winLen; k4++) if (board[(r + k4) * cols + (c - k4)] !== symbol) { okD2 = false; break; }
          if (okD2) count++;
        }
      }
    }
    return count;
  }

  function countFilledMoves(board) {
    var n = 0;
    for (var i = 0; i < board.length; i++) if (board[i] !== 0) n++;
    return n;
  }

  function evaluateFiveByFiveStyle(board, cfg, aiSym) {
    var oppSym = aiSym === 2 ? 1 : 2;
    var score = (countRunsInBoard(board, cfg.cols, cfg.rows, cfg.winLen, aiSym) - countRunsInBoard(board, cfg.cols, cfg.rows, cfg.winLen, oppSym)) * 10;
    var midR = Math.floor(cfg.rows / 2), midC = Math.floor(cfg.cols / 2);
    var centerCell = board[midR * cfg.cols + midC];
    if (centerCell === aiSym) score += 2;
    else if (centerCell === oppSym) score -= 2;
    return score;
  }

  function orderCandidateMoves(board, cfg, limit) {
    var moves = [], midR = Math.floor(cfg.rows / 2), midC = Math.floor(cfg.cols / 2);
    for (var i = 0; i < board.length; i++) {
      if (board[i] !== 0) continue;
      var r = Math.floor(i / cfg.cols), c = i % cfg.cols;
      moves.push({ idx: i, dist: Math.abs(r - midR) + Math.abs(c - midC) });
    }
    moves.sort(function (a, b) { return a.dist - b.dist || a.idx - b.idx; });
    if (limit && moves.length > limit) moves.length = limit;
    return moves.map(function (m) { return m.idx; });
  }

  function minimaxFiveByFive(board, cfg, depth, alpha, beta, isMax, aiSym) {
    var oppSym = aiSym === 2 ? 1 : 2;
    if (depth <= 0 || countFilledMoves(board) >= board.length) return evaluateFiveByFiveStyle(board, cfg, aiSym);
    var moves = orderCandidateMoves(board, cfg, cfg.level === 2 ? 10 : 8);
    if (!moves.length) return evaluateFiveByFiveStyle(board, cfg, aiSym);
    if (isMax) {
      var bestMax = -BIG;
      for (var i = 0; i < moves.length; i++) {
        var idx = moves[i];
        board[idx] = aiSym;
        var val = minimaxFiveByFive(board, cfg, depth - 1, alpha, beta, false, aiSym);
        board[idx] = 0;
        if (val > bestMax) bestMax = val;
        if (bestMax > alpha) alpha = bestMax;
        if (beta <= alpha) break;
      }
      return bestMax;
    }
    var bestMin = BIG;
    for (var j = 0; j < moves.length; j++) {
      var idx2 = moves[j];
      board[idx2] = oppSym;
      var val2 = minimaxFiveByFive(board, cfg, depth - 1, alpha, beta, true, aiSym);
      board[idx2] = 0;
      if (val2 < bestMin) bestMin = val2;
      if (bestMin < beta) beta = bestMin;
      if (beta <= alpha) break;
    }
    return bestMin;
  }

  function chooseLevel2Or3Move(board, cfg, rand) {
    var aiSym = 2;
    var moves = orderCandidateMoves(board, cfg, cfg.level === 2 ? 12 : 9);
    if (!moves.length) return -1;
    var filled = countFilledMoves(board);
    var searchDepth = cfg.level === 2 ? (filled < 10 ? 2 : 3) : (filled < 16 ? 2 : 3);
    var bestScore = -BIG, bestMoves = [];
    for (var i = 0; i < moves.length; i++) {
      var idx = moves[i];
      board[idx] = aiSym;
      var score = minimaxFiveByFive(board, cfg, searchDepth - 1, -BIG, BIG, false, aiSym);
      board[idx] = 0;
      if (score > bestScore) { bestScore = score; bestMoves = [idx]; }
      else if (score === bestScore) bestMoves.push(idx);
    }
    return bestMoves.length ? bestMoves[randInt(rand, 0, bestMoves.length - 1)] : moves[0];
  }

  function resolveLevel2Or3Outcome(board, cfg) {
    if (countFilledMoves(board) < board.length) return { done: false, winner: 0, p1Lines: 0, p2Lines: 0 };
    var p1Runs = countRunsInBoard(board, cfg.cols, cfg.rows, cfg.winLen, 1);
    var p2Runs = countRunsInBoard(board, cfg.cols, cfg.rows, cfg.winLen, 2);
    return { done: true, winner: p1Runs > p2Runs ? 1 : (p2Runs > p1Runs ? 2 : 0), p1Lines: p1Runs, p2Lines: p2Runs };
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

  function isFull(b) {
    for (var i = 0; i < b.length; i++) if (!b[i]) return false;
    return true;
  }

  function validMoves(b) {
    var out = [];
    for (var i = 0; i < b.length; i++) if (!b[i]) out.push(i);
    return out;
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

  function evaluateRoundOutcome(b, cfg, lines) {
    if (cfg.mode === "first") {
      var fw = firstWinner(b, lines);
      if (fw > 0) return { done: true, winner: fw, p1Lines: fw === 1 ? 1 : 0, p2Lines: fw === 2 ? 1 : 0 };
      if (isFull(b)) return { done: true, winner: 0, p1Lines: 0, p2Lines: 0 };
      return { done: false, winner: 0, p1Lines: 0, p2Lines: 0 };
    }
    return resolveLevel2Or3Outcome(b, cfg);
  }

  function chooseAiMove(board, cfg, lines, rand) {
    var moves = validMoves(board);
    if (!moves.length) return -1;
    if (cfg.mode === "first") {
      var winMove = findImmediateMove(board.slice(), lines, 2);
      var blockMove = findImmediateMove(board.slice(), lines, 1);
      if (winMove >= 0 && randInt(rand, 0, 99) < 70) return winMove;
      if (blockMove >= 0 && randInt(rand, 0, 99) < 35) return blockMove;
      return moves[randInt(rand, 0, moves.length - 1)];
    }
    return chooseLevel2Or3Move(board.slice(), cfg, rand);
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

  function playKitCue(s, cue, pitch) {
    if (typeof kit.sfx !== "function") return;
    if (pitch !== undefined) kit.sfx(s, cue, { pitch: pitch });
    else kit.sfx(s, cue);
  }

  function emitCue(s, cue, pitch) {
    s.cue = cue;
    s.cueSeq = (s.cueSeq || 0) + 1;
    playKitCue(s, cue, pitch);
  }

  function syncHudState(s) {
    s.bestScore = s.best;
    s.livesLeft = s.lives;
    s.hud = { lives: s.lives, best: s.best, score: s.score, level: s.level };
    s.save = { best: s.best, bestScore: s.best };
  }

  function freshRound(s) {
    var cfg = cfgFor(s.level);
    var total = cfg.cols * cfg.rows;
    s.board = [];
    for (var i = 0; i < total; i++) s.board.push(0);
    s.turn = 1;
    s.wait = 0;
    s.phase = "play";
    s.peekTicks = cfg.peekTicks;
    s.showBoard = false;
    s.bannerTitle = "";
    s.bannerSub = "";
    s.bannerDetail = "";
    s.roundWinner = 0;
    s.cycleComplete = false;
    s.outOfLives = false;
    s.cue = null;
    s.inputLock = 4;
    s.pick = Math.floor(total / 2);
    s.status = "Your turn (Peek!)";
    syncHudState(s);
  }

  function pointerClick(input) {
    var p = input && input.pointer;
    if (!p) return false;
    return !!(input.tap || p.pressed || p.down || p.click || p.justPressed || p.type === "down" || p.type === "click");
  }

  function keyPress(input) {
    return !!(input && (input.a || input.action));
  }

  function hitBox(input, r) {
    if (!pointerClick(input)) return false;
    var px = input.pointer.x, py = input.pointer.y;
    if (typeof px !== "number" || typeof py !== "number") return false;
    return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
  }

  function finishRoundIfOver(s, cfg, lines) {
    var outcome = evaluateRoundOutcome(s.board, cfg, lines);
    if (!outcome.done) return false;

    var who = outcome.winner;
    s.phase = "round_over";
    s.showBoard = false;
    s.roundWinner = who;
    s.cycleComplete = false;
    s.outOfLives = false;
    s.inputLock = 8;

    if (who === 1) {
      var pts = Math.round(100 * cfg.mult);
      s.score += pts;
      s.wins++;
      if (s.level >= 3) {
        s.cycleComplete = true;
        if (s.score > s.best) s.best = s.score;
        emitCue(s, "cycle_clear", 1.25);
        s.bannerTitle = "ALL 3 LEVELS CLEARED!";
        s.bannerSub = "Best updated: " + s.best + " | Score: " + s.score;
        s.bannerDetail = "Restarting from Level 1 next";
      } else {
        emitCue(s, "win", 1.1);
        s.bannerTitle = "YOU WIN! LEVEL UP";
        s.bannerSub = "+" + pts + " pts | Score: " + s.score;
        s.bannerDetail = cfg.mode === "majority" ? "Lines: You " + outcome.p1Lines + " - Kit " + outcome.p2Lines : "Next: Level " + (s.level + 1);
      }
    } else if (who === 2) {
      s.lives--;
      s.aiWins++;
      if (s.lives <= 0) {
        s.lives = 0;
        s.outOfLives = true;
        emitCue(s, "out_of_lives", 0.7);
        s.bannerTitle = "OUT OF LIVES!";
        s.bannerSub = "All 3 lives lost | Score: " + s.score;
        s.bannerDetail = "Returning to Level 1";
      } else {
        emitCue(s, "lose", 0.85);
        s.bannerTitle = "KIT WINS";
        s.bannerSub = "Lives left: " + s.lives + "/3 | Score: " + s.score;
        s.bannerDetail = cfg.mode === "majority" ? "Lines: You " + outcome.p1Lines + " - Kit " + outcome.p2Lines : "Ready for next round";
      }
    } else {
      var drawPts = Math.round(25 * cfg.mult);
      s.score += drawPts;
      emitCue(s, "draw", 1.0);
      s.bannerTitle = "DRAW";
      s.bannerSub = "+" + drawPts + " pts | Score: " + s.score;
      s.bannerDetail = cfg.mode === "majority" ? "Tied lines: " + outcome.p1Lines + " - " + outcome.p2Lines : "Replay round";
    }
    syncHudState(s);
    s.status = s.bannerTitle;
    return true;
  }

  return {
    width: W,
    height: H,
    controls: ["left", "up", "down", "right", "a"],
    action: "Place",
    help: "Tap or click a tile, or use the arrows then Place. L1: first 3 in a row. L2/L3: most runs when the board fills. 3 lives; best score updates when you clear all 3 levels.",
    pointer: true,
    start: function (rand, saved) {
      var best = saved && typeof saved === "object" ? Math.floor(Number(saved.best || saved.bestScore)) : 0;
      var safeBest = best > 0 && best < 10000000 ? best : 0;
      var s = {
        score: 0,
        best: safeBest,
        bestScore: safeBest,
        livesLeft: 3,
        hud: { lives: 3, best: safeBest, score: 0, level: 1 },
        over: false,
        won: false,
        lives: 3,
        level: 1,
        wins: 0,
        aiWins: 0,
        tick: 0,
        cue: null,
        cueSeq: 0,
        cycleComplete: false,
        outOfLives: false,
        save: { best: safeBest, bestScore: safeBest }
      };
      freshRound(s);
      return s;
    },
    step: function (s, input, rand) {
      s.tick++;
      if (kit.fx && kit.fx.step) kit.fx.step(s);
      if (s.inputLock > 0) { s.inputLock--; return s; }

      var cfg = cfgFor(s.level);
      var setup = setupFor(s.level);
      var boxes = setup.boxes;
      var lines = setup.lines;

      if (s.peekTicks > 0 && s.phase === "play") {
        s.peekTicks--;
        if (s.peekTicks === 0 && s.turn === 1) s.status = "Your turn";
      }

      if (s.phase === "round_over") {
        if (hitBox(input, SHOW_BOARD_BOX)) {
          s.showBoard = !s.showBoard;
          s.inputLock = 6;
          return s;
        }
        var clickedNext = hitBox(input, NEXT_BOX);
        var pressedKey = !pointerClick(input) && keyPress(input);
        if (clickedNext || pressedKey) {
          if (s.outOfLives || s.cycleComplete) {
            s.lives = 3;
            s.level = 1;
            s.score = 0;
            s.wins = 0;
            s.aiWins = 0;
            syncHudState(s);
          } else if (s.roundWinner === 1 && s.level < 3) {
            s.level++;
          }
          freshRound(s);
        }
        return s;
      }

      if (finishRoundIfOver(s, cfg, lines)) return s;

      if (s.turn === 2) {
        s.wait--;
        if (s.wait > 0) return s;
        var move = chooseAiMove(s.board, cfg, lines, rand);
        if (move >= 0 && !s.board[move]) {
          s.board = s.board.slice();
          s.board[move] = 2;
        }
        if (!finishRoundIfOver(s, cfg, lines)) {
          s.turn = 1;
          s.status = s.peekTicks > 0 ? "Your turn (Peek!)" : "Your turn";
        }
        return s;
      }

      var total = cfg.cols * cfg.rows;
      if (input) {
        if (input.left && s.pick % cfg.cols > 0) s.pick--;
        if (input.right && s.pick % cfg.cols < cfg.cols - 1) s.pick++;
        if (input.up && s.pick >= cfg.cols) s.pick -= cfg.cols;
        if (input.down && s.pick + cfg.cols < total) s.pick += cfg.cols;
      }

      var at = -1;
      if (pointerClick(input)) {
        var px = input.pointer.x, py = input.pointer.y;
        for (var bi = 0; bi < boxes.length; bi++) {
          var box = boxes[bi];
          if (px >= box.x && px <= box.x + box.w && py >= box.y && py <= box.y + box.h) {
            at = bi;
            s.pick = bi;
            break;
          }
        }
      } else if (keyPress(input)) {
        at = s.pick;
      }

      if (at >= 0 && at < total && !s.board[at]) {
        s.board = s.board.slice();
        s.board[at] = 1;
        playKitCue(s, "blip", 1.15);
        if (!finishRoundIfOver(s, cfg, lines)) {
          s.turn = 2;
          s.wait = 14 - s.level * 2;
          s.status = cfg.aiName + " AI thinking...";
        }
      }
      return s;
    },
    draw: function (s) {
      var cfg = cfgFor(s.level);
      var boxes = setupFor(s.level).boxes;
      var out = [S.rect(0, 0, W, H, PAL.bg)];

      if (s.phase === "round_over" && s.roundWinner === 1) {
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

      out.push(
        S.rect(14, 12, 102, 46, PAL.panel),
        S.text(65, 28, "Lives: " + s.lives + "/3", PAL.p1, 10),
        S.text(65, 45, "Best: " + s.best, PAL.accent, 10),

        S.rect(124, 12, 112, 46, PAL.panelAlt),
        S.text(180, 28, "Level " + s.level + "/3", PAL.text, 11),
        S.text(180, 45, cfg.aiName + " | " + cfg.label, PAL.muted, 9),

        S.rect(244, 12, 102, 46, PAL.panel),
        S.text(295, 28, "Score: " + s.score, PAL.text, 10),
        S.text(295, 45, "Wins: " + s.wins, PAL.muted, 10),

        S.text(W / 2, 71, s.status, PAL.text, 10)
      );

      var revealNow = (s.phase === "round_over") || (s.peekTicks > 0);
      for (var i = 0; i < boxes.length; i++) {
        var b = boxes[i];
        var isPick = (s.phase === "play" && s.turn === 1 && s.pick === i);
        out.push(S.rect(b.x, b.y, b.w, b.h, isPick ? PAL.tileHi : PAL.tile));
        if (isPick) out.push(S.rect(b.x, b.y, b.w, 2, PAL.accent));

        var v = s.board[i];
        if (!v) continue;
        var mx = b.x + b.w / 2, my = b.y + b.h / 2;
        var r = Math.max(4, Math.min(b.w, b.h) * 0.28);

        if (!revealNow) {
          out.push(S.text(mx, my + 4, "?", PAL.accent, r > 10 ? 14 : 10));
        } else if (v === 1) {
          out.push(S.circle(mx, my, r, PAL.p1), S.circle(mx, my, r * 0.48, PAL.tile));
        } else {
          out.push(
            S.line(mx - r * 0.75, my - r * 0.75, mx + r * 0.75, my + r * 0.75, PAL.p2, 3),
            S.line(mx + r * 0.75, my - r * 0.75, mx - r * 0.75, my + r * 0.75, PAL.p2, 3)
          );
        }
      }

      if (s.phase === "round_over") {
        if (!s.showBoard) {
          var cardColor = s.roundWinner === 1 ? PAL.p1 : (s.outOfLives ? "#6b234a" : PAL.panelAlt);
          out.push(
            S.rect(58, 134, 244, 122, PAL.border),
            S.rect(62, 138, 236, 114, PAL.panel),
            S.rect(62, 138, 236, 40, cardColor),
            S.text(W / 2, 163, s.bannerTitle, PAL.text, 13),
            S.text(W / 2, 202, s.bannerSub, PAL.accent, 11),
            S.text(W / 2, 228, s.bannerDetail, PAL.muted, 10)
          );
          out.push(S.text(W / 2, 330, "Tap Show Board to see the board", PAL.muted, 9));
        } else {
          out.push(S.text(W / 2, 330, s.bannerTitle + " - Board Revealed", PAL.accent, 10));
        }

        var showLabel = s.showBoard ? "Show Banner" : "Show Board";
        var nextLabel = s.outOfLives ? "Restart L1" : (s.cycleComplete ? "Play Again" : (s.roundWinner === 1 && s.level < 3 ? "Level Up" : "Next Round"));
        out.push(
          S.rect(SHOW_BOARD_BOX.x, SHOW_BOARD_BOX.y, SHOW_BOARD_BOX.w, SHOW_BOARD_BOX.h, PAL.panelAlt),
          S.text(SHOW_BOARD_BOX.x + SHOW_BOARD_BOX.w / 2, SHOW_BOARD_BOX.y + 24, showLabel, PAL.text, 10),
          S.rect(NEXT_BOX.x, NEXT_BOX.y, NEXT_BOX.w, NEXT_BOX.h, PAL.p1),
          S.text(NEXT_BOX.x + NEXT_BOX.w / 2, NEXT_BOX.y + 24, nextLabel, PAL.text, 10)
        );
      } else {
        out.push(S.text(W / 2, 358, "Tap a tile, or arrows + Place", PAL.muted, 10));
      }

      if (kit.fx && kit.fx.draw) return kit.fx.draw(s, out);
      return out;
    }
  };
}