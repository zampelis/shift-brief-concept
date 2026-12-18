#!/usr/bin/env python3
"""Step 22: the other three levels for the shift that is running, in the weekend case.

  python3 tests/test_levels.py

Run `python3 build.py` first. Needs Playwright with Chromium, like the other test files. The page is opened as a plain file, so
no port is used and this file can run beside any other. Exit code 0 means every check passed.

  1. the sums of part 2: the aisles add up to the plan, 62, 48, 14, 30 and 11, and F-03 seen from the side has its 10, 18 and 5
  2. the four levels on This shift: each one's head, figures, columns, cards, handover line and the line above the key
  3. a strip has as many shapes as its title says, and a strip's marks add up to its line
  4. a round trip through the levels leaves Site's words as they were
  5. the levels follow the plan: the forward checks removed and put back, the minutes of a check, the layers in the menu
  6. where a level is not drawn, its card; sending from a level returns to Site; Restart goes back to Site
  7. 1440 by 900 and 1280 by 800 with no sideways scroll; at 1440 by 900 every level fits without scrolling, the figures and the
     sheet in Site's place and height
  8. reduced motion: the levels change at once and nothing draws in; with motion they move, draw in and keep the focus
No page errors anywhere.
Step 31 (17 December): Site's rows keep room for the New job slot under them and the levels keep none, so in point 7 a level's
sheet is Site's height less that room, 45.2 px, read as laid out; everything else in point 7 is as it was.
"""
import pathlib, re, sys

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


def fresh(browser, w=1440, h=900, reduced=True):
    """The weekend case as it opens: the draft, This shift, Friday 09:00"""
    ctx = browser.new_context(viewport={"width": w, "height": h}, reduced_motion="reduce" if reduced else "no-preference")
    pg = ctx.new_page()
    pg.on("pageerror", lambda e: ERRORS.append(str(e)))
    pg.on("console", lambda m: ERRORS.append(m.text) if m.type == "error" else None)
    pg.goto(PAGE.as_uri())
    pg.wait_for_timeout(300)
    pg.reduced = reduced
    # Step 23: the Shift plan opens on the weekend, so nothing is chosen in the remote
    pg.click(".nav button[data-v=shiftplan]")
    pg.wait_for_timeout(250)
    wait(pg)
    return pg


def wait(pg, ms=400):
    pg.wait_for_timeout(ms if pg.reduced else ms + 900)


def level(pg, lv):
    pg.click(f"#sp-level [data-level={lv}]")
    wait(pg)


def remove(pg, key):
    loc = pg.locator(f'#sp-wkdiary [data-wk="{key}"]').first
    loc.click()
    wait(pg, 350)
    pg.click("#sp-wkdetail [data-act=wkremove]")
    wait(pg, 500)


def rng(pg, end):
    """The time control: "shift" for This shift, "deadline" for To the deadline, "today" for Today"""
    pg.click("#sp-wkrange")
    pg.click(f"#sp-wkrangepop [data-end={end}]")
    wait(pg, 600)


def put_back(pg, job):
    """Put it back, from the Left undone figure at Site"""
    pg.evaluate("scrollTo(0, 0)")
    pg.click("#sp-wkudoor1")
    wait(pg, 300)
    pg.click(f"#sp-wkulist [data-act=wkputback][data-id={job}]")
    wait(pg, 500)
    pg.keyboard.press("Escape")
    wait(pg, 300)


def undo(pg):
    pg.click("#sp-wkundo")
    wait(pg, 500)


def assume(pg, key, value):
    """An assumption of the plan, set in the plan picker's fields"""
    pg.evaluate("([k, v]) => {const f = document.querySelector('[data-wkv=' + k + ']'); f.value = v; f.dispatchEvent(new Event('change', {bubbles: true}))}", [key, str(value)])
    wait(pg, 300)


# What a level shows: the line above the title, the lead, the figures as [number, caption], the ages, the headers, the cells
READ = r"""() => {const T = e => (e ? e.innerText.replace(/\s+/g, ' ').trim() : ''), row = document.querySelector('#sp-wkdiary .sp-wkrow.sp-wklive');
  const vis = e => !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
  return {st: T(document.querySelector('#sp-wkst > span')), chip: vis(document.querySelector('#sp-wkst .sp-wkchip')) ? T(document.querySelector('#sp-wkst .sp-wkchip')) : null,
    title: T(document.querySelector('.sp-wktitle')), lead: T(document.querySelector('.sp-wkintro')),
    figs: [...document.querySelectorAll('#sp-wkline .sp-wkfig')].map(f => [T(f.querySelector('strong')), T(f.querySelector('.sp-wkcapl'))]),
    ages: T(document.querySelector('#sp-wkline .sp-wkages')), plan: !!document.querySelector('#sp-level #sp-wkplan1'),
    tops: [...document.querySelectorAll('#sp-wkdiary .sp-wktops > .pl-top')].map(t => [...t.children].map(T)),
    hand: T(row && row.querySelector('.sp-wkhotxt')),
    cells: row ? [...row.querySelectorAll(':scope > .sp-wkcell')].map(c => [...c.children].map(k => k.matches('.pl-task') ? [T(k.querySelector('b')), k.querySelectorAll('.sp-wkshp i').length, T(k.querySelector('.meta')), [...k.querySelectorAll(':scope > .mark')].map(T)] : T(k))) : [],
    note: T(document.querySelector('.sp-wkview > .sp-wkkey > .sp-wklvnote')), bar: T(document.querySelector('#sp-wkmsg'))}}"""
# Site's words: the head, the row of controls, the figures, the sheet, the key and the bar
SITE = r"""() => {const T = e => (e ? e.innerText.replace(/\s+/g, ' ').trim() : '');
  return [T(document.getElementById('sp-trail')), T(document.getElementById('sp-level')), T(document.getElementById('sp-wkline')), T(document.getElementById('sp-wkdiary')),
    T(document.querySelector('.sp-wkview > .sp-wkkey')), T(document.getElementById('sp-wkcommit'))]}"""
NUM = lambda s: int(re.match(r"\d+", s).group())


def sums(b):
    print("\n1. The sums of part 2")
    pg = fresh(b)
    level(pg, "area")
    r = pg.evaluate(READ)
    dest = sum(NUM(t[1]) for t in r["tops"][:4])
    chk = sum(NUM(t[2]) for t in r["tops"][:4])
    first = sum(NUM(c[0][2]) for c in r["cells"][:4] if c and c[0][2])
    check("Area: the aisles' destinations, locations to check and destinations checked first add up to the plan's 62, 30 and 11",
          [dest, chk, first, [t[0] for t in r["tops"]]], [62, 30, 11, ["F-01", "F-02", "F-03", "F-04", "People"]])
    level(pg, "site")
    rng(pg, "deadline")
    remove(pg, "w2:0")
    rng(pg, "shift")
    level(pg, "area")
    w1 = sum(NUM(t[1]) for t in pg.evaluate(READ)["tops"][:4])
    level(pg, "site")
    put_back(pg, "w2")
    rng(pg, "deadline")
    remove(pg, "w1:0")
    rng(pg, "shift")
    level(pg, "area")
    w2 = sum(NUM(t[1]) for t in pg.evaluate(READ)["tops"][:4])
    level(pg, "site")
    put_back(pg, "w1")
    check("Area: with wave 2 out the aisles hold wave 1's 48 destinations, with wave 1 out wave 2's 14", [w1, w2], [48, 14])
    level(pg, "aisle")
    g = pg.evaluate("[...document.querySelectorAll('.sp-wkagrid [role=img]')].map(c => c.getAttribute('aria-label'))")
    n = lambda w: [x for x in g if x.endswith(w)]
    check("Aisle: F-03 seen from the side has 24 bays and levels A to D, 10 to check, 18 destinations, 5 of them checked first",
          [len(g), len(n(", to check")) + len(n("checked first")), len(n(", re-slot destination")) + len(n("checked first")), len(n("checked first"))], [96, 10, 18, 5])
    check("Aisle: F-03-12-A is a destination and F-03-18-A is not, as on Saturday 22:04; each cell says its name",
          ["F-03-12-A, re-slot destination" in g, "F-03-18-A" in g, g[0], g[-1]], [True, True, "F-03-01-D", "F-03-24-A, re-slot destination"])
    pg.context.close()


def levels(b):
    print("\n2. The four levels on This shift")
    pg = fresh(b)
    n0 = len(ERRORS)
    site = pg.evaluate(READ)
    level(pg, "area")
    r = pg.evaluate(READ)
    check("Area: the place above the title with the Draft chip, the title as it is, the lead",
          [r["st"], r["chip"], r["title"], r["lead"]], ["North, Forward pick, Friday 09:00", "Draft", site["title"], "Forward pick: 30 locations to check in four aisles. The 11 re-slot destinations go first."])
    check("Area: the figures of this area's jobs, from the plan, and the ages as at Site",
          [r["figs"], r["ages"]], [[["1 job", "this shift, in 4 aisles"], ["1 of 25", "drivers off the WMS queue"], ["4 h", "driver hours on checks"]], site["ages"]])
    check("Area: F-01 to F-04 and People, each aisle with its two lines",
          r["tops"], [["F-01", "14 destinations for the re-slot", "6 locations to check"], ["F-02", "16 destinations for the re-slot", "9 locations to check"],
                      ["F-03", "18 destinations for the re-slot", "10 locations to check"], ["F-04", "14 destinations for the re-slot", "5 locations to check"], ["People", "25 drivers a shift, 12 at the weekend"]])
    check("Area: a card in each aisle with that aisle's share, a strip of planned shapes and its destinations first, no Placed by the system",
          [c[0] if c else None for c in r["cells"][:4]], [["Check 6 locations", 6, "2 destinations first", []], ["Check 9 locations", 9, "4 destinations first", []],
                                                       ["Check 10 locations", 10, "5 destinations first", []], ["Check 5 locations", 5, "", []]])
    check("Area: the handover line says where the checks start and goes on as at Site; the line above the key",
          [r["hand"], r["note"], r["cells"][4]], ["Starts: forward checks, in 4 aisles. Still waits: 2 jobs. Open: 3 questions.",
                                                  "One shape is one location, drawn in the state its work is in. Here all are planned.", ["1 of 25 off the WMS queue 24 stay"]])
    pg.click('#sp-wkdiary [data-wk="fwd:0"][data-wkat="F-03"]')
    wait(pg)
    check("Area: an aisle's card opens the job's own panel, the one Site opens, at the card that was pressed",
          pg.evaluate("[document.getElementById('sp-wkdetail').open, document.getElementById('sp-wkdh').innerText, document.querySelector('#sp-wkdiary .sp-wkchosen').dataset.wkat]"),
          [True, "Check 30 forward locations", "F-03"])
    pg.keyboard.press("Escape")
    wait(pg)
    level(pg, "aisle")
    r = pg.evaluate(READ)
    check("Aisle: the place, the lead and the figures; the hours are 10 times the minutes of a check",
          [r["st"], r["chip"], r["lead"], r["figs"]], ["North, Forward pick, F-03, Friday 09:00", "Draft", "F-03: 10 locations to check. The 5 re-slot destinations go first.",
                                                       [["10 locations", "to check this shift"], ["5 of 10", "are re-slot destinations"], ["1.3 h", "driver hours in this aisle"]]])
    w = pg.evaluate("[...document.querySelectorAll('#sp-wkdiary .sp-wktops > .pl-top')].map(t => Math.round(t.getBoundingClientRect().width))")
    check("Aisle: two columns, one part and three parts wide: F-03 with its two lines, and F-03 seen from the aisle",
          [r["tops"], round(w[1] / w[0])], [[["F-03", "18 destinations for the re-slot", "10 locations to check"], ["F-03, seen from the aisle", "24 bays across, 4 levels up. Each cell is one location."]], 3])
    check("Aisle: the card with its line and Placed by the system, then the driver and the hours; the grid's key",
          [r["cells"][0], pg.evaluate("document.querySelector('.sp-wkagkey').innerText.replace(/\\s+/g, ' ')")],
          [[["Check 10 locations", 0, "5 disputed destinations first", ["Placed by the system"]], "1 driver, about 1.3 h here"], "To check Re-slot destination Re-slot destination, checked first"])
    level(pg, "network")
    r = pg.evaluate(READ)
    check("Network: All sites with no chip and no Plan control, the lead, the figures and one line on the right",
          [r["st"], r["chip"], r["plan"], r["lead"], r["figs"], r["ages"]],
          ["All sites, Friday 09:00", None, False, "Five sites on this shift. Two are under way, and North has a draft that runs to Monday 06:00.",
           [["5 sites", "in view"], ["3 jobs", "this shift"], ["4 of 110", "drivers off their WMS queues"]], "Last scans 9 to 12 h old"])
    check("Network: the five sites with their size, North's lines from the plan, no People column",
          r["tops"], [["North 40,000 locations", "62 pallets to re-slot, 18 trailers", "140 locations to check"], ["Midlands 32,000 locations", "38 pallets to re-slot", "64 locations to check"],
                      ["South 28,000 locations", "12 trailers on Saturday", "22 locations to check"], ["West 36,000 locations", "Nothing waiting"], ["Scotland 21,000 locations", "9 trailers on Sunday", "41 locations to check"]])
    check("Network: the sites' cells, the people line under the jobs",
          r["cells"], [[["Check 30 forward locations", 30, "", ["Placed by the system"]], "1 of 25 off the WMS queue"],
                       [["Check 24 forward locations", 24, "", ["14 of 24 confirmed by the WMS"]], "1 of 22 off the WMS queue"], ["Nothing on this shift"], ["Nothing on this shift"],
                       [["Re-slot: 20 pallets", 20, "", ["6 of 20 confirmed by the WMS"]], "2 of 18 off the WMS queue"]])
    check("Network: the handover line, the bar's line and the two lines above the key",
          [r["hand"], r["bar"], r["note"]], ["Under way: 2 jobs at 2 sites. Starts: 1 job at North. Open: 3 questions at North.", "North: nothing has gone to the floor yet.",
                                             "One shape is one location, drawn in the state its work is in. Midlands, South, West and Scotland are fixed sample data. Only North comes from the plan."])
    pg.click("#sp-wkdiary .sp-wklvsite")
    wait(pg)
    check("Network: North's name goes to Site level, and the focus is on Site", [pg.evaluate("document.querySelector('#sp-level [aria-pressed=true]').dataset.level"),
          pg.evaluate("document.activeElement.dataset.level"), pg.evaluate(READ)["lead"]], ["site", "site", site["lead"]])
    check("the four levels: no page errors", ERRORS[n0:], [])
    pg.context.close()


def strips(b):
    print("\n3. Strips")
    pg = fresh(b)
    out = []
    for lv in ("area", "network"):
        level(pg, lv)
        out += pg.evaluate("""[...document.querySelectorAll('#sp-wkdiary .pl-task')].filter(c => c.querySelector('.sp-wkshp')).map(c => [c.querySelector('b').innerText,
          c.querySelectorAll('.sp-wkshp i').length, c.querySelector('.sp-wkshp').getAttribute('aria-label')])""")
    check("a strip has as many shapes as its title says", [(t, n) for t, n, _ in out if int(re.search(r"(\d+) (?:forward )?(?:locations|pallets)", t).group(1)) != n], [])
    check("a strip's name says what it holds", [x[2] for x in out if x[0].startswith(("Check 6", "Check 24", "Re-slot: 20"))],
          ["6 locations, all planned", "24 locations: 14 confirmed by the WMS, 4 reported, 6 assigned", "20 locations: 6 confirmed by the WMS, 2 reported, 12 assigned"])
    m = pg.evaluate("""[...document.querySelectorAll('.sp-wklvsample')].map(c => [[...c.querySelectorAll('.sp-wkshp > span')].map(s => s.className + ' ' + s.children.length),
       c.querySelector(':scope > .mark').className, c.querySelector(':scope > .mark').innerText])""")
    check("a strip's marks add up to its line: the confirmed come first, as many as the line says, and all of them its total",
          [[x[0], x[1], x[2]] for x in m], [[["m-match 14", "m-sent 4", "m-wait 6"], "mark m-match", "14 of 24 confirmed by the WMS"],
                                            [["m-match 6", "m-sent 2", "m-wait 12"], "mark m-match", "6 of 20 confirmed by the WMS"]])
    pg.context.close()


def round_trip(b):
    print("\n4. A round trip")
    pg = fresh(b)
    n0 = len(ERRORS)
    before = pg.evaluate(SITE)
    for lv in ("aisle", "area", "network", "area", "site", "network", "aisle", "site"):
        level(pg, lv)
    check("Site, Aisle, Area, Network and back: Site's words as they were, the bar's sentence too", pg.evaluate(SITE) == before, True)
    check("the round trip: no page errors", ERRORS[n0:], [])
    pg.context.close()


def follow(b):
    print("\n5. The levels follow the plan")
    pg = fresh(b)
    seen = {}
    for lv in ("area", "aisle", "network"):
        level(pg, lv)
        seen[lv] = pg.evaluate(READ)
    level(pg, "site")
    remove(pg, "fwd:0")
    got = {}
    for lv in ("area", "aisle", "network"):
        level(pg, lv)
        got[lv] = pg.evaluate(READ)
        if lv == "aisle":
            got["grid"] = pg.evaluate("[document.querySelectorAll('.sp-wkagrid .sp-wkagchk, .sp-wkagrid .sp-wkagfirst').length, document.querySelectorAll('.sp-wkagrid .sp-wkagdst').length]")
    check("forward checks removed: Area has no checks; the plan starts wave 1 on this shift into the locations the scan saw empty, 37 in all",
          [got["area"]["lead"], [c[0][:2] for c in got["area"]["cells"][:4]], got["area"]["figs"][2][1]],
          ["Forward pick: 37 pallets to re-slot in four aisles.", [["Re-slot, wave 1: 9 pallets", 9], ["Re-slot, wave 1: 8 pallets", 8], ["Re-slot, wave 1: 9 pallets", 9], ["Re-slot, wave 1: 11 pallets", 11]], "driver hours on re-slot"])
    check("forward checks removed: F-03 has nothing to check and 13 destinations, its 5 disputed ones waiting; North's card is wave 1's",
          [got["aisle"]["figs"][0], got["grid"], [c[0][0] for c in got["network"]["cells"][:1]]], [["9 pallets", "to re-slot this shift"], [0, 13], ["Re-slot, wave 1: 37 pallets"]])
    level(pg, "site")
    undo(pg)
    back = {}
    for lv in ("area", "aisle", "network"):
        level(pg, lv)
        back[lv] = pg.evaluate(READ)
    check("put back: every level as before, word for word, apart from the bar's sentence, which says what she did",
          [{**back[lv], "bar": ""} == {**seen[lv], "bar": ""} for lv in back], [True, True, True])
    assume(pg, "check", 12)
    hrs = {}
    for lv in ("site", "area", "aisle"):
        level(pg, lv)
        hrs[lv] = pg.evaluate(READ)["figs"][2][0]
    assume(pg, "check", 8)
    check("12 minutes a check: the hours change at every level, the aisle's 10 times 12 minutes", hrs, {"site": "6 h", "area": "6 h", "aisle": "2 h"})
    level(pg, "network")
    pg.click("#sp-cals [data-wkcal=disc]")
    wait(pg)
    off = pg.evaluate(READ)
    level(pg, "area")
    aoff = pg.evaluate(READ)
    pg.click("#sp-cals [data-wkcal=disc]")
    wait(pg)
    on = pg.evaluate(READ)
    check("the menu's layers: Discrepancies off hides the check jobs at every level, and on shows them again",
          [off["cells"][:2], aoff["cells"][:4], on["cells"][:4] == seen["area"]["cells"][:4]],
          [[["Nothing on this shift"], ["1 of 22 off the WMS queue"]], [[], [], [], []], True])
    pg.context.close()


def cards(b):
    print("\n6. Where a level is not drawn")
    pg = fresh(b)
    level(pg, "area")
    pg.click("#sp-wkrange")
    pg.click("#sp-wkrangepop [data-end=today]")
    wait(pg)
    c = pg.evaluate("""(() => {const g = document.getElementById('sp-wkghost'); return [!g.hidden, g.innerText.replace(/\\s+/g, ' ').trim(), !!g.querySelector('.sp-wkghostin'),
       document.querySelector('.sp-wkview').hidden]})()""")
    check("Area with Today: its card on the plain canvas, nothing behind it", c,
          [True, "Area view Drawn for the draft of the shift that is running. The rest of the plan is at Site level. Back to Site", False, True])
    pg.click("#sp-wkrange")
    pg.click("#sp-wkrangepop [data-end=shift]")
    wait(pg)
    check("This shift again: Area is drawn again", [pg.evaluate("document.getElementById('sp-wkghost').hidden"), pg.evaluate(READ)["tops"][0][0]], [True, "F-01"])
    pg.click("#sp-wkcommit [data-act=wksend]")
    wait(pg)
    pg.click("#sp-wksend [data-act=wksendgo]")
    wait(pg, 600)
    check("sending from Area returns to Site", [pg.evaluate("document.querySelector('#sp-level [aria-pressed=true]').dataset.level"), pg.evaluate(READ)["tops"][0][0]], ["site", "Forward pick"])
    level(pg, "network")
    check("after sending, Network shows its card", pg.evaluate("document.getElementById('sp-wkghost').innerText.replace(/\\s+/g, ' ').trim()"),
          "Network view Drawn for the draft of the shift that is running. The rest of the plan is at Site level. Back to Site")
    pg.click("#sp-wkghost [data-act=wkghostback]")
    wait(pg)
    check("Back to Site: Site, with the focus on Site", [pg.evaluate("document.getElementById('sp-wkghost').hidden"), pg.evaluate("document.activeElement.dataset.level")], [True, "site"])
    pg.context.close()
    pg = fresh(b)
    level(pg, "aisle")
    pg.evaluate("document.querySelector('#demo-restart').click()")
    wait(pg, 600)
    check("Restart from Aisle: back to Site", [pg.evaluate("document.querySelector('#sp-level [aria-pressed=true]').dataset.level"), pg.evaluate(READ)["tops"][0][0], pg.evaluate(READ)["lead"] != ""],
          ["site", "Forward pick", True])
    pg.context.close()


def sizes(b):
    print("\n7. Sizes")
    for (w, h) in ((1440, 900), (1280, 800)):
        pg = fresh(b, w, h)
        GEO = """(() => {const R = e => (r => [Math.round(r.top), Math.round(r.height)])(e.getBoundingClientRect()), k = document.querySelector('.sp-wkview > .sp-wkkey').getBoundingClientRect();
          return {side: document.scrollingElement.scrollWidth > innerWidth, title: R(document.querySelector('.sp-wktitle')), figs: R(document.getElementById('sp-wkline')),
            sheet: R(document.getElementById('sp-wkdiary')), keyEnd: Math.round(k.bottom), bar: Math.round(document.getElementById('sp-wkcommit').getBoundingClientRect().top)}})()"""
        # Step 31: the sheet's height as laid out, not rounded, for the restated check below
        SHEET = "document.getElementById('sp-wkdiary').getBoundingClientRect().height"
        site = pg.evaluate(GEO)
        site_h, lvh = pg.evaluate(SHEET), {}
        geo = {}
        for lv in ("aisle", "area", "network"):
            level(pg, lv)
            geo[lv] = pg.evaluate(GEO)
            lvh[lv] = pg.evaluate(SHEET)
        check(f"{w} by {h}: no sideways scroll at any level", [site["side"]] + [geo[lv]["side"] for lv in geo], [False] * 4)
        # Restated at step 31: Site's rows keep room under them for the New job slot, 45.2 px (the slot's 39.2 and 6 px more air
        # above the jobs); the levels keep none, as before, so a level's sheet is Site's height less that room, to a tenth of a px
        check(f"{w} by {h}: the title and the figures keep Site's place and height at every level; the sheet keeps Site's place, its height Site's less the slot's room, 45.2 px",
              [[geo[lv]["title"], geo[lv]["figs"], geo[lv]["sheet"][0], round(site_h - lvh[lv], 1)] for lv in geo], [[site["title"], site["figs"], site["sheet"][0], 45.2]] * 3)
        if w == 1440:
            check("1440 by 900: every level fits without scrolling, down to the key, above the bar", [g["keyEnd"] <= g["bar"] for g in [site, *geo.values()]], [True] * 4)
        pg.context.close()


def motion(b):
    print("\n8. Reduced motion, and motion")
    pg = fresh(b)
    pg.evaluate("window.__moves = 0; new MutationObserver(() => {if (document.documentElement.classList.contains('sp-wklvmove')) window.__moves++}).observe(document.documentElement, {attributes: true})")
    pg.click("#sp-level [data-level=area]")
    at_once = pg.evaluate("document.querySelector('#sp-wkdiary .sp-wktops > .pl-top').innerText.split('\\n')[0]")
    check("reduced motion: the level changes at once, with no movement, and nothing draws in",
          [at_once, pg.evaluate("window.__moves"), pg.evaluate("!!document.querySelector('.sp-wklvin')")], ["F-01", 0, False])
    pg.context.close()
    pg = fresh(b, reduced=False)
    n0 = len(ERRORS)
    pg.evaluate("window.__moves = 0; new MutationObserver(() => {if (document.documentElement.classList.contains('sp-wklvmove')) window.__moves++}).observe(document.documentElement, {attributes: true})")
    pg.click("#sp-level [data-level=network]")
    pg.wait_for_timeout(120)
    mid = pg.evaluate("[document.documentElement.classList.contains('sp-wklvmove'), !!document.querySelector('#sp-wkdiary .sp-wksheet.sp-wklvin')]")
    pg.wait_for_timeout(1300)
    check("with motion: the level moves, its strips draw in, and the focus stays on the button she pressed",
          [mid, pg.evaluate("document.documentElement.classList.contains('sp-wklvmove')"), pg.evaluate("document.activeElement.dataset.level")], [[True, True], False, "network"])
    for lv in ("site", "aisle", "area", "site"):
        pg.click(f"#sp-level [data-level={lv}]")
        pg.wait_for_timeout(1300)
    check("with motion: Site, Aisle, Area and Site again, no page errors", ERRORS[n0:], [])
    pg.context.close()


def main():
    if not PAGE.exists():
        sys.exit("Run `python3 build.py` first.")
    with sync_playwright() as p:
        b = p.chromium.launch()
        sums(b)
        levels(b)
        strips(b)
        round_trip(b)
        follow(b)
        cards(b)
        sizes(b)
        motion(b)
        b.close()
    check("no page errors anywhere", ERRORS, [])
    print(f"\n{sum(results)} of {len(results)} checks passed")
    sys.exit(0 if all(results) else 1)


if __name__ == "__main__":
    main()
