# Guides

| Guide | Read it when |
| --- | --- |
| [DAILY_AND_ENDGAME.md](DAILY_AND_ENDGAME.md) | What to do every day and every week, and the order after the story |
| [QUESTS.md](QUESTS.md) | All 262 quests step by step: main story in chapter order, the rest by region |
| [ANIIMO_ENCYCLOPEDIA.md](ANIIMO_ENCYCLOPEDIA.md) | 142 Aniimo: stats, skills, where to find, evolution, weaknesses, teams, Homeland jobs |
| [TEAMS_AND_TIERS.md](TEAMS_AND_TIERS.md) | Best per role, the game's element teams, calculated tier list |
| [META_TEAMS.md](META_TEAMS.md) | Community vote, boss and Egg Heist teams, effect of the latest update |
| [BOSSES.md](BOSSES.md) | 27 bosses: location, weakness, best damage dealers, breakers, supports, easiest team |
| [FIELD_NOTES.md](FIELD_NOTES.md) | Omega Tuckin step by step, Tubster egg spots, Aniilog tips, one party per element |
| [REGIONS.md](REGIONS.md) | Level band and contents of 24 regions, and 125 Aniimo that need weather, night or a quest |
| [ROSTER_PLAN.md](ROSTER_PLAN.md) | Deciding teams, the smallest farm crew, Wishstar residents, the Warehouse and what to release from your own roster |
| [SETUP_FROM_SCRATCH.md](SETUP_FROM_SCRATCH.md) | Building or rebuilding Homeland: RV order, land, production chain, workers, selling |
| [HOMELAND_RECIPES.md](HOMELAND_RECIPES.md) | All 263 Homeland recipes by facility, unlock levels, and which Aniimo family each Leisure facility accepts |
| [HOMELAND_OPERATIONS.md](HOMELAND_OPERATIONS.md) | Why a facility stands still, workers and power, when to stop a crop, RV materials, keys |
| [FARMLAND_GUIDE.md](FARMLAND_GUIDE.md) | Reading the Farmland cycle, picking recipes, season seed budget |
| [FARM_STAFFING_PLAN.md](FARM_STAFFING_PLAN.md) | Smallest worker crew and Wishstar |
| [Climate and layout rules](../planner/sources/HOMELAND-CLIMATE-AND-LAYOUT.md) | Heat Furnace, Cooling Unit, Sunlamp, power and storage rules |

QUESTS, ANIIMO_ENCYCLOPEDIA, TEAMS_AND_TIERS, BOSSES and REGIONS are generated from the database in `db/data/`. Instead of editing them by hand, update the data: `node db/crawl.mjs` (fetches new pages from MetaBot.GG), then `node db/build-guides.mjs`. HOMELAND_RECIPES is generated from the recipe catalog with `node planner/build-recipe-guide.mjs`.

Quick search: `node db/search.mjs aniimo Stellarys`, `node db/search.mjs quest godo`, `node db/search.mjs boss blazen`, `node db/search.mjs region "Nimbus Fields"`, `node db/search.mjs team Fire`, `node db/search.mjs counter Fire`.

Homeland flow: work out demand with `demand-chain expand` → map it with `farm-layout` → place it in game with your own controls → measure one cycle → check the sale list with `sell-advisor`.
