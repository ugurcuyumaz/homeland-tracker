# Running Homeland day to day

How to find out why a facility stands still, when to stop a crop, and how to change workers without breaking something else. Notes from an RV18 farm on the Europe server, 22 to 24 December 2026, unless a source is given. One farm's readings: if your screen says otherwise, your screen wins.

For recipes and levels see [HOMELAND_RECIPES.md](HOMELAND_RECIPES.md), for building a farm [SETUP_FROM_SCRATCH.md](SETUP_FROM_SCRATCH.md).

## Why is it standing still?

| What you see | Usual cause | Fix |
| --- | --- | --- |
| "No productivity" | No free worker has the ability at the listed level, or on a Leisure facility nobody is from the right family | Check the worker's exact levels; for Leisure see the [family table](HOMELAND_RECIPES.md#facilities-that-accept-one-aniimo-family) |
| "Insufficient items" | An ingredient ran out further up the chain | Follow the chain to its raw material before changing the recipe |
| Several electric machines slow | Power supply under 100% | See [Power](#power) |
| Trees or fields stop after a crew change | Too few Earth or Water workers left | Put one back; 12 of 19 trees stopped this way once |
| Walnut, Grapes or Lavender stop | The Sunlamp lost its Light worker | Fix a worker to the lamp |
| "Recipe not set" | The field was stopped | Set a recipe or leave it empty |

When **Cranberry Chocolate** stalls, look at the Wells first. The chain is Deep Rock Spring Water → Malt Sugar → Cocoa Spread → Cranberry Chocolate, and with three Wells water is the limit. All three on fast Deep Rock restarted it.

After opening a facility's Manage tab, the fields on the plot map can look idle. Leave the map and open it again before believing it.

## Workers

- **Check levels before you swap.** The Aniimo screen (key 5) shows current and required ability totals. The estimate runs low for Wind and Leisure: looms and Leisure facilities stood still with the total above it.
- **Keep the last worker of each family:** Celestis, Iris, Shelly, Dewy, Susuta, Nimbi. High levels in another family don't replace them.
- **Fix key workers in place:** facility → Manage → drag the Aniimo onto the slot. Do this for generators, climate units, Sunlamps and stoves. Pausing the facility clears it.
- **Watch the % in the Manage tab.** Most workers showed 75 to 120%, a few 300 to 360%. A fast one can finish a 54-second dryer batch in about 16 seconds and empty thousands of raw goods in a few hours.
- **After every swap** check power, looms, stoves, Petals and Pearl, then the trees.

## Power

- The supply rate is on the generator screen. Under 100% every electric machine slows down. Over 100% they speed up, to **120%** at most, so more generators than that add nothing.
- One generator with a Lightning 2 worker held a farm at 86%. A Lightning 3 worker brought it to 103%.
- **Switch** on a facility changes between electric and worker mode, and **clears the recipe**. Set the recipe again.
- Best machines to make electric: those that keep waiting for a worker you don't have, such as stoves, pots and cookers.

## Climate ranges that overlap

- **Heat and cold cancel out.** A field inside both gets neither.
- **Heat and light do not.** Coconut trees next to both a Heat Furnace and a Sunlamp grew at normal speed.
- The range is 9 tiles wide, so a long row of fields can run past it: in one row of six, the sixth got no cold. Use such a field for a crop without climate needs.

## When to stop a crop

A full storage of raw crops earns nothing, so land should follow what the machines use.

1. Pick the top end products first (on RV18: Cranberry Chocolate at 13,480 and Strawberry Cream Puff at 5,650).
2. Stop a crop when its stock passes about 1,000 and no top product is using it up. For crops that machines eat by the thousand, such as Premium Wheat and Rice, use about 3,000.
3. Plant again when it falls back to that line. A mill on Refined Flour takes about 800 to 1,000 Premium Wheat an hour, so check fast eaters twice a day.
4. An empty field is fine. Stopping an unfinished crop refunds the seeds.

Seeds: a floor of 1,000 of each covers several days. Buy about 100 above it, because planting overnight uses some. Home Overview → Service Hub → Home Shop → Seed Shop, 100 per click. Event seeds need event currency.

Never sell raw materials or ingredients, and keep at least 50 of each end product for orders and daily tasks: [`sell-advisor`](../planner/sell-advisor.mjs) applies both rules.

## RV upgrade materials

RV19 asks for 400 Densified Timber Components, 220 Microcrystalline Ore Plates, 17,100,000 Home Coin, 38 Farmland and 19 Woodland, and takes 11 hours (read in game).

Each step takes 8 of the step below, the last one 4. From nothing, 400 Densified Timber is 819,200 Wood Block, so the long wait is the first step, not the last.

- Put most benches on Rough Lumber and most kilns on Coarse-Sifted Ore until the pile is large.
- The higher steps are quick. Switch one bench up the chain for an hour or so, then back.
- A machine on a higher step with no input just waits. Give it the lowest step instead.

`node planner/upgrade-materials.mjs planner/upgrade-example.json` counts batches, raw materials and hours from your own stock.

## Keys and buttons

| Where | What |
| --- | --- |
| Homeland, 5 / 6 / 7 / 8 | Aniimo / Manage / Build / Home Warehouse |
| 6 → Home Overview → Production Zone → View Details | Plot map; click a plot, then View Details for its fields |
| Build, F1 / F2 / F3 | Select several / grid / snapping |
| Homeland, − | Farm event page (Joyful Daily) |
| P | Aniimo storage; the Aniimo Warehouse is a tab there |

Avoid **Batch overwrite** and **Intelligent allocation** on a farm you tuned by hand: they replace recipes or workers everywhere at once.
