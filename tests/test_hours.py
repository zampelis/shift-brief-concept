#!/usr/bin/env python3
"""Step 27: the running shift by the hour.

  python3 tests/test_hours.py

Run `python3 build.py` first. Needs Playwright with Chromium, like the other test files. The page is opened as a plain
file, so no port is used. Exit code 0 means every check passed. It follows the points of "How to know it is right":

  1. the page opens with "By the hour" off, and the page's markup is that of milestones/before-hours.html but for the button
  2. on, the Fri 06:00 row: 06:00 to 13:00 down the left, the hours before 09:00 hatched, the line at 09:00, the check as a
     block from 09:00 to 13:00 (data-from 9, data-to 13, estimated), "1 driver" in the people's lane; the grid ends above the bar
  3. a press on the block opens its popover, which reads "Estimated 09:00 to 13:00"
  4. a robot scan in forward pick at 09:00: the form's list starts with what it moves; added, its band from 09:00 to 10:00 and
     the check from 10:00 to 14:00, "Starts 10:00, after the scan.", no conflict; with the switch off the list is as before
  5. her own job in forward pick, 1 driver, 2 hours: beside the check from 09:00 to 11:00 at half the lane's width
  6. sent, at Fri 11:30 and Fri 12:45 the line lies where the hour says, to within 2 px, the hatch reaches it; once the line
     has passed the check's end its block reads due, never done (restated at the join of steps 29 and 30: step 29 gives a
     job five looks by time, so the block no longer stays character for character the same)
  7. Next to Fri 14:00: the row hands over, the Fri 14:00 row is by the hour with the line at its top
  8. with "To Mon 06:00", only the running row is by the hour
  9. Sun 02:30: the Sat 22:00 row by the hour, the forward scan's band over 02:00 to 03:00, the line halfway down it
 10. turned off, the plan is the step 24 page's, character for character (Fri 09:00 and Sun 02:30)
 11. the timing layer finds no conflict on the four proposed plans as they open (read through a copy of the page with a hook)
 12. at 1280 by 800 nothing overlaps or is cut off, and no sideways scroll
 13. points 2, 6 and 7 with motion as well as with reduced motion
 14. no page errors; and the switch: Site only, kept through a level, the range, the plan and the time; Restart puts it off
Step 31 (17 December): "New job" left the bar. The milestone keeps its bar's button; this build opens the same form from the slot
of forward pick on the running shift with the switch off, and from an empty hour with it on (open_new()). The box, the slot and
the bar's button are taken out of both sides of points 1 and 10's comparisons.
"""
import pathlib, re, sys, tempfile

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGE = ROOT / "dist" / "shift-brief-concept.html"
# Step 28: the hours were joined with the clock of step 26, so the page before the hours is the clock build
BEFORE = ROOT / "milestones" / "clock.html"
results = []
ERRORS = []
BTN = '<button type="button" class="btn sm sp-wkhours" id="sp-wkhours" aria-pressed="false">By the hour</button>'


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


def hours(pg):
    pg.evaluate("scrollTo(0, 0)")
    pg.click("#sp-wkhours")
    # Step 28: turning the hours on also brings the row to rest under the pinned line, a smooth scroll with motion on
    pg.wait_for_timeout(500 if pg.reduced else 2300)


def send(pg):
    pg.evaluate("scrollTo(0, 0)")
    pg.click("#sp-wkcommit [data-act=wksend]")
    pg.wait_for_timeout(300)
    pg.click("#sp-wksend [data-act=wksendgo]")
    wait(pg, 600)


def goto(pg, t):
    # A time between moments, through the remote's list of moments (the brief's way)
    pg.evaluate("""t => {const s = document.getElementById('sp-wkjump'), o = document.createElement('option');
      o.value = String(t); o.textContent = 'test'; s.appendChild(o); s.value = String(t);
      s.dispatchEvent(new Event('change', {bubbles: true}))}""", t)
    wait(pg, 700)


def nxt(pg):
    pg.click("#demo [data-act=wknext]")
    wait(pg, 900)


def rng(pg, end):
    pg.evaluate("scrollTo(0, 0)")
    pg.click("#sp-wkrange")
    pg.click(f"#sp-wkrangepop [data-end={end}]")
    wait(pg, 600)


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


# Step 31: where an hour lies in a lane of the hour grid, right of what stands there, as tests/test_hands.py finds it
HOUR = """([lane, t]) => {const g = document.querySelector('.sp-wkhgrid'), l = g.querySelector('.sp-wkhlane[data-lane=' + lane + ']'), r = l.getBoundingClientRect(),
  hh = r.height / (+g.style.getPropertyValue('--wkhs') || 8), a = 6 + 8 * +g.dataset.shift; return {x: r.left + r.width * 0.8, y: r.top + (t - a) * hh}}"""


def open_new(pg):
    """New job. Step 31: it left the bar, and the milestone keeps its bar's button. With the switch off the slot of forward pick
    on the running shift opens the same form; with it on a press on an empty hour, forward pick at 09:00 beside the check, as
    tests/test_hands.py presses one. Both give the values the bar gave."""
    if pg.locator("#sp-wkcommit [data-act=wknew]").count():
        pg.click("#sp-wkcommit [data-act=wknew]")
    elif pg.evaluate("document.getElementById('sp-wkhours').getAttribute('aria-pressed')") == "true":
        q = pg.evaluate(HOUR, ["fwd", 9.1])
        pg.mouse.move(q["x"], q["y"], steps=3)
        pg.wait_for_timeout(250)
        pg.mouse.click(q["x"], q["y"])
    else:
        pg.click('#sp-wkdiary .sp-wkslot[data-addlane="fwd"][data-addrow="0"]')
    wait(pg, 700)


def new_scan(pg, lane="fwd", shift=0, frm=9):
    open_new(pg)
    pg.click("#sp-wkdetail [data-act=wknkind][data-kind=scan]")
    wait(pg, 600)
    field(pg, "lane", lane)
    field(pg, "shift", shift)
    field(pg, "from", frm)


def add(pg):
    pg.click("#sp-wkdetail [data-act=wknewadd]")
    wait(pg, 700)


# The page's markup as drawn: the body without its script and style elements. Step 31 changed this markup on purpose: the dashed
# box left the cells and the slot came in, and New job left the bar. Those are taken out of both sides of every comparison with the
# milestone; nothing else about the checks changed.
STEP31 = "'.sp-wkaddbox, .sp-wkslot, #sp-wkcommit [data-act=wknew]'"
# Restated for step 34: once its results are in, the line of Friday's forward scan says in amber that one move it saw has no
# booking, and a scan's band in the hours says the count on its line after "Results in". That line's ticks, its mark and its
# spoken label are taken out of both sides, and a band's words after "Results in" are cut from both; nothing else changed.
STEP34 = "c.querySelectorAll('[data-wk=\"scan:0:fwd\"]').forEach(e => {e.removeAttribute('aria-label'); e.querySelectorAll('.sp-wkticks, .sp-wkscanw .mark').forEach(x => x.remove())}); c.querySelectorAll('.sp-wkhscan[data-wkalw^=\"Results in\"]').forEach(e => e.setAttribute('data-wkalw', 'Results in')); "
MARKUP = "(() => {const c = document.body.cloneNode(true); c.querySelectorAll('script, style').forEach(e => e.remove()); c.querySelectorAll(" + STEP31 + ").forEach(e => e.remove()); " + STEP34 + "return c.innerHTML})()"
DIARY = "(() => {const c = document.getElementById('sp-wkdiary').cloneNode(true); c.querySelectorAll(" + STEP31 + ").forEach(e => e.remove()); " + STEP34 + "return c.innerHTML})()"
BOX = """s => {const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect();
  return {l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height}}"""
BLOCK = """k => {const e = document.querySelector('.sp-wkhgrid .sp-wkhb[data-wk="' + k + '"]'); if (!e) return null;
  return [e.dataset.from, e.dataset.to, e.dataset.basis, e.dataset.fixed]}"""
# The line's middle, the hatch's foot and the hour lines' places, from the labels (each sits on its hour line)
LINE = """() => {const g = document.querySelector('.sp-wkhgrid'); if (!g) return null; const n = g.querySelector('.sp-wkhnow .pl-now').getBoundingClientRect(),
  h = g.querySelector('.sp-wkhgone').getBoundingClientRect(), L = [...g.querySelectorAll('.sp-wkhl')].map(l => {const r = l.getBoundingClientRect(); return (r.top + r.bottom) / 2});
  return {line: n.top + 1, hatch: h.bottom, top: g.getBoundingClientRect().top, labels: L, pill: g.querySelector('.sp-wkhnow .pl-now span').textContent}}"""


def near(a, b, tol=2):
    return a is not None and b is not None and abs(a - b) <= tol


def point2(pg, tag):
    hours(pg)
    labels = pg.evaluate("[...document.querySelectorAll('.sp-wkhrow[data-shift=\"0\"] .sp-wkhl')].map(e => e.textContent)")
    check(f"{tag}2. the Fri 06:00 row by the hour, 06:00 to 13:00 down the left", labels,
          ["06:00", "07:00", "08:00", "09:00", "10:00", "11:00", "12:00", "13:00"])
    L = pg.evaluate(LINE)
    check(f"{tag}2. the line at 09:00 and the hatch down to it", [L and L["pill"], L and near(L["line"], L["labels"][3]), L and near(L["hatch"], L["line"])], ["09:00", True, True])
    check(f"{tag}2. the check is a block from 09:00 to 13:00, estimated", pg.evaluate(BLOCK, "fwd:0"), ["9", "13", "estimated", "false"])
    txt = pg.evaluate("(e => e && e.innerText)(document.querySelector('.sp-wkhb[data-wk=\"fwd:0\"]'))") or ""
    check(f"{tag}2. its hours written in it, under its title", txt.split("\n")[:2], ["Check 30 forward locations", "09:00 to 13:00"])
    check(f"{tag}2. the people's lane has 1 driver over the same hours",
          pg.evaluate("[...document.querySelectorAll('.sp-wkhppl .sp-wkhp')].map(e => [e.textContent, e.dataset.for, e.dataset.from, e.dataset.to])"),
          [["1 driver", "fwd:0", "9", "13"]])
    g, bar = pg.evaluate(BOX, ".sp-wkhgrid"), pg.evaluate(BOX, "#sp-wkcommit")
    check(f"{tag}2. the grid ends above the bar ({g and round(g['b'])} <= {bar and round(bar['t'])})", bool(g and bar and g["b"] <= bar["t"]))


def point6_7(pg, tag):
    hours(pg)
    send(pg)
    goto(pg, 11.5)
    L = pg.evaluate(LINE)
    check(f"{tag}6. Fri 11:30: the line halfway between 11:00 and 12:00, within 2 px",
          bool(L and near(L["line"], (L["labels"][5] + L["labels"][6]) / 2)), True)
    check(f"{tag}6. Fri 11:30: the hatch reaches the line, the pill says 11:30", [bool(L and near(L["hatch"], L["line"])), L and L["pill"]], [True, "11:30"])
    goto(pg, 12.75)
    L = pg.evaluate(LINE)
    check(f"{tag}6. Fri 12:45: the line three quarters from 12:00 to 13:00, within 2 px",
          bool(L and near(L["line"], L["labels"][6] + .75 * (L["labels"][7] - L["labels"][6]))), True)
    check(f"{tag}6. Fri 12:45: the hatch reaches the line", bool(L and near(L["hatch"], L["line"])), True)
    TXT = "(e => e && e.innerText.replace(/\\s+/g, ' ').trim())(document.querySelector('.sp-wkhb[data-wk=\"fwd:0\"]'))"
    a = pg.evaluate(TXT) or ""
    goto(pg, 13.5)
    b = pg.evaluate(TXT) or ""
    check(f"{tag}6. the check's block at 12:45 is running, and at 13:30, after its end, due: nothing says done or confirmed",
          ["Running" in a, "Due 13:00. Not confirmed yet." in b, "Assigned, no report yet" in b, "Confirmed" in b or "Done" in b or "Reported" in b],
          [True, True, True, False])
    nxt(pg)
    clock = pg.evaluate("document.querySelector('#demo .dr-now') ? document.querySelector('#demo .dr-now').textContent : ''")
    rows = pg.evaluate("[...document.querySelectorAll('#sp-wkdiary .sp-wkhrow')].map(r => r.dataset.shift)")
    L = pg.evaluate(LINE)
    check(f"{tag}7. Next: Fri 14:00, the Fri 14:00 row is by the hour, Fri 06:00 is a row of cards again",
          [clock.startswith("Fri 14:00"), rows, pg.evaluate("!!document.querySelector('.sp-wkrow[data-shift=\"0\"] .pl-task:not(.sp-wkhb)')")], [True, ["1"], True])
    check(f"{tag}7. the line at the top of the Fri 14:00 grid", bool(L and near(L["line"], L["top"] + 1) and L["pill"] == "14:00"), True)


def part_open_and_2(b):
    print("\n== 1, 2, 3: the page as it opens, the Fri 06:00 row by the hour, the popover")
    old = fresh(b, page=BEFORE)
    pg = fresh(b)
    check("1. 'By the hour' is off when the page opens, beside the range picker",
          pg.evaluate("(b => b && [b.getAttribute('aria-pressed'), b.textContent, b.previousElementSibling.querySelector('#sp-wkrange') !== null])(document.getElementById('sp-wkhours'))"),
          ["false", "By the hour", True])
    a0, b0 = old.evaluate(MARKUP), pg.evaluate(MARKUP)
    check("1. the page's markup is the clock build's, character for character, but for the button", b0.count(BTN) == 1 and b0.replace(BTN, "") == a0, True)
    old.context.close()
    point2(pg, "")
    pg.click('.sp-wkhb[data-wk="fwd:0"]')
    wait(pg, 400)
    check("3. a press on the block opens its popover: 'Estimated 09:00 to 13:00' near its top",
          pg.evaluate("[document.getElementById('sp-wkdh').textContent, (e => e && e.textContent)(document.querySelector('#sp-wkdetail .sp-wkhpop'))]"),
          ["Check 30 forward locations", "Estimated 09:00 to 13:00"])
    pg.keyboard.press("Escape")
    pg.wait_for_timeout(300)
    check("2. a row drawn by the hour has no 'New job' slot (step 31: the box became the slot), and only the running row is drawn so",
          pg.evaluate("[document.querySelectorAll('.sp-wkhrow .sp-wkslot').length, document.querySelectorAll('.sp-wkhrow').length]"), [0, 1])
    pg.context.close()


def part_scan_job(b):
    print("\n== 4, 5: a robot scan that moves the check; her own job beside it")
    old = fresh(b, page=BEFORE)
    pg = fresh(b)
    new_scan(old)
    new_scan(pg)
    check("4. with the switch off, the form's 'What it changes' is the step 24 page's, word for word",
          pg.evaluate("document.querySelector('#sp-wkdetail .sp-wkfwhat').innerHTML") == old.evaluate("document.querySelector('#sp-wkdetail .sp-wkfwhat').innerHTML"), True)
    old.context.close()
    pg.keyboard.press("Escape")
    pg.wait_for_timeout(400)
    hours(pg)
    new_scan(pg)
    first = pg.evaluate("(e => e && e.innerText.replace(/\\s+/g, ' '))(document.querySelector('#sp-wkdetail .sp-wkulines li'))") or ""
    check("4. before it is added, the list starts: Check 30 forward locations, starts 10:00, 1 h later", first, contains=["Check 30 forward locations", "starts 10:00, 1 h later"])
    check("4. before it is added, it shows in the grid as a dashed band, 09:00 to 10:00",
          pg.evaluate("(e => e && [e.dataset.from, e.dataset.to])(document.querySelector('.sp-wkhgrid .sp-wkhscan.sp-wkhnew'))"), ["9", "10"])
    add(pg)
    band = pg.evaluate("(e => e && [e.dataset.from, e.dataset.to, e.textContent])(document.querySelector('.sp-wkhlane[data-lane=fwd] .sp-wkhscan'))")
    check("4. added: the scan's band from 09:00 to 10:00, 'Trucks keep out.'", band, ["9", "10", "Robot scan, 09:00 to 10:00. Trucks keep out."])
    check("4. the check from 10:00 to 14:00", pg.evaluate(BLOCK, "fwd:0"), ["10", "14", "estimated", "false"])
    check("4. it says 'Starts 10:00, after the scan.' and no conflict is shown",
          pg.evaluate("[(e => e && e.textContent)(document.querySelector('.sp-wkhb[data-wk=\"fwd:0\"] .sp-wkhwhy')), document.querySelectorAll('.sp-wkhgrid .sp-wkhover, .sp-wkhgrid .sp-wkhend').length]"),
          ["Starts 10:00, after the scan.", 0])
    pg.context.close()
    pg = fresh(b)
    hours(pg)
    open_new(pg)
    pg.fill("#sp-wkf-name", "Sweep the forward aisles")
    field(pg, "lane", "fwd")
    field(pg, "shift", 0)
    step_to(pg, "people", 1)
    step_to(pg, "hours", 2)
    add(pg)
    j = pg.evaluate("(e => e && [e.dataset.wk, e.dataset.from, e.dataset.to])(document.querySelector('.sp-wkhlane[data-lane=fwd] .sp-wkhb:not([data-wk=\"fwd:0\"])'))")
    check("5. her job stands from 09:00 to 11:00", j and j[1:], ["9", "11"])
    lane, mine, chk = pg.evaluate(BOX, ".sp-wkhlane[data-lane=fwd]"), pg.evaluate(BOX, f'.sp-wkhb[data-wk="{j[0] if j else "x"}"]'), pg.evaluate(BOX, '.sp-wkhb[data-wk="fwd:0"]')
    half = lane and lane["w"] / 2
    check("5. beside the check, each at half the lane's width", bool(lane and mine and chk and abs(mine["w"] + 8 - half) <= 2 and abs(chk["w"] + 8 - half) <= 2 and (mine["l"] >= chk["r"] or chk["l"] >= mine["r"])), True)
    check("5. the check keeps its hours", pg.evaluate(BLOCK, "fwd:0"), ["9", "13", "estimated", "false"])
    check("5. the people's lane: 1 driver for each, side by side",
          pg.evaluate("[...document.querySelectorAll('.sp-wkhppl .sp-wkhp')].map(e => e.textContent + ' ' + e.dataset.from + '-' + e.dataset.to).sort()"), ["1 driver 9-11", "1 driver 9-13"])
    pg.context.close()


def part_time(b):
    print("\n== 6, 7, 8, 9: the line through the hours, the handover, the ranges, Sunday")
    pg = fresh(b)
    point6_7(pg, "")
    rng(pg, "deadline")
    check("8. 'To Mon 06:00' with the switch on: only the running row is by the hour",
          pg.evaluate("[document.querySelectorAll('#sp-wkdiary .sp-wkhrow').length, [...document.querySelectorAll('#sp-wkdiary .sp-wkrow')].filter(r => !r.hidden).length > 5]"), [1, True])
    goto(pg, 50.5)
    band = pg.evaluate("(e => e && [e.dataset.from, e.dataset.to])(document.querySelector('.sp-wkhrow[data-shift=\"5\"] .sp-wkhscan[data-scan=\"scan:1:fwd\"]'))")
    check("9. Sun 02:30: the Sat 22:00 row by the hour, the forward scan's band over 02:00 to 03:00", band, ["50", "51"])
    s, L = pg.evaluate(BOX, '.sp-wkhscan[data-scan="scan:1:fwd"]'), pg.evaluate(LINE)
    check("9. the line halfway down the band", bool(s and L and near(L["line"], (s["t"] - 1 + s["b"] + 1) / 2)), True)
    pg.context.close()


def part_off(b):
    print("\n== 10: turned off, the plan is the step 24 page's")
    for t in (None, 50.5):
        old, pg = fresh(b, page=BEFORE), fresh(b)
        for p in (old, pg):
            if t is not None:
                send(p)
                goto(p, t)
        hours(pg)
        hours(pg)
        same = old.evaluate(DIARY) == pg.evaluate(DIARY)
        check(f"10. on and off again at {'Fri 09:00' if t is None else 'Sun 02:30'}: the plan's markup is the step 24 page's", same, True)
        check(f"10. and the switch says off", pg.evaluate("document.getElementById('sp-wkhours').getAttribute('aria-pressed')"), "false")
        old.context.close()
        pg.context.close()


def part_layer(b):
    print("\n== 11: the timing layer on the four proposed plans as they open")
    src = PAGE.read_text(encoding="utf-8")
    hook = "window.__wk27=o=>{const W={...wk,opt:o,sent:null,ans:{},ev:[],mine:null},T=wkTimes(wkRun(W,WK_NOW));return {conflicts:T.conflicts,shifts:T.shifts.map(s=>s.items.map(x=>[x.key,x.kind,x.lane,x.from,x.to,x.basis,x.fixed,x.takes.drivers,x.moved?x.moved.kind:'',x.closes]))}};window.__wkTick=t=>wkHoursTick(t);\nfunction wkRow("
    ok = src.count("\nfunction wkRow(") == 1
    check("11. the page has one wkRow to hook beside", ok, True)
    if not ok:
        return
    with tempfile.TemporaryDirectory() as d:
        f = pathlib.Path(d) / "hooked.html"
        f.write_text(src.replace("\nfunction wkRow(", "\n" + hook, 1), encoding="utf-8")
        pg = fresh(b, page=f)
        for o, name in (("B", "Forward zone first"), ("A", "Count first"), ("C", "Re-slot and inbound"), ("D", "Inbound only")):
            r = pg.evaluate("o => window.__wk27(o)", o)
            check(f"11. {name}: no conflict", r["conflicts"], [])
            if "-v" in sys.argv:
                for i, s in enumerate(r["shifts"]):
                    print(f"        shift {i}: " + "; ".join(f"{x[0]} {x[3]:g}-{x[4]:g} {x[5]} drivers {x[7]} closes {x[9]}" for x in s))
        # wkHoursTick places the line and the hatch for a time without drawing the row again
        hours(pg)
        pg.evaluate("document.querySelector('.sp-wkhgrid').__same = 1")
        pg.evaluate("window.__wkTick(11.75)")
        L = pg.evaluate(LINE)
        check("6. wkHoursTick(11:45): the same grid, the line three quarters from 11:00 to 12:00, the hatch to it, the pill 11:45",
              [pg.evaluate("document.querySelector('.sp-wkhgrid').__same === 1"), bool(L and near(L["line"], L["labels"][5] + .75 * (L["labels"][6] - L["labels"][5]))),
               bool(L and near(L["hatch"], L["line"])), L and L["pill"]], [True, True, True, "11:45"])
        pg.context.close()


def part_small(b):
    print("\n== 12: 1280 by 800, nothing overlaps or is cut off, no sideways scroll")
    pg = fresh(b, w=1280, h=800)
    hours(pg)
    r = pg.evaluate("""() => {const out = [], g = document.querySelector('.sp-wkhgrid');
      for (const ln of g.querySelectorAll('.sp-wkhlane')) {const lr = ln.getBoundingClientRect(), bs = [...ln.querySelectorAll('.sp-wkhb, .sp-wkhp')].map(e => e.getBoundingClientRect());
        bs.forEach((x, k) => {if (x.left < lr.left - .5 || x.right > lr.right + .5) out.push('out of its lane');
          bs.slice(k + 1).forEach(y => {if (x.left < y.right - .5 && y.left < x.right - .5 && x.top < y.bottom - .5 && y.top < x.bottom - .5) out.push('two blocks overlap')})})}
      for (const e of g.querySelectorAll('.sp-wkhb')) {const t = e.querySelector('b').getBoundingClientRect(), r = e.getBoundingClientRect(); if (t.bottom > r.bottom + .5 || t.right > r.right + .5) out.push('a title cut off')}
      const gr = g.getBoundingClientRect(), nx = g.closest('.sp-wkrow').nextElementSibling; if (nx && !nx.hidden && nx.getBoundingClientRect().top < gr.bottom - .5) out.push('the grid runs under the next row');
      if (document.documentElement.scrollWidth > innerWidth) out.push('sideways scroll');
      return out}""")
    check("12. nothing overlaps or is cut off, no sideways scroll", r, [])
    pg.context.close()


def part_switch(b):
    print("\n== 14: the switch")
    pg = fresh(b)
    hours(pg)
    pg.click("#sp-level [data-level=area]")
    wait(pg, 700)
    check("at Area the switch is not shown", pg.evaluate("!!document.getElementById('sp-wkhours')"), False)
    pg.click("#sp-level [data-level=site]")
    wait(pg, 700)
    check("back at Site it is shown, still on, and the row is by the hour",
          pg.evaluate("[(b => b && b.getAttribute('aria-pressed'))(document.getElementById('sp-wkhours')), document.querySelectorAll('.sp-wkhrow').length]"), ["true", 1])
    rng(pg, "deadline")
    pg.evaluate("scrollTo(0, 0)")
    pg.click("#sp-wkplan1")
    pg.wait_for_timeout(300)
    pg.click("#sp-wkplans tr.sp-wkplr:has-text('Count first')")
    wait(pg, 700)
    check("it keeps its state through the range and the plan",
          pg.evaluate("[document.getElementById('sp-wkhours').getAttribute('aria-pressed'), document.querySelectorAll('.sp-wkhrow').length]"), ["true", 1])
    pg.click("#demo [data-act=reset]")
    wait(pg, 700)
    check("Restart puts it off", pg.evaluate("[(b => b && b.getAttribute('aria-pressed'))(document.getElementById('sp-wkhours')), document.querySelectorAll('.sp-wkhrow').length]"), ["false", 0])
    pg.context.close()


def part_motion(b):
    print("\n== 13: points 2, 6 and 7 with motion")
    pg = fresh(b, reduced=False)
    point2(pg, "motion: ")
    pg.context.close()
    pg = fresh(b, reduced=False)
    point6_7(pg, "motion: ")
    pg.context.close()


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        for part in (part_open_and_2, part_scan_job, part_time, part_off, part_layer, part_small, part_switch, part_motion):
            part(b)
        b.close()
    check("14. no page errors", ERRORS, [])
    print(f"\n{sum(results)} of {len(results)} checks passed")
    sys.exit(0 if all(results) else 1)


if __name__ == "__main__":
    main()
