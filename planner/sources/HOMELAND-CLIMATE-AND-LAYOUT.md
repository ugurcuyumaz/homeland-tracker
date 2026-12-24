# Homeland climate, power and layout rules (sources checked 16 December 2026)

Community reference. If the live screen disagrees, the live screen wins. Sources at the bottom.

## Climate units
- **Heat Furnace / Cooling Unit:** the 9×9 tiles around it. Every plot and facility touching that area gets the climate. Price 8,200, one level. Placement limit 3 each from RV17.
- **Worker required:** a Fire Aniimo (Lv1) must run the Heat Furnace, an Ice Aniimo (Lv1–2) the Cooling Unit. Without its worker the unit gives no climate. Place the unit and assign its worker first, then plant.
- **Crop needs:** +1 Baby Ginger, Cherry Blossom, Chestnut · +2 Cocoa, Coconut, Agave, Sugarcane, Palm Bark, Natural Rubber · −1 Strawberry, Rose, Apple, Ginseng · −2 Cranberry, Maple Syrup. Full list: `audits/2026-12-03/production-data.json` → `recipes[].temperature`.
- **Missing climate:** ±1 short gives 80% speed, ±2 short gives 50% (aniimotools). Aniimoverse says the crop stops with "The temperature is not suitable". Live evidence (16 December): Cocoa without a heater took about 80 min to harvest against a 40 min base, so 50% speed.
- **Opposite climate:** a cool crop next to a heater does worse than with no unit at all. Keep hot, warm and cold clusters apart. Inside both ranges a field gets neither. Heat and light do not cancel: Coconut trees in both grew at normal speed (in game, 23 December).
- **Sunlamp:** the 9×9 tiles around it, needs a Light worker. Placement limit 1 at RV9, 2 at RV13, 3 at RV19. Lavender, Grapes, Sorghum, Walnut and Orange Flower don't grow without light; Frostpine Needles and Starfruit grow at 80% without it.
- **10 December:** Agave Syrup now needs Natural Mineral Spring (`planner/catalog-patches.json`). An Aniimo can be locked to a facility; lock your climate and Sunlamp workers.

## Power
- **Crackle Generator** wattage: L1 600, L2 800, L3 1,000, L4 1,200, L5 1,500, L6 1,800.
- Buying L1 costs 21,000. Upgrades: L2 45,000 · L3 120,000 · L4 340,000 · L5 720,000 · L6 1,250,000.
- Placement limit 3 at RV18.
- A facility in electric mode must touch a purple tile (generator or Crackle Power Pole). In the catalog, electric time is shorter than worker time (for example Cranberry Chocolate 405 s with a worker, 270 s electric).

- Supply above 100% speeds electric machines up, to 120% at most; below 100% they slow down (in game, 24 December). More: [HOMELAND_OPERATIONS.md](../../guides/HOMELAND_OPERATIONS.md#power).

## Storage and hauling
- A Storage Unit lets a Hauling worker carry full facility output to Home storage. No storage, no hauling. Its range is not published. Put storage next to processing facilities and on your walking path.

## Checking the layout
- Turn on the range layer with Build → Settings → **Displayed Range**. Check the near and far edge of a plot before planting a block.
- When placing a unit in Build, the game shows "Recommended 🔥/❄" and "Recommendations met" labels. A "Requirements 🔥" label marks a plot that is missing its climate.
- Community RV18 advice: the aniimoguide planner suggests selling Cranberry Chocolate, Dried Strawberries and Coconut Cooler for 377,813 Home Coin per hour at RV18.

## Event (Starfrost Ode, 10 December – 20/21 January)
- 4 daily tasks give 800 Frostbell: 3 Home orders, 1 Co-op sale, 1 Park trip, 1 friend's land. Tasks reset at 04:00 server time.
- Frostpine and Baby Ginger seeds cost 4 Frostbell each. At most 200 seeds a day. 8 products per seed, 40 min.
- Joy Points: Pine Needle Ginger Candy, Pine Needle Ginger Tea and Pine Needle Wreath 20 · Cedarwood Incense 10 · Pine Needle Dye, Ginger Dye and Gingerbread Base 8 · Gingerbread Man Stocking 4.
- Pine Needle Dye = 8 Frostpine + 17 Plain Fresh Water (Carousel Mill Lv1).
- Gingerbread Man Stocking = Pine Needle Dye + Ginger Dye + Cotton Fabric (Joy Wheel Loom).

Sources: [aniimotools stations](https://aniimotools.dev/systems/homeland/stations/) · [Heat Furnace](https://aniimotools.dev/systems/homeland/stations/heat-furnace/) · [Cooling Unit](https://aniimotools.dev/systems/homeland/stations/cooling-unit/) · [Crackle Generator](https://aniimotools.dev/systems/homeland/stations/crackle-generator/) · [Aniimoverse Homeland](https://www.aniimoverse.com/guides/homeland) · [Home Season](https://aniimotools.dev/systems/homeland/home-season/) · [aniimoguide RV planner](https://aniimoguide.com/homeland)
