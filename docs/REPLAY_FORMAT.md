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
  "noteMask": [1,0,1],
  "deaths": 1,
  "stomps": 3,
  "public": false
}
```

Modes: `story`, `trial`, `ta`, `tafull`, `endless`, `custom`. Replays of replays
are never recorded.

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

## Share links

`Replay → Share` produces:

```
https://host/path/index.html#replay=<base64url>
```

The fragment is `JSON.stringify(blob)` → UTF-8 → base64url (no padding), decoded
with `Wren.decodeReplay`. A shared blob is the same record with:

* every second frame kept (10 Hz) to shrink links;
* enemy/villager detail stripped;
* `author`, `name`, `code` and masks retained.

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
  chat-app URL limits, so the theater also submits to the backend when configured.

## Privacy

* Recording is local by default. Nothing leaves the device until **Share** is
  pressed (link copied or backend submission).
* Shared blobs contain the keeper name stored in the save profile. Rename the
  profile before sharing if that matters.
* Deleting a replay removes it from the local store; it does not retract an
  already-copied link.
