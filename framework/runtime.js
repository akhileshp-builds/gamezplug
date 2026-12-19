// The game runtime: runs a game.js in a page. A game is `function game(ctx)` that returns its size, its controls and
// three pure functions, start(rand), step(state, input, rand) and draw(state) (framework/README.md). The runtime owns
// everything else: the frame loop (60 steps a second), the keyboard and the touch pad, the painting, and the reusable
// components around the board: score, best score, level, lives, timer, progress bar, status line, pause, restart and
// the way back to the directory, and the sound and screen shake a game asks for with kit.sfx and kit.fx. A game never
// touches the page, a timer, the clock or the network.
//
// Adapted from the BizPlug activities runtime (github.com/msg2ai/bizplug-plugins, activities/runtime.js, MIT), so a
// BizPlug game runs here unchanged.
//
//   GamesRuntime.instance(factory, mode)   the game's object, checked, or null
//   GamesRuntime.svg(shapes)               what draw returned, as SVG markup (pure: also runs in Node)
//   GamesRuntime.player(el, options)       a playable game in an element; returns { destroy, restart }
//                                         options.root: an element around the parts, when a layout moves them
(function (root) {
  "use strict";

  var kit = root.GamesKit;
  var TOKENS = { fg: 1, muted: 1, a1: 1, a2: 1, bg: 1, ink: 1, card: 1, card2: 1, line: 1 };
  var PAD = ["left", "up", "down", "right", "a"];
  var HEX = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
  var MAX_SHAPES = 4000;
  // A picture a game ships in images/: a data: address the checker and the card built from the image's own bytes.
  var PICTURE = /^data:image\/(png|webp|jpeg);base64,[A-Za-z0-9+\/=]+$/;
  // The letters a game with letters: true gets, and the on-screen keyboard for phones.
  var LETTER_ROWS = ["QWERTYUIOP", "ASDFGHJKL", "ZXCVBNM"];

  function h(s) {
    return String(s === undefined || s === null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function num(v) {
    var n = Number(v);
    return isFinite(n) ? Math.round(n * 100) / 100 : 0;
  }
  function colour(c) {
    c = String(c || "");
    if (TOKENS[c]) return "var(--" + c + ")";
    return HEX.test(c) ? c : "";
  }
  /** A seeded random number generator (mulberry32): the game's only randomness, so a run can be replayed. */
  function seeded(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** The game's object for this mode, with its size and controls cleaned, or null when it does not start. */
  function instance(factory, mode, data) {
    if (typeof factory !== "function") return null;
    try {
      var g = factory({ mode: mode === "light" ? "light" : "dark", kit: kit, data: typeof data === "string" ? data : "" });
      if (!g || typeof g.start !== "function" || typeof g.step !== "function" || typeof g.draw !== "function") return null;
      g.width = Math.min(480, Math.max(64, Number(g.width) || 240));
      g.height = Math.min(640, Math.max(64, Number(g.height) || 320));
      g.controls = (Array.isArray(g.controls) ? g.controls : PAD).filter(function (k) {
        return PAD.indexOf(k) >= 0;
      });
      g.action = String(g.action || "Action").slice(0, 12);
      g.help = String(g.help || "").slice(0, 300);
      g.pointer = g.pointer === true;
      g.letters = g.letters === true;
      // A game that takes letters gets a keyboard on screen for phones, unless it draws its own letters to tap.
      g.keyboard = g.letters && g.keyboard !== false;
      return g;
    } catch (e) {
      return null;
    }
  }

  var gradIds = 0;
  /** A colour with no opacity at all, for the far end of a glow. */
  function clearOf(f) {
    var m = /^#([0-9a-f]{3,8})$/i.exec(f);
    if (!m || m[1].length === 5 || m[1].length === 7) return "rgba(0,0,0,0)";
    var x = m[1].length <= 4 ? m[1].slice(0, 3).replace(/./g, "$&$&") : m[1].slice(0, 6);
    return "#" + x + "00";
  }
  function unit(v, dflt) {
    var n = Number(v);
    return isFinite(n) ? Math.min(1, Math.max(0, n)) : dflt;
  }
  /** The day number of a date on the player's own calendar: days since 1 January 2000 (kit.days). */
  function dayNumber(d) {
    return Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(2000, 0, 1)) / 86400000);
  }

  /** What draw(state) returned, as SVG markup: the first frame, the pictures and the checker. `pics`: the game's images. */
  function svg(list, pics) {
    var out = "";
    (Array.isArray(list) ? list : []).slice(0, MAX_SHAPES).forEach(function (c) {
      if (!Array.isArray(c)) return;
      var f;
      if (c[0] === "rect" && (f = colour(c[5]))) {
        out += '<rect x="' + num(c[1]) + '" y="' + num(c[2]) + '" width="' + Math.max(0, num(c[3])) + '" height="' + Math.max(0, num(c[4])) + '"' + (c[6] ? ' rx="' + num(c[6]) + '"' : "") + ' style="fill:' + f + '"/>';
      } else if (c[0] === "circle" && (f = colour(c[4]))) {
        out += '<circle cx="' + num(c[1]) + '" cy="' + num(c[2]) + '" r="' + Math.max(0, num(c[3])) + '" style="fill:' + f + '"/>';
      } else if (c[0] === "glow" && (f = colour(c[4]))) {
        var gid = "g-glow-" + ++gradIds;
        out += '<radialGradient id="' + gid + '"><stop offset="0" style="stop-color:' + f + '"/><stop offset="1" style="stop-color:' + f + ';stop-opacity:0"/></radialGradient><circle cx="' + num(c[1]) + '" cy="' + num(c[2]) + '" r="' + Math.max(0, num(c[3])) + '" style="fill:url(#' + gid + ");opacity:" + unit(c[5], 1) + '"/>';
      } else if (c[0] === "grad" && (f = colour(c[5])) && colour(c[6])) {
        var lid = "g-grad-" + ++gradIds;
        out += '<linearGradient id="' + lid + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:' + f + '"/><stop offset="1" style="stop-color:' + colour(c[6]) + '"/></linearGradient><rect x="' + num(c[1]) + '" y="' + num(c[2]) + '" width="' + Math.max(0, num(c[3])) + '" height="' + Math.max(0, num(c[4])) + '"' + (c[7] ? ' rx="' + num(c[7]) + '"' : "") + ' style="fill:url(#' + lid + ')"/>';
      } else if (c[0] === "image" && pics && Object.prototype.hasOwnProperty.call(pics, c[1]) && PICTURE.test(pics[c[1]]) && c.length < 11) {
        out += '<image href="' + pics[c[1]] + '" x="' + num(c[2]) + '" y="' + num(c[3]) + '" width="' + Math.max(0, num(c[4])) + '" height="' + Math.max(0, num(c[5])) + '" preserveAspectRatio="none"' + (unit(c[6], 1) < 1 ? ' opacity="' + unit(c[6], 1) + '"' : "") + "/>";
      } else if (c[0] === "poly" && (f = colour(c[1]))) {
        var pts = c.slice(2).map(num);
        if (pts.length < 6) return;
        var ps = [];
        for (var i = 0; i + 1 < pts.length; i += 2) ps.push(pts[i] + "," + pts[i + 1]);
        out += '<polygon points="' + ps.join(" ") + '" style="fill:' + f + '"/>';
      } else if (c[0] === "line" && (f = colour(c[5]))) {
        out += '<line x1="' + num(c[1]) + '" y1="' + num(c[2]) + '" x2="' + num(c[3]) + '" y2="' + num(c[4]) + '" style="stroke:' + f + ";stroke-width:" + Math.max(0.5, num(c[6]) || 1) + ';stroke-linecap:round"/>';
      } else if (c[0] === "text" && (f = colour(c[4]))) {
        var al = { left: "start", right: "end" }[c[6]] || "middle";
        out += '<text x="' + num(c[1]) + '" y="' + num(c[2]) + '" text-anchor="' + al + '" dominant-baseline="middle" style="fill:' + f + ";font:700 " + Math.max(4, num(c[5]) || 10) + 'px var(--game-font)">' + h(String(c[3]).slice(0, 60)) + "</text>";
      }
    });
    return out;
  }

  // ---- The reusable components around the board ----

  var ICON = {
    left: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M13 4v12L5 10z"/></svg>',
    right: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M7 4v12l8-6z"/></svg>',
    up: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 13h12L10 5z"/></svg>',
    down: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 7h12l-6 8z"/></svg>',
    play: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M6 4v12l10-6z"/></svg>',
    pause: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 4h3.5v12H5zM11.5 4H15v12h-3.5z"/></svg>',
    restart: '<svg viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 10a6 6 0 1 0 2-4.5"/><path d="M4 3v4h4"/></svg>',
    sound: '<svg viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8v4h3l4 3V5L6 8z"/><path d="M13 7.5a4 4 0 0 1 0 5M15.5 5a7.5 7.5 0 0 1 0 10"/></svg>',
    mute: '<svg viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8v4h3l4 3V5L6 8z"/><path d="M13.5 8l4 4M17.5 8l-4 4"/></svg>',
    back: '<svg viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4l-6 6 6 6"/></svg>',
    erase: '<svg viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 4h10v12H7l-5-6z"/><path d="M10 8l4 4M14 8l-4 4"/></svg>',
  };
  var PAD_NAME = { left: "Left", right: "Right", up: "Up", down: "Down" };

  /** The heads-up display: score, best and whichever of level, lives, timer and status the state has. */
  function hud(s, best) {
    s = s || {};
    var out = '<div class="g-stat"><span>Score</span><b>' + h(num(s.score)) + "</b></div>";
    if (s.level !== undefined) out += '<div class="g-stat"><span>Level</span><b>' + h(num(s.level)) + "</b></div>";
    if (s.lives !== undefined) {
      var n = Math.max(0, Math.min(9, Math.floor(num(s.lives))));
      out += '<div class="g-stat g-lives" aria-label="' + n + ' lives"><span>Lives</span><b>' + (n ? new Array(n + 1).join('<i class="g-life"></i>') : "0") + "</b></div>";
    }
    if (s.time !== undefined) {
      var t = Math.max(0, Math.floor(num(s.time)));
      out += '<div class="g-stat g-timer' + (t <= 5 ? " low" : "") + '"><span>Time</span><b>' + Math.floor(t / 60) + ":" + ("0" + (t % 60)).slice(-2) + "</b></div>";
    }
    out += '<div class="g-stat g-best"><span>Best</span><b>' + (best ? h(best) : "–") + "</b></div>";
    return out;
  }
  function progress(s) {
    var p = s && s.progress !== undefined ? Math.max(0, Math.min(1, num(s.progress))) : null;
    return p === null ? "" : '<div class="g-progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + Math.round(p * 100) + '"><i style="width:' + (p * 100).toFixed(1) + '%"></i></div>';
  }

  var KEYS = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down", a: "left", d: "right", w: "up", s: "down", A: "left", D: "right", W: "up", S: "down", " ": "a", Enter: "a", x: "a", X: "a", z: "a", Z: "a" };

  // ---- Sound: made in the browser from a few notes, so there are no files to load or check ----
  //
  // A note is [wave, from Hz, to Hz, starts at (s), lasts (s), loudness]. "noise" is filtered noise at that pitch.
  var NOTES = {
    blip: [["square", 520, 620, 0, 0.06, 0.25]],
    tick: [["square", 900, 900, 0, 0.025, 0.15]],
    coin: [["square", 988, 988, 0, 0.07, 0.22], ["square", 1319, 1319, 0.07, 0.16, 0.22]],
    jump: [["triangle", 260, 620, 0, 0.16, 0.5]],
    shoot: [["sawtooth", 880, 180, 0, 0.12, 0.2]],
    hit: [["noise", 900, 300, 0, 0.14, 0.5], ["square", 180, 70, 0, 0.16, 0.3]],
    boom: [["noise", 500, 60, 0, 0.45, 0.7], ["sine", 120, 40, 0, 0.4, 0.6]],
    power: [["square", 392, 392, 0, 0.08, 0.2], ["square", 523, 523, 0.07, 0.08, 0.2], ["square", 659, 659, 0.14, 0.08, 0.2], ["square", 784, 784, 0.21, 0.18, 0.2]],
    win: [["triangle", 523, 523, 0, 0.13, 0.45], ["triangle", 659, 659, 0.12, 0.13, 0.45], ["triangle", 784, 784, 0.24, 0.13, 0.45], ["triangle", 1047, 1047, 0.36, 0.4, 0.45]],
    lose: [["triangle", 392, 370, 0, 0.18, 0.45], ["triangle", 330, 311, 0.17, 0.18, 0.45], ["triangle", 262, 196, 0.34, 0.45, 0.45]],
  };
  // The drums of a tune (kit.music: kick, snare, hat). Not sounds a game can ask for by name.
  var DRUMS = {
    "-1": [["sine", 150, 45, 0, 0.14, 0.7]],
    "-2": [["noise", 2400, 900, 0, 0.11, 0.4], ["triangle", 220, 140, 0, 0.07, 0.25]],
    "-3": [["noise", 9000, 7000, 0, 0.04, 0.16]],
  };
  var SOUND_KEY = "gamezplug-sound";
  var audio = null; // { ctx, out, noise }: one for the page, made after the player's first press

  function soundPref() {
    try {
      return root.localStorage.getItem(SOUND_KEY) !== "off";
    } catch (e) {
      return true;
    }
  }
  function saveSoundPref(on) {
    try {
      root.localStorage.setItem(SOUND_KEY, on ? "on" : "off");
    } catch (e) {
      /* not kept in this frame */
    }
  }
  /** Starts the audio, from a press (browsers keep a page silent until one). */
  function wakeAudio() {
    var AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return;
    try {
      if (!audio) {
        var ctx = new AC();
        var out = ctx.createGain();
        out.gain.value = 0.35;
        out.connect(ctx.destination);
        var buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.5), ctx.sampleRate);
        var d = buf.getChannelData(0);
        var r = seeded(5);
        for (var i = 0; i < d.length; i++) d[i] = r() * 2 - 1;
        audio = { ctx: ctx, out: out, noise: buf };
      }
      if (audio.ctx.state === "suspended") {
        var p = audio.ctx.resume();
        if (p && p.catch) p.catch(function () {});
      }
    } catch (e) {
      audio = null;
    }
  }
  function playSound(name, pitch, at, drum) {
    var notes = drum ? DRUMS[drum] : Object.prototype.hasOwnProperty.call(NOTES, name) ? NOTES[name] : null;
    if (!audio || !notes || audio.ctx.state !== "running") return;
    pitch = Math.min(2, Math.max(0.5, Number(pitch) || 1));
    try {
      var ctx = audio.ctx;
      notes.forEach(function (n) {
        var t = (at || ctx.currentTime) + n[3];
        var src;
        var last;
        if (n[0] === "noise") {
          src = ctx.createBufferSource();
          src.buffer = audio.noise;
          last = ctx.createBiquadFilter();
          last.type = "lowpass";
          last.frequency.setValueAtTime(n[1] * pitch, t);
          last.frequency.exponentialRampToValueAtTime(Math.max(20, n[2] * pitch), t + n[4]);
          src.connect(last);
        } else {
          src = last = ctx.createOscillator();
          src.type = n[0];
          src.frequency.setValueAtTime(n[1] * pitch, t);
          src.frequency.exponentialRampToValueAtTime(Math.max(20, n[2] * pitch), t + n[4]);
        }
        var env = ctx.createGain();
        env.gain.setValueAtTime(0.0001, t);
        env.gain.exponentialRampToValueAtTime(n[5], t + 0.006);
        env.gain.exponentialRampToValueAtTime(0.0001, t + n[4]);
        last.connect(env);
        env.connect(audio.out);
        src.start(t);
        src.stop(t + n[4] + 0.02);
      });
    } catch (e) {
      /* a sound that cannot play is skipped */
    }
  }

  var TUNE_WAVES = { triangle: 1, square: 1, sawtooth: 1, sine: 1 };
  /** One note of a tune: a plain tone with a soft start and end. */
  function tone(wave, hz, at, secs, loud) {
    try {
      var ctx = audio.ctx;
      var osc = ctx.createOscillator();
      osc.type = wave;
      osc.frequency.setValueAtTime(hz, at);
      var env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, at);
      env.gain.exponentialRampToValueAtTime(Math.max(0.0002, loud), at + 0.012);
      env.gain.exponentialRampToValueAtTime(0.0001, at + secs);
      osc.connect(env);
      env.connect(audio.out);
      osc.start(at);
      osc.stop(at + secs + 0.02);
    } catch (e) {
      /* a note that cannot play is skipped */
    }
  }

  /**
   * A playable game in `el`. Options: factory (the game function), name, mode ("dark" or "light"), best (a starting
   * best score), onBest(score), onExit() (shows a Back button), onEnd({ score, best, won }), autoplay,
   * saved (what the game kept the last time, given to start), onSave(data) (called when state.save changes), data
   * (the game's data.txt) and images (the game's pictures, { name: a data: address }).
   */
  function player(el, o) {
    o = o || {};
    var mode = o.mode === "light" ? "light" : "dark";
    var g = instance(o.factory, mode, o.data);
    if (!g) {
      el.innerHTML = '<p class="g-note">This game could not start.</p>';
      return { destroy: function () {}, restart: function () {} };
    }
    var best = Number(o.best) || 0;
    // What the game asked to keep (state.save): small plain data, handed back to start(rand, saved) the next time.
    var saved = plain(o.saved);
    // The game's pictures (images/), loaded once, by name; a picture is drawn once it has loaded.
    var pics = {};
    var picEls = {};
    Object.keys(o.images || {}).forEach(function (n) {
      if (!/^[a-z0-9-]{1,32}$/.test(n) || !PICTURE.test(o.images[n])) return;
      pics[n] = o.images[n];
      var im = new Image();
      im.decoding = "async";
      im.src = pics[n];
      picEls[n] = im;
    });
    /** What start gets as its third value: today, on the player's own calendar (o.day: a fixed day, for a preview). */
    var info = function () {
      return { day: Number.isInteger(o.day) ? o.day : dayNumber(new Date()) };
    };
    var hasBot = typeof g.bot === "function";
    var first;
    try {
      first = g.start(seeded(1), plain(saved), info());
    } catch (e) {
      first = { score: 0 };
    }
    var aspect = g.width + "/" + g.height;
    el.innerHTML =
      '<div class="g-player" data-mode="' + mode + '">' +
      '<div class="g-bar">' +
      (o.onExit ? '<button class="g-icon" data-g="exit" aria-label="Back to the games">' + ICON.back + "</button>" : "") +
      '<div class="g-hud" aria-live="off">' + hud(first, best) + "</div>" +
      '<button class="g-icon" data-g="pause" aria-label="Pause" hidden>' + ICON.pause + "</button>" +
      '<button class="g-icon" data-g="sound" aria-pressed="' + soundPref() + '" aria-label="Sound">' + (soundPref() ? ICON.sound : ICON.mute) + "</button>" +
      '<button class="g-icon" data-g="restart" aria-label="Restart">' + ICON.restart + "</button>" +
      "</div>" +
      '<div class="g-status" aria-live="polite">' + h(first && first.status ? String(first.status).slice(0, 48) : "") + "</div>" +
      '<div class="g-progress-slot">' + progress(first) + "</div>" +
      '<div class="g-stage" tabindex="0" style="aspect-ratio:' + aspect + ";width:min(100%, calc(var(--g-max-h, 560px) * " + g.width + " / " + g.height + '))" aria-label="' + h(o.name || "Game") + ': arrow keys or WASD to move' + (g.controls.indexOf("a") >= 0 ? ", space for " + h(g.action) : "") + (g.pointer ? ", tap or drag on the board" : "") + (g.letters ? ", type letters, Backspace to erase, Escape to pause" : ", P to pause") + '">' +
      '<svg class="g-frame" viewBox="0 0 ' + g.width + " " + g.height + '" preserveAspectRatio="xMidYMid meet" aria-hidden="true">' + safeFrame(g, first, pics) + "</svg>" +
      '<div class="g-over" data-g="over"><p class="g-final"></p><button class="g-btn g-primary" data-g="play">' + ICON.play + "<span>Play</span></button>" + (hasBot ? '<button class="g-btn g-watch" data-g="watch">Watch a demo</button>' : "") + (g.help ? '<p class="g-help">' + h(g.help) + "</p>" : "") + "</div>" +
      "</div>" +
      (g.keyboard
        ? // A game that takes letters gets a keyboard on screen too (phones have none), with its other keys under it.
          '<div class="g-pad g-pad-letters" aria-label="Keyboard">' +
          LETTER_ROWS.map(function (row, i) {
            return (
              '<div class="g-row">' +
              row
                .split("")
                .map(function (ch) {
                  return '<button class="g-key g-letter" data-letter="' + ch + '">' + ch + "</button>";
                })
                .join("") +
              (i === 2 ? '<button class="g-key g-letter g-erase" data-letter="back" aria-label="Erase">' + ICON.erase + "</button>" : "") +
              "</div>"
            );
          }).join("") +
          (g.controls.length ? '<div class="g-row">' + padKeys() + "</div>" : "") +
          "</div>"
        : g.controls.length
          ? '<div class="g-pad" aria-label="Controls">' + padKeys() + "</div>"
          : "") +
      "</div>";

    function padKeys() {
      return g.controls
        .map(function (k) {
          return '<button class="g-key g-key-' + k + '" data-pad="' + k + '" aria-label="' + h(k === "a" ? g.action : PAD_NAME[k]) + '">' + (k === "a" ? h(g.action) : ICON[k]) + "</button>";
        })
        .join("");
    }
    var box = el.querySelector(".g-player");
    var stage = box.querySelector(".g-stage");
    var over = box.querySelector("[data-g=over]");
    var hudEl = box.querySelector(".g-hud");
    var statusEl = box.querySelector(".g-status");
    var progEl = box.querySelector(".g-progress-slot");
    var pauseBtn = box.querySelector("[data-g=pause]");
    var held = { left: false, right: false, up: false, down: false, a: false, back: false };
    var hit = { left: false, right: false, up: false, down: false, a: false, back: false };
    // Letters typed since the last step, for a game with letters: true (at most 8 wait their turn).
    var typed = "";
    // The pointer (a finger, a mouse or a pen) on the board, in the game's own units: only for a game with pointer: true.
    var ptr = { x: 0, y: 0, down: false, hit: false, up: false, fromX: 0, fromY: 0 };
    var run = null;
    var dead = false;
    var sound = soundPref();
    var calm = false;
    try {
      calm = Boolean(root.matchMedia && root.matchMedia("(prefers-reduced-motion: reduce)").matches);
    } catch (e) {
      /* motion stays on */
    }

    function setSound(on) {
      sound = on;
      saveSoundPref(on);
      if (on) wakeAudio();
      var b = (o.root || box).querySelector("[data-g=sound]");
      if (!b) return;
      b.innerHTML = on ? ICON.sound : ICON.mute;
      b.setAttribute("aria-pressed", String(on));
    }
    /** Plays what kit.sfx asked for since the last step, each once. */
    function playNew(s, me) {
      var list = s && s.effects && Array.isArray(s.effects.sounds) ? s.effects.sounds : [];
      list.slice(-4).forEach(function (x) {
        if (!Array.isArray(x) || !(x[0] > me.heard)) return;
        me.heard = x[0];
        if (sound) playSound(String(x[1]), x[2]);
      });
    }
    /** Keeps the tune kit.music asked for going: the notes of the next moment are queued each frame. */
    var tune = null;
    function playMusic(s) {
      var m = s && s.effects && s.effects.music;
      if (!m || !sound || !audio || audio.ctx.state !== "running" || !Array.isArray(m.voices)) {
        tune = null;
        return;
      }
      var now = audio.ctx.currentTime;
      if (!tune || tune.n !== m.n) tune = { n: m.n, pos: [0, 0, 0], at: [now + 0.06, now + 0.06, now + 0.06] };
      var beat = 60 / Math.min(240, Math.max(40, Number(m.tempo) || 120));
      var wave = TUNE_WAVES[m.wave] === 1 ? m.wave : "triangle";
      var loud = Math.min(1, Math.max(0, Number(m.volume))) * 0.22 || 0;
      m.voices.slice(0, 3).forEach(function (v, i) {
        if (!Array.isArray(v) || !v.length) return;
        // After a pause the tune goes on from now, not from where the clock ran to.
        if (tune.at[i] < now - 0.3) tune.at[i] = now + 0.06;
        for (var q = 0; q < 16 && tune.at[i] < now + 0.25; q++) {
          if (tune.pos[i] >= v.length) {
            if (m.loop === false) return;
            tune.pos[i] = 0;
          }
          var note = v[tune.pos[i]++];
          var len = Math.min(16, Math.max(0.25, Number(note && note[1]) || 1)) * beat;
          var hz = Number(note && note[0]) || 0;
          if (hz >= 20 && hz <= 4200 && loud > 0) tone(m.waves && TUNE_WAVES[m.waves[i]] === 1 ? m.waves[i] : wave, hz, tune.at[i], len * 0.92, loud);
          else if ((hz === -1 || hz === -2 || hz === -3) && loud > 0) playSound("", 1, tune.at[i], String(hz));
          tune.at[i] += len;
        }
      });
    }
    /** Hands state.save to the page when it has changed, so the next game can start from it. */
    function keep(s, me) {
      if (!s || s.save === undefined) return;
      var js = "";
      try {
        js = JSON.stringify(s.save);
      } catch (e) {
        return;
      }
      if (typeof js !== "string" || js.length > SAVE_MAX || js === me.kept || !numbersOnly(JSON.parse(js), 0)) return;
      me.kept = js;
      saved = JSON.parse(js);
      if (o.onSave) o.onSave(JSON.parse(js));
    }
    function press(k, on) {
      if (!(k in held)) return;
      if (on && !held[k]) hit[k] = true;
      held[k] = on;
    }
    function release() {
      Object.keys(held).forEach(function (k) {
        held[k] = false;
      });
      if (ptr.down) ptr.up = true;
      ptr.down = false;
    }
    function setPaused(p) {
      if (!run) return;
      run.paused = p;
      pauseBtn.innerHTML = p ? ICON.play : ICON.pause;
      pauseBtn.setAttribute("aria-label", p ? "Resume" : "Pause");
      statusEl.textContent = p ? "Paused · press P" : run.status;
      if (p) release();
    }
    /** The key's name in input: a game that takes letters keeps them, and P, WASD, X and Z, as letters. */
    function keyOf(e) {
      if (!g.letters) return KEYS[e.key];
      if (e.key === "Backspace" || e.key === "Delete") return "back";
      if (/^[a-z]$/i.test(e.key)) return "";
      return { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down", " ": "a", Enter: "a" }[e.key];
    }
    function type(ch) {
      if (run && !run.paused && typed.length < 8) typed += ch;
    }
    function onKeyDown(e) {
      if (((e.key === "p" || e.key === "P") && !g.letters) || e.key === "Escape") {
        if (run) setPaused(!run.paused);
        e.preventDefault();
        return;
      }
      if (g.letters && /^[a-z]$/i.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        if (run && run.demo) return endDemo();
        if (!e.repeat) type(e.key.toUpperCase());
        return;
      }
      var k = keyOf(e);
      if (!k) return;
      e.preventDefault();
      if (run && run.demo) return endDemo();
      if (!run && k === "a" && !e.repeat) return begin();
      press(k, true);
    }
    function onKeyUp(e) {
      var k = keyOf(e);
      if (!k) return;
      e.preventDefault();
      press(k, false);
    }
    function onHidden() {
      if (document.hidden && run) setPaused(true);
    }
    stage.addEventListener("keydown", onKeyDown);
    stage.addEventListener("keyup", onKeyUp);
    stage.addEventListener("blur", release);
    // A press on the board while the demo plays hands the game back.
    stage.addEventListener("pointerdown", function (e) {
      if (run && run.demo && !(e.target && e.target.closest && e.target.closest("[data-g]"))) {
        if (root.performance) demoEnded = root.performance.now();
        endDemo();
      }
    });
    if (g.pointer) {
      var place = function (e) {
        var r = (stage.querySelector("canvas") || stage).getBoundingClientRect();
        if (!r.width || !r.height) return;
        ptr.x = Math.min(g.width, Math.max(0, ((e.clientX - r.left) / r.width) * g.width));
        ptr.y = Math.min(g.height, Math.max(0, ((e.clientY - r.top) / r.height) * g.height));
      };
      var lift = function (e) {
        if (!e.isPrimary || !ptr.down) return;
        place(e);
        ptr.down = false;
        ptr.up = true;
      };
      stage.addEventListener("pointerdown", function (e) {
        // Before the game starts and after it ends, the press belongs to the Play button over the board.
        if (!run || run.demo || run.paused || !e.isPrimary || (e.pointerType === "mouse" && e.button !== 0)) return;
        if (e.target && e.target.closest && e.target.closest("[data-g]")) return;
        e.preventDefault();
        if (stage.setPointerCapture) {
          try {
            stage.setPointerCapture(e.pointerId);
          } catch (err) {
            /* not captured */
          }
        }
        stage.focus({ preventScroll: true });
        place(e);
        ptr.fromX = ptr.x;
        ptr.fromY = ptr.y;
        ptr.down = true;
        ptr.hit = true;
      });
      stage.addEventListener("pointermove", function (e) {
        if (e.isPrimary && run) place(e);
      });
      stage.addEventListener("pointerup", lift);
      stage.addEventListener("pointercancel", lift);
      stage.addEventListener("contextmenu", function (e) {
        if (run) e.preventDefault();
      });
    }
    document.addEventListener("visibilitychange", onHidden);
    [].forEach.call(box.querySelectorAll("[data-pad]"), function (b) {
      var k = b.getAttribute("data-pad");
      var up = function (e) {
        if (e) e.preventDefault();
        press(k, false);
        b.classList.remove("on");
      };
      b.addEventListener("pointerdown", function (e) {
        e.preventDefault();
        if (b.setPointerCapture) {
          try {
            b.setPointerCapture(e.pointerId);
          } catch (err) {
            /* not captured */
          }
        }
        if (run && run.demo) return endDemo();
        if (!run && k === "a") return begin();
        press(k, true);
        b.classList.add("on");
      });
      b.addEventListener("pointerup", up);
      b.addEventListener("pointercancel", up);
      b.addEventListener("lostpointercapture", up);
      b.addEventListener("contextmenu", function (e) {
        e.preventDefault();
      });
    });
    [].forEach.call(box.querySelectorAll("[data-letter]"), function (b) {
      var ch = b.getAttribute("data-letter");
      b.addEventListener("pointerdown", function (e) {
        e.preventDefault();
        if (!run) return;
        if (run.demo) return endDemo();
        if (ch === "back") {
          press("back", true);
          press("back", false);
        } else type(ch);
        b.classList.add("on");
      });
      var off = function () {
        b.classList.remove("on");
      };
      b.addEventListener("pointerup", off);
      b.addEventListener("pointercancel", off);
      b.addEventListener("pointerleave", off);
      b.addEventListener("contextmenu", function (e) {
        e.preventDefault();
      });
    });
    // o.root: the element that holds every part, when a layout has moved them out of the player (card-ui.js).
    (o.root || box).addEventListener("click", function (e) {
      var t = e.target && e.target.closest ? e.target.closest("[data-g]") : null;
      if (!t) return;
      var what = t.getAttribute("data-g");
      // The tap that ended a demo also lands on the button that appears under the finger: that one does not count.
      if ((what === "play" || what === "watch") && root.performance && root.performance.now() - demoEnded < 450) return;
      if (what === "play" || what === "restart") begin();
      else if (what === "watch") begin(true);
      else if (what === "pause") setPaused(!(run && run.paused));
      else if (what === "sound") {
        setSound(!sound);
        if (run && !run.paused) stage.focus({ preventScroll: true });
      }
      else if (what === "exit") {
        stop();
        if (o.onExit) o.onExit();
      }
    });

    function stop() {
      if (!run) return;
      run.on = false;
      if (run.raf) cancelAnimationFrame(run.raf);
      run = null;
      pauseBtn.hidden = true;
    }
    function finish(note) {
      over.hidden = false;
      over.querySelector(".g-final").textContent = note;
      over.querySelector("[data-g=play] span").textContent = "Play again";
    }
    var demoEnded = -1e9;
    /** The demo (the game's own bot playing) stops and the board waits for the player. */
    function endDemo(note) {
      stop();
      finish(note || "That was a demo");
      over.querySelector("[data-g=play] span").textContent = "Play";
    }
    function fail(e) {
      stop();
      if (root.console) console.error("[game] " + (o.name || ""), e);
      finish("This game stopped working.");
    }

    function begin(asDemo) {
      if (dead) return;
      var demo = asDemo === true && hasBot;
      stop();
      if (sound) wakeAudio();
      var canvas = stage.querySelector("canvas");
      if (!canvas) {
        canvas = document.createElement("canvas");
        stage.insertBefore(canvas, over);
      }
      var frameSvg = stage.querySelector(".g-frame");
      if (frameSvg) frameSvg.remove();
      over.hidden = true;
      var dpr = Math.min(3, root.devicePixelRatio || 1);
      canvas.width = Math.round(g.width * dpr);
      canvas.height = Math.round(g.height * dpr);
      var c2 = canvas.getContext("2d");
      var css = getComputedStyle(stage);
      var tok = {};
      Object.keys(TOKENS).forEach(function (k) {
        tok[k] = css.getPropertyValue("--" + k).trim() || "#888";
      });
      var font = css.getPropertyValue("--game-font").trim() || "ui-sans-serif,system-ui,sans-serif";
      var col = function (v) {
        v = String(v || "");
        return TOKENS[v] ? tok[v] : HEX.test(v) ? v : "";
      };
      var paint = function (list, shift) {
        c2.setTransform(dpr, 0, 0, dpr, 0, 0);
        c2.clearRect(0, 0, g.width, g.height);
        if (shift && (shift[0] || shift[1])) c2.translate(num(shift[0]), num(shift[1]));
        (Array.isArray(list) ? list : []).slice(0, MAX_SHAPES).forEach(function (c) {
          if (!Array.isArray(c)) return;
          var f;
          if (c[0] === "rect" && (f = col(c[5]))) {
            c2.fillStyle = f;
            if (c[6] && c2.roundRect) {
              c2.beginPath();
              c2.roundRect(num(c[1]), num(c[2]), Math.max(0, num(c[3])), Math.max(0, num(c[4])), num(c[6]));
              c2.fill();
            } else c2.fillRect(num(c[1]), num(c[2]), Math.max(0, num(c[3])), Math.max(0, num(c[4])));
          } else if (c[0] === "circle" && (f = col(c[4]))) {
            c2.fillStyle = f;
            c2.beginPath();
            c2.arc(num(c[1]), num(c[2]), Math.max(0, num(c[3])), 0, Math.PI * 2);
            c2.fill();
          } else if (c[0] === "glow" && (f = col(c[4]))) {
            var gx = num(c[1]), gy = num(c[2]), gr = Math.max(0.01, num(c[3]));
            var rg = c2.createRadialGradient(gx, gy, 0, gx, gy, gr);
            rg.addColorStop(0, f);
            rg.addColorStop(1, clearOf(f));
            c2.globalAlpha = unit(c[5], 1);
            c2.fillStyle = rg;
            c2.fillRect(gx - gr, gy - gr, gr * 2, gr * 2);
            c2.globalAlpha = 1;
          } else if (c[0] === "grad" && (f = col(c[5])) && col(c[6])) {
            var lg = c2.createLinearGradient(0, num(c[2]), 0, num(c[2]) + Math.max(0.01, num(c[4])));
            lg.addColorStop(0, f);
            lg.addColorStop(1, col(c[6]));
            c2.fillStyle = lg;
            if (c[7] && c2.roundRect) {
              c2.beginPath();
              c2.roundRect(num(c[1]), num(c[2]), Math.max(0, num(c[3])), Math.max(0, num(c[4])), num(c[7]));
              c2.fill();
            } else c2.fillRect(num(c[1]), num(c[2]), Math.max(0, num(c[3])), Math.max(0, num(c[4])));
          } else if (c[0] === "image") {
            var im = Object.prototype.hasOwnProperty.call(picEls, c[1]) ? picEls[c[1]] : null;
            if (!im || !im.complete || !im.naturalWidth) return;
            c2.globalAlpha = unit(c[6], 1);
            try {
              if (c.length >= 11) c2.drawImage(im, num(c[7]), num(c[8]), Math.max(1, num(c[9])), Math.max(1, num(c[10])), num(c[2]), num(c[3]), Math.max(0, num(c[4])), Math.max(0, num(c[5])));
              else c2.drawImage(im, num(c[2]), num(c[3]), Math.max(0, num(c[4])), Math.max(0, num(c[5])));
            } catch (err) {
              /* a picture that cannot be drawn is left out */
            }
            c2.globalAlpha = 1;
          } else if (c[0] === "poly" && (f = col(c[1])) && c.length >= 8) {
            c2.fillStyle = f;
            c2.beginPath();
            c2.moveTo(num(c[2]), num(c[3]));
            for (var i = 4; i + 1 < c.length; i += 2) c2.lineTo(num(c[i]), num(c[i + 1]));
            c2.closePath();
            c2.fill();
          } else if (c[0] === "line" && (f = col(c[5]))) {
            c2.strokeStyle = f;
            c2.lineWidth = Math.max(0.5, num(c[6]) || 1);
            c2.lineCap = "round";
            c2.beginPath();
            c2.moveTo(num(c[1]), num(c[2]));
            c2.lineTo(num(c[3]), num(c[4]));
            c2.stroke();
          } else if (c[0] === "text" && (f = col(c[4]))) {
            c2.fillStyle = f;
            c2.font = "700 " + Math.max(4, num(c[5]) || 10) + "px " + font;
            c2.textAlign = { left: "left", right: "right" }[c[6]] || "center";
            c2.textBaseline = "middle";
            c2.fillText(String(c[3]).slice(0, 60), num(c[1]), num(c[2]));
          }
        });
      };
      var rand = seeded((Date.now() ^ (Math.random() * 4294967296)) >>> 0);
      var gs;
      try {
        gs = g.start(rand, demo ? null : plain(saved), info());
      } catch (e) {
        return fail(e);
      }
      typed = "";
      run = { on: true, paused: false, raf: 0, last: 0, acc: 0, slow: 0, status: "", shown: "", prog: "", heard: 0, kept: "", frames: 0, demo: demo, mem: {} };
      var me = run;
      pauseBtn.hidden = false;
      setPaused(false);
      stage.focus({ preventScroll: true });
      var STEP = 1000 / 60;
      var draw = function () {
        var t = hud(gs, best);
        if (t !== me.shown) {
          hudEl.innerHTML = t;
          me.shown = t;
        }
        var st = gs && gs.status ? String(gs.status).slice(0, 48) : "";
        if (me.demo) st = st ? "Demo · " + st : "Demo · press a key to play";
        if (st !== me.status && !me.paused) statusEl.textContent = st;
        me.status = st;
        var p = progress(gs);
        if (p !== me.prog) {
          progEl.innerHTML = p;
          me.prog = p;
        }
      };
      var frame = function (t) {
        if (run !== me || !me.on) return;
        if (!box.isConnected) return stop();
        if (!me.last) me.last = t;
        var dt = Math.min(250, t - me.last);
        me.last = t;
        if (me.paused) {
          me.raf = requestAnimationFrame(frame);
          return;
        }
        me.acc += dt;
        var n = 0;
        var t0 = Date.now();
        try {
          while (me.acc >= STEP && n < 5) {
            // In a demo the game's own bot holds the controls, through the same input a person gives.
            var input = me.demo ? kit.bot.input(me.mem, g.bot(gs, rand)) : { left: held.left, right: held.right, up: held.up, down: held.down, a: held.a, back: held.back, hit: { left: hit.left, right: hit.right, up: hit.up, down: hit.down, a: hit.a, back: hit.back }, typed: typed.charAt(0), pointer: { x: ptr.x, y: ptr.y, down: ptr.down, hit: ptr.hit, up: ptr.up, fromX: ptr.fromX, fromY: ptr.fromY } };
            gs = g.step(gs, input, rand) || gs;
            hit.left = hit.right = hit.up = hit.down = hit.a = hit.back = false;
            typed = typed.slice(1);
            ptr.hit = ptr.up = false;
            playNew(gs, me);
            me.acc -= STEP;
            n++;
            if (gs && gs.over) break;
          }
          if (n === 5) me.acc = 0;
          playMusic(gs);
          if (!me.demo && (++me.frames % 30 === 0 || (gs && gs.over))) keep(gs, me);
          paint(g.draw(gs), calm || !kit || !kit.fx ? null : kit.fx.shift(gs));
        } catch (e) {
          return fail(e);
        }
        // A game whose steps take far too long is stopped, so the page stays usable.
        me.slow = Date.now() - t0 > 100 ? me.slow + 1 : 0;
        if (me.slow > 30) return fail(new Error("too slow"));
        var score = num(gs && gs.score);
        if (gs && gs.over && me.demo) {
          draw();
          return endDemo("That was a demo · " + score);
        }
        if (gs && gs.over) {
          if (score > best) {
            best = score;
            if (o.onBest) o.onBest(best);
          }
          draw();
          stop();
          finish((gs.won ? "You win · " : "Game over · ") + score);
          if (o.onEnd) o.onEnd({ score: score, best: best, won: Boolean(gs.won) });
          return;
        }
        draw();
        me.raf = requestAnimationFrame(frame);
      };
      me.raf = requestAnimationFrame(frame);
    }

    if (o.autoplay) begin();
    return {
      restart: begin,
      destroy: function () {
        dead = true;
        stop();
        document.removeEventListener("visibilitychange", onHidden);
      },
    };
  }

  var SAVE_MAX = 2000;
  /**
   * Whether saved data holds numbers, true, false and null only, in lists and under short plain names. No text: a
   * host may show what a card keeps to its AI model, and a game must not be able to write it a message.
   */
  function numbersOnly(v, depth) {
    if (v === null || typeof v === "boolean") return true;
    if (typeof v === "number") return isFinite(v);
    if (typeof v !== "object" || depth > 4) return false;
    if (Array.isArray(v)) return v.every(function (x) { return numbersOnly(x, depth + 1); });
    return Object.keys(v).every(function (k) { return /^[A-Za-z][A-Za-z0-9_]{0,15}$/.test(k) && numbersOnly(v[k], depth + 1); });
  }
  /** A copy of saved data as plain JSON, or null: nothing a page handed in reaches the game as it is. */
  function plain(v) {
    if (v === undefined || v === null) return null;
    try {
      var js = JSON.stringify(v);
      return typeof js === "string" && js.length <= SAVE_MAX && numbersOnly(JSON.parse(js), 0) ? JSON.parse(js) : null;
    } catch (e) {
      return null;
    }
  }

  function safeFrame(g, s, pics) {
    try {
      return svg(g.draw(s), pics);
    } catch (e) {
      return "";
    }
  }

  root.GamesRuntime = { instance: instance, svg: svg, seeded: seeded, player: player, hud: hud, escape: h, sounds: Object.keys(NOTES), saveMax: SAVE_MAX, dayNumber: dayNumber, version: 2.5 };
})(typeof globalThis !== "undefined" ? globalThis : this);
