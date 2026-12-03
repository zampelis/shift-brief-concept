#!/usr/bin/env python3
"""Protects the page's general live mode: any layout of aisles, several robots, jobs.

  python3 tests/test_general_live.py        (uses port 8798, needs Playwright)

It plays a small invented night through the bridge in the format the simulator uses:
a layout event with four aisles of different sizes, three robots and four jobs, then scans,
a robot that loses signal, one blocked location, and two bookings that land after a task was sent.

If a check fails after a change to the page, the change broke the link to the simulator.
Fix the change, do not edit the check.
"""
import json, os, pathlib, subprocess, sys, time, urllib.request

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BRIDGE = ROOT / "bridge"
PORT = "8798"
URL = f"http://127.0.0.1:{PORT}"
results = []

AISLES = [{"id": "B-10", "bays": 12, "levels": "ABCDEF"}, {"id": "B-11", "bays": 12, "levels": "ABCDEF"},
          {"id": "B-12", "bays": 8, "levels": "ABCD"}, {"id": "B-13", "bays": 10, "levels": "ABCDE"}]
ROBOTS = ["R1", "R2", "R3"]
JOBS = [{"id": "J1", "robot": "R1", "start": "04:50", "kind": "scan", "aisles": ["B-10", "B-11"]},
        {"id": "J2", "robot": "R2", "start": "05:00", "kind": "scan", "aisles": ["B-12"]},
        {"id": "J3", "robot": "R3", "start": "05:10", "kind": "scan", "aisles": ["B-13"]},
        {"id": "J4", "robot": "R1", "start": "06:30", "kind": "route", "aisles": ["B-12"]}]
# Pallets on the racks that nobody has booked in: (location, label, put-away time)
UNBOOKED = [("B-11-03-B", "00501", "23:10"), ("B-11-04-D", "00502", "00:40"), ("B-11-07-A", "00503", "01:55"),
            ("B-11-08-C", "00504", "02:30"), ("B-11-10-E", "00505", "03:20"), ("B-11-11-B", "00506", "04:05"),
            ("B-10-02-A", "00507", "22:35"), ("B-13-05-C", "00508", "03:45"), ("B-13-09-B", "00509", "04:20")]
BLOCKED = "B-13-04-D"
EMPTY = {"B-10-01-F", "B-11-12-F", "B-12-08-D", "B-13-10-E"}


def locations(aisle):
    return [f'{aisle["id"]}-{b:02d}-{l}' for b in range(1, aisle["bays"] + 1) for l in aisle["levels"]]


def post(events):
    req = urllib.request.Request(URL + "/events", data=json.dumps(events).encode(), headers={"Content-Type": "application/json"})
    urllib.request.urlopen(req, timeout=5).read()


def night_until_task():
    unbooked = {loc: (label, put) for loc, label, put in UNBOOKED}
    ev = [{"type": "reset"}, {"type": "layout", "aisles": AISLES, "robots": ROBOTS, "jobs": JOBS}]
    n = 1000
    truth = {}
    for a in AISLES:
        for loc in locations(a):
            n += 1
            if loc in EMPTY:
                truth[loc] = None
                ev.append({"type": "wms", "loc": loc, "label": None, "t": "22:00"})
            elif loc in unbooked:
                truth[loc] = unbooked[loc][0]
                ev.append({"type": "wms", "loc": loc, "label": None, "t": "22:00"})
            else:
                truth[loc] = str(n)
                ev.append({"type": "wms", "loc": loc, "label": str(n), "t": "22:00"})
    for loc, label, put in UNBOOKED:
        ev.append({"type": "putaway", "loc": loc, "label": label, "t": put})
    ev.append({"type": "clock", "t": "04:45"})

    def scans(aisle, robot, job, t, recv=None):
        out = []
        for loc in locations(aisle):
            if loc == BLOCKED:
                out.append({"type": "blocked", "loc": loc, "t": t, "reason": "View obstructed"})
                continue
            out.append({"type": "scan", "loc": loc, "saw": "pallet" if truth[loc] else "empty", "label": truth[loc],
                        "t": t, "recv": recv or t, "robot": robot, "job": job})
        return out

    ev += [{"type": "job", "job": "J1", "state": "started", "t": "04:50", "robot": "R1"}]
    ev += scans(AISLES[0], "R1", "J1", "05:00") + scans(AISLES[1], "R1", "J1", "05:15")
    ev += [{"type": "job", "job": "J1", "state": "done", "t": "05:30", "robot": "R1"},
           {"type": "job", "job": "J2", "state": "started", "t": "05:00", "robot": "R2"},
           {"type": "robot", "robot": "R2", "state": "offline", "t": "05:20", "zone": "B-12"},
           {"type": "job", "job": "J3", "state": "started", "t": "05:10", "robot": "R3"}]
    ev += scans(AISLES[3], "R3", "J3", "05:25")
    ev += [{"type": "job", "job": "J3", "state": "done", "t": "05:40", "robot": "R3"},
           {"type": "robot", "robot": "R2", "state": "online", "t": "06:10", "zone": "B-12"}]
    ev += scans(AISLES[2], "R2", "J2", "05:22", recv="06:10")
    ev += [{"type": "job", "job": "J2", "state": "done", "t": "06:12", "robot": "R2"},
           {"type": "job", "job": "J4", "state": "waiting", "t": "06:30", "robot": "R1"},
           {"type": "clock", "t": "06:35"}]
    return ev


def bookings_after_task():
    return [{"type": "booked", "loc": "B-11-03-B", "label": "00501", "t": "06:50"},
            {"type": "booked", "loc": "B-11-04-D", "label": "00502", "t": "06:50"},
            {"type": "clock", "t": "06:55"}]


def check(name, got, want=None, contains=None):
    if want is not None:
        ok = got == want
    elif contains is not None:
        ok = all(c in got for c in ([contains] if isinstance(contains, str) else contains))
    else:
        ok = bool(got)
    results.append(ok)
    print(("PASS  " if ok else "FAIL  ") + name)
    if not ok:
        print(f"        expected: {want if want is not None else contains!r}")
        print(f"        got:      {got!r}")


def text(page, sel):
    return " ".join(page.inner_text(sel).split())


def main():
    env = dict(os.environ, PORT=PORT)
    relay = subprocess.Popen([sys.executable, str(BRIDGE / "relay.py")], cwd=BRIDGE, env=env,
                             stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1.5)
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch()
            errors = []
            pg = browser.new_page(viewport={"width": 1440, "height": 900})
            pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.goto(URL + "/?live")
            time.sleep(0.5)
            post(night_until_task())
            time.sleep(1.0)

            total = sum(a["bays"] * len(a["levels"]) for a in AISLES)
            check("brief counts the locations of the layout it was given", text(pg, ".tally"), contains=f"of {total} locations")
            check("brief shows robots and jobs", pg.locator(".joblist li").count(), len(JOBS))
            check("sidebar reports each robot", text(pg, "#liveStatus"), contains=["R1", "R2", "R3"])
            check("headline counts the unbooked pallets and the blocked location", text(pg, ".find .tt"),
                  "9 pallets were scanned in locations the WMS lists as empty. 1 location could not be scanned.")

            pg.locator("button.find").first.click()
            time.sleep(0.5)
            check("the rack is drawn at the size of its aisle", pg.locator(".face .by").count(), 12)
            check("the rack shows the aisle with the most to look at", text(pg, ".rack h2"), contains="B-11")
            check("the task covers nine pallets in three aisles", text(pg, ".task h2"), "Check and book in 9 pallets across 3 aisles")
            check("the blocked location is on the task as a look, not a booking", text(pg, ".task"), contains="B-13-04-D")

            pg.click("text=Approve and assign")
            check("handheld lists nine stops", pg.locator(".scr .list").first.locator("li").count(), 9)
            post(bookings_after_task())
            time.sleep(1.0)
            check("a booking after the task was sent is added, not removed", text(pg, ".cb"),
                  "2 stops changed since Sam sent this. Nothing was taken off your list.")
            pg.click(".nav button[data-v=follow]")
            check("tasks page lists the new task with its aisles", text(pg, ".tracks li >> nth=0"), contains=["B-11", "B-10", "B-13"])
            pg.click(".nav button[data-v=brief]")
            check("no script errors in the general live mode", errors, [])
            pg.screenshot(path=str(ROOT / "tests" / "general_brief.png"), full_page=True)
            browser.close()
    finally:
        relay.terminate()
    failed = results.count(False)
    print(f"\n{len(results) - failed} of {len(results)} checks passed.")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
