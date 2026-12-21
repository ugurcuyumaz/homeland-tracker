# Aniimo Farmland guide for PC

Use the Sunlamp overlay for orientation and each seasonal bed's current conditions to verify working light coverage.

## Read the crop cycle from the map

1. Keep the character stationary. Open **6 → Home Overview → Production Zone → View Details → numbered plot → View Details**. Capture the base view, then click **+** once to see the crop icons and save the full product view. Click the lower end of the left zoom track above **−** to reopen the numbered grid and recenter on the next plot. Check border beds against neighboring plots. Open **Formula** for the crop and **Details** when exact stage, light, temperature, seed or local storage is in scope. Keep placed beds, empty beds and stored Farmland separate.
2. Read the recipe's stages. Earth handles reclaiming where listed, Grass sows, Water can shorten growth when watering is available, and the required worker for the finished crop depends on the formula. Some crops use **Grass collecting** and others **Dark reaping**. Hauling moves accumulated output to the Home Warehouse. Budget these actions separately from the growth timer. Longer timers alone don’t justify a higher-level worker or a full-time field slot. [In-game farming screens](https://gamewith.ai/aniimo/en/articles/how-to-farm) · [Game-data stages by recipe](https://wikily.gg/aniimo/homeland-furniture/farmland/)
3. Diagnose the actual stage. Empty seed stock needs the right seed, an idle Earth or Grass stage needs the eligible worker, and a hard light gate needs a working Sunlamp covering that bed. A moving timer can be healthy even with a watering opportunity. Check the local item buffer and Warehouse receipts before blaming hauling. A Level 6 bed has a published Item Count of **30**. A single Quick harvest can exceed the buffer and still yield the full batch, then wait for pickup before restarting. Keep the exact screen status separate from the diagnosis. [Facility capacity](https://aniimoguide.com/homeland/facilities/farmland) · [In-game storage and harvest example](https://gamewith.ai/aniimo/en/articles/how-to-farm)
4. During a staffing comparison, observe the same marked beds at two or more actual timestamps. For seed demand use time between sowings. For delivered throughput use completed harvests reaching the Warehouse, or mark the estimate provisional. Where identical beds share a Warehouse total, compare individual on-screen events or record the aggregate and its limits. A first-time mutation awaiting collection is a separate stop from a full ordinary buffer. Leave unknown flags unknown.

## Choose a recipe for its actual use

These are planning values from published game data. Confirm the named formula and gates in the EU client. Each row below uses one corresponding seed per base harvest.

| Crop or formula | Base output and growth | Rule for the plan |
| --- | --- | --- |
| Sorghum / Premium Potato / Quick Agave | 10 / 6 / 10 in 30 min | Farmland **Lv8** (RV21). Sorghum needs **light**, Agave needs **Scorching (+2)** and Ecological Module Lv9. The best Farmland earners per bed-hour. |
| Cranberry / Agave / Quick Strawberry | 7 / 6 / 26 in 40 min | Farmland **Lv7** (RV16). Cranberry needs **Freeze (−2)**, Agave **Scorching (+2)**, Strawberry **Cool (−1)** and Ecological Module Lv7. |
| Seasonal crops (Frostpine, Baby Ginger) | 8 in 40 min | See the season section below. Event crops follow the season's own seed shop. |
| Grapes / Lavender | 9 / 7 in 40 min | **Light required**. Give limited light to seasonal targets first, then confirmed stock or mutation gaps. |
| Rose / Strawberry / Ginseng | 8 / 8 / 3 in 40 min | Prefer **Cool (−1)**. If a slower cycle meets the target, compare against the cost of using an Ice worker. |
| Sugarcane | 6 in 40 min | Prefers **Scorching (+2)**. Start extra beds only if the stocked Sugarcane and Rock Candy cannot fund the chosen recipes. |
| Quick Wheat / Quick Potato / Quick Rice | 42 in 20 min / 46 in 40 min / 79 in 40 min | Farmland Lv.2 / 4 / 6 and Ecological Module Lv.1 / 3 / 5 respectively. Useful when the base ingredient is low and hauling has room. Premium Wheat is a distinct output. |
| Standard Rice / Soybean / Cotton | 18 / 16 / 7 in 40 min | Ordinary rotation for a verified milling, Growth Flower, or textile shortage. |

Use the in-game formula if a source differs. Static recipe listings still group the seasonal crops under Level 5. The November 5 patch notes describe live eligibility from Level 1 when the formula is available. Read the actual temperature at each border bed where utilities overlap. Keep Woodland recipes and their workers as separate inputs to the RV timber plan. [Official November 5 patch](https://store.steampowered.com/news/app/4126040/view/1848664643339992) · [Static Magic Pumpkin recipe](https://aniimo.gg/homeland/recipe/magic-pumpkin/) · [Level 6 game data](https://aniimo.gg/homeland/object/farmland-level-6/) · [Farmland climates and module gates](https://aniimotools.dev/systems/homeland/stations/farmland/)

Use the latest dated audit for Warehouse counts. Reserve finished orders and downstream inputs before increasing crops. Keep seasonal beds when their **harvest or mutation** goal still needs cycles, even if the ordinary crop balance is high. For regular crops, keep the smallest run that covers the next review. [Farm audit index](../audits/INDEX.md) · [Plan the beds from demand](SETUP_FROM_SCRATCH.md#4-production-chain)

## Fund the seasonal beds

The current Home Season is **Starfrost Ode** (December 10, 2026 to January 20/21, 2027). Magical Wonder Night ended on December 10. Read the live event panel for tasks, orders, mutation progress and exact deadlines.

- Four daily tasks pay **800 Frostbell**: three Home orders, one Co-op sale, one Park visit and one friend's land. Tasks reset at 04:00 server time.
- **Frostpine** (Woodland, needs light; 80% speed without a Sunlamp) and **Baby Ginger** (Farmland Lv1, needs Warm +1 from a Heat Furnace) seeds cost **4 Frostbell** each, up to **200 seeds a day**. Each seed gives 8 crops in 40 minutes.
- Joy Points: Pine Needle Ginger Candy, Pine Needle Ginger Tea and Pine Needle Wreath 20 · Cedarwood Incense 10 · Pine Needle Dye, Ginger Dye and Gingerbread Base 8 · Gingerbread Man Stocking 4.
- Pine Needle Dye = 8 Frostpine + 17 Plain Fresh Water (Carousel Mill Lv1). Gingerbread Man Stocking = Pine Needle Dye + Ginger Dye + Cotton Fabric (Joy Wheel Loom). Keep one Well on Plain Fresh Water while the event runs.

Seed budget at the 200-a-day cap: 200 seeds = 800 Frostbell, which is the full daily task income. At a 40-minute planting interval one bed uses 36 seeds a day, so the cap feeds about **5 seasonal beds**. Use the measured time between plantings, which includes worker wait and storage delays. Event goods are never sold; they go to Joy Points.

[Season guide with seed pricing and event panels](https://aniimotools.dev/systems/homeland/home-season/) · [December 10 update notes](https://wikily.gg/aniimo/patches/season-2-echoes-of-the-singing-sea-part-i-december-10-update-notice) · [Climate and placement rules](../planner/sources/HOMELAND-CLIMATE-AND-LAYOUT.md)

## Handle mutations and workers

- Read the **Plant Research Module** and **Home Index**. For seasonal plants, also read the event crop mutation bonus rank and its next threshold. Track these separately from seasonal reward points. Every eligible completed cycle is a chance. Budget more trials when useful, and use tonics as time savings only where another cycle can actually run. Keep both seed supply and pickup capacity in the estimate. [Crop mutation data](https://aniimotools.dev/systems/homeland/crops-and-facilities/) · [Seasonal mutation bonus and exchange](https://aniimotools.dev/systems/homeland/home-season/)
- Record first-time variants waiting in the field by plot, bed and exact tooltip if shown, along with the repeat auto-collection setting and any verified exchange alternative. Preserve those copies and leave them out of ordinary ingredients. The audit records the pending harvest; the south aisle is the user's short pickup route. [First-time harvest and repeat collection](https://aniimotools.dev/systems/homeland/crops-and-facilities/)
- For the smallest crew, check **Basic Shrubclaw** for Earth 3/Grass 2/Hauling 3, **Basic Leafy** for Grass 3/Water 2/Hauling 3, and **Basic Glacy** for Water 3/Hauling 3/Ice 2. Treat them as candidates for overlapping coverage only where job times and actual assignments permit. Cover the real Grass or Dark harvest stage, confirm the lamp remains staffed, and add a specialist only where throughput fails. Keep saved battle and Explore copies reserved. Use the measured crew and Wishstar Jar limits to decide which copies to move to Homebuilding. [Shrubclaw](https://aniimo.gg/aniimo/shrubclaw/) · [Leafy](https://aniimo.gg/aniimo/leafy/) · [Glacy](https://aniimo.gg/aniimo/glacy/) · [Staffing plan](FARM_STAFFING_PLAN.md)

For broader reference, use the [RV and module unlock table](https://aniimoguide.com/homeland/rv-levels), [farmland level and recipe table](https://aniimoguide.com/homeland/facilities/farmland), and [Homeland recipe browser](https://aniimo.gg/homeland/recipes/). Treat generic efficiency rankings as leads to compare against the account's orders, current stock and observed cycle times.
