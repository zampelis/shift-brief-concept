#!/usr/bin/env python3
"""Step 30: hands on the hours.

  python3 tests/test_hands.py

Run `python3 build.py` first. Needs Playwright with Chromium, like the other test files. The page is opened as a plain
file, so no port is used. Exit code 0 means every check passed. It follows the points of "How to know it is right":

  1. with "By the hour" off, the plan as it opens, and the New job form for her own job and for a robot scan, have the
     markup of milestones/before-hands.html
  2. on, draft: the pointer at 11:20 in back aisles shows a ghost reading 11:15; over the check no ghost; above the time
     line the ghost stays at 09:00; nothing else on the page changes place while the pointer moves; no ghost at rest
  3. a press at 11:15 in back aisles opens the form for Back aisles and Fri 06:00, From 11:15; added with 1 driver for
     2 hours, its block stands from 11:15 to 13:15, scheduled and fixed
  4. a press at 10:00 in forward pick, beside the check, then Robot scan: From reads 10:00
  5. her job dragged from 11:15 to 12:30 follows by quarter hours, stands from 12:30 to 14:30 and runs 30 min past the
     handover in amber; the bar says where it went with Undo, and Undo puts it back at 11:15
  6. her robot scan in forward pick at 09:00, its band dragged to 11:00: while dragged and after, the check stands from
     09:00 again and stands still 11:00 to 12:00 for the scan
  7. her job in forward pick at 09:00 for 1 hour, then a robot scan there at 09:00: her job is not moved and says that
     trucks are kept out from 09:00 to 10:00
  8. Escape during a drag puts the block back; Alt with the down arrow moves a focused block of hers a quarter hour
  9. Tab reaches the three lane buttons, each shown with the focus, and each opens the form for its lane
 10. sent: no ghost, nothing can be dragged, the lane buttons are gone
 11. with reduced motion, points 2, 3 and 5 hold
 12. no page errors; at 1280 by 800 the ghost and a dragged block stay inside their lane
Step 31 (17 December): "New job" left the bar. With the switch off the milestone's bar button and this build's slot of forward
pick on the running shift open the same form; the box, the slot and the bar's button are taken out of both sides of point 1's
comparisons. With the switch on, a press on an empty hour takes the bar's place.
"""
import pathlib, sys

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGE = ROOT / "dist" / "shift-brief-concept.html"
BEFORE = ROOT / "milestones" / "before-hands.html"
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


# Where an hour lies in a lane: x at a share of its width, y at hour t; hh is an hour's height
AT = """([lane, t, fx]) => {const g = document.querySelector('.sp-wkhgrid'), l = g.querySelector('.sp-wkhlane[data-lane=' + lane + ']'), r = l.getBoundingClientRect(),
  hh = r.height / (+g.style.getPropertyValue('--wkhs') || 8), a = 6 + 8 * +g.dataset.shift; return {x: r.left + r.width * fx, y: r.top + (t - a) * hh, hh}}"""
GHOST = """() => {const g = document.querySelector('.sp-wkhghost'); if (!g) return null; const r = g.getBoundingClientRect(), l = g.parentNode.getBoundingClientRect();
  return {text: g.innerText.replace(/\\s+/g, ' ').trim(), lane: g.parentNode.dataset.lane, top: r.top, inside: r.left >= l.left - .5 && r.right <= l.right + .5 && r.top >= l.top - .5 && r.bottom <= l.bottom + .5}}"""
BLOCK = """k => {const e = document.querySelector('.sp-wkhgrid .sp-wkhb[data-wk="' + k + '"]'); if (!e) return null;
  return [e.dataset.from, e.dataset.to, e.dataset.basis, e.dataset.fixed]}"""
WORDS = "k => (e => e && e.innerText.replace(/\\s+/g, ' '))(document.querySelector('.sp-wkhgrid .sp-wkhb[data-wk=\"' + k + '\"]'))"
MSG = "document.getElementById('sp-wkmsg').innerText.replace(/\\s+/g, ' ').trim()"
# Step 31 changed this markup on purpose: the dashed box left the cells and the slot came in, and New job left the bar. Those are
# taken out of both sides of every comparison with the milestone; nothing else about the checks changed.
STEP31 = "'.sp-wkaddbox, .sp-wkslot, #sp-wkcommit [data-act=wknew]'"
MARKUP = "(() => {const c = document.body.cloneNode(true); c.querySelectorAll('script, style').forEach(e => e.remove()); c.querySelectorAll(" + STEP31 + ").forEach(e => e.remove()); return c.innerHTML})()"
DIARY = "(() => {const c = document.getElementById('sp-wkdiary').cloneNode(true); c.querySelectorAll(" + STEP31 + ").forEach(e => e.remove()); return c.innerHTML})()"
# Where everything on the page that can move stands
PLACES = """() => [...document.querySelectorAll('.sp-wkrow, .sp-wkhb, .sp-wkhscan, .sp-wkhp, .sp-wkhadd, #sp-wkcommit, #sp-wkdetail, .sp-wktops')].map(e => {const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)].join(',')}).join(';')"""


def point(pg, lane, t, fx=0.8):
    return pg.evaluate(AT, [lane, t, fx])


def hover(pg, lane, t, fx=0.8):
    q = point(pg, lane, t, fx)
    pg.mouse.move(q["x"], q["y"], steps=3)
    pg.wait_for_timeout(250)
    return q


def press(pg, lane, t, fx=0.8):
    q = hover(pg, lane, t, fx)
    pg.mouse.click(q["x"], q["y"])
    wait(pg, 700)


def add(pg):
    pg.click("#sp-wkdetail [data-act=wknewadd]")
    wait(pg, 700)
    pg.mouse.move(5, 5)


def step_to(pg, f, n):
    for _ in range(20):
        v = int(pg.input_value(f"#sp-wkf-{f}"))
        if v == n:
            return
        pg.click(f'#sp-wkdetail [data-act=wkfstep][data-f={f}][data-d="{1 if n > v else -1}"]')
        wait(pg, 300)


def drag(pg, sel, dy, steps=10, seen_key=None, hold=None):
    """Drags what sel finds by dy pixels; returns the starts seen on the way. hold(pg) runs before letting go."""
    b = pg.evaluate("s => (r => [r.left + r.width * .85, r.top + Math.min(14, r.height / 3)])(document.querySelector(s).getBoundingClientRect())", sel)
    pg.mouse.move(b[0], b[1])
    pg.mouse.down()
    pg.mouse.move(b[0], b[1] + (3 if dy > 0 else -3))
    seen = []
    for k in range(1, steps + 1):
        pg.mouse.move(b[0], b[1] + dy * k / steps)
        pg.wait_for_timeout(45)
        if seen_key:
            seen.append(pg.evaluate("s => (e => e && +e.dataset.from)(document.querySelector(s))", seen_key))
    pg.wait_for_timeout(250 if pg.reduced else 700)
    if hold:
        hold(pg)
    pg.mouse.up()
    wait(pg, 500)
    return seen


def press_new(pg, lane, t):
    """Step 31: New job left the bar; with the switch on, a press on an empty hour opens the form. The hour is brought to the
    middle of the window first: at 1280 by 800 forward pick's 09:00 lies under the bar while the page is at its top"""
    pg.evaluate("y => scrollBy(0, y - innerHeight / 2)", point(pg, lane, t)["y"])
    pg.wait_for_timeout(200)
    press(pg, lane, t)


def own_job(pg, name, lane, frm, people, hrs):
    """Her own job through New job, with its From. Step 31: New job left the bar; with the switch on, a press on an empty hour,
    forward pick at 09:00 beside the check, opens the form with the values the bar gave"""
    pg.evaluate("scrollTo(0, 0)")
    press_new(pg, "fwd", 9.1)
    pg.fill("#sp-wkf-name", name)
    pg.select_option("#sp-wkf-lane", lane)
    wait(pg, 500)
    pg.select_option("#sp-wkf-at", str(frm))
    wait(pg, 300)
    step_to(pg, "people", people)
    step_to(pg, "hours", hrs)
    add(pg)


def scan(pg, lane, frm, at=("fwd", 9.1)):
    """Step 31: New job left the bar; with the switch on, a press on an empty hour. Forward pick at 09:00, beside the check, gives
    the values the bar gave; where that hour is full, another empty hour is pressed and the fields below set the values"""
    pg.evaluate("scrollTo(0, 0)")
    press_new(pg, *at)
    pg.click("#sp-wkdetail [data-act=wknkind][data-kind=scan]")
    wait(pg, 500)
    pg.select_option("#sp-wkf-lane", lane)
    wait(pg, 500)
    pg.select_option("#sp-wkf-from", str(frm))
    wait(pg, 300)
    add(pg)


def part_off(b):
    print("\n== 1: with 'By the hour' off, the markup is the step's before")
    old, pg = fresh(b, page=BEFORE), fresh(b)
    check("1. the plan as it opens has the markup of before-hands.html", pg.evaluate(MARKUP) == old.evaluate(MARKUP), True)
    for p in (old, pg):
        p.evaluate("scrollTo(0, 0)")
        # Step 31: the milestone's New job is in its bar; this build's is the slot of forward pick on the running shift
        p.click("#sp-wkcommit [data-act=wknew]" if p is old else '#sp-wkdiary .sp-wkslot[data-addlane="fwd"][data-addrow="0"]')
        wait(p, 700)
    form = "document.getElementById('sp-wkdetail').innerHTML"
    check("1. the New job form for her own job is the same", pg.evaluate(form) == old.evaluate(form), True)
    for p in (old, pg):
        p.click("#sp-wkdetail [data-act=wknkind][data-kind=scan]")
        wait(p, 600)
    check("1. the New job form for a robot scan is the same", pg.evaluate(form) == old.evaluate(form), True)
    check("1. and the plan under the form is the same", pg.evaluate(DIARY) == old.evaluate(DIARY), True)
    old.context.close()
    pg.context.close()


def point2_3_5(pg, tag):
    hours(pg)
    check(f"{tag}2. no ghost at rest, and none in the markup", pg.evaluate("document.querySelectorAll('.sp-wkhghost').length"), 0)
    p0 = pg.evaluate(PLACES)
    hover(pg, "back", 11 + 20 / 60)
    g = pg.evaluate(GHOST)
    q = point(pg, "back", 11.25)
    check(f"{tag}2. the pointer at 11:20 in back aisles: a ghost there reading New job 11:15",
          g and [g["text"], g["lane"], abs(g["top"] - q["y"] - 2) <= 1.5], ["New job 11:15", "back", True])
    hover(pg, "fwd", 11, 0.3)
    check(f"{tag}2. over 'Check 30 forward locations': no ghost", pg.evaluate(GHOST) is None, True)
    hover(pg, "back", 7.6)
    g = pg.evaluate(GHOST)
    check(f"{tag}2. above the time line the ghost stays at 09:00", g and g["text"], "New job 09:00")
    hover(pg, "dock", 12.1)
    hover(pg, "back", 10.4)
    check(f"{tag}2. nothing else on the page changed place while the pointer moved", pg.evaluate(PLACES) == p0, True)
    # 3
    press(pg, "back", 11 + 20 / 60)
    f = pg.evaluate("""() => {const s = document.getElementById('sp-wkf-at'); return [document.getElementById('sp-wkf-lane').value, document.getElementById('sp-wkf-shift').value,
      s && s.options[s.selectedIndex].text, s && s.nextElementSibling.textContent]}""")
    check(f"{tag}3. a press at 11:15: the form for Back aisles and Fri 06:00, From 11:15 to 13:15, 2 h", f, ["back", "0", "11:15", "to 13:15, 2 h"])
    pg.fill("#sp-wkf-name", "Relabel 12 bays")
    step_to(pg, "people", 1)
    step_to(pg, "hours", 2)
    add(pg)
    check(f"{tag}3. added: its block stands from 11:15 to 13:15, scheduled and fixed", pg.evaluate(BLOCK, "j1:0"), ["11.25", "13.25", "scheduled", "true"])
    # 5
    hh = point(pg, "back", 9)["hh"]
    seen = drag(pg, '.sp-wkhb[data-wk="j1:0"]', 1.25 * hh, seen_key='.sp-wkhb[data-wk="j1:0"]')
    check(f"{tag}5. while dragged it follows by quarter hours, 11:15 to 12:30",
          [all(abs(x * 4 - round(x * 4)) < 1e-9 for x in seen if x is not None), seen == sorted(seen), seen[-1] if seen else None], [True, True, 12.5])
    check(f"{tag}5. let go: it stands from 12:30 to 14:30", pg.evaluate(BLOCK, "j1:0"), ["12.5", "14.5", "scheduled", "true"])
    over = pg.evaluate("""() => {const e = document.querySelector('.sp-wkhb[data-wk="j1:0"] .sp-wkhover'), a = document.createElement('i'); a.style.color = 'var(--amber)';
      document.querySelector('.sp-wkhgrid').appendChild(a); const c = getComputedStyle(a).color; a.remove(); return e && [e.textContent, getComputedStyle(e).color === c]}""")
    check(f"{tag}5. it says it runs 30 min past the handover, in amber", over, ["Runs 30 min past the handover.", True])
    check(f"{tag}5. the bar says where it went, with Undo", pg.evaluate(MSG), "Moved to 12:30. Undo")
    pg.click("#sp-wkundo")
    wait(pg, 700)
    check(f"{tag}5. Undo puts it back at 11:15", pg.evaluate(BLOCK, "j1:0"), ["11.25", "13.25", "scheduled", "true"])


def part_main(b):
    print("\n== 2, 3, 4, 5, 8: the ghost, a press, a robot scan's From, dragging her job, Escape and Alt")
    pg = fresh(b)
    point2_3_5(pg, "")
    # 4
    press(pg, "fwd", 10.1)
    pg.click("#sp-wkdetail [data-act=wknkind][data-kind=scan]")
    wait(pg, 600)
    check("4. a press at 10:00 in forward pick, beside the check, then Robot scan: From reads 10:00",
          pg.evaluate("(s => s && [document.getElementById('sp-wkf-lane').value, s.options[s.selectedIndex].text])(document.getElementById('sp-wkf-from'))"), ["fwd", "10:00"])
    pg.keyboard.press("Escape")
    wait(pg, 500)
    # 8
    hh = point(pg, "back", 9)["hh"]

    def mid(p):
        p.held = p.evaluate(BLOCK, "j1:0")
        p.keyboard.press("Escape")
        p.wait_for_timeout(100)
    pg.held = None
    drag(pg, '.sp-wkhb[data-wk="j1:0"]', 1.5 * hh, hold=mid)
    check("8. Escape during a drag puts the block back (it had moved to 12:45)", [pg.held and pg.held[0], pg.evaluate(BLOCK, "j1:0")[:2]], ["12.75", ["11.25", "13.25"]])
    check("8. after Escape nothing is open and the bar has not moved her job", [pg.evaluate("document.getElementById('sp-wkdetail').open"), "Moved" in pg.evaluate(MSG)], [False, False])
    pg.focus('.sp-wkhb[data-wk="j1:0"]')
    pg.keyboard.press("Alt+ArrowDown")
    wait(pg, 500)
    check("8. Alt with the down arrow moves the focused block a quarter hour, and says so",
          [pg.evaluate(BLOCK, "j1:0")[:2], pg.evaluate("document.getElementById('sp-notice').textContent"), pg.evaluate("document.activeElement.dataset.wk")], [["11.5", "13.5"], "Moved to 11:30.", "j1:0"])
    pg.keyboard.press("Alt+ArrowUp")
    wait(pg, 500)
    check("8. and Alt with the up arrow back", pg.evaluate(BLOCK, "j1:0")[:2], ["11.25", "13.25"])
    pg.mouse.click(*[pg.evaluate("(r => [r.left + r.width / 2, r.top + 10])(document.querySelector('.sp-wkhb[data-wk=\"j1:0\"]').getBoundingClientRect())")][0])
    wait(pg, 500)
    check("5. a press without a drag opens her job's popover as today, its From 11:15",
          pg.evaluate("[document.getElementById('sp-wkdetail').open, document.getElementById('sp-wkdh').textContent, (s => s && s.options[s.selectedIndex].text)(document.getElementById('sp-wkf-at'))]"), [True, "Your job", "11:15"])
    pg.keyboard.press("Escape")
    wait(pg, 300)
    check("5. the plan's own jobs show no grab cursor; hers does",
          pg.evaluate("[getComputedStyle(document.querySelector('.sp-wkhb[data-wk=\"fwd:0\"]')).cursor, getComputedStyle(document.querySelector('.sp-wkhb[data-wk=\"j1:0\"]')).cursor]"), ["pointer", "grab"])
    pg.context.close()


def part_scan(b):
    print("\n== 6, 7: dragging her robot scan; her job against a scan")
    pg = fresh(b)
    hours(pg)
    scan(pg, "fwd", 9)
    check("6. her scan at 09:00 puts the check at 10:00", pg.evaluate(BLOCK, "fwd:0")[:2], ["10", "14"])
    hh = point(pg, "fwd", 9)["hh"]
    pg.during = None

    def look(p):
        p.during = [p.evaluate("(e => e && [e.dataset.from, e.dataset.to])(document.querySelector('.sp-wkhscan[data-scan=\"ms:s1\"]'))"), p.evaluate(BLOCK, "fwd:0")[:2], p.evaluate(WORDS, "fwd:0")]
    drag(pg, '.sp-wkhscan[data-scan="ms:s1"]', 2 * hh, hold=look)
    d = pg.during
    check("6. while dragged to 11:00 the check stands from 09:00 again, standing still 11:00 to 12:00 for the scan",
          d and [d[0], d[1], "Stands still 11:00 to 12:00, for the scan." in d[2]], [["11", "12"], ["9", "14"], True])
    check("6. after letting go the same", [pg.evaluate("(e => e && [e.dataset.from, e.dataset.to])(document.querySelector('.sp-wkhscan[data-scan=\"ms:s1\"]'))"), pg.evaluate(BLOCK, "fwd:0")[:2],
                                          "Stands still 11:00 to 12:00, for the scan." in pg.evaluate(WORDS, "fwd:0")], [["11", "12"], ["9", "14"], True])
    check("6. the bar says where it went, with Undo", pg.evaluate(MSG), "Moved to 11:00. Undo")
    pg.context.close()
    pg = fresh(b)
    hours(pg)
    own_job(pg, "Sweep the forward aisles", "fwd", 9, 1, 1)
    check("7. her job in forward pick from 09:00 to 10:00", pg.evaluate(BLOCK, "j1:0"), ["9", "10", "scheduled", "true"])
    # Step 31: forward pick at 09:00 is full now (her job beside the check), so no empty hour there gives the bar's values; back
    # aisles at 09:00 opens the form, and the fields set the lane and From as they did after the bar's button
    scan(pg, "fwd", 9, at=("back", 9.1))
    warn = pg.evaluate("""() => {const e = document.querySelector('.sp-wkhb[data-wk="j1:0"]'); return e && [e.getAttribute('data-hwarn'), getComputedStyle(e, '::after').content]}""")
    check("7. then a robot scan there at 09:00: her job is not moved", pg.evaluate(BLOCK, "j1:0"), ["9", "10", "scheduled", "true"])
    check("7. and says that trucks are kept out from 09:00 to 10:00", warn, ["Trucks are kept out 09:00 to 10:00.", '"Trucks are kept out 09:00 to 10:00."'])
    check("7. while the check, flexible, starts after the scan", pg.evaluate(BLOCK, "fwd:0")[:2], ["10", "14"])
    pg.context.close()


def part_keys(b):
    print("\n== 9, 10: the lane buttons; sent")
    pg = fresh(b)
    hours(pg)
    pg.focus('.sp-wkhb[data-wk="fwd:0"]')
    got = []
    for _ in range(3):
        pg.keyboard.press("Tab")
        pg.wait_for_timeout(200)
        got.append(pg.evaluate("(a => [a.dataset.hadd || a.tagName, getComputedStyle(a).opacity])(document.activeElement)"))
    check("9. Tab reaches the three lane buttons, each shown with the focus", got, [["fwd", "1"], ["back", "1"], ["dock", "1"]])
    check("9. at rest, with a mouse, they are not shown", pg.evaluate("(pg => getComputedStyle(document.querySelector('.sp-wkhadd[data-hadd=fwd]')).opacity)()"), "0")
    for lane, frm in (("fwd", "13:00"), ("back", "09:00"), ("dock", "09:00")):
        pg.focus(f".sp-wkhadd[data-hadd={lane}]")
        pg.keyboard.press("Enter")
        wait(pg, 700)
        check(f"9. its button opens the form for {lane}, at the first free quarter hour, {frm}",
              pg.evaluate("[document.getElementById('sp-wkdh').textContent, document.getElementById('sp-wkf-lane').value, (s => s && s.options[s.selectedIndex].text)(document.getElementById('sp-wkf-at'))]"), ["New job", lane, frm])
        pg.keyboard.press("Escape")
        wait(pg, 500)
    own_job(pg, "Relabel 12 bays", "back", 11.25, 1, 2)
    send(pg)
    pg.evaluate("scrollTo(0, 0)")
    pg.wait_for_timeout(300)
    hover(pg, "back", 9.5)
    hover(pg, "dock", 10.5)
    check("10. sent: no ghost, nothing to take, no lane buttons",
          pg.evaluate("[document.querySelectorAll('.sp-wkhghost').length, document.querySelectorAll('[data-hgrab]').length, document.querySelectorAll('.sp-wkhadd').length, document.querySelectorAll('.sp-wkhgrid').length]"), [0, 0, 0, 1])
    before = pg.evaluate(BLOCK, "j1:0")
    hh = point(pg, "back", 9)["hh"]
    drag(pg, '.sp-wkhb[data-wk="j1:0"]', 1.5 * hh)
    check("10. a drag on her job moves nothing", pg.evaluate(BLOCK, "j1:0"), before)
    pg.context.close()


def part_reduced(b):
    print("\n== 11: with reduced motion")
    pg = fresh(b, reduced=True)
    point2_3_5(pg, "reduced: ")
    pg.context.close()


def part_small(b):
    print("\n== 12: 1280 by 800")
    pg = fresh(b, w=1280, h=800)
    hours(pg)
    inside = []
    for lane, t, fx in (("back", 13.9, .5), ("dock", 9.4, .1), ("fwd", 12.6, .95), ("fwd", 13.7, .2), ("back", 7, .99)):
        hover(pg, lane, t, fx)
        g = pg.evaluate(GHOST)
        inside.append(bool(g and g["inside"]))
    check("12. the ghost stays inside its lane", inside, [True] * 5)
    own_job(pg, "Relabel 12 bays", "back", 12, 1, 2)
    hh = point(pg, "back", 9)["hh"]
    pg.box = None

    def look(p):
        p.box = p.evaluate("""() => {const e = document.querySelector('.sp-wkhb[data-wk="j1:0"]'), r = e.getBoundingClientRect(), l = e.parentNode.getBoundingClientRect();
          return [e.classList.contains('sp-wkhlift'), r.left >= l.left - .5 && r.right <= l.right + .5 && r.top >= l.top - .5 && r.bottom <= l.bottom + .5, e.dataset.from]}""")
    drag(pg, '.sp-wkhb[data-wk="j1:0"]', 1.75 * hh, hold=look)
    check("12. a dragged block stays inside its lane (to 13:45, past the handover)", pg.box, [True, True, "13.75"])
    pg.context.close()


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        for part in (part_off, part_main, part_scan, part_keys, part_reduced, part_small):
            part(b)
        b.close()
    check("12. no page errors", ERRORS, [])
    print(f"\n{sum(results)} of {len(results)} checks passed")
    sys.exit(0 if all(results) else 1)


if __name__ == "__main__":
    main()
