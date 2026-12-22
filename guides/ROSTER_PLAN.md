# Roster plan: teams, farm crew, Homebuilding, Warehouse and releases

`planner/roster-plan.mjs` takes every Aniimo you own and suggests where each one belongs. It only reads what you record and prints a plan; you make every move in game with your own controls.

```powershell
copy planner\roster-example.json my-roster.json   # then fill in your own Aniimo
node planner/roster-plan.mjs my-roster.json
node planner/roster-plan.mjs my-roster.json --json  # machine-readable plan
```

## 1. Record your roster

Open **Aniimo Management** and the **Aniimo Warehouse** and write one entry per copy, including the ones working in Homeland:

| Field | What to write |
| --- | --- |
| `id` | Anything unique, for example the Warehouse page and slot (`W3-12`) |
| `species`, `form` | As the game shows them (`Glacy`, `Prismana Form`). Prismana, Sparkling, Alpha and Keepsake copies are never suggested for release |
| `level`, `cp` | From the detail screen |
| `location` | Where it is now: `team`, `farm`, `homebuilding`, `warehouse` or `storage` |
| `box` | Optional storage box number (1–25). Moves are then listed box by box, so each box is opened once |
| `jobs` | The copy's Homeland job levels, for example `{ "Grass": 3, "Hauling": 3 }`. Left out, the species' levels are used and the plan asks you to check the copy |
| `wishstarsPerDay` | The Wishstar rate the copy shows as a Homebuilding resident |
| `locked` | `true` for a copy you never want moved or released |

Also fill in:
- `teams.count`: how many battle teams to build; `teams.keep`: teams you want kept exactly, as lists of ids.
- `farm.jobs`: the jobs your current production needs at the same time (facility, job, level). For a Leisure facility add `product` (for example `{ "facility": "Nimbus Bed", "product": "Petals", "ability": "Leisure", "level": 3 }`), because each product accepts [one Aniimo family](HOMELAND_RECIPES.md#facilities-that-accept-one-aniimo-family). Climate units, the Sunlamp and the generator take a dedicated copy; roaming jobs such as planting, watering and hauling can share one.
- `homebuilding`: resident slots, Wishstar Jar capacity and how often you collect.
- `warehouseCapacity`, `keepPerSpecies` (spare copies to keep per species and form, default 1) and `activeQuests` (names from your quest log).

## 2. What the plan does

1. **Teams first.** Each team gets the strongest free DPS, Breaker, Healer or Support, and a Regen, Support or second DPS, preferring members that don't share weaknesses. Strength is the role tier from the [encyclopedia](ANIIMO_ENCYCLOPEDIA.md), then CP and level.
2. **Smallest farm crew.** Every required job is covered by as few copies as possible, using copies that are weaker in battle first. Any job no free copy can do is listed as missing.
3. **Most Wishstars from the fewest residents.** Residents are added highest rate first and only until the jar would fill between collections.
4. **Warehouse for everyone else,** except team members, the crew and residents. The plan warns when that is more than the Warehouse holds.
5. **Release candidates:** spare copies of the same species and form beyond `keepPerSpecies`, weakest first. Copies in use, locked or rare copies are never on the list. Check each one before releasing; a release cannot be undone.
6. **Open quests** from `activeQuests`, with their steps from [QUESTS.md](QUESTS.md).
7. **Moves:** only the copies whose place changes, from where they are now to where the plan puts them.

Keep battle copies out of Homeland: an assigned Aniimo leaves the battle roster. Measure one full farm cycle after changing the crew, as in [FARM_STAFFING_PLAN.md](FARM_STAFFING_PLAN.md).

## Making the moves fast (by hand, inside the game's rules)

The game has no bulk "move to Homeland" button, but its storage screen does most of the work in a
few clicks. The plan's move list is grouped into passes that match these tools:

1. **Release pass first** (frees slots). Open storage with **P**, use **Filter** (Rarity, Element,
   Rating, Combat Role or your own mark) to show only the candidates, click **Manage**, tick
   **Select all on this page**, untick anything you want to keep, then **Release → Confirm**.
   Releases are permanent and training materials are not refunded.
2. **Storage pass.** In Manage mode, tick the copies on one page and drag the whole group into
   another box. **Lock** your team and worker boxes first so sorting and bulk actions skip them.
3. **Homeland and team passes.** Assign the farm crew and Homebuilding residents, then swap team
   members on the party screen.

Ways to save time later:

- **Auto release** in the Research Console report can release new catches by Potential rating
  (for example Common and Good) as they come in, so storage fills up more slowly.
- **Marks** (the star button on an Aniimo) can be filtered on. Marking the plan's release
  candidates once lets you release them later with one filter and one Manage pass.
- Sorting by **Potential Score** or **Rating** and flipping the direction puts the weakest first.

Storage holds 25 boxes of 24 (600 Aniimo) and cannot be expanded.

Sources: [bulk select in Manage mode](https://allthings.how/aniimo-how-to-bulk-select-aniimos-in-manage-mode/),
[storage sorting, filters and auto release](https://itemlevel.net/aniimo-storage-box-guide-sorting-filters-auto-release-organization-optimization/),
[box management](https://gamewith.ai/aniimo/en/articles/how-to-manage-your-aniimo-box).

### Reading the roster fast

The quickest legal way to fill in the roster file is screenshots: open each storage box (sorted the
same way each time) and the Homeland worker list, take one screenshot per page, and share them. Each
box page shows 24 Aniimo, so 25 screenshots cover a full storage. The screenshots are read and turned
into the roster JSON; nothing ever clicks or types in the game.
