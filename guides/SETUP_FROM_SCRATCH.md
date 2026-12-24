# Setting up Homeland from scratch · 21 December 2026

What to do, and in what order, if you were building Homeland from the start: RV steps, land layout, the production chain, workers and selling. Numbers come from community data and the 3 December catalog snapshot. If the in-game panel says otherwise, the panel wins.

## 1. Ground rules

1. **Demand first, land second.** Pick the most valuable end product for each processing facility, work out its hourly inputs, and split your land by those inputs. Tool: `node planner/demand-chain.mjs expand INPUT.json`.
2. **No planting without climate.** A crop that needs temperature grows at 80% one step short of its climate, and at 50% two steps short or in the opposite climate. A crop that needs light does not grow without a Sunlamp (Frostpine Needles and Starfruit still grow at 80%). Place the unit and assign its worker first, then plant.
3. **Keep hot and cold clusters apart.** A Heat Furnace's and a Cooling Unit's ranges must not overlap over plots that want cold or hot. Tool: `node planner/farm-layout.mjs LAYOUT.json --svg map.svg`.
4. **Never sell raw materials or inputs.** Nothing that is an input to a recipe, and no raw material (seeds, crops, ore, water, family products), is sold. Keep at least 50 of every sellable end product. Tool: `node planner/sell-advisor.mjs INVENTORY.json`.
5. **Measure every change.** After changing a recipe or the layout, wait one full cycle (plant, water, harvest, haul) and record the increase in storage.

## 2. RV steps (summary)

| RV | Home Coin | Time | Key unlock |
| --- | ---: | --- | --- |
| 2 | 140 | 30 s | Workers, Storage Unit, hauling, Kitchen Module |
| 5 | 7,300 | 45 min | 1 Well, higher facility level cap |
| 7 | 69,000 | 2 h | Heat Furnace, Cooling Unit. Needs 290 Rough Lumber + 360 Coarse-Sifted Ore |
| 9 | 260,000 | 3 h | Sunlamp (1), 2 Wells |
| 12 | 1,060,000 | 4.5 h | Crackle Generator, Power Module, Farmland Lv6 |
| 13 | 1,930,000 | 5 h | 2nd Sunlamp |
| 16 | 4,900,000 | 8 h | Farmland Lv7 (Cranberry, Agave, fast Strawberry) |
| 18 | 11,600,000 | 10 h | 36 Farmland, 18 Woodland, 9 Mine, Woodland Lv6 (Cocoa, Orange Flower) |
| 19 | 17,100,000 | 11 h | 3rd Sunlamp. Needs 400 Densified Timber Component + 220 Microcrystalline Ore Plate, 38 Farmland, 19 Woodland |
| 21 | 34,300,000 | 13 h | Farmland Lv8 (Sorghum, Premium Potato, fast Agave) |
| 22 | 52,600,000 | 14 h | 40 Farmland, 4 Wells |
| 23–25 | 98.8M / 125.8M / 153.0M | 15–17 h | Added in the 10 December update; 44 Farmland, 22 Woodland, 2 Floral Windmills |

Material chain: RV 7–10 Rough Lumber and Coarse-Sifted Ore, RV 11–14 Standard Planks and Sintered Ore Brick, RV 15–18 Laminated Beams and Refined Ore, RV 19–22 Densified Timber and Microcrystalline Ore Plate, RV 23–25 Faux-Wood Frame and Ceramoclast Component. Each tier takes 8 of the tier below (4 after Lv4). That makes the Woodworking Bench (Artisanship) and Chimney Kiln (Fire) the bottleneck of RV upgrades: start making the next RV's materials while the current upgrade runs. `node planner/upgrade-materials.mjs` counts what is left from your own stock.

Sources: [metabot.gg Homeland guide](https://metabot.gg/en/aniimo/guides/homeland), [aniimotools Farmland](https://aniimotools.dev/systems/homeland/stations/farmland/).

## 3. Land: what, where and how many

Best raw products (at Co-op prices, per plot or tree per hour, in the right climate):

| Product | Facility | Home Coin per hour | Needs |
| --- | --- | ---: | --- |
| Sorghum | Farmland Lv8 (RV21) | 4,960 | Light |
| Agave (fast) | Farmland Lv8 + Ecological Module Lv9 | 4,800 | +2 Scorching |
| Premium Potato | Farmland Lv8 | 4,632 | Nothing |
| Strawberry (fast) | Farmland Lv7 + Ecological Module Lv7 | 2,379 | −1 Cool |
| Cranberry | Farmland Lv7 | 2,205 | −2 Freeze |
| Cocoa | Woodland Lv6 | 2,790 | +2 Scorching |
| Orange Flower | Woodland Lv6 | 2,760 | Light |
| Coconut | Woodland Lv6 | 2,640 | +2 Scorching |

`node planner/demand-chain.mjs crops OPTIONS.json` builds this table for your own levels. Land goes to the chain's inputs first, though: raw sales are only for surplus that passes the rules, and since raw materials are never sold, raw crops are really processed and sold as end products.

Layout rules:
- Heat Furnace, Cooling Unit and Sunlamp affect the 9×9 tiles around them. Every plot touching that square gets the climate. Check edge plots with Build → Settings → Displayed Range.
- Each cluster: the unit in the middle, plots that want the same climate around it. A Cooling Unit is set to Freeze (−2) or Cool (−1); Cranberry and Maple Syrup go in a Freeze cluster, Strawberry, Rose, Ginseng and Apple in a Cool cluster.
- Light crops (Grapes, Lavender, Sorghum, Orange Flower, Walnut, Frostpine) go in a Sunlamp cluster. Sunlamp limit: 1 at RV9, 2 at RV13, 3 at RV19.
- Crops that need no climate (Premium Wheat, Rice, Premium Potato) go outside the units' range, so the range stays with plots that need it.
- A Storage Unit next to every cluster and the processing facilities; a Hauling worker carries output to storage once a facility is full, and a distant storage makes the cycle longer.
- Units need their worker: Fire for the Heat Furnace, Ice for the Cooling Unit, Light for the Sunlamp. Since the 10 December update an Aniimo can be locked to a facility; lock your climate and Sunlamp workers.
- The new Home Plot Layouts feature shares a layout by code. Save the code of a layout that works well.

## 4. Production chain

Method:
1. For each processing facility, find the recipe that adds the most value per hour with `node planner/demand-chain.mjs rank`. Recipes that use water (Wells are limited) are flagged.
2. Put the chosen end products in the `expand` input (`targets`), and add the facilities you own (`owned`), stock (`stock`) and the climate your clusters give (`climate`).
3. In the output, `copiesNeeded` gives facility and plot counts, `raw` how long stock lasts, `bottlenecks` the missing facilities.
4. Water: at most 3 Wells (4 at RV22). Deep Rock, Natural Mineral Spring and Snowmelt Cold Spring are limited; give water to the end product that adds the most value per unit of water.

Recipes adding the most value per facility (catalog data, with worker time, ignoring level caps):

| Facility | 1st recipe | 2nd recipe |
| --- | --- | --- |
| Blazing Stove | Orange Flower Rice Drink (Lv6) | Shredded Coconut Cake (Lv6) |
| Claw Game Cooker | Premium Berry Chocolate Coconut Pudding (Lv7) | Flower Bread (Lv7) |
| Phonolfactory Table | Lotion (Lv6) | Premium Mixed Perfume (Lv6, water) |
| Crafting Table | Premium Quicksilver Springstone (Lv9, water) | Glitter Powder (Lv9) |
| Carousel Mill | Pearl Powder (Lv6) | Bright Silver Powder (Lv7) |
| Bouncy Brew Keg | Sugar Core Sweet Cone (Lv6) | Red Sorghum Rice Drink (Lv6) |
| Jukebox Dryer | Agave Fiber (Lv8) | Dried Orange Flower (Lv8) |
| Simmering Pot | Potato Starch (Lv7, water) | Orange Flower Syrup (Lv7) |
| Pickling Jar | Sorghum Fermented Mash (Lv6, water) | Candied Orange Flower (Lv5) |
| Joy Wheel Loom | Sisal Plush Mat (Lv5) | Dyed Cotton Fabric (Lv4) |

This ranking is one step deep: the product's value minus the sale value of its inputs. In long chains (for example Cranberry Chocolate) the real gain shows when you compare each step against its own facility hours; `expand` gives that as facility counts.

10 December change: Agave Syrup now needs **Natural Mineral Spring** (Well Lv5) instead of Plain Fresh Water. The sale price and order reward of Agave Syrup, Agave Drink, Candied Orange Blossoms, Orange Flower Syrup and Sugar Core Sweet Cone went up (amounts not published). The catalog applies this through `planner/catalog-patches.json`. Read prices from the Co-op screen and enter them under `prices`.

## 5. Workers

- Give each recipe a worker at its listed level (see [HOMELAND_RECIPES.md](HOMELAND_RECIPES.md)). Community guides say level 1 is enough and higher levels only add speed, but on a live RV18 farm Cocoa Powder (Wind 3) stalled until a Wind 3 worker was free. "No productivity" on a facility means no free worker fits.
- Leisure facilities accept [one Aniimo family per product](HOMELAND_RECIPES.md#facilities-that-accept-one-aniimo-family). Never move the last worker of a family out of Production. Planting workload per minute: Lv1 60, Lv2 90, Lv3 120, Lv4 150.
- Eight personality traits (Faithful, Instinctive, Nimble, Playful, Energetic, Judicious, Practical, Tenacious) give +20% output in a facility. Put an Aniimo whose element matches the facility there.
- Hauling only starts once a facility's output box is full. Versatile workers with Hauling 3: Basic Shrubclaw (Earth 3, Grass 2), Basic Leafy (Grass 3, Water 2), Basic Glacy (Water 3, Ice 2).
- Specialists: Irisalis and Somniwing Grass 4 and Leisure 4; Fragrancier Dark 3, Leisure 3, Perfumery 3; Blazen and Luminelle Lightning 3, Artisanship 3; Thornblade Grass 3, Artisanship 3; Flamerion Fire 3.
- Output drops when food runs out. Wheatmeal is the most efficient food at 9,370 energy per serving.
- Don't make a battle-team Aniimo a worker; an assigned Aniimo leaves the battle and exploration roster. Details: [FARM_STAFFING_PLAN.md](FARM_STAFFING_PLAN.md).

## 6. Selling and orders

- Daily orders refresh at 04:00 and 16:00 server time. 3- and 4-star orders pay the most. Spend free refreshes on 1–2 star orders you can't fill; unfinished orders can mean fewer orders the next day.
- Sell only end products on the `sell-advisor` list, keeping a reserve of at least 50. If an input product piles up (`convertInstead`), make the end product that uses it instead of selling it.
- 10 December: the Home Load cap doubled; the Furniture Store purchase cap now depends on the currency.

## 7. Order of work (from scratch)

1. RV2–7: start with Wheat and Rice, place a Storage Unit and a Hauling worker early. Build the Woodworking Bench and Chimney Kiln right away for the RV7 materials.
2. RV7: first Cooling Unit and Heat Furnace. Strawberry and Sugarcane clusters.
3. RV9–13: Sunlamp cluster (Grapes, Lavender). Generator at RV12; give electric mode only to the bottleneck facility.
4. RV16: Cranberry (Freeze) and Agave (Scorching) clusters. Fast Strawberry with Ecological Module Lv7.
5. RV18: Woodland Lv6 (Cocoa, Orange Flower, Coconut). Build the chocolate chain within your water limit.
6. RV21+: Farmland Lv8: Sorghum (light), fast Agave (Scorching), Premium Potato (no climate).
7. At every step: `demand-chain expand` → `farm-layout` → place in game → measure one cycle → `sell-advisor`.

Sources: [metabot.gg Homeland](https://metabot.gg/en/aniimo/guides/homeland) · [aniimotools stations](https://aniimotools.dev/systems/homeland/stations/) · [Sunlamp](https://aniimotools.dev/systems/homeland/stations/sunlamp/) · [AniimoVerse Homeland](https://www.aniimoverse.com/guides/homeland) · [GameWith layout guide](https://gamewith.ai/aniimo/en/articles/homeland-layout-guide) · [Home Coin methods](https://allthings.how/aniimo-best-ways-to-farm-home-coins/) · [10 December update](https://wikily.gg/aniimo/patches/season-2-echoes-of-the-singing-sea-part-i-december-10-update-notice)
