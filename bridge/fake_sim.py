#!/usr/bin/env python3
"""Stand-in for the Unreal simulator. Plays one night in aisles B-12 and B-14
and posts exactly the events Unreal will send. Start relay.py first.

  python3 fake_sim.py                    the demo night, about 40 seconds
  python3 fake_sim.py --fast             the same night in about 8 seconds
  python3 fake_sim.py --no-deadzone      the robot keeps its signal in aisle 14
  python3 fake_sim.py --no-booking       nobody books pallets in at 06:58
  python3 fake_sim.py --block B-12-07-B  the robot cannot see that location
  python3 fake_sim.py --start 22:00      play the whole night from 22:00
"""
import argparse
import json
import sys
import time
import urllib.error
import urllib.request

LEVELS = "ABCDE"
AISLES = ("B-12", "B-14")

# Pallets the night shift puts away without booking them in: location, label, time
PUTAWAYS = [
    ("B-14-06-C", "00417", "04:12"), ("B-14-07-C", "00418", "04:54"), ("B-14-09-B", "00422", "05:30"),
    ("B-14-03-B", "00391", "22:42"), ("B-14-04-D", "00402", "01:54"), ("B-14-05-D", "00405", "02:24"),
    ("B-14-06-D", "00409", "03:06"), ("B-14-08-A", "00413", "03:36"), ("B-14-10-C", "00420", "05:12"),
    ("B-12-03-A", "00388", "23:24"), ("B-12-07-B", "00396", "00:48"),
]
EMPTY = {"B-14-01-E", "B-14-02-E", "B-14-09-E", "B-12-10-E"}       # empty, and listed empty
BOOKINGS = [("B-14-06-C", "00417", "06:58"), ("B-14-07-C", "00418", "06:58")]
END = "07:20"


def code(aisle, bay, level):
    return f"{aisle}-{bay:02d}-{level}"


def to_min(t):
    """Site time to minutes, with the night running past midnight."""
    h, m = map(int, t.split(":"))
    total = h * 60 + m
    return total if total >= 12 * 60 else total + 24 * 60


def to_time(minutes):
    minutes %= 24 * 60
    return f"{minutes // 60:02d}:{minutes % 60:02d}"


def post(url, path, body):
    req = urllib.request.Request(url + path, data=json.dumps(body).encode(),
                                 headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=5) as r:
        r.read()


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--url", default="http://127.0.0.1:8787")
    ap.add_argument("--speed", type=float, default=0.25, help="real seconds per site minute (default 0.25)")
    ap.add_argument("--fast", action="store_true", help="0.05 seconds per site minute")
    ap.add_argument("--start", default="04:45", help="site time to start playing from (default 04:45)")
    ap.add_argument("--no-deadzone", action="store_true")
    ap.add_argument("--no-booking", action="store_true")
    ap.add_argument("--block", action="append", default=[], metavar="LOCATION")
    a = ap.parse_args()
    speed = 0.05 if a.fast else a.speed

    plan = {}

    def at(t, event):
        plan.setdefault(to_min(t), []).append(event)

    put = {p[0]: p for p in PUTAWAYS}
    label = {}
    serial = 10000
    snapshot = [{"type": "layout", "site": "Zone B",
                 "aisles": [{"id": x, "bays": 10, "levels": LEVELS} for x in AISLES]}]
    for aisle in AISLES:
        for bay in range(1, 11):
            for lv in LEVELS:
                c = code(aisle, bay, lv)
                if c in EMPTY or c in put:
                    snapshot.append({"type": "wms", "loc": c, "label": None, "t": "22:00"})
                else:
                    serial += 7
                    label[c] = f"1{serial % 10000:04d}"
                    snapshot.append({"type": "wms", "loc": c, "label": label[c], "t": "22:00"})

    for c, lab, t in PUTAWAYS:
        at(t, {"type": "putaway", "loc": c, "label": lab, "t": t})

    def what_is_there(c, t):
        if c in put and to_min(put[c][2]) <= to_min(t):
            return "pallet", put[c][1]
        if c in EMPTY or c in put:
            return "empty", None
        return "pallet", label[c]

    held = []   # scans kept on the robot while it has no signal

    def scan_bay(aisle, bay, t, no_signal):
        for lv in LEVELS:
            c = code(aisle, bay, lv)
            if c in a.block:
                e = {"type": "blocked", "loc": c, "t": t, "reason": "View obstructed"}
            else:
                saw, lab = what_is_there(c, t)
                e = {"type": "scan", "loc": c, "saw": saw, "label": lab, "t": t}
            if no_signal:
                held.append(e)
            else:
                if e["type"] == "scan":
                    e["recv"] = t
                at(t, e)

    # The robot's route: aisle 12 with signal, then aisle 14, which sits in a dead zone
    at("05:00", {"type": "robot", "state": "online", "t": "05:00", "zone": "B-12"})
    for bay in range(1, 11):
        scan_bay("B-12", bay, to_time(to_min("05:00") + 2 * (bay - 1)), False)
    dead = not a.no_deadzone
    if dead:
        at("05:38", {"type": "robot", "state": "offline", "t": "05:38", "zone": "B-14"})
    for bay in range(1, 11):
        scan_bay("B-14", bay, to_time(to_min("05:40") + (bay - 1)), dead)
    if dead:
        at("06:40", {"type": "robot", "state": "online", "t": "06:40", "zone": "C-03"})
        for e in held:
            if e["type"] == "scan":
                e["recv"] = "06:40"
            at("06:40", e)
    if not a.no_booking:
        for c, lab, t in BOOKINGS:
            at(t, {"type": "booked", "loc": c, "label": lab, "t": t})

    start, end = to_min(a.start), to_min(END)
    try:
        post(a.url, "/reset", {})
        history = [e for m in sorted(plan) if m < start for e in plan[m]]
        post(a.url, "/events", snapshot + history + [{"type": "clock", "t": to_time(start)}])
    except (urllib.error.URLError, OSError):
        sys.exit(f"Could not reach the bridge at {a.url}. Start it first with: python3 relay.py")

    notes = {"05:00": "robot starts its route in aisle B-12",
             "05:38": "robot enters the dead zone over aisle B-14 and loses signal" if dead else None,
             "06:40": "robot back in signal, sends what it saw in aisle B-14" if dead else None,
             "06:58": "two pallets booked in" if not a.no_booking else None}
    print(f"Playing {a.start} to {END}. Open {a.url}/?live to watch.")
    for m in range(start, end + 1):
        t = to_time(m)
        batch = list(plan.get(m, []))
        if m % 5 == 0 or batch or m == end:
            batch.append({"type": "clock", "t": t})
        if batch:
            post(a.url, "/events", batch)
        if notes.get(t):
            print(f"  {t}  {notes[t]}")
        time.sleep(speed)
    print(f"Done. Site time {END}.")


if __name__ == "__main__":
    main()
