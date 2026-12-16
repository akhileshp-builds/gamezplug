# Security

## Reporting

Report a vulnerability privately through [GitHub's security advisories](https://github.com/msg2ai/bizplug-games/security/advisories/new),
not as an issue. We answer within a few working days.

## How games are kept safe

Games are code from contributors that runs inside other people's chats. Several layers keep that safe:

1. **The contract.** A game is a pure function: it gets its input (keys, and for a game that asks, where the
   pointer is on its own board) and its randomness from the runtime and returns shapes. The runtime, not the game,
   touches the page. The one thing a game can leave behind is its saved progress (`state.save`): the runtime keeps it
   only when it is numbers, `true`, `false` and `null` under short plain names, 2,000 characters at most. It may hold
   no text, because a host can show what a card keeps to its AI model, and the game gets back a copy, checked the
   same way.
   A game's pictures (`art/`) are data, not code: at most 12, PNG, WebP or checked SVG, 240,000 bytes together.
   The checker reads each file's header to see that it is the picture its name says. They are packed into the card as
   `data:` addresses, so no network is opened for them, the game only ever names them, and the runtime paints them.
   A game's bot is part of game.js and runs under the same checks; it is given the state and returns key and pointer
   input, nothing more.
2. **Static checks** (`framework/check.js`) refuse code that names the page, the network, timers, the clock,
   `eval`/`Function`, prototypes, constructors or escaped names, and artwork with scripts, styles or outside links.
3. **A played check.** Every game is played for a minute in an empty `node:vm` context with a time limit.
4. **Review.** A maintainer reads every game before it is merged. CODEOWNERS keeps the framework, the featured list
   and the workflows to maintainers.
5. **The page it runs in.** In ChatGPT and Claude the card runs in the host's sandboxed frame with no network
   (`connectDomains: []`). On the website each game runs in its own sandboxed frame (`sandbox="allow-scripts"`, no
   same origin) with a Content Security Policy that allows no network, no frames and no forms.
6. **No secrets here.** This repository holds no credentials. Workflows that run a pull request's code have a
   read-only token and no secrets; the preview workflow runs no pull request code at all.

Static checks are not a proof: they catch mistakes and make abuse obvious to a reviewer. The sandboxes are what
contain a game that gets through.
