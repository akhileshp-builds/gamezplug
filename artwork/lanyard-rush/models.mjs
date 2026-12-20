#!/usr/bin/env node
// Lanyard Rush's models, written as Wavefront .obj files with their .mtl, in the layout Blender's export uses (the kit
// turns the file's z round, so a model is written here in the game's own axes: x to the right, y up, z forward).
// Blender is not needed: this script only writes text.
//
//   node artwork/lanyard-rush/models.mjs            writes the .obj and .mtl files beside this file
//   npm run models -- lanyard-rush                   packs them into games/lanyard-rush/data.txt for kit.three.obj
//
// Every model is small on purpose: a frame holds at most 20,000 triangles and data.txt 256,000 characters. The game
// gives each one a fallback geometry, so it still starts where a host has no data for it.
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));

/** A model under construction: points (deduplicated), faces with their material. Coordinates are the game's. */
function model(name) {
  const v = [], index = new Map(), faces = [];
  const point = (p) => {
    const key = p.map((x) => x.toFixed(3)).join(" ");
    if (!index.has(key)) {
      index.set(key, v.length);
      v.push(p);
    }
    return index.get(key);
  };
  /** A flat face: its corners (any order) and the way it faces (outward). Written counter-clockwise from outside. */
  const face = (corners, out, mat) => {
    const n = out || [0, 0, 0];
    const [a, b, c] = corners;
    const cr = [
      (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]),
      (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]),
      (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]),
    ];
    const dot = cr[0] * n[0] + cr[1] * n[1] + cr[2] * n[2];
    // The file's z comes towards the viewer, so a face that turns towards its outward way in the game's axes is written
    // the other way round: the kit turns every face back, and its normal then points out.
    const list = dot > 0 ? corners.slice().reverse() : corners;
    if (Math.abs(dot) < 1e-9) throw new Error(name + ": a face that does not face its way");
    faces.push({ v: list.map(point), mat });
  };
  /** A box by its centre and size. */
  const box = (c, s, mat, skip) => {
    const [x, y, z] = c, [w, h, d] = s.map((q) => q / 2);
    const p = (sx, sy, sz) => [x + sx * w, y + sy * h, z + sz * d];
    if (!(skip & 1)) face([p(-1, 1, -1), p(1, 1, -1), p(1, 1, 1), p(-1, 1, 1)], [0, 1, 0], mat);
    if (!(skip & 2)) face([p(-1, -1, -1), p(1, -1, -1), p(1, -1, 1), p(-1, -1, 1)], [0, -1, 0], mat);
    face([p(1, -1, -1), p(1, 1, -1), p(1, 1, 1), p(1, -1, 1)], [1, 0, 0], mat);
    face([p(-1, -1, -1), p(-1, 1, -1), p(-1, 1, 1), p(-1, -1, 1)], [-1, 0, 0], mat);
    face([p(-1, -1, 1), p(1, -1, 1), p(1, 1, 1), p(-1, 1, 1)], [0, 0, 1], mat);
    face([p(-1, -1, -1), p(1, -1, -1), p(1, 1, -1), p(-1, 1, -1)], [0, 0, -1], mat);
  };
  /** A prism: a side profile [[z, y], ...] (counter-clockwise seen from +x) swept from x0 to x1. */
  const prism = (profile, x0, x1, mat) => {
    for (let k = 0; k < profile.length; k++) {
      const a = profile[k], b = profile[(k + 1) % profile.length];
      const mid = profile.reduce((s, q) => [s[0] + q[0] / profile.length, s[1] + q[1] / profile.length], [0, 0]);
      const ez = b[0] - a[0], ey = b[1] - a[1];
      // Outward: the edge's perpendicular that points away from the profile's middle (z, then y).
      const away = [(a[0] + b[0]) / 2 - mid[0], (a[1] + b[1]) / 2 - mid[1]];
      const nz = ey, ny = -ez;
      const sign = nz * away[0] + ny * away[1] >= 0 ? 1 : -1;
      face([[x0, a[1], a[0]], [x1, a[1], a[0]], [x1, b[1], b[0]], [x0, b[1], b[0]]], [0, ny * sign, nz * sign], mat);
    }
    face(profile.map(([z, y]) => [x1, y, z]), [1, 0, 0], mat);
    face(profile.map(([z, y]) => [x0, y, z]), [-1, 0, 0], mat);
  };
  /** A tube (or a cone with r1 = 0) standing on y0, open at both ends. */
  const tube = (c, r0, r1, y0, h, sides, mat) => {
    for (let k = 0; k < sides; k++) {
      const a = (k / sides) * Math.PI * 2, b = ((k + 1) / sides) * Math.PI * 2;
      const p0 = [c[0] + Math.cos(a) * r0, y0, c[2] + Math.sin(a) * r0], p1 = [c[0] + Math.cos(b) * r0, y0, c[2] + Math.sin(b) * r0];
      const p2 = [c[0] + Math.cos(b) * r1, y0 + h, c[2] + Math.sin(b) * r1], p3 = [c[0] + Math.cos(a) * r1, y0 + h, c[2] + Math.sin(a) * r1];
      const m = [(Math.cos(a) + Math.cos(b)) / 2, 0, (Math.sin(a) + Math.sin(b)) / 2];
      if (r1 > 0) face([p0, p1, p2, p3], m, mat);
      else face([p0, p1, p2], m, mat);
    }
  };
  /** A tube lying along x (a wheel). */
  const wheel = (c, r, width, sides, mat) => {
    for (let k = 0; k < sides; k++) {
      const a = (k / sides) * Math.PI * 2, b = ((k + 1) / sides) * Math.PI * 2;
      const p0 = [c[0] - width / 2, c[1] + Math.cos(a) * r, c[2] + Math.sin(a) * r], p1 = [c[0] - width / 2, c[1] + Math.cos(b) * r, c[2] + Math.sin(b) * r];
      const p2 = [c[0] + width / 2, c[1] + Math.cos(b) * r, c[2] + Math.sin(b) * r], p3 = [c[0] + width / 2, c[1] + Math.cos(a) * r, c[2] + Math.sin(a) * r];
      face([p0, p1, p2, p3], [0, (Math.cos(a) + Math.cos(b)) / 2, (Math.sin(a) + Math.sin(b)) / 2], mat);
      face([[c[0] + width / 2, c[1], c[2]], p3, p2], [1, 0, 0], mat);
      face([[c[0] - width / 2, c[1], c[2]], p1, p0], [-1, 0, 0], mat);
    }
  };
  return { v, faces, name, face, box, prism, tube, wheel };
}

/** A colour as picked (#rrggbb) in the linear light numbers of an .mtl, as Blender writes them. */
function linear(hex) {
  return [1, 3, 5].map((k) => {
    const v = parseInt(hex.slice(k, k + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
}

/** Writes <name>.obj and <name>.mtl: every material's colour beside the faces that wear it. */
function write(m, materials) {
  const used = [...new Set(m.faces.map((f) => f.mat))];
  const obj = [`# Lanyard Rush: ${m.name}, made by artwork/lanyard-rush/models.mjs`, `o ${m.name}`, ...m.v.map((p) => `v ${p[0].toFixed(3)} ${p[1].toFixed(3)} ${(-p[2]).toFixed(3)}`)];
  let last = null;
  for (const f of m.faces) {
    if (f.mat !== last) obj.push(`usemtl ${f.mat}`);
    last = f.mat;
    obj.push("f " + f.v.map((i) => i + 1).join(" "));
  }
  const mtl = used.map((k) => `newmtl ${k}\nKd ${linear(materials[k]).map((q) => q.toFixed(4)).join(" ")}`).join("\n");
  writeFileSync(join(HERE, `${m.name}.obj`), obj.join("\n") + "\n");
  writeFileSync(join(HERE, `${m.name}.mtl`), `# Lanyard Rush: ${m.name}\n${mtl}\n`);
  console.log(`${m.name}.obj  ${m.v.length} points, ${m.faces.length} faces, materials: ${used.join(", ")}`);
}

// ---- The car: a coaster car 2.4 wide and 3 long, its floor 0.3 above the rail. The body is white so the game's
// material colours it with the brand; seats, wheels and trim keep their own dark colours.
const car = model("car");
const PAINT = { body: "#ffffff", trim: "#2a2622", seat: "#3a3330", wheel: "#141210", lamp: "#fff2b0", steel: "#dfe3ea", dark: "#8d949e", concrete: "#d9dde3", roof: "#ffffff", strip: "#e9dcb0", wall: "#efe8da", glass: "#2a3a5a", door: "#1e2a40", red: "#c0503a" };
car.box([0, 0.5, 0], [2.0, 0.4, 3.0], "trim");
car.prism([[-1.5, 0.7], [-1.5, 1.1], [-0.7, 1.1], [1.5, 0.78], [1.5, 0.7]], -1.2, 1.2, "body");
car.box([0, 0.82, 1.46], [0.6, 0.14, 0.12], "lamp");
for (const z of [-0.8, 0.2]) {
  for (const x of [-0.5, 0.5]) {
    car.box([x, 1.17, z], [0.7, 0.14, 0.6], "seat");
    car.box([x, 1.42, z - 0.32], [0.7, 0.5, 0.12], "seat");
  }
  car.box([0, 1.5, z + 0.3], [1.9, 0.08, 0.08], "lamp");
  car.box([-0.95, 1.3, z + 0.3], [0.08, 0.42, 0.08], "lamp");
  car.box([0.95, 1.3, z + 0.3], [0.08, 0.42, 0.08], "lamp");
}
for (const z of [-0.9, 0.9]) {
  car.box([0, 0.2, z], [1.4, 0.24, 0.8], "trim");
  for (const x of [-0.95, 0.95]) for (const dz of [-0.25, 0.25]) car.wheel([x, 0.18, z + dz], 0.18, 0.12, 5, "wheel");
}
write(car, PAINT);

// ---- A support column, 1 tall from the ground (the game stretches it to the track): a base plate, a tapering shaft and
// a saddle under the track's spine.
const support = model("support");
support.box([0, 0.01, 0], [1.2, 0.02, 1.2], "dark");
support.tube([0, 0, 0], 0.42, 0.3, 0.02, 0.94, 8, "steel");
support.box([0, 0.98, 0], [1.4, 0.04, 0.7], "dark");
write(support, PAINT);

// ---- The station: a platform beside the track (the track's rail top is the origin, 10 m above the ground), a roof on
// four pillars and a tactile strip along the platform's edge. The roof is white: the game colours it with the brand.
const station = model("station");
station.box([4.2, -4.85, 0], [3, 10.3, 38], "concrete");
station.box([2.95, 0.32, 0], [0.3, 0.04, 38], "strip");
station.box([0, 12.5, 0], [7, 0.5, 30], "roof", 0);
for (const z of [-9, 9]) for (const x of [-3.6, 3.6]) station.box([x, 1.25, z], [0.4, 22.5, 0.4], "steel");
write(station, PAINT);

// ---- An expo hall, 20 wide, 10 high and 30 deep on the ground, with a pitched roof, a band of glass and a door. The
// game stretches it and loads it twice with different roof colours.
const hall = model("hall");
hall.box([0, 5, 0], [20, 10, 30], "wall");
hall.face([[-11, 10, -16], [11, 10, -16], [0, 15, -16]], [0, 0, -1], "red");
hall.face([[-11, 10, 16], [11, 10, 16], [0, 15, 16]], [0, 0, 1], "red");
hall.face([[-11, 10, -16], [-11, 10, 16], [0, 15, 16], [0, 15, -16]], [-1, 1, 0], "red");
hall.face([[11, 10, -16], [11, 10, 16], [0, 15, 16], [0, 15, -16]], [1, 1, 0], "red");
hall.face([[-10.05, 6, -15], [-10.05, 8.6, -15], [-10.05, 8.6, 15], [-10.05, 6, 15]], [-1, 0, 0], "glass");
hall.face([[10.05, 6, -15], [10.05, 8.6, -15], [10.05, 8.6, 15], [10.05, 6, 15]], [1, 0, 0], "glass");
hall.face([[-10, 6, -15.05], [-10, 8.6, -15.05], [10, 8.6, -15.05], [10, 6, -15.05]], [0, 0, -1], "glass");
hall.face([[-10, 6, 15.05], [-10, 8.6, 15.05], [10, 8.6, 15.05], [10, 6, 15.05]], [0, 0, 1], "glass");
hall.face([[-1.6, 0, 15.06], [-1.6, 4, 15.06], [1.6, 4, 15.06], [1.6, 0, 15.06]], [0, 0, 1], "door");
write(hall, PAINT);

// ---- A gate over the track: two pillars and a beam, white so the game colours them.
const gate = model("gate");
for (const x of [-2.7, 2.7]) gate.box([x, 2.8, 0], [0.5, 5.6, 0.5], "steel");
gate.box([0, 5.2, 0], [6, 0.5, 0.5], "steel");
write(gate, PAINT);

// ---- A billboard: a leg and a frame; the game puts the sponsor's picture on a plane over the frame's front.
const board = model("board");
board.box([0, 2.3, 0], [0.5, 4.6, 0.5], "dark");
board.box([0, 4.6, 0], [7.4, 3.6, 0.45], "steel", 2);
write(board, PAINT);
