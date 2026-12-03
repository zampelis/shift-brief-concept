#!/usr/bin/env python3
"""Checks the signal, floor and steel events the bridge received, and says what the
three proposal pages should show. The format is in EVENTS_PROPOSALS.md.

  python3 check_proposals.py                 reads http://127.0.0.1:8787/log
  python3 check_proposals.py --from -14      compares 14 nights ago with tonight (default: last night with tonight)
  python3 check_proposals.py --file log.json reads a saved log instead
  python3 check_proposals.py --list          also prints the three kinds of event

Exit code 1 means at least one event does not follow the format.
"""
import argparse
import json
import re
import sys
import urllib.error
import urllib.request

ERR_MM = 2.0          # measuring error: a smaller difference is "Steady"
DEFAULT_LIMIT = 5.0
DEFAULT_HISTORY = 14  # earlier nights the simulator holds, unless layout.history says otherwise
LEVELS = ("good", "weak", "none")
KINDS = ("wet", "leak", "slip")
TIME = re.compile(r"^([01]\d|2[0-3]):[0-5]\d$")
BEAM = re.compile(r"^(.+)-(\d\d)-([A-Z])$")
UPRIGHT = re.compile(r"^(.+)-U(\d\d)$")
LOC = re.compile(r"^(.+)-(\d\d)-([A-Z])$")


def minutes(t):
    """Site time to minutes, with the night running past midnight."""
    h, m = map(int, t.split(":"))
    return (h + 24 if h < 12 else h) * 60 + m


def bays_of(e):
    if "bays" in e:
        return list(range(e["bays"][0], e["bays"][1] + 1))
    return [e["bay"]]


def nights_of(e):
    if "nights" in e:
        return list(range(e["nights"][0], e["nights"][1] + 1))
    return [e.get("night", 0)]


def spans(nums):
    """[1,2,3,7] -> 'bays 01 to 03 and 07'"""
    nums = sorted(set(nums))
    out, i = [], 0
    while i < len(nums):
        j = i
        while j + 1 < len(nums) and nums[j + 1] == nums[j] + 1:
            j += 1
        out.append(f"{nums[i]:02d}" if i == j else f"{nums[i]:02d} to {nums[j]:02d}")
        i = j + 1
    return ("bay " if len(nums) == 1 else "bays ") + ", ".join(out)


def night_name(n):
    return "tonight" if n == 0 else "last night" if n == -1 else f"{-n} nights ago"


def validate(events, aisles):
    """Returns (problems, proposal events that are well formed)."""
    bad, good = [], []

    def where(i, e):
        return f"event {i + 1} ({e.get('type')})"

    for i, e in enumerate(events):
        ty = e.get("type")
        if ty not in ("signal", "floor", "steel"):
            continue
        p = []
        # night or nights
        if "night" in e and "nights" in e:
            p.append("has both night and nights")
        if "night" in e and not (isinstance(e["night"], int) and e["night"] <= 0):
            p.append("night must be 0 or a negative whole number")
        if "nights" in e:
            n = e["nights"]
            if not (isinstance(n, list) and len(n) == 2 and all(isinstance(x, int) for x in n) and n[0] <= n[1] <= -1):
                p.append("nights must be [from, to] with from <= to <= -1 (tonight is always sent by the robot, with t)")
        tonight = "nights" not in e and e.get("night", 0) == 0
        if tonight:
            if not (isinstance(e.get("t"), str) and TIME.match(e["t"])):
                p.append("a reading from tonight needs t as HH:MM")
            elif "recv" in e and not (isinstance(e["recv"], str) and TIME.match(e["recv"]) and minutes(e["recv"]) >= minutes(e["t"])):
                p.append("recv must be HH:MM and not earlier than t")
        # place
        if ty in ("signal", "floor"):
            a = e.get("aisle")
            if not isinstance(a, str):
                p.append("needs aisle")
            if ("bay" in e) == ("bays" in e):
                p.append("needs bay or bays, not both")
            elif "bay" in e and not (isinstance(e["bay"], int) and e["bay"] >= 1):
                p.append("bay must be a whole number from 1")
            elif "bays" in e and not (isinstance(e["bays"], list) and len(e["bays"]) == 2
                                      and all(isinstance(x, int) for x in e["bays"]) and 1 <= e["bays"][0] <= e["bays"][1]):
                p.append("bays must be [from, to]")
            if not p and aisles:
                if a not in aisles:
                    p.append(f"aisle {a} is not in the layout")
                elif max(bays_of(e)) > aisles[a]["bays"]:
                    p.append(f"aisle {a} has only {aisles[a]['bays']} bays")
        if ty == "signal" and e.get("level") not in LEVELS:
            p.append("level must be good, weak or none")
        if ty == "floor":
            if not isinstance(e.get("id"), str) or not e.get("id"):
                p.append("needs id")
            if e.get("kind") not in KINDS:
                p.append("kind must be wet, leak or slip")
            if e.get("state") not in ("seen", "gone"):
                p.append("state must be seen or gone")
            if e.get("kind") == "leak" and not (isinstance(e.get("from"), str) and LOC.match(e["from"])):
                p.append("a leak needs from, the location it comes from")
            if "size" in e and not isinstance(e["size"], (int, float)):
                p.append("size must be a number (square metres)")
        if ty == "steel":
            m, k = e.get("member"), e.get("kind")
            if k not in ("beam", "upright"):
                p.append("kind must be beam or upright")
            elif not isinstance(m, str) or not (BEAM.match(m) if k == "beam" else UPRIGHT.match(m)):
                p.append("member must look like B-14-05-C for a beam or B-14-U03 for an upright")
            else:
                mm_ = BEAM.match(m) if k == "beam" else UPRIGHT.match(m)
                a, idx = mm_.group(1), int(mm_.group(2))
                if aisles:
                    if a not in aisles:
                        p.append(f"aisle {a} is not in the layout")
                    elif (k == "beam" and not 1 <= idx <= aisles[a]["bays"]) or (k == "upright" and not 0 <= idx <= aisles[a]["bays"]):
                        p.append(f"aisle {a} has only {aisles[a]['bays']} bays")
            if "mm" not in e:
                p.append("needs mm (a number, or null when it could not be measured)")
            elif e["mm"] is None:
                if not e.get("why"):
                    p.append("mm is null, so it needs why")
            elif not (isinstance(e["mm"], (int, float)) and e["mm"] >= 0):
                p.append("mm must be a number from 0, or null")
            if "limit" in e and not (isinstance(e["limit"], (int, float)) and e["limit"] > 0):
                p.append("limit must be a number above 0")
        if p:
            bad.append(f"{where(i, e)}: " + "; ".join(p))
        else:
            good.append(e)
    return bad, good


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--url", default="http://127.0.0.1:8787")
    ap.add_argument("--file")
    ap.add_argument("--from", dest="frm", type=int, default=-1, help="night to compare from (default -1, last night)")
    ap.add_argument("--to", type=int, default=0, help="night to compare to (default 0, tonight)")
    ap.add_argument("--list", action="store_true")
    a = ap.parse_args()
    if a.file:
        events = json.load(open(a.file, encoding="utf-8"))
    else:
        try:
            with urllib.request.urlopen(a.url + "/log", timeout=5) as r:
                events = json.loads(r.read().decode())
        except (urllib.error.URLError, OSError) as err:
            sys.exit(f"Could not reach the bridge at {a.url}. Is relay.py running? ({err})")

    layout = next((e for e in reversed(events) if e.get("type") == "layout"), None)
    aisles = {x["id"]: {"bays": int(x["bays"]), "levels": x.get("levels", "ABCDE")} for x in (layout or {}).get("aisles", [])}
    history = int((layout or {}).get("history", DEFAULT_HISTORY))
    bad, ev = validate(events, aisles)
    counts = {t: sum(1 for e in ev if e["type"] == t) for t in ("signal", "floor", "steel")}
    print(f"{len(events)} events in the log. Signal {counts['signal']}, floor {counts['floor']}, steel {counts['steel']}.")
    if not layout:
        print("Note: no layout event in the log, so aisles and bays could not be checked. Play a night first.")
    if a.list:
        for e in ev:
            print("  ", json.dumps(e))
    for b in bad:
        print("WRONG ", b)

    # which bays the robots scanned tonight, and which scans arrived late
    scanned, late, offs = set(), {}, []
    for e in events:
        if e.get("type") in ("scan", "blocked") and isinstance(e.get("loc"), str) and LOC.match(e["loc"]):
            m = LOC.match(e["loc"])
            scanned.add((m.group(1), int(m.group(2))))
            if e.get("type") == "scan" and e.get("recv") and e["recv"] != e.get("t"):
                late.setdefault(m.group(1), []).append(minutes(e["recv"]) - minutes(e["t"]))

    # ---------- signal
    print("\nSIGNAL")
    sig = {}  # (aisle, bay, night) -> level, latest wins tonight
    for e in ev:
        if e["type"] != "signal":
            continue
        for n in nights_of(e):
            for b in bays_of(e):
                key = (e["aisle"], b, n)
                if key not in sig or n < 0 or minutes(e["t"]) >= sig[key][1]:
                    sig[key] = (e["level"], minutes(e["t"]) if n == 0 else 0)
    names = sorted(aisles) if aisles else sorted({k[0] for k in sig})
    for al in names:
        nb = aisles[al]["bays"] if aisles else max(k[1] for k in sig if k[0] == al)
        now = {}
        for b in range(1, nb + 1):
            if (al, b, 0) in sig:
                now[b] = sig[(al, b, 0)][0]
            else:
                now[b] = "good" if (al, b) in scanned else "not known"
        parts = [f"{lvl} in {spans([b for b in now if now[b] == lvl])}" for lvl in ("none", "weak", "good", "not known")
                 if any(v == lvl for v in now.values())]
        print(f"  {al} tonight: " + "; ".join(parts) + ".")
        for lvl, word in (("none", "No signal"), ("weak", "Weak")):
            bays = [b for b in now if now[b] == lvl]
            if bays:
                b0 = bays[0]
                hit = [n for n in range(-history, 1) if sig.get((al, b0, n), ("",))[0] == lvl]
                since = f", since {night_name(min(hit))}" if hit else ""
                print(f"    {word} at {al} {spans(bays)}: on {len(hit)} of the last {history + 1} nights{since}.")
        if al in late:
            d = sorted(late[al])
            print(f"    {len(d)} readings from {al} arrived late, by {d[len(d) // 2]} minutes in the middle case.")
    if not sig:
        print("  No signal samples. The page falls back on the robot's offline and online events.")

    # ---------- floor
    print("\nFLOOR")
    marks = {}
    for e in ev:
        if e["type"] != "floor":
            continue
        m = marks.setdefault(e["id"], {"kind": e["kind"], "aisle": e["aisle"], "bays": bays_of(e), "seen": set(), "tonight": None,
                                       "size": None, "from": e.get("from")})
        m["bays"] = bays_of(e)
        for n in nights_of(e):
            if n < 0 and e["state"] == "seen":
                m["seen"].add(n)
            elif n == 0 and (m["tonight"] is None or minutes(e["t"]) >= m["tonight"][1]):
                m["tonight"] = (e["state"], minutes(e["t"]), e["t"])
        if "size" in e and (max(nights_of(e)) == 0 or m["size"] is None):
            m["size"] = e["size"]
    word = {"wet": "Wet patch", "leak": "Leak from above", "slip": "Slippery"}
    for pid in sorted(marks):
        m = marks[pid]
        place = f"{m['aisle']} {spans(m['bays'])}"
        t = m["tonight"]
        if t and t[0] == "seen":
            run = 1
            while -run in m["seen"]:
                run += 1
            state = "New tonight" if not m["seen"] else f"Still there, {run} nights running" if run > 1 else "Back tonight"
        elif t and t[0] == "gone":
            state = f"Gone, as seen at {t[2]}"
        else:
            passed = all((m["aisle"], b) in scanned for b in m["bays"])
            state = "Not checked tonight (the robot has not passed)" if not passed else \
                "Not checked tonight. WARNING: the robot passed these bays and sent neither seen nor gone"
        extra = (f", from {m['from']}" if m["from"] else "") + (f", about {m['size']} square metres" if m["size"] else "")
        print(f"  {pid}: {word[m['kind']]} at {place}{extra}. {state}.")
    if not marks:
        print("  No floor events.")

    # ---------- steel
    print(f"\nSTEEL, comparing {night_name(a.frm)} with {night_name(a.to)} (measuring error {ERR_MM:g} mm)")
    steel = {}  # member -> {night: (mm or None, limit, why, kind)}
    for e in ev:
        if e["type"] != "steel":
            continue
        for n in nights_of(e):
            cur = steel.setdefault(e["member"], {})
            if n < 0 or n not in cur or minutes(e["t"]) >= cur[n][4]:
                cur[n] = (e["mm"], e.get("limit", DEFAULT_LIMIT), e.get("why"), e["kind"], minutes(e["t"]) if n == 0 else 0)

    def measured_tonight(member, kind):
        if kind == "beam":
            m = BEAM.match(member)
            return (m.group(1), int(m.group(2))) in scanned
        m = UPRIGHT.match(member)
        al, k = m.group(1), int(m.group(2))
        return (al, k) in scanned or (al, k + 1) in scanned

    def reading(member, kind, n):
        """(known, mm, limit, why)"""
        r = steel[member].get(n)
        if r:
            return (r[0] is not None, r[0], r[1], r[2] or "")
        lim = next(iter(steel[member].values()))[1]
        if n < 0 or measured_tonight(member, kind):
            return (True, 0.0, lim, "")
        return (False, None, lim, "Not scanned yet tonight")

    groups = {"Moved past the limit": [], "Past the limit, no change": [], "Moved": [], "Steady": [], "Not known": []}
    for member in sorted(steel):
        kind = next(iter(steel[member].values()))[3]
        A, B = reading(member, kind, a.frm), reading(member, kind, a.to)
        if not A[0] or not B[0]:
            groups["Not known"].append(f"{member} ({(B[3] if not B[0] else A[3]) or 'not measured'})")
            continue
        diff = abs(B[1] - A[1])
        note = f"{member} ({A[1]:g} to {B[1]:g} mm, limit {B[2]:g})"
        if B[1] > B[2]:
            groups["Moved past the limit" if diff > ERR_MM else "Past the limit, no change"].append(note)
        elif diff > ERR_MM:
            groups["Moved"].append(note)
        else:
            groups["Steady"].append(note)
    for g, items in groups.items():
        if items:
            print(f"  {g}: " + ", ".join(items) + ".")
    if steel:
        print("  Every other beam and upright counts as measured and steady, in the bays that were scanned.")
    else:
        print("  No steel events.")

    if bad:
        sys.exit(f"\n{len(bad)} event(s) do not follow the format.")
    print("\nAll signal, floor and steel events follow the format.")


if __name__ == "__main__":
    main()
