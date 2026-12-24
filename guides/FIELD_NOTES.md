# Field notes: bosses, Aniilog and counter parties

Things learned by playing in December 2026 that the generated guides don't cover. Bosses in general: [BOSSES.md](BOSSES.md). Regions and conditional spawns: [REGIONS.md](REGIONS.md).

## Omega Tuckin, Lv 65

Grass, weak to Fire, Wind and Dark, in The Mistwoods. A chest costs 50 Primegy, with 3 rewards a week. The timings come from a recording of one win in about 1:40 with Scorchhowl.

| Time | What it does | What to do |
| --- | --- | --- |
| 0:05 | Earth Shield: every hit is "Immune". Hummins jump at you, red areas appear | Don't attack. Circle close to its body and keep moving |
| 0:18 | Golden ring pushes you back, skills locked for about 2 s | Wait it out |
| 0:21 | A green circle follows you, a vine hammer rises | Get ready |
| 0:25 | The hammer falls, about 3.5 s after the circle | Dash sideways about 3 s after the circle appears |
| 0:26 | "Hit the Hammer!" | 3 or 4 basic hits and a skill cause BREAK |
| 0:30 | Dazed for about 15 s, no shield | All your damage, ultimate included |
| 0:47 | The shield is back, with more red areas | Circle again |
| 1:05 | Golden ring, then three slams (1:10, 1:11, 1:15) | Dodge all three. Only the third hammer sticks; hit it for the second BREAK |
| 1:36 | Hides in a maze of rock walls, no shield | Stay next to it and keep hitting |

What goes wrong: locking on during the intro does nothing, so lock on once the health bar shows. Without a lock, turn the camera while you circle, or you walk out of the arena. A pause between BREAK and your damage wastes most of the dazed time.

## Aniilog and region completion

- Map → region name opens a panel with the region's Aniimo. Dimmed icons are missing ones. The Aniilog (K) shows missing entries in grey.
- To raise the Aniilog level, open an entry's **Topics** tab: many cheap topics give 10 points each. Then report at the Research Console.
- **Tubster, Beach Form** (Echoback Landing) appears near (-1613, 1360) after you collect the four Incredible Eggs at (-1658, 1323), (-1469, 1591), (-1295, 1713) and (-1235, 1737).
- **Tubster, Highland Form** (Zephyrus Landbridge): two eggs are on the top floor of the Sandcastle Hill cave (281, 1732) and in Blazing Rock Cavern (596, 1461), entered through the crater at (403, 1431). The third is on a summit in the north-west; guides disagree between (20, 1812) and (111, 1874).
- Some guides list the waypoint's position as the egg's. Compare two sources before a long walk.
- Map pins: click a spot, read the exact coordinates at the bottom left, then Confirm.

## One party per enemy element

Name each saved party after the element it beats (names can't contain spaces, so `Anti-Fire`). You then pick by the enemy, not by memory. `node db/search.mjs counter Fire` lists candidates for an element, and [META_TEAMS.md](META_TEAMS.md) the proven cores. Keep party 1 free for exploring, and don't use party members as farm workers.
