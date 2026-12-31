# Ranking score

Player Rankings uses one transparent **combined score** per save profile. It is
computed on the client from the canonical save and the feature stores, and the
same components are submitted to SpacetimeDB so the server recomputes and
stores the authoritative shared score.

| Component | Points each | Cap |
| --- | --- | --- |
| Levels cleared | 250 | 15 levels |
| Silver bell notes | 40 | 45 notes |
| Chime shards | 3 | all shards in cleared levels |
| Best score | ÷ 20 | 200,000 points counted |
| Per-level Time Attack records | 150 | 15 levels |
| Full-game Time Attack record | 500 | 1 |
| Replays kept | 30 | 12 replays |
| Achievements | 75 | 32 achievements |

Formula:

```
score = cleared×250 + notes×40 + shards×3 + floor(min(best, 200000)/20)
      + taLevels×150 + (fullGame ? 500 : 0)
      + min(replays, 12)×30 + achievements×75
```

## Why these weights

* **Progress first.** Ringing bells and finding notes dominate, so a player who
  plays the story is never punished for ignoring Time Attack.
* **Skill is a multiplier, not a wall.** Time Attack records and the best score
  add meaningful points but cannot outweigh fifteen cleared levels.
* **Collection is bounded.** Shards and notes are capped by what exists, and
  shards are counted from per-level maxima, so replaying a level cannot farm
  points. Spending shards in the wardrobe shop unlocks cosmetics but does not
  reduce the shards counted on this board.
* **Curation counts a little.** Keeping replays and earning achievements adds a
  small tail without turning the board into a checklist race.
* **One number, no hidden multipliers.** Everything is visible in the profile
  breakdown, so two players can compare honestly.

## Anti-farm rules

* `stats.js` stores **per-level maxima** for shards, notes and stomps. Clearing a
  level again never adds to the totals.
* Best score uses the save's single best score, capped at 200,000 for ranking.
* Time Attack records count distinct levels with a personal record, not runs.
* Replays are capped at 12 for points even if more are saved.
* Achievements are one-time unlocks stored per profile.

## Where the number appears

* **Rankings hero** — your live combined score and top contributing parts.
* **Player profile** — full breakdown per component, for you and for any row you
  click.
* **Statistics** — the score is shown next to the completion bar.
* **Submission** — `submit_stats` publishes the component counters; the server
  recomputes this formula, stores it in `player_stats.ranking_score`, and the
  shared board sorts by it. The client never sends a ranking score.

## Server mirror

`server/spacetimedb/src/index.ts` implements the same weights in `ranking_score()`
with the same caps (levels 64, notes/shards 10,000, best 200,000 counted,
Time Attack 64, replays 12 counted, achievements 128). The JavaScript mirror
`Wren.rankScoreFrom` is unit-tested against `Wren.breakdown`, so local and shared
profiles agree. All server counters are merged monotonically, while
`full_game_ms` keeps the fastest completion time; retries cannot inflate or
reset a record. `submit_stats` also updates the single aggregate `world_totals`
row from the same per-player deltas, which feeds the six Global Statistics
metrics without exposing individual saves.
