#!/usr/bin/env python3
"""Checks what the bridge has received since the last reset against the event
contract, and says what the page should be showing. Start relay.py first,
run a night (Unreal or fake_sim.py), then run this.

  python3 check_events.py           check the events against the contract
  python3 check_events.py --demo    also check that it is the demo night
  python3 check_events.py --list    also print every event except wms and clock

It ends with exit code 1 if it found errors, so it can be used as a test.
"""
import argparse
import json
import re
import sys
import urllib.error
import urllib.request
from collections import Counter

LEVELS = "ABCDE"
AISLES = ("B-12", "B-14")
ALL = [f"{a}-{b:02d}-{lv}" for a in AISLES for b in range(1, 11) for lv in LEVELS]
LOC = re.compile(r"^B-1[24]-(0[1-9]|10)-[A-E]$")
TIME = re.compile(r"^([01]\d|2[0-3]):[0-5]\d$")
WORDS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve"]
KNOWN = {"layout", "wms", "clock", "putaway", "booked", "robot", "scan", "blocked"}
NEED_T = {"clock", "putaway", "booked", "robot", "scan", "blocked"}
NEED_LOC = {"wms", "putaway", "booked", "scan", "blocked"}

# The demo night: pallets put away without being booked in, and the empty locations
DEMO_UNBOOKED = {
    "B-14-06-C": ("00417", "04:12"), "B-14-07-C": ("00418", "04:54"), "B-14-09-B": ("00422", "05:30"),
    "B-14-03-B": ("00391", "22:42"), "B-14-04-D": ("00402", "01:54"), "B-14-05-D": ("00405", "02:24"),
    "B-14-06-D": ("00409", "03:06"), "B-14-08-A": ("00413", "03:36"), "B-14-10-C": ("00420", "05:12"),
    "B-12-03-A": ("00388", "23:24"), "B-12-07-B": ("00396", "00:48"),
}
DEMO_EMPTY = {"B-14-01-E", "B-14-02-E", "B-14-09-E", "B-12-10-E"}


def night(t):
    """Minutes after 22:00, the way the page orders times."""
    h, m = map(int, t.split(":"))
    return ((h - 22) % 24) * 60 + m


def word(n):
    return WORDS[n] if 0 <= n < len(WORDS) else str(n)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--url", default="http://127.0.0.1:8787")
    ap.add_argument("--demo", action="store_true", help="also check that this is the demo night")
    ap.add_argument("--list", action="store_true", help="print every event except wms and clock")
    a = ap.parse_args()

    try:
        with urllib.request.urlopen(a.url + "/log", timeout=5) as r:
            events = json.loads(r.read().decode())
    except (urllib.error.URLError, OSError, ValueError):
        sys.exit(f"Could not reach the bridge at {a.url}. Start it first with: python3 relay.py")
    if not events:
        print("The bridge has received nothing since the last reset.")
        sys.exit(1)

    errors, warns, good = [], [], []
    seen_once = set()

    def name(i, e):
        loc = e.get("loc")
        return f"event {i + 1} ({e.get('type')}{' ' + loc if isinstance(loc, str) else ''})"

    def warn_once(key, text):
        if key not in seen_once:
            seen_once.add(key)
            warns.append(text)

    wms = {}
    offs = []            # no-signal periods: {"off", "on", "i_on", "zone"}
    online = True
    first_scan = None
    last_arrival = None
    out_of_order = 0

    for i, e in enumerate(events):
        ty = e.get("type")
        if ty not in KNOWN:
            warn_once(("type", ty), f"{name(i, e)}: unknown type {json.dumps(ty)}, the page ignores it")
            continue
        ok = True
        t = e.get("t")
        if ty in NEED_T:
            if not isinstance(t, str) or not TIME.match(t):
                errors.append(f'{name(i, e)}: "t" must be a time like "05:40", got {json.dumps(t)}')
                ok = False
            elif night(t) > 600:
                warn_once(("window", t[:2]), f"{name(i, e)}: {t} is outside 22:00 to 08:00, so it falls off the page's timeline")
        loc = e.get("loc")
        if ty in NEED_LOC and (not isinstance(loc, str) or not LOC.match(loc)):
            errors.append(f'{name(i, e)}: "loc" must look like B-14-06-C (aisle B-12 or B-14, bay 01 to 10, '
                          f"level A to E), got {json.dumps(loc)}")
            ok = False
        if not ok:
            continue

        label = e.get("label")
        if ty == "wms":
            if label is not None and not (isinstance(label, str) and label):
                errors.append(f'{name(i, e)}: "label" must be a string in quotes or null, got {json.dumps(label)}')
                continue
            if loc in wms and wms[loc] != label:
                warns.append(f"{name(i, e)}: listed twice with different labels")
            if first_scan is not None:
                warn_once("wmslate", f"{name(i, e)}: the WMS listing should be sent before the robot starts scanning")
            wms[loc] = label
        elif ty in ("putaway", "booked"):
            if not (isinstance(label, str) and label):
                errors.append(f'{name(i, e)}: "label" must be a string in quotes, so leading zeros survive, '
                              f"got {json.dumps(label)}")
                continue
        elif ty == "robot":
            state = e.get("state")
            if state not in ("offline", "online"):
                errors.append(f'{name(i, e)}: "state" must be "offline" or "online", got {json.dumps(state)}')
                continue
            if state == "offline" and online:
                online = False
                offs.append({"off": t, "on": None, "i_on": None, "zone": e.get("zone")})
            elif state == "online" and not online:
                online = True
                offs[-1]["on"], offs[-1]["i_on"] = t, i
        elif ty == "scan":
            saw = e.get("saw")
            if saw not in ("pallet", "empty"):
                errors.append(f'{name(i, e)}: "saw" must be "pallet" or "empty", got {json.dumps(saw)}')
                continue
            if saw == "pallet" and not (isinstance(label, str) and label):
                errors.append(f'{name(i, e)}: a pallet needs its "label" as a string in quotes, got {json.dumps(label)}')
                continue
            if saw == "empty" and label is not None:
                errors.append(f'{name(i, e)}: an empty location must have "label": null, got {json.dumps(label)}')
                continue
            recv = e.get("recv")
            if recv is None:
                warn_once("norecv", f'{name(i, e)}: no "recv", so the page assumes the data arrived when it was seen')
                recv = t
            elif not isinstance(recv, str) or not TIME.match(recv):
                errors.append(f'{name(i, e)}: "recv" must be a time like "06:40", got {json.dumps(recv)}')
                continue
            if night(recv) < night(t):
                errors.append(f"{name(i, e)}: arrived at {recv}, before it was seen at {t}")
                continue
            if first_scan is None:
                first_scan = i
            if not online:
                errors.append(f"{name(i, e)}: sent while the robot had no signal. Hold it on the robot and send it "
                              f"after the online event, with recv set to that time")
            elif night(recv) > night(t):
                if not any(o["i_on"] is not None and o["i_on"] < i and o["on"] == recv
                           and night(o["off"]) <= night(t) <= night(o["on"]) for o in offs):
                    errors.append(f"{name(i, e)}: seen {t}, arrived {recv}, but no no-signal period explains the delay. "
                                  f"A held scan's recv must equal the time of the robot's online event")
            elif any(o["on"] and night(o["off"]) < night(t) < night(o["on"]) for o in offs):
                errors.append(f"{name(i, e)}: seen at {t} while the robot had no signal, but recv says it arrived at once")
            t = recv
        elif ty == "blocked":
            if not online:
                errors.append(f"{name(i, e)}: sent while the robot had no signal. Hold it and send it after the online event")
            continue

        if ty in ("clock", "robot", "booked", "scan"):
            if last_arrival is not None and night(t) < night(last_arrival):
                out_of_order += 1
                warn_once("order", f"{name(i, e)}: arrived out of order, time goes back from {last_arrival} to {t}. "
                                   f"Is more than one POST in flight at a time?")
            else:
                last_arrival = t

    if out_of_order > 1:
        warns.append(f"{out_of_order} events in total arrived out of order")
    missing = [x for x in ALL if x not in wms]
    if missing:
        errors.append(f"The WMS listing covers {len(wms)} of 100 locations. Missing: {', '.join(missing[:6])}"
                      f"{' and more' if len(missing) > 6 else ''}")
    dup = [lab for lab, n in Counter(v for v in wms.values() if v is not None).items() if n > 1]
    if dup:
        warns.append(f"The WMS lists the same label in more than one location: {', '.join(dup[:6])}")

    # ---- What the page makes of it (the same rules as the page) ----
    clock = None
    p_online, off_since, zones = True, None, []
    wms0, booked, scans, blocked = {}, {}, {}, {}

    def later(x, y):
        return y if x is None else x if y is None else (y if night(y) > night(x) else x)

    def lab(v):
        return None if v is None else str(v)

    for e in events:
        ty, t = e.get("type"), e.get("t")
        if ty in NEED_T and not (isinstance(t, str) and TIME.match(t)):
            continue
        if ty in NEED_LOC and not isinstance(e.get("loc"), str):
            continue
        if ty == "clock":
            clock = later(clock, t)
        elif ty == "wms":
            wms0[e["loc"]] = lab(e.get("label"))
        elif ty == "booked":
            booked[e["loc"]] = (lab(e.get("label")), t)
            clock = later(clock, t)
        elif ty == "robot":
            if e.get("state") == "offline" and p_online:
                p_online, off_since = False, t
                zones.append(e.get("zone"))
            elif e.get("state") == "online" and not p_online:
                p_online = True
            clock = later(clock, t)
        elif ty == "scan":
            recv = e.get("recv") if isinstance(e.get("recv"), str) and TIME.match(e.get("recv")) else t
            scans[e["loc"]] = (e.get("saw"), lab(e.get("label")), t, recv)
            clock = later(clock, recv)
        elif ty == "blocked":
            blocked[e["loc"]] = t

    def wms_at(loc, t):
        b = booked.get(loc)
        if b and t and night(b[1]) <= night(t):
            return b[0]
        return wms0.get(loc)

    def pending(aisle):
        if p_online:
            return False
        z = zones[-1] if zones else None
        return (not z or z == aisle) and not any(k.startswith(aisle) for k in scans)

    def cell(loc):
        if loc in blocked:
            return "blocked"
        s = scans.get(loc)
        if not s:
            return "pending" if pending(loc[:4]) else "unscan"
        was, now = wms_at(loc, s[2]), wms_at(loc, clock or s[2])
        if s[0] == "pallet":
            return "match" if was == s[1] else "cleared" if now == s[1] else "flag"
        return "empty" if was is None else "cleared" if now is None else "flag"

    state = {x: cell(x) for x in ALL}
    b14 = [state[x] for x in ALL if x.startswith("B-14")]
    cleared = b14.count("cleared")
    flags = b14.count("flag") + sum(1 for x in ALL if x.startswith("B-12") and state[x] == "flag")
    unseen = sum(1 for x in ALL if state[x] == "blocked")
    is_pending = all(c == "pending" for c in b14)

    def could_not(n):
        return f"location{'s' if n > 1 else ''} could not be scanned"

    if clock is None:
        headline = "(no clock yet, the page says it is waiting for the simulator)"
    elif is_pending:
        headline = f"No data from aisle 14 yet. Last heard from the robot at {off_since}."
    elif not flags and not unseen:
        headline = "Nothing in Zone B disagrees with the WMS yet"
    elif cleared:
        headline = f"{word(cleared)} pallet{'s' if cleared > 1 else ''} now match{'' if cleared > 1 else 'es'}."
        if flags:
            headline += f" {word(flags)} still need{'' if flags > 1 else 's'} checking."
        if unseen:
            headline += f" {word(unseen)} {could_not(unseen)}."
    elif flags:
        headline = f"{flags} pallet{'s were' if flags > 1 else ' was'} scanned in locations the WMS lists as empty"
        if unseen:
            headline += f". {unseen} {could_not(unseen)}."
    else:
        headline = f"{unseen} {could_not(unseen)}"

    # ---- Report ----
    counts = Counter(e.get("type") for e in events)
    print(f"Events since the last reset: {len(events)}  (" + ", ".join(f"{k} {v}" for k, v in counts.most_common()) + ")")
    if a.list:
        for i, e in enumerate(events):
            if e.get("type") not in ("wms", "clock"):
                print(f"  {i + 1:4d}  {json.dumps(e)}")
    for o in offs:
        held = sum(1 for s in scans.values() if o["on"] and s[3] == o["on"] and night(s[3]) > night(s[2]))
        if o["on"]:
            print(f"Robot had no signal from {o['off']} to {o['on']} ({night(o['on']) - night(o['off'])} site minutes), "
                  f"{held} scans held")
        else:
            print(f"Robot lost signal at {o['off']} and has not come back")
    late = [s for x, s in scans.items() if x.startswith("B-14") and night(s[3]) - night(s[2]) >= 5]
    print(f"Site time on the page: {clock or 'not started'}. Locations scanned: {len(scans)} of 100. "
          f"Could not scan: {len(blocked)}.")
    if late:
        print(f"Aisle 14 was seen from {min((s[2] for s in late), key=night)} and its data arrived at "
              f"{max((s[3] for s in late), key=night)}")
    print(f'The page should now say: "{headline}"')

    if a.demo:
        diffs = []
        for loc, (lb, when) in DEMO_UNBOOKED.items():
            if wms.get(loc, "?") is not None:
                diffs.append(f"the WMS should list {loc} as empty at the start")
            s = scans.get(loc)
            if s and (s[0] != "pallet" or s[1] != lb):
                diffs.append(f"the robot should see pallet {lb} at {loc}, it reported {s[0]} {s[1] or ''}".strip())
            puts = [e for e in events if e.get("type") == "putaway" and e.get("loc") == loc]
            if not puts:
                diffs.append(f"no putaway event for {loc} (pallet {lb}, {when})")
            elif puts[-1].get("label") != lb or puts[-1].get("t") != when:
                diffs.append(f"putaway at {loc} should be pallet {lb} at {when}, got {puts[-1].get('label')} at {puts[-1].get('t')}")
        for loc in DEMO_EMPTY:
            if wms.get(loc, "?") is not None:
                diffs.append(f"the WMS should list {loc} as empty")
            s = scans.get(loc)
            if s and s[0] != "empty":
                diffs.append(f"the robot should see {loc} empty")
        booked_now = sum(1 for x in ALL if x not in DEMO_UNBOOKED and x not in DEMO_EMPTY and wms.get(x))
        if booked_now != 85:
            diffs.append(f"the WMS should list a pallet in the other 85 locations, it lists {booked_now}")
        wrong = [x for x in ALL if x not in DEMO_UNBOOKED and x not in DEMO_EMPTY and x in scans
                 and (scans[x][0] != "pallet" or scans[x][1] != wms.get(x))]
        if wrong:
            diffs.append(f"{len(wrong)} booked pallets were not seen as the WMS lists them, for example {wrong[0]}")
        if len(scans) + len(blocked) < 100:
            diffs.append(f"the robot should cover all 100 locations by the end, it covered {len(scans) + len(blocked)}")
        b12_late = [x for x, s in scans.items() if x.startswith("B-12") and s[3] != s[2]]
        if b12_late:
            diffs.append(f"aisle 12 has signal, so its scans should arrive at once ({len(b12_late)} did not)")
        b14 = [s for x, s in scans.items() if x.startswith("B-14")]
        if b14 and not all(night(s[3]) > night(s[2]) for s in b14):
            diffs.append("every aisle 14 scan should be held in the dead zone and arrive later than it was seen")
        if b14 and (not offs or offs[0]["zone"] != "B-14"):
            diffs.append('the robot should go offline with "zone":"B-14" before it scans aisle 14')
        if offs and offs[0]["on"] and b14 and any(s[3] != offs[0]["on"] for s in b14):
            diffs.append("aisle 14 scans should all arrive at the time of the online event")
        got = {(e.get("loc"), e.get("label")) for e in events if e.get("type") == "booked"}
        want = {("B-14-06-C", "00417"), ("B-14-07-C", "00418")}
        if got - want:
            diffs.append(f"unexpected bookings: {sorted(got - want)}")
        if want - got:
            good.append("Not booked in yet: " + ", ".join(lb for _, lb in sorted(want - got))
                        + ". The demo night ends with these two booked in at about 06:58")
        if diffs:
            errors.extend("demo night: " + d for d in diffs)
        else:
            good.append("Demo night: matches")

    for w in warns:
        print("  WARN   " + w)
    shown = errors[:25]
    for x in shown:
        print("  ERROR  " + x)
    if len(errors) > len(shown):
        print(f"  ... and {len(errors) - len(shown)} more errors")
    for g in good:
        print("  " + g)
    print("Contract: OK" if not errors else f"Contract: {len(errors)} error{'s' if len(errors) > 1 else ''}")
    sys.exit(1 if errors else 0)


if __name__ == "__main__":
    main()
