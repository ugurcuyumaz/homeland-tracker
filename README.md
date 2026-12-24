# Homeland tracker

An unofficial, community toolkit for players of the creature-collecting game **Aniimo**. It helps you keep track of your roster, plan Homeland production and farm staffing, and compare upgrade and layout options from data you record yourself.

This project is a fan-made tracker and calculator. It is not affiliated with or endorsed by the game's publisher. It does not modify, automate or send input to the game: the player makes every in-game action with the game's normal controls, and the tools only read screenshots and the data you enter. See the [Aniimo Derivative Works Guidelines](https://www.aniimo.com/aniimo-derivative-works-guidelines).

## Getting started

1. Install [Node.js 24](https://nodejs.org/) and download this repository (Code → Download ZIP, or `git clone`).
2. Open a terminal in the folder and run `node --test planner/*.test.mjs tracker/*.test.mjs db/*.test.mjs` to check that everything works.
3. Read the [guide index](guides/README.md). For a new or rebuilt Homeland, start with [SETUP_FROM_SCRATCH.md](guides/SETUP_FROM_SCRATCH.md).
4. Copy `planner/farm-layout-example.json`, put in your own plots, bed counts and measured footprints, and run `node planner/farm-layout.mjs YOUR-FILE.json --svg map.svg`.
5. Place everything yourself in game. The tools only plan and check; they never press keys or click in the game.

## What's inside

| Folder | Contents |
| --- | --- |
| `tracker/` | Command-line tracker: roster, stock, upgrade and facility records in SQLite, plus the companion briefing, farm scenarios and before/after checks. Manual: [tracker/README.md](tracker/README.md) |
| `planner/` | Planners for production, layout, sales, staffing and your roster (see [Planners](#planners)), with example inputs |
| `planner/sources/` | Reference tables of forms, abilities and evolutions (CSV) and Homeland climate notes |
| `guides/` | Guides: every quest step by step, an encyclopedia of all Aniimo, teams and tier lists, bosses, regions and conditional spawns, daily and endgame checklists, Homeland set-up and daily running, all recipes, Farmland and farm staffing |
| `db/` | Aniimo database (`data/*.json`: Aniimo, quests, bosses, teams, regions) crawled from [MetaBot.GG](https://metabot.gg/en/aniimo), the crawler, the guide generator and a search tool |
| `audits/` | The production catalog (263 recipes) used by the planners |

## Planners

| Question | Command |
| --- | --- |
| Who goes in which team, on the farm, in Homebuilding, in the Warehouse? | `node planner/roster-plan.mjs planner/roster-example.json` ([guide](guides/ROSTER_PLAN.md)) |
| Which recipe adds the most value per facility? | `node planner/demand-chain.mjs rank` |
| Which crops earn the most at my levels and climate? | `node planner/demand-chain.mjs crops OPTIONS.json` |
| How many facilities, beds and wells does a target need, and what is the bottleneck? | `node planner/demand-chain.mjs expand INPUT.json` |
| Where do the beds, climate units and lamps go? | `node planner/farm-layout.mjs planner/farm-layout-example.json --svg map.svg` |
| What does an RV upgrade still need, and how long will it take? | `node planner/upgrade-materials.mjs planner/upgrade-example.json` |
| What can I sell without hurting production? | `node planner/sell-advisor.mjs INVENTORY.json` (no raw materials, no ingredients, keeps at least 50) |
| Which ability, level and family does a facility need? | `node planner/facility-staffing.mjs find audits/2026-12-03/production-data.json "Starfall Hammock"` |
| What can an Aniimo evolve into, and what can it do? | `node planner/aniimo-evolutions.mjs find Stellarys` |

The remaining tools compare options you describe in JSON: `production-review.mjs`, `layout-review.mjs` and `plan-homeland.mjs`.

The production, layout and sales planners share one catalog of 263 recipes, read through `planner/catalog.mjs`, which also applies later game changes from `planner/catalog-patches.json`. [guides/HOMELAND_RECIPES.md](guides/HOMELAND_RECIPES.md) is the readable version; after changing the catalog, regenerate it with `node planner/build-recipe-guide.mjs`.

Two game rules to know:

- **Climate** (used by `demand-chain` and `farm-layout`): one step short runs at 80% speed, two steps short or the opposite climate at 50%, and light crops stop without a Sunlamp.
- **Families** (used by `roster-plan`): Leisure facilities such as Starfall Hammock and Nimbus Bed accept one Aniimo family per product.

The game does not publish tile sizes. The layout defaults (Farmland 2 × 2, Woodland 4 × 4, plots about 20 × 20) are estimates from screenshots; check them on the Build grid before trusting a map.

## Aniimo database and search

```powershell
node db/search.mjs aniimo Stellarys        # stats, skills, where to find, evolution, teams
node db/search.mjs quest "barren beach"    # quest steps
node db/search.mjs boss blazen             # boss location, weakness, counters
node db/search.mjs region "Nimbus Fields"  # Aniimo, conditional spawns and bosses in a region
node db/search.mjs team Fire               # game-recommended team (or a role: DPS, Breaker, ...)
node db/search.mjs counter Fire            # best Aniimo to bring against an element
node db/crawl.mjs                          # refresh the database after a game update (about 7 minutes)
node db/build-guides.mjs                   # regenerate the guides in guides/
```

The data comes from [MetaBot.GG](https://metabot.gg/en/aniimo), which allows reuse with a link to the source page; every record keeps its `source` URL and the guides link to it. The crawler waits 1.1 s between requests to stay under the site's limit of about 60 per minute. On Node 22 behind a proxy, set `NODE_USE_ENV_PROXY=1`.

## Tracker

```powershell
node tracker/cli.mjs status        # where you left off
node tracker/cli.mjs companion     # briefing: roster, team, shortages, facilities
```

Recording observations, scanning storage pages and the companion are explained in [tracker/README.md](tracker/README.md). Your database stays on your PC in `%LOCALAPPDATA%\AniimoTracker\tracker.sqlite`.

## Contributing

Issues and pull requests with corrections, planner features or guide improvements are welcome. Run the tests before opening one; GitHub runs the same command on every pull request. Leave out screenshots and exports of your own account.
