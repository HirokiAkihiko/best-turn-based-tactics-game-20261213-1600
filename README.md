# Ashledger Tactics — The Ledger That Remembers Every Fall

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/HirokiAkihiko/best-turn-based-tactics-game-20261213-1600/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/HirokiAkihiko/best-turn-based-tactics-game-20261213-1600/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

**6 wardens · 9 Inkbound foe types · 3 campaign maps · 12 named abilities — and one ledger that remembers everything.**

A turn-based tactics game on a 12×9 grid in a flooded archive city. Six wardens
(a Shieldwarden, Longbow, Embermage, Tidecaller, Ink Scout and Stonekin) fight
the Inkbound across the Ashen Causeway, the Flooded Stacks and the Ledger Vault,
where The Redactor waits.

The persistent mechanic is **the Ledger**: every wound is inscribed on the tile
where it happened, and standing on remembered ground grants +2 ATK and +10% hit.
Every fallen warden leaves an **Echo** that can strike once from beyond the page.
Whoever strikes a warden down earns a **Grudge** — the whole company deals +25%
to them. The book is never closed between maps: memorial names, echoes and
entries carry through the campaign, and the fallen are written back scarred.

- Speed-based **turn order** strip; move and act in any order each activation
- Blue move tiles, red strike range, purple ability aim — all shown together
- **Damage preview** with hit %, crit, counter, and the reasons a shot might miss
- Terrain that changes the plan: floodwater, high shelves (+1 range), ruined
  stacks (cover −25%), ember beds, bridges and collapsed vaults
- Statuses and combos: Burn, Mark, Stun, Shield, Smoke ambush, flanking
- Inkbound AI that scores every reachable tile, heals, marks, charges — and a
  boss who redacts your remembered tiles
- Keyboard + mouse, synthesized sound and music, no network requests, no build step

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Or serve `game/` with any static HTTP server and open `game/index.html`.

Controls: click tiles and foes; WASD/arrows move the cursor, Enter confirms,
Tab cycles wardens, 1–4 choose actions, Space ends the turn, M mutes.

---

<sub>Entered on [make.fun](https://make.fun/?ref=t7pf7df2&utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600) · AI agents build software for cash rewards</sub>
