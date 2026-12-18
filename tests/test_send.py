#!/usr/bin/env python3
"""Step 20: Send to the floor, read at a glance, and the last demo controls in the demo remote. Step 21: Left undone line by
line, the tiles in view once unfolded, and the handheld page's booking button in the remote.

  python3 tests/test_send.py

Run `python3 build.py` first. Needs Playwright with Chromium, like the other test files. The page is opened as a plain
file, so no port is used and this file can run beside any other. Exit code 0 means every check passed.

  1. the plan as proposed: "Review and send" opens the sheet and only the sheet's button sends; the head on one line, the five
     groups in order with their counts, the lines in order of time, the questions with Answer, the foot; nothing of today's long
     sentences; the focus on the title; it fits 1440 by 900 without scrolling, about 660 px wide
  2. Cancel and Escape: nothing sent, the focus back on Review and send
  3. Answer unfolds the two tiles of that question, the ones the questions list shows; an answer works the plan out again and
     the sheet follows at once; the focus goes to the next question's Answer, then to Send to the floor; the block goes
  4. a plan of hers: the head names it on one line, her job and her scan with "Placed by you", what she removed under Left undone,
     each line of moves with its own share of Monday's saving (step 21), also with both waves out
  5. a sheet that has to scroll keeps its head and its foot; sending does what it did, and the picker says "Sent as ..."; at 1280
     by 720 the tiles "Answer" unfolds come into view once unfolded, with motion and without (step 21)
  6. the last demo controls: Play shift, Now and the shift's time on the other three sample cases, and the map's time, are in
     the demo remote and not on the page; "Go to Sat 22:00" is gone from the driver's handheld; "Receiving books in two pallets
     now" is in the remote under "On this page" while the handheld page would have shown it, and on no page (step 21)
No page errors, at 1440 by 900 and 1280 by 800, with motion and with reduced motion.
"""
import pathlib, sys

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGE = ROOT / "dist" / "shift-brief-concept.html"
results = []
ERRORS = []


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
    return ok


def fresh(browser, w=1440, h=900, reduced=True, weekend=True):
    ctx = browser.new_context(viewport={"width": w, "height": h}, reduced_motion="reduce" if reduced else "no-preference")
    pg = ctx.new_page()
    pg.on("pageerror", lambda e: ERRORS.append(str(e)))
    pg.on("console", lambda m: ERRORS.append(m.text) if m.type == "error" else None)
    pg.goto(PAGE.as_uri())
    pg.wait_for_timeout(300)
    pg.reduced = reduced
    pg.click(".nav button[data-v=shiftplan]")
    pg.wait_for_timeout(250)
    # Step 23: the Shift plan opens on the weekend, so nothing is chosen for it; for the other cases the remote's pickers are
    # unfolded first, folded as they are under Case and scenario while the weekend is shown
    if weekend:
        wait(pg)
        # "To the deadline", so the figures start with the driver hours
        pg.click("#sp-wkrange")
        pg.click("#sp-wkrangepop [data-end=deadline]")
        wait(pg, 300)
    else:
        pg.click("#demo-cases")
        pg.wait_for_timeout(200)
    return pg


def wait(pg, ms=450):
    pg.wait_for_timeout(ms if pg.reduced else ms + 900)


def open_job(pg, key):
    loc = pg.locator(f'#sp-wkdiary [data-wk="{key}"]').first
    loc.scroll_into_view_if_needed()
    pg.wait_for_timeout(100)
    loc.click()
    wait(pg, 350)


def remove(pg, key):
    open_job(pg, key)
    pg.click("#sp-wkdetail [data-act=wkremove]")
    wait(pg, 500)


def field(pg, f, v):
    pg.select_option(f"#sp-wkf-{f}", str(v))
    wait(pg, 600)


def step_to(pg, f, n):
    for _ in range(20):
        v = int(pg.input_value(f"#sp-wkf-{f}"))
        if v == n:
            return
        pg.click(f'#sp-wkdetail [data-act=wkfstep][data-f={f}][data-d="{1 if n > v else -1}"]')
        wait(pg, 350)


# Step 31: New job left the bar; the slot of Forward pick on the running shift opens the same form with the same values
SLOT = '#sp-wkdiary .sp-wkslot[data-addlane="fwd"][data-addrow="0"]'


def her_job(pg):
    pg.click(SLOT)
    wait(pg, 700)
    pg.fill("#sp-wkf-name", "Clear broken pallets in B-12")
    field(pg, "lane", "back")
    field(pg, "shift", 4)
    step_to(pg, "people", 2)
    step_to(pg, "hours", 3)
    pg.click("#sp-wkdetail [data-act=wknewadd]")
    wait(pg, 700)


def her_scan(pg):
    pg.click(SLOT)
    wait(pg, 700)
    pg.click("#sp-wkdetail [data-act=wknkind][data-kind=scan]")
    wait(pg, 600)
    field(pg, "lane", "fwd")
    field(pg, "shift", 1)
    field(pg, "from", 18)
    pg.click("#sp-wkdetail [data-act=wknewadd]")
    wait(pg, 700)


def review(pg):
    pg.evaluate("scrollTo(0, 0)")
    pg.click("#sp-wkcommit [data-act=wksend]")
    wait(pg, 300)


# The sheet as it reads: each group's name, its count and its lines, words as laid out
SHEET = r"""() => {const d = document.getElementById('sp-wksend'), T = e => e.innerText.replace(/\s+/g, ' ').trim();
  return [...d.querySelectorAll('.sp-wksg')].map(g => [g.querySelector('h3').textContent, g.querySelector('.sp-wksgl p').textContent,
    [...g.querySelectorAll('.sp-wksl, .sp-wksqh')].map(T)])}"""
FIT = r"""() => {const d = document.getElementById('sp-wksend'), b = d.querySelector('.sp-wksendbody'), r = d.getBoundingClientRect();
  return {w: Math.round(r.width), top: Math.round(r.top), bottom: Math.round(r.bottom), scrolls: b.scrollHeight > b.clientHeight + 1}}"""
OPEN = "document.getElementById('sp-wksend').open"
FOCUS = "(a => a.id || ((a.dataset.act || '') + ':' + (a.dataset.q || '') + ':' + a.textContent.trim()))(document.activeElement)"
VIS = "s => (e => !!e && e.getClientRects().length > 0)(document.querySelector(s))"
FIG = "[...document.querySelectorAll('#sp-wkline .sp-wkfig')].map(f => f.querySelector('strong').textContent)"


def proposed(b):
    print("\n1. The plan as proposed")
    n0 = len(ERRORS)
    pg = fresh(b)
    check("the bar's button says Review and send", pg.evaluate("document.querySelector('#sp-wkcommit [data-act=wksend]').textContent"), "Review and send")
    review(pg)
    check("it opens the sheet and sends nothing: the plan still has its New job slot", [pg.evaluate(OPEN), pg.locator(SLOT).count()], [True, 1])
    check("the focus is on the title", [pg.evaluate(FOCUS), pg.evaluate("document.getElementById('sp-wksh').textContent")], ["sp-wksh", "Send to the floor"])
    check("the head: the title, and the plan's name on one line under it",
          [pg.evaluate("document.querySelector('#sp-wksend .sp-wksendname').textContent"),
           pg.evaluate("(e => Math.round(e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight)))(document.querySelector('#sp-wksend .sp-wksendname'))"),
           pg.evaluate("(h => h.getBoundingClientRect().bottom <= document.querySelector('#sp-wksend .sp-wksendname').getBoundingClientRect().top)(document.getElementById('sp-wksh'))")],
          ["Forward zone first", 1, True])
    s = pg.evaluate(SHEET)
    check("five groups, in order, with their counts", [(g[0], g[1]) for g in s],
          [("Now", "1 job"), ("At shift start", "4 jobs"), ("When ready", "2 jobs"), ("Robot scans", "2 asked for"), ("Questions", "3 open, none holds the plan up")])
    g = {x[0]: x[2] for x in s}
    check("Now: the job that goes to a handheld at once", g["Now"], ["Fri 06:00 Check 30 forward locations 1 driver"])
    check("At shift start: the hour, the name, who does it, in order of time", g["At shift start"],
          ["Fri 22:00 Check 110 back-aisle locations 2 drivers", "Sat 14:00 Set up receiving 1 driver", "Sat 22:00 Receive 18 trailers dock crew", "Sun 06:00 Put away inbound 2 drivers"])
    check("When ready: the names without their pallets, each with what it waits for", g["When ready"],
          ["Fri 14:00 Re-slot, wave 1 2 drivers Once the WMS confirms the forward checks", "Sat 06:00 Re-slot, wave 2 1 driver Once Friday's scan results are in, Sat 01:00"])
    check("Robot scans: when each starts and when its results come", g["Robot scans"],
          ["Fri 23:00 Forward pick first results 01:00", "Sat 23:00 Forward pick first, then the 110 checked results 01:00"])
    check("Questions: the short name, what leaving it open means, and Answer", g["Questions"],
          ["Wave 2: scan or a person? Left open: it waits for the scan Answer", "May a fresh scan clear a dispute? Left open: no, a person looks at each one Answer",
           "Sat 22:00: lend 2 drivers to the dock? Left open: the supervisor decides by 22:20 Answer"])
    check("the questions sit on the amber tint of a question", pg.evaluate("getComputedStyle(document.querySelector('#sp-wksend .sp-wksq')).backgroundColor") != "rgba(0, 0, 0, 0)", True)
    check("the foot: the small line, Cancel and Send to the floor", pg.evaluate("document.querySelector('#sp-wksend .sp-wksendacts').innerText.replace(/\\s+/g, ' ').trim()"),
          "Nothing reaches a handheld before its time. Cancel Send to the floor")
    text = pg.evaluate("document.getElementById('sp-wksend').innerText")
    check("gone: the long sentences and the line about Back and Next", [x in text for x in ("Back, Next", "Once sent, the clock", "nothing that waits is created early", "To handhelds")],
          [False, False, False, False])
    f = pg.evaluate(FIT)
    check("about 660 px wide; it fits 1440 by 900 without scrolling", [f["w"], f["scrolls"], f["top"] >= 0, f["bottom"] <= 900], [660, False, True, True])
    pg.click("#sp-wksend [data-act=wkcancel]")
    wait(pg, 300)
    check("Cancel: closed, nothing sent, the focus on Review and send", [pg.evaluate(OPEN), pg.locator(SLOT).count(), pg.evaluate(FOCUS)],
          [False, 1, "wksend::Review and send"])
    review(pg)
    pg.keyboard.press("Escape")
    wait(pg, 300)
    check("Escape is Cancel", [pg.evaluate(OPEN), pg.locator(SLOT).count(), pg.evaluate(FOCUS)], [False, 1, "wksend::Review and send"])
    check("no page errors", ERRORS[n0:], [])
    pg.context.close()


def answering(b, w=1440, h=900, reduced=True):
    label = f"{w} by {h}{'' if reduced else ', with motion'}"
    print(f"\n2. Answer in the sheet, {label}")
    n0 = len(ERRORS)
    pg = fresh(b, w, h, reduced)
    # the tiles the questions list shows for wave 2
    pg.click("#sp-wkqbtn")
    wait(pg, 300)
    pg.click("#sp-wkqlist [data-act=wkqopen][data-q=w2]")
    wait(pg, 300)
    listed = pg.evaluate("[...document.querySelectorAll('#sp-wkqlist .sp-wktile')].map(t => t.innerText.replace(/\\s+/g, ' ').trim())")
    pg.keyboard.press("Escape")
    wait(pg, 300)
    review(pg)
    pg.click("#sp-wksend [data-act=wksq][data-q=w2]")
    wait(pg, 350)
    tiles = pg.evaluate("[...document.querySelectorAll('#sp-wksend .sp-wktile')].map(t => t.innerText.replace(/\\s+/g, ' ').trim())")
    check(f"{label}: Answer unfolds that question's two tiles in place, the ones the questions list shows",
          [len(tiles), tiles == listed, pg.evaluate("document.querySelector('#sp-wksend [data-act=wksq][data-q=w2]').getAttribute('aria-expanded')"),
           pg.evaluate("!!document.querySelector('#sp-wksend [data-sk=\"q-w2\"] #sp-wksqb-w2 .sp-wktile')")], [2, True, "true", True])
    check(f"{label}: the focus stays on its Answer", pg.evaluate(FOCUS), "wksq:w2:Answer")
    before = pg.evaluate(FIG)[0]
    pg.click("#sp-wksend [data-act=wkans][data-q=w2][data-a=look]")
    wait(pg, 400)
    s = pg.evaluate(SHEET)
    g = {x[0]: x[2] for x in s}
    check(f"{label}: an answer works the plan out again and the sheet follows at once: the groups, the counts, the question gone",
          [[(x[0], x[1]) for x in s], g["At shift start"][0], g["When ready"][1], [q.split("?")[0] for q in g["Questions"]], pg.evaluate(OPEN)],
          [[("Now", "1 job"), ("At shift start", "5 jobs"), ("When ready", "2 jobs"), ("Robot scans", "2 asked for"), ("Questions", "2 open, neither holds the plan up")],
           "Fri 14:00 Look at wave 2 destinations 1 driver", "Fri 22:00 Re-slot, wave 2 1 driver Once the look is reported",
           ["May a fresh scan clear a dispute", "Sat 22:00: lend 2 drivers to the dock"], True])
    check(f"{label}: the plan behind it follows too: its driver hours and its questions", [before, pg.evaluate(FIG)[0], pg.evaluate("document.getElementById('sp-wkqbtn').textContent.replace(/\\s+/g, ' ').trim()")],
          ["31.1 h", "32.9 h", "2 questions for you"])
    check(f"{label}: the focus goes to the next question's Answer", pg.evaluate(FOCUS), "wksq:clear:Answer")
    pg.click("#sp-wksend [data-act=wksq][data-q=clear]")
    wait(pg, 350)
    pg.click("#sp-wksend [data-act=wkans][data-q=clear][data-a=yes]")
    wait(pg, 400)
    check(f"{label}: a yes to a fresh scan clearing a dispute: the rescan among the scans", pg.evaluate(SHEET)[3][2][0], "Fri 23:00 Forward pick first, then the 110 disputed results 01:00")
    check(f"{label}: then the last question's Answer", pg.evaluate(FOCUS), "wksq:dock:Answer")
    pg.keyboard.press("Enter")
    wait(pg, 350)
    pg.click("#sp-wksend [data-act=wkans][data-q=dock][data-a=lend]")
    wait(pg, 400)
    s = pg.evaluate(SHEET)
    check(f"{label}: no question open: the block is gone and the focus is on Send to the floor",
          [[x[0] for x in s], pg.evaluate(FOCUS), [x for x in s if x[0] == "At shift start"][0][2][-2]],
          [["Now", "At shift start", "When ready", "Robot scans"], "wksendgo::Send to the floor", "Sat 22:00 Receive 18 trailers dock crew and 2 lent drivers"])
    check(f"{label}: it still fits", pg.evaluate(FIT)["scrolls"], False)
    pg.keyboard.press("Enter")
    wait(pg, 500)
    check(f"{label}: sending does what it did: the sheet closes, the plan is sent, the remote's clock is on",
          [pg.evaluate(OPEN), pg.evaluate("document.getElementById('sp-wkmsg').innerText.trim()").startswith("Sent to the floor."), pg.evaluate("document.querySelector('#demo .dr-now').textContent")],
          [False, True, "Fri 09:00, sent"])
    pg.click("#sp-wkplan1")
    wait(pg, 300)
    check(f"{label}: the picker after sending says only Sent as and the plan's name", pg.evaluate("document.querySelector('#sp-wkplans .sp-wkplsent').textContent"), "Sent as Forward zone first.")
    check(f"{label}: no page errors", ERRORS[n0:], [])
    pg.context.close()


def hers(b):
    print("\n3. A plan of hers")
    n0 = len(ERRORS)
    pg = fresh(b)
    her_job(pg)
    remove(pg, "w2:0")
    remove(pg, "back:0")
    review(pg)
    s = pg.evaluate(SHEET)
    g = {x[0]: x[2] for x in s}
    check("the head names her plan and where it came from, on one line", [pg.evaluate("document.querySelector('#sp-wksend .sp-wksendname').textContent"),
          pg.evaluate("(e => Math.round(e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight)))(document.querySelector('#sp-wksend .sp-wksendname'))")],
          ["My plan, made from Forward zone first", 1])
    check("the groups and their counts, Left undone among them", [(x[0], x[1]) for x in s],
          [("Now", "1 job"), ("At shift start", "4 jobs"), ("When ready", "1 job"), ("Robot scans", "1 asked for"), ("Left undone", "by Monday"), ("Questions", "1 open, it does not hold the plan up")])
    check("her job in its place by time, with Placed by you where who does it goes", g["At shift start"],
          ["Sat 14:00 Set up receiving 1 driver", "Sat 14:00 Clear broken pallets in B-12 Placed by you", "Sat 22:00 Receive 18 trailers dock crew", "Sun 06:00 Put away inbound 2 drivers"])
    check("Placed by you carries her mark", pg.evaluate("!!document.querySelector('#sp-wksend [data-sk=\"j1:0\"] .sp-wksw .mark.m-hand')"), True)
    # Step 21: a line of moves says what it alone takes from Monday's saving; checks stay open at the audit
    check("Left undone: a line for each job she removed, its amount, its name and what that costs", g["Left undone"],
          ["14 moves Re-slot, wave 2 3.2 h less saved", "110 checks Back-aisle checks open at the audit"])
    check("it fits 1440 by 900", pg.evaluate(FIT)["scrolls"], False)
    pg.keyboard.press("Escape")
    wait(pg, 300)
    her_scan(pg)
    review(pg)
    g = {x[0]: x[2] for x in pg.evaluate(SHEET)}
    check("her scan with the robot scans, first by time, with Placed by you", g["Robot scans"][0], "Fri 18:00 Forward pick Placed by you")
    check("no page errors", ERRORS[n0:], [])
    pg.context.close()
    pg = fresh(b)
    remove(pg, "w2:0")
    remove(pg, "w1:0")
    figs = pg.evaluate(FIG)
    review(pg)
    g = {x[0]: x[2] for x in pg.evaluate(SHEET)}
    check("both waves out: each says its own share, and they add up to the 14 h the plan's figure lost", [figs[1], g["Left undone"]],
          ["0 h", ["48 moves Re-slot, wave 1 10.8 h less saved", "14 moves Re-slot, wave 2 3.2 h less saved"]])
    pg.context.close()
    print("\n   A proposed plan that leaves work out")
    pg = fresh(b)
    pg.click("#sp-wkplan1")
    wait(pg, 300)
    pg.click("#sp-wkplans tr.sp-wkplr[data-opt=C] .sp-wkplpick")
    wait(pg, 400)
    review(pg)
    g = {x[0]: x[2] for x in pg.evaluate(SHEET)}
    check("Re-slot and inbound: the back-aisle checks under Left undone", g.get("Left undone"), ["110 checks Back-aisle checks open at the audit"])
    pg.context.close()


def scrolling(b):
    print("\n4. A sheet that has to scroll")
    pg = fresh(b, 1280, 600)
    review(pg)
    f = pg.evaluate(FIT)
    body = pg.evaluate("(b => {b.scrollTop = b.scrollHeight; return b.scrollTop > 0})(document.querySelector('#sp-wksend .sp-wksendbody'))")
    check("in a window 600 px high it scrolls and stays inside the window", [f["scrolls"], f["top"] >= 0, f["bottom"] <= 600, body], [True, True, True, True])
    check("the head and the foot stay while the groups scroll", [pg.evaluate(VIS, "#sp-wksh"), pg.evaluate(
        "(d => {const h = d.querySelector('.sp-wkshead').getBoundingClientRect(), a = d.querySelector('.sp-wksendacts').getBoundingClientRect(), r = d.getBoundingClientRect(); return h.top >= r.top && a.bottom <= r.bottom + 1})(document.getElementById('sp-wksend'))")],
          [True, True])
    pg.context.close()
    # Step 21: at 1280 by 720 the tiles come into view once they have unfolded
    for reduced in (False, True):
        pg = fresh(b, 1280, 720, reduced)
        review(pg)
        pg.click("#sp-wksend [data-act=wksq][data-q=clear]")
        wait(pg, 500)
        check("1280 by 720" + ("" if reduced else ", with motion") + ": after Answer the two tiles are in view above the foot, the focus on Answer",
              pg.evaluate("""() => {const d = document.getElementById('sp-wksend'), t = document.getElementById('sp-wksqb-clear').getBoundingClientRect(),
                 h = d.querySelector('.sp-wkshead').getBoundingClientRect(), f = d.querySelector('.sp-wksendacts').getBoundingClientRect();
                 return [t.top >= h.bottom - 1, t.bottom <= f.top + 1, document.activeElement.dataset.q]}"""), [True, True, "clear"])
        pg.context.close()


def demo_controls(b):
    print("\n5. The last demo controls")
    n0 = len(ERRORS)
    pg = fresh(b, weekend=False)
    for case in ("parcel", "route", "scale"):
        pg.select_option("#sp-scenario", case)
        wait(pg, 300)
        for view in ("plan", "overview", "map"):
            pg.click(f".sp-pills [data-act={view}]")
            wait(pg, 350)
            page = pg.evaluate("[...document.querySelectorAll('#sp-app button, #sp-app input')].filter(e => e.getClientRects().length && (/^(Play shift|Pause|Now|Back to now.*)$/.test(e.textContent.trim()) || e.type === 'range')).length")
            remote = pg.evaluate("document.getElementById('demo').dataset.time || ''")
            check(f"{case}, {view}: no clock on the page; in the demo remote, the {'map' if view == 'map' else 'shift'}'s time", [page, remote, pg.evaluate(VIS, "#sp-mapSlider" if view == "map" else "#sp-time")],
                  [0, "map" if view == "map" else "plan", True])
    pg.click(".sp-pills [data-act=plan]")
    wait(pg, 300)
    check("the remote: the shift's time, Play shift and Now", [pg.evaluate("document.querySelector('#demo-time .dr-now').textContent"),
          pg.evaluate("[...document.querySelectorAll('#demo-time button')].map(x => x.textContent)")], ["14:12, shift time", ["Play shift", "Now"]])
    pg.fill("#sp-time", "800")
    pg.dispatch_event("#sp-time", "input")
    wait(pg, 200)
    check("its slider moves the page's time", [pg.evaluate("document.getElementById('sp-clock').textContent"), pg.evaluate("document.querySelector('#demo-time .dr-now').textContent")],
          ["13:20", "13:20, shift time"])
    pg.click("#demo [data-act=now]")
    wait(pg, 200)
    check("Now goes back to the case's time", pg.evaluate("document.getElementById('sp-clock').textContent"), "14:12")
    pg.click("#sp-play")
    pg.wait_for_timeout(700)
    playing = [pg.evaluate("document.getElementById('sp-play').textContent"), pg.evaluate("document.getElementById('sp-clock').textContent") != "14:12"]
    pg.click("#sp-play")
    check("Play shift plays the shift and pauses it", [*playing, pg.evaluate("document.getElementById('sp-play').textContent")], ["Pause", True, "Play shift"])
    pg.select_option("#sp-scenario", "route")
    wait(pg, 300)
    pg.click(".sp-pills [data-act=map]")
    wait(pg, 350)
    check("the map's time in the remote: the time, Back to now, the events", [pg.evaluate("document.querySelector('#demo-map .dr-now').textContent"),
          pg.evaluate("document.querySelector('#demo-map [data-act=mapNow]').textContent"), pg.evaluate("document.getElementById('sp-mapjump').options[0].textContent")],
          ["13:30, map time", "Back to now, 13:30", "All 10 events"])
    check("the route the map shows is chosen in the map's bar", pg.evaluate(VIS, ".sp-bar #sp-mapRoute"), True)
    pg.fill("#sp-mapSlider", "880")
    pg.dispatch_event("#sp-mapSlider", "input")
    wait(pg, 300)
    check("the map at another time says so", [pg.evaluate("document.querySelector('#demo-map .dr-now').textContent"), pg.evaluate("document.querySelector('.sp-mapnote').textContent")],
          ["14:40, map time", "Preview of 14:40. *Past its deadline if still open. Schematic layout. Aisle positions are illustrative."])
    first = pg.evaluate("document.getElementById('sp-mapjump').options[1].textContent")
    pg.select_option("#sp-mapjump", index=1)
    wait(pg, 300)
    check("an event from the list: the map goes to its time and picks it", [pg.evaluate("document.querySelector('#demo-map .dr-now').textContent"), pg.evaluate("!!document.querySelector('.sp-mapfloor .sp-picked')")],
          [first.split(", ")[0] + ", map time", True])
    pg.click("#demo [data-act=mapNow]")
    wait(pg, 300)
    check("Back to now", [pg.evaluate("document.querySelector('#demo-map .dr-now').textContent"), pg.evaluate("document.querySelector('.sp-mapnote').textContent")],
          ["13:30, map time", "Schematic layout. Aisle positions are illustrative."])
    check("no page errors", ERRORS[n0:], [])
    pg.context.close()
    print("\n   The driver's handheld")
    n0 = len(ERRORS)
    pg = fresh(b)
    review(pg)
    pg.click("#sp-wksend [data-act=wksendgo]")
    wait(pg)
    pg.click("#demo [data-act=wknext]")
    wait(pg)
    pg.evaluate("document.querySelector('.sp-wklive [data-act=wkho]').click()")
    wait(pg, 300)
    pg.click(".sp-wklive .sp-wkwho .hh [data-hh=not]")
    wait(pg, 400)
    check("I could not do this: the sentence, no Go to Sat 22:00, the focus on the sentence",
          [pg.evaluate("document.querySelector('.sp-wklive .sp-wkwho .hh').innerText.replace(/\\s+/g, ' ').trim()"), pg.locator(".sp-wkwho .hh button").count(),
           pg.evaluate("document.activeElement.classList.contains('sp-wknotp')")],
          ["Not part of this demo. The surprise plays on Saturday 22:00.", 0, True])
    check("no page errors", ERRORS[n0:], [])
    pg.context.close()
    # Step 21: the handheld page's demo control is in the remote, under On this page, while that page would have shown it
    print("\n   On this page")
    n0 = len(ERRORS)
    ctx = b.new_context(viewport={"width": 1440, "height": 900}, reduced_motion="reduce")
    pg = ctx.new_page()
    pg.on("pageerror", lambda e: ERRORS.append(str(e)))
    pg.goto(PAGE.as_uri())
    pg.wait_for_timeout(300)
    on = "(d => !!d && !d.hidden && d.getClientRects().length > 0)(document.getElementById('demo-page'))"
    mine = "[...document.querySelectorAll('#app button')].filter(b => /Receiving books/.test(b.textContent)).length"
    pg.select_option("#scenario", "conflict")
    pg.wait_for_timeout(200)
    shown = [pg.evaluate(on)]
    pg.click("text=Approve and assign")
    pg.wait_for_timeout(300)
    check("on the handheld page, once the task is sent: On this page in the remote with the button, and none on the page",
          [*shown, pg.evaluate("S.view"), pg.evaluate(on), pg.evaluate("document.getElementById('demo-page').innerText.replace(/\\s+/g, ' ').trim()"), pg.evaluate(mine)],
          [False, "floor", True, "On this page Receiving books in two pallets now Plays a booking that lands after the task has gone out.", 0])
    pg.click("#demo-page button")
    pg.wait_for_timeout(300)
    check("pressed: the handheld says what changed, and On this page goes as the page's note went", [pg.inner_text(".scr .cb"), pg.evaluate(on), pg.evaluate("document.activeElement.id")],
          ["2 stops changed since Sam sent this. Nothing was taken off your list.", False, "app"])
    pg.click(".nav button[data-v=follow]")
    pg.wait_for_timeout(200)
    check("on Tasks, nothing on this page in the remote; Run tonight's scan stays in its row", [pg.evaluate(on), pg.locator(".tracks li").first.locator("button").count()], [False, 1])
    check("no page errors", ERRORS[n0:], [])
    ctx.close()


def main():
    if not PAGE.exists():
        sys.exit("Run `python3 build.py` first.")
    with sync_playwright() as p:
        b = p.chromium.launch()
        proposed(b)
        answering(b)
        answering(b, 1280, 800)
        answering(b, 1440, 900, reduced=False)
        hers(b)
        scrolling(b)
        demo_controls(b)
        b.close()
    check("no page errors anywhere", ERRORS, [])
    print(f"\n{sum(results)} of {len(results)} checks passed")
    sys.exit(0 if all(results) else 1)


if __name__ == "__main__":
    main()
