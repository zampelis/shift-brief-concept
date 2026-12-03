#!/usr/bin/env python3
"""Checks for the three proposal pages: Signal, Floor and Rack movement.

  python3 tests/test_proposals.py           sample data only, the page opened as a file
  python3 tests/test_proposals.py --live    also plays a night through the bridge on port 8797,
                                            with fake_sim.py and fake_proposals.py, and compares
                                            the pages with what check_proposals.py prints
  python3 tests/test_proposals.py tablet_sample      only the sections named (with --live: live, tablet_live, floor_sightings, live_site, day_run)

The sections tablet_sample and tablet_live check the three pages in tablet mode, on its side and upright. The section live_site
checks that Locations, Racks and Coverage follow the simulator in live mode, and that the pages needing history say why they are not shown.
The section day_run plays tests/day_log.json, an afternoon run, and checks the page no longer speaks as if it were the night.

Run `python3 build.py` first. Needs Playwright, like the other test files. Exit code 0 means every check passed.
"""
# Names the page must not contain. The list is kept out of this repository:
# put one name per line in banned.txt at the root of the kit (it is not committed).
import os as _os
_bf = _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), ".." , "banned.txt")
BANNED_NAMES = tuple(w.strip() for w in open(_bf, encoding="utf-8").read().splitlines() if w.strip()) if _os.path.exists(_bf) else ()

import json, os, pathlib, re, subprocess, sys, time

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGE = ROOT / "dist" / "shift-brief-concept.html"
BRIDGE = ROOT / "bridge"
PORT = "8797"
URL = f"http://127.0.0.1:{PORT}"
VIEWS = [("signal", "Signal"), ("floormap", "Floor"), ("steel", "Rack movement")]
NOT_LIVE = "A proposal. An idea of our own, shown with sample data."
LIVE_LINE = "A proposal. An idea of our own, shown with live data from the simulator."
results = []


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


def fresh(browser, w=1440, h=900, query="", url=None):
    errors = []
    pg = browser.new_page(viewport={"width": w, "height": h})
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    pg.goto((url or PAGE.as_uri()) + query)
    return pg, errors


def built(view):
    return lambda pg: pg.evaluate(f"typeof VIEWS['{view}'] === 'function'")


def ready3d(pg):
    """Wait until the 3D view has drawn and nothing is pending."""
    for _ in range(120):
        if pg.evaluate("!!(window.__site3d && __site3d.ready())"):
            return True
        time.sleep(0.05)
    return False


def find3d(pg, q):
    """Where something is drawn, in page coordinates, with the view scrolled fully into the window first."""
    pg.locator(".v3over").scroll_into_view_if_needed()
    return pg.evaluate(f"__site3d.find('{q}')")


def to_plan(pg):
    """Checks that read the flat plan switch to it first. The choice holds for the visit."""
    if pg.locator(".v3seg button[data-m=plan][aria-pressed=false]").count():
        pg.click(".v3seg button[data-m=plan]")


def to_3d(pg):
    if pg.locator(".v3seg button[data-m='3d'][aria-pressed=false]").count():
        pg.click(".v3seg button[data-m='3d']")
    ready3d(pg)


# ---------- shared ----------
def group_and_switch(browser):
    pg, errors = fresh(browser)
    labels = pg.eval_on_selector_all(".nav .ngl", "els => els.map(e => e.textContent.trim())")
    # Since 22:30 on 2 December the group is called Building, comes after Stock, and holds Safety checks, Floor, Rack movement
    # and Signal, the three proposals each with the tag "idea"
    check("the Building group comes after Stock and before Plan and ask", labels, ["Today", "Logbook", "On the floor", "Stock", "Building", "Plan and ask"])
    names = pg.eval_on_selector_all("#ng-bld + .ngrp button", "els => els.map(e => [...e.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim())")
    check("it holds Safety checks, Floor, Rack movement and Signal", names, ["Safety checks", "Floor", "Rack movement", "Signal"])
    pg.click("label[for=whole]")
    check("the 'Show the whole site' switch hides it", pg.is_hidden("#ng-bld"))
    pg.close()
    pg, errors = fresh(browser, query="?core")
    check("?core hides it", pg.is_hidden("#ng-bld"))
    check("no script errors with ?core", errors, [])
    pg.close()


def every_page(browser):
    for w, h in ((1440, 900), (390, 844)):
        pg, errors = fresh(browser, w, h)
        pg.evaluate("go('locations'); go('brief')")
        for v, name in VIEWS:
            if not built(v)(pg):
                continue
            ms = pg.evaluate(f"(()=>{{const t=performance.now();go('{v}');return performance.now()-t}})()")
            if w == 1440:
                check(f"{name}: appears in about a tenth of a second ({round(ms)} ms)", ms < 120)
                check(f"{name}: one line in the note style says it is a proposal on sample data", text(pg, "#app .livenote"), NOT_LIVE)
                check(f"{name}: ends with a closed 'What this assumes'", pg.evaluate("(()=>{const d=[...document.querySelectorAll('#app details.assume')].pop();return !!d&&!d.open&&d.textContent.includes('What this assumes')})()"))
                body = pg.inner_text("#app")
                check(f"{name}: no company or product names", [x for x in BANNED_NAMES if x in body], [])
            sw = pg.evaluate("[document.documentElement.clientWidth, document.documentElement.scrollWidth]")
            check(f"{name}: no sideways scroll at {w} px", sw[1] <= sw[0])
        check(f"no script errors at {w} px", errors, [])
        pg.close()


# ---------- Signal, sample data ----------
def signal_sample(browser):
    pg, errors = fresh(browser)
    pg.click(".nav button[data-v=signal]")
    good_sentences(pg, "Signal")
    to_plan(pg)
    check("Signal: B-14 has no signal on 9 of the last 10 nights, as in the 'No data yet' story",
          pg.evaluate("[0,-1,-2,-3,-4,-5,-6,-7,-8,-9].filter(n=>sigAt('B-14',5,n)==='none').length"), 9)
    check("Signal: the map has one row per aisle and one square per bay",
          (pg.locator("#sgMap .pr").count(), pg.locator("#sgMap .pr[data-aisle='E-31'] i").count()), (155, 50))
    check("Signal: B-14 is drawn as no signal, all ten bays", pg.locator("#sgMap .pr[data-aisle='B-14'] i.sg-none").count(), 10)
    check("Signal: one weak stretch by the dock", [" ".join(h.split()) for h in pg.eval_on_selector_all(".sgs h3", "e=>e.map(x=>x.innerText)")],
          ["No signal B-14 bays 01 to 10", "Weak A-01 bays 01 to 04"])
    card = text(pg, ".sgs >> nth=0")
    check("Signal: a stretch says how long the robot was out of contact, what arrived late, and how often",
          card, contains=["Out of contact last night 55 minutes", "Readings that arrived late 50, by 31 minutes", "No signal on 9 of the last 30 nights"])
    check("Signal: and says handhelds may lose their connection there", card, contains="Handhelds may lose their connection here.")
    check("Signal: bays the robot did not pass are not known, never good", text(pg, ".plates"), contains=["C-01", "C-02", "A-20"])
    check("Signal: not known is hatched", pg.locator("#sgMap .pr[data-aisle='C-01'] i.sg-unk").count(), 10)
    pg.select_option("#sgP", "30")
    check("Signal: over 30 nights C-01 is known again, from the nights it was scanned", pg.locator("#sgMap .pr[data-aisle='C-01'] i.sg-unk").count(), 0)
    pg.select_option("#sgP", "1")
    pg.click("#sgMap .pr[data-aisle='B-14'] i[data-b='4']")
    # Fix list 2, A: a stretch that opens takes the place of the list, with the way back above it
    check("Signal: choosing a square on the map opens its stretch in place of the list",
          (pg.evaluate("document.activeElement.id"), " ".join(text(pg, "#sgRH").split()), pg.locator(".sgs").count(), pg.is_visible("#sgBack")),
          ("sgRH", "B-14 bays 01 to 10", 0, True))
    pg.click("#sgBack")
    check("Signal: the way back shows the list again, at the stretch that was open", (pg.locator(".sgs").count(), pg.evaluate("document.activeElement.id")), (2, "sg-B-14-1-10"))
    pg.evaluate("go('finding','F1')")
    pg.click("text=Approve and assign")
    pg.click(".nav button[data-v=signal]")
    check("Signal: an open task inside the stretch is listed", text(pg, ".sgs >> nth=0"), contains="Pallets in locations listed as empty (Priya)")
    pg.click(".sgs >> nth=0 >> text=Send to whoever looks after the network")
    check("Signal: the task goes to whoever looks after the network", pg.eval_on_selector("#sgfW", "s=>s.value"), "Nadia")
    check("Signal: the stretch opens in place of the list, its form under its state line", (pg.locator(".sgs").count(),
          pg.evaluate("(()=>{const r=document.querySelector('#sgRec'),o=r.querySelector('.out'),f=document.querySelector('#sgfW');return !!(o.compareDocumentPosition(f)&Node.DOCUMENT_POSITION_FOLLOWING)&&!r.querySelector('.facts').contains(f)&&(r.querySelector('.facts').compareDocumentPosition(f)&Node.DOCUMENT_POSITION_PRECEDING)>0})()")), (0, True))
    pg.click("text=Send as a task")
    check("Signal: once sent, the stretch says so", text(pg, "#sgRec"), contains="Sent to Nadia")
    pg.click("#sgBack")
    check("Signal: and so does its card in the list", text(pg, ".sgs >> nth=0"), contains="Sent to Nadia")
    pg.click(".nav button[data-v=follow]")
    check("Signal: the task is on the Tasks page with the stretch and its figures", text(pg, ".tracks li >> nth=0"),
          contains=["Fix the Wi-Fi at B-14, bays 01 to 10", "With the owner", "Owner: Nadia"])
    pg.click(".nav button[data-v=signal]")
    check("Signal: 'What this assumes' has the agreed text", pg.evaluate("document.querySelector('details.assume').textContent"),
          contains="That the robot records the strength of its connection as it drives. It measures with its own radio at its own height, so a handheld may do worse. A robot that can fall back on a mobile connection may keep sending where the site's Wi-Fi is missing. This map is about the site's Wi-Fi.")
    check("Signal: no script errors", errors, [])
    pg.close()


# ---------- live, through the bridge ----------
def run(script, *args):
    return subprocess.run([sys.executable, str(BRIDGE / script), *args, "--url", URL], cwd=BRIDGE, capture_output=True, text=True)


def live(browser):
    env = dict(os.environ, PORT=PORT)
    relay = subprocess.Popen([sys.executable, str(BRIDGE / "relay.py")], cwd=BRIDGE, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1.5)
    try:
        pg, errors = fresh(browser, url=URL, query="/?live")
        time.sleep(0.5)
        # a location pinned on Racks before the night starts must survive the stream of events
        pg.evaluate("S.V3M.racks='3d'; go('racks')")
        ready3d(pg)
        pg.evaluate("rk3Pin('B-14-05-D')")
        run("fake_sim.py", "--fast")
        run("fake_proposals.py")
        time.sleep(1.0)
        check("live: a pin on Racks survives the night and the proposals streaming in",
              (pg.evaluate("S.view"), pg.evaluate("__site3d.marked()"), text(pg, "#pinH")), ("racks", ["B-14-05-D"], "B-14-05-D and its neighbours"))
        cmp = pg.evaluate("[...document.querySelectorAll('#wscol .pinrec .cmp thead th, #wscol .pinrec .cmp tbody th')].map(x=>x.textContent)")
        check("live: the pinned record compares the two readings: Source, Recorded, When, the robot and the WMS", cmp, ["Source", "Recorded", "When", "Robot", "WMS"])
        pg.evaluate("go('finding','F1')")
        time.sleep(0.3)
        head = pg.evaluate("[...document.querySelectorAll('.rec .cmp thead th')].map(x=>x.textContent)")
        rows = pg.evaluate("[...document.querySelectorAll('.rec .cmp tbody tr')].map(r=>[...r.children].map(c=>c.innerText.replace(/\\s+/g,' ').trim()))")
        check("live: the Findings record uses the same comparison, the robot row saying when it was seen and the WMS row when it was read",
              (head, len(rows), rows and rows[0][0] in ("Robot", "R1", "R2", "R3"), rows and bool(re.match(r"^(seen|passed) \d\d:\d\d", rows[0][2])), rows and rows[1][0], rows and bool(re.match(r"^read \d\d:\d\d$", rows[1][2]))),
              (["Source", "Recorded", "When"], 2, True, True, "WMS", True))
        late = pg.evaluate("""(()=>{const out=[];for(const b of document.querySelectorAll('button.cell.flag')){b.click();const s=document.querySelector('.rec .cmp tbody tr .w span');if(s){out.push(s.textContent);break}}return out})()""")
        check("live: a reading that arrived after it was seen gets a second line under its time", bool(late) and late[0].startswith("arrived "), True)
        pg.evaluate("go('signal')")
        time.sleep(0.3)
        out = run("check_proposals.py").stdout
        check("live: check_proposals.py accepts the events", out, contains="All signal, floor and steel events follow the format.")
        live_signal(pg, out)
        for f in LIVE_MORE:
            f(pg, out)
        check("live: no script errors", errors, [])
        pg.close()
    finally:
        relay.terminate()
        relay.wait()


GOOD = "Good means the robot passed and reported no weak or missing signal."
EARLIER = "On earlier nights, a bay with no report counts as good."


def good_sentences(pg, where):
    """The polish pass, step 6: what good means, in the Plan view and in 3D."""
    to_plan(pg)
    check(f"{where} Plan: next to the key, what good means", (text(pg, "#sgMap ~ .key + .sggood"), pg.locator(".wskey").count()), (GOOD, 0))
    check(f"{where} Plan: under 'What this assumes', what counts as good on earlier nights", pg.evaluate("document.querySelector('details.assume').textContent").endswith(EARLIER))
    pg.click(".v3seg button[data-m='3d']")
    ready3d(pg)
    check(f"{where} 3D: next to the key, at the right of the toolbar, what good means", text(pg, ".wskey .key + .sggood"), GOOD)
    check(f"{where} 3D: and the same assumption about earlier nights", pg.evaluate("document.querySelector('details.assume').textContent").endswith(EARLIER))
    check(f"{where}: the word Good itself stays in the key", text(pg, ".wskey .key"), contains="Good: ")
    to_plan(pg)


def live_signal(pg, out):
    pg.evaluate("go('signal')")
    time.sleep(0.4)
    good_sentences(pg, "live Signal")
    to_plan(pg)
    check("live Signal: the line says it shows live data", text(pg, "#app .livenote"), LIVE_LINE)
    check("live Signal: the map draws the simulator's own aisles", pg.eval_on_selector_all("#sgMap .pr", "e=>e.map(x=>x.dataset.aisle)"), ["B-12", "B-14"])
    m = re.search(r"B-12 tonight: weak in bays (\d\d) to (\d\d); good in bays (\d\d) to (\d\d)\.", out)
    check("live: the checker says B-12 is weak in bays 09 to 10 and good in 01 to 08", m and m.groups(), ("09", "10", "01", "08"))
    cls = pg.eval_on_selector_all("#sgMap .pr[data-aisle='B-12'] i", "e=>e.map(x=>x.className.split(' ')[0])")
    check("live Signal: B-12 is weak in bays 09 to 10 and good in 01 to 08, as the checker says", cls, ["sg-good"] * 8 + ["sg-weak"] * 2)
    m = re.search(r"No signal at B-14 bays 01 to 10: on (\d+) of the last (\d+) nights, since (\d+) nights ago\.", out)
    late = re.search(r"(\d+) readings from B-14 arrived late, by (\d+) minutes in the middle case\.", out)
    card = text(pg, ".sgs:has-text('No signal')")
    check("live Signal: B-14 has no signal in bays 01 to 10", card, contains=["No signal", "B-14", "bays 01 to 10"])
    check("live Signal: on 10 of the last 15 nights, as the checker says", (m.groups()[:2], card),
          (("10", "15"), card) if f"on {m.group(1)} of the last {m.group(2)} nights, since {m.group(3)} nights ago" in card else (m.groups()[:2], "missing"))
    check("live Signal: 50 readings arrived late, as the checker says", (late.groups(), f"{late.group(1)}, by {late.group(2)} minutes" in card), (("50", late.group(2)), True))


# ---------- Floor, sample data ----------
def floor_sample(browser):
    pg, errors = fresh(browser)
    pg.click(".nav button[data-v=floormap]")
    rows = [" ".join(x.split()) for x in pg.eval_on_selector_all(".fmlist .flagb", "e=>e.map(x=>x.innerText)")]
    check("Floor: a leak under one bay, seen three nights running and growing", rows[0], contains=["Leak from above, L1", "C-07", "bay 04", "Still there, 3 nights running"])
    check("Floor: a slippery stretch at the end of an aisle by a dock door, felt by the wheels", rows[1], contains=["Slippery, S1", "D-24", "bays 01 to 02", "Felt by the wheels"])
    check("Floor: a patch not checked because the robot did not pass", rows[2], contains=["W2", "Not checked last night"])
    check("Floor: a patch that was cleaned and then confirmed gone by the next scan", rows[3], contains=["W1", "Gone"])
    to_plan(pg)
    shapes = pg.eval_on_selector_all("#fmMap .fli", "e=>e.map(x=>x.firstElementChild.tagName+'|'+x.classList[1])")
    check("Floor: each kind has its own shape on the map, and its state in the fill", sorted(set(shapes)), ["circle|fm-gone", "circle|fm-unk", "path|fm-on"])
    pg.click(".fmlist .flagb >> nth=0")
    rec = text(pg, "#fmRec")
    # Fix list 2, A
    check("Floor: an open mark takes the place of the list, with the way back above it and its actions under its state line",
          (pg.locator(".fmlist").count(), pg.is_visible("#fmBack"),
           pg.evaluate("(()=>{const r=document.querySelector('#fmRec'),o=r.querySelector('.out'),b=[...r.querySelectorAll('button')].find(x=>x.textContent==='Send as a task'),d=r.querySelector('.facts');return !!(o.compareDocumentPosition(b)&Node.DOCUMENT_POSITION_FOLLOWING)&&!!(d.compareDocumentPosition(b)&Node.DOCUMENT_POSITION_PRECEDING)})()"),
           pg.evaluate("document.querySelector('#fmRec .photo').getBoundingClientRect().height<40")), (0, True, True, True))
    check("Floor: the record has where, size, first and last seen, nights, how it was found and a photo placeholder", rec,
          contains=["Where C-07, bay 04", "About 0.9 square metres, growing: 0.3, then 0.5, then 0.9", "First seen Tuesday 24 November", "Last seen last night", "Nights seen 3 nights", "How it was found Seen by the camera", "Scan photo not included in this concept"])
    check("Floor: a leak links to the location it probably comes from", rec, contains="Probably from C-07-04-C")
    pg.click("#fmRec >> text=Send as a task")
    check("Floor: once sent, the mark says so", text(pg, "#fmRec"), contains="Sent to Dan")
    pg.click(".nav button[data-v=follow]")
    check("Floor: the task is on the Tasks page and carries its mark", text(pg, ".tracks li >> nth=0"),
          contains=["Leak from above L1 at C-07 bay 04: deal with the pallet at C-07-04-C", "With the owner", "Owner: Dan"])
    pg.click(".tracks li >> nth=0 >> text=Run tonight's scan")
    t = text(pg, ".tracks li >> nth=0")
    check("Floor: verified, the task says a later pass no longer finds it on the floor, not that the rack matches",
          ("A later pass no longer finds it on the floor" in t, "Scan: no longer on the floor" in t, "rack" in t.lower()), (True, True, False))
    pg.click(".nav button[data-v=floor]")
    check("Floor: the task reaches the handheld", text(pg, "#app"), contains="Leak from above L1")
    pg.click(".nav button[data-v=floormap]")
    pg.click("#fmMap .fl-mark >> nth=0")
    check("Floor: choosing a mark on the map opens it", pg.is_visible("#fmRec"))
    check("Floor: 'What this assumes' has the agreed text", pg.evaluate("document.querySelector('details.assume').textContent"),
          contains="That a camera sees the floor of the aisle. That the robot can compare the turning of its wheels with its measured position, and so notice a slip. It cannot measure grip. 'Slippery' means that its own wheels slipped here. A thermal camera would make wet patches easier to find.")
    check("Floor: no script errors", errors, [])
    pg.close()


def post(events):
    import json, urllib.request
    req = urllib.request.Request(URL + "/events", data=json.dumps(events).encode(), headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=5) as r:
        return r.read()


def live_floor_states(pg, out):
    pg.evaluate("go('floormap')")
    time.sleep(0.4)
    rows = {x.split(",")[1].split()[0]: " ".join(x.split()) for x in pg.eval_on_selector_all(".fmlist .flagb", "e=>e.map(x=>x.innerText)")}
    checker = {m.group(1): m.group(0) for m in re.finditer(r"(P\d): [^\n]+", out)}
    check("live: the checker reports P1, P2 and P3", sorted(checker), ["P1", "P2", "P3"])
    check("live Floor: P1 is a leak at B-12 bay 06 from B-12-06-B, still there for 3 nights, as the checker says",
          ("Still there, 3 nights running" in checker["P1"], rows.get("P1", "")), (True, rows.get("P1", "")) if all(x in rows.get("P1", "") for x in ["Leak from above", "B-12", "bay 06", "B-12-06-B", "Still there, 3 nights running"]) else (True, "missing"))
    check("live Floor: P2 is slippery at B-14 bays 09 to 10, new tonight, as the checker says",
          "New tonight" in checker["P2"] and all(x in rows.get("P2", "") for x in ["Slippery", "B-14", "bays 09 to 10", "New tonight"]))
    check("live Floor: P3 is a wet patch at B-12 bay 02, gone, as the checker says",
          "Gone, as seen at 05:02" in checker["P3"] and all(x in rows.get("P3", "") for x in ["Wet patch", "B-12", "bay 02", "Gone, as seen at 05:02"]))
    check("live: the Morning brief links to the signal map", pg.evaluate("go('brief'); !!document.querySelector('.siglink button')"))


def live_floor_tasks(pg, out):
    pg.evaluate("go('floormap')")
    pg.click(".fmlist .flagb:has-text('P1')")
    pg.click("#fmRec >> text=Send as a task")
    pg.click(".nav button[data-v=follow]")
    check("live Floor: P1 sent as a task is on the Tasks page with its mark", text(pg, ".tracks li >> nth=0"), contains=["Leak from above P1 at B-12 bay 06", "With the owner"])
    pg.click(".nav button[data-v=floor]")
    pg.click(".scr >> text=I have done this")
    post([{"type": "floor", "id": "P1", "kind": "leak", "aisle": "B-12", "bay": 6, "state": "seen", "t": "07:25", "robot": "R1", "from": "B-12-06-B"},
          {"type": "clock", "t": "07:26"}])
    time.sleep(1.0)
    pg.click(".nav button[data-v=follow]")
    check("live Floor: marked done on the Handheld and still seen by the next pass, the task says so", text(pg, ".tracks li >> nth=0"),
          contains=["Needs you again", "Reported done, but the scan still shows it"])
    run("fake_proposals.py", "--no-history", "--cleaned")
    time.sleep(1.2)
    pg.click(".nav button[data-v=follow]")
    t = text(pg, ".tracks li >> nth=0")
    check("live Floor: after a later pass finds it gone, the task shows the scan's verdict", t, contains="Verified by scan")
    check("live Floor: and says the pass no longer finds it on the floor, not that the rack matches",
          ("A later pass no longer finds it on the floor" in t, "Scan: no longer on the floor" in t, "rack matches" in t.lower()), (True, True, False))
    pg.evaluate("go('floormap');if(S.FM.sel)fmBack()")
    check("live Floor: and the mark says gone", text(pg, ".fmlist .flagb:has-text('P1')"), contains="Gone, as seen at 07:30")


# ---------- Rack movement, sample data ----------
def steel_state(pg, mid):
    pg.evaluate(f"stOpen('{mid}')")
    return text(pg, ".strec .out")


def steel_sample(browser):
    pg, errors = fresh(browser)
    pg.click(".nav button[data-v=steel]")
    check("Rack movement: From and To default to the night before and last night", (pg.eval_on_selector("#stF", "s=>s.value"), pg.eval_on_selector("#stT", "s=>s.value")), ("-1", "0"))
    key1 = text(pg, ".stkey")
    check("Rack movement: almost everything is steady", int(re.search(r"Steady ([\d,]+)", key1).group(1).replace(",", "")) > 20000)
    pg.click("text=against a month ago")
    key2 = text(pg, ".stkey")
    check("Rack movement: choosing two other nights changes the counts", key1 != key2 and "Moved past the limit 1" in key2 and "Moved 1" in key2)
    pg.click("text=Last night against the night before")
    check("Rack movement: a beam inside its limit whose load changed is 'Load changed', not amber", steel_state(pg, "E-16-07-B"), "Load changed")
    check("Rack movement: the record says why it cannot be compared", text(pg, ".strec"), contains="carried a different load on the two nights")
    st = steel_state(pg, "E-27-U18")
    rec = text(pg, ".strec")
    # Fix list 2, A: the member's record takes the place of the aisle's face and table, its actions under its state line
    check("Rack movement: an open member takes the place of the aisle's list, with the way back and its actions under its state line",
          (pg.locator("#stAH").count(), pg.locator("#stFace").count(), pg.is_visible("#stBack"),
           pg.evaluate("(()=>{const r=document.querySelector('.strec'),o=r.querySelector('.out'),b=[...r.querySelectorAll('button')].find(x=>x.textContent==='Send as a check'),d=r.querySelector('.facts');return !!(o.compareDocumentPosition(b)&Node.DOCUMENT_POSITION_FOLLOWING)&&!!(d.compareDocumentPosition(b)&Node.DOCUMENT_POSITION_PRECEDING)})()")),
          (0, 0, True, True))
    face_over = pg.evaluate("stBack();document.querySelector('[data-m=\"E-27-U18\"]').classList.contains('st-over')")
    check("Rack movement: an upright over its limit on the To night is red, past the limit, no change", (st, face_over), ("Past the limit, no change", True))
    check("Rack movement: the way back shows the aisle's face and table again, at the member", (pg.locator("#stAH").count(), pg.evaluate("document.activeElement.dataset.stm||document.activeElement.id")), (1, "E-27-U18"))
    pg.evaluate("stOpen('E-27-U18')")
    check("Rack movement: the record gives both readings, the difference, the measuring error and the limit", rec,
          contains=["Wed 25 Nov 6 mm", "Last night, Thu 26 Nov 6 mm", "Difference 0 mm", "Measuring error 2 mm", "Limit 5 mm"])
    check("Rack movement: over the limit, it says what the usual inspection rule says", rec, contains=["Do not reload this bay. Repair within four weeks.", "It was already over the limit on Wed 25 Nov"])
    check("Rack movement: it always says it does not replace a rack inspection", rec, contains="This does not replace a rack inspection. It shows where to look first.")
    check("Rack movement: a strip of every night held, and a photo placeholder for each night", (pg.locator(".strec .chart rect.hit").count(), pg.locator(".strec .twophoto .photo").count()), (45, 2))
    pg.evaluate("S.ST.from=-12; S.ST.to=0; render()")
    check("Rack movement: against a night before the step, it moved past the limit, and is never steady or load changed", steel_state(pg, "E-27-U18"), "Moved past the limit")
    pg.evaluate("S.ST.from=-1; S.ST.to=0; render()")
    st = steel_state(pg, "E-21-33-C")
    check("Rack movement: a member not measured on one of the nights is not known and says why", (st, text(pg, ".strec")), ("Not known", text(pg, ".strec")) if "Could not be scanned that night: a reach truck was parked in front" in text(pg, ".strec") else (st, "no reason given"))
    check("Rack movement: and is hatched on the face", pg.evaluate("stBack();document.querySelector('[data-m=\"E-21-33-C\"]').classList.contains('st-unk')"))
    check("Rack movement: the drift over six weeks stays inside its limit and shows as moved against a month ago",
          pg.evaluate("S.ST.from=-30;S.ST.to=0;render();Site.member('E-33-21-C').k") + "|" + pg.evaluate("S.ST.from=-1;S.ST.to=0;render();Site.member('E-33-21-C').k"), "moved|steady")
    pg.evaluate("go('steel'); S.ST.aisle=null; render()")
    to_plan(pg)
    check("Rack movement: the site view marks every aisle by its worst state", pg.locator(".ztiles .at").count(), 155)
    pg.click(".ztiles .at.st-over")
    check("Rack movement: choosing an aisle opens its face", text(pg, "#stAH"), "Aisle E-27, seen from the front")
    pg.evaluate("stOpen('E-27-U18')")
    pg.click(".strec >> text=Send as a check")
    pg.click(".nav button[data-v=follow]")
    check("Rack movement: 'Send as a check' goes to the person responsible for rack safety, on the Tasks page", text(pg, ".tracks li >> nth=0"),
          contains=["Check upright E-27-U18: past the limit, no change", "Owner: Marek"])
    pg.click(".nav button[data-v=steel]")
    check("Rack movement: 'What this assumes' has the agreed text", pg.evaluate("document.querySelector('details.assume').textContent"),
          contains="That the laser can place a beam or an upright to within about 2 mm once the readings from one pass are averaged, and that the robot knows where it is well enough to compare two nights. The 2 mm is a guess to be confirmed.")
    check("Rack movement: no script errors", errors, [])
    pg.close()


def live_steel(pg, out):
    pg.evaluate("go('steel'); S.ST.aisle=null; S.ST.mem=null; render()")
    time.sleep(0.3)
    opts = pg.eval_on_selector_all("#stF option", "e=>e.map(x=>x.textContent)")
    check("live Rack movement: From offers last night back to 14 nights ago", (opts[0], opts[-1], len(opts)), ("Last night", "14 nights ago", 14))
    check("live Rack movement: the default is last night to tonight", (pg.eval_on_selector("#stF", "s=>s.value"), pg.eval_on_selector("#stT", "s=>s.value")), ("-1", "0"))
    want = {"B-12-U04": "Past the limit, no change", "B-12-U07": "Moved", "B-14-05-C": "Steady", "B-14-08-B": "Not known"}
    said = {k: v for k, v in want.items() if re.search(rf"{v}: [^\n]*{k}", out)}
    check("live: the checker says the same four states", said, want)
    got = {k: steel_state(pg, k) for k in want}
    check("live Rack movement, last night to tonight: the four members as the checker says", got, want)
    check("live Rack movement: not known says why", text(pg, ".strec") if False else (steel_state(pg, "B-14-08-B"), "View blocked" in text(pg, ".strec")), ("Not known", True))
    out14 = run("check_proposals.py", "--from", "-14").stdout
    pg.evaluate("S.ST.from=-14; S.ST.to=0; render()")
    want14 = {"B-12-U04": "Moved past the limit", "B-14-05-C": "Moved"}
    check("live: from 14 nights ago, the checker says B-12-U04 moved past the limit and B-14-05-C moved",
          all(re.search(rf"{v}: [^\n]*{k}", out14) for k, v in want14.items()))
    check("live Rack movement, 14 nights ago to tonight: as the checker says", {k: steel_state(pg, k) for k in want14}, want14)
    pg.evaluate("S.ST.from=-1; S.ST.to=0; render()")


# ---------- the site in 3D: Signal and Floor ----------
TIMES = []


def budget(pg, name):
    """The drawing budget: the sample site draws for the first time in under 200 ms, a frame while dragging in under 40 ms."""
    first = pg.evaluate(f"__site3d.info().times.first['{pg.evaluate('S.view')}']")
    b = pg.evaluate("__site3d.bench(16)")
    TIMES.append(f"{name}: first draw {first} ms; while dragging, worst frame {b['dragWorst']} ms, mean {b['dragMean']} ms; a full frame {b['full']} ms")
    check(f"{name} 3D: the sample site draws for the first time in under 200 ms ({first} ms)", first is not None and first < 200)
    check(f"{name} 3D: a frame while dragging takes under 40 ms (worst {b['dragWorst']} ms)", b["dragWorst"] < 40)


def drag(pg, dx=160, dy=40):
    box = pg.locator(".v3over").bounding_box()
    x, y = box["x"] + box["width"] / 2, box["y"] + box["height"] / 2
    pg.mouse.move(x, y)
    pg.mouse.down()
    for i in range(1, 9):
        pg.mouse.move(x + dx * i / 8, y + dy * i / 8)
    pg.mouse.up()
    ready3d(pg)


def three_d_signal(browser):
    pg, errors = fresh(browser)
    pg.evaluate("go('locations'); go('brief')")
    pg.click(".nav button[data-v=signal]")
    ready3d(pg)
    check("Signal 3D: at 1440 px the site is drawn in 3D, not as the plan", (pg.locator("#v3host canvas").count(), pg.locator("#sgMap").count()), (2, 0))
    check("Signal 3D: a switch above the view offers 3D and Plan, with 3D chosen", pg.eval_on_selector_all(".v3seg button", "e=>e.map(x=>x.textContent+':'+x.getAttribute('aria-pressed'))"), ["3D:true", "Plan:false"])
    check("Signal 3D: one toolbar row: the switch, the period, the zone, the fit button and the view controls, in that order",
          pg.eval_on_selector_all(".wsbar > *", "e=>e.map(x=>x.matches('.v3seg')?'switch':x.matches('.wsf')?x.querySelector('span').textContent:x.matches('#v3Fit')?x.textContent:x.matches('.vctl')?'View controls':x.matches('.wskey')?'key':'?')"),
          ["switch", "Period", "Zone", "Whole site", "View controls", "key"])
    check("Signal 3D: the zone is one control, with the whole site and each zone", pg.eval_on_selector_all("#v3Z option", "e=>e.map(x=>x.textContent)"),
          ["Whole site", "Zone A", "Zone B", "Zone C", "Zone D", "Zone E", "Zone F"])
    check("Signal 3D: 'View controls' is closed, and holds the turn, tilt, from above and reset buttons and the line on dragging and keys",
          (pg.evaluate("document.querySelector('#v3VC').open"), pg.eval_on_selector_all(".vctlb button", "e=>e.map(x=>x.textContent)"), "arrow keys" in pg.text_content(".vctlp")),
          (False, ["Turn left", "Turn right", "Tilt up", "Tilt down", "From above", "Reset view"], True))
    check("Signal 3D: on the model, bottom right: zoom out, zoom in and reset, each with a name for screen readers",
          pg.eval_on_selector_all(".v3zoom button", "e=>e.map(x=>x.getAttribute('aria-label'))"), ["Zoom out", "Zoom in", "Reset view"])
    check("Signal 3D: nothing about using the view is printed outside 'View controls'",
          pg.evaluate("[...document.querySelectorAll('#app .meta, #app p')].filter(x=>!x.closest('.vctl')&&/Drag the view|arrow keys/.test(x.textContent)).length + document.querySelectorAll('.v3panel').length"), 0)
    alt = pg.get_attribute(".v3over", "aria-label")
    check("Signal 3D: the canvas says what it shows, and that the same content is in the list", alt, contains=["floor in front of each bay is coloured by its signal", "10 bays with no signal", "The same content is in the list beside the view."])
    info = pg.evaluate("__site3d.info()")
    check("Signal 3D: it opens angled, looking down at about 35 degrees and turned about 35", (round(abs(info["cam"]["pitch"])), round(abs(info["cam"]["yaw"]))), (35, 35))
    check("Signal 3D: not live, aisle B-14 is drawn without signal in front of all ten bays", pg.evaluate("__site3d.cells('B-14')"), ["none"] * 10)
    check("Signal 3D: the stretch by dock door 1 is weak, and C-01 is not known", (pg.evaluate("__site3d.cells('A-01').slice(0,5)"), pg.evaluate("__site3d.cells('C-01')").count("unk")), (["weak"] * 4 + ["good"], 10))
    check("Signal 3D: the key, at the right of the toolbar, shows each state with its shape, its word and its count", text(pg, ".wskey .key"), contains=["No signal: 10 bays", "Weak: 4 bays", "Good: 3,476 bays", "Not known: 60 bays"])
    check("Signal 3D: the stretches sit in the column beside the model", pg.locator("#wscol .sgs").count(), 2)
    f = find3d(pg, "floor:B-14:5")
    check("Signal 3D: B-14 bay 05 is on the canvas, where it can be pointed at", f and f["state"], "none")
    pg.mouse.move(f["x"], f["y"])
    time.sleep(0.25)
    check("Signal 3D: pointing at a floor cell shows its card, with the state as a word", text(pg, ".v3card"), contains=["B-14", "bay 05", "No signal"])
    pg.mouse.click(f["x"], f["y"])
    # Fix list 2, A: choosing a stretch opens it in place of the list, as the square does
    check("Signal 3D: choosing it opens its stretch in place of the list, as the square does", (pg.evaluate("document.activeElement.id"), "B-14 bays 01 to 10" in " ".join(text(pg, "#sgRH").split()), pg.locator(".sgs").count()), ("sgRH", True, 0))
    check("Signal 3D: and marks it in the view", pg.evaluate("__site3d.marked()"), ["run:B-14|1|10"])
    pg.mouse.move(5, 5)
    pg.click("#sgBack")
    pg.click("#sg3-A-01-1-4")
    ready3d(pg)
    check("Signal 3D: choosing a row in the list marks the same stretch in 3D", (pg.evaluate("__site3d.marked()"), pg.get_attribute("#sg3-A-01-1-4", "aria-pressed")), (["run:A-01|1|4"], "true"))
    a01 = pg.evaluate("__site3d.find('floor:A-01:2')")
    box = pg.locator(".v3over").bounding_box()
    check("Signal 3D: and brings it into view", bool(a01) and box["x"] < a01["x"] < box["x"] + box["width"] and box["y"] < a01["y"] < box["y"] + box["height"])
    cam = pg.evaluate("__site3d.info().cam")
    frames = pg.evaluate("__site3d.info().times.frames")
    time.sleep(1.0)
    check("Signal 3D: nothing moves on its own", (pg.evaluate("__site3d.info().cam"), pg.evaluate("__site3d.info().times.frames")), (cam, frames))
    pg.focus(".v3over")
    pg.keyboard.press("ArrowLeft")
    ready3d(pg)
    yaw1 = pg.evaluate("__site3d.info().cam.yaw")
    pg.keyboard.press("ArrowUp")
    ready3d(pg)
    pitch1 = pg.evaluate("__site3d.info().cam.pitch")
    check("Signal 3D: with the canvas focused, the arrow keys turn and tilt", (round(yaw1 - cam["yaw"]), round(pitch1 - cam["pitch"])), (15, 10))
    s0 = pg.evaluate("__site3d.info().cam.s")
    pg.keyboard.press("+")
    ready3d(pg)
    check("Signal 3D: plus zooms in", pg.evaluate("__site3d.info().cam.s") > s0 * 1.2)
    pg.keyboard.press("Home")
    ready3d(pg)
    c2 = pg.evaluate("__site3d.info().cam")
    check("Signal 3D: Home resets the view", (round(c2["yaw"]), round(c2["pitch"]), pg.evaluate("__site3d.info().zone")), (round(info["cam"]["yaw"]), 35, None))
    pg.click(".vctl summary")
    pg.click(".vctlb >> text=From above")
    ready3d(pg)
    c3 = pg.evaluate("__site3d.info().cam")
    check("Signal 3D: 'From above' looks straight down, laid out like the plan", (round(c3["pitch"]), round(c3["yaw"])), (90, 0))
    pg.select_option("#v3Z", "E")
    ready3d(pg)
    check("Signal 3D: choosing a zone frames that zone", (pg.evaluate("__site3d.info().zone"), pg.input_value("#v3Z"), text(pg, "#v3Fit")), ("E", "E", "Zoom to selection"))
    drag(pg)
    c4 = pg.evaluate("__site3d.info().cam")
    check("Signal 3D: dragging turns and tilts it", round(c4["yaw"]) != round(c3["yaw"]))
    box = pg.locator(".v3over").bounding_box()
    pg.keyboard.down("Shift")
    drag(pg, 120, 0)
    pg.keyboard.up("Shift")
    c5 = pg.evaluate("__site3d.info().cam")
    check("Signal 3D: Shift and drag moves it without turning", (round(c5["yaw"]) == round(c4["yaw"]), (c5["tx"], c5["ty"]) != (c4["tx"], c4["ty"])), (True, True))
    pg.evaluate("document.activeElement.blur()")
    pg.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
    pg.mouse.wheel(0, -400)
    time.sleep(0.3)
    check("Signal 3D: the wheel does not zoom while the view does not have focus, so the page can scroll across it", pg.evaluate("__site3d.info().cam.s"), c5["s"])
    pg.focus(".v3over")
    pg.mouse.wheel(0, -400)
    ready3d(pg)
    check("Signal 3D: the wheel zooms once the view has focus", pg.evaluate("__site3d.info().cam.s") > c5["s"] * 1.3)
    pg.select_option("#v3Z", "")
    ready3d(pg)
    budget(pg, "Signal")
    pg.click(".v3seg button[data-m=plan]")
    check("Signal 3D: the switch brings back the plan", (pg.locator("#sgMap .pr").count(), pg.locator("#v3host").count()), (155, 0))
    pg.evaluate("go('brief'); go('signal')")
    check("Signal 3D: the choice is kept for the visit", pg.locator("#sgMap").count(), 1)
    to_3d(pg)
    check("Signal 3D: and the switch brings back 3D", pg.locator("#v3host canvas").count(), 2)
    pg.emulate_media(reduced_motion="reduce")
    pg.select_option("#v3Z", "B")
    check("Signal 3D: with reduced motion, nothing is animated", pg.evaluate("V3.anim === null"))
    pg.emulate_media(reduced_motion="no-preference")
    body = pg.inner_text("#app")
    check("Signal 3D: no company or product names", [x for x in BANNED_NAMES if x in body], [])
    check("Signal 3D: no script errors", errors, [])
    pg.close()


def three_d_floor(browser):
    pg, errors = fresh(browser)
    pg.evaluate("go('locations'); go('brief')")
    pg.click(".nav button[data-v=floormap]")
    ready3d(pg)
    check("Floor 3D: at 1440 px the site is drawn in 3D, not as the plan", (pg.locator("#v3host canvas").count(), pg.locator("#fmMap").count()), (2, 0))
    marks = {m["id"]: m for m in pg.evaluate("__site3d.marks()")}
    check("Floor 3D: each mark lies on the floor in front of its own bays", {k: (m["aisle"], m["bays"]) for k, m in marks.items()},
          {"L1": ("C-07", [4]), "S1": ("D-24", [1, 2]), "W1": ("E-09", [12]), "W2": ("C-01", [7])})
    check("Floor 3D: filled when it is there, hollow when gone, dashed when not checked", {k: m["state"] for k, m in marks.items()}, {"L1": "on", "S1": "on", "W1": "gone", "W2": "unk"})
    check("Floor 3D: the key gives each shape and each fill with its count", text(pg, ".wskey .key"),
          contains=["Wet patch: 2", "Leak from above: 1", "Slippery: 1", "Filled, on the floor last night: 2", "Hollow, gone: 1", "Dashed, not checked: 1"])
    check("Floor 3D: the canvas says what it shows, and that the same marks are in the list", pg.get_attribute(".v3over", "aria-label"), contains=["4 marks lie on the floor", "The same marks are in the list beside the view."])
    f = find3d(pg, "mark:L1")
    pg.mouse.move(f["x"], f["y"])
    time.sleep(0.25)
    check("Floor 3D: pointing at a mark shows its card, with the state as a word", text(pg, ".v3card"), contains=["Leak from above, L1", "C-07", "bay 04", "Still there, 3 nights running"])
    pg.mouse.click(f["x"], f["y"])
    check("Floor 3D: choosing a mark opens its record", text(pg, "#fmH"), "Leak from above at C-07 bay 04")
    check("Floor 3D: and its record takes the place of the list, with the way back", (pg.locator(".fmlist").count(), pg.is_visible("#fmBack")), (0, True))
    pg.click("#fmBack")
    check("Floor 3D: the way back shows the list, at the mark that was open", pg.evaluate("document.activeElement.dataset.fm"), "L1")
    pg.click(".fmlist .flagb:has-text('W1')")
    ready3d(pg)
    check("Floor 3D: choosing a row marks the same mark in 3D", pg.evaluate("__site3d.marked()"), ["mark:W1"])
    w1 = pg.evaluate("__site3d.find('mark:W1')")
    check("Floor 3D: and it is in view", bool(w1))
    budget(pg, "Floor")
    pg.click(".v3seg button[data-m=plan]")
    check("Floor 3D: the switch brings back the plan", (pg.locator("#fmMap .fl-mark").count() > 0, pg.locator("#v3host").count()), (True, 0))
    check("Floor 3D: no script errors", errors, [])
    pg.close()


def three_d_steel(browser):
    pg, errors = fresh(browser)
    pg.evaluate("go('locations'); go('brief')")
    pg.click(".nav button[data-v=steel]")
    ready3d(pg)
    check("Rack movement 3D: at 1440 px the site view is drawn in 3D, not as tiles", (pg.locator("#v3host canvas").count(), pg.locator(".ztiles .at").count()), (2, 0))
    check("Rack movement 3D: the key gives each state with its shape, its word and its count", text(pg, ".wskey .key"),
          contains=["Moved past the limit: 0", "Past the limit, no change: 1", "Moved: 0", "Not known: 352", "Load changed: 1", "Steady: 22,051"])
    check("Rack movement 3D: the canvas says what it shows, and that the same content is in the list", pg.get_attribute(".v3over", "aria-label"),
          contains=["each upright and beam coloured by how far it moved", "The counts and the members are beside the view"])
    b = pg.evaluate("__site3d.find('bay:E-27:18')")
    check("Rack movement 3D: from far away, the bays beside upright E-27-U18 carry its state", b and b["state"], "over")
    pg.select_option("#v3Z", "E")
    ready3d(pg)
    pg.click(".vctl summary")
    pg.click(".vctlb >> text=From above")
    ready3d(pg)
    for _ in range(4):
        pg.click(".v3zoom button[data-c=in]")
        ready3d(pg)
    m = find3d(pg, "member:E-27-U18")
    check("Rack movement 3D: close up, every upright and beam is drawn, E-27-U18 red as past the limit", m and (m["state"], m["word"]), ("over", "Past the limit, no change"))
    check("Rack movement 3D: the beam with a heavier pallet is drawn as load changed, and the bay not scanned as not known",
          (pg.evaluate("__site3d.state('member:E-16-07-B')"), pg.evaluate("__site3d.state('member:E-21-33-C')")), ("load", "unk"))
    pg.mouse.move(m["x"], m["y"])
    time.sleep(0.25)
    check("Rack movement 3D: pointing at a member shows its card, with the state as a word", text(pg, ".v3card"), contains=["Upright E-27-U18", "Past the limit, no change", "6 mm"])
    pg.mouse.click(m["x"], m["y"])
    check("Rack movement 3D: choosing it opens the aisle from the front, as the tile does", text(pg, "#stAH"), "Aisle E-27, seen from the front")
    pg.click(".crumb >> text=Rack movement")
    ready3d(pg)
    pg.mouse.move(0, 0)
    pg.focus(".v3chip[data-aisle='E-27']")
    ready3d(pg)
    check("Rack movement 3D: moving to an aisle in the list marks it in 3D, and its row in the table", (pg.evaluate("__site3d.marked()"), pg.locator(".ctable tr.on3").count()), (["aisle:E-27"], 1))
    pg.select_option("#v3Z", "")
    ready3d(pg)
    pg.click(".v3zoom button[data-c=reset]")
    ready3d(pg)
    budget(pg, "Rack movement")
    pg.click(".v3seg button[data-m=plan]")
    check("Rack movement 3D: the switch brings back the plan", (pg.locator(".ztiles .at").count(), pg.locator("#v3host").count()), (155, 0))
    check("Rack movement 3D: no script errors", errors, [])
    pg.close()


# ---------- the polish pass, step 1: the 3D workspace ----------
TOPS = {}


def ground(browser):
    """The polish pass, step 4: the racks stand on a floor."""
    pg, errors = fresh(browser)
    for v, name in (("floormap", "Floor"), ("steel", "Rack movement"), ("signal", "Signal")):
        pg.evaluate(f"go('{v}')")
        ready3d(pg)
        g = pg.evaluate("__site3d.ground('E')")
        check(f"{name} 3D: zone E stands on a pale, cool grey floor with the white of the page beyond it", (g["margin"], g["beyond"][3]), ([229, 233, 239, 255], 0))
        if v == "signal":
            check("Signal 3D: the coloured cells lie on top of the floor, in front of the racks", g["floor"] != [229, 233, 239, 255])
        else:
            check(f"{name} 3D: the nearest rack has a short, soft shadow at its foot", 25 <= sum(g["floor"][:3]) - sum(g["shadow"][:3]) <= 90)
    check("ground: no script errors", errors, [])
    pg.close()


def workspace(browser):
    for (w, h) in ((1280, 720), (1920, 1080)):
        pg, errors = fresh(browser, w, h)
        pg.evaluate("go('locations'); go('brief')")
        for v, name in (("signal", "Signal"), ("floormap", "Floor"), ("steel", "Rack movement")):
            pg.evaluate(f"go('{v}')")
            ready3d(pg)
            m = pg.evaluate("(()=>{const r=document.querySelector('.v3stage').getBoundingClientRect(),c=document.querySelector('#wscol').getBoundingClientRect();return {top:Math.round(r.top),w:Math.round(r.width),h:Math.round(r.height),gap:Math.round(c.left-r.right),cw:Math.round(c.width),ct:Math.round(c.top-r.top)}})()")
            if w == 1280:
                TOPS[name] = m["top"]
                check(f"{name} at 1280 by 720: on entry the model starts {m['top']} px from the top of the window, no more than 360", m["top"] <= 360)
                check(f"{name} at 1280 by 720: the model is about 70 percent of the window high, never under 420 px ({m['h']} px)", 420 <= m["h"] <= 506)
                check(f"{name} at 1280 by 720: the column is beside the model, about 300 px wide ({m['cw']} px)", (m["gap"] > 0, 290 <= m["cw"] <= 310, abs(m["ct"]) <= 2), (True, True, True))
            else:
                check(f"{name} at 1920 by 1080: the model is at least 1200 px wide ({m['w']} px)", m["w"] >= 1200)
                check(f"{name} at 1920 by 1080: the column is about 340 px wide ({m['cw']} px)", 330 <= m["cw"] <= 350)
        check(f"workspace at {w} by {h}: no script errors", errors, [])
        pg.close()
    pg, errors = fresh(browser)
    pg.evaluate("go('signal')")
    ready3d(pg)
    check("Signal: with nothing chosen, the fit button says what it will do", text(pg, "#v3Fit"), "Whole site")
    pg.click("#sg3-B-14-1-10")
    ready3d(pg)
    check("Signal: with a stretch chosen, it reads 'Zoom to selection'", text(pg, "#v3Fit"), "Zoom to selection")
    for _ in range(3):
        pg.click(".v3zoom button[data-c=out]")
        ready3d(pg)
    pg.click("#v3Fit")
    ready3d(pg)
    f = pg.evaluate("__site3d.find('floor:B-14:5')")
    z = pg.locator(".v3zoom").bounding_box()
    st = pg.locator(".v3over").bounding_box()
    check("Signal: 'Zoom to selection' frames the stretch with room around it, clear of the buttons on the model",
          bool(f) and st["x"] + 30 < f["x"] < st["x"] + st["width"] - 30 and st["y"] + 30 < f["y"] < z["y"] - 10)
    check("Signal: and comes close enough to see it bay by bay", pg.evaluate("__site3d.info().cam.s") * 2.7 >= 14)
    check("Signal workspace: no script errors", errors, [])
    pg.close()


def three_d_narrow(browser):
    pg, errors = fresh(browser, 390, 844)
    for v, plan in (("signal", "#sgMap"), ("floormap", "#fmMap"), ("steel", ".ztiles")):
        pg.evaluate(f"go('{v}')")
        sw = pg.evaluate("[document.documentElement.clientWidth, document.documentElement.scrollWidth]")
        check(f"{v} at 390 px: the plan is shown and nothing scrolls sideways", (pg.locator(plan).count() >= 1, pg.locator("#v3host").count(), sw[1] <= sw[0]), (True, 0, True))
        pg.click(".v3seg button[data-m='3d']")
        ready3d(pg)
        sw = pg.evaluate("[document.documentElement.clientWidth, document.documentElement.scrollWidth]")
        check(f"{v} at 390 px: 3D can be chosen, and nothing scrolls sideways", (pg.locator("#v3host canvas").count(), sw[1] <= sw[0]), (2, True))
        below = pg.evaluate("document.querySelector('#wscol').getBoundingClientRect().top - document.querySelector('.v3stage').getBoundingClientRect().bottom")
        check(f"{v} at 390 px: the column is under the model", below >= 0)
    check("3D at 390 px: no script errors", errors, [])
    pg.close()


def live_3d(pg, out):
    pg.evaluate("go('signal')")
    to_3d(pg)
    check("live Signal 3D: the view draws the simulator's own aisles", pg.evaluate("[...V3.L.by.keys()]"), ["B-12", "B-14"])
    b14, b12 = pg.evaluate("__site3d.cells('B-14')"), pg.evaluate("__site3d.cells('B-12')")
    check("live Signal 3D: 10 cells of B-14 with no signal, as the checker says", b14.count("none"), 10)
    check("live Signal 3D: 2 cells of B-12 weak, bays 09 and 10, as the checker says", [i + 1 for i, x in enumerate(b12) if x == "weak"], [9, 10])
    f = pg.evaluate("__site3d.find('floor:B-14:3')")
    check("live Signal 3D: a cell painted no signal is a red strip once a robot has passed it", f and (f["state"], f["word"]), ("none", "No signal"))
    pg.evaluate("go('floormap')")
    to_3d(pg)
    marks = {m["id"]: m for m in pg.evaluate("__site3d.marks()")}
    check("live Floor 3D: P1, P2 and P3 lie in the right bays", {k: (m["aisle"], m["bays"]) for k, m in marks.items()}, {"P1": ("B-12", [6]), "P2": ("B-14", [9, 10]), "P3": ("B-12", [2])})
    check("live Floor 3D: P1 and P2 filled, P3 hollow, as the checker says", {k: m["state"] for k, m in marks.items()}, {"P1": "on", "P2": "on", "P3": "gone"})
    check("live Floor 3D: each can be pointed at", all(pg.evaluate(f"!!__site3d.find('mark:{k}')") for k in ("P1", "P2", "P3")))


def live_3d_steel(pg, out):
    pg.evaluate("go('steel'); S.ST.aisle=null; S.ST.mem=null; S.ST.from=-1; S.ST.to=0; render()")
    to_3d(pg)
    want = {"B-12-U04": "over", "B-12-U07": "moved", "B-14-05-C": "steady", "B-14-08-B": "unk"}
    check("live Rack movement 3D: the four members are drawn in the states the checker gives", {k: pg.evaluate(f"__site3d.state('member:{k}')") for k in want}, want)
    check("live Rack movement 3D: B-12-U04 can be pointed at, red as past the limit", (pg.evaluate("__site3d.find('member:B-12-U04')") or {}).get("word"), "Past the limit, no change")


def live_3d_unpassed(pg, out):
    # A new night: only the layout, then a robot passes three bays of B-14 and reports bay 2 as no signal
    post([{"type": "reset"}])
    time.sleep(0.4)
    post([{"type": "layout", "site": "Zone B", "aisles": [{"id": "B-12", "bays": 10, "levels": "ABCDE"}, {"id": "B-14", "bays": 10, "levels": "ABCDE"}]},
          {"type": "clock", "t": "05:00"}])
    time.sleep(0.8)
    pg.evaluate("go('signal')")
    to_3d(pg)
    check("live Signal 3D: before a robot has passed, every cell is not known, hatched", pg.evaluate("__site3d.cells('B-14').concat(__site3d.cells('B-12'))"), ["unk"] * 20)
    post([{"type": "scan", "loc": f"B-14-0{b}-A", "saw": "empty", "label": None, "t": f"05:4{b}", "recv": f"05:4{b}"} for b in (1, 2, 3)] +
         [{"type": "signal", "aisle": "B-14", "bay": 2, "level": "none", "t": "05:42", "robot": "R1"}, {"type": "clock", "t": "05:44"}])
    time.sleep(1.0)
    ready3d(pg)
    check("live Signal 3D: as the robot passes, the cell painted no signal turns red and the cells around it good, the rest stay hatched",
          pg.evaluate("__site3d.cells('B-14')"), ["good", "none", "good"] + ["unk"] * 7)


# ---------- tablet mode ----------
# Fix list 2, D: tablet mode is for touch screens and ?tablet only, so these open with ?tablet
TAB_SHAPES = {"on its side": (1180, 820, "?tablet"), "upright": (820, 1180, "?tablet"), "forced on at 1440": (1440, 900, "?tablet")}
TAB_SMALL = """[...document.querySelectorAll('a[href],button,input:not([type=hidden]),select,textarea,summary')].filter(e=>e.getClientRects().length&&!e.closest('[inert],[hidden]')&&getComputedStyle(e).visibility!=='hidden')
 .map(e=>{const t=(e.type==='checkbox'||e.type==='radio')&&e.closest('label')?e.closest('label'):e;return [t.getBoundingClientRect().height,(e.textContent||e.getAttribute('aria-label')||'').trim().slice(0,30)]})
 .filter(x=>x[0]<43.5).map(x=>Math.round(x[0])+'px '+x[1])"""


def tab_page(pg, shape, page, where):
    """What every proposal must hold in tablet mode: on, the column under the model, 44 px controls, no sideways scroll."""
    w = pg.evaluate("window.innerWidth")
    under = pg.evaluate("(()=>{const s=document.querySelector('.v3stage'),c=document.querySelector('#wscol');return !!(s&&c)&&c.getBoundingClientRect().top>=s.getBoundingClientRect().bottom})()")
    check(f"Tablet {shape}, {where} {page}: tablet mode is on, and the column sits under the model",
          (pg.evaluate("document.documentElement.classList.contains('tab')"), under), (True, True))
    check(f"Tablet {shape}, {where} {page}: every control is 44 px high or more, and nothing scrolls sideways",
          (pg.evaluate(TAB_SMALL), pg.evaluate("document.documentElement.scrollWidth<=document.documentElement.clientWidth")), ([], True))
    return w


def tablet_sample(browser):
    """The three proposals in tablet mode with sample data, in both shapes and forced on at 1440."""
    for shape, (w, h, q) in TAB_SHAPES.items():
        for page in ("signal", "floormap", "steel"):
            pg, errors = fresh(browser, w, h, q)
            pg.evaluate(f"S.V3M['{page}']='3d';go('{page}')")
            ready3d(pg)
            tab_page(pg, shape, page, "sample")
            to_plan(pg)
            check(f"Tablet {shape}, sample {page}, the plan: nothing scrolls sideways, every control 44 px or more",
                  (pg.evaluate(TAB_SMALL), pg.evaluate("document.documentElement.scrollWidth<=document.documentElement.clientWidth")), ([], True))
            check(f"Tablet {shape}, sample {page}: no script errors", errors, [])
            pg.close()


def tablet_live(browser):
    """The three proposals in tablet mode with live data from the simulator, on its side, then turned upright."""
    relay = subprocess.Popen([sys.executable, str(BRIDGE / "relay.py")], cwd=BRIDGE, env=dict(os.environ, PORT=PORT), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1.5)
    try:
        pg, errors = fresh(browser, 1180, 820, url=URL, query="/?live&tablet")
        time.sleep(0.5)
        run("fake_sim.py", "--fast")
        run("fake_proposals.py")
        time.sleep(1.0)
        for shape, (w, h) in (("on its side", (1180, 820)), ("upright", (820, 1180))):
            pg.set_viewport_size({"width": w, "height": h})
            time.sleep(0.5)
            pg.evaluate("go('signal')")
            to_3d(pg)
            check(f"Tablet {shape}, live Signal: the line says it shows live data", text(pg, "#app .livenote"), LIVE_LINE)
            check(f"Tablet {shape}, live Signal 3D: the view draws the simulator's own aisles, B-14 with no signal in 10 cells",
                  (pg.evaluate("[...V3.L.by.keys()]"), pg.evaluate("__site3d.cells('B-14')").count("none")), (["B-12", "B-14"], 10))
            tab_page(pg, shape, "Signal", "live")
            pg.evaluate("go('floormap')")
            to_3d(pg)
            check(f"Tablet {shape}, live Floor 3D: P1, P2 and P3 are drawn", sorted(m["id"] for m in pg.evaluate("__site3d.marks()")), ["P1", "P2", "P3"])
            tab_page(pg, shape, "Floor", "live")
            pg.evaluate("go('steel'); S.ST.aisle=null; S.ST.mem=null; S.ST.from=-1; S.ST.to=0; render()")
            to_3d(pg)
            check(f"Tablet {shape}, live Rack movement 3D: B-12-U04 is past the limit", pg.evaluate("__site3d.state('member:B-12-U04')"), "over")
            tab_page(pg, shape, "Rack movement", "live")
        check("Tablet, live proposals: no script errors", errors, [])
        pg.close()
    finally:
        relay.terminate()
        relay.wait()


# ---------- a floor patch seen tonight, then found gone (the small fixes, fix 1) ----------
FLOOR_A = [{"type": "floor", "state": "seen", "aisle": "B-12", "bay": 6, "id": "P1", "kind": "leak", "from": "B-12-06-A", "nights": [-2, -1]},
           {"type": "floor", "state": "seen", "aisle": "B-12", "bay": 6, "id": "P1", "kind": "leak", "from": "B-12-06-A", "t": "05:10"},
           {"type": "floor", "state": "gone", "aisle": "B-12", "bay": 6, "id": "P1", "kind": "leak", "from": "B-12-06-A", "t": "07:03"}]
FLOOR_B = [{"type": "floor", "state": "seen", "aisle": "B-14", "bays": [9, 10], "id": "P2", "kind": "slip", "t": "05:48", "recv": "06:40"},
           {"type": "floor", "state": "gone", "aisle": "B-14", "bays": [9, 10], "id": "P2", "kind": "slip", "t": "07:14"}]
FLOOR_U = [{"type": "floor", "state": "seen", "aisle": "B-12", "bay": 2, "id": "P3", "kind": "wet", "nights": [-1, -1]},
           {"type": "floor", "state": "gone", "aisle": "B-12", "bay": 2, "id": "P3", "kind": "wet", "t": "05:02"}]


def floor_record(pg, pid):
    """The record of one patch on Floor: its state line, then First seen, Last seen and Nights seen."""
    pg.evaluate(f"S.FM.sel=null;go('floormap');fmOpen('{pid}')")
    time.sleep(0.3)
    facts = dict(pg.evaluate("[...document.querySelectorAll('#fmRec dt')].map(d=>[d.textContent,d.nextElementSibling.innerText.trim()])"))
    return [text(pg, "#fmRec .out .mark"), facts.get("First seen"), facts.get("Last seen"), facts.get("Nights seen")]


def floor_sightings(browser):
    """A patch seen tonight keeps that sighting when a later pass reports it gone; one never seen tonight reads as before."""
    relay = subprocess.Popen([sys.executable, str(BRIDGE / "relay.py")], cwd=BRIDGE, env=dict(os.environ, PORT=PORT), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1.5)
    try:
        pg, errors = fresh(browser, url=URL, query="/?live")
        time.sleep(0.5)
        run("fake_sim.py", "--fast")
        time.sleep(1.0)
        pg.evaluate("S.V3M.floormap='plan'")
        post(FLOOR_A[:1])
        post(FLOOR_A[1:2])
        time.sleep(0.6)
        check("Floor, case A, seen two nights and again tonight at 05:10: the record",
              floor_record(pg, "P1"), ["Still there, 3 nights running", "2 nights ago", "tonight at 05:10", "3 nights"])
        pg.click("#fmRec >> text=Send as a task")
        post(FLOOR_A[2:])
        time.sleep(0.8)
        check("Floor, case A, then gone at 07:03: gone, and tonight's sighting stays: last seen tonight at 05:10, 3 nights",
              floor_record(pg, "P1"), ["Gone, as seen at 07:03", "2 nights ago", "tonight at 05:10", "3 nights"])
        post(FLOOR_B[:1])
        time.sleep(0.6)
        check("Floor, case B, new tonight at 05:48, arrived 06:40: the record",
              floor_record(pg, "P2"), ["New tonight", "tonight at 05:48, arrived 06:40", "tonight at 05:48, arrived 06:40", "1 night"])
        pg.click("#fmRec >> text=Send as a task")
        post(FLOOR_B[1:])
        time.sleep(0.8)
        check("Floor, case B, then gone at 07:14: gone, and first and last seen stay tonight at 05:48, arrived 06:40, 1 night",
              floor_record(pg, "P2"), ["Gone, as seen at 07:14", "tonight at 05:48, arrived 06:40", "tonight at 05:48, arrived 06:40", "1 night"])
        post(FLOOR_U)
        time.sleep(0.8)
        check("Floor, seen last night only, then gone at 05:02: reads as before, first and last seen last night, 1 night",
              floor_record(pg, "P3"), ["Gone, as seen at 05:02", "last night", "last night", "1 night"])
        pg.evaluate("fmBack()")
        check("Floor, after the three: the four counts, and the list in its order",
              (pg.eval_on_selector_all("#wscol .tsum > div", "e=>e.map(x=>x.querySelector('b').textContent+' '+x.querySelector('span').textContent)"),
               pg.eval_on_selector_all(".fmlist .flagb", "e=>e.map(x=>x.getAttribute('onclick'))")),
              (["0 on the floor tonight", "0 new tonight", "0 not checked tonight", "3 gone"], ["fmOpen('P1')", "fmOpen('P2')", "fmOpen('P3')"]))
        to_3d(pg)
        check("Floor 3D, after the three: all three marked gone", [(m["id"], m["state"]) for m in pg.evaluate("__site3d.marks()")],
              [("P1", "gone"), ("P2", "gone"), ("P3", "gone")])
        pg.click(".nav button[data-v=follow]")
        rows = [" ".join(x.split()) for x in pg.eval_on_selector_all(".tracks li", "e=>e.map(x=>x.innerText)")]
        rows = [r for r in rows if r.startswith(("Slippery P2", "Leak from above P1"))]
        check("Tasks: both floor tasks are verified by the later pass and end at the scan's verdict",
              [(r.split(":")[0], "Verified by scan" in r, r.endswith("Scan: no longer on the floor")) for r in rows],
              [("Slippery P2 at B-14 bays 09 to 10", True, True), ("Leak from above P1 at B-12 bay 06", True, True)])
        check("Floor, the three cases: no script errors", errors, [])
        pg.close()
    finally:
        relay.terminate()
        relay.wait()


# ---------- the site pages in live mode: the simulator's layout, its WMS and the robot's scans ----------
EXAMPLE_NOTE = "An example of two aisles, until the simulator sends its own layout. Nothing has been scanned."
NO_SCANS_NOTE = "Live from the simulator: its 2 aisles, its WMS and no scans yet tonight. Each location fills in as the robot reports it."
NOT_SHOWN = ["trends", "ask", "watch", "planning", "safety", "counts"]
DEMO_AISLES = [{"id": "B-12", "bays": 10, "levels": "ABCDE"}, {"id": "B-14", "bays": 10, "levels": "ABCDE"}]
C_AISLES = [{"id": "C-01", "bays": 6, "levels": "ABC"}, {"id": "C-02", "bays": 6, "levels": "ABC"}, {"id": "C-03", "bays": 4, "levels": "AB"}]
# Every location the site pages show, against the rule the morning brief uses for finding F1
AGREE = """(()=>{const bad=[];let n=0;Site.find({state:'all'}).forEach(cd=>{const r=Site.location(cd),c=cellState(cd);n++;
 const want={match:['match'],empty:['match'],cleared:['match'],flag:['none','gone','other'],blocked:['blocked'],pending:['noscan'],unscan:['noscan']}[c]||[];
 if(!want.includes(r.state)||(c==='cleared')!==(r.how==='cleared')||(c==='pending')!==(r.how==='pending'))bad.push([cd,c,r.state,r.how||''])});return [n,bad]})()"""


def page_text(pg, view, js=""):
    pg.evaluate(f"go('{view}');{js}")
    time.sleep(0.3)
    return text(pg, "#app")


def c_night():
    """Three aisles of different sizes and two robots: R1 scans C-01 and C-02, R2 loses its signal in C-03."""
    locs = [f"{a['id']}-{b:02d}-{l}" for a in C_AISLES for b in range(1, a["bays"] + 1) for l in a["levels"]]
    ev = [{"type": "reset"}, {"type": "layout", "aisles": C_AISLES, "robots": ["R1", "R2"]}]
    ev += [{"type": "wms", "loc": loc, "label": None if loc in ("C-01-02-A", "C-02-05-C") else str(700 + i), "t": "22:00"} for i, loc in enumerate(locs)]
    ev += [{"type": "putaway", "loc": "C-01-02-A", "label": "00811", "t": "03:10"}, {"type": "clock", "t": "05:00"}]
    for loc in locs:
        if loc.startswith("C-03"):
            continue
        if loc == "C-02-03-B":
            ev.append({"type": "blocked", "loc": loc, "t": "05:20", "reason": "View obstructed"})
            continue
        lab = "00811" if loc == "C-01-02-A" else None if loc == "C-02-05-C" else str(700 + locs.index(loc))
        ev.append({"type": "scan", "loc": loc, "saw": "pallet" if lab else "empty", "label": lab, "t": "05:10" if loc < "C-02" else "05:20",
                   "recv": "05:10" if loc < "C-02" else "05:20", "robot": "R1"})
    ev += [{"type": "robot", "robot": "R2", "state": "offline", "t": "05:15", "zone": "C-03"}, {"type": "clock", "t": "05:30"}]
    return ev


def live_site(browser):
    """Locations, Racks and Coverage follow the simulator: an example of two aisles until its layout arrives, then its own
    aisles, its WMS and the robot's scans, every location agreeing with the morning brief. The pages that need history say so."""
    relay = subprocess.Popen([sys.executable, str(BRIDGE / "relay.py")], cwd=BRIDGE, env=dict(os.environ, PORT=PORT), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1.5)
    try:
        pg, errors = fresh(browser, url=URL, query="/?live")
        time.sleep(0.5)
        # before the simulator: an example of two aisles, said to be one
        page_text(pg, "racks")
        check("Live site, before the simulator: the note says the two aisles are an example", text(pg, "#app .livenote"), EXAMPLE_NOTE)
        check("Live site, before the simulator: the example is B-12 and B-14, 100 locations, none scanned",
              pg.evaluate("(()=>{const c=Site.counts({});return [Site.layout().aisles.map(a=>a.id),c.n,c.st.noscan]})()"), [["B-12", "B-14"], 100, 100])
        page_text(pg, "coverage")
        check("Live site, before the simulator: Coverage says there are no scans, and that this is an example", text(pg, "#app .panel.none h2"), "No scans: this is an example")
        check("Live site, before the simulator: the sample site's products cannot be found", pg.evaluate("Site.search('oat drink',5).total"), 0)
        for v in NOT_SHOWN:
            page_text(pg, v)
            check(f"Live site: {v} says it is not shown with live data, once, and offers the pages that follow the simulator",
                  (text(pg, "#app .panel.none h2"), pg.locator("#app .livenote").count(), pg.eval_on_selector_all("#app .panel.none .btn", "e=>e.map(x=>x.textContent)")),
                  ("Not shown with live data", 0, ["Open Locations", "Open Racks", "Open Coverage"]))
        # the layout arrives: the simulator's aisles, nothing scanned yet
        post([{"type": "reset"}, {"type": "layout", "aisles": DEMO_AISLES}])
        time.sleep(0.6)
        page_text(pg, "racks")
        check("Live site, layout only: the note says no scans yet", text(pg, "#app .livenote"), NO_SCANS_NOTE)
        page_text(pg, "coverage")
        check("Live site, layout only: Coverage says no scans yet tonight", text(pg, "#app .panel.none h2"), "No scans yet tonight")
        # the demo night
        run("fake_sim.py", "--fast")
        time.sleep(1.0)
        check("Live site, demo night: all 100 locations agree with the morning brief's rule", pg.evaluate(AGREE), [100, []])
        check("Live site, demo night: 91 match and 9 hold a pallet the WMS does not list, as the brief says",
              pg.evaluate("(()=>{const c=Site.counts({});return [c.st.match,c.st.none,c.need]})()"), [91, 9, 9])
        page_text(pg, "locations")
        check("Live site, demo night: Locations lists the 9, 2 in B-12 and 7 in B-14",
              pg.eval_on_selector_all("#vl .lg", "e=>e.map(x=>x.innerText.replace(/\\s+/g,' ').trim().split(' Scanned')[0])"), ["B-12 2 locations", "B-14 7 locations"])
        check("Live site, demo night: pallet 00417 is found at B-14-06-C", pg.evaluate("Site.search('00417',5).rows.map(r=>r.code)"), ["B-14-06-C"])
        pg.evaluate("locSet('state','all');S.L.cur='B-14-06-C';render()")
        time.sleep(0.3)
        check("Live site, demo night: B-14-06-C's record says it was booked in at 06:58 and matches now", text(pg, "#app"),
              contains="The robot read pallet 00417 here at 05:45, when the WMS listed this location as empty. It was booked in at 06:58, so it matches now.")
        pg.click("#tb-hist")
        time.sleep(0.2)
        check("Live site, demo night: its History tab says the simulator sends tonight's scan only", text(pg, "#tp-hist"), "No history: the simulator sends tonight's scan only.")
        pg.evaluate("S.L.cur=null;render()")
        page_text(pg, "racks")
        to_3d(pg)
        check("Live site, demo night: the 3D model colours B-14-06-D as a pallet the WMS does not list, and B-14-06-C as a match",
              [pg.evaluate("__site3d.state('B-14-06-D')"), pg.evaluate("__site3d.state('B-14-06-C')")], ["none", "match"])
        said = [page_text(pg, "locations", "locSet('state','all')"), page_text(pg, "racks"), page_text(pg, "racks", "rkAisleGo('B-14')"),
                page_text(pg, "racks", "rkOpenLoc('B-14-06-D')"), page_text(pg, "coverage")]
        check("Live site, demo night: Locations, Racks and Coverage speak of tonight, never last night", [bool(re.search("last night", t, re.I)) for t in said], [False] * 5)
        check("Live site, demo night: the aisle face offers results and photo, not the scan shape the simulator does not send",
              (pg.evaluate("S.R.loc=null;S.R.aisle='B-14';go('racks');[...document.querySelectorAll('.seg button')].map(b=>b.textContent)")), ["Results", "Photo"])
        # three aisles of different sizes, two robots, one of them out of signal
        post(c_night())
        time.sleep(0.8)
        check("Live site, three aisles: the site is the simulator's, C-01 to C-03 in zone C, 44 locations",
              pg.evaluate("(()=>{const l=Site.layout();return [l.aisles.map(a=>a.id),l.zones.map(z=>z.id),Site.counts({}).n]})()"), [["C-01", "C-02", "C-03"], ["C"], 44])
        check("Live site, three aisles: all 44 locations agree with the morning brief's rule", pg.evaluate(AGREE), [44, []])
        page_text(pg, "racks", "S.R.aisle=null;S.R.loc=null;S.R.pin=null;render()")
        to_plan(pg)
        check("Live site, three aisles: the plan shows the three, numbered 01 to 03, of 4 to 6 bays",
              (pg.eval_on_selector_all(".plan .at .num:first-child", "e=>e.map(x=>x.textContent)"), text(pg, ".plan .zn h2 span")),
              (["01", "02", "03"], "From the simulator, 3 aisles of 4 to 6 bays"))
        page_text(pg, "coverage")
        check("Live site, three aisles: Coverage says R2 has no signal in C-03, worded as the brief words it", text(pg, "#app .strip"),
              "C-03: R2 has no signal It may already have scanned this aisle: it keeps what it sees and sends it when it reconnects. Until then, its 8 locations are counted as not scanned yet.")
        check("Live site, three aisles: C-02-03-B could not be seen, C-01-02-A holds a pallet the WMS does not list",
              [pg.evaluate("Site.location('C-02-03-B').state"), pg.evaluate("Site.location('C-01-02-A').state")], ["blocked", "none"])
        # a reset from the simulator starts a new night, even when the new night's count and clock repeat the old one's
        post([{"type": "reset"}, {"type": "layout", "aisles": DEMO_AISLES}, {"type": "clock", "t": "05:00"}])
        time.sleep(0.6)
        page_text(pg, "racks")
        post([{"type": "reset"}, {"type": "layout", "aisles": C_AISLES}, {"type": "clock", "t": "05:00"}])
        time.sleep(0.6)
        check("Live site, a reset with the same count and clock: Racks shows the new layout, not the old one",
              (pg.evaluate("Site.layout().aisles.map(a=>a.id)"), pg.eval_on_selector_all(".plan .at", "e=>e.map(x=>x.dataset.aisle)")), (["C-01", "C-02", "C-03"], ["C-01", "C-02", "C-03"]))
        post(c_night())
        time.sleep(0.8)
        # back to sample data, then live again: the relay replays the night
        pg.select_option("#scenario", "normal")
        time.sleep(0.4)
        page_text(pg, "racks")
        check("Live site, back to sample data: the sample site returns, with its products and no live note",
              (pg.evaluate("Site.layout().aisles.length>2"), pg.evaluate("Site.search('oat drink',5).total>0"), pg.locator("#app .livenote").count()), (True, True, 0))
        pg.select_option("#scenario", "live")
        time.sleep(1.2)
        check("Live site, live again: the simulator's three aisles come back", pg.evaluate("Site.layout().aisles.map(a=>a.id)"), ["C-01", "C-02", "C-03"])
        check("Live site: no script errors", errors, [])
        pg.close()
    finally:
        relay.terminate()
        relay.wait()


# ---------- a run outside the night: the afternoon run in tests/day_log.json, 13:45 to 16:20 ----------
DAY_LOG = pathlib.Path(__file__).resolve().parent / "day_log.json"
NIGHT_WORDS = re.compile(r"tonight|last night|night shift|night-shift|night team|\(nights\)|yesterday", re.I)
DAY_PAGES = [("Morning brief", "go('brief')"), ("Findings", "go('finding','F1')"), ("Handheld", "go('floor')"),
             ("Locations", "go('locations');locSet('state','all')"), ("Racks", "S.R.loc=null;S.R.aisle=null;go('racks')"),
             ("Coverage", "S.R.loc=null;S.R.aisle=null;go('coverage')")]


def day_events(first_clock=None):
    ev = json.loads(DAY_LOG.read_text())
    if first_clock:  # an earlier first clock makes the same run start earlier, and its line longer
        i = next(i for i, e in enumerate(ev) if e["type"] == "clock")
        ev = ev[:i] + [{"type": "clock", "t": first_clock}] + ev[i:]
    return [{"type": "reset"}] + ev


def page_words(pg):
    """What the page says, its spoken labels included."""
    return text(pg, "#app") + " " + pg.evaluate("[...document.querySelectorAll('#app [aria-label],#app [alt]')].map(e=>(e.getAttribute('aria-label')||'')+' '+(e.getAttribute('alt')||'')).join(' ')")


def day_run(browser):
    """A live run that starts at 08:00 or later stops speaking as the morning after a night: its own clock, its own line
    on Findings, and the words of the addendum. The checks follow its points 1 to 6, then the rest of its table."""
    relay = subprocess.Popen([sys.executable, str(BRIDGE / "relay.py")], cwd=BRIDGE, env=dict(os.environ, PORT=PORT), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1.5)
    try:
        pg, errors = fresh(browser, url=URL, query="/?live")
        time.sleep(0.5)
        post(day_events())
        time.sleep(1.2)
        # 1. Morning brief
        page_text(pg, "brief")
        check("Day run 1: Morning brief reads Thursday, 16:20", text(pg, "#app .meta"), "Thursday, 16:20")
        # Since 19:43 on 2 December the title counts every open decision: the four findings and the building rows with no task yet
        dec = pg.evaluate("[...document.querySelectorAll('.bgset')[0].querySelectorAll('.bbtn b')].map(b=>+b.textContent)")
        WORDS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve"]
        print(f"      (19:43) Day run 1: Decisions reads {dec[0]} on stock and {dec[1]} on the building")
        check("Day run 1: the title counts every open decision, the sum of the Decisions group, from the latest scan", text(pg, "#app h1"), f"{WORDS[sum(dec)] if sum(dec) <= 12 else sum(dec)} decisions from the latest scan")
        check("Day run 1: Good afternoon, and the robot's data arrived at 15:40", text(pg, "#app .lede"), contains="Good afternoon, Sam. The robot's data for Zone B arrived at 15:40.")
        # the brief's label, without the count of decisions beside it (the addendum to fix list 2). Stage 2, part 4: the
        # menu item follows the greeting on the page, so a run at 16:20 has an Afternoon brief
        check("Day run 1: the menu item follows the greeting: Afternoon brief", pg.eval_on_selector_all("nav button .nlab, nav a", "e=>e.map(x=>x.textContent.trim())"), contains="Afternoon brief")
        check("Day run 1: its accessible name says the same, with the decisions open", pg.get_attribute(".nav button[data-v=brief]", "aria-label"), f"Afternoon brief, {sum(dec)} decisions open")
        # 2. Findings
        page_text(pg, "finding", "S.sel='F1';render()")
        check("Day run 2: the breadcrumb uses the same word, Afternoon brief", text(pg, "#app .crumb"), contains="Afternoon brief")
        check("Day run 2: the cause no longer says night-shift", text(pg, "#app .panel.cause"),
              "An interpretation, for you to check. Possible cause: put-away is running ahead of booking in. 9 of the 11 are in aisle 14. If that is right, moving the pallets would not fix it.")
        check("Day run 2: the hour marks are 13:00 to 17:00, one an hour", pg.eval_on_selector_all(".axis .hr", "e=>e.map(x=>x.textContent)"), ["13:00", "14:00", "15:00", "16:00", "17:00"])
        dots = pg.eval_on_selector_all(".axis .dot", "e=>e.map(x=>parseFloat(x.style.left))")
        check("Day run 2: the four events, 14:40, 15:40, 15:58 and 16:20, sit on the line between its two ends",
              (pg.eval_on_selector_all(".axis .ev b", "e=>e.map(x=>x.textContent)"), all(0 < x < 82 for x in dots) and len(dots) == 4), (["14:40", "15:40", "15:58", "16:20"], True))
        X = lambda t: round((int(t[:2]) + int(t[3:]) / 60 - 13) / 4 * 82, 1)
        seg = pg.eval_on_selector_all(".axis .nosig", "e=>e.map(x=>[parseFloat(x.style.left),parseFloat(x.style.left)+parseFloat(x.style.width)])")
        check("Day run 2: the hatched stretch runs from 14:38 to 15:40", [[round(a, 1), round(b, 1)] for a, b in seg], [[X("14:38"), X("15:40")]])
        check("Day run 2: no Night shift band, and the put-away caption stays because marks are drawn",
              (pg.locator(".axis .band:has-text('Night shift')").count(), text(pg, ".axis .band"), pg.locator(".axis .tick").count()), (0, "Each faint mark is a put-away.", 4))
        check("Day run 2: the spoken label starts Timeline from 13:00 to 17:00", pg.get_attribute(".axis", "aria-label"),
              contains="Timeline from 13:00 to 17:00. 14:40, Robot saw 9 unbooked pallets.")
        # 3. The task and the handheld
        check("Day run 3: the task reads Priya, receiving lead, due by the end of the shift", text(pg, ".task .who-l"), "Priya, receiving lead Due by the end of the shift")
        page_text(pg, "floor")
        check("Day run 3: the handheld preview reads From Sam, 16:20, due by the end of the shift", text(pg, ".hh .meta.num"), "From Sam, 16:20. Due by the end of the shift.")
        check("Day run 3: the handheld's second step speaks of the team on shift", text(pg, ".hh .steps"), contains="2. Agree with the team on shift that put-away starts only after booking in.")
        # 4. Locations
        said = page_text(pg, "locations", "locSet('state','need')")
        check("Day run 4: Locations compares today's scans with the WMS at 16:20, and each aisle was scanned today", said,
              contains=["The robot's scans so far today, compared with the WMS as it stands at 16:20", "Scanned 14:40 today", "Scanned 16:01 today"])
        check("Day run 4: the filter says Scanned today", pg.eval_on_selector_all("#fRes option[value=scanned]", "e=>e.map(x=>x.textContent)"), ["Scanned today"])
        # 5. Coverage
        check("Day run 5: Coverage reads the robot's scans so far today, 14:40 to 16:06", page_text(pg, "coverage"), contains="The robot's scans so far today, 14:40 to 16:06")
        # 6. No night words on the six pages
        found = {}
        for name, js in DAY_PAGES:
            pg.evaluate(js)
            time.sleep(0.35)
            found[name] = sorted({w.lower() for w in NIGHT_WORDS.findall(page_words(pg))})
        check("Day run 6: no tonight, last night, night shift, night team, (nights) or yesterday on the six pages", found, {n: [] for n, _ in DAY_PAGES})
        # Fix list 2, H7 (check 11): Signal, Floor and Rack movement say neither tonight nor last night about this run:
        # the page, its labels and options, in the plan and in 3D, and with a record open
        said = {}
        for v, js in (("signal", "S.SG.sel=null;S.V3M.signal='plan';render()"), ("signal", "S.V3M.signal='3d';render()"),
                      ("signal", "(()=>{const r=Site.signal({per:S.SG.per}).runs.find(x=>x.level!=='unk');if(r){S.SG.sel=r.key;render()}})()"),
                      ("floormap", "S.FM.sel=null;S.V3M.floormap='plan';render()"), ("floormap", "S.V3M.floormap='3d';render()"),
                      ("floormap", "(()=>{const m=Site.floor()[0];if(m){S.FM.sel=m.id;render()}})()"),
                      ("steel", "S.ST.aisle=null;S.ST.mem=null;S.V3M.steel='plan';render()"), ("steel", "S.V3M.steel='3d';render()"),
                      ("steel", "(()=>{const x=Site.steel({from:S.ST.from,to:S.ST.to}).list[0]||null;if(x)stOpen(x.m.id)})()")):
            pg.evaluate(f"go('{v}');{js}")
            time.sleep(0.6)
            t = pg.evaluate("document.querySelector('#app').innerText+' '+[...document.querySelectorAll('#app [aria-label],#app option')].map(e=>(e.getAttribute('aria-label')||'')+' '+e.textContent).join(' ')")
            said.setdefault(v, [])
            said[v] += [m.strip()[:60] for m in re.findall(r"[^.]*\btonight\b[^.]*", t, re.I)]
        pg.evaluate("S.SG.sel=null;S.FM.sel=null;S.ST.mem=null;S.ST.aisle=null")
        check("Day run (fix list 2, H7, check 11): Signal, Floor and Rack movement never say tonight", said, {"signal": [], "floormap": [], "steel": []})
        check("Day run (fix list 2, H7): they say today about this run", [("today" in page_text(pg, v).lower()) for v in ("signal", "floormap")], [True, True])
        # The rest of the table: Tasks once the task has gone out
        page_text(pg, "finding", "S.sel='F1';render()")
        pg.click("text=Approve and assign")
        time.sleep(0.3)
        page_text(pg, "follow")
        check("Day run, Tasks (fix list 1): a task with the owner says the next scan checks it", text(pg, ".tracks li:first-child .nx"),
              contains="With the owner. The next scan checks it whether or not anyone reports.")
        pg.evaluate("fl('done')")
        said = page_text(pg, "follow")
        check("Day run, Tasks: a task reported done stays open until the robot passes again, and the button is Run the next scan",
              ("Stays open until the robot passes again." in text(pg, ".tracks li:first-child .nx"), pg.eval_on_selector_all(".tracks li:first-child .btn", "e=>e.map(x=>x.textContent)"), "\"Run the next scan\" steps through" in said),
              (True, ["Run the next scan (B-14 only)"], True))
        pg.locator(".tracks > li").first.locator("button").click()
        time.sleep(0.2)
        check("Day run, Tasks (fix list 1): after a scan of one aisle, today's route covered B-14 only", text(pg, ".tracks li:first-child .nx"), contains="Today's route covered B-14 only.")
        check("Day run (fix list 1): Trends, Ask and Watching say the simulator sends today's scan",
              [("today's scan" in page_text(pg, v)) and ("tonight" not in page_text(pg, v).lower()) for v in ("trends", "ask", "watch")], [True, True, True])
        pg.evaluate("go('follow');S.log[0].ver=null;S.log[0].part=null;render()")
        pg.evaluate("S.log[0].ver='blind';render()")
        check("Day run, Tasks: a location that could not be scanned moves to the front of the next route", text(pg, ".tracks li:first-child .nx"), contains="moves to the front of the next route")
        # A longer run: the same afternoon from 09:30, so the line runs 09:00 to 17:00 and is marked every two hours
        post(day_events("09:30"))
        time.sleep(1.2)
        page_text(pg, "finding", "S.sel='F1';render()")
        check("Day run from 09:30: the line runs 09:00 to 17:00, marked every two hours, with only the put-aways on it",
              (pg.eval_on_selector_all(".axis .hr", "e=>e.map(x=>x.textContent)"), pg.locator(".axis .tick").count(), pg.get_attribute(".axis", "aria-label")[:35]),
              (["09:00", "11:00", "13:00", "15:00", "17:00"], 9, "Timeline from 09:00 to 17:00. 14:40"))
        # The greeting follows the live clock
        greet = {}
        for t in ("09:15", "12:00", "17:59", "18:00"):
            post([{"type": "reset"}, {"type": "layout", "aisles": DEMO_AISLES}, {"type": "clock", "t": t}])
            time.sleep(0.6)
            page_text(pg, "brief")
            greet[t] = text(pg, "#app .lede").split(",")[0]
        check("Day run: Good morning before 12:00, Good afternoon to 17:59, Good evening from 18:00", greet,
              {"09:15": "Good morning", "12:00": "Good afternoon", "17:59": "Good afternoon", "18:00": "Good evening"})
        # The night is the night the page already knows
        post([{"type": "reset"}, {"type": "layout", "aisles": DEMO_AISLES}, {"type": "clock", "t": "07:59"}])
        time.sleep(0.6)
        page_text(pg, "brief")
        check("Day run: a run that starts at 07:59 is the night, with its own words", (pg.evaluate("dayRun()"), text(pg, "#app .lede").split(",")[0]), (False, "Good morning"))
        check("Day run: no script errors", errors, [])
        pg.close()
    finally:
        relay.terminate()
        relay.wait()


LIVE_MORE = [live_floor_states, live_steel, live_3d, live_3d_steel, live_floor_tasks, live_3d_unpassed]
TIERS = [group_and_switch, signal_sample, floor_sample, steel_sample, every_page, three_d_signal, three_d_floor, three_d_steel, three_d_narrow, workspace, ground,
         tablet_sample]


# ---------- the brief in live mode (stage 1 of the brief and the logbook, checks 9 and 10) ----------
def brief_live(browser):
    """The head, the bar, the buttons and the building block follow the simulator: they read only what the pages read."""
    relay = subprocess.Popen([sys.executable, str(BRIDGE / "relay.py")], cwd=BRIDGE, env=dict(os.environ, PORT=PORT), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1.5)
    try:
        pg, errors = fresh(browser, 1280, 800, url=URL, query="/?live")
        time.sleep(0.5)
        rows = lambda: [" ".join(x.split()) for x in pg.eval_on_selector_all(".bfind", "e=>e.map(x=>x.querySelector('.tt').textContent+' | '+x.querySelector('.im .mark').textContent+' | '+x.querySelector('.st').innerText)")]
        btn = lambda: text(pg, ".bbtn >> nth=1")
        check("Brief live: before anything has been found, the block says so and its button reads 0", (text(pg, ".bnone"), btn(), text(pg, ".bldn")),
              ("Nothing found in the building yet.", "0 on the building", "A proposal"))
        post([{"type": "reset"}, {"type": "layout", "site": "Zone B", "aisles": [{"id": "B-12", "bays": 10, "levels": "ABCDE"}, {"id": "B-14", "bays": 10, "levels": "ABCDE"}]}, {"type": "clock", "t": "05:00"}])
        time.sleep(0.6)
        post([{"type": "scan", "loc": f"B-14-0{b}-A", "saw": "empty", "label": None, "t": f"05:1{b}", "recv": f"05:1{b}"} for b in range(1, 6)] + [{"type": "clock", "t": "05:20"}])
        time.sleep(0.8)
        check("Brief live, 9: the bar fills as the scans arrive: 5 of 100", (text(pg, ".bcovh"), pg.evaluate("document.querySelector('.bbar .cb-scan').style.width"), text(pg, ".bcovl")),
              ("5 of 100 locations scanned so far", "5%", "95 not scanned, see Coverage"))  # "in Zone B" left out since 22:44 on 2 December
        run("fake_sim.py", "--fast")
        run("fake_proposals.py")
        time.sleep(1.2)
        check("Brief live, 9: after the night, the bar is full and there is no link to Coverage", (pg.evaluate("document.querySelector('.bbar .cb-scan').style.width"), pg.locator(".bcovl").count()), ("100%", 0))
        present = pg.evaluate("""(()=>{const o=[];Site.floor().filter(m=>m.st.on).forEach(m=>o.push(m.id));Site.signal({per:1}).runs.filter(r=>r.level==='none').forEach(r=>o.push(r.key));
          Site.steel({from:-1,to:0}).list.filter(x=>['movedover','over','moved'].includes(x.k)).forEach(x=>o.push(x.m.id));return o.sort()})()""")
        listed = sorted(pg.eval_on_selector_all(".bfind", "e=>e.map(x=>x.dataset.bk)"))
        check("Brief live, 9: the block lists exactly what Floor, Signal and Rack movement show as present", (listed, len(listed)), (present, 5))
        check("Brief live, 9: new tonight first, then past the limit, then the floor, then the signal, then what moved", rows(),
              ["Slippery at B-14, bays 09 to 10 | New tonight | No task yet", "Upright B-12-U04 is past the limit | Past the limit, no change | No task yet",
               "Leak from above at B-12, bay 06 | Still there, 3 nights running | No task yet", "No signal in B-14, bays 01 to 10 | No signal | No task yet",
               "Upright B-12-U07 moved | Moved | No task yet"])
        check("Brief live, 9: the wet patch that has gone is not listed", "P3" in listed, False)
        # 22:44 on 2 December: with the block shown, the opening sentence says stock first, then the building
        check("Brief live: the opening sentence says stock first, then the building", text(pg, "#app .lede").split(". ")[-1].split("? ")[-1],
              "This is what it has seen so far: stock first, in the order it will cost you today, then the building.")
        # Stage 2, 3: the laptop check, asked of live mode as a measurement only. Live mode is not changed to make it fit.
        miss = pg.evaluate("(()=>{const n=document.querySelector('.nav'),cut=n.getBoundingClientRect().bottom-(n.classList.contains('fb')?40:0),b=document.querySelector('.nav button[data-v=steel]').getBoundingClientRect();return Math.round(b.bottom-cut)})()")
        print(f"      (stage 2, 3) Live mode at 1280 by 800: Rack movement in the menu ends {miss} px below where the list's fade begins. Measured, not changed.")
        # 10: with the block in view, a member moves past its limit: a row at the top, the number up, the page still
        pg.evaluate("document.getElementById('bldH').scrollIntoView({block:'center'})")
        time.sleep(0.3)
        y0, t0, n0 = pg.evaluate("scrollY"), pg.evaluate("document.getElementById('bldH').getBoundingClientRect().top"), btn()
        post([{"type": "steel", "member": "B-14-03-B", "kind": "beam", "mm": 1, "limit": 5, "nights": [-3, -1]},
              {"type": "steel", "member": "B-14-03-B", "kind": "beam", "mm": 9, "limit": 5, "t": "07:35", "robot": "R1"}, {"type": "clock", "t": "07:36"}])
        time.sleep(1.2)
        check("Brief live, 10: a new steel event adds a row at the top of the block, the number on its button goes up, and the page does not jump",
              (rows()[0], n0, btn(), pg.evaluate("scrollY") == y0, pg.evaluate("document.getElementById('bldH').getBoundingClientRect().top") == t0),
              ("Beam under B-14-03-B is past the limit | Moved past the limit | No task yet", "5 on the building", "6 on the building", True, True))
        # 9: send a floor item as a task; a later scan no longer sees it: its row stays and reads what Floor and Tasks read
        pg.evaluate("go('floormap')")
        pg.click(".fmlist .flagb:has-text('P1')")
        pg.click("#fmRec >> text=Send as a task")
        run("fake_proposals.py", "--no-history", "--cleaned")
        time.sleep(1.2)
        pg.evaluate("go('floormap');if(S.FM.sel)fmBack()")
        floor_state = text(pg, ".fmlist .flagb:has-text('P1') .mark")
        pg.evaluate("go('follow')")
        task_state = pg.evaluate("(()=>{const li=[...document.querySelectorAll('.tracks > li')].find(x=>x.textContent.includes('P1'));return li.querySelector('.sub .mark').textContent})()")
        pg.evaluate("go('brief')")
        time.sleep(0.3)
        p1 = [r for r in rows() if "Leak from above at B-12" in r]
        check("Brief live, 9: the sent item that is gone stays, with the state Floor shows and what Tasks says",
              (p1, floor_state, task_state), ([f"Leak from above at B-12, bay 06 | {floor_state} | Sent to Dan {task_state}"], "Gone, as seen at 07:30", "Verified by scan"))
        # Stage 2, 10: Findings in live mode says there is no history and lists the run's own findings
        pg.evaluate("go('log')")
        time.sleep(0.4)
        ids = pg.evaluate("[...document.querySelectorAll('.lgr')].map(r=>r.dataset.id)")
        check("Findings live, 10: it says there is no history, in the words Trends uses, and has no period to choose",
              (text(pg, "#app .livenote"), pg.locator("#lgPer").count()),
              ("There is no history here: the simulator sends tonight's scan only. This lists what it has sent in this run. For Floor, Signal and Rack movement that includes the earlier scans it sent.", 0))
        check("Findings live, 10: it lists the run's own findings: today's four first, then what Floor, Signal and Rack movement hold, and none of the sample history",
              (ids[:4], sorted({x.split(":")[0] for x in ids[4:]}), [x for x in ids if x.startswith("H")]), (["TF1", "TF2", "TF3", "TF4"], ["F", "G", "R"], []))
        check("Findings live: the leak sent as a task reads Sent to Dan, and what Tasks says about it",
              (text(pg, ".lgr[data-id='F:P1'] .lgc >> nth=0"), text(pg, ".lgr[data-id='F:P1'] .lgc >> nth=1")), ("Decision Sent to Dan", f"What happened next {task_state}"))
        check("Brief live: no script errors", errors, [])
        pg.close()
    finally:
        relay.terminate()
        relay.wait()


def tasks_filter_live(browser):
    """2 December, 19:51, 7: in live mode the row on Tasks is its filter, as with sample data, and a chosen set stays while
    events arrive and the page redraws."""
    relay = subprocess.Popen([sys.executable, str(BRIDGE / "relay.py")], cwd=BRIDGE, env=dict(os.environ, PORT=PORT), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1.5)
    try:
        pg, errors = fresh(browser, 1280, 800, url=URL, query="/?live")
        time.sleep(0.5)
        run("fake_sim.py", "--fast")
        time.sleep(1.2)
        LIST = "[...document.querySelectorAll('#app .tracks > li')].map(x=>x.querySelector('.tt').textContent)"
        PRESSED = "[...document.querySelectorAll('#app .lgtop .bbtn')].filter(x=>x.getAttribute('aria-pressed')==='true').map(x=>x.id)"  # Tasks' tiles since 23:23
        want = pg.evaluate("Object.fromEntries(['wait','again','blind','ok'].map(k=>[k,S.log.filter(l=>tState(l)===k).length]))")
        got = {}
        for i, k in ((2, "wait"), (3, "again"), (4, "blind")):
            pg.evaluate("go('brief')")
            time.sleep(0.3)
            num = pg.evaluate(f"+document.querySelectorAll('.bbtn')[{i}].querySelector('b').textContent")
            pg.click(f".bbtn >> nth={i}")
            time.sleep(0.4)
            got[k] = (pg.evaluate("S.view"), pg.evaluate(PRESSED), len(pg.evaluate(LIST)) == num or (num == 0 and text(pg, ".tfnone") == "No task is in this state."), num == want[k])
        check("Tasks live, 7: each Tasks button on the brief opens Tasks with its number chosen and only its tasks shown",
              got, {k: ("follow", [f"tsel-{k}"], True, True) for k in got})
        nums = pg.evaluate("[+document.querySelector('#app .lgtop .bcovh b').textContent,...[...document.querySelectorAll('#app .lgtop .bbtn b')].map(b=>+b.textContent)]")
        check("Tasks live, 7: the four tiles add up to the title, every task", sum(nums[1:]) == nums[0], True)
        shown = pg.evaluate(LIST)
        post([{"type": "clock", "t": "07:40"}, {"type": "scan", "loc": "B-14-01-A", "saw": "empty", "label": None, "t": "07:39"}])
        time.sleep(1.2)
        check("Tasks live, 7: while events arrive and the page redraws, the chosen number and its tasks stay", (pg.evaluate("S.view"), pg.evaluate(PRESSED), pg.evaluate(LIST)), ("follow", ["tsel-blind"], shown))
        pg.click("#app .lgtop .bcovl")
        time.sleep(0.3)
        check("Tasks live, 7: Show all brings back every task", (len(pg.evaluate(LIST)), pg.evaluate(PRESSED)), (pg.evaluate("S.log.length"), []))
        check("Tasks live: no script errors", errors, [])
        pg.close()
    finally:
        relay.terminate()
        relay.wait()


def main():
    if not PAGE.exists():
        sys.exit("dist/shift-brief-concept.html is missing. Run: python3 build.py")
    with sync_playwright() as p:
        browser = p.chromium.launch()
        only = [a for a in sys.argv[1:] if not a.startswith("-")]  # names of tiers to run alone, if given
        for t in TIERS:
            if not only or t.__name__ in only:
                t(browser)
        if "--live" in sys.argv:
            if not only or "live" in only:
                live(browser)
            if not only or "tablet_live" in only:
                tablet_live(browser)
            if not only or "floor_sightings" in only:
                floor_sightings(browser)
            if not only or "live_site" in only:
                live_site(browser)
            if not only or "day_run" in only:
                day_run(browser)
            if not only or "brief_live" in only:
                brief_live(browser)
            if not only or "tasks_filter_live" in only:
                tasks_filter_live(browser)
        browser.close()
    if TOPS:
        print("\nWhere the model starts at 1280 by 720: " + ", ".join(f"{k} {v} px" for k, v in TOPS.items()))
    if TIMES:
        print("\nDrawing times, measured with each frame finished on the canvas:")
        for t in TIMES:
            print("  " + t)
    failed = results.count(False)
    print(f"\n{len(results) - failed} of {len(results)} checks passed.")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
