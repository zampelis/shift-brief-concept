# Events for the three proposals: signal, floor and steel

Version 1, 28 November 2026. These are additions to the bridge format. Nothing that exists today changes. The relay passes these events through as they are, and a page that does not know them ignores them.

Two files belong with this one: `fake_proposals.py` posts an example of every event, and `check_proposals.py` checks what the bridge received and says what the three pages should show.

## Rules shared by the three

- As today: each event is a JSON object with a `type`, posted to `/events` alone or in a list. `t` is site time as `HH:MM`. `recv` is the time the reading arrived, when that is later than `t`. `robot` is the robot's name, and `R1` if left out.
- A reading taken where there is no signal is held and released when the robot is back, with `recv`. This is exactly how scans behave today.
- **Nights.** `night` is a whole number. 0, or no `night` at all, is tonight: the night being played. -1 is last night, and so on back to -14. `nights: [from, to]` gives the same reading for every night in the range. A range must end at -1 or earlier.
- **Earlier nights are sent at the start of a run**, in the same POST as `layout`, and again after every `reset`. They need no `t`.
- **Tonight is sent by a robot as it passes**, with `t`. Nothing about tonight is sent before a robot has been there. The page shows what a robot reported, never what was painted.
- `layout.history` is optional: the number of earlier nights the simulator holds. If it is absent the page takes 14.

## signal

How good the connection was in front of one bay.

```json
{"type":"signal","aisle":"B-14","bay":6,"level":"none","t":"05:45","recv":"06:40","robot":"R1"}
{"type":"signal","aisle":"B-14","bays":[1,10],"level":"none","nights":[-9,-1]}
```

| Field | Meaning |
|---|---|
| `aisle` | The aisle id, as in `layout` |
| `bay` or `bays` | One bay (a whole number from 1), or `[from, to]` |
| `level` | `good`, `weak` or `none` |
| `dbm` | Optional. The measured strength, for example -71 |

- Send a sample only where the signal is weak or missing. A bay that has a scan tonight and no sample counts as good. A bay with no scan tonight is not known.
- On earlier nights every bay counts as good unless a sample says otherwise.
- The `robot` events for going offline and coming back online stay exactly as they are. A robot inside a "none" area is offline, as it is in the dead zone today.

## floor

Something a robot found on the floor of an aisle, or no longer finds.

```json
{"type":"floor","id":"P1","kind":"leak","aisle":"B-12","bay":6,"state":"seen","t":"05:10","size":0.8,"from":"B-12-06-B"}
{"type":"floor","id":"P1","kind":"leak","aisle":"B-12","bay":6,"state":"seen","nights":[-2,-1],"size":0.4,"from":"B-12-06-B"}
{"type":"floor","id":"P2","kind":"slip","aisle":"B-14","bays":[9,10],"state":"seen","t":"05:48","recv":"06:40"}
{"type":"floor","id":"P1","kind":"leak","aisle":"B-12","bay":6,"state":"gone","t":"07:30","from":"B-12-06-B"}
```

| Field | Meaning |
|---|---|
| `id` | A short name for the patch. The same patch keeps its id on every night and every pass |
| `kind` | `wet`: liquid seen on the floor. `leak`: liquid under a location, which it probably comes from. `slip`: the robot's own wheels slipped |
| `aisle`, `bay` or `bays` | Where it is: the floor in front of those bays |
| `state` | `seen`, or `gone` |
| `from` | For a leak: the location above it, for example `B-12-06-B`. Required for a leak |
| `size` | Optional. Square metres |

- `seen` is sent every time a robot passes the patch.
- `gone` is sent when a robot passes a place where it reported this patch before, and the patch is no longer there.
- A patch reported on an earlier night, with neither `seen` nor `gone` tonight, is "not checked" until a robot passes.

## steel

One measurement of one beam or one upright.

```json
{"type":"steel","member":"B-12-U04","kind":"upright","mm":7,"limit":5,"t":"05:06","robot":"R1"}
{"type":"steel","member":"B-12-U04","kind":"upright","mm":7,"limit":5,"nights":[-11,-1]}
{"type":"steel","member":"B-14-08-B","kind":"beam","mm":null,"why":"View blocked","nights":[-3,-1]}
```

| Field | Meaning |
|---|---|
| `member` | A beam is named by the location that rests on it: `B-14-05-C`. An upright is the aisle, `-U` and two digits: `B-12-U04` stands after bay 04, and `U00` is the end before bay 01 |
| `kind` | `beam` or `upright` |
| `mm` | How far the member is from its normal shape, in millimetres. `null` when it could not be measured |
| `why` | Required when `mm` is `null`, for example "View blocked" |
| `limit` | Optional. The limit for this member in millimetres. 5 if absent |

- Send a reading only for a member that is not normal or could not be measured. A member with no reading on a night counts as measured and normal, 0 mm, if its bay was scanned that night. Tonight that means a scan has arrived for the bay. On earlier nights every bay counts as scanned.
- The four marks of the simulator are sent as: green 0 mm (or nothing), yellow 3.5 mm, red 7 mm, uncertain `null`.

### How the page turns two nights into a state

The user picks two nights, From and To. For each member, A is its reading on the From night and B its reading on the To night. The measuring error is 2 mm.

| State | Rule | Colour |
|---|---|---|
| Not known | A or B was not measured | Hatched |
| Moved past the limit | B is over the limit, and B differs from A by more than the error | Red |
| Past the limit, no change | B is over the limit, and B is within the error of A | Red |
| Moved | B differs from A by more than the error, and B is inside the limit | Amber |
| Steady | Everything else | Green |

A member that is over its limit on the To night is never drawn as steady.

## Checking

```
python3 relay.py                (one terminal)
python3 fake_sim.py --fast      (plays the demo night)
python3 fake_proposals.py       (adds painted areas and marked steel; --cleaned adds a second pass)
python3 check_proposals.py      (checks the events, says what the pages should show; --from -14 compares further back)
```

After the three commands, with the default comparison of last night with tonight, the checker prints:

- Signal: B-12 weak in bays 09 to 10 and good in 01 to 08. B-14 no signal in bays 01 to 10, on 10 of the last 15 nights, with 50 readings arriving late.
- Floor: P1, a leak at B-12 bay 06 from B-12-06-B, still there, 3 nights running. P2, slippery at B-14 bays 09 to 10, new tonight. P3, a wet patch at B-12 bay 02, gone.
- Steel: B-12-U04 past the limit, no change (7 to 7 mm). B-12-U07 moved (0 to 3.5 mm). B-14-05-C steady (3.5 to 4.2 mm). B-14-08-B not known (view blocked).
- With `--from -14`: B-12-U04 moved past the limit (0 to 7 mm), and B-14-05-C moved (0 to 4.2 mm).
