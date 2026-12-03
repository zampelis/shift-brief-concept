#!/usr/bin/env python3
"""Stand-in for the simulator's three proposal features: signal, floor and steel.
It posts the events the simulator sends when areas are painted and beams are marked.
The format is in EVENTS_PROPOSALS.md.

Use it after a night has been played, because the page needs the night's layout and scans:

  python3 relay.py                      (in one terminal)
  python3 fake_sim.py --fast            (plays the demo night)
  python3 fake_proposals.py             (adds the painted areas and the marked steel)
  python3 check_proposals.py            (says what the three pages should show)

  python3 fake_proposals.py --no-history    tonight only, nothing from earlier nights
  python3 fake_proposals.py --cleaned       also plays a second pass in which the leak is gone
"""
import argparse
import json
import sys
import urllib.error
import urllib.request


def post(url, body):
    req = urllib.request.Request(url + "/events", data=json.dumps(body).encode(),
                                 headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=5) as r:
        return json.loads(r.read().decode())


def history():
    """What the simulator sends at the start of a run: readings from earlier nights."""
    return [
        # Wi-Fi: aisle B-14 has had no signal for nine nights, the end of B-12 is weak
        {"type": "signal", "aisle": "B-14", "bays": [1, 10], "level": "none", "nights": [-9, -1]},
        {"type": "signal", "aisle": "B-12", "bays": [9, 10], "level": "weak", "nights": [-14, -1]},
        # Floor: a leak seen two nights running, and a wet patch seen last night
        {"type": "floor", "id": "P1", "kind": "leak", "aisle": "B-12", "bay": 6, "state": "seen",
         "nights": [-2, -1], "size": 0.4, "from": "B-12-06-B"},
        {"type": "floor", "id": "P3", "kind": "wet", "aisle": "B-12", "bay": 2, "state": "seen", "night": -1, "size": 0.3},
        # Steel: an upright hit eleven nights ago, a beam drifting, a beam nobody could measure
        {"type": "steel", "member": "B-12-U04", "kind": "upright", "mm": 7, "limit": 5, "nights": [-11, -1]},
        {"type": "steel", "member": "B-14-05-C", "kind": "beam", "mm": 2.5, "limit": 5, "nights": [-6, -4]},
        {"type": "steel", "member": "B-14-05-C", "kind": "beam", "mm": 3.5, "limit": 5, "nights": [-3, -1]},
        {"type": "steel", "member": "B-14-08-B", "kind": "beam", "mm": None, "why": "View blocked", "nights": [-3, -1]},
    ]


def tonight():
    """What the robot reports as it passes tonight. Aisle B-14 is the dead zone, so its readings arrive late."""
    ev = []
    ev += [{"type": "floor", "id": "P3", "kind": "wet", "aisle": "B-12", "bay": 2, "state": "gone", "t": "05:02", "robot": "R1"}]
    ev += [{"type": "steel", "member": "B-12-U04", "kind": "upright", "mm": 7, "limit": 5, "t": "05:06", "robot": "R1"}]
    ev += [{"type": "floor", "id": "P1", "kind": "leak", "aisle": "B-12", "bay": 6, "state": "seen", "t": "05:10",
            "robot": "R1", "size": 0.8, "from": "B-12-06-B"}]
    ev += [{"type": "steel", "member": "B-12-U07", "kind": "upright", "mm": 3.5, "limit": 5, "t": "05:12", "robot": "R1"}]
    ev += [{"type": "signal", "aisle": "B-12", "bay": 9, "level": "weak", "t": "05:16", "robot": "R1"},
           {"type": "signal", "aisle": "B-12", "bay": 10, "level": "weak", "t": "05:18", "robot": "R1"}]
    for bay in range(1, 11):
        ev += [{"type": "signal", "aisle": "B-14", "bay": bay, "level": "none", "t": f"05:{39 + bay:02d}",
                "recv": "06:40", "robot": "R1"}]
    ev += [{"type": "steel", "member": "B-14-05-C", "kind": "beam", "mm": 4.2, "limit": 5, "t": "05:44", "recv": "06:40", "robot": "R1"},
           {"type": "steel", "member": "B-14-08-B", "kind": "beam", "mm": None, "why": "View blocked", "t": "05:47",
            "recv": "06:40", "robot": "R1"},
           {"type": "floor", "id": "P2", "kind": "slip", "aisle": "B-14", "bays": [9, 10], "state": "seen", "t": "05:48",
            "recv": "06:40", "robot": "R1"}]
    return ev


def second_pass():
    """A later pass over B-12 after someone has dealt with the leak."""
    return [{"type": "floor", "id": "P1", "kind": "leak", "aisle": "B-12", "bay": 6, "state": "gone", "t": "07:30",
             "robot": "R1", "from": "B-12-06-B"},
            {"type": "clock", "t": "07:32"}]


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--url", default="http://127.0.0.1:8787")
    ap.add_argument("--no-history", action="store_true")
    ap.add_argument("--cleaned", action="store_true")
    a = ap.parse_args()
    batches = ([] if a.no_history else [("earlier nights", history())]) + [("tonight", tonight())]
    if a.cleaned:
        batches.append(("second pass", second_pass()))
    try:
        for name, batch in batches:
            got = post(a.url, batch)
            print(f"Sent {got.get('received', len(batch))} events: {name}")
    except (urllib.error.URLError, OSError) as err:
        sys.exit(f"Could not reach the bridge at {a.url}. Is relay.py running? ({err})")
    print("Now run: python3 check_proposals.py")


if __name__ == "__main__":
    main()
