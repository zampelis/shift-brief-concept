#!/usr/bin/env python3
"""Step 31: the New job slot.

  python3 tests/test_slot.py

Run `python3 build.py` first. Needs Playwright with Chromium, like the other test files. The page is opened as a plain file, so
no port is used. Exit code 0 means every check passed. It follows points 1, 2, 5, 6 and 7 of the step's "How to know it is right":

  1. on the draft to Mon 06:00 with "By the hour" off, the pointer over each cell of forward pick, back aisles and dock in every
     shift that can take a job shows a slot there, also in the cells that hold a job, and in all three on Sun 22:00; it is 32 px
     high everywhere; none shows at rest, none is drawn in People or on Sun 14:00, the shift kept free
  2. moving the pointer over the whole schedule changes no row's height and moves nothing: the top and height of every row, the
     place of everything in the cells but the slots, and the height of the page are the same before, during and after
  5. the bar has no New job, on the draft and at every level, and nothing else in it moved or changed: its markup and the places
     of what is left in it are those of milestones/before-slot.html, but for its New job, at 1440 by 900 and 1280 by 800
  6. with the keyboard alone: Tab from the job of forward pick on Fri 06:00 reaches its cell's slot, which shows with the page's
     focus ring and is named with its place and shift; Enter opens the form there; Escape returns the focus to that slot
  7. after the plan is sent no slot is drawn, and every row has the height it had before sending
No page errors anywhere.
"""
import pathlib, sys

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGE = ROOT / "dist" / "shift-brief-concept.html"
BEFORE = ROOT / "milestones" / "before-slot.html"
results = []
ERRORS = []
LANES = {"2": "fwd", "3": "back", "4": "dock"}
SHIFTS = ["Fri 06:00", "Fri 14:00", "Fri 22:00", "Sat 06:00", "Sat 14:00", "Sat 22:00", "Sun 06:00", "Sun 14:00", "Sun 22:00"]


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


def fresh(browser, w=1440, h=900, reduced=True, page=PAGE):
    ctx = browser.new_context(viewport={"width": w, "height": h}, reduced_motion="reduce" if reduced else "no-preference")
    pg = ctx.new_page()
    pg.on("pageerror", lambda e: ERRORS.append(str(e)))
    pg.on("console", lambda m: ERRORS.append(m.text) if m.type == "error" else None)
    pg.goto(page.as_uri())
    pg.wait_for_timeout(300)
    pg.click(".nav button[data-v=shiftplan]")
    pg.wait_for_timeout(550)
    pg.reduced = reduced
    return pg


def wait(pg, ms=400):
    pg.wait_for_timeout(ms if pg.reduced else ms + 900)


def rng(pg, end):
    pg.evaluate("scrollTo(0, 0)")
    pg.click("#sp-wkrange")
    pg.click(f"#sp-wkrangepop [data-end={end}]")
    pg.wait_for_timeout(600)


def level(pg, lv):
    pg.evaluate("scrollTo(0, 0)")
    pg.click(f"#sp-level [data-level={lv}]")
    wait(pg, 700)


def send(pg):
    pg.evaluate("scrollTo(0, 0)")
    pg.click("#sp-wkcommit [data-act=wksend]")
    pg.wait_for_timeout(300)
    pg.click("#sp-wksend [data-act=wksendgo]")
    wait(pg, 600)


def remote_away(pg):
    """The demo remote floats over the lower right of the plan; D hides it, so the pointer reaches every cell"""
    pg.mouse.click(5, 450)
    pg.keyboard.press("d")
    pg.wait_for_timeout(250)


# The cells of the three places in a row drawn as cards: on a scan night the cells under the scans
CELL = """([i, col]) => [...document.querySelectorAll('#sp-wkdiary .sp-wkrow[data-shift="' + i + '"]:not(.sp-wkhrow) > .sp-wkcell:not(.sp-wkstrip)')]
  .find(c => c.style.gridColumn.split(' ')[0] === col) || null"""
# A point inside a cell, above what it holds and not on its slot, after bringing the cell to the middle of the window
AIM = """([i, col]) => {const c = (""" + CELL + """)([i, col]); if (!c) return null; c.scrollIntoView({block: 'center', behavior: 'instant'});
  const r = c.getBoundingClientRect(), x = r.left + r.width / 2, s = c.querySelector(':scope > .sp-wkslot');
  for (const y of [r.top + 7, r.top + r.height / 2, r.bottom - 6]) {const e = document.elementFromPoint(x, y); if (e && c.contains(e) && !(s && s.contains(e))) return {x, y}}
  return null}"""
# The slot of a cell: how it shows and its size, and whether the cell holds a job of the plan or of hers
SLOT = """([i, col]) => {const c = (""" + CELL + """)([i, col]); if (!c) return null; const s = c.querySelector(':scope > button.sp-wkslot');
  const job = !!c.querySelector(':scope > .pl-task:not(.sp-wknewcard)'); if (!s) return {slot: false, job};
  const r = s.getBoundingClientRect(), cs = getComputedStyle(s);
  return {slot: true, job, shown: cs.opacity === '1' && cs.visibility === 'visible', h: Math.round(r.height * 100) / 100, last: c.lastElementChild === s,
    lane: s.dataset.addlane, row: s.dataset.addrow, name: s.getAttribute('aria-label')}}"""
# Where everything stands, in the page's own coordinates: the rows, the cells, everything in the cells but the slots, the page
GEO = """() => {const R = e => {const r = e.getBoundingClientRect(); return [Math.round((r.left + scrollX) * 10) / 10, Math.round((r.top + scrollY) * 10) / 10,
  Math.round(r.width * 10) / 10, Math.round(r.height * 10) / 10].join(',')};
  return {rows: [...document.querySelectorAll('#sp-wkdiary .sp-wkrow:not([hidden])')].map(R),
    rest: [...document.querySelectorAll('#sp-wkdiary .sp-wkrow:not([hidden]) .sp-wkcell, #sp-wkdiary .sp-wkrow:not([hidden]) .sp-wkcell > :not(.sp-wkslot)')].map(R).join(';'),
    page: document.scrollingElement.scrollHeight}}"""


def points_1_2(b):
    print("\n== 1, 2: the draft to Mon 06:00, the pointer over every cell")
    pg = fresh(b)
    rng(pg, "deadline")
    remote_away(pg)
    pg.mouse.move(5, 450)
    pg.evaluate("scrollTo(0, 0)")
    pg.wait_for_timeout(150)
    g0 = pg.evaluate(GEO)
    rest = pg.evaluate("[...document.querySelectorAll('#sp-wkdiary .sp-wkslot')].map(s => getComputedStyle(s).opacity)")
    check("1. at rest no slot shows", [len(rest) > 0, sorted(set(rest))], [True, ["0"]])
    check("1. none is drawn in People, nor on Sun 14:00, the shift kept free",
          pg.evaluate("[document.querySelectorAll('#sp-wkdiary .sp-wkcell[style*=\"grid-column:5\"] .sp-wkslot').length, document.querySelectorAll('#sp-wkdiary .sp-wkrow[data-shift=\"7\"] .sp-wkslot').length]"), [0, 0])
    moved, heights, with_job, names = [], set(), [0, 0], []
    for i in [0, 1, 2, 3, 4, 5, 6, 8]:
        got = []
        for col in ("2", "3", "4"):
            q = pg.evaluate(AIM, [i, col])
            pg.mouse.move(5, 450)
            pg.wait_for_timeout(60)
            ga = pg.evaluate(GEO)
            if not q:
                got.append("no point in the cell")
                continue
            pg.mouse.move(q["x"], q["y"])
            pg.wait_for_timeout(80)
            s = pg.evaluate(SLOT, [i, col])
            gb = pg.evaluate(GEO)
            if ga != gb or ga != g0:
                moved.append(f"{SHIFTS[i]} {LANES[col]}")
            if not s or not s["slot"]:
                got.append("no slot")
                continue
            heights.add(s["h"])
            names.append(s["name"])
            if s["job"]:
                with_job[0] += 1
                with_job[1] += 1 if s["shown"] else 0
            got.append(s["shown"] and s["last"] and s["lane"] == LANES[col] and s["row"] == str(i))
        check(f"1. {SHIFTS[i]}: under the pointer each of the three cells shows its slot, under the last thing in the cell", got, [True, True, True])
    check("1. the slots show also in the cells that hold a job", [with_job[0] > 0, with_job[1] == with_job[0]], [True, True])
    check("1. a slot is 32 px high everywhere", sorted(heights), [32])
    check("1. each is named with its place and shift", [names[0], names[-1], len(set(names)) == len(names) == 24],
          ["New job, Forward pick, Fri 06:00", "New job, Dock, Sun 22:00", True])
    pg.mouse.move(5, 450)
    pg.evaluate("scrollTo(0, 0)")
    pg.wait_for_timeout(150)
    g1 = pg.evaluate(GEO)
    check("2. with the pointer over each cell and away again, no row's top or height, nothing in a cell and not the page's height moved", moved, [])
    check("2. after: every row, everything in the cells and the page's height as before", [g1["rows"] == g0["rows"], g1["rest"] == g0["rest"], g1["page"] == g0["page"]], [True, True, True])
    fade = pg.evaluate("(s => [getComputedStyle(s).transitionProperty, getComputedStyle(s).transitionDuration])(document.querySelector('#sp-wkdiary .sp-wkslot'))")
    check("1. under reduced motion it shows at once", fade[1], "0s")
    pg.context.close()
    pg = fresh(b, reduced=False)
    fade = pg.evaluate("(s => [getComputedStyle(s).transitionProperty, getComputedStyle(s).transitionDuration])(document.querySelector('#sp-wkdiary .sp-wkslot'))")
    check("1. with motion it fades in and out in 120 ms", fade, ["opacity", "0.12s"])
    pg.context.close()


# The bar: its markup without New job, and where what is left in it stands
BAR = """() => {const b = document.getElementById('sp-wkcommit'), c = b.cloneNode(true); c.querySelectorAll('[data-act=wknew]').forEach(e => e.remove());
  const R = e => e ? (r => [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)].join(','))(e.getBoundingClientRect()) : null;
  return {html: c.innerHTML, cls: b.className, box: R(b), parts: [...b.querySelectorAll('#sp-wkmsg, button:not([data-act=wknew])')].map(e => (e.id || e.dataset.act) + ' ' + R(e)),
    newjob: b.querySelectorAll('[data-act=wknew]').length + (b.innerText.includes('New job') ? 1 : 0)}}"""


def point_5(b):
    print("\n== 5: the bar")
    for (w, h) in ((1440, 900), (1280, 800)):
        old, pg = fresh(b, w, h, page=BEFORE), fresh(b, w, h)
        seen = []
        for lv in ("site", "aisle", "area", "network", "site"):
            if lv != "site" or seen:
                level(old, lv)
                level(pg, lv)
            a, n = old.evaluate(BAR), pg.evaluate(BAR)
            seen.append(lv)
            check(f"5. {w} by {h}, {lv}: no New job in the bar", n["newjob"], 0)
            check(f"5. {w} by {h}, {lv}: the rest of the bar is before-slot.html's, its markup and where each part stands",
                  [n["html"] == a["html"], n["cls"] == a["cls"], n["box"] == a["box"], n["parts"] == a["parts"]], [True, True, True, True])
        rng(old, "deadline")
        rng(pg, "deadline")
        a, n = old.evaluate(BAR), pg.evaluate(BAR)
        check(f"5. {w} by {h}, to Mon 06:00: no New job, and the rest of the bar as before",
              [n["newjob"], n["html"] == a["html"], n["box"] == a["box"], n["parts"] == a["parts"]], [0, True, True, True])
        old.context.close()
        pg.context.close()


FOCUSED = """() => {const a = document.activeElement, cs = getComputedStyle(a), p = document.createElement('i'); p.style.color = 'var(--focus-ring)';
  document.body.appendChild(p); const ring = getComputedStyle(p).color; p.remove();
  return {slot: a.matches('button.sp-wkslot') ? a.dataset.addlane + ':' + a.dataset.addrow : (a.dataset.wk || a.id || a.tagName), shown: cs.opacity,
    ring: [cs.outlineStyle, cs.outlineWidth, cs.outlineColor === ring]}}"""


def point_6(b):
    print("\n== 6: the keyboard alone")
    pg = fresh(b)
    pg.focus('#sp-wkdiary [data-wk="fwd:0"]')
    pg.keyboard.press("Tab")
    pg.wait_for_timeout(150)
    f = pg.evaluate(FOCUSED)
    check("6. Tab from the job of forward pick on Fri 06:00 reaches the slot of its cell", f["slot"], "fwd:0")
    check("6. the slot shows, with the page's focus ring", [f["shown"], f["ring"]], ["1", ["solid", "2px", True]])
    check("6. a screen reader hears its place and shift", pg.get_by_role("button", name="New job, Forward pick, Fri 06:00", exact=True).count(), 1)
    pg.keyboard.press("Shift+Tab")
    check("6. Shift and Tab goes back to the job", pg.evaluate("document.activeElement.dataset.wk"), "fwd:0")
    pg.keyboard.press("Tab")
    pg.keyboard.press("Enter")
    wait(pg, 700)
    check("6. Enter opens the New job form for forward pick and Fri 06:00, with the cursor in Name",
          pg.evaluate("[document.getElementById('sp-wkdetail').open, document.getElementById('sp-wkdh').textContent, document.getElementById('sp-wkf-lane').value, document.getElementById('sp-wkf-shift').value, document.activeElement.id]"),
          [True, "New job", "fwd", "0", "sp-wkf-name"])
    check("6. its card stands in the slot's place, and that cell shows no slot",
          pg.evaluate("(c => c && [c.parentNode.style.gridColumn, c.closest('.sp-wkrow').dataset.shift, !c.parentNode.querySelector('.sp-wkslot'), c === c.parentNode.lastElementChild])(document.querySelector('#sp-wkdiary [data-wk=\"new\"]'))"),
          ["2", "0", True, True])
    pg.keyboard.press("Escape")
    wait(pg, 500)
    f = pg.evaluate(FOCUSED)
    check("6. Escape: the card goes, and the focus is back on that slot, shown with the focus ring",
          [pg.locator('#sp-wkdiary [data-wk="new"]').count(), f["slot"], f["shown"], f["ring"]], [0, "fwd:0", "1", ["solid", "2px", True]])
    pg.context.close()


HEIGHTS = "() => [...document.querySelectorAll('#sp-wkdiary .sp-wkrow')].map(r => r.dataset.shift + ':' + (r.hidden ? 'hidden' : Math.round(r.getBoundingClientRect().height * 10) / 10))"


def point_7(b):
    print("\n== 7: sent")
    for (w, h) in ((1440, 900), (1280, 800)):
        pg = fresh(b, w, h)
        rng(pg, "deadline")
        before = pg.evaluate(HEIGHTS)
        n0 = pg.locator("#sp-wkdiary .sp-wkslot").count()
        send(pg)
        if pg.evaluate("[...document.querySelectorAll('#sp-wkdiary .sp-wkrow')].some(r => r.hidden)"):
            rng(pg, "deadline")
        after = pg.evaluate(HEIGHTS)
        check(f"7. {w} by {h}: before sending 24 slots are drawn; after sending none", [n0, pg.locator("#sp-wkdiary .sp-wkslot").count()], [24, 0])
        check(f"7. {w} by {h}: every row has the height it had before sending", after, before)
        pg.context.close()


def main():
    if not PAGE.exists():
        sys.exit("Run `python3 build.py` first.")
    with sync_playwright() as p:
        b = p.chromium.launch()
        points_1_2(b)
        point_5(b)
        point_6(b)
        point_7(b)
        b.close()
    check("no page errors anywhere", ERRORS, [])
    print(f"\n{sum(results)} of {len(results)} checks passed")
    sys.exit(0 if all(results) else 1)


if __name__ == "__main__":
    main()
