// The game kit: small pure helpers every game gets as `ctx.kit`. Nothing here touches the page, a timer, the clock or
// the network, so a game that uses the kit stays a pure function the checker can replay. The runtime (runtime.js) and
// the checker (check.ts) both load this file, so a game sees the same kit in the card, in the browser and in CI.
(function (root) {
  "use strict";

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }
  function lerp(a, b, t) {
    return a + (b - a) * t;
  }
  function dist(ax, ay, bx, by) {
    var dx = ax - bx;
    var dy = ay - by;
    return Math.sqrt(dx * dx + dy * dy);
  }
  /** Whether two boxes { x, y, w, h } overlap. */
  function overlap(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }
  /** Whether a circle touches a box. */
  function circleBox(cx, cy, r, b) {
    var nx = clamp(cx, b.x, b.x + b.w);
    var ny = clamp(cy, b.y, b.y + b.h);
    return dist(cx, cy, nx, ny) <= r;
  }
  /** A grid of `w` by `h` cells, each `fill` (rows first: grid[y][x]). */
  function grid(w, h, fill) {
    var out = [];
    for (var y = 0; y < h; y++) {
      var row = [];
      for (var x = 0; x < w; x++) row.push(fill);
      out.push(row);
    }
    return out;
  }
  /** A whole number from lo to hi (both included), from the runtime's rand. */
  function int(rand, lo, hi) {
    return lo + Math.floor(rand() * (hi - lo + 1));
  }
  function pick(rand, list) {
    return list[Math.floor(rand() * list.length)];
  }
  /** A shuffled copy of the list (Fisher-Yates), from the runtime's rand. */
  function shuffle(rand, list) {
    var out = list.slice();
    for (var i = out.length - 1; i > 0; i--) {
      var j = Math.floor(rand() * (i + 1));
      var t = out[i];
      out[i] = out[j];
      out[j] = t;
    }
    return out;
  }
  /** Steps in a number of seconds: a step is 1/60 of a second. */
  function steps(seconds) {
    return Math.round(seconds * 60);
  }
  /** A countdown kept in the state: timer(s, "t", 30) starts it, tick(s, "t") counts it down and says when it ran out. */
  function timer(state, key, seconds) {
    state[key] = steps(seconds);
    return state;
  }
  function tick(state, key) {
    if (state[key] > 0) state[key]--;
    return state[key] === 0;
  }
  /** The seconds left on a countdown, for the HUD: state.time = kit.secondsLeft(state, "t"). */
  function secondsLeft(state, key) {
    return Math.ceil((state[key] || 0) / 60);
  }

  // Shapes, as draw(state) returns them. These only build the lists; the runtime paints them.
  var shape = {
    rect: function (x, y, w, h, colour, radius) {
      return radius ? ["rect", x, y, w, h, colour, radius] : ["rect", x, y, w, h, colour];
    },
    circle: function (x, y, r, colour) {
      return ["circle", x, y, r, colour];
    },
    /** A soft light: the colour at its heart fading to nothing at r. `strength` is 0 to 1. */
    glow: function (x, y, r, colour, strength) {
      return ["glow", x, y, r, colour, strength === undefined ? 1 : strength];
    },
    /** A rect that fades from one colour at the top to another at the bottom. */
    grad: function (x, y, w, h, top, bottom, radius) {
      return radius ? ["grad", x, y, w, h, top, bottom, radius] : ["grad", x, y, w, h, top, bottom];
    },
    /**
     * A picture from the game's art folder, by its file name without the ending. `alpha` is 0 to 1. With a `part`
     * ({ x, y, w, h } in the picture's own pixels) only that piece is drawn: a frame of a sprite sheet.
     */
    image: function (name, x, y, w, h, alpha, part) {
      var out = ["image", String(name), x, y, w, h, alpha === undefined ? 1 : alpha];
      return part ? out.concat([part.x, part.y, part.w, part.h]) : out;
    },
    line: function (x1, y1, x2, y2, colour, width) {
      return ["line", x1, y1, x2, y2, colour, width || 1];
    },
    poly: function (colour, points) {
      return ["poly", colour].concat(points);
    },
    text: function (x, y, text, colour, size, align) {
      return ["text", x, y, String(text), colour, size || 10, align || "center"];
    },
    /** A bar that fills from the left: a track and a fill, `t` from 0 to 1. */
    bar: function (x, y, w, h, t, colour, track) {
      return [
        ["rect", x, y, w, h, track || "line", h / 2],
        ["rect", x, y, Math.max(0, Math.min(1, t)) * w, h, colour || "a1", h / 2],
      ];
    },
    /** A panel with a line of text in the middle: a message on the board. */
    banner: function (x, y, w, h, text, fill, ink, size) {
      return [
        ["rect", x, y, w, h, fill || "card", 6],
        ["text", x + w / 2, y + h / 2, String(text), ink || "fg", size || 12],
      ];
    },
  };

  // ---- 3D: a small software renderer that turns a scene into "poly" shapes ----
  //
  // A 3D game still returns shapes from draw(state): kit.d3.render(camera, meshes) projects the meshes, drops the faces
  // that look away, clips what is behind the camera, shades each face by a light and fades it into fog, and returns
  // the faces as "poly" shapes painted from far to near. It is pure arithmetic, so it runs the same in the card, the
  // browser and the checker. Axes: x to the right, y up, z away from the camera when its yaw is 0.

  var D3_MAX_FACES = 3000;
  var LIGHT = norm([-0.45, 0.8, -0.4]);

  function norm(v) {
    var l = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) || 1;
    return [v[0] / l, v[1] / l, v[2] / l];
  }
  function cross(a, b) {
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  }
  function rgb(c) {
    c = String(c || "");
    if (!/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(c)) return null;
    if (c.length === 4) c = "#" + c[1] + c[1] + c[2] + c[2] + c[3] + c[3];
    return [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
  }
  function hex(r, g, b) {
    var p = function (v) {
      v = Math.round(clamp(v, 0, 255)).toString(16);
      return v.length < 2 ? "0" + v : v;
    };
    return "#" + p(r) + p(g) + p(b);
  }
  /** A hex colour made lighter (t > 0) or darker (t < 0), t from -1 to 1. Theme colour names come back unchanged. */
  function tint(c, t) {
    var v = rgb(c);
    if (!v) return c;
    var to = t > 0 ? 255 : 0;
    t = Math.abs(clamp(t, -1, 1));
    return hex(lerp(v[0], to, t), lerp(v[1], to, t), lerp(v[2], to, t));
  }
  /** A colour between two hex colours, t from 0 to 1. */
  function mix(a, b, t) {
    var x = rgb(a);
    var y = rgb(b);
    if (!x || !y) return t < 0.5 ? a : b;
    t = clamp(t, 0, 1);
    return hex(lerp(x[0], y[0], t), lerp(x[1], y[1], t), lerp(x[2], y[2], t));
  }

  /** Points moved by an object's options: scale, roll (about z), pitch (about x), yaw (about y), then x, y, z. */
  function place(points, o) {
    o = o || {};
    var s = o.scale === undefined ? 1 : Number(o.scale);
    var cr = Math.cos(o.roll || 0), sr = Math.sin(o.roll || 0);
    var cp = Math.cos(o.pitch || 0), sp = Math.sin(o.pitch || 0);
    var cy = Math.cos(o.yaw || 0), sy = Math.sin(o.yaw || 0);
    var out = [];
    for (var i = 0; i < points.length; i++) {
      var x = points[i][0] * s, y = points[i][1] * s, z = points[i][2] * s, t;
      t = x * cr - y * sr; y = x * sr + y * cr; x = t;
      t = y * cp - z * sp; z = y * sp + z * cp; y = t;
      t = x * cy + z * sy; z = -x * sy + z * cy; x = t;
      out.push([x + (o.x || 0), y + (o.y || 0), z + (o.z || 0)]);
    }
    return out;
  }
  /**
   * A mesh: points [[x, y, z], ...] around its own centre, faces [[i, j, k, ...], ...] (indexes into points), a colour
   * or one colour per face (o.colours). Options: x, y, z (where it is), yaw, pitch, roll, scale; twoSided: true to show
   * both sides of every face (flat things); convex: true when the mesh is a convex solid (its faces then face out on
   * their own, whatever order their points are in).
   */
  function mesh(points, faces, colour, o) {
    o = o || {};
    return { p: place(points, o), f: faces, c: colour, fc: o.colours || null, two: Boolean(o.twoSided), convex: Boolean(o.convex), at: [o.x || 0, o.y || 0, o.z || 0] };
  }
  var BOX_P = [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]];
  var BOX_F = [[0, 1, 2, 3], [5, 4, 7, 6], [4, 0, 3, 7], [1, 5, 6, 2], [3, 2, 6, 7], [4, 5, 1, 0]];
  /** A box w wide, h high and d deep, centred on x, y, z. */
  function box(x, y, z, w, h, d, colour, o) {
    var pts = BOX_P.map(function (p) {
      return [p[0] * w / 2, p[1] * h / 2, p[2] * d / 2];
    });
    return mesh(pts, BOX_F, colour, extend(o, { x: x, y: y, z: z, convex: true }));
  }
  /** A pyramid with a w by d base and its tip h above, centred on x, y, z. */
  function pyramid(x, y, z, w, h, d, colour, o) {
    var pts = [[-w / 2, -h / 2, -d / 2], [w / 2, -h / 2, -d / 2], [w / 2, -h / 2, d / 2], [-w / 2, -h / 2, d / 2], [0, h / 2, 0]];
    return mesh(pts, [[0, 1, 2, 3], [0, 1, 4], [1, 2, 4], [2, 3, 4], [3, 0, 4]], colour, extend(o, { x: x, y: y, z: z, convex: true }));
  }
  /** An upright cylinder (or a cone, with o.top a smaller radius), radius r and height h, centred on x, y, z. */
  function cylinder(x, y, z, r, h, colour, o) {
    o = o || {};
    var n = clamp(Math.round(o.sides || 10), 3, 32);
    var rt = o.top === undefined ? r : Number(o.top);
    var pts = [];
    var faces = [];
    var low = [];
    var high = [];
    for (var i = 0; i < n; i++) {
      var a = (i / n) * Math.PI * 2;
      pts.push([Math.cos(a) * r, -h / 2, Math.sin(a) * r]);
      pts.push([Math.cos(a) * rt, h / 2, Math.sin(a) * rt]);
      low.push(2 * i);
      high.push(2 * i + 1);
      var j = (i + 1) % n;
      faces.push([2 * i, 2 * j, 2 * j + 1, 2 * i + 1]);
    }
    faces.push(low);
    if (rt > 0) faces.push(high);
    return mesh(pts, faces, colour, extend(o, { x: x, y: y, z: z, convex: true }));
  }
  /** A ball of radius r centred on x, y, z; o.detail 1 to 4 sets how round it is. */
  function sphere(x, y, z, r, colour, o) {
    o = o || {};
    var d = clamp(Math.round(o.detail || 2), 1, 4);
    var rings = 2 + 2 * d;
    var segs = 4 + 4 * d;
    var pts = [];
    var faces = [];
    for (var i = 0; i <= rings; i++) {
      var v = (i / rings) * Math.PI;
      for (var j = 0; j < segs; j++) {
        var u = (j / segs) * Math.PI * 2;
        pts.push([Math.sin(v) * Math.cos(u) * r, Math.cos(v) * r, Math.sin(v) * Math.sin(u) * r]);
      }
    }
    for (i = 0; i < rings; i++) {
      for (j = 0; j < segs; j++) {
        var a = i * segs + j;
        var b = i * segs + ((j + 1) % segs);
        if (i === 0) faces.push([a + segs, b + segs, a]);
        else if (i === rings - 1) faces.push([a, b, a + segs]);
        else faces.push([a, b, b + segs, a + segs]);
      }
    }
    return mesh(pts, faces, colour, extend(o, { x: x, y: y, z: z, convex: true }));
  }
  /** A flat w by d rectangle lying on the ground plane at height y, centred on x, z; seen from both sides. */
  function plane(x, y, z, w, d, colour, o) {
    var pts = [[-w / 2, 0, -d / 2], [w / 2, 0, -d / 2], [w / 2, 0, d / 2], [-w / 2, 0, d / 2]];
    return mesh(pts, [[0, 1, 2, 3]], colour, extend(o, { x: x, y: y, z: z, twoSided: true }));
  }
  /** A ring standing upright and facing the camera's way (a hoop to fly through): radius r, tube thickness t. */
  function ring(x, y, z, r, t, colour, o) {
    o = o || {};
    var n = clamp(Math.round(o.sides || 12), 6, 32);
    var pts = [];
    var faces = [];
    for (var i = 0; i < n; i++) {
      var a = (i / n) * Math.PI * 2;
      var c = Math.cos(a), s = Math.sin(a);
      pts.push([c * (r - t / 2), s * (r - t / 2), -t / 2], [c * (r + t / 2), s * (r + t / 2), -t / 2], [c * (r + t / 2), s * (r + t / 2), t / 2], [c * (r - t / 2), s * (r - t / 2), t / 2]);
    }
    for (i = 0; i < n; i++) {
      var p = 4 * i, q = 4 * ((i + 1) % n);
      faces.push([p, q, q + 1, p + 1], [p + 1, q + 1, q + 2, p + 2], [p + 2, q + 2, q + 3, p + 3], [p + 3, q + 3, q, p]);
    }
    return mesh(pts, faces, colour, extend(o, { x: x, y: y, z: z, twoSided: true }));
  }
  function extend(a, b) {
    var out = {};
    var k;
    for (k in a || {}) if (Object.hasOwn(a, k)) out[k] = a[k];
    for (k in b) if (out[k] === undefined) out[k] = b[k];
    return out;
  }

  /**
   * A camera at x, y, z, turned by yaw (to the right) and pitch (up), with a field of view in degrees, looking at a
   * board of width by height. near and far bound what it sees.
   */
  function camera(o) {
    o = o || {};
    return {
      x: o.x || 0, y: o.y || 0, z: o.z || 0, yaw: o.yaw || 0, pitch: o.pitch || 0,
      fov: clamp(Number(o.fov) || 70, 20, 140), near: Math.max(0.01, Number(o.near) || 0.1), far: Number(o.far) || 100,
      width: Number(o.width) || 240, height: Number(o.height) || 320,
    };
  }
  function viewOf(cam) {
    return { cy: Math.cos(cam.yaw), sy: Math.sin(cam.yaw), cp: Math.cos(cam.pitch), sp: Math.sin(cam.pitch), f: cam.height / 2 / Math.tan((cam.fov * Math.PI) / 360) };
  }
  function toView(cam, v, p) {
    var x = p[0] - cam.x, y = p[1] - cam.y, z = p[2] - cam.z;
    var x1 = x * v.cy - z * v.sy;
    var z1 = x * v.sy + z * v.cy;
    return [x1, y * v.cp - z1 * v.sp, y * v.sp + z1 * v.cp];
  }
  function rot(v, n) {
    var x1 = n[0] * v.cy - n[2] * v.sy;
    var z1 = n[0] * v.sy + n[2] * v.cy;
    return [x1, n[1] * v.cp - z1 * v.sp, n[1] * v.sp + z1 * v.cp];
  }
  /** Where a point in the world lands on the board: [x, y, depth], or null when it is behind the camera. */
  function project(cam, x, y, z) {
    var v = viewOf(cam);
    var q = toView(cam, v, [x, y, z]);
    if (q[2] < cam.near) return null;
    return [cam.width / 2 + (q[0] * v.f) / q[2], cam.height / 2 - (q[1] * v.f) / q[2], q[2]];
  }
  function r1(n) {
    return Math.round(n * 10) / 10;
  }

  /**
   * The meshes, seen by the camera, as "poly" shapes from far to near. Options: light ([x, y, z], the way light comes
   * from), ambient (0 to 1, how bright a face in shadow is), fog (a hex colour things fade into), fogStart and fogEnd
   * (distances), maxFaces. Shading and fog work on hex colours; a theme colour name is painted as it is.
   */
  function render(cam, meshes, o) {
    o = o || {};
    var v = viewOf(cam);
    var light = o.light ? norm(o.light) : LIGHT;
    var amb = o.ambient === undefined ? 0.45 : clamp(Number(o.ambient), 0, 1);
    var fogEnd = o.fogEnd === undefined ? cam.far : Number(o.fogEnd);
    var fogStart = o.fogStart === undefined ? fogEnd * 0.5 : Number(o.fogStart);
    var max = Math.min(D3_MAX_FACES, Number(o.maxFaces) || D3_MAX_FACES);
    var faces = [];
    var list = [];
    (Array.isArray(meshes) ? meshes : [meshes]).forEach(function add(m) {
      if (Array.isArray(m)) return m.forEach(add);
      if (m && m.p && m.f) list.push(m);
    });
    for (var mi = 0; mi < list.length && faces.length < max; mi++) {
      var m = list[mi];
      var vp = m.p.map(function (p) {
        return toView(cam, v, p);
      });
      for (var fi = 0; fi < m.f.length && faces.length < max; fi++) {
        var idx = m.f[fi];
        if (!idx || idx.length < 3) continue;
        var a = m.p[idx[0]], b = m.p[idx[1]], c = m.p[idx[2]];
        if (!a || !b || !c) continue;
        var n = norm(cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]));
        if (m.convex) {
          var cx = 0, cy = 0, cz = 0;
          for (var k = 0; k < idx.length; k++) {
            cx += m.p[idx[k]][0];
            cy += m.p[idx[k]][1];
            cz += m.p[idx[k]][2];
          }
          if (n[0] * (cx / idx.length - m.at[0]) + n[1] * (cy / idx.length - m.at[1]) + n[2] * (cz / idx.length - m.at[2]) < 0) n = [-n[0], -n[1], -n[2]];
        }
        var va = vp[idx[0]];
        var nv = rot(v, n);
        var facing = nv[0] * va[0] + nv[1] * va[1] + nv[2] * va[2] < 0;
        if (!facing && !m.two) continue;
        // Clip the face to what is in front of the near plane.
        var poly = [];
        for (k = 0; k < idx.length; k++) {
          var p = vp[idx[k]], q = vp[idx[(k + 1) % idx.length]];
          if (!p || !q) continue;
          if (p[2] >= cam.near) poly.push(p);
          if (p[2] >= cam.near !== q[2] >= cam.near) {
            var t = (cam.near - p[2]) / (q[2] - p[2]);
            poly.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, cam.near]);
          }
        }
        if (poly.length < 3) continue;
        var depth = 0, nearest = Infinity;
        for (k = 0; k < poly.length; k++) {
          depth += poly[k][2];
          nearest = Math.min(nearest, poly[k][2]);
        }
        depth /= poly.length;
        if (nearest > cam.far) continue;
        var lit = n[0] * light[0] + n[1] * light[1] + n[2] * light[2];
        if (m.two && !facing) lit = -lit;
        var shade = amb + (1 - amb) * Math.max(0, lit);
        var col = (m.fc && m.fc[fi]) || m.c;
        var rc = rgb(col);
        if (rc) {
          col = hex(rc[0] * shade, rc[1] * shade, rc[2] * shade);
          if (o.fog && fogEnd > fogStart) col = mix(col, o.fog, (depth - fogStart) / (fogEnd - fogStart));
        }
        var pts = ["poly", col];
        for (k = 0; k < poly.length; k++) pts.push(r1(cam.width / 2 + (poly[k][0] * v.f) / poly[k][2]), r1(cam.height / 2 - (poly[k][1] * v.f) / poly[k][2]));
        faces.push({ d: depth, s: pts });
      }
    }
    faces.sort(function (x, y) {
      return y.d - x.d;
    });
    return faces.map(function (f) {
      return f.s;
    });
  }

  var d3 = Object.freeze({
    camera: camera,
    render: render,
    project: project,
    mesh: mesh,
    box: box,
    pyramid: pyramid,
    cylinder: cylinder,
    sphere: sphere,
    plane: plane,
    ring: ring,
    tint: tint,
    mix: mix,
    maxFaces: D3_MAX_FACES,
  });

  // ---- Effects and sound: kept in the state, so a game stays pure ----
  //
  // kit.fx.pop / burst / flash / shake add an effect to state.effects; kit.fx.step(s) ages them (call it once in
  // every step); kit.fx.draw(s, shapes) adds them on top of a frame. A particle's path is worked out from where and
  // when it started, so nothing moves between steps but a counter. kit.sfx(s, "coin") asks the runtime for a sound:
  // the runtime plays each one once, made in the browser (no files), and only after the player has pressed Play.

  var FX_MAX = 48;
  var FX_BURST_MAX = 40;
  var SOUNDS = ["blip", "coin", "hit", "power", "jump", "shoot", "boom", "win", "lose", "tick"];

  function fxOf(s) {
    if (!s.effects || typeof s.effects !== "object") s.effects = { t: 0, n: 0, items: [], shake: null, flash: null, sounds: [] };
    return s.effects;
  }
  /** A number from 0 to 1 from a whole number: a particle's own randomness, the same on every replay. */
  function hash(n) {
    var f = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return f - Math.floor(f);
  }
  /** A hex colour at an opacity from 0 to 1; a theme colour stays as it is. */
  function fade(c, a) {
    c = String(c);
    var m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c);
    if (!m) return c;
    var h6 = m[1].length === 3 ? m[1].replace(/./g, "$&$&") : m[1];
    var v = Math.round(clamp(a, 0, 1) * 255);
    return "#" + h6 + (v < 16 ? "0" : "") + v.toString(16);
  }
  function seconds(v, dflt, most) {
    var n = Number(v);
    return steps(clamp(isFinite(n) && n > 0 ? n : dflt, 0.05, most));
  }
  function addFx(s, item) {
    var e = fxOf(s);
    item.at = e.t;
    item.id = ++e.n;
    e.items.push(item);
    if (e.items.length > FX_MAX) e.items.splice(0, e.items.length - FX_MAX);
    return s;
  }

  var fx = {
    /** Ages the effects by one step. Call it once at the start of step(state, input). */
    step: function (s) {
      var e = fxOf(s);
      e.t++;
      e.items = e.items.filter(function (it) {
        return e.t - it.at < it.life;
      });
      if (e.shake && e.t - e.shake.at >= e.shake.life) e.shake = null;
      if (e.flash && e.t - e.flash.at >= e.flash.life) e.flash = null;
      return s;
    },
    /** Text that rises from x, y and fades: "+100", "Perfect". Options: colour, size, seconds, rise (pixels). */
    pop: function (s, x, y, text, o) {
      o = o || {};
      return addFx(s, { k: "pop", x: Number(x) || 0, y: Number(y) || 0, text: String(text).slice(0, 24), c: o.colour || "fg", size: clamp(Number(o.size) || 12, 6, 40), rise: clamp(Number(o.rise) || 22, 0, 120), life: seconds(o.seconds, 0.8, 3) });
    },
    /**
     * Particles that fly out from x, y. Options: colour (or colours, a list), count (at most 40), speed (pixels a
     * step), size, gravity (pixels a step, per step), seconds, spread (radians; a full circle by default) and angle
     * (the middle of the spread, 0 is right, -PI/2 is up).
     */
    burst: function (s, x, y, o) {
      o = o || {};
      var cols = Array.isArray(o.colours) && o.colours.length ? o.colours.slice(0, 6) : [o.colour || "a1"];
      return addFx(s, {
        k: "burst",
        x: Number(x) || 0,
        y: Number(y) || 0,
        cols: cols,
        count: clamp(Math.round(Number(o.count) || 12), 1, FX_BURST_MAX),
        speed: clamp(Number(o.speed) || 2, 0.1, 12),
        size: clamp(Number(o.size) || 2.2, 0.5, 10),
        g: clamp(Number(o.gravity) || 0, -1, 1),
        spread: clamp(o.spread === undefined ? Math.PI * 2 : Number(o.spread) || 0, 0, Math.PI * 2),
        angle: Number(o.angle) || 0,
        life: seconds(o.seconds, 0.6, 3),
      });
    },
    /** The whole board shakes, `strength` pixels at first (at most 12), for `seconds`. Off for reduced motion. */
    shake: function (s, strength, secs) {
      var e = fxOf(s);
      e.shake = { at: e.t, life: seconds(secs, 0.3, 2), p: clamp(Number(strength) || 4, 0, 12) };
      return s;
    },
    /** A colour over the board that fades out: a hit or a power-up. Kept faint (a third at most). */
    flash: function (s, colour, secs) {
      var e = fxOf(s);
      e.flash = { at: e.t, life: seconds(secs, 0.25, 1.5), c: colour || "#ffffff" };
      return s;
    },
    /** The effects' shapes added to `shapes` (a frame from draw), on top. Returns the list. */
    draw: function (s, shapes) {
      var out = Array.isArray(shapes) ? shapes : [];
      var e = s && s.effects;
      if (!e) return out;
      e.items.forEach(function (it) {
        var age = e.t - it.at;
        var t = age / it.life;
        if (it.k === "pop") {
          var ease = 1 - (1 - t) * (1 - t);
          out.push(["text", it.x, it.y - it.rise * ease, it.text, fade(it.c, t < 0.6 ? 1 : (1 - t) / 0.4), it.size * (t < 0.12 ? 0.7 + t * 2.5 : 1)]);
        } else if (it.k === "burst") {
          for (var i = 0; i < it.count; i++) {
            var a = it.spread >= Math.PI * 2 - 0.01 ? (i / it.count) * Math.PI * 2 + hash(it.id * 97 + i) * 0.6 : it.angle - it.spread / 2 + it.spread * ((i + hash(it.id * 97 + i)) / it.count);
            var v = it.speed * (0.45 + 0.8 * hash(it.id * 131 + i));
            var px = it.x + Math.cos(a) * v * age;
            var py = it.y + Math.sin(a) * v * age + 0.5 * it.g * age * age;
            var r = it.size * (1 - t * 0.7);
            out.push(["circle", px, py, r, fade(it.cols[i % it.cols.length], 1 - t * t)]);
          }
        }
      });
      if (e.flash) {
        var ft = (e.t - e.flash.at) / e.flash.life;
        out.push(["rect", -20, -20, 1000, 1000, fade(e.flash.c, 0.33 * (1 - ft))]);
      }
      return out;
    },
    /** How far the board is shaken now, [x, y] in pixels: the runtime moves the frame by it. */
    shift: function (s) {
      var e = s && s.effects;
      if (!e || !e.shake) return [0, 0];
      var age = e.t - e.shake.at;
      var p = e.shake.p * (1 - age / e.shake.life);
      return [Math.round((hash(e.t * 3 + 1) * 2 - 1) * p * 10) / 10, Math.round((hash(e.t * 7 + 2) * 2 - 1) * p * 10) / 10];
    },
  };

  /** Asks the runtime to play a sound: one of kit.sounds. Options: pitch (0.5 to 2). At most 4 a step. */
  function sfx(s, name, o) {
    if (SOUNDS.indexOf(name) < 0) return s;
    var e = fxOf(s);
    e.sounds.push([++e.n, name, clamp(Number(o && o.pitch) || 1, 0.5, 2)]);
    if (e.sounds.length > 4) e.sounds.splice(0, e.sounds.length - 4);
    return s;
  }

  // ---- Pointer: taps, drags and swipes on the board (for a game with pointer: true) ----

  /** Whether the pointer is over a box { x, y, w, h }. */
  function inside(p, b) {
    return Boolean(p && b) && p.x >= b.x && p.x < b.x + b.w && p.y >= b.y && p.y < b.y + b.h;
  }
  /**
   * What the player's finger just did: "left", "right", "up" or "down" for a swipe, "tap" for a press that hardly
   * moved, "" while nothing ended. Call it with input.pointer; `min` is how far a swipe travels, in the game's
   * units (12).
   */
  function swipe(p, min) {
    if (!p || !p.up) return "";
    var dx = p.x - p.fromX;
    var dy = p.y - p.fromY;
    min = Number(min) || 12;
    if (!(Math.abs(dx) >= min) && !(Math.abs(dy) >= min)) return "tap";
    return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up";
  }
  var pointer = Object.freeze({ inside: inside, swipe: swipe });

  // ---- Physics and tile maps: the vocabulary of Phaser's Arcade Physics and Kaplay, as arithmetic on plain data ----
  //
  // A body is an object in the game's state, a map is a list of strings. Speeds are in units a second, as in those
  // engines; physics.step moves a body by one step (1/60 s) and stops it against the map's solid tiles.

  /** A body: a box with a speed. Options: gravity (units a second, squared), maxFall, bounce (0 to 1). */
  function body(x, y, w, h, o) {
    o = o || {};
    return { x: x, y: y, w: w, h: h, vx: 0, vy: 0, gravity: Number(o.gravity) || 0, maxFall: Number(o.maxFall) || 0, bounce: clamp(Number(o.bounce) || 0, 0, 1), on: { left: false, right: false, up: false, down: false } };
  }
  /** A tile map from rows of characters, each tile `size` units. `solid` holds the characters a body cannot pass. */
  function tilemap(rows, size, solid) {
    var cols = 0;
    for (var i = 0; i < rows.length; i++) cols = Math.max(cols, rows[i].length);
    return { cells: rows, size: size, solid: solid === undefined ? "#" : String(solid), cols: cols, rows: rows.length, w: cols * size, h: rows.length * size };
  }
  /** The character at a cell; " " outside the map. */
  function tileAt(map, cx, cy) {
    var row = map.cells[cy];
    return (row && row[cx]) || " ";
  }
  // The sides of the map are walls; above and below it are open (a body can fall out of the bottom).
  function solidAt(map, cx, cy) {
    if (cx < 0 || cx >= map.cols) return true;
    if (cy < 0 || cy >= map.rows) return false;
    return map.solid.indexOf(tileAt(map, cx, cy)) >= 0;
  }
  function settle(b, map, axis) {
    var s = map.size;
    var x1 = Math.floor((b.x + b.w - 0.001) / s);
    var y1 = Math.floor((b.y + b.h - 0.001) / s);
    for (var cy = Math.floor(b.y / s); cy <= y1; cy++) {
      for (var cx = Math.floor(b.x / s); cx <= x1; cx++) {
        if (!solidAt(map, cx, cy)) continue;
        if (axis === "x") {
          if (b.vx > 0) { b.x = cx * s - b.w; b.on.right = true; }
          else if (b.vx < 0) { b.x = (cx + 1) * s; b.on.left = true; }
          else continue;
          b.vx = b.bounce ? -b.vx * b.bounce : 0;
        } else {
          if (b.vy > 0) { b.y = cy * s - b.h; b.on.down = true; }
          else if (b.vy < 0) { b.y = (cy + 1) * s; b.on.up = true; }
          else continue;
          b.vy = b.bounce ? -b.vy * b.bounce : 0;
        }
        return;
      }
    }
  }
  /** One step of a body: gravity, movement, and stopping against the map's solid tiles (map is optional). Sets body.on. */
  function bodyStep(b, map) {
    b.vy += b.gravity / 60;
    if (b.maxFall && b.vy > b.maxFall) b.vy = b.maxFall;
    b.on = { left: false, right: false, up: false, down: false };
    // No faster than a tile a step, so a body never passes through one.
    var cap = map ? map.size * 59 : Infinity;
    b.x += clamp(b.vx, -cap, cap) / 60;
    if (map) settle(b, map, "x");
    b.y += clamp(b.vy, -cap, cap) / 60;
    if (map) settle(b, map, "y");
    return b;
  }
  /** The boxes of a list that a body overlaps. */
  function hits(b, list) {
    return list.filter(function (o) {
      return overlap(b, o);
    });
  }
  /** Where a character is in the map: [{ x, y, cx, cy }], in units and in cells. */
  function tileFind(map, ch) {
    var out = [];
    for (var cy = 0; cy < map.rows; cy++) for (var cx = 0; cx < map.cols; cx++) if (tileAt(map, cx, cy) === ch) out.push({ x: cx * map.size, y: cy * map.size, cx: cx, cy: cy });
    return out;
  }
  /** The tiles a box touches: [{ ch, x, y, cx, cy }]. For hazards and pickups that are tiles. */
  function touching(b, map) {
    var s = map.size;
    var out = [];
    for (var cy = Math.floor(b.y / s); cy <= Math.floor((b.y + b.h - 0.001) / s); cy++) {
      for (var cx = Math.floor(b.x / s); cx <= Math.floor((b.x + b.w - 0.001) / s); cx++) {
        var ch = tileAt(map, cx, cy);
        if (ch !== " ") out.push({ ch: ch, x: cx * s, y: cy * s, cx: cx, cy: cy });
      }
    }
    return out;
  }
  /** The shapes of the tiles a camera at camX, camY sees: paint(ch, x, y, cx, cy) returns the shapes of one tile. */
  function tileView(map, camX, camY, w, h, paint) {
    var s = map.size;
    var out = [];
    for (var cy = Math.max(0, Math.floor(camY / s)); cy <= Math.min(map.rows - 1, Math.floor((camY + h) / s)); cy++) {
      for (var cx = Math.max(0, Math.floor(camX / s)); cx <= Math.min(map.cols - 1, Math.floor((camX + w) / s)); cx++) {
        var ch = tileAt(map, cx, cy);
        if (ch === " ") continue;
        var got = paint(ch, Math.round(cx * s - camX), Math.round(cy * s - camY), cx, cy);
        if (Array.isArray(got)) for (var i = 0; i < got.length; i++) out.push(got[i]);
      }
    }
    return out;
  }
  var physics = Object.freeze({ body: body, step: bodyStep, hits: hits });
  var tiles = Object.freeze({ map: tilemap, at: tileAt, find: tileFind, touching: touching, view: tileView });

  // ---- Pixel art: sprites written as text, painted as "rect" shapes (the way of PICO-8 and TIC-80) ----

  /** A sprite from rows of characters and a palette { character: colour }. Characters not in the palette are see-through. */
  function sprite(rows, palette) {
    var runs = [];
    var w = 0;
    for (var y = 0; y < rows.length; y++) {
      var row = String(rows[y]);
      w = Math.max(w, row.length);
      var x = 0;
      while (x < row.length) {
        var c = Object.hasOwn(palette, row[x]) ? palette[row[x]] : "";
        if (!c) { x++; continue; }
        var n = 1;
        while (x + n < row.length && row[x + n] === row[x]) n++;
        runs.push([x, y, n, c]);
        x += n;
      }
    }
    return { w: w, h: rows.length, runs: runs };
  }
  /** The shapes of a sprite with its corner at x, y. Options: scale (1), flip (mirrored left to right). */
  function spriteDraw(sp, x, y, o) {
    o = o || {};
    var k = Number(o.scale) || 1;
    return sp.runs.map(function (r) {
      var rx = o.flip ? sp.w - r[0] - r[2] : r[0];
      return ["rect", Math.round((x + rx * k) * 100) / 100, Math.round((y + r[1] * k) * 100) / 100, r[2] * k, k, r[3]];
    });
  }
  var pixel = Object.freeze({ sprite: sprite, draw: spriteDraw });

  /** The curves a tween uses, t from 0 to 1: kit.lerp(a, b, kit.ease.out(t)). */
  var ease = Object.freeze({
    in: function (t) { t = clamp(t, 0, 1); return t * t; },
    out: function (t) { t = clamp(t, 0, 1); return 1 - (1 - t) * (1 - t); },
    inOut: function (t) { t = clamp(t, 0, 1); return t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t); },
    back: function (t) { t = clamp(t, 0, 1); return 1 + 2.7 * Math.pow(t - 1, 3) + 1.7 * Math.pow(t - 1, 2); },
    bounce: function (t) {
      t = clamp(t, 0, 1);
      if (t < 1 / 2.75) return 7.5625 * t * t;
      if (t < 2 / 2.75) return 7.5625 * (t -= 1.5 / 2.75) * t + 0.75;
      if (t < 2.5 / 2.75) return 7.5625 * (t -= 2.25 / 2.75) * t + 0.9375;
      return 7.5625 * (t -= 2.625 / 2.75) * t + 0.984375;
    },
  });

  // ---- Rules: grid puzzles written as rewrite rules, the way of PuzzleScript ----
  //
  // A puzzle is data: objects in collision layers, a legend for the level maps, rules such as
  // "[ > player | crate ] -> [ > player | > crate ]" and win conditions such as "all target on crate".
  // rules.compile reads it once; a board is plain data in the game's state; rules.move plays one turn.
  // It is a subset of PuzzleScript (framework/README.md says which parts), not the whole language.

  var WAYS = { up: [0, -1], right: [1, 0], down: [0, 1], left: [-1, 0] };
  var ROUND = ["up", "right", "down", "left"];
  var MODS = [">", "<", "^", "v", "up", "down", "left", "right", "action", "stationary", "moving", "no"];
  function rulesError(m) {
    throw new Error("kit.rules: " + m);
  }
  function quarter(dir, n) {
    return ROUND[(ROUND.indexOf(dir) + n + 4) % 4];
  }
  function facing(mod, d) {
    if (mod === ">") return d;
    if (mod === "<") return quarter(d, 2);
    if (mod === "^") return quarter(d, -1);
    if (mod === "v") return quarter(d, 1);
    return mod;
  }
  function patternsOf(text, c, where) {
    var out = [];
    String(text).replace(/\[([^\]]*)\]/g, function (all, innards) {
      out.push(innards.split("|").map(function (cell) {
        var terms = [];
        var mod = "";
        cell.trim().split(/\s+/).filter(Boolean).forEach(function (word) {
          var w = word.toLowerCase();
          if (MODS.indexOf(w) >= 0) {
            if (mod) rulesError('"' + mod + " " + w + '" has two modifiers in a row in ' + where);
            mod = w;
            return;
          }
          if (!c.names[w]) rulesError('"' + word + '" is not an object or a group, in ' + where);
          terms.push({ mod: mod, name: w });
          mod = "";
        });
        if (mod) rulesError('"' + mod + '" has no object after it in ' + where);
        return terms;
      }));
      return "";
    });
    return out;
  }
  function parseRule(text, c) {
    var where = 'the rule "' + text + '"';
    var parts = String(text).split("->");
    if (parts.length !== 2) rulesError(where + " needs one ->");
    var open = parts[0].indexOf("[");
    if (open < 0) rulesError(where + " needs a [ pattern ] before ->");
    var head = parts[0].slice(0, open).trim().toLowerCase().split(/\s+/).filter(Boolean);
    var dirs = ROUND;
    var late = false;
    head.forEach(function (w) {
      if (w === "late") late = true;
      else if (WAYS[w]) dirs = [w];
      else if (w === "horizontal") dirs = ["left", "right"];
      else if (w === "vertical") dirs = ["up", "down"];
      else rulesError('"' + w + '" is not late, a direction, horizontal or vertical, in ' + where);
    });
    var lhs = patternsOf(parts[0].slice(open), c, where);
    var rhs = patternsOf(parts[1], c, where);
    var cmds = parts[1].slice(parts[1].lastIndexOf("]") + 1).trim().toLowerCase().split(/\s+/).filter(Boolean);
    cmds.forEach(function (w) {
      if (w !== "cancel" && w !== "win" && SOUNDS.indexOf(w) < 0) rulesError('"' + w + '" is not cancel, win or a sound, in ' + where);
    });
    if (rhs.length && rhs.length !== lhs.length) rulesError(where + " needs as many [ patterns ] after -> as before it");
    var relative = false;
    var wide = false;
    lhs.forEach(function (p, i) {
      if (p.length > 1) wide = true;
      if (rhs.length && rhs[i].length !== p.length) rulesError(where + " needs as many cells after -> as before it");
      p.concat(rhs.length ? rhs[i] : []).forEach(function (cell, k) {
        cell.forEach(function (t) {
          if (/^[<>^v]$/.test(t.mod)) relative = true;
          // A group on the right stands for the object it matched on the left of the same cell.
          if (rhs.length && k >= p.length && t.mod !== "no" && c.names[t.name].length > 1 && !p[k - p.length].some(function (l) { return l.name === t.name && l.mod !== "no"; })) rulesError('the group "' + t.name + '" after -> must also be before it in the same cell, in ' + where);
        });
      });
    });
    // A rule of single cells with no relative arrows reads the same every way round.
    if (!wide && !relative && dirs.length > 1) dirs = ["right"];
    return { late: late, dirs: dirs, lhs: lhs, rhs: rhs, cmds: cmds };
  }
  function parseWin(text, c) {
    var m = /^\s*(all|some|no)\s+(\S+)(?:\s+on\s+(\S+))?\s*$/i.exec(String(text));
    if (!m) rulesError('the win condition "' + text + '" must read "all A on B", "some A", "some A on B", "no A" or "no A on B"');
    var a = m[2].toLowerCase();
    var b = m[3] ? m[3].toLowerCase() : "";
    if (!c.names[a] || (b && !c.names[b])) rulesError('the win condition "' + text + '" names something that is not an object or a group');
    if (m[1].toLowerCase() === "all" && !b) rulesError('the win condition "' + text + '" needs "on"');
    return { kind: m[1].toLowerCase(), a: a, b: b };
  }
  /**
   * Reads a puzzle: { layers: [[names...], ...] (bottom first; two objects of one layer never share a cell),
   * groups: { name: [objects] }, legend: { character: "objects in the cell" }, player: "player", rules: [...],
   * win: [...], levels: [[rows...], ...] }. Throws an Error that says what is wrong.
   */
  function rulesCompile(def) {
    def = def || {};
    var c = { layerOf: {}, names: {}, layers: 0, legend: {}, player: String(def.player || "player").toLowerCase(), rules: [], win: [], levels: [] };
    if (!Array.isArray(def.layers) || !def.layers.length) rulesError("layers is required: [[objects of the bottom layer], ...]");
    def.layers.forEach(function (layer, i) {
      (Array.isArray(layer) ? layer : [layer]).forEach(function (name) {
        name = String(name).toLowerCase();
        if (!/^[a-z][a-z0-9_]*$/.test(name) || MODS.indexOf(name) >= 0) rulesError('"' + name + '" cannot be an object name');
        if (c.names[name]) rulesError('"' + name + '" is in two layers');
        c.layerOf[name] = i;
        c.names[name] = [name];
      });
    });
    c.layers = def.layers.length;
    Object.keys(def.groups || {}).forEach(function (g) {
      var name = g.toLowerCase();
      if (c.names[name] || MODS.indexOf(name) >= 0) rulesError('the group "' + g + '" needs a name of its own');
      var list = def.groups[g].map(function (o) {
        o = String(o).toLowerCase();
        if (c.layerOf[o] === undefined) rulesError('the group "' + g + '" lists "' + o + '", which is not an object');
        return o;
      });
      c.names[name] = list;
    });
    if (!c.names[c.player]) rulesError('player "' + c.player + '" is not an object or a group');
    Object.keys(def.legend || {}).forEach(function (ch) {
      if (ch.length !== 1) rulesError('the legend key "' + ch + '" must be one character');
      c.legend[ch] = String(def.legend[ch]).toLowerCase().split(/\s+/).filter(Boolean).map(function (o) {
        if (c.layerOf[o] === undefined) rulesError('the legend "' + ch + '" lists "' + o + '", which is not an object');
        return o;
      });
    });
    c.rules = (def.rules || []).map(function (r) {
      return parseRule(r, c);
    });
    c.win = (def.win || []).map(function (w) {
      return parseWin(w, c);
    });
    c.levels = (def.levels || []).map(function (rows, n) {
      if (!Array.isArray(rows) || !rows.length) rulesError("level " + (n + 1) + " must be a list of rows");
      var w = String(rows[0]).length;
      rows.forEach(function (row) {
        if (String(row).length !== w) rulesError("level " + (n + 1) + " has rows of different lengths");
        String(row).split("").forEach(function (ch) {
          if (!c.legend[ch]) rulesError('level ' + (n + 1) + ' uses "' + ch + '", which is not in the legend');
        });
      });
      if (w > 40 || rows.length > 40) rulesError("level " + (n + 1) + " is larger than 40 by 40");
      return rows.map(String);
    });
    if (!c.levels.length) rulesError("levels is required");
    return c;
  }
  /** A board for a level (from 0), as plain data for the state. */
  function rulesLoad(c, level) {
    var rows = c.levels[clamp(Math.floor(Number(level) || 0), 0, c.levels.length - 1)];
    var b = { w: rows[0].length, h: rows.length, cells: [], moves: [], undo: [], won: false, turns: 0 };
    for (var y = 0; y < b.h; y++) {
      for (var x = 0; x < b.w; x++) {
        var cell = [];
        var move = [];
        for (var l = 0; l < c.layers; l++) { cell.push(""); move.push(""); }
        c.legend[rows[y][x]].forEach(function (o) {
          cell[c.layerOf[o]] = o;
        });
        b.cells.push(cell);
        b.moves.push(move);
      }
    }
    return b;
  }
  function held(c, b, i, name) {
    var list = c.names[name];
    for (var k = 0; k < list.length; k++) if (b.cells[i][c.layerOf[list[k]]] === list[k]) return list[k];
    return "";
  }
  // The objects a cell's terms matched, one per term ("" for a "no" term), or null when the cell does not match.
  function cellMatch(c, b, i, terms, d) {
    var got = [];
    for (var t = 0; t < terms.length; t++) {
      var term = terms[t];
      var o = held(c, b, i, term.name);
      if (term.mod === "no") {
        if (o) return null;
        got.push("");
        continue;
      }
      if (!o) return null;
      var m = b.moves[i][c.layerOf[o]];
      if (term.mod === "stationary" ? m : term.mod === "moving" ? !m || m === "action" : term.mod && m !== facing(term.mod, d)) return null;
      got.push(o);
    }
    return got;
  }
  function patternAt(c, b, x, y, pattern, d) {
    var cells = [];
    for (var k = 0; k < pattern.length; k++) {
      var cx = x + WAYS[d][0] * k;
      var cy = y + WAYS[d][1] * k;
      if (cx < 0 || cy < 0 || cx >= b.w || cy >= b.h) return null;
      var got = cellMatch(c, b, cy * b.w + cx, pattern[k], d);
      if (!got) return null;
      cells.push({ i: cy * b.w + cx, got: got });
    }
    return cells;
  }
  function patternAnywhere(c, b, pattern, d) {
    for (var y = 0; y < b.h; y++) for (var x = 0; x < b.w; x++) {
      var m = patternAt(c, b, x, y, pattern, d);
      if (m) return m;
    }
    return null;
  }
  function put(b, i, l, o, m) {
    if (b.cells[i][l] === o && (m === null || b.moves[i][l] === m)) return false;
    b.cells[i][l] = o;
    if (m !== null) b.moves[i][l] = m;
    return true;
  }
  // Rewrites the matched cells as the rule's right side says; true when the board changed.
  function rewrite(c, b, rule, found, d) {
    var changed = false;
    found.forEach(function (cells, p) {
      cells.forEach(function (cell, k) {
        var left = rule.lhs[p][k];
        var right = rule.rhs[p][k];
        left.forEach(function (t, n) {
          if (t.mod === "no" || right.some(function (r) { return r.name === t.name && r.mod !== "no"; })) return;
          if (put(b, cell.i, c.layerOf[cell.got[n]], "", "")) changed = true;
        });
        right.forEach(function (r) {
          if (r.mod === "no") {
            var gone = held(c, b, cell.i, r.name);
            if (gone && put(b, cell.i, c.layerOf[gone], "", "")) changed = true;
            return;
          }
          var o = r.name;
          var from = -1;
          left.forEach(function (t, n) { if (t.name === r.name && t.mod !== "no") from = n; });
          if (from >= 0) o = cell.got[from];
          var l = c.layerOf[o];
          var fresh = b.cells[cell.i][l] !== o;
          var m = r.mod === "stationary" ? "" : r.mod ? facing(r.mod, d) : fresh || (from >= 0 && left[from].mod) ? "" : null;
          if (put(b, cell.i, l, o, m)) changed = true;
        });
      });
    });
    return changed;
  }
  function runRules(c, b, late, cmds) {
    c.rules.forEach(function (rule) {
      if (rule.late !== late) return;
      for (var pass = 0; pass < 60; pass++) {
        var changed = false;
        for (var di = 0; di < rule.dirs.length; di++) {
          var d = rule.dirs[di];
          for (var y = 0; y < b.h; y++) for (var x = 0; x < b.w; x++) {
            var first = patternAt(c, b, x, y, rule.lhs[0], d);
            if (!first) continue;
            var found = [first];
            // Further patterns are conditions: each is matched wherever it first fits.
            for (var p = 1; p < rule.lhs.length && found; p++) {
              var more = patternAnywhere(c, b, rule.lhs[p], d);
              if (more) found.push(more);
              else found = null;
            }
            if (!found) continue;
            rule.cmds.forEach(function (w) { if (cmds.indexOf(w) < 0) cmds.push(w); });
            if (rule.rhs.length && rewrite(c, b, rule, found, d)) changed = true;
          }
        }
        if (!changed) break;
      }
    });
  }
  // Moves everything that wants to move and can: a cell of a layer holds one object, and the edge is a wall.
  function resolve(b) {
    var again = true;
    while (again) {
      again = false;
      for (var i = 0; i < b.cells.length; i++) {
        for (var l = 0; l < b.cells[i].length; l++) {
          var m = b.moves[i][l];
          if (!m || m === "action") continue;
          var x = (i % b.w) + WAYS[m][0];
          var y = Math.floor(i / b.w) + WAYS[m][1];
          if (x < 0 || y < 0 || x >= b.w || y >= b.h) { b.moves[i][l] = ""; continue; }
          var to = y * b.w + x;
          if (b.cells[to][l]) continue;
          b.cells[to][l] = b.cells[i][l];
          b.cells[i][l] = "";
          b.moves[i][l] = "";
          again = true;
        }
      }
    }
    b.moves.forEach(function (move) {
      for (var l = 0; l < move.length; l++) move[l] = "";
    });
  }
  function winMet(c, b, w) {
    var all = true;
    var some = false;
    for (var i = 0; i < b.cells.length; i++) {
      if (!held(c, b, i, w.a)) continue;
      if (!w.b || held(c, b, i, w.b)) some = true;
      else all = false;
    }
    return w.kind === "all" ? all : w.kind === "some" ? some : !some;
  }
  /**
   * One turn: the player goes "up", "down", "left" or "right" (or presses "action"), the rules run, things move, the
   * late rules run. Returns { moved, won, sounds }: whether anything changed, whether the level is won, and the sounds
   * the rules asked for (pass each to kit.sfx).
   */
  function rulesMove(c, b, dir) {
    var out = { moved: false, won: b.won, sounds: [] };
    if (b.won || (!WAYS[dir] && dir !== "action")) return out;
    var before = b.cells.map(function (cell) { return cell.slice(); });
    for (var i = 0; i < b.cells.length; i++) {
      var o = held(c, b, i, c.player);
      if (o) b.moves[i][c.layerOf[o]] = dir;
    }
    var cmds = [];
    runRules(c, b, false, cmds);
    resolve(b);
    runRules(c, b, true, cmds);
    resolve(b);
    var changed = b.cells.some(function (cell, n) {
      return cell.some(function (o, l) { return o !== before[n][l]; });
    });
    if (cmds.indexOf("cancel") >= 0) {
      b.cells = before;
      return out;
    }
    if (changed) {
      b.undo.push(before);
      if (b.undo.length > 100) b.undo.shift();
      b.turns++;
    }
    b.won = cmds.indexOf("win") >= 0 || (c.win.length > 0 && c.win.every(function (w) { return winMet(c, b, w); }));
    out.moved = changed;
    out.won = b.won;
    out.sounds = cmds.filter(function (w) { return SOUNDS.indexOf(w) >= 0; });
    return out;
  }
  /** Takes the last turn back; false when there is none. */
  function rulesUndo(b) {
    if (!b.undo.length) return false;
    b.cells = b.undo.pop();
    b.won = false;
    b.turns = Math.max(0, b.turns - 1);
    return true;
  }
  /** Calls fn(name, cx, cy, layer) for every object on the board, the bottom layer first: the order to draw in. */
  function rulesEach(b, fn) {
    var layers = b.cells.length ? b.cells[0].length : 0;
    for (var l = 0; l < layers; l++) for (var i = 0; i < b.cells.length; i++) if (b.cells[i][l]) fn(b.cells[i][l], i % b.w, Math.floor(i / b.w), l);
  }
  /** How many cells hold an object (or one of a group). */
  function rulesCount(c, b, name) {
    var n = 0;
    name = String(name).toLowerCase();
    if (!c.names[name]) return 0;
    for (var i = 0; i < b.cells.length; i++) if (held(c, b, i, name)) n++;
    return n;
  }
  var rules = Object.freeze({ compile: rulesCompile, load: rulesLoad, move: rulesMove, undo: rulesUndo, each: rulesEach, count: rulesCount });

  // ---- Story: interactive fiction written in a subset of Ink ----
  //
  // story.parse reads the lines once: knots (=== name ===), text, choices (* once, + every time, with a [label] and
  // an optional {condition}), diverts (-> knot, -> END, {condition: -> knot}), VAR and ~ for variables, and
  // {condition: text | other} or {variable} inside text. A tale is plain data in the game's state; story.choose moves it on.

  function storyError(m, line) {
    throw new Error("kit.story: " + m + (line ? ' (line "' + String(line).trim().slice(0, 60) + '")' : ""));
  }
  var OPS = [["||", "or"], ["&&", "and"], ["==", "!=", "<=", ">=", "<", ">"], ["+", "-"], ["*", "/", "%"]];
  // An expression as a tree: ["num", 2], ["var", "coins"], ["not", a], [">=", a, b].
  function parseExpr(text, line) {
    var toks = String(text).match(/\s*(\d+(?:\.\d+)?|[A-Za-z_][A-Za-z0-9_]*|\|\||&&|==|!=|<=|>=|[-+*\/%<>!()])/g);
    if (!toks || toks.join("").replace(/\s+/g, "") !== String(text).replace(/\s+/g, "")) storyError('cannot read "' + text + '"', line);
    toks = toks.map(function (t) { return t.trim(); });
    var at = 0;
    function level(n) {
      if (n >= OPS.length) return unary();
      var a = level(n + 1);
      while (at < toks.length && OPS[n].indexOf(toks[at]) >= 0) {
        var op = toks[at++];
        a = [op === "or" ? "||" : op === "and" ? "&&" : op, a, level(n + 1)];
      }
      return a;
    }
    function unary() {
      var t = toks[at++];
      if (t === undefined) storyError('"' + text + '" ends too soon', line);
      if (t === "!" || t === "not") return ["not", unary()];
      if (t === "-") return ["-", ["num", 0], unary()];
      if (t === "(") {
        var a = level(0);
        if (toks[at++] !== ")") storyError('"' + text + '" is missing a )', line);
        return a;
      }
      if (/^\d/.test(t)) return ["num", Number(t)];
      if (t === "true") return ["num", 1];
      if (t === "false") return ["num", 0];
      if (/^[A-Za-z_]/.test(t)) return ["var", t];
      storyError('"' + t + '" is out of place in "' + text + '"', line);
    }
    var tree = level(0);
    if (at < toks.length) storyError('"' + toks[at] + '" is out of place in "' + text + '"', line);
    return tree;
  }
  // A variable's value, or how many times a knot of that name was visited (as in Ink).
  function valueOf(e, tale) {
    if (e[0] === "num") return e[1];
    if (e[0] === "var") return Object.hasOwn(tale.vars, e[1]) ? tale.vars[e[1]] : Object.hasOwn(tale.seen, e[1]) ? tale.seen[e[1]] : 0;
    if (e[0] === "not") return valueOf(e[1], tale) ? 0 : 1;
    var a = valueOf(e[1], tale);
    if (e[0] === "||") return a ? a : valueOf(e[2], tale);
    if (e[0] === "&&") return a ? valueOf(e[2], tale) : 0;
    var b = valueOf(e[2], tale);
    if (e[0] === "+") return a + b;
    if (e[0] === "-") return a - b;
    if (e[0] === "*") return a * b;
    if (e[0] === "/") return b ? a / b : 0;
    if (e[0] === "%") return b ? a % b : 0;
    if (e[0] === "==") return a === b ? 1 : 0;
    if (e[0] === "!=") return a !== b ? 1 : 0;
    if (e[0] === "<") return a < b ? 1 : 0;
    if (e[0] === ">") return a > b ? 1 : 0;
    if (e[0] === "<=") return a <= b ? 1 : 0;
    return a >= b ? 1 : 0;
  }
  // Text with {condition: this | that} and {value} in it, as parts to put together when it is shown.
  function parseText(text, line) {
    var parts = [];
    var rest = String(text);
    while (rest) {
      var open = rest.indexOf("{");
      if (open < 0) { parts.push(rest); break; }
      var close = rest.indexOf("}", open);
      if (close < 0) storyError("a { is never closed", line);
      if (open) parts.push(rest.slice(0, open));
      var inner = rest.slice(open + 1, close);
      var colon = inner.indexOf(":");
      if (colon < 0) parts.push(["val", parseExpr(inner, line)]);
      else {
        var sides = inner.slice(colon + 1).split("|");
        parts.push(["if", parseExpr(inner.slice(0, colon), line), sides[0], sides.length > 1 ? sides.slice(1).join("|") : ""]);
      }
      rest = rest.slice(close + 1);
    }
    return parts;
  }
  function showText(parts, tale) {
    return parts.map(function (p) {
      if (typeof p === "string") return p;
      if (p[0] === "val") return String(Math.round(valueOf(p[1], tale) * 100) / 100);
      return valueOf(p[1], tale) ? p[2] : p[3];
    }).join("").replace(/\s+/g, " ").trim();
  }
  /** Reads a story from its lines (or one text with line breaks). Throws an Error that says what is wrong. */
  function storyParse(lines) {
    if (!Array.isArray(lines)) lines = String(lines).split("\n");
    var st = { vars: {}, knots: {}, first: "" };
    var knot = null;
    var into = null; // the list that the next line is added to: the knot's own, or a choice's
    var diverts = [];
    var content = function (text, line) {
      // {condition: -> knot} on a line of its own goes there only when the condition holds.
      var when = /^\{([^:{}]+):\s*->\s*([A-Za-z_][A-Za-z0-9_]*)\s*\}$/.exec(text.trim());
      if (when) {
        into.push(["go", when[2], parseExpr(when[1], line)]);
        diverts.push([when[2], line]);
        return;
      }
      var m = /^(.*?)\s*->\s*([A-Za-z_][A-Za-z0-9_]*)\s*$/.exec(text);
      var words = m ? m[1] : text;
      if (words.trim()) into.push(["text", parseText(words, line)]);
      if (m) {
        into.push(["go", m[2]]);
        diverts.push([m[2], line]);
      }
    };
    lines.forEach(function (raw) {
      var line = String(raw).replace(/\/\/.*$/, "").trim();
      if (!line) return;
      var m;
      if ((m = /^VAR\s+([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.+)$/.exec(line))) {
        st.vars[m[1]] = valueOf(parseExpr(m[2], line), { vars: st.vars, seen: {} });
        return;
      }
      if ((m = /^={2,}\s*([A-Za-z_][A-Za-z0-9_]*)\s*=*$/.exec(line))) {
        if (st.knots[m[1]] || m[1] === "END") storyError('the knot "' + m[1] + '" is there twice, or is END', line);
        knot = st.knots[m[1]] = { lines: [], choices: [] };
        into = knot.lines;
        if (!st.first) st.first = m[1];
        return;
      }
      if (!knot) storyError("the story must start with a knot: === name ===", line);
      if ((m = /^~\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.+)$/.exec(line))) {
        into.push(["set", m[1], parseExpr(m[2], line)]);
        return;
      }
      if ((m = /^([*+])\s*(?:\{([^}]*)\}\s*)?(.*)$/.exec(line))) {
        var rest = m[3];
        var label = /^\[([^\]]*)\]\s*(.*)$/.exec(rest);
        var choice = { once: m[1] === "*", cond: m[2] ? parseExpr(m[2], line) : null, label: null, body: [] };
        knot.choices.push(choice);
        into = choice.body;
        if (label) {
          choice.label = parseText(label[1], line);
          content(label[2], line);
        } else {
          var plain = /^(.*?)\s*(->\s*[A-Za-z_][A-Za-z0-9_]*)?\s*$/.exec(rest);
          choice.label = parseText(plain[1], line);
          content(rest, line);
        }
        if (!choice.label.length) storyError("a choice needs words", line);
        return;
      }
      content(line, line);
    });
    if (!st.first) storyError("the story has no knots");
    diverts.forEach(function (d) {
      if (d[0] !== "END" && !st.knots[d[0]]) storyError('-> ' + d[0] + " goes to a knot that is not there", d[1]);
    });
    return st;
  }
  // Runs a list of lines; returns the knot to go to next, "END", or "" when the list ran out.
  function runLines(list, tale) {
    for (var i = 0; i < list.length; i++) {
      var op = list[i];
      if (op[0] === "text") {
        var t = showText(op[1], tale);
        if (t) tale.text.push(t);
      } else if (op[0] === "set") tale.vars[op[1]] = valueOf(op[2], tale);
      else if (op[0] === "go" && (!op[2] || valueOf(op[2], tale))) return op[1];
    }
    return "";
  }
  function offer(st, tale) {
    tale.choices = [];
    st.knots[tale.knot].choices.forEach(function (ch, i) {
      if (ch.once && tale.used[tale.knot + "/" + i]) return;
      if (ch.cond && !valueOf(ch.cond, tale)) return;
      tale.choices.push({ label: showText(ch.label, tale), i: i });
    });
    if (!tale.choices.length) tale.ended = true;
  }
  function goTo(st, tale, knot) {
    for (var hops = 0; hops < 50 && knot; hops++) {
      if (knot === "END") {
        tale.ended = true;
        tale.choices = [];
        return;
      }
      tale.knot = knot;
      tale.seen[knot] = (tale.seen[knot] || 0) + 1;
      knot = runLines(st.knots[knot].lines, tale);
    }
    offer(st, tale);
  }
  /** A tale at the start of a story: { text: [paragraphs], choices: [{ label }], vars, ended }, plain data for the state. */
  function storyBegin(st) {
    var tale = { knot: "", vars: {}, seen: {}, used: {}, text: [], choices: [], ended: false, turns: 0 };
    for (var k in st.vars) if (Object.hasOwn(st.vars, k)) tale.vars[k] = st.vars[k];
    goTo(st, tale, st.first);
    return tale;
  }
  /**
   * Takes choice n of tale.choices. The tale's text becomes what follows. A choice whose lines end without a divert
   * comes back to the same knot's remaining choices; the story ends at -> END or when no choice is left.
   */
  function storyChoose(st, tale, n) {
    var pick = tale.choices[n];
    if (tale.ended || !pick) return tale;
    var from = tale.knot;
    var ch = st.knots[from].choices[pick.i];
    if (ch.once) tale.used[from + "/" + pick.i] = true;
    tale.text = [];
    tale.turns++;
    var next = runLines(ch.body, tale);
    if (next) goTo(st, tale, next);
    else offer(st, tale);
    return tale;
  }
  /** Text broken into lines of at most `chars` characters, at spaces. */
  function wrap(text, chars) {
    chars = clamp(Math.floor(Number(chars) || 40), 4, 60);
    var out = [];
    var line = "";
    String(text).split(/\s+/).filter(Boolean).forEach(function (word) {
      while (word.length > chars) {
        if (line) { out.push(line); line = ""; }
        out.push(word.slice(0, chars));
        word = word.slice(chars);
      }
      if (line && line.length + 1 + word.length > chars) { out.push(line); line = word; }
      else line = line ? line + " " + word : word;
    });
    if (line) out.push(line);
    return out;
  }
  /**
   * A tale as a page: its text at the top of the box { x, y, w, h } and its choices as buttons at the bottom.
   * Options: size (11), pick (the highlighted choice), ink, muted, fill, accent (colours). Returns { shapes, boxes }:
   * boxes[n] is the button of choice n, for kit.pointer.inside.
   */
  function storyView(tale, box, o) {
    o = o || {};
    var size = Number(o.size) || 11;
    var chars = Math.floor((box.w - 16) / (size * 0.54));
    var lineH = Math.round(size * 1.45);
    var shapes = [];
    var boxes = [];
    var y = box.y + box.h;
    for (var n = tale.choices.length - 1; n >= 0; n--) {
      var lines = wrap(tale.choices[n].label, chars - 2).slice(0, 3);
      var h = lines.length * lineH + 10;
      y -= h + 6;
      boxes[n] = { x: box.x, y: y, w: box.w, h: h };
    }
    boxes.forEach(function (b, k) {
      var on = k === o.pick;
      shapes.push(["rect", b.x, b.y, b.w, b.h, on ? o.accent || "a1" : o.fill || "card2", 6]);
      wrap(tale.choices[k].label, chars - 2).slice(0, 3).forEach(function (line, r) {
        shapes.push(["text", b.x + 10, b.y + 5 + lineH * (r + 0.5), line, on ? o.onAccent || "ink" : o.ink || "fg", size, "left"]);
      });
    });
    var all = [];
    tale.text.forEach(function (para, k) {
      if (k) all.push("");
      wrap(para, chars).forEach(function (line) { all.push(line); });
    });
    var room = Math.max(1, Math.floor((y - box.y - 4) / lineH));
    if (all.length > room) all = all.slice(all.length - room);
    all.forEach(function (line, r) {
      if (line) shapes.push(["text", box.x + 4, box.y + lineH * (r + 0.5), line, o.ink || "fg", size, "left"]);
    });
    return { shapes: shapes, boxes: boxes };
  }
  var story = Object.freeze({ parse: storyParse, begin: storyBegin, choose: storyChoose, wrap: wrap, view: storyView });

  // ---- Music: a tune written as notes, played by the runtime on a loop ----

  var SCALE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  var WAVES = ["triangle", "square", "sawtooth", "sine"];
  // "C4 E4 G4:2 -" as [[hertz, beats], ...]: a note is a letter, an optional # or b, an octave from 1 to 7 and an
  // optional :beats; "-" is a rest. Anything else is left out.
  var DRUMS = { kick: -1, snare: -2, hat: -3 };
  function voiceOf(text) {
    var out = [];
    String(text).trim().split(/\s+/).slice(0, 257).forEach(function (tok) {
      var drum = /^(kick|snare|hat)(?::(\d+(?:\.\d+)?))?$/.exec(tok);
      if (drum) return out.push([DRUMS[drum[1]], clamp(Number(drum[2]) || 1, 0.25, 16)]);
      var m = /^([A-Ga-g])([#b]?)([1-7])(?::(\d+(?:\.\d+)?))?$/.exec(tok);
      var rest = /^-(?::(\d+(?:\.\d+)?))?$/.exec(tok);
      if (m) {
        var semis = SCALE[m[1].toUpperCase()] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0) + (Number(m[3]) - 4) * 12 - 9;
        out.push([Math.round(440 * Math.pow(2, semis / 12) * 10) / 10, clamp(Number(m[4]) || 1, 0.25, 16)]);
      } else if (rest) out.push([0, clamp(Number(rest[1]) || 1, 0.25, 16)]);
    });
    return out;
  }
  /**
   * Asks the runtime to play a tune, over and over: kit.music(s, "C4 E4 G4:2 - A3"), or up to three voices as a list.
   * Options: tempo (beats a minute, 120), wave ("triangle", "square", "sawtooth" or "sine"), volume (0 to 1), loop
   * (false to play once). The same tune asked for again keeps playing; kit.music(s, null) stops it.
   */
  function music(s, tune, o) {
    var e = fxOf(s);
    o = o || {};
    var voices = tune ? (Array.isArray(tune) ? tune : [tune]).slice(0, 3).map(voiceOf).filter(function (v) { return v.length > 0; }) : [];
    if (!voices.length) {
      e.music = null;
      return s;
    }
    var key = JSON.stringify([tune, o.tempo, o.wave, o.volume, o.loop]);
    if (e.music && e.music.key === key) return s;
    // A voice that starts with ~square (or another wave) plays in that wave, whatever the tune's own is.
    var waves = (Array.isArray(tune) ? tune : [tune]).slice(0, 3).filter(function (v) { return voiceOf(v).length > 0; }).map(function (v) {
      var m = /^\s*~([a-z]+)\s/.exec(String(v));
      return m && WAVES.indexOf(m[1]) >= 0 ? m[1] : "";
    });
    e.music = { key: key, n: ++e.n, voices: voices, waves: waves, tempo: clamp(Number(o.tempo) || 120, 40, 240), wave: WAVES.indexOf(o.wave) >= 0 ? o.wave : "triangle", volume: o.volume === undefined ? 0.5 : clamp(Number(o.volume) || 0, 0, 1), loop: o.loop !== false };
    return s;
  }

  // ---- Paths and cells: finding ways and patterns on a grid ----

  var STEPS4 = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  var STEPS8 = STEPS4.concat([[1, 1], [-1, 1], [-1, -1], [1, -1]]);
  var PATH_MAX = 6400;
  /**
   * The shortest way across a grid of w by h cells, from [x, y] to [x, y], as a list of cells that starts after
   * `from` and ends on `to`; [] when they are the same cell, null when there is no way. blocked(x, y) says which
   * cells cannot be entered. Options: diagonal (true to step corner to corner).
   */
  function pathFind(w, h, from, to, blocked, o) {
    var steps = o && o.diagonal ? STEPS8 : STEPS4;
    w = Math.floor(w);
    h = Math.floor(h);
    if (!(w > 0 && h > 0) || w * h > PATH_MAX) return null;
    var inGrid = function (x, y) { return x >= 0 && y >= 0 && x < w && y < h; };
    if (!inGrid(from[0], from[1]) || !inGrid(to[0], to[1])) return null;
    var start = from[1] * w + from[0];
    var goal = to[1] * w + to[0];
    if (start === goal) return [];
    var cost = {};
    var came = {};
    var open = [[0, start]];
    cost[start] = 0;
    while (open.length) {
      // The open list is small on a game's grid: the cheapest is found by a pass.
      var bi = 0;
      for (var i = 1; i < open.length; i++) if (open[i][0] < open[bi][0]) bi = i;
      var at = open.splice(bi, 1)[0][1];
      if (at === goal) break;
      var ax = at % w;
      var ay = Math.floor(at / w);
      for (var k = 0; k < steps.length; k++) {
        var nx = ax + steps[k][0];
        var ny = ay + steps[k][1];
        if (!inGrid(nx, ny)) continue;
        var n = ny * w + nx;
        if (n !== goal && blocked && blocked(nx, ny)) continue;
        if (n === goal && blocked && blocked(nx, ny)) continue;
        var c = cost[at] + (k < 4 ? 1 : 1.414);
        if (cost[n] !== undefined && cost[n] <= c) continue;
        cost[n] = c;
        came[n] = at;
        var dx = Math.abs(nx - to[0]);
        var dy = Math.abs(ny - to[1]);
        open.push([c + (steps.length > 4 ? Math.max(dx, dy) + 0.414 * Math.min(dx, dy) : dx + dy), n]);
      }
    }
    if (came[goal] === undefined) return null;
    var out = [];
    for (var p = goal; p !== start; p = came[p]) out.unshift([p % w, Math.floor(p / w)]);
    return out;
  }
  /**
   * How many steps every cell is from a cell (or from the nearest of a list of cells): rows of numbers, -1 where
   * there is no way. For many chasers of one target: each steps to its neighbour with the lowest number.
   */
  function pathReach(w, h, from, blocked, max) {
    var dist = grid(w, h, -1);
    var queue = [];
    (Array.isArray(from[0]) ? from : [from]).forEach(function (c) {
      if (c[0] >= 0 && c[1] >= 0 && c[0] < w && c[1] < h && w * h <= PATH_MAX) {
        dist[c[1]][c[0]] = 0;
        queue.push(c);
      }
    });
    max = max === undefined ? Infinity : Number(max);
    for (var i = 0; i < queue.length; i++) {
      var d = dist[queue[i][1]][queue[i][0]];
      if (d >= max) continue;
      for (var k = 0; k < 4; k++) {
        var nx = queue[i][0] + STEPS4[k][0];
        var ny = queue[i][1] + STEPS4[k][1];
        if (nx < 0 || ny < 0 || nx >= w || ny >= h || dist[ny][nx] >= 0 || (blocked && blocked(nx, ny))) continue;
        dist[ny][nx] = d + 1;
        queue.push([nx, ny]);
      }
    }
    return dist;
  }
  /** The cells on a straight line between two cells, both included. */
  function pathLine(x0, y0, x1, y1) {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    var out = [];
    var dx = Math.abs(x1 - x0);
    var dy = -Math.abs(y1 - y0);
    var sx = x0 < x1 ? 1 : -1;
    var sy = y0 < y1 ? 1 : -1;
    var err = dx + dy;
    for (var n = 0; n < 2000; n++) {
      out.push([x0, y0]);
      if (x0 === x1 && y0 === y1) break;
      var e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
    return out;
  }
  /** Whether nothing blocked stands between two cells (the two cells themselves do not count). */
  function pathSight(x0, y0, x1, y1, blocked) {
    var cells = pathLine(x0, y0, x1, y1);
    for (var i = 1; i < cells.length - 1; i++) if (blocked(cells[i][0], cells[i][1])) return false;
    return true;
  }
  var path = Object.freeze({ find: pathFind, reach: pathReach, line: pathLine, sight: pathSight });

  function blank(v, empty) {
    return v === empty || v === undefined || v === null;
  }
  /**
   * The rows and columns of `min` or more equal cells in a row (3 by default): [[[x, y], ...], ...]. For matching
   * games. `empty` is the value of a cell with nothing in it (0).
   */
  function cellRuns(g, min, empty) {
    min = Math.max(2, Math.floor(Number(min) || 3));
    if (empty === undefined) empty = 0;
    var out = [];
    var h = g.length;
    var w = h ? g[0].length : 0;
    var scan = function (len, at) {
      var run = [];
      for (var i = 0; i <= len; i++) {
        var c = i < len ? at(i) : null;
        if (c && run.length && g[c[1]][c[0]] === g[run[0][1]][run[0][0]] && !blank(g[c[1]][c[0]], empty)) { run.push(c); continue; }
        if (run.length >= min) out.push(run);
        run = c && !blank(g[c[1]][c[0]], empty) ? [c] : [];
      }
    };
    for (var y = 0; y < h; y++) scan(w, function (i) { return [i, y]; });
    for (var x = 0; x < w; x++) scan(h, function (i) { return [x, i]; });
    return out;
  }
  /** The cells joined to x, y that hold the same value, side by side: [[x, y], ...]. */
  function cellFlood(g, x, y) {
    var h = g.length;
    var w = h ? g[0].length : 0;
    if (x < 0 || y < 0 || x >= w || y >= h) return [];
    var v = g[y][x];
    var seen = {};
    var out = [[x, y]];
    seen[y * w + x] = true;
    for (var i = 0; i < out.length; i++) {
      for (var k = 0; k < 4; k++) {
        var nx = out[i][0] + STEPS4[k][0];
        var ny = out[i][1] + STEPS4[k][1];
        if (nx < 0 || ny < 0 || nx >= w || ny >= h || seen[ny * w + nx] || g[ny][nx] !== v) continue;
        seen[ny * w + nx] = true;
        out.push([nx, ny]);
      }
    }
    return out;
  }
  /** Lets every cell fall down into the empty cells below it. Changes the grid; returns how many cells moved. */
  function cellFall(g, empty) {
    if (empty === undefined) empty = 0;
    var moved = 0;
    var h = g.length;
    var w = h ? g[0].length : 0;
    for (var x = 0; x < w; x++) {
      var floor = h - 1;
      for (var y = h - 1; y >= 0; y--) {
        if (blank(g[y][x], empty)) continue;
        if (y !== floor) {
          g[floor][x] = g[y][x];
          g[y][x] = empty;
          moved++;
        }
        floor--;
      }
    }
    return moved;
  }
  /** The cells beside a cell that are on the grid: [[x, y], ...]; with `diagonal`, the corners too. */
  function cellAround(g, x, y, diagonal) {
    var h = g.length;
    var w = h ? g[0].length : 0;
    return (diagonal ? STEPS8 : STEPS4).map(function (s) { return [x + s[0], y + s[1]]; }).filter(function (c) { return c[0] >= 0 && c[1] >= 0 && c[0] < w && c[1] < h; });
  }
  var cells = Object.freeze({ runs: cellRuns, flood: cellFlood, fall: cellFall, around: cellAround });

  // ---- Think: an opponent for a two-player board game ----

  var THINK_MAX = 20000;
  /**
   * The best move for `player` (1 or 2) in a game of turns, by looking ahead. The game is described by functions:
   * moves(position, player) lists the moves, play(position, move, player) returns the NEW position (it must not
   * change the old one), score(position, player) says how good a position is for a player (higher is better; a won
   * game should score very high), and over(position) says whether the game has ended. Options: depth (how many turns
   * ahead, 4), rand (to pick among equally good moves). Returns { move, score }; move is null when there is none.
   * It stops looking after 20,000 positions, so a step stays quick: use a lower depth for a game with many moves.
   */
  function thinkBest(position, player, game, o) {
    o = o || {};
    var depth = clamp(Math.floor(Number(o.depth) || 4), 1, 12);
    var budget = { n: THINK_MAX };
    var other = function (p) { return p === 1 ? 2 : 1; };
    var look = function (pos, who, d, lo, hi) {
      budget.n--;
      if (d === 0 || budget.n <= 0 || game.over(pos)) return game.score(pos, who) - game.score(pos, other(who));
      var list = game.moves(pos, who);
      if (!list.length) return game.score(pos, who) - game.score(pos, other(who));
      var best = -Infinity;
      for (var i = 0; i < list.length; i++) {
        // A win sooner is better than the same win later.
        var v = -look(game.play(pos, list[i], who), other(who), d - 1, -hi, -lo) * 0.99;
        if (v > best) best = v;
        if (v > lo) lo = v;
        if (lo >= hi) break;
      }
      return best;
    };
    var list = game.over(position) ? [] : game.moves(position, player);
    var out = { move: null, score: 0 };
    var top = -Infinity;
    var ties = [];
    for (var i = 0; i < list.length; i++) {
      var v = -look(game.play(position, list[i], player), other(player), depth - 1, -Infinity, Infinity);
      if (v > top + 1e-9) { top = v; ties = [list[i]]; }
      else if (Math.abs(v - top) <= 1e-9) ties.push(list[i]);
    }
    if (ties.length) {
      out.move = o.rand ? ties[Math.floor(o.rand() * ties.length)] : ties[0];
      out.score = top;
    }
    return out;
  }
  var think = Object.freeze({ best: thinkBest, max: THINK_MAX });

  // ---- Cards: a deck, and a card as shapes ----

  var SUITS = ["spades", "hearts", "diamonds", "clubs"];
  var RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
  var PIPS = { spades: "♠", hearts: "♥", diamonds: "♦", clubs: "♣" };
  /** The 52 cards in order: [{ rank: 1 to 13, suit: "spades" | "hearts" | "diamonds" | "clubs" }, ...]. Shuffle it with kit.shuffle. */
  function deck() {
    var out = [];
    SUITS.forEach(function (suit) {
      for (var rank = 1; rank <= 13; rank++) out.push({ rank: rank, suit: suit });
    });
    return out;
  }
  function cardRed(card) {
    return card.suit === "hearts" || card.suit === "diamonds";
  }
  /** A card's short name ("A", "10", "K") and its full one ("Ace of spades"). */
  function cardName(card, long) {
    var r = RANKS[clamp(Math.floor(card.rank), 1, 13) - 1];
    if (!long) return r;
    return ({ A: "Ace", J: "Jack", Q: "Queen", K: "King" }[r] || r) + " of " + card.suit;
  }
  /**
   * A card as shapes, w wide and h high with its corner at x, y. Options: down (true shows the back), lit (true puts
   * an accent edge round it, for the chosen card), back (the colour of the back). A card with no rank is an empty place.
   */
  function cardDraw(card, x, y, w, h, o) {
    o = o || {};
    var r = Math.max(2, w * 0.12);
    var out = [];
    if (o.lit) out.push(["rect", x - 2, y - 2, w + 4, h + 4, "a1", r + 2]);
    if (!card || !card.rank) return out.concat([["rect", x, y, w, h, "line", r], ["rect", x + 1.5, y + 1.5, w - 3, h - 3, "bg", r]]);
    if (o.down) return out.concat([["rect", x, y, w, h, "#f4f1ea", r], ["rect", x + 2.5, y + 2.5, w - 5, h - 5, o.back || "#3d6fd4", Math.max(1, r - 2)]]);
    var ink = cardRed(card) ? "#c8322d" : "#1c1f26";
    var pip = PIPS[card.suit] || "";
    out.push(["rect", x, y, w, h, "#f4f1ea", r]);
    out.push(["text", x + w * 0.24, y + h * 0.17, cardName(card), ink, Math.max(5, w * 0.3)]);
    out.push(["text", x + w * 0.24, y + h * 0.37, pip, ink, Math.max(5, w * 0.26)]);
    out.push(["text", x + w * 0.56, y + h * 0.66, pip, ink, Math.max(6, w * 0.56)]);
    return out;
  }
  var cards = Object.freeze({ deck: deck, red: cardRed, name: cardName, draw: cardDraw, suits: SUITS.slice() });

  // ---- Balls: round things that roll, bounce and knock each other ----

  /** A ball: { x, y, r, vx, vy, m }. Options: vx, vy, m (its weight, 1), still (true for a peg that never moves). */
  function ball(x, y, r, o) {
    o = o || {};
    return { x: x, y: y, r: r, vx: Number(o.vx) || 0, vy: Number(o.vy) || 0, m: Math.max(0.01, Number(o.m) || 1), still: Boolean(o.still) };
  }
  /**
   * One step for a list of balls. Options: gravity (units a second, squared), bounce (0 to 1: how much speed a hit
   * keeps, 0.9), drag (0 to 1: the share of speed lost each second, for a table: 0), bounds ({ x, y, w, h }: the
   * walls round them), boxes ([{ x, y, w, h }]: things that do not move). Returns the hits of this step,
   * [{ a, b, speed }]: a is a ball's place in the list; b is another ball's, or "wall" or "box".
   */
  function ballsStep(list, o) {
    o = o || {};
    var g = Number(o.gravity) || 0;
    var keep = o.bounce === undefined ? 0.9 : clamp(Number(o.bounce) || 0, 0, 1);
    var slow = Math.pow(1 - clamp(Number(o.drag) || 0, 0, 0.999), 1 / 120);
    var bounds = o.bounds;
    var boxes = o.boxes || [];
    var found = [];
    var n = Math.min(list.length, 120);
    // Two half steps, so fast balls meet instead of passing through.
    for (var half = 0; half < 2; half++) {
      for (var i = 0; i < n; i++) {
        var a = list[i];
        if (a.still) continue;
        a.vy += g / 120;
        a.vx *= slow;
        a.vy *= slow;
        var cap = a.r * 100;
        a.x += clamp(a.vx, -cap, cap) / 120;
        a.y += clamp(a.vy, -cap, cap) / 120;
        if (bounds) {
          var was = found.length;
          if (a.x - a.r < bounds.x && a.vx < 0) { a.x = bounds.x + a.r; found.push({ a: i, b: "wall", speed: -a.vx }); a.vx = -a.vx * keep; }
          if (a.x + a.r > bounds.x + bounds.w && a.vx > 0) { a.x = bounds.x + bounds.w - a.r; found.push({ a: i, b: "wall", speed: a.vx }); a.vx = -a.vx * keep; }
          if (a.y - a.r < bounds.y && a.vy < 0) { a.y = bounds.y + a.r; found.push({ a: i, b: "wall", speed: -a.vy }); a.vy = -a.vy * keep; }
          if (a.y + a.r > bounds.y + bounds.h && a.vy > 0) { a.y = bounds.y + bounds.h - a.r; found.push({ a: i, b: "wall", speed: a.vy }); a.vy = -a.vy * keep; }
          // A ball resting on the floor stays there instead of trembling.
          if (found.length > was && g && Math.abs(a.vy) < g / 40) a.vy = 0;
        }
        for (var k = 0; k < boxes.length; k++) {
          var bx = boxes[k];
          var px = clamp(a.x, bx.x, bx.x + bx.w);
          var py = clamp(a.y, bx.y, bx.y + bx.h);
          var ox = a.x - px;
          var oy = a.y - py;
          var d2 = ox * ox + oy * oy;
          if (d2 >= a.r * a.r) continue;
          var d = Math.sqrt(d2);
          var nx, ny;
          if (d > 0.0001) { nx = ox / d; ny = oy / d; }
          else {
            // The centre is inside the box: out by the nearest side.
            var l = a.x - bx.x, r = bx.x + bx.w - a.x, t = a.y - bx.y, u = bx.y + bx.h - a.y;
            var m = Math.min(l, r, t, u);
            nx = m === l ? -1 : m === r ? 1 : 0;
            ny = m === t ? -1 : m === u ? 1 : 0;
            if (nx) ny = 0;
            d = -m;
          }
          a.x += nx * (a.r - d);
          a.y += ny * (a.r - d);
          var vn = a.vx * nx + a.vy * ny;
          if (vn < 0) {
            a.vx -= (1 + keep) * vn * nx;
            a.vy -= (1 + keep) * vn * ny;
            found.push({ a: i, b: "box", speed: -vn });
          }
        }
      }
      for (i = 0; i < n; i++) {
        for (var j = i + 1; j < n; j++) {
          var p = list[i];
          var q = list[j];
          if (p.still && q.still) continue;
          var ddx = q.x - p.x;
          var ddy = q.y - p.y;
          var reach = p.r + q.r;
          var dd = ddx * ddx + ddy * ddy;
          if (dd >= reach * reach) continue;
          var dist2 = Math.sqrt(dd) || 0.0001;
          var ux = ddx / dist2;
          var uy = ddy / dist2;
          var wp = p.still ? 0 : 1 / p.m;
          var wq = q.still ? 0 : 1 / q.m;
          var push = (reach - dist2) / (wp + wq);
          p.x -= ux * push * wp;
          p.y -= uy * push * wp;
          q.x += ux * push * wq;
          q.y += uy * push * wq;
          var closing = (p.vx - q.vx) * ux + (p.vy - q.vy) * uy;
          if (closing <= 0) continue;
          var jolt = ((1 + keep) * closing) / (wp + wq);
          p.vx -= jolt * wp * ux;
          p.vy -= jolt * wp * uy;
          q.vx += jolt * wq * ux;
          q.vy += jolt * wq * uy;
          found.push({ a: i, b: j, speed: closing });
        }
      }
    }
    return found;
  }
  /** Whether every ball has all but stopped: the moment to let the player shoot again. */
  function ballsRest(list, speed) {
    speed = Number(speed) || 4;
    return list.every(function (b) { return b.still || Math.abs(b.vx) + Math.abs(b.vy) < speed; });
  }
  var balls = Object.freeze({ ball: ball, step: ballsStep, rest: ballsRest });

  // ---- UI: buttons on the board, for menus, level pickers and boards you tap ----

  /** n boxes of height h in a column inside a box, `gap` apart, from the top (or from the bottom with o.bottom). */
  function uiColumn(box, n, h, gap, o) {
    gap = gap === undefined ? 6 : gap;
    var y = o && o.bottom ? box.y + box.h - n * h - (n - 1) * gap : box.y;
    var out = [];
    for (var i = 0; i < n; i++) out.push({ x: box.x, y: y + i * (h + gap), w: box.w, h: h });
    return out;
  }
  /** cols by rows boxes filling a box, `gap` apart, row by row. */
  function uiGrid(box, cols, rows, gap) {
    gap = gap === undefined ? 6 : gap;
    var w = (box.w - gap * (cols - 1)) / cols;
    var h = (box.h - gap * (rows - 1)) / rows;
    var out = [];
    for (var r = 0; r < rows; r++) for (var c = 0; c < cols; c++) out.push({ x: box.x + c * (w + gap), y: box.y + r * (h + gap), w: w, h: h });
    return out;
  }
  /**
   * Which of the boxes the player chose this step, or -1. Arrows move a highlight kept in state.pick (o.cols says how
   * many boxes a row holds, so up and down move by a row), the action key takes it, and a tap takes the box under it.
   */
  function uiPick(s, input, boxes, o) {
    var n = boxes.length;
    if (!n) return -1;
    var cols = Math.max(1, Math.floor((o && o.cols) || 1));
    var at = clamp(Math.floor(Number(s.pick) || 0), 0, n - 1);
    if (cols === 1) {
      if (input.hit.down || input.hit.right) at = (at + 1) % n;
      if (input.hit.up || input.hit.left) at = (at + n - 1) % n;
    } else {
      if (input.hit.right) at = (at + 1) % n;
      if (input.hit.left) at = (at + n - 1) % n;
      if (input.hit.down && at + cols < n) at += cols;
      if (input.hit.up && at - cols >= 0) at -= cols;
    }
    s.pick = at;
    var p = input.pointer;
    if (p && p.hit) {
      for (var i = 0; i < n; i++) if (inside(p, boxes[i])) { s.pick = i; return i; }
    }
    return input.hit.a ? at : -1;
  }
  /** Buttons as shapes: one for each box, with its label; `pick` is the highlighted one. Options: size, fill, ink, accent, onAccent, radius. */
  function uiButtons(boxes, labels, pick, o) {
    o = o || {};
    var out = [];
    boxes.forEach(function (b, i) {
      var on = i === pick;
      out.push(["rect", b.x, b.y, b.w, b.h, on ? o.accent || "a1" : o.fill || "card2", o.radius === undefined ? 6 : o.radius]);
      var label = labels && labels[i] !== undefined ? String(labels[i]) : "";
      if (label) out.push(["text", b.x + b.w / 2, b.y + b.h / 2, label, on ? o.onAccent || "ink" : o.ink || "fg", o.size || Math.min(13, Math.max(7, b.h * 0.42))]);
    });
    return out;
  }
  var ui = Object.freeze({ column: uiColumn, grid: uiGrid, pick: uiPick, buttons: uiButtons });

  // ---- Tweens: a value that glides from one number to another, kept in the state ----

  var TWEEN_MAX = 64;
  /**
   * Starts a glide called `name` from one number to another over some seconds: kit.tween.to(s, "drop", 0, 120, 0.3,
   * "bounce"). The eases are those of kit.ease ("out" by default). It lives in s.tweens, so a replay shows the same.
   */
  function tweenTo(s, name, from, to, secs, how) {
    if (!s.tweens || typeof s.tweens !== "object") s.tweens = {};
    name = String(name);
    if (!Object.prototype.hasOwnProperty.call(s.tweens, name) && Object.keys(s.tweens).length >= TWEEN_MAX) return s;
    s.tweens[name] = { from: Number(from) || 0, to: Number(to) || 0, t: 0, d: Math.max(1, Math.round(clamp(Number(secs) || 0, 0, 30) * 60)), ease: typeof ease[how] === "function" ? how : "out" };
    return s;
  }
  /** Moves every glide on by one step: call it once in step. */
  function tweenStep(s) {
    var t = s.tweens;
    if (t) for (var k in t) if (Object.prototype.hasOwnProperty.call(t, k) && t[k].t < t[k].d) t[k].t++;
    return s;
  }
  /** Where a glide is now; `dflt` when there is none by that name. */
  function tweenAt(s, name, dflt) {
    var t = s.tweens && Object.prototype.hasOwnProperty.call(s.tweens, name) ? s.tweens[name] : null;
    if (!t) return dflt === undefined ? 0 : dflt;
    return t.from + (t.to - t.from) * ease[t.ease](t.t / t.d);
  }
  /** Whether a glide has arrived (or was never started). */
  function tweenDone(s, name) {
    var t = s.tweens && Object.prototype.hasOwnProperty.call(s.tweens, name) ? s.tweens[name] : null;
    return !t || t.t >= t.d;
  }
  /** Forgets a glide, or all of them without a name. */
  function tweenClear(s, name) {
    if (!s.tweens) return s;
    if (name === undefined) s.tweens = {};
    else delete s.tweens[name];
    return s;
  }
  var tween = Object.freeze({ to: tweenTo, step: tweenStep, at: tweenAt, done: tweenDone, clear: tweenClear });

  // ---- Scenes: skies, light and weather from a few shapes ----

  /** A hex colour as six digits, or null for a theme colour. */
  function hex6(c) {
    var m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(c));
    return m ? "#" + (m[1].length === 3 ? m[1].replace(/./g, "$&$&") : m[1]) : null;
  }
  /** A sky: a rect that fades from one colour at the top to another at the bottom. */
  function sceneSky(w, h, top, bottom) {
    return ["grad", 0, 0, w, h, top, bottom];
  }
  /** `count` stars over w by h that twinkle with the time t (in steps). The same stars for the same seed. */
  function sceneStars(w, h, count, t, colour, seed) {
    var out = [];
    seed = Number(seed) || 1;
    count = clamp(Math.floor(Number(count) || 0), 0, 120);
    for (var i = 0; i < count; i++) {
      var tw = 0.5 + 0.5 * Math.sin((Number(t) || 0) / 30 + hash(seed + i * 3.1) * 40);
      out.push(["circle", Math.round(hash(seed + i) * w * 10) / 10, Math.round(hash(seed + i + 0.5) * h * 10) / 10, 0.4 + hash(seed + i * 7.7) * 0.9 * (0.6 + 0.4 * tw), fade(colour || "#ffffff", 0.35 + 0.65 * tw)]);
    }
    return out;
  }
  /**
   * A ridge of hills as one shape, w wide, its top around `top` and its foot at `bottom`. `scroll` moves it sideways:
   * pass the camera's x times a factor below 1 and far hills move slower than near ones. Options: height (how tall
   * the hills are, 20), length (of a hill, 80), seed, step (the width of a segment, 8).
   */
  function sceneRidge(w, top, bottom, colour, scroll, o) {
    o = o || {};
    var amp = Number(o.height) || 20;
    var len = Math.max(8, Number(o.length) || 80);
    var seed = Number(o.seed) || 1;
    var step = clamp(Number(o.step) || 8, 2, 64);
    var pts = [0, bottom];
    for (var x = 0; x <= w + step; x += step) {
      var u = (x + (Number(scroll) || 0)) / len;
      var y = Math.sin(u * 1.0 + seed * 1.7) * 0.5 + Math.sin(u * 2.3 + seed * 4.1) * 0.3 + Math.sin(u * 4.7 + seed * 9.3) * 0.2;
      pts.push(Math.min(x, w), Math.round((top + amp * 0.5 - y * amp * 0.5) * 10) / 10);
    }
    pts.push(w, bottom);
    return ["poly", colour].concat(pts);
  }
  /** Rain as short lines that fall with the time t. Options: colour, slant (pixels sideways per fall, -3), length (7), speed (6), seed. */
  function sceneRain(w, h, count, t, o) {
    o = o || {};
    var out = [];
    var seed = Number(o.seed) || 1;
    var slant = o.slant === undefined ? -3 : Number(o.slant) || 0;
    var len = Number(o.length) || 7;
    var speed = Number(o.speed) || 6;
    count = clamp(Math.floor(Number(count) || 0), 0, 150);
    for (var i = 0; i < count; i++) {
      var fall = ((Number(t) || 0) * speed * (0.7 + hash(seed + i * 2.3) * 0.6) + hash(seed + i) * (h + 40)) % (h + 40);
      var x = (hash(seed + i * 5.9) * (w + 40) + (fall / len) * slant) % (w + 40) - 20;
      if (x < -20) x += w + 40;
      var y = fall - 20;
      out.push(["line", Math.round(x * 10) / 10, Math.round(y * 10) / 10, Math.round((x + slant) * 10) / 10, Math.round((y + len) * 10) / 10, o.colour || "#9fb6d480", 1]);
    }
    return out;
  }
  /** A light: a soft halo with a brighter heart. `strength` is 0 to 1. For lamps, fires, moons and magic. */
  function sceneLight(x, y, r, colour, strength) {
    strength = strength === undefined ? 0.8 : clamp(Number(strength) || 0, 0, 1);
    return [["glow", x, y, r, colour, strength * 0.55], ["glow", x, y, r * 0.45, colour, strength]];
  }
  /** Darkness over the whole board, `amount` from 0 to 1: draw it before the lights. */
  function sceneDark(w, h, amount, colour) {
    return ["rect", 0, 0, w, h, fade(hex6(colour) || "#000814", clamp(Number(amount) || 0, 0, 1))];
  }
  var scene = Object.freeze({ sky: sceneSky, stars: sceneStars, ridge: sceneRidge, rain: sceneRain, light: sceneLight, dark: sceneDark });

  // ---- Bots: a player written in code, for demos and for proof that a game can be finished ----

  var BOT_KEYS = ["left", "right", "up", "down", "a", "back"];
  /**
   * Turns what a bot wants to hold into the input a step gets, the way a person's fingers would: a key that goes
   * down is a hit once, and a pointer that goes down, moves and comes up gives hit, fromX, fromY and up. `memory` is
   * an object kept between steps (start it as {}); `want` is { left, right, up, down, a, back, typed: "A", pointer: { x, y, down } }.
   * The runtime and the checker call this for a game's bot(state); a test can too.
   */
  function botInput(memory, want) {
    want = want && typeof want === "object" ? want : {};
    if (!memory.held) {
      memory.held = { left: false, right: false, up: false, down: false, a: false, back: false };
      memory.ptr = { x: 0, y: 0, down: false, fromX: 0, fromY: 0 };
    }
    var out = { hit: {} };
    BOT_KEYS.forEach(function (k) {
      var on = want[k] === true;
      out[k] = on;
      out.hit[k] = on && !memory.held[k];
      memory.held[k] = on;
    });
    var p = want.pointer && typeof want.pointer === "object" ? want.pointer : null;
    var q = memory.ptr;
    var was = q.down;
    if (p) {
      q.x = Number(p.x) || 0;
      q.y = Number(p.y) || 0;
    }
    q.down = Boolean(p && p.down === true);
    if (q.down && !was) {
      q.fromX = q.x;
      q.fromY = q.y;
    }
    out.pointer = { x: q.x, y: q.y, down: q.down, hit: q.down && !was, up: was && !q.down, fromX: q.fromX, fromY: q.fromY };
    // A game with letters: true: the bot types one letter a step, as `typed`.
    out.typed = typeof want.typed === "string" && /^[A-Za-z]$/.test(want.typed) ? want.typed.toUpperCase() : "";
    return out;
  }
  /**
   * For a bot that wants to press, not hold: gives `want` on one step and nothing on the next, so every press is a
   * new hit. It counts in state.botBeat, which the game must leave alone.
   */
  function botPulse(s, want) {
    s.botBeat = (Number(s.botBeat) || 0) + 1;
    return s.botBeat % 2 === 1 ? want : {};
  }
  var bot = Object.freeze({ input: botInput, pulse: botPulse, keys: BOT_KEYS.slice() });

  // ---- Days and word lists (2.4) ----
  // start(rand, saved, info) gets info.day: today on the player's own calendar, as a count of days since 1 January
  // 2000 (day 0). It is a number the page hands in, like the random seed, so a game stays a pure function and the
  // checker can play any day. kit.days turns it into a date and a day's own random numbers.
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  /** The date of a day number: { year, month (1 to 12), date, weekday (0 Monday to 6 Sunday) }. */
  function dayDate(day) {
    var z = Math.floor(Number(day) || 0) + 10957 + 719468; // days since 0000-03-01 (H. Hinnant's civil_from_days)
    var era = Math.floor(z / 146097);
    var doe = z - era * 146097;
    var yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
    var doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
    var mp = Math.floor((5 * doy + 2) / 153);
    var d = doy - Math.floor((153 * mp + 2) / 5) + 1;
    var m = mp < 10 ? mp + 3 : mp - 9;
    var y = yoe + era * 400 + (m <= 2 ? 1 : 0);
    var wd = (((Math.floor(Number(day) || 0) + 5) % 7) + 7) % 7; // 1 January 2000 was a Saturday
    return { year: y, month: m, date: d, weekday: wd };
  }
  /** The day number of a date: the other way round. */
  function dayOf(year, month, date) {
    var y = Math.floor(year) - (month <= 2 ? 1 : 0);
    var era = Math.floor(y / 400);
    var yoe = y - era * 400;
    var mp = (Math.floor(month) + 9) % 12;
    var doy = Math.floor((153 * mp + 2) / 5) + Math.floor(date) - 1;
    var doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
    return era * 146097 + doe - 719468 - 10957;
  }
  /** A short label: "Wed 16 Dec 2026". */
  function dayLabel(day) {
    var d = dayDate(day);
    return WEEKDAYS[d.weekday] + " " + d.date + " " + MONTHS[d.month - 1] + " " + d.year;
  }
  /** The random numbers of a day (and an optional salt): the same for every player, so a daily puzzle is shared. */
  function dayRand(day, salt) {
    var a = (Math.floor(Number(day) || 0) * 2654435761 + (Math.floor(Number(salt) || 0) + 1) * 40503) >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  /** A streak kept in a save: { day, streak } after playing on `day`. Yesterday's goes on, an older one starts again. */
  function dayStreak(save, day) {
    var last = save && typeof save.day === "number" ? save.day : null;
    var n = save && typeof save.streak === "number" && save.streak >= 0 ? Math.floor(save.streak) : 0;
    if (last === day) return { day: day, streak: Math.max(1, n) };
    return { day: day, streak: last === day - 1 ? n + 1 : 1 };
  }
  var days = Object.freeze({ date: dayDate, of: dayOf, label: dayLabel, rand: dayRand, streak: dayStreak, weekdays: WEEKDAYS.slice(), months: MONTHS.slice() });

  /**
   * A word list from text (ctx.data, or a part of it): one word to a line, or separated by spaces; lines that start
   * with # are notes. Words are kept upper case. Returns { has(word), size, words }, where words is the list in its order, without repeats.
   */
  function wordSet(text, opts) {
    opts = opts || {};
    var min = opts.min || 1;
    var max = opts.max || 32;
    var seen = Object.create(null);
    var list = [];
    String(text || "").replace(/^[ \t]*#.*$/gm, "").split(/[\s,]+/).forEach(function (w) {
      if (!w) return;
      w = w.toUpperCase();
      if (w.length < min || w.length > max || !/^[A-Z]+$/.test(w) || seen[w]) return;
      seen[w] = true;
      list.push(w);
    });
    return Object.freeze({
      has: function (w) {
        return typeof w === "string" && seen[w.toUpperCase()] === true;
      },
      size: list.length,
      words: list,
    });
  }
  /** The text of a section of ctx.data: the lines after "[name]" up to the next "[...]" line. "" when there is none. */
  function dataPart(text, name) {
    var lines = String(text || "").split("\n");
    var out = [];
    var on = false;
    for (var i = 0; i < lines.length; i++) {
      var m = /^\[([A-Za-z0-9_-]{1,32})\]\s*$/.exec(lines[i]);
      if (m) {
        if (on) break;
        on = m[1] === name;
      } else if (on) out.push(lines[i]);
    }
    return out.join("\n");
  }

  var kit = {
    version: 2.5,
    days: days,
    words: wordSet,
    part: dataPart,
    fx: fx,
    sfx: sfx,
    pointer: pointer,
    physics: physics,
    tiles: tiles,
    pixel: pixel,
    ease: ease,
    rules: rules,
    story: story,
    music: music,
    scene: scene,
    bot: bot,
    tween: tween,
    path: path,
    cells: cells,
    think: think,
    cards: cards,
    balls: balls,
    ui: ui,
    sounds: SOUNDS.slice(),
    d3: d3,
    clamp: clamp,
    lerp: lerp,
    dist: dist,
    overlap: overlap,
    circleBox: circleBox,
    grid: grid,
    int: int,
    pick: pick,
    shuffle: shuffle,
    steps: steps,
    timer: timer,
    tick: tick,
    secondsLeft: secondsLeft,
    shape: shape,
  };
  root.GamesKit = Object.freeze(kit);
})(typeof globalThis !== "undefined" ? globalThis : this);
