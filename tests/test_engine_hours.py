#!/usr/bin/env python3
"""Step 32: the plan keeps its hours.

  python3 tests/test_engine_hours.py            every part
  python3 tests/test_engine_hours.py same two   only the parts named

Run `python3 build.py` first. Needs Playwright with Chromium, like the other test files. The page is opened as a plain file, so
no port is used. Exit code 0 means every check passed. It follows the points of "How to know it is right":

  1. nothing opened has changed: the four proposed plans in the draft, and the default plan sent with no answers at each of
     the 15 named moments, with "By the hour" off and on, have the body markup of milestones/before-engine.html, after every
     .sp-wkaddbox and .sp-wkslot is taken out of both sides (step 31 changes exactly those)
     At the join the marks of step 29 (.sp-wkalms) are taken out of both sides too: they were made smaller in a second pass after
     this step's before file was saved, and tests/test_alive.py checks them
     Also at the join: the bar's New job, which step 31 removes, and the slim line's state after a jump (sp-wkgone on the clock
     line, inert on its bar), which follows the scroll and so the taller rows of step 31, are taken out of both sides, and so is the class sp-wkroom,
     the old box's state under the pointer, which step 31 no longer sets; and the open popover's own place on the
     screen (its style attribute), since step 31 gives a row's cells 6 px more at the top and the popover follows its job
  2. two scans of hers in forward pick on Fri 06:00, at 09:00 and 10:00, added by pressing an empty hour of the grid: the check
     has 2 drivers, runs 11:00 to 13:00, says "Starts 11:00, after the scan." and "2 drivers, to end by the handover.", no
     conflict; its hours line reads "11:00 to 13:00, 2 drivers", whole on screen, and its popover gives the reasons; the handover says 2 of 25 off the WMS queue; wave 1 is on Fri 14:00 and starts at 14:00; driver hours unchanged;
     the bar names what the plan did
  3. three scans: 2 drivers, 12:00 to 14:00, no conflict
  4. four scans: the check on Fri 14:00 whole, no job of the plan in forward pick on Fri 06:00, the waves have followed; the
     form's "What it changes" before the fourth is added lists the check going on, equal to the page after "Add to the plan"
  5. delete the fourth scan: the plan is the plan of point 3 again; Undo: the plan of point 4 again
  6. a truck job as before: her scan in forward pick on Fri 14:00 from 18:00 (By the hour off): wave 1 keeps 2 drivers
  7. by the hour off: the same two scans give the same plan as point 2
  8. a block she placed by hand where her scans leave too few hours takes the drivers it needs and stays on her shift
  9. over a spread of states (the four plans, one to three scans of hers in each lane on Fri 06:00, 14:00 and 22:00) no part
     the plan placed by itself runs past a handover, and the parts and what is left add up to each job (a hooked copy)
 10. her own job in back aisles, 3 drivers, from 09:00, 2 hours each, added by pressing 09:00 in back aisles: the check
     starts at 11:00 with 2 drivers, ends at 13:00, says "Starts 11:00, when drivers are free." (its hours line "11:00 to
     13:00, 2 drivers" whole on screen, its popover with the reasons); the load of Fri 06:00 is 3
     and nothing says the plan is over its limit
 11. the same job from 12:00: the check has 2 drivers from 09:00 to 11:00
 12. her job of point 10 dragged from 09:00 down to 12:00: at every quarter hour seen on the way no job of the plan runs past
     the handover and at no hour are more than 3 drivers held; let go, the bar names the consequence with Undo; Undo gives
     back the plan from before the drag, character for character
 13. Escape in the middle of that drag puts everything back, the plan's jobs included
 14. the same job added with By the hour off has no set start: the plan the build before this step gives, the check on
     Fri 14:00, the body markup of milestones/before-engine.html in that state
 15. in the states of points 10 and 11 the People lane, the handover and "What it changes" give the same drivers off the WMS
     queue for Fri 06:00, the most held at one time
 17. points 2 to 4, 10 and 12 again under reduced motion; at 1280 by 800 nothing in the grid overlaps or is cut off in the states
     of points 2 and 10; no page error and no console error anywhere
"""
import pathlib, sys, tempfile

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGE = ROOT / "dist" / "shift-brief-concept.html"
BEFORE = ROOT / "milestones" / "before-engine.html"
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


def fresh(browser, w=1440, h=900, reduced=False, page=PAGE):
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
    pg.wait_for_timeout(ms if pg.reduced else ms + 1000)


def hours(pg):
    pg.evaluate("scrollTo(0, 0)")
    pg.click("#sp-wkhours")
    pg.wait_for_timeout(500 if pg.reduced else 2300)


def send(pg):
    pg.evaluate("scrollTo(0, 0)")
    pg.click("#sp-wkcommit [data-act=wksend]")
    pg.wait_for_timeout(300)
    pg.click("#sp-wksend [data-act=wksendgo]")
    wait(pg, 600)


def rng(pg, end):
    pg.evaluate("scrollTo(0, 0)")
    pg.click("#sp-wkrange")
    pg.click(f"#sp-wkrangepop [data-end={end}]")
    wait(pg, 600)


def choose_plan(pg, key):
    pg.evaluate("scrollTo(0, 0)")
    pg.click("#sp-wkplan1")
    pg.wait_for_timeout(300)
    pg.click(f'#sp-wkplans tr.sp-wkplr[data-opt="{key}"] .sp-wkplpick')
    wait(pg, 600)
    pg.keyboard.press("Escape")
    pg.wait_for_timeout(250)


# Restated for step 34: once its results are in, the line of Friday's forward scan says in amber that one move it saw has no
# booking, and a scan's band in the hours says the count on its line after "Results in". That line's ticks, its mark and its
# spoken label are taken out of both sides, and a band's words after "Results in" are cut from both; nothing else changed.
# The body as drawn, without its scripts and styles, and without the New job slot and box step 31 changes
MARKUP = """(() => {const c = document.body.cloneNode(true); c.querySelectorAll('script, style, .sp-wkaddbox, .sp-wkslot, .sp-wkalms, #sp-wkcommit [data-act=wknew]').forEach(e => e.remove()); c.querySelectorAll('.sp-wkroom').forEach(e => e.classList.remove('sp-wkroom')); c.querySelectorAll('#sp-wkdetail').forEach(e => e.removeAttribute('style')); c.querySelectorAll('[data-wk="scan:0:fwd"]').forEach(e => {e.removeAttribute('aria-label'); e.querySelectorAll('.sp-wkticks, .sp-wkscanw .mark').forEach(x => x.remove())}); c.querySelectorAll('.sp-wkhscan[data-wkalw^="Results in"]').forEach(e => e.setAttribute('data-wkalw', 'Results in')); const k = c.querySelector('#sp-wkclock'); if (k) {k.classList.remove('sp-wkgone'); const sb = k.querySelector('.sp-wkslimbar'); if (sb) sb.removeAttribute('inert')} return c.innerHTML})()"""
# The plan as the site manager reads it: the head, the figures and the plan, without the bar's sentence
PLANVIEW = """(() => [...document.querySelectorAll('#sp-trail, #sp-wkline, #sp-wkdiary')].map(e => {const c = e.cloneNode(true);
  c.querySelectorAll('.sp-wkaddbox, .sp-wkslot, .sp-wkalms').forEach(x => x.remove()); c.querySelectorAll('[data-wk="scan:0:fwd"]').forEach(e => {e.removeAttribute('aria-label'); e.querySelectorAll('.sp-wkticks, .sp-wkscanw .mark').forEach(x => x.remove())}); c.querySelectorAll('.sp-wkhscan[data-wkalw^="Results in"]').forEach(e => e.setAttribute('data-wkalw', 'Results in')); return c.innerHTML}).join('\\n'))()"""
AT = """([lane, t, fx]) => {const g = document.querySelector('.sp-wkhgrid'), l = g.querySelector('.sp-wkhlane[data-lane=' + lane + ']'), r = l.getBoundingClientRect(),
  hh = r.height / (+g.style.getPropertyValue('--wkhs') || 8), a = 6 + 8 * +g.dataset.shift; return {x: r.left + r.width * fx, y: r.top + (t - a) * hh, hh}}"""
BLOCK = """k => {const e = document.querySelector('.sp-wkhgrid .sp-wkhb[data-wk="' + k + '"]'); if (!e) return null;
  return [e.dataset.from, e.dataset.to, e.dataset.basis, e.dataset.fixed]}"""
WHY = "k => [...document.querySelectorAll('.sp-wkhgrid .sp-wkhb[data-wk=\"' + k + '\"] .sp-wkhwhy')].map(e => e.textContent)"
OVER = "document.querySelectorAll('.sp-wkhgrid .sp-wkhover, .sp-wkhgrid .sp-wkhend').length"
PPL = "[...document.querySelectorAll('.sp-wkhgrid .sp-wkhppl .sp-wkhp')].map(e => e.dataset.for + ' ' + e.textContent + ' ' + e.dataset.from + '-' + e.dataset.to).sort()"
MSG = "document.getElementById('sp-wkmsg').innerText.replace(/\\s+/g, ' ').trim()"
# A block's hours line, brought to the middle of the window: its words, and whether it is whole inside the block's shown lines and the window
HRS = """k => {const b = document.querySelector('.sp-wkhgrid .sp-wkhb[data-wk="' + k + '"]'); if (!b) return null; b.scrollIntoView({block: 'center'});
  const h = b.querySelector('.sp-wkhhrs'), r = h.getBoundingClientRect(), c = b.querySelector('.sp-wkhrest').getBoundingClientRect(), v = {left: 0, top: 0, right: innerWidth, bottom: innerHeight};
  const inside = (x, y) => x.left >= y.left - .5 && x.right <= y.right + .5 && x.top >= y.top - .5 && x.bottom <= y.bottom + .5;
  return [h.textContent, r.height > 0 && inside(r, c) && inside(r, v) && getComputedStyle(h).visibility !== 'hidden']}"""


def pop_line(pg, k):
    """The popover's hours line of a block in the hour grid, opened by a press on the block"""
    pg.click(f'.sp-wkhgrid .sp-wkhb[data-wk="{k}"]')
    wait(pg, 400)
    t = pg.evaluate("(e => e && e.textContent)(document.querySelector('#sp-wkdetail .sp-wkhpop'))")
    pg.keyboard.press("Escape")
    wait(pg, 300)
    return t
FIG = "[...document.querySelectorAll('#sp-wkline .sp-wkfig')].map(f => f.querySelector('strong').textContent)"
FREE = "(e => {let t = e.innerText; for (const x of e.querySelectorAll('.sp-sr')) t = t.replace(x.textContent.trim(), ''); return t.replace(/\\s+/g, ' ').trim()})(document.querySelector('#sp-wkline [data-wkline=free]'))"
HANDOVER = "i => (e => e && e.textContent.replace(/\\s+/g, ' ').trim())(document.querySelector('.sp-wkrow[data-shift=\"' + i + '\"] .sp-wkhotxt'))"
# The head's figure of drivers off the WMS queue for the shift in view (This shift)
HEADOFF = "(e => e && e.textContent)(document.querySelector('#sp-wkline [data-wkline=drivers] strong'))"
PEOPLE = "i => (e => e && [...e.querySelectorAll('strong, .meta')].map(x => x.textContent))(document.querySelector('.sp-wkrow[data-shift=\"' + i + '\"] .sp-wknote'))"
PREVIEW = """() => {const w = document.querySelector('#sp-wkdetail .sp-wkfwhat'); if (!w) return null;
  const T = l => {const c = l.cloneNode(true); c.querySelectorAll('.sp-sr').forEach(x => x.remove()); return [...c.children].map(x => x.textContent.trim()).join(' ').replace(/\\s+/g, ' ')};
  return [...w.querySelectorAll('.sp-wkuline')].map(T).concat([...w.querySelectorAll('.sp-wkfnote')].map(n => n.textContent))}"""
# Where each job of the plan is: its shift's start, from the card's row (any range), and its drivers from the plan's own words
SHIFT_OF = """k => (e => e ? e.closest('.sp-wkrow').querySelector('.pl-time').textContent.replace(/\\s+/g, ' ').trim() : null)(document.querySelector('#sp-wkdiary .sp-wkrow:not(.sp-wkhrow) [data-wk="' + k + '"], #sp-wkdiary .sp-wkhrow [data-wk="' + k + '"]'))"""


def point(pg, lane, t, fx=0.8):
    return pg.evaluate(AT, [lane, t, fx])


def press(pg, lane, t, fx=0.8):
    q = point(pg, lane, t, fx)
    if q["y"] < 200 or q["y"] > pg.viewport_size["height"] - 160:
        pg.evaluate("y => scrollBy(0, y - innerHeight / 2)", q["y"])
        pg.wait_for_timeout(300)
        q = point(pg, lane, t, fx)
    pg.mouse.move(q["x"], q["y"], steps=3)
    pg.wait_for_timeout(250)
    pg.mouse.click(q["x"], q["y"])
    wait(pg, 700)


def add(pg):
    pg.click("#sp-wkdetail [data-act=wknewadd]")
    wait(pg, 700)
    pg.mouse.move(5, 5)


def scan_at(pg, t, lane="fwd", keep_open=False):
    """Her robot scan by pressing an empty hour of the grid, By the hour on: the form opens at that hour, Robot scan keeps it"""
    press(pg, lane, t + 0.1)
    pg.click("#sp-wkdetail [data-act=wknkind][data-kind=scan]")
    wait(pg, 600)
    got = pg.evaluate("(s => s && s.options[s.selectedIndex].text)(document.getElementById('sp-wkf-from'))")
    if not keep_open:
        add(pg)
    return got


def new_form(pg, lane, row):
    """The New job form with By the hour off: the cell's own control when the page has one (step 31), else the bar's button"""
    pg.evaluate("scrollTo(0, 0)")
    slot = pg.locator(f'#sp-wkdiary button.sp-wkslot[data-addlane="{lane}"][data-addrow="{row}"]')
    if slot.count():
        slot.first.scroll_into_view_if_needed()
        slot.first.click()
    else:
        pg.click("#sp-wkcommit [data-act=wknew]")
    wait(pg, 700)


def field(pg, f, v):
    pg.select_option(f"#sp-wkf-{f}", str(v))
    wait(pg, 600)


def scan_form(pg, lane, row, frm, adding=True):
    new_form(pg, lane, row)
    pg.click("#sp-wkdetail [data-act=wknkind][data-kind=scan]")
    wait(pg, 600)
    field(pg, "lane", lane)
    field(pg, "shift", row)
    field(pg, "from", frm)
    if adding:
        add(pg)


def same_markup(a, b, settle=700):
    """The body markup of two pages, compared after they come to rest; read twice if the first read differs"""
    x, y = a.evaluate(MARKUP), b.evaluate(MARKUP)
    if x != y:
        a.wait_for_timeout(settle)
        x, y = a.evaluate(MARKUP), b.evaluate(MARKUP)
    if x != y:
        k = next((i for i in range(min(len(x), len(y))) if x[i] != y[i]), min(len(x), len(y)))
        print("        first difference at", k, "before:", repr(x[max(0, k - 120):k + 160]))
        print("                              now:   ", repr(y[max(0, k - 120):k + 160]))
    return x == y


def part_same(b):
    print("\n== 1: nothing opened has changed")
    for key, name in (("A", "Count first"), ("B", "Forward zone first"), ("C", ""), ("D", "")):
        old, pg = fresh(b, reduced=True, page=BEFORE), fresh(b, reduced=True)
        if key != "B":
            for p in (old, pg):
                choose_plan(p, key)
        shown = pg.evaluate("document.querySelector('#sp-wkplan1 .sp-wkplanv').textContent")
        check(f"1. plan {key} ({shown}) in the draft, By the hour off: the markup of before-engine.html, no hour grid",
              [same_markup(old, pg), pg.evaluate("document.querySelectorAll('.sp-wkhgrid').length")], [True, 0])
        for p in (old, pg):
            hours(p)
        check(f"1. plan {key} in the draft, By the hour on: the same, with the hour grid",
              [same_markup(old, pg), pg.evaluate("document.querySelectorAll('.sp-wkhgrid').length")], [True, 1])
        old.context.close()
        pg.context.close()
    old, pg = fresh(b, reduced=True, page=BEFORE), fresh(b, reduced=True)
    for p in (old, pg):
        send(p)
    moments = pg.evaluate("[...document.getElementById('sp-wkjump').options].filter(o => o.value !== '').map(o => [o.value, o.textContent])")
    check("1. the default plan sent with no answers has 15 named moments", len(moments), 15)
    for on in (False, True):
        if on:
            for p in (old, pg):
                p.select_option("#sp-wkjump", moments[0][0])
                wait(p, 700)
                hours(p)
        same, grids, times = [], [], []
        for v, label in moments:
            for p in (old, pg):
                p.select_option("#sp-wkjump", v)
                wait(p, 700)
            ok = same_markup(old, pg)
            same.append(ok)
            if pg.evaluate("document.querySelectorAll('.sp-wkhgrid').length"):
                grids.append(label.split(",")[0])
            times.append(pg.evaluate("document.querySelector('#sp-wkclock .sp-wktime').textContent") == label.split(",")[0])
            if not ok:
                print("        at", label, "By the hour", "on" if on else "off")
        # Mon 06:00 is the plan's end: no shift runs then, so no row is drawn by the hour
        check(f"1. the clock read each moment's time, and the hour grid was drawn {'at every moment but Mon 06:00, when no shift runs' if on else 'nowhere'}",
              [all(times), grids], [True, [m[1].split(",")[0] for m in moments if not m[1].startswith("Mon 06:00")] if on else []])
        check(f"1. sent, at each of the 15 moments, By the hour {'on' if on else 'off'}: the markup of before-engine.html", same, [True] * 15)
    old.context.close()
    pg.context.close()


def plan_figs(pg):
    """The plan's four figures, read at "To the deadline", then back to This shift"""
    rng(pg, "deadline")
    f = pg.evaluate(FIG)
    rng(pg, "shift")
    return f


def two_three_four(pg, tag):
    """Points 2 to 5 on one page, By the hour on, every scan added by pressing an empty hour of the grid"""
    fig0 = plan_figs(pg)
    hours(pg)
    check(f"{tag}2. the first scan's form opens at 09:00 from a press at 09:00 beside the check", scan_at(pg, 9), "09:00")
    check(f"{tag}2. one scan: the check from 10:00 to 14:00, 1 driver, 'Starts 10:00, after the scan.'", [pg.evaluate(BLOCK, "fwd:0")[:2], pg.evaluate(WHY, "fwd:0")],
          [["10", "14"], ["Starts 10:00, after the scan."]])
    check(f"{tag}2. the bar: the scan added, and the check starts later", pg.evaluate(MSG), "Robot scan added. This is your own plan now. Forward checks start at 10:00. Rename Undo")
    check(f"{tag}2. the second scan's form opens at 10:00", scan_at(pg, 10, keep_open=True), "10:00")
    check(f"{tag}2. its 'What it changes' says what its hour takes from the check, in the words used for a truck job", [n for n in pg.evaluate(PREVIEW) if " then. " in n],
          ["Forward checks are in forward pick then. They lose the hour and need 2 drivers now."])
    add(pg)
    check(f"{tag}2. two scans: the check runs 11:00 to 13:00", pg.evaluate(BLOCK, "fwd:0"), ["11", "13", "estimated", "false"])
    check(f"{tag}2. it says 'Starts 11:00, after the scan.' and '2 drivers, to end by the handover.'", pg.evaluate(WHY, "fwd:0"),
          ["Starts 11:00, after the scan.", "2 drivers, to end by the handover."])
    check(f"{tag}2. no conflict in the grid", pg.evaluate(OVER), 0)
    check(f"{tag}2. the people's lane: 2 drivers from 11:00 to 13:00", pg.evaluate(PPL), ["fwd:0 2 drivers 11-13"])
    check(f"{tag}2. the bar names what the plan did: the check takes 2 drivers", pg.evaluate(MSG), "Robot scan added. Forward checks take 2 drivers. Undo")
    check(f"{tag}2. the hours line says the drivers, whole and on screen at 1440 by 900", pg.evaluate(HRS, "fwd:0"), ["11:00 to 13:00, 2 drivers", True])
    check(f"{tag}2. the block's popover gives its reasons after its hours", pop_line(pg, "fwd:0"),
          "Estimated 11:00 to 13:00. Starts 11:00, after the scan. 2 drivers, to end by the handover.")
    check(f"{tag}2. 2 of 25 off the WMS queue, in the People lane and in the head's figure for the shift", [pg.evaluate(PEOPLE, 0)[:1], pg.evaluate(HEADOFF)], [["2 of 25 off the WMS queue"], "2 of 25"])
    s2 = pg.evaluate(PLANVIEW)
    rng(pg, "deadline")
    check(f"{tag}2. driver hours unchanged", [pg.evaluate(FIG)[0], fig0[0]], ["31.1 h", "31.1 h"])
    loc = pg.locator('#sp-wkdiary [data-wk="w1:0"]').first
    loc.scroll_into_view_if_needed()
    loc.click()
    wait(pg, 400)
    check(f"{tag}2. wave 1 is on Fri 14:00 and starts at 14:00", [pg.evaluate(SHIFT_OF, "w1:0"), pg.evaluate("(e => e && e.textContent)(document.querySelector('#sp-wkdetail .sp-wkhpop'))")],
          ["Fri 14:00", "Estimated 14:00 to 18:48"])
    pg.keyboard.press("Escape")
    pg.wait_for_timeout(300)
    rng(pg, "shift")
    # 3
    check(f"{tag}3. the third scan's form opens at 11:00", scan_at(pg, 11), "11:00")
    check(f"{tag}3. three scans: 2 drivers, 12:00 to 14:00, ending at the handover, no conflict",
          [pg.evaluate(BLOCK, "fwd:0")[:2], pg.evaluate(PPL), pg.evaluate(OVER)], [["12", "14"], ["fwd:0 2 drivers 12-14"], 0])
    check(f"{tag}3. the bar: the check starts at 12:00", pg.evaluate(MSG), "Robot scan added. Forward checks start at 12:00. Undo")
    s3 = pg.evaluate(PLANVIEW)
    rng(pg, "deadline")
    free3 = pg.evaluate(FREE)
    rng(pg, "shift")
    # 4: the form before the fourth is added, then the page after it
    check(f"{tag}4. the fourth scan's form opens at 12:00", scan_at(pg, 12, keep_open=True), "12:00")
    more = pg.locator("#sp-wkdetail [data-act=wknmore]")
    if more.count():
        more.click()
        wait(pg, 300)
    prev = pg.evaluate(PREVIEW)
    check(f"{tag}4. before it is added, 'What it changes' lists the check going on to Fri 14:00", prev and "Forward checks go on Fri 14:00, 8 h later" in prev, True)
    add(pg)
    check(f"{tag}4. four scans: no job of the plan in forward pick on Fri 06:00", pg.evaluate("[...document.querySelectorAll('.sp-wkhgrid .sp-wkhlane[data-lane=fwd] .sp-wkhb')].map(e => e.dataset.wk)"), [])
    check(f"{tag}4. the bar: the check goes on Fri 14:00", pg.evaluate(MSG), "Robot scan added. Forward checks go on Fri 14:00. Undo")
    s4 = pg.evaluate(PLANVIEW)
    rng(pg, "deadline")
    fig4 = pg.evaluate(FIG)
    where = [pg.evaluate(SHIFT_OF, k) for k in ("fwd:0", "w1:0", "w2:0", "back:0")]
    check(f"{tag}4. the check on Fri 14:00 whole, the waves followed to Fri 22:00, the back-aisle checks moved into Fri 06:00",
          [where, pg.evaluate("document.querySelectorAll('#sp-wkdiary [data-wk^=\"fwd:\"]').length")], [["Fri 14:00", "Fri 22:00", "Fri 22:00", "Fri 06:00"], 1])
    free4 = pg.evaluate(FREE)
    rng(pg, "shift")
    # the preview's lines for the figures and the jobs are what the page shows after "Add to the plan"
    moved = [l for l in prev if " go on " in l or " goes on " in l]
    check(f"{tag}4. the preview's moves are where the jobs went", moved, ["Forward checks go on Fri 14:00, 8 h later", "Wave 1 goes on Fri 22:00, 8 h later", "Wave 2 goes on Fri 22:00, 8 h later", "Back-aisle checks go on Fri 06:00, 16 h sooner"])
    check(f"{tag}4. the four figures after adding", fig4, ["31.1 h", "14 h", "62 of 62", "Nothing"])
    check(f"{tag}4. the preview's other lines: locations free 8 h later, 1 more off the WMS queue on Fri 06:00", [l for l in prev if " go on " not in l and " goes on " not in l],
          ["Locations free for inbound 8 h later", "Off the WMS queue, Fri 06:00 1 more"])
    check(f"{tag}4. and the page after adding says so: free by Sat 06:00 (was Fri 22:00), 3 of 25 on Fri 06:00", [free3, free4, pg.evaluate(PEOPLE, 0)[:1]],
          ["62 of 62 free for inbound, by Fri 22:00", "62 of 62 free for inbound, by Sat 06:00", ["3 of 25 off the WMS queue"]])
    return s2, s3, s4, prev, fig4


def part_two(b):
    print("\n== 2, 3, 4, 5: her scans in forward pick on Fri 06:00, by the hour")
    pg = fresh(b)
    s2, s3, s4, prev, fig4 = two_three_four(pg, "")
    print("        the preview of the fourth scan:", prev, "figures after:", fig4)
    # 5
    band = pg.locator('.sp-wkhgrid .sp-wkhscan[data-scan="ms:s4"]')
    band.click()
    wait(pg, 500)
    pg.click("#sp-wkdetail [data-act=wkmydel]")
    wait(pg, 700)
    check("5. the fourth scan deleted: the plan is the plan of point 3 again, character for character", pg.evaluate(PLANVIEW) == s3, True)
    check("5. the bar: deleted, and the check is back on Fri 06:00", pg.evaluate(MSG), "Robot scan deleted. Forward checks are back on Fri 06:00. Undo")
    pg.click("#sp-wkundo")
    wait(pg, 700)
    check("5. Undo: the plan of point 4 again, character for character", pg.evaluate(PLANVIEW) == s4, True)
    pg.context.close()


def part_truck(b):
    print("\n== 6, 7: a truck job as before; by the hour off")
    pg = fresh(b, reduced=True)
    rng(pg, "deadline")
    scan_form(pg, "fwd", 1, 18, adding=False)
    check("6. her scan in forward pick on Fri 14:00 from 18:00: wave 1 loses the hour and still needs 2 drivers", pg.evaluate(PREVIEW)[-1:],
          ["Wave 1 is in forward pick then. It loses the hour and still needs 2 drivers."])
    add(pg)
    check("6. added: wave 1 on Fri 14:00, 2 drivers, 2 of 25 on that shift", [pg.evaluate(SHIFT_OF, "w1:0"), pg.evaluate(PEOPLE, 1)[:1]], ["Fri 14:00", ["2 of 25 off the WMS queue"]])
    check("6. the bar is as before, with By the hour off", pg.evaluate(MSG), "Robot scan added. This is your own plan now. Rename Undo")
    pg.context.close()
    # 7: the two scans of point 2 with By the hour off
    on, off = fresh(b, reduced=True), fresh(b, reduced=True)
    hours(on)
    for t in (9, 10):
        scan_at(on, t)
    for t in (9, 10):
        scan_form(off, "fwd", 0, t)
    hours(off)
    rng(on, "deadline")
    rng(off, "deadline")
    read = """() => [[...document.querySelectorAll('#sp-wkdiary .sp-wkrow')].map(r => [r.dataset.shift, [...r.querySelectorAll('.pl-task[data-wk], .sp-wkhb[data-wk]')].map(e => e.dataset.wk).sort().join(' '),
      (e => e ? e.textContent : '')(r.querySelector('.sp-wknote strong'))]), [...document.querySelectorAll('#sp-wkline .sp-wkfig')].map(f => f.querySelector('strong').textContent)]"""
    check("7. By the hour off, the same two scans give the same plan as point 2: shifts, drivers and figures", off.evaluate(read) == on.evaluate(read), True)
    check("7. and the check's block is the same", [off.evaluate(BLOCK, "fwd:0"), off.evaluate(WHY, "fwd:0")], [on.evaluate(BLOCK, "fwd:0"), on.evaluate(WHY, "fwd:0")])
    on.context.close()
    off.context.close()


def part_hand(b):
    print("\n== 8: a block she placed by hand where her scans leave too few hours")
    pg = fresh(b, reduced=True)
    rng(pg, "deadline")
    for t in (9, 10, 11, 12):
        scan_form(pg, "fwd", 0, t)
    check("8. four scans: the plan puts the check on Fri 14:00", pg.evaluate(SHIFT_OF, "fwd:0"), "Fri 14:00")
    loc = pg.locator('#sp-wkdiary [data-wk="fwd:0"]').first
    loc.scroll_into_view_if_needed()
    loc.click()
    wait(pg, 400)
    pg.select_option("#sp-wkhand", "0")
    wait(pg, 700)
    pg.keyboard.press("Escape")
    wait(pg, 300)
    check("8. moved by hand to Fri 06:00, it stays on her shift", pg.evaluate(SHIFT_OF, "fwd:0"), "Fri 06:00")
    check("8. with the drivers it needs: 4 off the WMS queue, 1 over the limit, placed by you", pg.evaluate(PEOPLE, 0)[:3], ["4 of 25 off the WMS queue", "21 stay", "1 over the 3 a shift, placed by you"])
    rng(pg, "shift")
    hours(pg)
    check("8. by the hour it runs 13:00 to 14:00 with 4 drivers, ending at the handover",
          [pg.evaluate(BLOCK, "fwd:0")[:2], pg.evaluate(WHY, "fwd:0"), pg.evaluate(OVER)], [["13", "14"], ["Starts 13:00, after the scan.", "4 drivers, to end by the handover."], 0])
    pg.context.close()


SPREAD = """() => {const X = window.__x, WK_SH = [6, 14, 22, 30, 38, 46, 54, 62, 70], out = {states: 0, over: [], sums: [], errors: []};
  const froms = (lane, i) => {const a = Math.max(WK_SH[i], 9), b = WK_SH[i] + 8, o = [], d = [2, 5, 8].indexOf(i), s = 24 * d + 23;
    for (let h = a; h + 1 <= b; h++) {if (d >= 0 && (lane === 'fwd' ? h === s : h === s || h === s + 1)) continue; o.push(h)} return o};
  for (const o of ['A', 'B', 'C', 'D']) for (const lane of ['fwd', 'back']) for (const i of [0, 1, 2]) for (const k of [1, 2, 3]) for (const how of ['first', 'last', 'spread']) {
    const f = froms(lane, i), pick = how === 'first' ? f.slice(0, k) : how === 'last' ? f.slice(-k) : f.filter((x, j) => j % 2 === 0).slice(0, k);
    const add = pick.map((h, j) => ({id: 's' + (j + 1), kind: 'scan', lane, i, from: h}));
    const W = {...X.wk, opt: o, mine: 'm9', mines: [{id: 'm9', name: 'x', from: o, hand: {}, rem: [], add, order: []}], sent: null, ev: []};
    try {const R = X.wkRun(W, 9), P = R.P, T = X.wkTimes(R); out.states++;
      for (const c of T.conflicts) {const p = P.byId[c.key.split(':')[0]]; if (c.kind === 'overrun' && p && p.kind !== 'own' && !p.byHand) out.over.push([o, lane, i, pick, c.key])}
      for (const p of P.list) {const s = p.parts.reduce((a, x) => a + x.n, 0) + p.left; if (Math.abs(s - p.n) > 1e-9) out.sums.push([o, lane, i, pick, p.id])}}
    catch (e) {out.errors.push(String(e))}}
  return out}"""


def part_spread(b):
    print("\n== 9: no job of the plan runs past a handover, over a spread of states")
    src = PAGE.read_text(encoding="utf-8")
    hook = "window.__x={get wk(){return wk},wkRun,wkTimes};\nfunction wkRow("
    check("9. the page has one wkRow to hook beside", src.count("\nfunction wkRow(") == 1, True)
    with tempfile.TemporaryDirectory() as d:
        f = pathlib.Path(d) / "hooked.html"
        f.write_text(src.replace("\nfunction wkRow(", "\n" + hook, 1), encoding="utf-8")
        pg = fresh(b, reduced=True, page=f)
        r = pg.evaluate(SPREAD)
        pg.context.close()
    check("9. 216 states, read without an error", [r["states"], r["errors"]], [216, []])
    check("9. no part the plan placed by itself has an overrun conflict", r["over"], [])
    check("9. for every job the parts and what is left add up to the job", r["sums"], [])


def part_reduced(b):
    print("\n== 17: points 2 to 4, 10 and 12 under reduced motion")
    pg = fresh(b, reduced=True)
    two_three_four(pg, "reduced: ")
    pg.context.close()
    pg = fresh(b, reduced=True)
    point12(pg, "reduced: ")
    pg.context.close()


GRIDOK = """() => {const g = document.querySelector('.sp-wkhgrid'); if (!g) return 'no grid'; const bad = [];
  const box = e => e.getBoundingClientRect(), inside = (r, l) => r.left >= l.left - .5 && r.right <= l.right + .5 && r.top >= l.top - .5 && r.bottom <= l.bottom + .5;
  for (const ln of g.querySelectorAll(':scope > .sp-wkhlane')) {const l = box(ln), kids = [...ln.querySelectorAll(':scope > .sp-wkhb, :scope > .sp-wkhp')];
    for (const k of kids) {if (!inside(box(k), l)) bad.push('out ' + (k.dataset.wk || k.dataset.for));
      // a line is whole or not shown: lines that do not fit go to a second column the block hides (step 27); none may be partly in view
      for (const t of k.querySelectorAll('.sp-wkhwhy, .sp-wkhhrs, .sp-wkhover, b')) {const r = box(t), K = box(k), cl = t.closest('.sp-wkhrest') ? box(t.closest('.sp-wkhrest')) : K;
        const into = r.left < cl.right - .5 && r.right > cl.left + .5 && r.top < cl.bottom - .5 && r.bottom > cl.top + .5, whole = r.left >= cl.left - .5 && r.right <= cl.right + .5 && r.top >= cl.top - .5 && r.bottom <= cl.bottom + .5;
        if (r.height && into && !whole) bad.push('cut ' + t.textContent)}}
    for (let i = 0; i < kids.length; i++) for (let j = i + 1; j < kids.length; j++) {const a = box(kids[i]), c = box(kids[j]);
      if (a.left < c.right - .5 && c.left < a.right - .5 && a.top < c.bottom - .5 && c.top < a.bottom - .5) bad.push('overlap ' + (kids[i].dataset.wk || kids[i].dataset.for) + ' ' + (kids[j].dataset.wk || kids[j].dataset.for))}}
  return bad}"""


def part_small(b):
    print("\n== 17: 1280 by 800")
    pg = fresh(b, w=1280, h=800, reduced=True)
    hours(pg)
    for t in (9, 10):
        scan_at(pg, t)
    check("17. at 1280 by 800, with two scans: the check from 11:00 to 13:00", pg.evaluate(BLOCK, "fwd:0")[:2], ["11", "13"])
    check("17. nothing in the grid overlaps or is cut off", pg.evaluate(GRIDOK), [])
    check("17. no sideways scroll", pg.evaluate("document.documentElement.scrollWidth <= innerWidth"), True)
    pg.context.close()
    pg = fresh(b, w=1280, h=800, reduced=True)
    hours(pg)
    job_at(pg, 9)
    check("17. at 1280 by 800, her job at 09:00: the check from 11:00 to 13:00", pg.evaluate(BLOCK, "fwd:0")[:2], ["11", "13"])
    check("17. nothing in the grid overlaps or is cut off", pg.evaluate(GRIDOK), [])
    pg.context.close()


def step_to(pg, f, n):
    for _ in range(20):
        v = int(pg.input_value(f"#sp-wkf-{f}"))
        if v == n:
            return
        pg.click(f'#sp-wkdetail [data-act=wkfstep][data-f={f}][data-d="{1 if n > v else -1}"]')
        wait(pg, 300)


def job_at(pg, t, lane="back", people=3, hrs=2, name="Clear the back aisles", keep_open=False):
    """Her own job by pressing an empty hour of the grid, By the hour on; returns the From the form opened at"""
    press(pg, lane, t + 0.1)
    got = pg.evaluate("(s => s && s.options[s.selectedIndex].text)(document.getElementById('sp-wkf-at'))")
    pg.fill("#sp-wkf-name", name)
    step_to(pg, "people", people)
    step_to(pg, "hours", hrs)
    if not keep_open:
        add(pg)
    return got


# The drivers held at each quarter hour of the shift, from the people's lane of the hour grid
HELD = """() => {const g = document.querySelector('.sp-wkhgrid'); if (!g) return null; const a = 6 + 8 * +g.dataset.shift, P = [...g.querySelectorAll('.sp-wkhppl .sp-wkhp')].map(e => [+e.dataset.from, +e.dataset.to, parseInt(e.textContent)]);
  let m = 0; for (let t = a; t < a + 8; t += .25) {let n = 0; for (const [f, u, d] of P) if (f <= t + 1e-6 && u > t + 1e-6) n += d; m = Math.max(m, n)} return m}"""
GRIDLATE = "[...document.querySelectorAll('.sp-wkhgrid .sp-wkhb[data-wk]:not([data-hgrab]) .sp-wkhover')].length"


def point10(pg, tag, pop=False):
    hours(pg)
    check(f"{tag}10. a press at 09:00 in back aisles opens her job's form from 09:00", job_at(pg, 9, keep_open=True), "09:00")
    prev = pg.evaluate(PREVIEW)
    add(pg)
    check(f"{tag}10. her job stands 09:00 to 11:00", pg.evaluate(BLOCK, "j1:0"), ["9", "11", "scheduled", "true"])
    check(f"{tag}10. the check starts at 11:00 with 2 drivers and ends at 13:00", [pg.evaluate(BLOCK, "fwd:0")[:2], [x for x in pg.evaluate(PPL) if x.startswith("fwd:0")]],
          [["11", "13"], ["fwd:0 2 drivers 11-13"]])
    check(f"{tag}10. it says 'Starts 11:00, when drivers are free.'", pg.evaluate(WHY, "fwd:0")[:1], ["Starts 11:00, when drivers are free."])
    check(f"{tag}10. no job of the plan runs past the handover", pg.evaluate(GRIDLATE), 0)
    ppl = pg.evaluate(PEOPLE, 0)
    check(f"{tag}10. the load of Fri 06:00 is 3, the most held at one time, and nothing says the plan is over its limit",
          [ppl[0], pg.evaluate(HELD), [l for l in ppl if "over the" in l]], ["3 of 25 off the WMS queue", 3, []])
    check(f"{tag}15. 'What it changes' said 2 more off the WMS queue on Fri 06:00 (1 before, 3 now) and listed the check starting later",
          [[l for l in prev if l.startswith("Off the WMS queue")], [l for l in prev if l.startswith("Check 30 forward locations")]],
          [["Off the WMS queue, Fri 06:00 2 more"], ["Check 30 forward locations starts 11:00, 2 h later"]])
    check(f"{tag}15. the head's figure for the shift counts the same 3", pg.evaluate(HEADOFF), "3 of 25")
    check(f"{tag}10. the bar names what the plan did", pg.evaluate(MSG), "Job added. This is your own plan now. Forward checks take 2 drivers. Rename Undo")
    if pop:
        check(f"{tag}10. the hours line says the drivers, whole and on screen at 1440 by 900", pg.evaluate(HRS, "fwd:0"), ["11:00 to 13:00, 2 drivers", True])
        check(f"{tag}10. the block's popover gives its reasons after its hours", pop_line(pg, "fwd:0"),
              "Estimated 11:00 to 13:00. Starts 11:00, when drivers are free. 2 drivers, to end by the handover.")


def part_hourly(b):
    print("\n== 10, 11, 15: her own job with a set start, the shift by the hour")
    pg = fresh(b)
    point10(pg, "", pop=True)
    pg.context.close()
    pg = fresh(b)
    hours(pg)
    job_at(pg, 12)
    check("11. her job from 12:00: the check has 2 drivers from 09:00 to 11:00", [pg.evaluate(BLOCK, "j1:0")[:2], pg.evaluate(BLOCK, "fwd:0")[:2], [x for x in pg.evaluate(PPL) if x.startswith("fwd:0")]],
          [["12", "14"], ["9", "11"], ["fwd:0 2 drivers 9-11"]])
    ppl = pg.evaluate(PEOPLE, 0)
    check("11. and the load of Fri 06:00 is 3, the most held at one time, not over the limit", [ppl[0], pg.evaluate(HELD), [l for l in ppl if "over the" in l]], ["3 of 25 off the WMS queue", 3, []])
    check("15. the head's figure for the shift counts the same 3", pg.evaluate(HEADOFF), "3 of 25")
    pg.context.close()


def point12(pg, tag, shots=None):
    point10(pg, tag)
    before = pg.evaluate(PLANVIEW)
    hh = point(pg, "back", 9)["hh"]
    seen = []

    def look(p):
        seen.append([p.evaluate("(e => e && +e.dataset.from)(document.querySelector('.sp-wkhb[data-wk=\"j1:0\"]'))"), p.evaluate(GRIDLATE), p.evaluate(HELD), p.evaluate(BLOCK, "fwd:0")])
    sel = '.sp-wkhb[data-wk="j1:0"]'
    q = pg.evaluate("s => (r => [r.left + r.width * .85, r.top + Math.min(14, r.height / 3)])(document.querySelector(s).getBoundingClientRect())", sel)
    pg.mouse.move(q[0], q[1])
    pg.mouse.down()
    pg.mouse.move(q[0], q[1] + 3)
    for k in range(1, 13):
        pg.mouse.move(q[0], q[1] + 3 * hh * k / 12)
        pg.wait_for_timeout(60 if pg.reduced else 160)
        look(pg)
        if shots and k == 5:
            pg.wait_for_timeout(200)
            pg.screenshot(path=shots)
    pg.wait_for_timeout(250 if pg.reduced else 700)
    pg.mouse.up()
    wait(pg, 500)
    starts = [s[0] for s in seen]
    check(f"{tag}12. while dragged her job followed by quarter hours, 09:00 down to 12:00", [starts == sorted(starts), all(abs(x * 4 - round(x * 4)) < 1e-9 for x in starts), starts[-1]], [True, True, 12])
    check(f"{tag}12. at every quarter hour seen no job of the plan ran past the handover", [s[1] for s in seen], [0] * len(seen))
    check(f"{tag}12. and at no hour were more than 3 drivers held", max(s[2] for s in seen), 3)
    check(f"{tag}12. the plan's jobs answered while she dragged: the check stood at more than one place", len({tuple(s[3][:2]) for s in seen if s[3]}) > 1, True)
    check(f"{tag}12. let go: her job 12:00 to 14:00, the check 09:00 to 11:00 with 2 drivers", [pg.evaluate(BLOCK, "j1:0")[:2], pg.evaluate(BLOCK, "fwd:0")[:2]], [["12", "14"], ["9", "11"]])
    check(f"{tag}12. the bar names the consequence, with Undo", pg.evaluate(MSG), "Moved to 12:00. Forward checks start at 09:00 again. Undo")
    pg.click("#sp-wkundo")
    wait(pg, 700)
    check(f"{tag}12. Undo gives back the plan from before the drag, character for character", pg.evaluate(PLANVIEW) == before, True)
    return before, hh, sel


def part_drag(b):
    print("\n== 12, 13: dragging her job")
    pg = fresh(b)
    before, hh, sel = point12(pg, "")
    held = []

    def mid(p):
        held.append([p.evaluate(BLOCK, "j1:0")[0], p.evaluate(BLOCK, "fwd:0")[:2]])
        p.keyboard.press("Escape")
        p.wait_for_timeout(100)
    pg.held = None
    q = pg.evaluate("s => (r => [r.left + r.width * .85, r.top + Math.min(14, r.height / 3)])(document.querySelector(s).getBoundingClientRect())", sel)
    pg.mouse.move(q[0], q[1])
    pg.mouse.down()
    for k in range(1, 9):
        pg.mouse.move(q[0], q[1] + 2 * hh * k / 8)
        pg.wait_for_timeout(160)
    mid(pg)
    pg.mouse.up()
    wait(pg, 500)
    check("13. in the middle of the drag, her job at 11:00, the check had answered: 09:00 to 11:00", held, [["11", ["9", "11"]]])
    check("13. Escape puts everything back, the plan's jobs included", pg.evaluate(PLANVIEW) == before, True)
    pg.context.close()


def part_noset(b):
    print("\n== 14: no set start, no change")
    old, pg = fresh(b, reduced=True, page=BEFORE), fresh(b, reduced=True)
    for p in (old, pg):
        new_form(p, "back", 0)
        p.fill("#sp-wkf-name", "Clear the back aisles")
        field(p, "lane", "back")
        field(p, "shift", 0)
        step_to(p, "people", 3)
        step_to(p, "hours", 2)
    check("14. the form for the same job with By the hour off is the build before's", pg.evaluate("document.getElementById('sp-wkdetail').innerHTML") == old.evaluate("document.getElementById('sp-wkdetail').innerHTML"), True)
    for p in (old, pg):
        add(p)
    check("14. added with no set start: the check on Fri 14:00, as the build before gives it", [pg.evaluate(SHIFT_OF, "fwd:0"), old.evaluate(SHIFT_OF, "fwd:0")], ["Fri 14:00", "Fri 14:00"])
    check("14. the body markup equals before-engine.html's in that state", same_markup(old, pg), True)
    old.context.close()
    pg.context.close()


PARTS = {"same": part_same, "two": part_two, "truck": part_truck, "hand": part_hand, "spread": part_spread, "hourly": part_hourly, "drag": part_drag,
         "noset": part_noset, "reduced": part_reduced, "small": part_small}


def main():
    names = sys.argv[1:] or list(PARTS)
    with sync_playwright() as p:
        b = p.chromium.launch()
        for n in names:
            PARTS[n](b)
        b.close()
    check("17. no page error and no console error", ERRORS, [])
    print(f"\n{sum(results)} of {len(results)} checks passed")
    sys.exit(0 if all(results) else 1)


if __name__ == "__main__":
    main()
