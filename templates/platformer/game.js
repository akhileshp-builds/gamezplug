// Starter template: a platformer. The map is text, the player is a kit.physics body and the pictures are kit.pixel
// sprites. Change the map, the sprites and the numbers to make it yours (framework/README.md explains the contract;
// games/moss-hopper is a fuller example with a scrolling camera and levels made from rand).
function game(ctx) {
  var kit = ctx.kit;
  var W = 320, H = 224, T = 16;
  // "#" is solid ground, "o" a coin, "^" a thorn, "D" the door. Every row must be 20 characters for this board.
  var MAP = [
    "                    ",
    "                    ",
    "                    ",
    "          o o       ",
    "         #####    D ",
    "   o                ",
    "  ###         o   ##",
    "             ###    ",
    "                    ",
    "       o            ",
    "     ####     ^     ",
    "                    ",
    "####################",
    "####################",
  ];
  var HERO = kit.pixel.sprite(["..bbbbbb..", ".bbbbbbbb.", ".bwkbbwkb.", ".bbbbbbbb.", ".bbbbbbbb.", "..bbbbbb..", "..b....b.."], { b: "#5fd4ff", w: "#ffffff", k: "#16202a" });

  function start() {
    var s = { score: 0, over: false, won: false, lives: 3, coins: [], status: "Collect the coins, then reach the door" };
    // Coins are taken out of the map and kept in the state, so they can be collected.
    s.map = kit.tiles.map(MAP.map(function (row) { return row.replace(/o/g, " "); }), T, "#");
    s.coins = kit.tiles.find(kit.tiles.map(MAP, T), "o").map(function (c) { return { x: c.x + 8, y: c.y + 8, got: false }; });
    s.hero = kit.physics.body(24, 160, 10, 7, { gravity: 1400, maxFall: 520 });
    return s;
  }
  function step(s, input) {
    kit.fx.step(s);
    var h = s.hero;
    h.vx = ((input.right ? 1 : 0) - (input.left ? 1 : 0)) * 110;
    if ((input.hit.a || input.hit.up) && h.on.down) { h.vy = -440; kit.sfx(s, "jump"); }
    kit.physics.step(h, s.map); // gravity, movement, and stopping against the "#" tiles
    s.coins.forEach(function (c) {
      if (!c.got && kit.dist(c.x, c.y, h.x + 5, h.y + 4) < 10) { c.got = true; s.score += 10; kit.sfx(s, "coin"); kit.fx.pop(s, c.x, c.y - 8, "+10", { colour: "#ffe976" }); }
    });
    kit.tiles.touching(h, s.map).forEach(function (t) {
      if (t.ch === "^") { s.lives--; h.x = 24; h.y = 160; h.vy = 0; kit.sfx(s, "hit"); kit.fx.shake(s, 4); }
      if (t.ch === "D") { s.over = true; s.won = true; s.score += 50; kit.sfx(s, "win"); }
    });
    if (s.lives <= 0) s.over = true;
    return s;
  }
  function draw(s) {
    var out = [kit.shape.rect(0, 0, W, H, "bg")];
    kit.tiles.view(s.map, 0, 0, W, H, function (ch, x, y) {
      if (ch === "#") return [kit.shape.rect(x, y, T, T, "card2"), kit.shape.rect(x, y, T, 3, "a2")];
      if (ch === "^") return [kit.shape.poly("a1", [x, y + T, x + 8, y + 4, x + 16, y + T])];
      if (ch === "D") return [kit.shape.rect(x + 2, y - T, 12, T * 2, "a1", 3)];
      return null;
    }).forEach(function (c) { out.push(c); });
    s.coins.forEach(function (c) { if (!c.got) out.push(kit.shape.circle(c.x, c.y, 4, "#ffe976")); });
    kit.pixel.draw(HERO, s.hero.x, s.hero.y, { flip: s.hero.vx < 0 }).forEach(function (c) { out.push(c); });
    return kit.fx.draw(s, out);
  }
  return { width: W, height: H, controls: ["left", "right", "a"], action: "Jump", help: "Left and right run, Jump jumps.", start: start, step: step, draw: draw };
}
