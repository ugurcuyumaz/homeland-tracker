# Audit index

Dated snapshots of one account's farm, kept as worked examples. Use the newest one that covers what you need, and refresh live values in game before acting.

| Date | Contents |
| --- | --- |
| [2026-12-03](2026-12-03/production-data.json) | Production catalog: 263 recipes with inputs, outputs, Co-op prices, timings, climate, light, family and module gates. Read by every planner through `planner/catalog.mjs`; later changes live in `planner/catalog-patches.json`. |
| [2026-11-15](2026-11-15/README.md) | Example farm audit at RV14: sale budget for RV15, placement after a Farmland upgrade, residents and food. |

To make your own audit, record observations with the tracker (`node tracker/cli.mjs import FILE`) and run the planners on your numbers.
