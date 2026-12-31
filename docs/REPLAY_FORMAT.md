# Replay format

Replays are sample-based and engine-agnostic. A recording is a small JSON object;
frames are arrays, not objects, to keep share links compact.

## Stored record

```json
{
  "v": 1,
  "id": "rep-lq3k2-8f1c2a",
  "ts": 1760000000000,
  "mode": "story",
  "level": 4,
  "author": { "id": "keeper-...", "name": "Lantern-keeper 1" },
  "name": "Belltower Hill",
  "code": "1-5",
  "frames": [ ... ],
  "time": 74.25,
  "score": 5310,
  "shards": 6,
  "notes": 2,
  "shardMask": [1,1,0,1,1,1,0],
  "heartMask": [0,1],
  "noteMask": [1,0,1],
  "picks": [[3.2, 0, 0], [17.4, 1, 0], [31.0, 2, 0]],
  "deaths": 1,
  "stomps": 3,
  "public": false
}
```

Modes: `story`, `trial`, `ta`, `tafull`, `endless`, `custom`. Replays of replays
are never recorded.

## Recording modes

The Replay Theater offers three modes, stored under `replay:prefs` per save
profile:

| Mode | Behaviour |
| --- | --- |
| **Every run** (default) | A finished run is recorded automatically. |
| **Best runs** | The run is kept only when it beats the saved best for that mode and level. Timer modes rank on elapsed time; other modes rank on score, then time. |
| **Manual** | Nothing records until **Arm next run** is pressed. An armed run records the next level and keeps recording across the level changes of a full-game Time Attack. **Stop & save** finalises early. |

Personal bests live under `replay:bests`, keyed `mode:level`, and are refreshed
by every kept run in any mode. **Best runs** compares against that baseline with
`Wren.replayBetter`, so a slower or lower-scoring run is discarded before it is
stored.

## Frame layout

Sampled at 20 Hz (one frame per 50 ms). Each frame is a positional array:

```
[ t, x, y, face, anim, visible, enemies, lost ]
```

| Index | Meaning |
| --- | --- |
| 0 | seconds since level start |
| 1, 2 | player position in world pixels |
| 3 | facing (`1` right, `-1` left) |
| 4 | animation frame index |
| 5 | visible (`1`/`0`, for death/respawn flashes) |
| 6 | enemies: `[[x, y, alive], ...]` or omitted |
| 7 | lost villager `[x, y]` or omitted |

Duplicate consecutive frames (same time, position and enemies) are dropped.

## Pickup timeline

`picks` replays collections while the level is watched:

```
[ seconds, kind, index ]
```

| Kind | Pickup |
| --- | --- |
| 0 | chime shard |
| 1 | heart apple |
| 2 | silver note |

A pickup is drawn until playback reaches its entry, then it disappears exactly
when the recorded runner took it. This is separate from the end-of-run masks:
the masks are totals for cards and statistics, while `picks` carries the timing.
Manual recordings use their first sample as the baseline, so pickups that were
already gone when recording started stay gone.

Replays recorded before the timeline existed have no `picks`. Playback then
reconstructs collection from the frames: a pickup whose end-of-run mask says it
was taken disappears the moment the recorded runner's path passes through its
collection box (the same 22×34 / 24×34 / 26×38 box the game uses). When the
replay ends, the masks are applied so leftovers match the recorded result.
Teleports such as respawns are not swept.

## Share links

`Replay → Share` produces:

```
https://host/path/index.html#replay=<base64url>
```

The fragment is `JSON.stringify(blob)` → UTF-8 → base64url (no padding), decoded
with `Wren.decodeReplay`. A shared blob is the same record with:

* every second frame kept (10 Hz) to shrink links;
* enemy/villager detail stripped;
* `author`, `name`, `code`, masks and the `picks` timeline retained.

A link that loads the game imports the replay into the local theater and opens it.
The fragment is removed with `history.replaceState` after import, so refreshing
does not re-import.

Paste-to-import accepts the full link or just the code (anything before
`#replay=` is ignored).

## Size and limits

* In-engine recordings: max 6,000 frames (5 minutes at 20 Hz), then the recording
  is finalised early.
* Theater keeps the newest 12 replays per save profile.
* The backend rejects replay payloads over 1.5 MB.
* Share links are best kept under a few hundred KB; long Endless runs may exceed
  chat-app URL limits, so the theater also submits to the SpacetimeDB backend.

## Privacy

* Recording stays in the profile's server-backed state and never appears in the
  shared archive until **Share** (link copied or SpacetimeDB submission).
* Shared blobs contain the keeper name stored in the save profile. Rename the
  profile before sharing if that matters.
* Deleting a replay removes it from the local store; it does not retract an
  already-copied link.
