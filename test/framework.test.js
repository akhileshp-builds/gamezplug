// Tests for the framework: the checker refuses unsafe games and artwork, the MCP server answers the protocol, and the
// card keeps contributed text as text. Run with `npm test` (Node's own test runner, nothing to install).
import { test } from "node:test";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { bundle, pluginProblems, readFramework } from "../framework/catalog.js";
import { LAYOUTS, checkCommunityTheme, layoutRenderProblems, codeProblems, layoutProblems, metaProblems, playProblems, themeImageProblems, themeProblems } from "../framework/check.js";
import { svgProblems } from "../framework/svg.js";
import { createServer } from "../framework/mcp.js";
import { cardHtml, layoutCss, styleCss, themeCss } from "../framework/card.js";

const root = resolve(import.meta.dirname, "..");
const { kitJs } = readFramework(root);
const ok = (body) => `function game(ctx) {\n${body}\n}`;
const tiny = ok(`return { width: 100, height: 100, start: function () { return { score: 0, over: false }; }, step: function (s) { return s; }, draw: function () { return [["rect", 0, 0, 100, 100, "bg"]]; } };`);

test("a small pure game passes", () => {
  assert.deepEqual(codeProblems(tiny), []);
  assert.deepEqual(playProblems(tiny, kitJs).problems, []);
});

for (const [what, body] of [
  ["network", "fetch('https://x.example');"],
  ["the page", "document.title = 'x';"],
  ["the window", "var w = window;"],
  ["timers", "setTimeout(function () {}, 1);"],
  ["eval", "eval('1');"],
  ["the Function constructor", "var f = [].constructor.constructor;"],
  ["prototype access", "Object.prototype.x = 1;"],
  ["the clock", "var t = Date.now();"],
  ["its own randomness", "var r = Math.random();"],
  ["globalThis", "globalThis.x = 1;"],
  ["template literals", "var s = `x`;"],
  ["escaped names", "var d = \\u0064ocument;"],
  ["a script tag", "var s = '</script><script>alert(1)</script>';"],
]) {
  test(`a game that uses ${what} is refused`, () => {
    assert.ok(codeProblems(ok(body)).length > 0, body);
  });
}

test("a game that never ends a step is stopped", () => {
  const loop = ok(`return { width: 100, height: 100, start: function () { return { score: 0 }; }, step: function (s) { while (true) {} }, draw: function () { return []; } };`);
  const r = playProblems(loop, kitJs);
  assert.match(r.problems[0], /5 seconds/);
});

test("a game that draws something unknown is refused", () => {
  const bad = ok(`return { width: 100, height: 100, start: function () { return { score: 0 }; }, step: function (s) { return s; }, draw: function () { return [["image", "x"]]; } };`);
  assert.match(playProblems(bad, kitJs).problems[0], /not one of rect/);
});

test("artwork with code or outside links is refused", () => {
  assert.deepEqual(svgProblems('<svg xmlns="http://www.w3.org/2000/svg"><rect width="1" height="1" fill="#000"/></svg>'), []);
  assert.ok(svgProblems('<svg><script>alert(1)</script></svg>').length);
  assert.ok(svgProblems('<svg><rect onload="x()"/></svg>').length);
  assert.ok(svgProblems('<svg><use href="https://evil.example/x.svg#a"/></svg>').length);
  assert.ok(svgProblems('<svg><foreignObject></foreignObject></svg>').length);
  assert.ok(svgProblems('<svg><rect style="fill:url(https://x.example/a)"/></svg>').length);
  assert.ok(svgProblems('<!DOCTYPE svg><svg></svg>').length);
});

test("metadata must be complete and plain", () => {
  assert.ok(metaProblems({ id: "x" }, "x").length > 5);
  const g = bundle(root).games[0];
  const meta = { id: g.id, name: g.name, summary: g.summary, description: g.description, category: g.category, tags: g.tags, author: g.author, version: g.version, license: g.license, instructions: g.instructions };
  assert.deepEqual(metaProblems(meta, g.id, ["nightfall"]), []);
  assert.ok(metaProblems({ ...meta, name: "<b>x</b>" }, g.id).some((p) => /plain/.test(p)));
  assert.ok(metaProblems({ ...meta, license: "Proprietary" }, g.id).length);
  assert.ok(metaProblems(meta, "other-folder").some((p) => /folder/.test(p)));
});

test("standalone plug-in listings are checked", () => {
  assert.deepEqual(pluginProblems({ id: "space-quiz", name: "Space Quiz", summary: "A quiz about the planets, in the chat.", url: "https://quiz.example.com/mcp", author: { name: "A" }, repository: "https://github.com/a/space-quiz" }, "space-quiz.json"), []);
  assert.ok(pluginProblems({ id: "x", name: "X", summary: "short", url: "http://insecure.example/mcp", author: {} }, "x.json").length >= 3);
});

test("the repository's games all pass and make a bundle", () => {
  const b = bundle(root);
  assert.deepEqual(b.problems, []);
  for (const id of ["cargo-drop", "comet-watch", "firefly-maze"]) assert.ok(b.games.some((g) => g.id === id), id);
  assert.ok(b.featured.length >= 1);
});

test("the MCP server answers initialize, lists, reads and calls", async () => {
  const b = bundle(root);
  const s = createServer(b, { kind: "directory" });
  const init = await s.handle({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18" } });
  assert.equal(init.body.result.protocolVersion, "2025-06-18");
  const list = await s.handle({ jsonrpc: "2.0", id: 2, method: "tools/list" });
  assert.deepEqual(list.body.result.tools.map((t) => t.name), ["browse_games", "play_game", "get_game", "list_plugins"]);
  const res = await s.handle({ jsonrpc: "2.0", id: 3, method: "resources/list" });
  for (const r of res.body.result.resources) {
    const read = await s.handle({ jsonrpc: "2.0", id: 4, method: "resources/read", params: { uri: r.uri } });
    assert.match(read.body.result.contents[0].text, /^<!doctype html>/);
  }
  const play = await s.handle({ jsonrpc: "2.0", id: 5, method: "tools/call", params: { name: "play_game", arguments: { game: "Cargo Drop" } } });
  const played = play.body.result.structuredContent;
  assert.deepEqual([played.view, played.game, played.details.name], ["play", "cargo-drop", "Cargo Drop"]);
  assert.ok(played.details.goal && Array.isArray(played.details.controls));
  // Every tool says what it returns, and returns it: the view for the card and the facts as data.
  for (const t of list.body.result.tools) assert.deepEqual(t.outputSchema.required, ["view"], t.name);
  const all = (await s.handle({ jsonrpc: "2.0", id: 10, method: "tools/call", params: { name: "browse_games", arguments: {} } })).body.result.structuredContent;
  assert.equal(all.games.length, b.games.length);
  assert.equal(all.total, b.games.length);
  const found = (await s.handle({ jsonrpc: "2.0", id: 11, method: "tools/call", params: { name: "browse_games", arguments: { query: "a game with a comet" } } })).body.result.structuredContent;
  assert.equal(found.games[0].id, "comet-watch");
  assert.ok(found.games.length < b.games.length);
  const none = (await s.handle({ jsonrpc: "2.0", id: 12, method: "tools/call", params: { name: "browse_games", arguments: { query: "zzzqqq" } } })).body.result.structuredContent;
  assert.deepEqual(none.games, []);
  const plugs = (await s.handle({ jsonrpc: "2.0", id: 13, method: "tools/call", params: { name: "list_plugins", arguments: {} } })).body.result.structuredContent;
  assert.ok(plugs.plugins.length >= b.games.length && plugs.plugins.every((x) => x.name && x.url));
  // With a website, the server says where it is and each game where it plays outside a card.
  const sited = createServer(b, { kind: "directory", siteUrl: "https://games.example.com", icons: [{ src: "https://games.example.com/icon.svg", mimeType: "image/svg+xml", sizes: ["any"] }] });
  const info = (await sited.handle({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18" } })).body.result.serverInfo;
  assert.deepEqual([info.name, info.websiteUrl, info.icons.length], ["games-directory", "https://games.example.com", 1]);
  assert.ok(info.description.length > 20);
  const sitedPlay = (await sited.handle({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "play_game", arguments: { game: "cargo-drop" } } })).body.result;
  assert.equal(sitedPlay.structuredContent.details.url, "https://games.example.com/games/cargo-drop");
  assert.match(sitedPlay.content[0].text, /plays in a browser at https:\/\/games\.example\.com\/games\/cargo-drop/);
  const missing = await s.handle({ jsonrpc: "2.0", id: 6, method: "tools/call", params: { name: "play_game", arguments: { game: "nope" } } });
  assert.equal(missing.body.result.isError, true);
  const note = await s.handle({ jsonrpc: "2.0", method: "notifications/initialized" });
  assert.equal(note.status, 202);
  // ChatGPT gets its own card (skybridge) under ui.resourceUri too; other hosts get the MCP Apps card.
  const chatgpt = await s.handle({ jsonrpc: "2.0", id: 7, method: "tools/list" }, { userAgent: "openai-mcp/1.0.0" });
  for (const t of chatgpt.body.result.tools) assert.equal(t._meta.ui.resourceUri, t._meta["openai/outputTemplate"]);
  const claude = await s.handle({ jsonrpc: "2.0", id: 8, method: "tools/list" }, { userAgent: "Claude-User" });
  for (const t of claude.body.result.tools) assert.match(t._meta.ui.resourceUri, /\.app\.html$/);
  const gptCall = await s.handle({ jsonrpc: "2.0", id: 9, method: "tools/call", params: { name: "browse_games", arguments: {} } }, { userAgent: "openai-mcp/1.0.0" });
  assert.equal(gptCall.body.result._meta.ui.resourceUri, gptCall.body.result._meta["openai/outputTemplate"]);
  const one = createServer(b, { kind: "game", gameId: "comet-watch" });
  const tools = await one.handle({ jsonrpc: "2.0", id: 1, method: "tools/list" });
  assert.deepEqual(tools.body.result.tools.map((t) => t.name), ["play_game", "how_to_play"]);
});

test("the card keeps contributed text as text", () => {
  const b = bundle(root);
  const evil = { ...b.games[0], name: "</script><script>alert(1)</script>", summary: "<img src=x onerror=alert(1)>" };
  const html = cardHtml({ ...b, games: [evil] }, {});
  assert.ok(!html.includes("</script><script>alert(1)"));
  assert.ok(html.includes("\\u003c/script>"));
});

const TOKENS = { bg: "#0b0d10", card: "#13161b", card2: "#1a1e25", line: "#262b34", fg: "#ece9e4", muted: "#8d939c", a1: "#ff6b3d", a2: "#7cc6ff", ink: "#0b0d10" };
const LIGHT = { bg: "#f4f2ee", card: "#ffffff", card2: "#ebe8e2", line: "#d9d5cd", fg: "#17191d", muted: "#5f6670", a1: "#d9481b", a2: "#1f6fb2", ink: "#ffffff" };
const theme = (over = {}) => ({ id: "ember", name: "Ember", description: "Warm embers on black for action games.", author: { name: "A Dev" }, version: "1.0.0", dark: TOKENS, light: LIGHT, ...over });

test("a community theme needs credit, a version, its own id and readable text", () => {
  assert.deepEqual(themeProblems(theme(), "ember.json", { contributed: true, builtIn: ["nightfall"] }), []);
  assert.ok(themeProblems(theme({ author: undefined }), "ember.json", { contributed: true }).some((p) => p.includes("author.name")));
  assert.ok(themeProblems(theme({ version: "1" }), "ember.json", { contributed: true }).some((p) => p.includes("version")));
  assert.ok(themeProblems(theme({ id: "nightfall" }), "nightfall.json", { contributed: true, builtIn: ["nightfall"] }).some((p) => p.includes("built-in")));
  assert.ok(themeProblems(theme(), "other.json", { contributed: true }).some((p) => p.includes("file's name")));
  assert.ok(themeProblems(theme({ dark: { ...TOKENS, fg: "#222222" } }), "ember.json", { contributed: true }).some((p) => p.includes("contrast")));
  assert.ok(themeProblems(theme({ dark: { ...TOKENS, bg: "red" } }), "ember.json", { contributed: true }).some((p) => p.includes("dark.bg")));
  assert.ok(themeProblems(theme({ font: "x;}body{" }), "ember.json", { contributed: true }).some((p) => p.includes("font")));
});

const LAYOUT_META = JSON.stringify({ id: "wide", name: "Wide", description: "The HUD under a wide board.", author: { name: "A Dev", github: "adev" }, version: "1.0.0" });
const LAYOUT_JS = `function render(ctx) {
  return '<div class="lay-wide-top"><b>' + ctx.h(ctx.game.name) + '</b><div data-slot="hud"></div><div data-slot="buttons"></div></div>' +
    '<div class="lay-wide-frame"><div data-slot="stage"></div></div><div data-slot="pad"></div>' +
    (ctx.ui.help ? '<p>' + ctx.h(ctx.game.goal) + '</p><button data-lay="help:">Close</button>' : '<button data-lay="help:on">How to play</button>');
}`;
const LAYOUT_CSS = '.lay-wide-frame { padding: 8px; border: 2px solid var(--a1) }\n.lay-wide .g-stat b { animation: lay-wide-pop .2s }\n@keyframes lay-wide-pop { from { transform: scale(1.2) } to { transform: none } }\n@media (min-width: 600px) { .lay-wide-top, .lay-wide > div { display: flex; } }';

test("a layout package: scoped CSS, a render function that uses nothing of the page", () => {
  assert.deepEqual(layoutProblems("wide", LAYOUT_META, LAYOUT_CSS, LAYOUT_JS), []);
  const css = (c) => layoutProblems("wide", LAYOUT_META, c, LAYOUT_JS);
  assert.ok(css(".g-stage { order: 1 }").some((p) => p.includes("must start with .lay-wide")));
  assert.ok(css(".lay-wider .x { order: 1 }").some((p) => p.includes("must start with .lay-wide")));
  assert.ok(css(".lay-wide .a { background: url(https://example.com/x.png) }").some((p) => p.includes("url()")));
  assert.ok(css("@keyframes spin { to { transform: rotate(1turn) } }").some((p) => p.includes("@keyframes lay-wide-")));
  assert.ok(css(".lay-wide .a { position: fixed }").some((p) => p.includes("fixed")));
  assert.ok(css(".lay-wide .a { color: red } </style><script>").some((p) => p.includes("<")));
  assert.ok(css(".lay-wide .a { color: red").some((p) => p.includes("not closed")));
  const js = (j) => layoutProblems("wide", LAYOUT_META, LAYOUT_CSS, j);
  assert.ok(js("function draw(ctx) { return ''; }").some((p) => p.includes("function render(ctx)")));
  assert.ok(js("function render(ctx) { return document.title; }").some((p) => p.includes("the page")));
  assert.ok(js("function render(ctx) { fetch('https://example.com'); return ''; }").some((p) => p.includes("network")));
  assert.ok(js("function render(ctx) { return `x`; }").some((p) => p.includes("template literals")));
  assert.ok(layoutProblems("stacked", LAYOUT_META.replace("wide", "stacked"), ".lay-stacked .a { order: 1 }", LAYOUT_JS).some((p) => p.includes("standard layout")));
  assert.ok(layoutProblems("wide", "{", LAYOUT_CSS, LAYOUT_JS).some((p) => p.includes("not valid JSON")));
});

test("render places every required slot once, in every state it offers, and nothing the card would remove", () => {
  assert.deepEqual(layoutRenderProblems(LAYOUT_JS), []);
  assert.ok(layoutRenderProblems("function render(ctx) { return '<div data-slot=\"stage\"></div>'; }").some((p) => p.includes('data-slot="hud"')));
  assert.ok(layoutRenderProblems(LAYOUT_JS.replace("'<p>'", "'<p data-slot=\"stage\">'")).some((p) => p.includes("with data-lay")));
  assert.ok(layoutRenderProblems(LAYOUT_JS.replace("<b>", "<b onclick=\"x()\">")).some((p) => p.includes("event handler")));
  assert.ok(layoutRenderProblems(LAYOUT_JS.replace("<b>", "<b style=\"color:red\">")).some((p) => p.includes("style attribute")));
  assert.ok(layoutRenderProblems("function render(ctx) { while (true) {} }").length);
  assert.ok(layoutRenderProblems("function render(ctx) { return 42; }").some((p) => p.includes("string")));
  assert.ok(layoutRenderProblems(LAYOUT_JS.replace("ctx.game.name", "ctx.game.title")).some((p) => p.includes("undefined")));
});

test("games may pick a standard or a community layout, and the card carries only the layouts it uses", () => {
  assert.deepEqual(LAYOUTS, ["stacked", "side", "compact", "arena", "handheld"]);
  const meta = { id: "x", layout: "wide" };
  assert.ok(metaProblems(meta, "x").some((p) => p.includes("layout must be one of")));
  assert.ok(!metaProblems(meta, "x", ["nightfall"], [...LAYOUTS, "wide"]).some((p) => p.includes("layout")));
  const layouts = [{ id: "wide", css: ".lay-wide .g-stage { order: 1 }", js: LAYOUT_JS }, { id: "tall", css: ".lay-tall .g-stage { order: 2 }", js: LAYOUT_JS }];
  const css = layoutCss(layouts, [{ layout: "wide" }]);
  assert.ok(css.includes(".lay-wide") && !css.includes("tall"));
  assert.equal(layoutCss([{ id: "evil", css: "</style><script>alert(1)</script>" }]), "");
  const b = bundle(resolve(import.meta.dirname, ".."));
  const html = cardHtml({ ...b, layouts: [...b.layouts, ...layouts] }, { host: "web", games: [{ ...b.games[0], layout: "wide" }], single: true });
  assert.ok(html.includes('LAYOUTS["wide"] = (function () {') && !html.includes('LAYOUTS["tall"]') && !html.includes('LAYOUTS["arena"]'));
});

test("the repository's standard themes and layouts are in the bundle", () => {
  const b = bundle(resolve(import.meta.dirname, ".."));
  for (const id of ["nightfall", "arcade", "grove", "synthwave", "overclock"]) assert.ok(b.themes.some((t) => t.id === id && t.builtIn), id);
  assert.deepEqual(b.layouts.filter((l) => l.builtIn).map((l) => l.id), LAYOUTS);
  for (const l of b.layouts) assert.deepEqual(layoutRenderProblems(l.js), [], l.id);
  assert.deepEqual(b.problems, []);
});

const look = {
  fonts: { display: "\"Trebuchet MS\", sans-serif" },
  borders: { width: 2, style: "glow", corners: "round" },
  buttons: { shape: "pill", fill: "glow", case: "upper", dark: { bg: "#ff3fa4", fg: "#120b1f" }, light: { bg: "#c2177a", fg: "#ffffff" } },
  header: { band: { pattern: "lines", colors: ["#ff3fa4", "#2de2e6"] }, height: 40, motion: "shimmer" },
  footer: { band: { pattern: "dots", colors: ["#2de2e6"] }, height: 16, text: "Insert coin" },
  motion: { intro: "rise", buttons: "pulse", score: "pop" },
};

test("a theme's look is checked: named values, readable buttons, pictures only in a folder", () => {
  assert.deepEqual(themeProblems(theme(look), "ember.json", { contributed: true }), []);
  const bad = (over, opts = {}) => themeProblems(theme({ ...look, ...over }), "ember.json", { contributed: true, ...opts });
  assert.ok(bad({ borders: { width: 9 } }).some((p) => p.includes("borders.width")));
  assert.ok(bad({ buttons: { shape: "blob" } }).some((p) => p.includes("buttons.shape")));
  assert.ok(bad({ buttons: { dark: { bg: "#ff3fa4", fg: "#ff40a0" } } }).some((p) => p.includes("contrast")));
  assert.ok(bad({ buttons: { fill: "outline", dark: { bg: "#151515", fg: "#ffffff" } } }).some((p) => p.includes("outline")));
  assert.ok(bad({ fonts: { display: "x;}body{background:url(https://example.com)" } }).some((p) => p.includes("fonts.display")));
  assert.ok(bad({ header: { image: "header.svg" } }).some((p) => p.includes("folder")));
  assert.deepEqual(bad({ header: { image: "header.svg" } }, { images: true }), []);
  assert.ok(bad({ header: { image: "https://example.com/x.png" } }, { images: true }).some((p) => p.includes("header.image")));
  assert.ok(bad({ header: { height: 80 } }).some((p) => p.includes("needs an image or a band")));
  assert.ok(bad({ footer: { text: "<b>hi</b>" } }).some((p) => p.includes("plain")));
  assert.ok(bad({ motion: { intro: "explode" } }).some((p) => p.includes("motion.intro")));
  assert.ok(bad({ header: { band: { pattern: "lines", colors: ["red"] } } }).some((p) => p.includes("header.band.colors")));
});

test("theme pictures: SVG passes the artwork checks, PNG must be a PNG", () => {
  assert.deepEqual(themeImageProblems("header.svg", '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="#fff"/></svg>'), []);
  assert.ok(themeImageProblems("header.svg", '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>').length);
  assert.ok(themeImageProblems("header.png", new Uint8Array([1, 2, 3])).some((p) => p.includes("not a PNG")));
  const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...new Array(40).fill(0)]);
  assert.deepEqual(themeImageProblems("header.png", png), []);
  assert.ok(themeImageProblems("header.png", null).some((p) => p.includes("missing")));
});

test("a folder theme is built with its picture embedded, and its CSS holds only what the framework writes", () => {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="#fff"/></svg>';
  const t = theme({ ...look, header: { ...look.header, image: "header.svg" } });
  const r = checkCommunityTheme(t, "ember", { "theme.json": "x", "header.svg": "x" }, () => svg, ["nightfall"], true);
  assert.deepEqual(r.problems, []);
  assert.ok(r.theme.header.src.startsWith("data:image/svg+xml;base64,"));
  assert.ok(checkCommunityTheme(t, "ember", { "theme.json": "x", "header.svg": "x", "evil.js": "x" }, () => svg, [], true).problems.some((p) => p.includes("evil.js")));
  const css = styleCss(r.theme);
  assert.ok(css.includes('[data-theme="ember"] .th-header') && css.includes("gp-shimmer") && css.includes("999px"));
  assert.ok(!/url\(|@import|<|expression/i.test(css));
  // Values that never passed the checks are dropped, not written.
  const forged = themeCss([{ ...r.theme, id: "forged", font: "x;}body{x:url(y)", fonts: { display: "a}b" }, buttons: { shape: "x", dark: { bg: "red;x", fg: "#fff" } } }]);
  assert.ok(!/url\(|a\}b|red;x/.test(forged));
});

test("the card draws a theme's header and footer for the games that use it", () => {
  const b = bundle(resolve(import.meta.dirname, ".."));
  const g = { ...b.games[0], theme: "synthwave" };
  const html = cardHtml(b, { host: "web", games: [g], single: true });
  assert.ok(html.includes('"synthwave":{"header":{"src":null}'));
  assert.ok(html.includes('[data-theme="synthwave"] .th-header'));
  assert.ok(html.includes("prefers-reduced-motion"));
});

test("the 3D kit turns a scene into shapes: hidden faces dropped, the near plane clipped, far to near", async () => {
  const vm = await import("node:vm");
  const ctx = vm.createContext({});
  vm.runInContext(kitJs, ctx);
  const d3 = ctx.GamesKit.d3;
  const cam = d3.camera({ x: 0, y: 2, z: -6, pitch: -0.2, width: 240, height: 320 });
  // A box in front shows three faces at most; one behind the camera shows none.
  const front = d3.render(cam, [d3.box(0, 0.5, 0, 1, 1, 1, "#c06030")]);
  assert.ok(front.length >= 1 && front.length <= 3);
  assert.ok(front.every((s) => s[0] === "poly" && s.length >= 8 && /^#[0-9a-f]{6}$/.test(s[1])));
  assert.equal(d3.render(cam, [d3.box(0, 0.5, -9, 1, 1, 1, "#c06030")]).length, 0);
  // A floor running under the camera is clipped, not dropped, and stays on sensible screen coordinates.
  const floor = d3.render(cam, [d3.plane(0, 0, 0, 10, 40, "#305020")]);
  assert.equal(floor.length, 1);
  assert.ok(floor[0].slice(2).every((n) => Number.isFinite(n) && Math.abs(n) < 1e5));
  // Painted from far to near: the near box comes last.
  const two = d3.render(cam, [d3.box(0, 0.5, 0, 1, 1, 1, "#ff0000"), d3.box(0, 0.5, 20, 1, 1, 1, "#0000ff")]);
  assert.ok(/^#[0-9a-f]{2}0000$/.test(two.at(-1)[1]));
  // Fog fades far faces into the fog colour; theme colours pass through unshaded.
  const fogged = d3.render(cam, [d3.box(0, 0.5, 90, 1, 1, 1, "#ff0000")], { fog: "#000000", fogStart: 10, fogEnd: 80 });
  assert.ok(fogged.every((s) => s[1] === "#000000"));
  assert.ok(d3.render(cam, [d3.box(0, 0.5, 0, 1, 1, 1, "a1")]).every((s) => s[1] === "a1"));
  assert.deepEqual(d3.project(cam, 0, 0, -10), null);
  // The same scene gives the same shapes: a 3D game stays replayable.
  assert.deepEqual(d3.render(cam, [d3.sphere(1, 1, 4, 1, "#4080ff"), d3.ring(0, 2, 8, 1.5, 0.3, "#ffcc33")]), d3.render(cam, [d3.sphere(1, 1, 4, 1, "#4080ff"), d3.ring(0, 2, 8, 1.5, 0.3, "#ffcc33")]));
});

test("the 3D template makes a game that passes", async () => {
  const fs = await import("node:fs");
  const code = fs.readFileSync(resolve(root, "templates/3d/game.js"), "utf8");
  assert.deepEqual(codeProblems(code), []);
  assert.deepEqual(playProblems(code, kitJs).problems, []);
  assert.deepEqual(svgProblems(fs.readFileSync(resolve(root, "templates/3d/cover.svg"), "utf8")), []);
});

test("effects stay in the state, age, are capped and draw valid shapes", async () => {
  const { loadGame } = await import("../framework/check.js");
  const { kit } = loadGame("function game() {}", kitJs);
  const make = () => {
    const s = {};
    kit.fx.pop(s, 10, 20, "+100", { colour: "#fff" });
    kit.fx.burst(s, 50, 50, { colours: ["#ff0000", "a1"], count: 999 });
    kit.fx.flash(s, "#ff0000", 0.2);
    kit.fx.shake(s, 99, 0.2);
    return s;
  };
  const s = make();
  kit.fx.step(s);
  const list = kit.fx.draw(s, [["rect", 0, 0, 10, 10, "bg"]]);
  assert.equal(list.length, 1 + 1 + 40 + 1);
  assert.equal(list[0][0], "rect");
  assert.ok(list.flat().every((v) => typeof v !== "number" || Number.isFinite(v)));
  assert.ok(list.filter((c) => c[0] === "circle").every((c) => c[4] === "a1" || /^#[0-9a-f]{8}$/.test(c[4])));
  assert.ok(kit.fx.shift(s).every((v) => Math.abs(v) <= 12) && kit.fx.shift(s).some((v) => v !== 0));
  // The same calls give the same frame: a game with effects stays replayable.
  const again = make();
  kit.fx.step(again);
  assert.equal(JSON.stringify(kit.fx.draw(again, [["rect", 0, 0, 10, 10, "bg"]])), JSON.stringify(list));
  // They end, and cannot pile up.
  for (let i = 0; i < 300; i++) kit.fx.step(s);
  assert.equal(kit.fx.draw(s, []).length, 0);
  assert.deepEqual([...kit.fx.shift(s)], [0, 0]);
  for (let i = 0; i < 500; i++) kit.fx.pop(s, 0, 0, "x");
  assert.equal(s.effects.items.length, 48);
  // Nothing to draw before the first effect.
  assert.equal(kit.fx.draw({}, []).length, 0);
});

test("sounds are numbered, capped, known to the runtime and nothing else", async () => {
  const vm = await import("node:vm");
  const fs = await import("node:fs");
  const box = vm.createContext({});
  vm.runInContext(kitJs, box);
  vm.runInContext(fs.readFileSync(resolve(root, "framework/runtime.js"), "utf8"), box);
  const { GamesKit: kit, GamesRuntime: rt } = box;
  assert.deepEqual([...kit.sounds].sort(), [...rt.sounds].sort());
  assert.equal(kit.version, 2.2);
  assert.equal(rt.version, 2.2);
  const s = {};
  kit.sfx(s, "no-such-sound");
  assert.equal(s.effects, undefined);
  for (let i = 0; i < 9; i++) kit.sfx(s, "coin", { pitch: 99 });
  assert.equal(s.effects.sounds.length, 4);
  const seq = [...s.effects.sounds].map((x) => x[0]);
  assert.deepEqual(seq, [...seq].sort((a, b) => a - b));
  assert.equal(new Set(seq).size, 4);
  assert.equal(s.effects.sounds[0][2], 2);
});

test("the arcade template, with effects and sounds, passes", async () => {
  const fs = await import("node:fs");
  const code = fs.readFileSync(resolve(root, "templates/arcade/game.js"), "utf8");
  assert.deepEqual(codeProblems(code), []);
  assert.deepEqual(playProblems(code, kitJs).problems, []);
});

// ---- Pointer input, physics, tile maps, sprites, rules and stories (kit 2.2) ----

const plain = (v) => JSON.parse(JSON.stringify(v));
const kitOf = async () => (await import("../framework/check.js")).loadGame("function game() {}", kitJs).kit;

test("a game that asks for the pointer is tapped and dragged by the checker; others are not", () => {
  const body = (pointer) => ok(`return { width: 100, height: 80, pointer: ${pointer}, start: function () { return { score: 0, over: false, taps: 0 }; },
    step: function (s, input) { var p = input.pointer; if (p.x < 0 || p.x > 100 || p.y < 0 || p.y > 80) s.score = "outside"; if (p.hit) s.taps++; if (p.hit && !p.down) s.score = "hit without down"; s.over = s.taps >= 5; return s; },
    draw: function () { return [["rect", 0, 0, 100, 80, "bg"]]; } };`);
  const tapped = playProblems(body("true"), kitJs);
  assert.deepEqual(tapped.problems, []);
  assert.ok(tapped.report.overs > 3, "a pointer game gets taps");
  assert.equal(playProblems(body("false"), kitJs).report.overs, 0);
  assert.ok(playProblems(body('"yes"'), kitJs).problems.some((p) => p.includes("pointer must be true or false")));
});

test("the runtime gives every step a pointer and listens only for games that ask", async () => {
  const fs = await import("node:fs");
  const js = fs.readFileSync(resolve(root, "framework/runtime.js"), "utf8");
  assert.match(js, /pointer: \{ x: ptr\.x, y: ptr\.y, down: ptr\.down, hit: ptr\.hit, up: ptr\.up, fromX: ptr\.fromX, fromY: ptr\.fromY \}/);
  assert.match(js, /if \(g\.pointer\) \{\s+var place/);
});

test("swipes and taps are read from where a press began and ended", async () => {
  const kit = await kitOf();
  const p = (x, y, o) => ({ x, y, down: false, hit: false, up: false, fromX: 50, fromY: 50, ...o });
  assert.equal(kit.pointer.swipe(p(50, 50, { hit: true, down: true })), "");
  assert.equal(kit.pointer.swipe(p(90, 55, { down: true })), "", "nothing until the press ends");
  assert.equal(kit.pointer.swipe(p(90, 55, { up: true })), "right");
  assert.equal(kit.pointer.swipe(p(90, 55, { up: true, hit: true })), "right", "a flick within one step still counts");
  assert.equal(kit.pointer.swipe(p(52, 20, { up: true })), "up");
  assert.equal(kit.pointer.swipe(p(40, 80, { up: true })), "down");
  assert.equal(kit.pointer.swipe(p(10, 60, { up: true })), "left");
  assert.equal(kit.pointer.swipe(p(53, 52, { up: true })), "tap");
  assert.equal(kit.pointer.swipe(p(70, 50, { up: true }), 30), "tap", "min sets how far a swipe travels");
  assert.equal(kit.pointer.swipe(undefined), "");
  assert.equal(kit.pointer.inside({ x: 5, y: 5 }, { x: 0, y: 0, w: 10, h: 10 }), true);
  assert.equal(kit.pointer.inside({ x: 10, y: 5 }, { x: 0, y: 0, w: 10, h: 10 }), false);
});

test("a body falls, lands on the map's solid tiles, stops at walls and never passes through a tile", async () => {
  const kit = await kitOf();
  const map = kit.tiles.map(["    ", "   #", "####"], 16, "#");
  assert.equal(map.w, 64);
  const b = kit.physics.body(4, 0, 8, 8, { gravity: 1400 });
  for (let i = 0; i < 120; i++) kit.physics.step(b, map);
  assert.equal(b.y, 24);
  assert.equal(b.on.down, true);
  assert.equal(b.vy, 0);
  b.vx = 200;
  for (let i = 0; i < 60; i++) kit.physics.step(b, map);
  assert.equal(b.x, 40, "stopped by the tile at the right");
  b.vx = -5000;
  for (let i = 0; i < 60; i++) kit.physics.step(b, map);
  assert.equal(b.x, 0, "the side of the map is a wall, even at a silly speed");
  const fast = kit.physics.body(4, -400, 8, 8, { gravity: 0 });
  fast.vy = 100000;
  for (let i = 0; i < 60; i++) kit.physics.step(fast, map);
  assert.equal(fast.y, 24, "no tunnelling");
  const ball = kit.physics.body(4, 0, 8, 8, { gravity: 1400, bounce: 0.5 });
  let rose = false;
  for (let i = 0; i < 60; i++) { kit.physics.step(ball, map); if (ball.vy < -50) rose = true; }
  assert.ok(rose, "a bouncy body bounces");
  assert.equal(kit.tiles.at(map, 3, 1), "#");
  assert.equal(kit.tiles.at(map, 99, 99), " ");
  assert.deepEqual(plain(kit.tiles.find(map, "#"))[0], { x: 48, y: 16, cx: 3, cy: 1 });
  assert.equal(kit.tiles.touching({ x: 40, y: 20, w: 12, h: 8 }, map).length, 1);
  assert.equal(kit.physics.hits({ x: 0, y: 0, w: 4, h: 4 }, [{ x: 2, y: 2, w: 4, h: 4 }, { x: 9, y: 9, w: 1, h: 1 }]).length, 1);
  const seen = plain(kit.tiles.view(map, 16, 0, 32, 48, (ch, x, y) => [["rect", x, y, 16, 16, "fg"]]));
  assert.equal(seen.length, 4, "only the tiles in view are painted");
  assert.deepEqual(seen[0], ["rect", 32, 16, 16, 16, "fg"]);
});

test("sprites written as text become rect shapes, joined along rows, and flip", async () => {
  const kit = await kitOf();
  const sp = kit.pixel.sprite(["aab.", ".bbb"], { a: "#ff0000", b: "a1" });
  assert.equal(sp.w, 4);
  assert.equal(sp.h, 2);
  assert.deepEqual(plain(kit.pixel.draw(sp, 10, 20)), [["rect", 10, 20, 2, 1, "#ff0000"], ["rect", 12, 20, 1, 1, "a1"], ["rect", 11, 21, 3, 1, "a1"]]);
  assert.deepEqual(plain(kit.pixel.draw(sp, 0, 0, { flip: true, scale: 2 }))[0], ["rect", 4, 0, 4, 2, "#ff0000"]);
  assert.equal(kit.pixel.sprite(["__proto__"[0]], {}).runs.length, 0, "characters outside the palette are see-through");
  for (const k of ["in", "out", "inOut", "back", "bounce"]) {
    assert.equal(Math.abs(Math.round(kit.ease[k](0) * 1000)), 0);
    assert.equal(Math.round(kit.ease[k](1) * 1000), 1000);
  }
});

const SOKO = {
  layers: [["target", "pit", "filled"], ["player", "wall", "crate"]],
  legend: { "#": "wall", ".": "", "P": "player", "*": "crate", "O": "target", "_": "pit" },
  rules: ["[ > player | crate ] -> [ > player | > crate ] blip", "[ > player | pit ] -> [ player | pit ]", "late [ crate pit ] -> [ filled ] boom"],
  win: ["all target on crate"],
  levels: [["#######", "#P*.O.#", "#.*_..#", "#######"]],
};

test("rules: pushing, blocking, late rules, sounds, undo and winning", async () => {
  const kit = await kitOf();
  const c = kit.rules.compile(SOKO);
  const b = kit.rules.load(c, 0);
  const at = (x, y) => b.cells[y * b.w + x].join("+");
  assert.equal(plain(kit.rules.move(c, b, "left")).moved, false, "a wall does not move");
  assert.equal(b.turns, 0);
  assert.deepEqual(plain(kit.rules.move(c, b, "right")), { moved: true, won: false, sounds: ["blip"] });
  assert.equal(at(2, 1), "+player");
  assert.equal(at(3, 1), "+crate");
  const won = plain(kit.rules.move(c, b, "right"));
  assert.equal(won.won, true);
  assert.equal(at(4, 1), "target+crate");
  assert.equal(plain(kit.rules.move(c, b, "right")).moved, false, "a won board does not move");
  assert.equal(kit.rules.undo(b), true);
  assert.equal(b.won, false);
  assert.equal(b.turns, 1);
  // Round to the other crate: into the pit it goes, and the pit becomes a floor to walk on.
  for (const d of ["left", "left", "down"]) kit.rules.move(c, b, d);
  assert.equal(plain(kit.rules.move(c, b, "down")).moved, false, "the edge of the board is a wall");
  assert.deepEqual(plain(kit.rules.move(c, b, "right")).sounds, ["blip", "boom"]);
  assert.equal(at(3, 2), "filled+");
  assert.equal(kit.rules.count(c, b, "crate"), 1);
  kit.rules.move(c, b, "right");
  assert.equal(at(3, 2), "filled+player");
  const names = [];
  kit.rules.each(b, (name, cx, cy, layer) => names.push(layer));
  assert.deepEqual(names, [...names].sort(), "each goes bottom layer first");
  // A player does not walk into a pit: the rule takes the movement away.
  const c2 = kit.rules.compile({ ...SOKO, levels: [["P_"]] });
  const b2 = kit.rules.load(c2, 0);
  assert.equal(plain(kit.rules.move(c2, b2, "right")).moved, false);
  assert.equal(JSON.stringify(b), JSON.stringify(plain(b)), "a board is plain data");
});

test("rules: groups, absolute directions, no, cancel, win and several patterns", async () => {
  const kit = await kitOf();
  const def = {
    layers: [["door", "exit"], ["player", "wall", "box", "barrel", "key"]],
    groups: { pushable: ["box", "barrel"] },
    legend: { ".": "", "P": "player", "b": "box", "r": "barrel", "#": "wall", "D": "door", "E": "exit", "k": "key" },
    rules: [
      "[ > player | pushable ] -> [ > player | > pushable ]",
      "horizontal [ > pushable | pushable ] -> [ > pushable | > pushable ]",
      "[ > player | door ] [ key ] -> cancel",
      "late [ player exit ] -> win",
    ],
    levels: [["Pbr.", "kD.E"]],
  };
  const c = kit.rules.compile(def);
  const b = kit.rules.load(c, 0);
  kit.rules.move(c, b, "right");
  assert.equal(b.cells[1].join(""), "player");
  assert.equal(b.cells[2].join(""), "box");
  assert.equal(b.cells[3].join(""), "barrel", "a group stands for the object it matched");
  assert.equal(plain(kit.rules.move(c, b, "down")).moved, false, "the door is shut while the key lies there");
  assert.equal(b.undo.length, 1, "a cancelled turn leaves no trace");
  b.cells[4][1] = "";
  assert.equal(plain(kit.rules.move(c, b, "down")).moved, true);
  kit.rules.move(c, b, "right");
  assert.equal(plain(kit.rules.move(c, b, "right")).won, true);
  for (const [bad, says] of [
    [{ ...def, rules: ["[ > player | ghost ] -> [ player | ghost ]"] }, "not an object"],
    [{ ...def, rules: ["[ player ] [ box ] -> [ player ]"] }, "as many"],
    [{ ...def, rules: ["[ player | box ] -> [ player ]"] }, "as many cells"],
    [{ ...def, rules: ["[ player ] -> [ pushable ]"] }, "must also be before"],
    [{ ...def, rules: ["[ player ] -> [ player ] explode"] }, "not cancel, win or a sound"],
    [{ ...def, levels: [["P?"]] }, "not in the legend"],
    [{ ...def, levels: [["P.", "."]] }, "different lengths"],
    [{ ...def, win: ["most box on door"] }, "win condition"],
    [{ ...def, layers: [["player"], ["player"]] }, "two layers"],
  ]) assert.throws(() => kit.rules.compile(bad), (e) => e.message.includes(says), says);
});

// The puzzle or the story a game hands to the kit, caught as the game is made.
async function caught(file, module, method) {
  const fs = await import("node:fs");
  const { loadGame } = await import("../framework/check.js");
  const { factory, kit } = loadGame(fs.readFileSync(resolve(root, file), "utf8"), kitJs);
  let seen;
  factory({ mode: "dark", kit: { ...kit, [module]: { ...kit[module], [method]: (v) => kit[module][method]((seen = v)) } } });
  return { kit, seen };
}
const LONG = { l: "left", r: "right", u: "up", d: "down" };

test("every level of Stone Garden and of the rules template can be solved", async () => {
  for (const [file, solutions] of [
    ["games/stone-garden/game.js", ["rrr", "lurrrrlldlldrrrr", "lurrdddluulurrrr", "uuddrrrruu", "luddulluurrddrrddlluurrrruulldddullddrr", "dddrrulluurddldrrrrrdruuuddlllluluurddldrrrr"]],
    ["templates/rules/game.js", ["dr", "urdrulul"]],
  ]) {
    const { kit, seen } = await caught(file, "rules", "compile");
    const c = kit.rules.compile(seen);
    assert.equal(c.levels.length, solutions.length, file);
    solutions.forEach((path, n) => {
      const b = kit.rules.load(c, n);
      [...path].forEach((k, i) => assert.equal(kit.rules.move(c, b, LONG[k]).won, i === path.length - 1, `${file} level ${n + 1}, move ${i + 1}`));
    });
  }
});

test("stories: knots, choices once and every time, conditions, variables, visits and diverts", async () => {
  const kit = await kitOf();
  const st = kit.story.parse([
    "VAR coins = 2", "// a note for the writer",
    "=== gate ===", "The gate is shut. {coins > 1: Your purse is heavy.|You are broke.}",
    "* [Knock] You knock twice.", "  Nobody answers.",
    "+ {coins >= 2} [Pay the keeper ({coins} coins)]", "  ~ coins = coins - 2", "  -> hall",
    "* Walk away -> END",
    "=== hall ===", "{coins < 0: -> gate}", "Inside at last. {gate: The gate shuts behind you.} {not cellar: You have not seen the cellar.}", "-> END",
    "=== cellar ===", "Dark.", "-> END",
  ]);
  const t = kit.story.begin(st);
  assert.deepEqual(plain(t.text), ["The gate is shut. Your purse is heavy."]);
  assert.deepEqual(plain(t.choices).map((c) => c.label), ["Knock", "Pay the keeper (2 coins)", "Walk away"]);
  kit.story.choose(st, t, 0);
  assert.deepEqual(plain(t.text), ["You knock twice.", "Nobody answers."]);
  assert.deepEqual(plain(t.choices).map((c) => c.label), ["Pay the keeper (2 coins)", "Walk away"], "a * choice is offered once; the rest come back");
  kit.story.choose(st, t, 0);
  assert.deepEqual(plain(t.text), ["Inside at last. The gate shuts behind you. You have not seen the cellar."]);
  assert.equal(t.ended, true);
  assert.equal(t.vars.coins, 0);
  assert.equal(JSON.stringify(t), JSON.stringify(plain(t)), "a tale is plain data");
  const away = kit.story.begin(st);
  kit.story.choose(st, away, 2);
  assert.deepEqual(plain(away.text), ["Walk away"], "a choice without [ ] is said aloud");
  assert.equal(away.ended, true);
  kit.story.choose(st, away, 0);
  assert.equal(away.turns, 1, "an ended tale does not move");
  for (const [lines, says] of [
    [["=== a ===", "-> nowhere"], "not there"],
    [["Hello"], "must start with a knot"],
    [["=== a ===", "{coins >: x}"], "ends too soon"],
    [["=== a ===", "Hello {name"], "never closed"],
    [["=== a ===", "=== a ==="], "twice"],
    [["=== a ===", "~ x = 2 $ 3"], "cannot read"],
    [[], "no knots"],
  ]) assert.throws(() => kit.story.parse(lines), (e) => e.message.includes(says), says);
  assert.deepEqual(plain(kit.story.wrap("one two three four", 9)), ["one two", "three", "four"]);
  assert.deepEqual(plain(kit.story.wrap("abcdefghijkl", 5)), ["abcde", "fghij", "kl"]);
  const view = plain(kit.story.view(kit.story.begin(st), { x: 10, y: 10, w: 220, h: 300 }, { pick: 1 }));
  assert.equal(view.boxes.length, 3);
  assert.ok(view.boxes.every((b, i) => b.y + b.h <= 310 && (!i || b.y > view.boxes[i - 1].y)));
  assert.ok(view.shapes.every((c) => (c[0] === "rect" && c.length >= 6) || (c[0] === "text" && String(c[3]).length <= 60)));
});

test("every path of The Last Lamp and of the story template reaches an ending, and the lamp can be lit and lost", async () => {
  for (const [file, endings] of [["games/last-lamp/game.js", ["saved", "kept", "wreck"]], ["templates/story/game.js", ["forest", "lost", "village"]]]) {
    const { kit, seen } = await caught(file, "story", "parse");
    const st = kit.story.parse(seen);
    const ends = new Set();
    const visited = new Set();
    const best = { score: 0 };
    const walk = (tale) => {
      const key = JSON.stringify([tale.knot, tale.vars, tale.used, tale.text, tale.seen]);
      if (visited.has(key)) return;
      visited.add(key);
      assert.ok(tale.text.length > 0 || tale.choices.length > 0, `${file}: nothing to read at ${tale.knot}`);
      if (tale.ended) {
        assert.ok(endings.includes(tale.knot), `${file}: the story stops at "${tale.knot}", which is not an ending`);
        ends.add(tale.knot);
        best.score = Math.max(best.score, tale.vars.score);
        return;
      }
      assert.ok(tale.choices.every((c) => c.label), `${file}: a choice at ${tale.knot} has no words`);
      tale.choices.forEach((c, n) => walk(kit.story.choose(st, plain(tale), n)));
    };
    walk(kit.story.begin(st));
    assert.deepEqual([...ends].sort(), [...endings].sort(), file);
    assert.ok(visited.size < 20000, "the story is finite");
    if (file.includes("last-lamp")) assert.equal(best.score, 135);
  }
});

test("the platformer, rules and story templates pass", async () => {
  const fs = await import("node:fs");
  for (const t of ["platformer", "rules", "story"]) {
    const code = fs.readFileSync(resolve(root, `templates/${t}/game.js`), "utf8");
    assert.deepEqual(codeProblems(code), [], t);
    assert.deepEqual(playProblems(code, kitJs).problems, [], t);
    assert.deepEqual(svgProblems(fs.readFileSync(resolve(root, `templates/${t}/cover.svg`), "utf8")), [], t);
  }
});
