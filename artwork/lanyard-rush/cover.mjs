#!/usr/bin/env node
// Lanyard Rush's cover, drawn by the game itself: one moment of a ride as kit.three's flat faces, written as an SVG.
//
//   node artwork/lanyard-rush/cover.mjs [step]        writes games/lanyard-rush/cover.svg
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (f) => readFileSync(join(ROOT, f), "utf8");
const box = vm.createContext({});
vm.runInContext(read("framework/kit.js"), box);
vm.runInContext(read("framework/runtime.js"), box);
vm.runInContext(`var game = (function () { ${read("games/lanyard-rush/game.js")}\nreturn game; })();`, box);
const { GamesKit: kit, GamesRuntime: rt } = box;
const g = rt.instance(box.game, "dark", read("games/lanyard-rush/data.txt"), null);

// Ride to the moment with the game's own bot, its hands up for the last half second.
const step = Number(process.argv[2]) || 470, rand = rt.seeded(7), memory = {};
let s = g.start(rand);
for (let n = 0; n < step; n++) s = g.step(s, kit.bot.input(memory, { ...g.bot(s), ...(n > step - 30 ? { a: true } : {}) }), rand) || s;
const frame = g.draw(s), view = frame[0], sun = frame.slice(1, 3).filter((c) => c[0] === "glow" || c[0] === "circle");

// 16:9 out of the board's 4:3: the middle, 4/3 as large. Faces off the cover or too small to see are left out.
const W = 640, H = 360, K = W / g.width, TOP = Number(process.argv[3] ?? 60), r = (v) => Math.round(v * 10) / 10;
const x = (v) => r(Number(v) * K), y = (v) => r((Number(v) - TOP) * K);
const out = [], defs = [];
let ground = false;
const shapes = kit.three.shapes(view), sky = shapes.find((c) => c[0] === "grad");
for (const c of shapes) {
  if (c[0] === "grad") {
    defs.push(`<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c[5]}"/><stop offset="1" stop-color="${c[6]}"/></linearGradient>`);
    out.push(`<rect x="${x(c[1])}" y="${y(c[2])}" width="${r(c[3] * K)}" height="${r(c[4] * K)}" fill="url(#sky)"/>`);
    for (const q of sun) {
      if (q[0] === "glow") defs.push(`<radialGradient id="sun"><stop offset="0" stop-color="${q[4]}" stop-opacity="${r(q[5])}"/><stop offset="1" stop-color="${q[4]}" stop-opacity="0"/></radialGradient>`);
      out.push(`<circle cx="${x(q[1])}" cy="${y(q[2])}" r="${r(q[3] * K)}" fill="${q[0] === "glow" ? "url(#sun)" : q[4]}"/>`);
    }
  } else if (c[0] === "poly") {
    const p = [];
    for (let i = 2; i + 1 < c.length; i += 2) p.push([Math.max(-40, Math.min(W + 40, x(c[i]))), Math.max(-40, Math.min(H + 40, y(c[i + 1])))]);
    const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]), wide = Math.max(...xs) - Math.min(...xs), high = Math.max(...ys) - Math.min(...ys);
    if (Math.min(...xs) >= W || Math.max(...xs) <= 0 || Math.min(...ys) >= H || Math.max(...ys) <= 0 || wide * high < 14) continue;
    let fill = c[1];
    // The ground, the one face as wide as the cover: the meadow's green, fading to the haze far away.
    if (!ground && wide > W && high > 40) {
      ground = true;
      defs.push(`<linearGradient id="grass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky ? sky[6] : c[1]}"/><stop offset="0.35" stop-color="#7f9a4c"/><stop offset="1" stop-color="#3f7a35"/></linearGradient>`);
      fill = "url(#grass)";
    }
    out.push(`<polygon points="${p.map((q) => q.join(",")).join(" ")}" fill="${fill}"/>`);
  }
}
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">\n<defs>${defs.join("")}</defs>\n${out.join("\n")}\n</svg>\n`;
const file = process.argv[4] || join(ROOT, "games/lanyard-rush/cover.svg");
writeFileSync(file, svg);
console.log(`${file}  step ${step}, ${out.length} shapes, ${svg.length} characters`);
