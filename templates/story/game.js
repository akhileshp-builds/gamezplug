// Starter template: an interactive story in Ink's notation. The lines below are the story; change them to tell
// yours (framework/README.md lists what the notation covers; games/last-lamp is a fuller example).
function game(ctx) {
  var kit = ctx.kit;
  var W = 300, H = 400;
  var story = kit.story.parse([
    "VAR score = 0",
    "VAR lantern = 0",
    "=== crossroads ===",                       // a knot: a place in the story
    "You stand at a crossroads at nightfall. {lantern: Your lantern throws a warm circle.|It is getting hard to see.}",
    "* [Pick up the lantern by the signpost]",  // * is offered once; the lines under it follow the choice
    "  ~ lantern = 1",                          // ~ changes a variable
    "  ~ score = score + 10",
    "  It is still warm. Somebody left in a hurry.",
    "+ [Take the forest path] -> forest",       // + is offered every time; -> goes to a knot
    "+ [Take the road to the village] -> village",
    "=== forest ===",
    "{lantern == 0: -> lost}",                  // a divert that is only taken when the condition holds
    "~ score = score + 40",
    "By lantern light you find the charcoal burner's hut, a fire, and a bowl of soup.",
    "-> END",
    "=== lost ===",
    "Without a light the trees all look the same. You walk until morning and come out where you went in.",
    "-> END",
    "=== village ===",
    "~ score = score + 20",
    "The inn is full, but the stable is dry, and the horses do not mind the company.",
    "-> END",
  ]);

  function page(s) {
    var shown = s.tale.ended ? { text: s.tale.text, choices: [{ label: "The end" }] } : s.tale;
    return { view: kit.story.view(shown, { x: 12, y: 16, w: W - 24, h: H - 28 }, { pick: s.pick }), count: shown.choices.length };
  }
  function take(s, n) {
    if (s.tale.ended) { s.over = true; s.won = s.score >= 40; return; }
    kit.story.choose(story, s.tale, n);
    s.pick = 0;
    s.score = s.tale.vars.score;
    kit.sfx(s, "blip");
  }
  function start() {
    return { score: 0, over: false, won: false, pick: 0, tale: kit.story.begin(story) };
  }
  function step(s, input) {
    var p = page(s);
    if (input.hit.down) s.pick = (s.pick + 1) % p.count;
    if (input.hit.up) s.pick = (s.pick + p.count - 1) % p.count;
    if (input.hit.a) take(s, s.pick);
    else if (input.pointer.hit) {
      // A tap on a choice takes it (pointer: true below).
      for (var n = 0; n < p.view.boxes.length; n++) if (kit.pointer.inside(input.pointer, p.view.boxes[n])) { take(s, n); break; }
    }
    return s;
  }
  function draw(s) {
    return [kit.shape.rect(0, 0, W, H, "card")].concat(page(s).view.shapes);
  }
  return { width: W, height: H, controls: ["up", "down", "a"], action: "Choose", pointer: true, help: "Tap a choice, or use up and down and Choose.", start: start, step: step, draw: draw };
}
