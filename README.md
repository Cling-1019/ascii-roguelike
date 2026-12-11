[![When the Mountain Calls](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![Rank](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/Cling-1019/ascii-roguelike/rank.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![Reward](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/Cling-1019/ascii-roguelike/reward.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)

# When the Mountain Calls — an ASCII roguelike

An original desktop-browser ASCII roguelike, built for the
[make.fun bounty](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890).
One `@` adventurer crosses a seeded mountain pass of nine connected regions,
one keyboard turn at a time. Each seed sets a single quest — recover a relic,
break a curse, or drive out a beast — with a true clue pointing the way, gear
that gates the danger, and a pass that changes behind you on the way back.
Death ends the run, and the run reports its outcome.

## Play

Serve it locally and open http://localhost:8080:

```sh
node serve.ts
```

No build step, no network request: `game/index.html` and its ES modules are
plain static files. Move with arrow keys or WASD (Shift to sprint), bump a
foe to attack, `F` then a direction to fire the spear or bow, `1–5` to switch
weapon, `H` for herbs, `B` for a smoke bomb, `.` to wait and catch your
breath, `?` for help, `R` to start a new run.

## The game

- **Seeded pass, nine regions.** A mulberry32 seed lays out the mountain:
  Trailhead, Hermit's Hollow, Howling Gale, Lantern Deep, Dark Hollow,
  Ironworks, The Old Gate, Poisoned Spring, and The Summit. Rooms, corridors
  and a back way connect every region, and a connectivity check carves a
  repair corridor to any room the dice cut off.
- **One quest per seed.** `seed % 3` picks the quest: the Lost Relic, the
  Cursed Idol (only the stone hammer breaks it), or the Beast in the ninth
  hollow. The hermit in region 2 speaks a true clue naming the ninth hollow
  and what the quest needs.
- **Gear gates danger.** The warm cloak stops the gale, the lantern lights
  the dark, the iron key (or a guarded side passage) opens the gate, stout
  boots stop the poison. Weapons shape the fight: dagger, spear (reach 2),
  bow (reach 4, needs arrows), axe (2 damage), torch (+1 against wisps).
- **Tactical encounters.** Wolves hunt in a pack (three or more beside you
  hit harder), brutes move every other turn so kiting wins, spitters shoot
  from range and flee when cornered, wisps drift. Positioning, range, smoke,
  and when to heal are the decisions — not just bumping.
- **The pass changes.** Finishing the quest steadies you (+4 HP) and remakes
  the way back: a rockfall blocks the main corridor in the Ironworks, fresh
  hunters wake in regions 5–7, and a crack opens a shortcut through the
  Howling Gale.
- **Permadeath.** Death ends the run and the end screen reports the cause,
  the seed, the regions reached, the turns, the kills, and the quest's state.

## Shots

`shots.json` lists the four staged scenes (all seed 1, verified by the
headless playtest): the title, a mid-pass encounter, the changed pass on the
way back, and the run's end. Each is staged by playing the real rules forward
from a fresh world with an autopilot, never by editing a screenshot.

## Files

| File | Job |
| --- | --- |
| `game/index.html` | The page: 1280×720 stage, CSS, the `#game` mount. |
| `game/src/config.js` | Map size, regions, quests, gear, weapons, enemies, palette. |
| `game/src/random.js` | Seeded RNG (mulberry32) and distance helpers. |
| `game/src/path.js` | BFS pathfinding, cost-aware, no corner-cutting. |
| `game/src/world.js` | Seeded generation, fog of war, regions, the return change. |
| `game/src/combat.js` | Turns, movement, melee and ranged combat, hazards, items. |
| `game/src/render.js` | DOM renderer: map, side panel, log, overlays. |
| `game/src/input.js` | Keyboard: move, fire, equip, herbs, smoke, wait, help, restart. |
| `game/src/shots.js` | Autopilot that stages the screenshots, plus the playtest pilots. |
| `game/src/main.js` | Boot, `?shot=` / `?seed=` staging, the title/play/over state machine. |
| `main.ts` | Hand-in program: copies `game/` + `screenshots/` to `/output` and writes `dossier.json`. |
| `serve.ts` | Local static server for playtesting. |

All art is original ASCII drawn in code. No external assets, no library,
no fork or port of an existing roguelike.

## License

MIT — see [LICENSE](LICENSE).
