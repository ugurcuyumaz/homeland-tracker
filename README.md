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
| `tracker/` | Node.js command-line tracker: roster, stock, upgrade and facility records in SQLite, plus the companion briefing, farm scenario and before/after verification tools |
| `planner/` | Homeland planners: worker staffing (`facility-staffing.mjs`), evolution lookup (`aniimo-evolutions.mjs`), production comparison (`production-review.mjs`), layout review (`layout-review.mjs`) and Homeland planning (`plan-homeland.mjs`), with example inputs |
| `planner/sources/` | Reference tables of forms, abilities and evolutions (CSV) and Homeland climate notes |
| `guides/` | Guides: every quest step by step, an encyclopedia of all Aniimo, teams and tier lists, bosses, regions and conditional spawns, daily and endgame checklists, Homeland set-up, Farmland and farm staffing |
| `db/` | Aniimo database (`data/*.json`: Aniimo, quests, bosses, teams, regions) crawled from [MetaBot.GG](https://metabot.gg/en/aniimo), the crawler, the guide generator and a search tool |
| `audits/` | The production catalog (263 recipes) used by the planners |

## Plan your roster

```powershell
node planner/roster-plan.mjs planner/roster-example.json   # teams, farm crew, Homebuilding, Warehouse, releases, open quests
```

Record your own Aniimo as in `planner/roster-example.json`; see [guides/ROSTER_PLAN.md](guides/ROSTER_PLAN.md).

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

Contributions are welcome: open an issue or a pull request with corrections to the reference data, new planner features or guide improvements.

## Plan from demand, lay out the farm, check sales

Start-to-finish guide: [guides/SETUP_FROM_SCRATCH.md](guides/SETUP_FROM_SCRATCH.md). Team reference: [guides/META_TEAMS.md](guides/META_TEAMS.md).

```powershell
node planner/demand-chain.mjs rank                    # best value-added recipe per processing facility
node planner/demand-chain.mjs crops OPTIONS.json      # crops by Home Coin per bed-hour at your levels and climate
node planner/demand-chain.mjs expand INPUT.json       # targets per hour -> facility copies, beds, stock runway, bottlenecks
node planner/farm-layout.mjs planner/farm-layout-example.json --svg map.svg   # 2D climate-cluster layout
node planner/sell-advisor.mjs INVENTORY.json          # sale list: no raw materials, no ingredients, keep >= 50
```

All three read the 263-recipe catalog through `planner/catalog.mjs`, which also applies post-snapshot recipe changes from `planner/catalog-patches.json`. Climate speed follows the published rules: one step short 80%, two steps short or the opposite climate 50%, light crops stop without a Sunlamp. The layout planner takes footprints and plot rectangles as input because the game does not publish tile sizes; measure them on the Build grid before trusting a map.

## Tracker

Run from this workspace with Node.js 24. The live database is `%LOCALAPPDATA%\AniimoTracker\tracker.sqlite`. Set `ANIIMO_TRACKER_DB` to open a different database, such as a copy of a backup. The tracker uses SQLite through Node's built-in driver.


```powershell
node tracker/cli.mjs status
node tracker/cli.mjs show account main
node tracker/cli.mjs history account main
node tracker/cli.mjs review
node tracker/cli.mjs needs
node tracker/cli.mjs production
node tracker/cli.mjs catches
node tracker/cli.mjs backup
```

`status` is the session handoff. It shows the account baseline, source of the Pathfinder level, date and scope of the last recorded live observation, coverage counts, and current blocker. Counts are records in the tracker. List commands show up to 12 entries. Pass `--offset 12` for the next page or pass an individual ID for detail. `show` exposes the timestamp and source of each field.

## Build and refresh the owned roster

Use the in-game Storage and Aniimo Warehouse pages as the starting list. Capture each page with its name and occupied count, then compare the count with the visible copies. Record identified copies in small batches and track pages that still need review. Use the party and Homeland screens to add assignment details to existing copies, or to record copies confirmed absent from the storage pages.

Use `node tracker/cli.mjs scan-page FILE` to register a whole unfiltered grid from one screenshot. Follow the [Storage 6 example](tracker/observations/2026-11-12-storage-6.json). Transcribe CP values left to right in each row and use `null` for empty slots. The command requires the card count to match the displayed occupancy and preserves repeated CP values in separate slots. Add confirmed names under `speciesBySlot` using slot numbers counted from 1 across all rows. An unlabeled slot remains an observed copy awaiting identification.

Run `node tracker/cli.mjs pages` to see which pages have been captured and `node tracker/cli.mjs show roster-page storage-6` to see the cards. A later scan replaces the current view of that page and retains its history. Page observations can include copies already in the owned roster, so page counts and named roster counts should not be added together. Promote a sighting to the owned roster only after checking whether it matches an existing ID.

Keep separate IDs for separate copies. CP and position help locate a copy during a scan, but both can change. Reuse an ID only after confirming the match. Use detail cards to resolve ambiguous species or forms and verify farm abilities. Leave unverified fields unknown and exclude any copy with unknown special status from release review. Refresh the pages that changed and keep prior ownership records until a move, release, or complete scan resolves them.

## Record a new observation

Pass a UTF-8 JSON file to `node tracker/cli.mjs import FILE` or use `import -` with piped JSON. Use a fresh batch ID and the actual UTC observation time. Give each individual a stable local ID and keep it across moves. The batch applies atomically. Re-importing the same batch is safe. Partial updates preserve other fields and records. Set a field to `null` when a current observation explicitly leaves its value unknown.

Example format using sample data:

```json
{
  "schemaVersion": 1,
  "id": "sample-account-observation",
  "observedAt": "2026-11-12T12:00:00.000Z",
  "source": "screen",
  "scope": "RV level preview",
  "reference": "Homeland > RV Level Up",
  "records": [
    { "kind": "account", "id": "main", "fields": { "rvLevel": 12 } }
  ]
}
```

| Record | Fields used by the commands |
| --- | --- |
| `account/main` | `server`, `platform`, `pathfinderLevel`, `rvLevel`, `clientBuild`, `partySlotLevels` as an array in slot order |
| `session/current` | `nextStep`, `blocker` |
| `aniimo/<id>` | `status` (`owned` or `released`), `species`, `form`, `rating`, `special`, `specialTags`, `favorite`, `trained`, `roles`, and optional `potentialScore`. Use `special: false` and `specialTags: []` only after checking Rarity and Form. The review checks confirmed `Basic` copies for ordinary duplicates. |
| `stock/<item>` | `count`. Use stable item IDs that match upgrade requirement lines, with distinct IDs for inventories that cannot share stock. |
| `upgrade/<id>` | `status: "planned"`, `label`, `priority` (smaller goes first), `requirements` as `[{ "item": "example-item", "quantity": 2 }]`. Stock is allocated across goals in priority order. |
| `facility/<id>` | `label`, `status`, and observed flags `awaitingMutation`, `outputFull`, `inputsReady`, `foodReady`, `workersReady`, `environmentReady`, `powerReady`. Record status and observed flags together when possible. |
| `catch/<id>` | `label`, `status` (`done` closes a target), `deadline`, `priority`, `next`. Earlier deadlines come first, then priority. |

The store also accepts `event`, `mutation`, and `reference` records. Source values are `screen`, `user`, `manual`, `diagnostic`, and `guide`. Guides go into `reference` records. Store the most recent checked official notice under `reference/latest-official` with its `url` so it appears in the session status.



Run `node tracker/cli.mjs capture latest` to find the newest local run containing evidence. Reviewed capture batches are also saved in `tracker/observations/`. If the intended local database is empty, `node tracker/cli.mjs recover-observations` replays the saved observations and roster grids. It refuses a populated database. Raw frames and any database-only history still depend on the local PC or an existing backup.

Every game action is made by the player through the game's own controls. The CLI computes review lists and material estimates from recorded evidence. It cannot see new game state on its own.

Use the [farm staffing and Wishstar plan](guides/FARM_STAFFING_PLAN.md) to compare crews from those observations. Store current worker and facility readings with their screen references. Keep proposed assignments, modeled throughput, and collectible Wishstar estimates in the planning handoff.

Run all regression checks with `node --test tracker/*.test.mjs planner/*.test.mjs`.

## AniimoBot companion

Run these commands from the Aniimo workspace on Windows with Node.js 24.

```powershell
node tracker/cli.mjs companion
node tracker/cli.mjs companion roster Glacy
node tracker/cli.mjs companion roster storage-1
node tracker/cli.mjs companion teams
node tracker/cli.mjs companion farm
node tracker/cli.mjs companion live 25
```

The briefing shows the last observed game state, roster coverage, saved battle party, suggested Egg Heist team, material shortages, and recorded facility status. Keep the returned cursor and pass it to `companion --since CURSOR` for just the sections that changed. Roster results distinguish page sightings from individual records. Use `--offset N` to page through sightings. Check the date and the current game before using an older record.

Keep Aniimo visible and in the foreground during `companion live 25`, then move through its menus normally. The reader samples the client area, recognizes text on the PC, and saves changed Storage, team, warehouse, resident, production, and upgrade views for review. Each run has a time and frame limit. Use `companion latest` to see captured areas and `companion frames roster` or `companion frames warehouse` to page through evidence from the most recent sweep for that area. Read compact OCR with `companion text IMAGE-ID`, optionally followed by a search term. Use `companion detail IMAGE-ID` when you need word positions. `companion inspect` captures a single readable view to diagnose an unrecognized menu. `companion inbox FOLDER` remains available for existing screenshots or recordings exported to still frames.

To update the tracker, review the original screenshot and create a JSON file with a short `scope` and the reviewed `records` array from the format above. Direct captures supply their own timestamps. For a manually supplied image, include its UTC capture time in `observedAt`. For a roster grid, supply `rosterPage` with `area`, `page`, `occupied`, `rows`, and optional `speciesBySlot` as in the Storage 6 example. Then run `node tracker/cli.mjs companion record IMAGE-ID REVIEW.json`. This writes a replayable observation with the screenshot path and hash. A repeat import of the same review is safe. Leave text the screenshot cannot establish out of the review.

`companion teams` dates the recorded battle party and names the copies and skill previews to check for Egg Heist. An upgrade bill can be linked to a confirmed individual by recording `aniimoId` on its upgrade record. For production, `companion farm` expands the dated RV15 recipe chain, reports recorded blockers, and labels stock or prices by source. Use `companion farm SCENARIO.json` to compare observed alternatives. For example, a scenario can use this shape with quantities replaced by measured values:

```json
{
  "stock": {"ore": 20, "refined": 0},
  "reserves": {"ore": 4},
  "goals": [{"item": "refined", "target": 4, "deadlineMinutes": 60}],
  "stations": [{"id": "kiln", "busyMinutes": 0, "outputSpace": 5, "currentRecipe": null}],
  "recipes": [{"id": "refine", "station": "kiln", "inputs": {"ore": 2}, "item": "refined", "quantity": 1, "minutes": 5, "cost": 3, "revenue": 7}]
}
```

Station space and stock should already account for queued batches. Recipe cost and revenue are optional totals per batch in one currency. For a possible relocation, add a `placements` entry with `station`, `recipe`, `from`, `to`, `destinationFree`, `moveMinutes`, `conditions`, and at least two comparable cycle times in each of `currentCycles` and `candidateCycles`.

For a before-and-after check, run `companion verify BEFORE-ID AFTER-ID CHECK.json` with the exact `context`, `target`, `before`, and `after` text and normalized `panel` and `field` rectangles as `[left, top, right, bottom]`. Choose the field rectangle around one complete OCR line. Both screenshots must show the same uniquely identified panel in time order. Results are `confirmed`, `unchanged`, or `inconclusive`. Apply planned changes through the game's own controls. [Aniimo Derivative Works Guidelines](https://www.aniimo.com/aniimo-derivative-works-guidelines)
