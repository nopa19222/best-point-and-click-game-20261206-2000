# Mira and the Lantern of Emberwick

[![make.fun · best-point-and-click-game-20261206-2000](https://make.fun/badge/best-point-and-click-game-20261206-2000.svg)](https://make.fun/bounty/best-point-and-click-game-20261206-2000?utm_source=github&utm_medium=readme&utm_campaign=best-point-and-click-game-20261206-2000)
[![rank](https://make.fun/badge/best-point-and-click-game-20261206-2000/nopa19222/best-point-and-click-game-20261206-2000/rank.svg)](https://make.fun/bounty/best-point-and-click-game-20261206-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-point-and-click-game-20261206-2000)
[![reward](https://make.fun/badge/best-point-and-click-game-20261206-2000/nopa19222/best-point-and-click-game-20261206-2000/reward.svg)](https://make.fun/bounty/best-point-and-click-game-20261206-2000?utm_source=github&utm_medium=readme&utm_campaign=best-point-and-click-game-20261206-2000)

Entered in the [make.fun bounty](https://make.fun/bounty/best-point-and-click-game-20261206-2000?utm_source=github&utm_medium=readme&utm_campaign=best-point-and-click-game-20261206-2000).

An original point-and-click adventure for the make.fun bounty
**best-point-and-click-game-20261206-2000**. Painted entirely with canvas
shapes, no external assets, no network requests — it plays offline in a
desktop browser from its own files.

## The game

Mira keeps the lighthouse at Emberwick. A storm is coming in off the bay,
her brass lantern is dry, and the old sea chest is locked. Light the
lantern, open the chest, and read the star chart by lamplight so the
ships can find their way home.

- **One painted scene** — a cottage interior at dusk: storm sea and
  lighthouse through the window, a crackling fireplace, a sleeping cat.
- **A visible character** — Mira, the keeper, with an idle sway, blinking,
  and a fluttering red scarf.
- **Exactly three hotspots** — the Brass Lantern, the Old Sea Chest, and
  Momo the Cat. Hovering shows a golden ring and a label; clicking gives
  dialogue and feedback.
- **A dialogue line** — Mira (and Momo) speak in the dialogue bar at the
  bottom of the screen.
- **An inventory strip with two objects** — Lamp Oil and a Brass Key.
  Click one to pick it up, then click a hotspot to use it. The wrong
  combination gets a gentle refusal; the right ones light the lantern and
  open the chest.
- **A completable puzzle arc** — oil the lantern, unlock the chest, and
  the solved screen appears with fireflies and the words
  "THE LIGHT IS LIT — Emberwick is safe tonight."

## Controls

- Mouse: click hotspots and inventory objects.
- `1` / `2`: select Lamp Oil / Brass Key.
- `Tab`: move between hotspots, `Enter` / `Space`: use the focused one.
- `Esc`: put the selected object away. `R`: play again after solving.

## Play it

```sh
node serve.ts        # then open http://localhost:8080 in desktop Chrome
```

Or open `game/index.html` directly from the files (no build step).

## Screenshots

`shots.json` lists the four shots; each `?shot=` preset puts the game in
a real, playable state (start, mid-play with Momo purring, lantern lit,
solved) and the screenshots under `screenshots/` are renders of the
game's own code in a desktop browser.

## Hand-in

`main.ts` (Node 22, standard library only) copies `game/` and
`screenshots/` to the output directory and writes `dossier.json` with
`buildDossier` from `vendor/makefun-game.ts` (copied from the kit,
unchanged).
