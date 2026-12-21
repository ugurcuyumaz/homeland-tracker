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
| `jobs` | The copy's Homeland job levels, for example `{ "Grass": 3, "Hauling": 3 }`. Left out, the species' levels are used and the plan asks you to check the copy |
| `wishstarsPerDay` | The Wishstar rate the copy shows as a Homebuilding resident |
| `locked` | `true` for a copy you never want moved or released |

Also fill in:
- `teams.count`: how many battle teams to build; `teams.keep`: teams you want kept exactly, as lists of ids.
- `farm.jobs`: the jobs your current production needs at the same time (facility, job, level). Climate units, the Sunlamp and the generator take a dedicated copy; roaming jobs such as planting, watering and hauling can share one.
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
