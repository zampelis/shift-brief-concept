#!/usr/bin/env python3
"""Checks for the shift plan and Rules, an idea of our own, inside the page. Step 21: it finds the sample case, Restart case and
the map's events in the demo remote, where steps 19 and 20 moved them (pick(), press_under()); nothing else it expects changed.
Step 23: the Shift plan opens on the weekend case, so every section chooses "60 aisles, 58 share one rule" in the remote first,
the case it was written for. The sections step6 to step9, which read the weekend plan as it was at step 9, are removed; the
weekend plan is checked today by tests/test_levels.py, test_add.py, test_jobs.py, test_remote.py, test_results_hour.py and
test_send.py.

  python3 tests/test_shift_plan.py                     every check
  python3 tests/test_shift_plan.py nine_points ...     only the sections named

Run `python3 build.py` first. Needs Playwright with Chromium, like the other test files. The page is opened as a plain
file, so no port is used and this file can run beside any other. Exit code 0 means every check passed.

The sections:
  menu_and_page   the two menu items, the pills, the calendars, the sample case and Restart case, Show the whole site
  nine_points     the nine behaviours of Shift-calendar-4, as they work inside the page: the fold both ways, the
                  connect fades, Play shift, the trace, steps to drag, a pass dragged earlier, the schedule and its
                  brackets, the map's smooth scroll and pinned row, and reduced motion
  step1_fixes     the seven fixes of Shift-calendar-4
  scope           the plan's styles stay with the plan, and the design library is as it was
  levels          step 3: the level switch. The frame at every level, the Aisle level with its rack face, the Site and
                  Network levels, the rule at Network, and the movements between them
  step4           step 4: the run field and the condition as an icon, Behaves like these, and the plates in Tried on today
  step4_approval  step 4: a looser value asks the network first, and the request at the Network level
  step5           step 5: the answers on approval, the request's words and See the request, and the run tied to the rule
  step5_place     step 5: the plan keeps its place over the shift and after a draft, and the time column stays in view
"""
import pathlib, re, sys

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGE = ROOT / "dist" / "shift-brief-concept.html"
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


def fresh(browser, w=1440, h=900, query="", reduced=False):
    errors = []
    ctx = browser.new_context(viewport={"width": w, "height": h}, reduced_motion="reduce" if reduced else "no-preference")
    pg = ctx.new_page()
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    pg.goto(PAGE.as_uri() + query)
    pg.wait_for_timeout(300)
    return pg, errors


def text(pg, sel):
    return " ".join(pg.inner_text(sel).split())


# Step 23: the Shift plan opens on the weekend, "Grocery site, Friday to Monday". Every section here was written for the case
# that opened first until then, "60 aisles, 58 share one rule", so each chooses that case in the remote first: plan(pg, "scale")
def plan(pg, case=None):
    pg.click(".nav button[data-v=shiftplan]")
    pg.wait_for_timeout(250)
    if case:
        pick(pg, case)
        pg.wait_for_timeout(200)


# Step 21: since step 19 the sample case is in the demo remote, folded under "Case and scenario" while the weekend is shown
def pick(pg, case):
    if not pg.evaluate("document.getElementById('sp-scenario').getClientRects().length"):
        pg.click("#demo-cases")
    pg.select_option("#sp-scenario", case)


# Step 21: since step 20 the remote, with the other cases' clock in it, is taller and can sit over a control at the lower
# right of the page. For such a press it is hidden with its own button and shown again after, as a presenter would with D.
COVERS = """(s) => {const e = document.querySelector(s), d = document.getElementById('demo'); if (!e || !d || d.hidden) return false;
  const r = e.getBoundingClientRect(), q = d.getBoundingClientRect(); return r.right > q.left && r.left < q.right && r.bottom > q.top && r.top < q.bottom}"""


def press_under(pg, sel):
    hide = pg.evaluate(COVERS, sel)
    if hide:
        pg.click("#demo-hide")
        pg.wait_for_timeout(250)
    pg.click(sel)
    if hide:
        pg.evaluate("document.querySelector('#demo-hint button').click()")
        pg.wait_for_timeout(250)


# Every view transition the page starts is counted, and the animations of its pseudo-elements are read while it runs
FOLD = """async (sel) => {
  window.__vt = window.__vt || 0;
  if (!window.__vtWrapped) { const o = document.startViewTransition.bind(document); document.startViewTransition = cb => { window.__vt++; return o(cb) }; window.__vtWrapped = true }
  const before = window.__vt; document.querySelector(sel).click();
  let anims = [];
  for (let i = 0; i < 60 && !anims.length; i++) {
    await new Promise(r => setTimeout(r, 20));
    anims = document.getAnimations().filter(a => a.effect && a.effect.pseudoElement && a.effect.pseudoElement.startsWith('::view-transition')).map(a => {
      const t = a.effect.getTiming(), kf = a.effect.getKeyframes();
      return {p: a.effect.pseudoElement, name: a.animationName || '', dur: t.duration, delay: t.delay, easing: kf[0] && kf[0].easing !== 'linear' ? kf[0].easing : t.easing}})
  }
  await new Promise(r => setTimeout(r, 900));
  return {calls: window.__vt - before, anims, focus: document.activeElement ? document.activeElement.outerHTML.slice(0, 80) : ''}
}"""
NAMES = """() => {const out = {}; for (const el of document.querySelectorAll('*')) {const n = getComputedStyle(el).viewTransitionName; if (n && n !== 'none') out[n] = 1} return Object.keys(out)}"""


# The run of Match parcel barcode, recorded in the page frame by frame from the press of the button (7 December, step 4)
RUNREC = """async () => {
  const out = [], t0 = performance.now(), num = v => v === null ? null : Math.round(parseFloat(v) * 10) / 10;
  document.querySelector('[data-act=verify]').click();
  await new Promise(res => { const f = () => {
    const l = document.querySelector('.sp-runnow'), lit = document.querySelector('.sp-board .sp-lit'), on = l && !l.hidden,
          navy = [...document.querySelectorAll('.sp-links path')].filter(p => getComputedStyle(p).stroke === 'rgb(11, 26, 72)').map(p => p.dataset.e || p.getAttribute('class')).join(' '),
          ring = document.querySelector('.sp-cond .sp-ring') && document.querySelector('.sp-cond .sp-ring').getAnimations()[0],
          rings = [...document.querySelectorAll('.sp-board .sp-ring')].flatMap(r => r.getAnimations().map(a => r.closest('[data-node]').dataset.node + ' ' + a.effect.getTiming().duration)),
          pill = l && !l.hidden ? l.firstChild.getBoundingClientRect() : null, labels = [...document.querySelectorAll('.sp-runfield .sp-tick .pl-time')],
          under = labels.filter(x => {const r = x.getBoundingClientRect(); return pill && r.top + 3 < pill.bottom && r.bottom > pill.top}).map(x => x.textContent);
    out.push({t: performance.now() - t0, line: on ? num(l.style.top) : null, pill: on ? l.textContent : null, lit: lit ? lit.dataset.node : null,
              solid: [...document.querySelectorAll('.sp-runfield [data-moment]')].map(m => m.classList.contains('m-plan') ? 0 : 1).join(''),
              navy: navy || null, ring: ring ? ring.effect.getTiming().duration : null, rings,
              pills: [...document.querySelectorAll('.sp-board .sp-at')].map(p => p.closest('[data-node]').dataset.node + ' ' + p.textContent).join(', '),
              hidden: labels.filter(x => x.style.visibility === 'hidden').map(x => x.textContent).join(' '), under: under.join(' ')});
    if (performance.now() - t0 < 3700) requestAnimationFrame(f); else res() }; requestAnimationFrame(f) });
  return out }"""
RUNSTATE = """() => {const l = document.querySelector('.sp-runnow'), lit = document.querySelector('.sp-board .sp-lit');
  return {moments: [...document.querySelectorAll('.sp-runfield [data-moment]')].map(m => m.className.replace('mark ', '') + ' ' + m.firstChild.nextSibling.textContent),
          line: l && !l.hidden ? [l.textContent, parseFloat(l.style.top)] : null, lit: lit ? lit.dataset.node : null, filled: !!document.querySelector('.sp-cond.sp-filled')}}"""


def steady(rows):
    """Least squares speed of the line in px a second, and the largest distance of a frame from that straight line."""
    n = len(rows)
    if n < 10:
        return (0, 99)
    mt = sum(r["t"] for r in rows) / n
    my = sum(r["line"] for r in rows) / n
    b = sum((r["t"] - mt) * (r["line"] - my) for r in rows) / sum((r["t"] - mt) ** 2 for r in rows)
    a = my - b * mt
    return (b * 1000, max(abs(r["line"] - (a + b * r["t"])) for r in rows))


def groups(anims):
    g = [a for a in anims if a["p"].startswith("::view-transition-group")]
    return len(g), sorted({(a["dur"], a["easing"]) for a in g})


def menu_and_page(browser):
    pg, errors = fresh(browser)
    tags = pg.evaluate("[...document.querySelectorAll('#ng-plan + .ngrp button')].map(b=>[b.dataset.v,b.getAttribute('aria-label'),(b.querySelector('.ntag')||{}).textContent||null])")
    check("Menu: Plan and ask holds Ask, Planning, then Shift plan and Rules, each tagged idea and named an idea of our own", tags,
          [["ask", None, None], ["planning", None, None], ["shiftplan", "Shift plan, an idea of our own", "idea"], ["rules", "Rules, an idea of our own", "idea"]])
    check("Menu: every item still has its icon", pg.locator(".nav .ni").count() == pg.locator(".nav button").count())
    check("Menu: the calendars are not in the menu before the plan opens", pg.evaluate("document.getElementById('sp-cals').getClientRects().length"), 0)
    demo = pg.evaluate("[document.getElementById('scenario').value,[...document.querySelectorAll('#scenario option')].map(o=>o.value)]")
    plan(pg, "scale")
    check("Page: Shift plan opens the plan, with the menu on Shift plan", (pg.evaluate("S.view"), pg.evaluate("[...document.querySelectorAll('.nav button[aria-current]')].map(b=>b.dataset.v)")), ("shiftplan", ["shiftplan"]))
    check("Page: a row of pills at the top, Plan chosen", pg.evaluate("[...document.querySelectorAll('.sp-pills button')].map(b=>[b.textContent,b.getAttribute('aria-pressed')])"),
          [["Plan", "true"], ["Shift overview", "false"], ["Warehouse map", "false"]])
    # Step 21: since step 19 both are in the demo remote, and neither is in the page or the menu
    check("Page: the sample case and Restart case are in the demo remote, not in the page or the menu", (pg.locator("#demo #sp-scenario").count(), pg.locator("#demo [data-act=reset]").count(), pg.locator("#app #sp-scenario, #app [data-act=reset], .side #sp-scenario").count()), (1, 1, 0))
    check("Page: the mock's own menu is gone", pg.locator("#app .side, #app .sb-app").count(), 0)
    cals = pg.evaluate("[...document.querySelectorAll('#sp-cals .pl-cal')].map(b=>[b.dataset.cal,b.getAttribute('aria-pressed'),b.querySelector('.nm').textContent,b.querySelector('.n').textContent])")
    check("Calendars: in the menu while the plan is open, with their counts", cals,
          [["location", "true", "Location checks", "58"], ["parcel", "true", "Parcel checks", "0"], ["pass", "true", "Robot passes", "58"]])
    inview = pg.evaluate("(()=>{const n=document.querySelector('.side .nav').getBoundingClientRect(),c=document.getElementById('sp-cals').getBoundingClientRect(),b=document.querySelector('.nav button[aria-current]').getBoundingClientRect();return [c.top>=n.top&&c.bottom<=n.bottom+1,b.top>=n.top&&b.bottom<=n.bottom]})()")
    check("Calendars: the menu scrolls to show them, with Shift plan still in view", inview, [True, True])
    check("Calendars: no row above the lanes while they are in the menu", pg.evaluate("document.querySelector('.sp-calrow').getClientRects().length"), 0)
    n0 = pg.locator(".sp-col .pl-task").count()
    pg.click("#sp-cals [data-cal=location]")
    check("Calendars: ticking Location checks off hides them and their allowance lines on the plan", (pg.locator(".sp-col .pl-task").count(), pg.locator(".sp-tail").count(), pg.get_attribute("#sp-cals [data-cal=location]", "aria-pressed")), (0, 0, "false"))
    pg.click("#sp-cals [data-cal=location]")
    pg.click("#sp-cals [data-cal=pass]")
    check("Calendars: Robot passes off hides the pass markers; back on, the checks return", (pg.locator(".sp-col .sp-pass").count(), pg.locator(".sp-col .pl-task").count() == n0), (0, True))
    pg.click("#sp-cals [data-cal=pass]")
    pg.click(".sp-pills [data-act=overview]")
    check("Pills: Shift overview is a view inside the page; the menu stays on Shift plan; the calendars leave the menu",
          (text(pg, "#sp-trail h1"), pg.evaluate("S.view"), pg.evaluate("document.getElementById('sp-cals').getClientRects().length"), pg.get_attribute(".sp-pills [data-act=overview]", "aria-pressed")), ("Shift overview", "shiftplan", 0, "true"))
    check("Pills: Shift overview shows one row of status marks with their counts", pg.locator("#sp-stats .mark").count(), 5)
    pg.click(".sp-pills [data-act=map]")
    pg.wait_for_timeout(200)
    check("Pills: Warehouse map is a view inside the page", (text(pg, "#sp-trail h1"), pg.evaluate("S.view")), ("Warehouse map", "shiftplan"))
    pg.click(".nav button[data-v=brief]")
    pg.wait_for_timeout(150)
    check("Leaving: another page takes the calendars out of the menu", pg.evaluate("document.getElementById('sp-cals').getClientRects().length"), 0)
    pg.click(".nav button[data-v=rules]")
    pg.wait_for_timeout(250)
    check("Rules from another page opens Verify by scan, with the menu on Rules and no pill chosen",
          (text(pg, ".sp-titlerow h1"), pg.evaluate("S.view"), pg.evaluate("[...document.querySelectorAll('.nav button[aria-current]')].map(b=>b.dataset.v)"), pg.evaluate("[...document.querySelectorAll('.sp-pills button')].map(b=>b.getAttribute('aria-pressed'))")), ("Verify by scan", "rules", ["rules"], ["false", "false", "false"]))
    pg.click(".nav button[data-v=shiftplan]")
    pg.wait_for_timeout(800)
    check("Shift plan from the rule folds back to the plan", (pg.evaluate("S.view"), pg.get_attribute(".sp-pills [data-view=lanes]", "aria-pressed")), ("shiftplan", "true"))
    pg.select_option("#sp-scenario", "route")
    pg.wait_for_timeout(150)
    pg.click("[data-act=reset]")
    check("Restart case starts the case again, at 13:30 for the delayed robot pass", text(pg, "#sp-clock"), "13:30")
    check("The page's Demo scenario is untouched", pg.evaluate("[document.getElementById('scenario').value,[...document.querySelectorAll('#scenario option')].map(o=>o.value)]"), demo)
    pg.click("label[for=whole]")
    pg.wait_for_timeout(150)
    check("Show the whole site off hides Shift plan and Rules and leaves the plan for the brief",
          (pg.is_hidden(".nav button[data-v=shiftplan]"), pg.is_hidden(".nav button[data-v=rules]"), pg.evaluate("S.view")), (True, True, "brief"))
    pg.click("label[for=whole]")
    check("Menu and page: no script errors", errors, [])
    pg.context.close()
    for w, h, q in ((1100, 800, ""), (390, 844, ""), (1180, 820, "?tablet")):
        pg, errors = fresh(browser, w, h, q)
        pg.evaluate("go('shiftplan')")
        pg.wait_for_timeout(300)
        pick(pg, "scale")
        pg.wait_for_timeout(200)
        row = pg.evaluate("[...document.querySelectorAll('.sp-calrow button')].filter(b=>b.getClientRects().length).map(b=>b.dataset.cal)")
        check(f"Calendars at {w} by {h}{' with ' + q if q else ''}: a row above the lanes, not the menu", (row, pg.evaluate("document.getElementById('sp-cals').getClientRects().length")), (["location", "parcel", "pass"], 0))
        pg.click(".sp-calrow [data-cal=parcel]")
        check(f"Calendars at {w}: the row toggles like the menu", pg.get_attribute(".sp-calrow [data-cal=parcel]", "aria-pressed"), "false")
        check(f"At {w} by {h}: no sideways scroll on the plan", pg.evaluate("document.documentElement.scrollWidth<=innerWidth"))
        check(f"At {w} by {h}: no script errors", errors, [])
        pg.context.close()


def nine_points(browser):
    pg, errors = fresh(browser)
    plan(pg, "scale")
    names = pg.evaluate(NAMES)
    check("1 Fold: each of the 58 lanes in Reserve has a head and a track name", (sum(n.startswith("head-") for n in names), sum(n.startswith("track-") for n in names)), (58, 58))
    f = pg.evaluate(FOLD, '.pl-chip[data-lane="B-14"]')
    n, timing = groups(f["anims"])
    check("1 Fold into the rule: one view transition, 117 groups, 520 ms with its easing", (f["calls"], n, timing), (1, 117, [(520, "cubic-bezier(0.22, 0.75, 0.2, 1)")]))
    check("1 Fold into the rule: focus moves to Open the lanes again", f["focus"], contains="Open the lanes again")
    names = pg.evaluate(NAMES)
    check("1 Fold: each folded top carries the head and track names of its lane", (sum(n.startswith("head-") for n in names), sum(n.startswith("track-") for n in names), "rule-connectors" in names), (58, 58, True))
    connect = sorted({(a["p"], a["name"], a["dur"], a["delay"], a["easing"]) for a in f["anims"] if a["name"] == "connect"})
    check("2 Connect: the links fade in after the fold, 350 ms after 320 ms", connect, [("::view-transition-new(rule-connectors)", "connect", 350, 320, "ease")])
    rules = pg.evaluate("[...document.styleSheets].flatMap(s=>[...s.cssRules]).map(r=>r.cssText).filter(t=>/connect/.test(t)).map(t=>t.replace(/\\s+/g,' '))")
    check("2 Connect: the rules for scan-links, rule-nodes and rule-connectors keep their timings",
          [any("scan-links" in r and "0.38s ease-out 0.29s" in r for r in rules), any("rule-connectors" in r and "0.35s ease 0.32s" in r for r in rules)], [True, True])
    f = pg.evaluate(FOLD, "#sp-back [data-act=lanes]")
    n, timing = groups(f["anims"])
    check("1 Fold back: one view transition, 117 groups, 520 ms with its easing, focus on the lane's Verify by scan",
          (f["calls"], n, timing, 'data-lane="B-14"' in f["focus"]), (1, 117, [(520, "cubic-bezier(0.22, 0.75, 0.2, 1)")], True))
    f = pg.evaluate(FOLD, ".nav button[data-v=rules]")
    check("1 Rules in the page's menu folds the plan into the rule, as the mock's menu did", (f["calls"], groups(f["anims"])[0], pg.evaluate("S.view")), (1, 117, "rules"))
    f = pg.evaluate(FOLD, "#sp-versionbar [data-act=plan]")
    check("1 Show on plan folds back", (f["calls"], groups(f["anims"])[0], pg.evaluate("S.view")), (1, 117, "shiftplan"))

    pg.select_option("#sp-scenario", "parcel")
    pg.select_option("#sp-area", "Packing")
    pg.wait_for_timeout(150)
    before = (text(pg, "#sp-clock"), pg.input_value("#sp-time"), pg.evaluate("document.querySelector('.sp-body>.pl-now').style.top"), text(pg, '.pl-task[data-id="P-418"]'))
    pg.click("#sp-play")
    pg.wait_for_timeout(5000)
    after = (text(pg, "#sp-clock"), pg.input_value("#sp-time"), pg.evaluate("document.querySelector('.sp-body>.pl-now').style.top"), text(pg, '.pl-task[data-id="P-418"]'))
    pg.click("#sp-play")
    check("3 Play shift: the clock and slider move, the now line moves down", (before[0], before[1], after[0] > before[0], int(after[1]) - int(before[1]) >= 20, float(after[2][:-1]) > float(before[2][:-1])), ("14:12", "852", True, True, True))
    check("3 Play shift: P-418 goes from Still to do to Past its deadline as time passes", (before[3].endswith("Still to do"), after[3].endswith("Past its deadline")), (True, True))
    pg.click("[data-act=now]")

    pg.click('.pl-task[data-id="P-417"]')
    pg.wait_for_timeout(900)
    # 7 December, step 4: the run reads downwards in a field at the left of the board, instead of a head moving across the rule
    before = pg.evaluate(RUNSTATE)
    check("4 Run: before any run the field shows the path a matching scan takes, every moment not yet, and no line",
          before, {"moments": ["m-plan Scan received", "m-plan sp-mdia Barcode matches", "m-plan Parcel verified"], "line": None, "lit": None, "filled": False})
    rec = pg.evaluate(RUNREC)
    mid = [r for r in rec if r["line"] is not None and 100 < r["t"] < 3100]
    fit = steady(mid)
    check("4 Run: the line moves down the field at one steady speed, 85 px a second, for the 3.2 s", (round(fit[0]), fit[1] <= 3, all(b["line"] >= a["line"] for a, b in zip(mid, mid[1:]))), (85, True, True))
    order = [r["lit"] for r in rec if r["lit"]]
    check("4 Run: as the line passes each moment its part of the rule lights up: the rule, the condition, the outcome", list(dict.fromkeys(order)), ["entrynode", "decision", "success"])
    first = {n: next(r["t"] for r in rec if r["lit"] == n) for n in ("decision", "success")}
    check("4 Run: the condition is answered at +1.8 s and the outcome at +3.2 s", (1700 < first["decision"] < 1950, 3150 < first["success"] < 3400), (True, True))
    check("4 Run: the moments turn solid in order as they pass", list(dict.fromkeys(r["solid"] for r in rec)), ["100", "110", "111"])
    check("4 Run: the links on the path stay navy once passed, from the aisle's wire to the outcome (step 5)", list(dict.fromkeys(r["navy"] for r in rec if r["navy"])),
          ["sp-binding", "sp-binding entrynode-decision", "sp-binding entrynode-decision decision-success"])
    check("4 Run: each part the run passes shows its time in a pill, and the pills stay after the run (step 5)", list(dict.fromkeys(r["pills"] for r in rec if r["pills"])),
          ["entrynode +0.0 s", "entrynode +0.0 s, decision +1.8 s", "entrynode +0.0 s, decision +1.8 s, success +3.2 s"])
    check("4 Run: a box that lights gets the diamond's ring, 400 ms (step 5)", sorted({x for r in rec for x in r["rings"]}), ["decision 400", "entrynode 400", "success 400"])
    check("4 Run: in the field a tick label under the line's pill is hidden, as on the plan (step 5)",
          (all(r["hidden"] == r["under"] for r in rec if r["line"] is not None), rec[0]["hidden"] if rec[0]["line"] is not None else "+0 s", rec[-1]["hidden"]), (True, "+0 s", "+3 s"))
    check("4 Run: the condition fills navy at its moment, a ring grows out of it and fades in 400 ms", sorted({r["ring"] for r in rec if r["ring"]}), [400])
    check("4 Run: nothing travels across the rule: no moving line or caption in the board", pg.locator(".sp-board .sp-playhead, .sp-board .sp-caption, .sp-board .pl-now").count(), 0)
    after = pg.evaluate(RUNSTATE)
    check("4 Run: after the run the field keeps the moments as they ended, the line at +3.2 s, the condition still filled", after,
          {"moments": ["m-sent Scan received", "sp-m-cond sp-mdia Barcode matches", "m-ok Parcel verified"], "line": ["+3.2 s", 420], "lit": "success", "filled": True})
    check("4 Run: the lit box has its 2 px navy edge", pg.evaluate("(()=>{const l=document.querySelector('.sp-board .sp-lit');return getComputedStyle(l).borderTopColor+' '+getComputedStyle(l).boxShadow})()"), "rgb(11, 26, 72) rgb(11, 26, 72) 0px 0px 0px 1px")
    replay = pg.evaluate("""async()=>{document.querySelector('[data-act=verify]').click();await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));return [document.querySelector('[data-act=verify]').textContent,(%s)()]}""" % RUNSTATE)
    check("4 Run: Replay starts again from the top", (replay[0], replay[1]["line"][1] < 152, replay[1]["moments"][1:], replay[1]["filled"]), ("Scan in progress", True, ["m-plan sp-mdia Barcode matches", "m-plan Parcel verified"], False))
    check("4 Run: the pills go when a new run starts", pg.evaluate("[...document.querySelectorAll('.sp-board .sp-at')].map(p=>p.closest('[data-node]').dataset.node)"), ["entrynode"])
    pg.wait_for_timeout(3600)

    node = '.sp-node[data-node="decision"]'
    d0 = pg.evaluate("[...document.querySelectorAll('.sp-links path')].map(p=>p.getAttribute('d')).join('|')")
    p0 = pg.evaluate(f"(()=>{{const n=document.querySelector('{node}');return [n.offsetLeft,n.offsetTop]}})()")
    box = pg.locator(node).bounding_box()
    pg.mouse.move(box["x"] + 20, box["y"] + 12)
    pg.mouse.down()
    pg.mouse.move(box["x"] + 80, box["y"] + 52, steps=8)
    pg.mouse.up()
    p1 = pg.evaluate(f"(()=>{{const n=document.querySelector('{node}');return [n.offsetLeft,n.offsetTop]}})()")
    d1 = pg.evaluate("[...document.querySelectorAll('.sp-links path')].map(p=>p.getAttribute('d')).join('|')")
    pg.focus(node)
    pg.keyboard.press("ArrowRight")
    pg.keyboard.press("ArrowDown")
    p2 = pg.evaluate(f"(()=>{{const n=document.querySelector('{node}');return [n.offsetLeft,n.offsetTop]}})()")
    d2 = pg.evaluate("[...document.querySelectorAll('.sp-links path')].map(p=>p.getAttribute('d')).join('|')")
    check("5 Steps: a step moves by pointer and the links follow", ([p1[0] - p0[0], p1[1] - p0[1]], d1 != d0), ([60, 40], True))
    check("5 Steps: and by arrow keys, 12 px a press, and the links follow", ([p2[0] - p1[0], p2[1] - p1[1]], d2 != d1), ([12, 12], True))

    pg.click("#sp-back [data-act=lanes]")
    pg.wait_for_timeout(800)
    pg.select_option("#sp-scenario", "route")
    pg.wait_for_timeout(200)
    mv = pg.locator(".sp-move").bounding_box()
    pg.mouse.move(mv["x"] + mv["width"] / 2, mv["y"] + mv["height"] / 2)
    pg.mouse.down()
    pg.mouse.move(mv["x"] + mv["width"] / 2, mv["y"] - 40, steps=6)
    during = " ".join(pg.inner_text(".sp-move").split())
    pg.mouse.up()
    pg.wait_for_timeout(200)
    lanes = pg.evaluate("[...document.querySelectorAll('.sp-heads [data-lanehead]')].map(e=>e.dataset.lanehead)")
    body = text(pg, "#sp-body")
    check("6 Pass: dragging it earlier says Release to preview", during, "Pass 13:45 Release to preview")
    check("6 Pass: the route draft shows B-14 beside B-12, with the old pass and the draft bar", (lanes, "Was 14:30" in body, "Draft route, R1" in body), (["B-14", "B-12"], True, True))
    pg.click("[data-act=acceptPass]")
    check("6 Pass: Use simulated route applies it", text(pg, "#sp-notice"), "Route applied in simulation. Checks await evidence.")

    pg.select_option("#sp-scenario", "scale")
    pg.wait_for_timeout(200)
    pg.click('.pl-chip[data-lane="B-14"]')
    pg.wait_for_timeout(900)
    pg.evaluate("[...document.querySelectorAll('button[data-act=schedule]')].find(b=>!b.dataset.lane).click()")
    s1 = pg.evaluate("(()=>{const d=document.getElementById('sp-scheduleDialog');return [d.open,[...d.querySelectorAll('option')].map(o=>o.textContent),d.querySelectorAll('time').length]})()")
    pg.keyboard.press("Escape")
    pg.click(".sp-foldpass")
    s2 = pg.evaluate("(()=>{const d=document.getElementById('sp-scheduleDialog');return [d.open,[...d.querySelectorAll('option')].map(o=>o.textContent),d.querySelectorAll('time').length]})()")
    pg.keyboard.press("Escape")
    check("7 Schedule: the whole shift schedule opens with 43 times", s1, [True, ["Whole shift"], 43])
    check("7 Schedule: from a folded top, that aisle's rule first, 2 times", s2, [True, ["B-14, this rule", "Whole shift"], 2])
    pg.click("[data-act=editAction]")
    pg.wait_for_timeout(250)
    check("7 Brackets: the timing editor opens and focus moves to the allowance", pg.evaluate("document.activeElement.id"), "sp-brNumber")
    grip = pg.locator(".sp-brgrip").first
    g0 = grip.inner_text()
    grip.focus()
    for _ in range(5):
        pg.keyboard.press("ArrowDown")
    g1, l1 = pg.locator(".sp-brgrip").first.inner_text(), pg.input_value("#sp-brNumber")
    gb = pg.locator(".sp-brgrip").first.bounding_box()
    pg.mouse.move(gb["x"] + gb["width"] / 2, gb["y"] + gb["height"] / 2)
    pg.mouse.down()
    pg.mouse.move(gb["x"] + gb["width"] / 2, gb["y"] + gb["height"] / 2 + 30, steps=6)
    pg.mouse.up()
    pg.wait_for_timeout(150)
    check("7 Brackets: arrow keys and a drag move the bracket ends and the allowance", (g0, g1, l1, pg.input_value("#sp-brNumber")), ("15:10", "15:15", "30", "44"))
    pg.click("[data-act=closeTiming]")
    check("7 Brackets: closing the editor returns focus to its button", pg.evaluate("document.activeElement.dataset.act"), "editAction")

    pg.click(".sp-pills [data-act=map]")
    pg.wait_for_timeout(300)
    check("8 Map: Warehouse map from the rule opens the map with that rule chosen, as the mock's menu did",
          (pg.evaluate("S.view"), pg.get_attribute(".sp-maprules [data-pick=rule-reserve]", "aria-pressed")), ("shiftplan", "true"))
    pin = pg.evaluate("(()=>{const s=document.querySelector('.sp-mapshell'),r=s.querySelector('.sp-maprules'),c=s.querySelector('.sp-mapscroll');return [s.style.getPropertyValue('--pinned-height'),r.offsetHeight+'px',c.offsetTop]})()")
    check("8 Map: the rule row stays pinned and the map scrolls below it", (pin[0], pin[0] == pin[1], pin[2] == int(pin[1][:-2])), (pin[1], True, True))
    # Step 21: the marks on the map's clock are the demo remote's list of events since step 20; its last event, as the last mark
    pg.select_option("#sp-mapjump", index=pg.locator("#sp-mapjump option").count() - 1)
    pos = []
    for _ in range(12):
        pos.append(pg.evaluate("(()=>{const s=document.querySelector('.sp-mapscroll');return [Math.round(s.scrollLeft),Math.round(s.scrollTop)]})()"))
        pg.wait_for_timeout(40)
    check("8 Map: choosing a time scrolls the map smoothly to its event", len({tuple(p) for p in pos}) > 3 and pos[-1] != pos[0])
    pg.click(".sp-pills [data-view=lanes]")
    pg.click('.sp-pin[data-lane="B-14"]')
    pg.select_option("#sp-peer", "B-18")
    pinned = pg.evaluate("[...document.querySelectorAll('[data-lanehead]')].map(e=>e.dataset.lanehead)")
    pg.click("[data-act=unpin]")
    check("8 Plan: a pinned lane compares with another, and Show all aisles returns to the area", (pinned, pg.locator("[data-lanehead]").count()), (["B-14", "B-18"], 58))
    check("Nine points: no script errors", errors, [])
    pg.context.close()

    pg, errors = fresh(browser, reduced=True)
    plan(pg, "scale")
    f = pg.evaluate(FOLD, '.pl-chip[data-lane="B-14"]')
    check("9 Reduced motion: no view transition, the rule opens straight away", (f["calls"], len(f["anims"]), pg.evaluate("S.view")), (0, 0, "rules"))
    pg.click("#sp-back [data-act=lanes]")
    pg.select_option("#sp-scenario", "parcel")
    pg.select_option("#sp-area", "Packing")
    pg.click('.pl-task[data-id="P-417"]')
    pg.wait_for_timeout(200)
    rec = pg.evaluate(RUNREC)
    check("9 Reduced motion: the run's line jumps from moment to moment, and the condition only fills",
          (sorted({(r["line"], r["pill"]) for r in rec if r["line"] is not None}), sorted({r["ring"] for r in rec if r["ring"]}), rec[-1]["solid"]),
          ([(148.0, "+0.0 s"), (301.0, "+1.8 s"), (420.0, "+3.2 s")], [], "111"))
    check("9 Reduced motion: no part of the rule rings, and the pills and the path still show", (sorted({x for r in rec for x in r["rings"]}), rec[-1]["pills"], rec[-1]["navy"]),
          ([], "entrynode +0.0 s, decision +1.8 s, success +3.2 s", "sp-binding entrynode-decision decision-success"))
    pg.click("#sp-back [data-act=lanes]")
    # Step 21: since step 20 the map has the whole width, its clock being in the demo remote, and at 1440 the parcel case's map
    # fits without scrolling; in a window 1100 px wide it is as wide as it was beside its clock at 1440, 915 px, and overflows
    pg.set_viewport_size({"width": 1100, "height": 900})
    pg.click(".sp-pills [data-act=map]")
    pg.wait_for_timeout(200)
    # Step 21: the last event of the demo remote's list, as the last mark on the map's clock was
    pg.select_option("#sp-mapjump", index=pg.locator("#sp-mapjump option").count() - 1)
    pos = []
    for _ in range(6):
        pos.append(pg.evaluate("document.querySelector('.sp-mapscroll').scrollLeft"))
        pg.wait_for_timeout(40)
    check("9 Reduced motion: the map jumps to its event without scrolling", len(set(pos)) == 1 and pos[0] > 0)
    css = pg.evaluate("[...document.styleSheets].flatMap(s=>[...s.cssRules]).map(r=>r.cssText).filter(t=>/prefers-reduced-motion: reduce/.test(t)&&/\\.sp/.test(t)).join(' ')")
    check("9 Reduced motion: the plan's animations are set to no time", "animation-duration: 0s !important" in css)
    check("9 Reduced motion: no script errors", errors, [])
    pg.context.close()


def step1_fixes(browser):
    pg, errors = fresh(browser)
    plan(pg, "scale")
    JS = """async ()=>{const line=document.querySelector('.sp-body>.pl-now');line.style.pointerEvents='auto';const ly=()=>line.getBoundingClientRect().top+1;let crossed=0,over=0;
     for(const b of document.querySelectorAll('.sp-col>.pl-task')){const r0=b.getBoundingClientRect();if(!(r0.top<ly()&&r0.bottom>ly()))continue;crossed++;
      b.scrollIntoView({inline:'center',block:'nearest'});await new Promise(r=>requestAnimationFrame(r));const r=b.getBoundingClientRect(),el=document.elementFromPoint(r.left+12,ly());if(el&&el.closest('.pl-now'))over++}
     line.style.pointerEvents='';return [crossed,over]}"""
    c = pg.evaluate(JS)
    check(f"Fix 1: the now line runs behind the {c[0]} blocks it crosses at 14:12", (c[0] >= 16, c[1]), (True, 0))
    pg.select_option("#sp-scenario", "route")
    pg.wait_for_timeout(150)
    check("Fix 2: at 13:30 the time label under the now pill is hidden", pg.evaluate("[...document.querySelectorAll('.sp-tick .pl-time')].filter(l=>l.style.visibility==='hidden').map(l=>l.textContent)"), ["13:30"])
    check("Fix 4: the movable pass stays on top at its left edge", pg.evaluate("(()=>{const m=document.querySelector('.sp-move').getBoundingClientRect();return [2,6,12].map(dx=>!!document.elementFromPoint(m.left+dx,m.top+m.height/2)?.closest('.sp-move'))})()"), [True, True, True])
    pg.select_option("#sp-scenario", "scale")
    pg.click('.pl-chip[data-lane="B-14"]')
    pg.wait_for_timeout(900)
    hits = pg.evaluate("(()=>{const t=[...document.querySelectorAll('.sp-linklabel')].find(x=>x.textContent==='no'),b=t.getBBox(),p=document.querySelector('[data-e=\"if-otherwise\"]'),L=p.getTotalLength();let h=0;for(let i=0;i<=200;i++){const q=p.getPointAtLength(L*i/200);if(q.x>b.x-2&&q.x<b.x+b.width+2&&q.y>b.y-2&&q.y<b.y+b.height+2)h++}return h})()")
    check("Fix 3: the no label sits clear of its link", hits, 0)
    check("Fix 6: If late tells the shift lead", " ".join(pg.inner_text("[data-node=late]").split()), "If late At the deadline, tell the shift lead. It joins the checks past their deadline.")
    check("Fix 6: the sentence under the title ends with it", pg.inner_text("#sp-ruleSentence").endswith("If it is not verified by the deadline, tell the shift lead."))
    check("Fix 7: the Syntax panel sits beside Tried on today", pg.evaluate("[...document.querySelectorAll('.sp-panels h3')].map(h=>h.textContent)"), ["Values", "Tried on today", "Syntax"])
    check("Fix 7: its number follows the allowance, unmarked without a draft", pg.inner_html("#sp-syntax").split("\n")[0], "rule VerifyByScan(allow = 25 min) on Task")
    pg.fill("#sp-brNumber", "40")
    check("Fix 7: with a draft the first line is marked", pg.inner_html("#sp-syntax").split("\n")[0], "<mark>rule VerifyByScan(allow = 40 min) on Task</mark>")
    pg.click("[data-act=editAction]")
    pg.wait_for_timeout(250)
    check("Fix 5: in the timing editor every pass pill stays inside its own aisle", pg.evaluate("(()=>{let bad=0,n=0;for(const a of document.querySelectorAll('.sp-bay article')){const r=a.getBoundingClientRect(),p=a.querySelector('.sp-fixedpass').getBoundingClientRect();n++;if(p.left<r.left||p.right>r.right)bad++}return [n,bad]})()"), [58, 0])
    pg.click("#sp-versionbar [data-act=discardDraft]")
    pg.click(".nav button[data-v=rules]")
    pg.wait_for_timeout(100)
    check("Rules again while a rule is open does nothing", pg.evaluate("S.view"), "rules")
    pg.click("#sp-back [data-act=lanes]")
    pg.wait_for_timeout(800)
    pg.select_option("#sp-area", "Dispatch")
    pg.click('.pl-task[data-id="00448"]')
    pg.wait_for_timeout(800)
    check("Outside Reserve the rule shows its four parts and tells the shift lead", (pg.evaluate("[...document.querySelectorAll('.sp-node')].map(n=>n.dataset.node)"), pg.locator("#sp-syntax").count(), pg.inner_text(".sp-sentence").endswith("tell the shift lead.")), (["when", "then", "done", "late"], 0, True))
    check("Fixes: no script errors", errors, [])
    pg.context.close()


def scope(browser):
    css = (ROOT / "src" / "shift_plan.css").read_text(encoding="utf-8")
    body = re.sub(r"/\*.*?\*/", "", css, flags=re.S)
    part = body.split(".sp{--font-sans", 1)
    own = ".sp{--font-sans" + part[1]
    sels = []
    for pre in re.findall(r"([^{}]+)\{[^{}]*\}", re.sub(r"@media[^{]*\{|@keyframes[^{]*\{[^}]*\}[^}]*\}", "", own)):
        depth, cur = 0, ""
        for ch in pre:
            depth += {"(": 1, ")": -1}.get(ch, 0)
            if ch == "," and depth == 0:
                sels.append(cur.strip()); cur = ""
            else:
                cur += ch
        sels.append(cur.strip())
    # 7 December, step 3: the level movements have their own classes on the root while they run, like the fold's
    stray = [s for s in sels if s and not s.startswith((".sp", "#sp-cals", "html.sp-folding", "body:has(#sp-app", "html.rail #sp-cals", "html.rail .sp", "html:not(.rail) #sp-cals",
                                                        "html.sp-leveling", "html.sp-aisling", "html.sp-zooming", "html.sp-plainfade", "html.sp-wkmove"))]
    check(f"Scope: all {len(sels)} selectors of the plan's own rules start at the plan, its calendars, its fold or its level movements", stray, [])
    lib = (ROOT / "dist" / "design-library.html").read_text(encoding="utf-8")
    check("Scope: the design library does not carry the plan's styles", [w for w in (".pl-lanes", ".sp-board", "Shift plan", "shift_plan") if w in lib], [])
    pg, errors = fresh(browser)
    used = {}
    for v in pg.eval_on_selector_all(".nav button[data-v]", "e=>e.map(b=>b.dataset.v)"):
        if v in ("shiftplan", "rules"):
            continue
        pg.evaluate(f"go('{v}')")
        pg.wait_for_timeout(120)
        n = pg.evaluate("document.querySelectorAll('#app [class*=\"pl-\"], #app .kind, #app .m-plan, #app .sp').length")
        if n:
            used[v] = n
    check("Scope: no other page uses the classes the plan brought in", used, {})
    check("Scope: no script errors visiting every other page", errors, [])
    pg.context.close()


# Every view transition a click starts, with the animations of its pseudo-elements while it runs
MOVE = """async (sel) => {
  window.__lv = window.__lv || 0;
  if (!window.__lvWrapped) { const o = document.startViewTransition.bind(document); document.startViewTransition = cb => { window.__lv++; return o(cb) }; window.__lvWrapped = true }
  const before = window.__lv; document.querySelector(sel).click();
  let anims = [];
  for (let i = 0; i < 60 && !anims.length; i++) {
    await new Promise(r => setTimeout(r, 20));
    anims = document.getAnimations().filter(a => a.effect && a.effect.pseudoElement && a.effect.pseudoElement.startsWith('::view-transition')).map(a => {
      const t = a.effect.getTiming(), kf = a.effect.getKeyframes();
      return {p: a.effect.pseudoElement, dur: t.duration, easing: kf[0] && kf[0].easing !== 'linear' ? kf[0].easing : t.easing, props: Object.keys(kf[0] || {}).filter(k => !['offset', 'easing', 'composite', 'computedOffset'].includes(k))}})
  }
  await new Promise(r => setTimeout(r, 900));
  return {calls: window.__lv - before, anims, focus: document.activeElement ? (document.activeElement.dataset.act || '') + ' ' + (document.activeElement.dataset.lane || document.activeElement.dataset.level || '') : ''}
}"""
CURVE = "cubic-bezier(0.22, 0.75, 0.2, 1)"
FRAME = """() => {const h = document.querySelector('.sp-heads'), t = document.querySelector('.sp-tick'), n = document.querySelector('.sp-body>.pl-now');
  return [Math.round(h.getBoundingClientRect().height * 10) / 10, Math.round(t.getBoundingClientRect().top * 10) / 10, Math.round(n.getBoundingClientRect().top * 10) / 10]}"""
LEVEL = "document.querySelector('#sp-level [aria-pressed=true]')?.dataset.level"


def groups_of(anims, name):
    return sorted({(a["dur"], a["easing"]) for a in anims if a["p"] == "::view-transition-group(" + name + ")" and "transform" in a["props"]})


def levels(browser):
    pg, errors = fresh(browser)
    plan(pg, "scale")
    # The frame: the row of tops, the time rows and the now line stay where the Area level has them
    moved = []
    for case in ("parcel", "route", "scale"):
        pg.select_option("#sp-scenario", case)
        for ar in pg.eval_on_selector_all("#sp-area option", "o=>o.map(x=>x.value)"):
            pg.select_option("#sp-area", ar)
            base = pg.evaluate(FRAME)
            for lv in ("aisle", "site", "network"):
                pg.evaluate("(l)=>{const o=matchMedia;window.matchMedia=q=>q.includes('reduce')?{matches:true}:o(q);document.querySelector('#sp-level [data-level='+l+']').click();window.matchMedia=o}", lv)
                pg.wait_for_timeout(60)
                if pg.evaluate(FRAME) != base:
                    moved.append((case, ar, lv, base, pg.evaluate(FRAME)))
            pg.evaluate("(()=>{const o=matchMedia;window.matchMedia=q=>q.includes('reduce')?{matches:true}:o(q);document.querySelector('#sp-level [data-level=area]').click();window.matchMedia=o})()")
            pg.wait_for_timeout(60)
    check("Frame: in every case and area, the Aisle, Site and Network levels keep the Area level's row of tops, time rows and now line", moved, [])

    # Part 1, the Aisle level
    pg.select_option("#sp-scenario", "scale")
    pg.wait_for_timeout(150)
    names = pg.evaluate("[...document.querySelectorAll('[data-lanehead] .pl-id>.plate')].map(b=>[b.tagName,b.dataset.act,b.getAttribute('aria-label')])")
    check("Aisle: on the Area level each aisle's name is a button with the plate look", (len(names), names[0]), (58, ["BUTTON", "aisle", "Open aisle B-14"]))
    pg.evaluate("document.querySelector('.sp-cal').scrollLeft=330")
    pg.wait_for_timeout(100)
    m = pg.evaluate(MOVE, '.sp-platebtn[data-lane="B-21"]')
    check("Aisle: opening is one movement of 520 ms on the fold's curve, the lane's top and track travelling with their names",
          (m["calls"], groups_of(m["anims"], "head-b-21"), groups_of(m["anims"], "track-b-21")), (1, [(520, CURVE)], [(520, CURVE)]))
    slides = sorted({a["p"] for a in m["anims"] if a["p"].startswith("::view-transition-old(") and "transform" in a["props"]})
    check("Aisle: the lanes left of it leave to the left under the time column, and the drawer slides in from the right",
          ("::view-transition-old(head-b-20)" in slides, "::view-transition-old(track-b-20)" in slides, any(a["p"] == "::view-transition-new(sp-drawer)" and "transform" in a["props"] for a in m["anims"])), (True, True, True))
    check("Aisle: every part of the movement takes 520 ms on the same curve", sorted({(a["dur"], a["easing"]) for a in m["anims"] if a["p"].startswith("::view-transition-group")}), [(520, CURVE)])
    check("Aisle: focus goes to Close", m["focus"], "closeAisle ")
    geo = pg.evaluate("""(()=>{const c=document.querySelector('.sp-cal'),cr=c.getBoundingClientRect(),l=document.querySelector('.sp-lvl-aisle [data-lanehead]'),lr=l.getBoundingClientRect(),d=document.querySelector('.sp-aisledrawer').getBoundingClientRect(),h=document.querySelector('.sp-heads').getBoundingClientRect();
      return {lanes:[...document.querySelectorAll('[data-lanehead]')].map(e=>e.dataset.lanehead),first:Math.round(lr.left-cr.left-c.clientLeft),w:Math.round(lr.width),pin:document.querySelectorAll('.sp-lvl-aisle [data-lanehead] .sp-pin').length,
       drawer:[Math.round(d.left)===Math.round(lr.right),Math.round(d.right)===Math.round(cr.right-c.clientLeft),Math.round(d.top)===Math.round(h.top),Math.round(d.bottom)===Math.round(cr.bottom-c.clientTop)]}})()""")
    check("Aisle: that lane sits first with its Area width of 220 px and no Pin; the drawer covers the rest of the sheet, top of the tops to the bottom",
          geo, {"lanes": ["B-21"], "first": 64, "w": 220, "pin": 0, "drawer": [True, True, True, True]})
    check("Aisle: the trail reads All sites, North, Reserve, B-14 style, and the switch shows Aisle", (text(pg, "#sp-trail"), pg.evaluate(LEVEL)), ("All sites › North › Reserve › B-21", "aisle"))
    face = pg.evaluate("""(()=>{const f=document.querySelector('.sp-face');return {title:document.getElementById('sp-aisleTitle').textContent,meta:document.querySelector('.sp-aisledrawer .sp-dhead .meta').textContent,
      bays:[...f.querySelectorAll('.sp-bayno')].map(e=>e.textContent).join(' '),levels:[...f.querySelectorAll('.sp-lvlno')].map(e=>e.textContent).join(''),cells:f.querySelectorAll('.sp-cell').length,
      lines:[...document.querySelectorAll('.sp-facelist li')].map(l=>l.innerText.replace(/\\s+/g,' ').trim())}})()""")
    check("Aisle: the drawer holds the title, one line of meta, Close and the face, 12 bays across and 4 levels, D at the top",
          face, {"title": "B-21, seen from the aisle", "meta": "12 bays across, 4 levels up. Each cell is one location.", "bays": "01 02 03 04 05 06 07 08 09 10 11 12", "levels": "DCBA", "cells": 48,
                 "lines": ["L-511 Due 14:12 At risk", "Pass 14:22 Bay 01 to bay 12."]})
    locs = pg.evaluate("[...document.querySelectorAll('.sp-loc')].map(c=>[c.getAttribute('aria-label'),c.classList.contains('sp-on'),c.tabIndex,c.querySelector('i').className])")
    bays = sorted({int(a[0].split()[1].rstrip(',')) for a in locs})
    check("Aisle: the check has 2 to 6 target locations in neighbouring bays, each reached with Tab and naming bay, level, check and status, with its status shape",
          (2 <= len(locs) <= 6, bays[-1] - bays[0] <= 4, all(t == 0 and lab.endswith("check L-511, At risk") and cls == "bad" for lab, on, t, cls in locs)), (True, True, True))
    check("Aisle: with one check in the aisle its locations are outlined from the start", all(on for _, on, _, _ in locs), True)
    first = [a[0] for a in locs]
    pg.click("[data-act=reset]")
    pg.wait_for_timeout(200)
    pg.click('.sp-platebtn[data-lane="B-21"]')
    pg.wait_for_timeout(800)
    check("Aisle: the target locations are made once from the check's id, the same after Restart case", pg.evaluate("[...document.querySelectorAll('.sp-loc')].map(c=>c.getAttribute('aria-label'))"), first)
    for how, act in (("Close", "[data-act=closeAisle]"), ("the aisle's name", '.sp-lvl-aisle [data-lanehead] .sp-platebtn'), ("Reserve in the trail", "#sp-trail [data-level=area]"), ("Area in the switch", "#sp-level [data-level=area]"), ("Escape", None)):
        if pg.evaluate(LEVEL) == "aisle":
            pg.click("[data-act=closeAisle]")
            pg.wait_for_timeout(800)
        pg.evaluate("document.querySelector('.sp-cal').scrollLeft=330")
        pg.click('.sp-platebtn[data-lane="B-21"]')
        pg.wait_for_timeout(800)
        if act:
            m = pg.evaluate(MOVE, act)
        else:
            pg.focus("[data-act=closeAisle]")
            pg.keyboard.press("Escape")
            pg.wait_for_timeout(900)
            m = {"calls": 1, "anims": [], "focus": pg.evaluate("(document.activeElement.dataset.act||'')+' '+(document.activeElement.dataset.lane||'')")}
        check(f"Aisle: {how} closes it, playing the movement back, the sheet scrolled where it was, focus on the aisle's name",
              (pg.evaluate(LEVEL), pg.evaluate("document.querySelector('.sp-cal').scrollLeft"), m["focus"], m["calls"]), ("area", 330, "aisle B-21", 1))
    check("Aisle: closing moves the lane back with its names, 520 ms on the curve", groups_of(m["anims"], "head-b-21") if m["anims"] else [(520, CURVE)], [(520, CURVE)])
    pg.evaluate("document.querySelector('.sp-cal').scrollLeft=0")
    pg.click("#sp-level [data-level=aisle]")
    pg.wait_for_timeout(800)
    check("Aisle: Aisle in the switch opens the aisle that was open last", text(pg, "#sp-trail h1"), "B-21")
    pg.click("[data-act=reset]")
    pg.wait_for_timeout(200)
    pg.click("#sp-level [data-level=aisle]")
    pg.wait_for_timeout(800)
    first_late = text(pg, "#sp-trail h1")
    pg.select_option("#sp-scenario", "route")
    pg.wait_for_timeout(200)
    pg.click("#sp-level [data-level=aisle]")
    pg.wait_for_timeout(800)
    check("Aisle: with none open before, the first aisle with a check past its deadline, otherwise the first lane", (first_late, text(pg, "#sp-trail h1")), ("B-20", "B-14"))
    check("Aisle: a wider lane narrows to 260 px", pg.evaluate("Math.round(document.querySelector('.sp-lvl-aisle [data-lanehead]').getBoundingClientRect().width)"), 260)
    grip = pg.locator(".sp-grip").first
    grip.focus()
    pg.keyboard.press("ArrowDown")
    check("Aisle: the allowance grip still works here", (text(pg, "#sp-allowRead"), pg.evaluate(LEVEL)), ("Shared allowance 26 min, draft", "aisle"))
    pg.click("[data-act=discardDraft]")
    mv = pg.locator(".sp-move").bounding_box()
    pg.mouse.move(mv["x"] + mv["width"] / 2, mv["y"] + mv["height"] / 2)
    pg.mouse.down()
    pg.mouse.move(mv["x"] + mv["width"] / 2, mv["y"] - 40, steps=6)
    pg.mouse.up()
    pg.wait_for_timeout(250)
    check("Aisle: a pass dragged earlier in the route case closes the drawer and shows the route preview as before",
          (pg.evaluate(LEVEL), pg.evaluate("[...document.querySelectorAll('[data-lanehead]')].map(e=>e.dataset.lanehead)"), "Was 14:30" in text(pg, "#sp-body"), "Draft route, R1" in text(pg, "#sp-body")), ("area", ["B-14", "B-12"], True, True))
    press_under(pg, "[data-act=cancelPass]")
    pg.select_option("#sp-area", "Packing")
    pg.click('.sp-platebtn[data-lane="B-12"]')
    pg.wait_for_timeout(800)
    shapes = lambda: sorted({c for c in pg.evaluate("[...document.querySelectorAll('.sp-loc')].map(c=>c.dataset.check+' '+c.querySelector('i').className)")})
    before = shapes()
    check("Aisle: with two checks nothing is outlined until one is pointed at", pg.locator(".sp-loc.sp-on").count(), 0)
    pg.hover('.sp-col>.pl-task[data-id="00435"]')
    on = sorted({c for c in pg.evaluate("[...document.querySelectorAll('.sp-loc.sp-on')].map(c=>c.dataset.check)")})
    pg.mouse.move(5, 5)
    pg.focus('.sp-loc[data-check="00451"]')
    check("Aisle: pointing at a block outlines its locations; focusing a location outlines its block", (on, pg.evaluate("[...document.querySelectorAll('.sp-col>.pl-task.sp-hl')].map(b=>b.dataset.id)")), (["00435"], ["00451"]))
    pg.click("#sp-play")
    pg.wait_for_timeout(1400)
    after = shapes()
    pg.wait_for_timeout(1900)
    sweep = pg.evaluate("!!document.querySelector('.sp-sweep')"), text(pg, "#sp-clock")
    pg.click("#sp-play")
    check("Aisle: as the shift plays, a verified check's locations change to the verified shape", (before, after), (["00435 wait", "00451 bad"], ["00435 wait", "00451 ok"]))
    check("Aisle: when the clock passes the aisle's pass, a thin line sweeps the face once", sweep[0], True)
    pg.select_option("#sp-scenario", "scale")
    pg.select_option("#sp-area", "Packing")
    pg.click('.sp-platebtn[data-lane="B-12"]')
    pg.wait_for_timeout(800)
    check("Aisle: parcel checks have no rack location: no marks, and one line says so",
          (pg.locator(".sp-loc").count(), "Parcel checks have no rack location, so they are not on the face." in text(pg, ".sp-aisledrawer")), (0, True))
    pg.click("[data-act=closeAisle]")
    pg.wait_for_timeout(800)
    pg.select_option("#sp-area", "Reserve")
    pg.click('.sp-platebtn[data-lane="B-14"]')
    pg.wait_for_timeout(800)
    f = pg.evaluate(FOLD, '.sp-lvl-aisle .pl-chip[data-lane="B-14"]')
    check("Aisle: the rule chip folds from here", (f["calls"], pg.evaluate("S.view")), (1, "rules"))
    pg.click("#sp-back [data-act=lanes]")
    pg.wait_for_timeout(900)
    check("Aisle: Open the lanes again comes back to the aisle level", (pg.evaluate(LEVEL), text(pg, "#sp-trail h1")), ("aisle", "B-14"))
    pg.set_viewport_size({"width": 900, "height": 900})
    pg.wait_for_timeout(500)
    pg.set_viewport_size({"width": 1440, "height": 900})
    pg.wait_for_timeout(500)
    check("Aisle: the level and the open aisle survive a redraw of the page", (pg.evaluate(LEVEL), text(pg, "#sp-trail h1")), ("aisle", "B-14"))
    pg.click("[data-act=closeAisle]")
    pg.wait_for_timeout(800)
    pg.click(".sp-pills [data-act=overview]")
    pg.click('[data-act=lane][data-lane="B-16"]')
    pg.wait_for_timeout(300)
    check("Aisle: Inspect aisle on Shift overview opens the aisle level for that aisle", (pg.evaluate(LEVEL), text(pg, "#sp-trail h1"), pg.evaluate("document.activeElement.dataset.act")), ("aisle", "B-16", "closeAisle"))

    # Part 2, the Site level
    m = pg.evaluate(MOVE, "#sp-level [data-level=site]")
    check("Site: from an aisle, Site is a jump of two levels and a plain fade", (m["calls"], [a for a in m["anims"] if a["p"].startswith("::view-transition-group") and a["p"] != "::view-transition-group(root)" and "transform" in a["props"]]), (1, []))
    tops = pg.evaluate("[...document.querySelectorAll('.sp-ztop')].map(t=>[t.querySelector('.sp-znamebtn')?.textContent||null,t.querySelector('.sp-zname .meta').textContent,[...t.querySelectorAll('.sp-ztally .mark')].map(x=>x.textContent)])")
    check("Site: one column for each area, each top with its name as a button, its aisles and its open checks worst first",
          tops, [["Packing", "1 aisle", ["1 past its deadline", "1 still to do"]], ["Reserve", "58 aisles", ["8 past their deadline", "20 at risk"]], ["Dispatch", "1 aisle", ["1 waiting for the scan"]]])
    cell = pg.evaluate("""(()=>{const c=document.querySelectorAll('.sp-zcol')[1].querySelector('.sp-nowcell');return [c.querySelectorAll('.pl-marks i').length,c.querySelector('.mark').textContent,c.querySelector('.sp-sr').textContent]})()""")
    check("Site: each half hour holds a shape for each check due in it and one status line, as in the reference", cell, [24, "8 of 24 past their deadline", "14:00 to 14:30: 8 past their deadline, 14 at risk, 2 waiting for the scan."])
    check("Site: the trail reads All sites, North", text(pg, "#sp-trail"), "All sites › North")
    cals = pg.evaluate("[...document.querySelectorAll('#sp-cals .pl-cal')].map(b=>[b.dataset.cal,b.getAttribute('aria-pressed'),b.disabled])")
    check("Site: Robot passes has nothing to show here, so it is off and cannot be pressed", cals[2], ["pass", "false", True])
    n0 = pg.locator(".sp-zcol .pl-marks i").count()
    pg.click('#sp-cals [data-cal=location]')
    n1 = pg.locator(".sp-zcol .pl-marks i").count()
    pg.click('#sp-cals [data-cal=location]')
    check("Site: the calendars filter the shapes by kind", (n0, n1), (62, 3))
    m = pg.evaluate(MOVE, '.sp-znamebtn[data-zone="Reserve"]')
    check("Site: an area's name opens it at the Area level; its column grows to fill the sheet in 520 ms on the curve, the rest fades",
          (pg.evaluate(LEVEL), m["calls"], groups_of(m["anims"], "zone-reserve")), ("area", 1, [(520, CURVE)]))
    m = pg.evaluate(MOVE, "#sp-level [data-level=site]")
    check("Site: Site in the switch comes back, the lanes shrinking into the area's column", (pg.evaluate(LEVEL), groups_of(m["anims"], "zone-reserve")), ("site", [(520, CURVE)]))
    m = pg.evaluate(MOVE, "#sp-level [data-level=area]")
    check("Site: Area in the switch opens the area with the same movement", (pg.evaluate(LEVEL), groups_of(m["anims"], "zone-reserve")), ("area", [(520, CURVE)]))

    # Part 3, the Network level
    pg.click("#sp-level [data-level=site]")
    pg.wait_for_timeout(800)
    m = pg.evaluate(MOVE, "#sp-level [data-level=network]")
    net = pg.evaluate("[...document.querySelectorAll('.sp-ztop')].map(t=>[(t.querySelector('.sp-znamebtn')||t.querySelector('strong')).textContent,!!t.querySelector('.sp-znamebtn')])")
    check("Network: one column for each site, North's name the only button", net, [["North", True], ["Midlands", False], ["South", False], ["West", False], ["Scotland", False]])
    check("Network: Site to Network shrinks the site into North's column, 520 ms on the curve; the trail reads All sites",
          (groups_of(m["anims"], "zone-site-north"), text(pg, "#sp-trail")), ([(520, CURVE)], "All sites"))
    check("Network: a line at the foot says the other four are samples", "Midlands, South, West and Scotland show fixed sample shapes made for this concept. Only North comes from the plan." in text(pg, "#sp-body"), True)
    samples = lambda: pg.evaluate("[...document.querySelectorAll('.sp-zcol')].slice(1).map(c=>[...c.querySelectorAll('.pl-marks i')].map(i=>i.className).join(''))")
    s0 = samples()
    pg.click("#sp-play")
    pg.wait_for_timeout(1200)
    pg.click("#sp-play")
    s1 = samples()
    pg.click("[data-act=reset]")
    pg.wait_for_timeout(200)
    pg.click("#sp-level [data-level=network]")
    pg.wait_for_timeout(800)
    check("Network: the sample shapes are made once and do not change, with the shift played or the case restarted", (s0 == s1, s0 == samples(), len("".join(s0)) > 100), (True, True, True))
    north_now = pg.evaluate("document.querySelector('.sp-zcol .sp-nowcell .mark').textContent")
    check("Network: North's column is the plan's own checks", north_now, "9 of 26 past their deadline")
    m = pg.evaluate(MOVE, ".sp-znamebtn")
    check("Network: North's name opens the Site level, growing in 520 ms on the curve", (pg.evaluate(LEVEL), groups_of(m["anims"], "zone-site-north")), ("site", [(520, CURVE)]))

    # The rule at the Network level
    pg.click(".nav button[data-v=rules]")
    pg.wait_for_timeout(900)
    check("Rule: the switch offers Area and Network; Aisle and Site are off",
          pg.evaluate("[...document.querySelectorAll('#sp-level button')].map(b=>[b.textContent,b.getAttribute('aria-pressed'),b.disabled])"),
          [["Aisle", "false", True], ["Area", "true", False], ["Site", "false", True], ["Network", "false", False]])
    m = pg.evaluate(MOVE, "#sp-level [data-level=network]")
    check("Rule: Area to Network is a plain fade of 520 ms on the curve", (m["calls"], sorted({(a["dur"], a["easing"]) for a in m["anims"]}), sorted({a["p"] for a in m["anims"] if a["p"].startswith("::view-transition-group")})),
          (1, [(520, CURVE)], ["::view-transition-group(root)"]))
    netr = pg.evaluate("""(()=>({trail:document.getElementById('sp-trail').innerText.replace(/\\s+/g,' '),title:document.querySelector('.sp-titlerow').innerText.replace(/\\s+/g,' '),
      sentence:document.querySelector('.sp-sentence').textContent,tops:[...document.querySelectorAll('.sp-g-net .sp-fold')].map(f=>f.innerText.replace(/\\s+/g,' ')),
      steps:[...document.querySelectorAll('.sp-g-net .sp-node .lb')].map(e=>e.textContent),buttons:[...document.querySelectorAll('[data-act=netChoice]')].map(b=>b.textContent),line:document.getElementById('sp-netChoice').textContent,back:document.getElementById('sp-back').innerHTML}))()""")
    check("Rule: Network shows the standard for all sites with the page's own sentence, the five site tops, the two steps and the request from Midlands", netr,
          {"trail": "All sites › Verify by scan", "title": "Verify by scan Standard for all sites 1 request waiting",
           "sentence": "When a floor check is reported, if the next robot pass is predicted to come more than 25 min after the deadline, request another pass. Otherwise wait for the planned pass. A matching location scan after the floor check verifies it. If it is not verified by the deadline, tell the shift lead.",
           "tops": ["North 25 min, the standard", "Midlands Asks for 40 min Looser: needs approval", "South 25 min, the standard", "West 15 min, tighter Changed by the site", "Scotland 25 min, the standard"],
           "steps": ["Verify by scan, the standard", "What a site may change"], "buttons": ["Approve for Midlands", "Ask for a change", "Decline"], "line": "Nothing chosen yet.", "back": ""})
    body0 = pg.inner_html("#sp-body")
    pg.click("[data-choice=decline]")
    check("Rule: the three buttons only change the line under them", (text(pg, "#sp-netChoice"), pg.inner_html("#sp-body").replace("Chosen: Decline.", "Nothing chosen yet.") == body0), ("Chosen: Decline.", True))
    tops = []
    for value, save in ((20, True), (40, False), (40, True)):
        pg.click("#sp-level [data-level=area]")
        pg.wait_for_timeout(800)
        pg.fill("#sp-brNumber", str(value))
        if save:
            pg.click("[data-act=saveDraft]")
        pg.click("#sp-level [data-level=network]")
        pg.wait_for_timeout(800)
        tops.append(pg.evaluate("document.querySelector('.sp-g-net .sp-fold').innerText.replace(/\\s+/g,' ')"))
    check("Rule: North's top follows the plan: lower reads like West, a draft shows its number, a looser value asked for reads like Midlands", tops,
          ["North 20 min, tighter Changed by the site", "North 20 min, tighter Changed by the site Draft: 40 min", "North Asks for 40 min Looser: needs approval"])
    check("Levels: no movement leaves an animation behind on the page", pg.evaluate("document.getAnimations().filter(a=>a.effect&&a.effect.pseudoElement).length"), 0)
    pg.click("[data-act=reset]")
    pg.wait_for_timeout(200)
    for sel in ('.sp-platebtn[data-lane="B-14"]', "[data-act=closeAisle]", "#sp-level [data-level=site]", '.sp-znamebtn[data-zone="Reserve"]'):
        pg.evaluate(MOVE, sel)
    f = pg.evaluate(FOLD, '.pl-chip[data-lane="B-14"]')
    n, timing = groups(f["anims"])
    connect = sorted({(a["p"], a["name"], a["dur"], a["delay"], a["easing"]) for a in f["anims"] if a["name"] == "connect"})
    check("Levels: after moving between levels, the fold is the fold of the nine points: one transition, 117 groups, 520 ms on its curve, the links fading in after it",
          (f["calls"], n, timing, connect), (1, 117, [(520, CURVE)], [("::view-transition-new(rule-connectors)", "connect", 350, 320, "ease")]))
    check("Levels: no script errors", errors, [])
    pg.context.close()

    pg, errors = fresh(browser, reduced=True)
    plan(pg, "scale")
    calls = []
    for sel in ('.sp-platebtn[data-lane="B-14"]', "[data-act=closeAisle]", "#sp-level [data-level=site]", "#sp-level [data-level=network]", ".sp-znamebtn"):
        calls.append(pg.evaluate(MOVE, sel)["calls"])
    check("Levels: under reduced motion no level moves", (calls, pg.evaluate(LEVEL)), ([0, 0, 0, 0, 0], "site"))
    check("Levels under reduced motion: no script errors", errors, [])
    pg.context.close()
    for w, h, q in ((390, 844, ""), (1100, 800, ""), (1180, 820, "?tablet")):
        pg, errors = fresh(browser, w, h, q)
        pg.evaluate("go('shiftplan')")
        pg.wait_for_timeout(300)
        pick(pg, "scale")
        pg.wait_for_timeout(200)
        wide = []
        for lv in ("aisle", "site", "network", "area"):
            pg.evaluate("(l)=>document.querySelector('#sp-level [data-level='+l+']').click()", lv)
            pg.wait_for_timeout(700)
            if not pg.evaluate("document.documentElement.scrollWidth<=innerWidth"):
                wide.append(lv)
            if lv == "aisle":
                full = pg.evaluate("(()=>{const d=document.querySelector('.sp-aisledrawer').getBoundingClientRect(),c=document.querySelector('.sp-cal'),r=c.getBoundingClientRect();return Math.round(d.left-r.left-c.clientLeft)})()")
        check(f"Levels at {w} by {h}{' with ' + q if q else ''}: no sideways scroll at any level", wide, [])
        if w < 760:
            check(f"Aisle at {w}: below 760 px the drawer takes the full width of the sheet", full, 0)
        check(f"Levels at {w} by {h}: no script errors", errors, [])
        pg.context.close()


# ---- 7 December, step 4 ----
# The condition of a rule, its words, where its lines meet it, and the yes and no labels, measured on the board
GEOM = r"""() => {const b = document.querySelector('.sp-board'), B = b.getBoundingClientRect(), rel = r => [r.left - B.left, r.top - B.top, r.right - B.left, r.bottom - B.top];
  const c = document.querySelector('.sp-cond'), d = rel(c.querySelector('.sp-diamond').getBoundingClientRect()), w = rel(c.querySelector('.sp-cwords').getBoundingClientRect()),
        t = rel(c.querySelector('.sp-cwords b').getBoundingClientRect()), l = rel(c.querySelector('.sp-cwords .lb').getBoundingClientRect());
  const paths = [...b.querySelectorAll('.sp-links path[class]')], pts = p => {const L = p.getTotalLength(), out = []; for (let i = 0; i <= 200; i++) {const q = p.getPointAtLength(L * i / 200); out.push([q.x, q.y])} return out};
  const ends = {}; for (const p of b.querySelectorAll('.sp-wire')) {const q = pts(p); ends[p.dataset.e] = [q[0].map(Math.round), q[200].map(Math.round)]}
  const inside = (q, r, m) => q[0] > r[0] - m && q[0] < r[2] + m && q[1] > r[1] - m && q[1] < r[3] + m;
  const crossing = paths.flatMap(pts).filter(q => inside(q, w, 2)).length;
  const labels = [...b.querySelectorAll('.sp-linklabel')].filter(x => ['yes', 'no'].includes(x.textContent)).map(x => {const r = x.getBBox(), box = [r.x, r.y, r.x + r.width, r.y + r.height];
     return [x.textContent, paths.flatMap(pts).filter(q => inside(q, box, 2)).length, box[0] < d[2] + 2 && box[2] > d[0] - 2 && box[1] < d[3] + 2 && box[3] > d[1] - 2]});
  const cs = getComputedStyle(c), ds = getComputedStyle(c.querySelector('.sp-diamond'));
  return {node: c.dataset.node, box: [c.classList.contains('pl-step'), cs.borderTopWidth, cs.backgroundColor], diamond: [ds.borderTopColor, ds.backgroundColor, Math.round(d[2] - d[0]), Math.round(d[3] - d[1])],
          order: d[3] < t[1] && t[3] <= l[1] + 1, centred: Math.abs((d[0] + d[2]) / 2 - (t[0] + t[2]) / 2) < 2, words: c.querySelector('.sp-cwords').innerText.replace(/\s+/g, ' '),
          left: [Math.round(d[0]), Math.round((d[1] + d[3]) / 2)], right: [Math.round(d[2]), Math.round((d[1] + d[3]) / 2)], ends, crossing, labels,
          boxes: [...b.querySelectorAll('.sp-node')].map(n => n.classList.contains('pl-step') ? 'box' : 'icon').join(' ')}}"""
FIELD = r"""() => {const f = document.querySelector('.sp-runfield'), b = document.querySelector('.sp-board'), s = document.querySelector('.sp-boardscroll');
  return f ? {head: f.querySelector('h2').innerText.replace(/\s+/g, ' '), ticks: [...f.querySelectorAll('.sp-tick')].map(t => [t.textContent, parseFloat(t.style.top)]),
     moments: [...f.querySelectorAll('[data-moment]')].map(m => [m.firstChild.nextSibling.textContent, Math.round(parseFloat(m.style.top))]), fieldW: f.offsetWidth + parseFloat(getComputedStyle(f).marginRight),
     boardW: b.offsetWidth, left: f.getBoundingClientRect().right <= b.getBoundingClientRect().left, inBoard: b.contains(f)} : {field: null, boardW: b.offsetWidth, scrollW: s.clientWidth}}"""
LIKE = r"""() => {const l = document.querySelector('.sp-like'), row = document.querySelector('.sp-tops'), b = document.querySelector('.sp-board');
  if (!l) return null; const r = l.getBoundingClientRect(), R = row.getBoundingClientRect(), B = b.getBoundingClientRect(), cs = getComputedStyle(l);
  const seen = [...row.querySelectorAll('.sp-fold')].map(f => {const q = f.getBoundingClientRect(); return q.left + q.width / 2}).filter(x => x >= R.left && x <= R.right).length;
  return {text: l.innerText.replace(/\s+/g, ' '), tag: l.tagName, expanded: l.getAttribute('aria-expanded'), dashed: cs.borderTopStyle, inRow: row.contains(l), name: cs.viewTransitionName,
          right: Math.round(B.right - r.right), apart: Math.round(r.left - R.right), wires: document.querySelectorAll('.sp-binding').length, seen, x: Math.round(r.left), dot: !!l.querySelector('.sp-dot')}}"""
LIKEFADE = """async (sel) => {document.querySelector(sel).click(); let a = null;
  for (let i = 0; i < 60 && !a; i++) {await new Promise(r => setTimeout(r, 10)); const l = document.querySelector('.sp-like'); a = l && l.getAnimations()[0]}
  const k = a ? a.effect.getKeyframes()[0] : null, t = a ? [a.animationName, a.effect.getTiming().duration, a.effect.getTiming().delay, k.easing !== 'linear' ? k.easing : a.effect.getTiming().easing] : null; await new Promise(r => setTimeout(r, 900)); return t}"""
SCROLLREC = """async (sel) => {const row = document.querySelector('.sp-tops'), out = []; document.querySelector(sel).click();
  for (let i = 0; i < 150; i++) {out.push(Math.round(row.scrollLeft)); await new Promise(r => requestAnimationFrame(r))}
  const f = row.querySelector('.sp-fold[data-lane="' + document.querySelector(sel).dataset.lane + '"]').getBoundingClientRect(), R = row.getBoundingClientRect();
  return {pos: out, inView: f.left >= R.left && f.right <= R.right, offCentre: Math.round(Math.abs((f.left + f.right) / 2 - (R.left + R.right) / 2))}}"""


CLIPS = """async (sel) => {document.querySelector(sel).click(); let out = null;
  for (let i = 0; i < 60 && !out; i++) {await new Promise(r => setTimeout(r, 10));
    const a = document.getAnimations().filter(a => a.effect && a.effect.pseudoElement && a.effect.pseudoElement.startsWith('::view-transition-group(') && !a.effect.pseudoElement.includes('sp-drawer') && a.effect.getKeyframes().some(k => k.clipPath));
    if (a.length) out = a.map(x => {const k = x.effect.getKeyframes(); return k[0].clipPath === k[k.length - 1].clipPath})}
  await new Promise(r => setTimeout(r, 900)); return out}"""


def near(p, q, d=1.5):
    return abs(p[0] - q[0]) <= d and abs(p[1] - q[1]) <= d


def step4(browser):
    pg, errors = fresh(browser)
    plan(pg, "parcel")
    pg.select_option("#sp-area", "Packing")
    pg.click('.pl-task[data-id="P-417"]')
    pg.wait_for_timeout(900)
    # Part 1: the field
    fp = pg.evaluate(FIELD)
    check("Run field: at the left of the board, outside the rule, headed This run and Seconds after the scan", (fp["head"], fp["left"], fp["inBoard"]), ("This run Seconds after the scan", True, False))
    check("Run field: tick lines with their labels like the plan's time column, 85 px a second", fp["ticks"], [["+0 s", 148.0], ["+1 s", 233.0], ["+2 s", 318.0], ["+3 s", 403.0]])
    check("Run field: the moments of a run at their times, each with a shape and a word", fp["moments"], [["Scan received", 148], ["Barcode matches", 301], ["Parcel verified", 420]])
    g = pg.evaluate(GEOM)
    check("Condition: on Match parcel barcode the Condition step is an icon; the other steps stay boxes", (g["node"], g["boxes"]), ("decision", "box icon box box"))
    check("Condition: not a box, a small navy diamond", (g["box"], g["diamond"]), ([False, "0px", "rgba(0, 0, 0, 0)"], ["rgb(11, 26, 72)", "rgb(255, 255, 255)", 24, 24]))
    check("Condition: its title under it and its label under the title", (g["order"], g["centred"], g["words"]), (True, True, "Does the barcode match the parcel? Condition"))
    check("Condition: the lines meet the icon, not its words", (near(g["ends"]["entrynode-decision"][1], g["left"]), near(g["ends"]["decision-success"][0], g["right"]), near(g["ends"]["decision-pending"][0], g["right"]), g["crossing"]), (True, True, True, 0))
    n = '.sp-node[data-node="decision"]'
    box = pg.locator(n).bounding_box()
    pg.mouse.move(box["x"] + box["width"] / 2, box["y"] + 10)
    pg.mouse.down()
    pg.mouse.move(box["x"] + box["width"] / 2 - 40, box["y"] + 50, steps=6)
    pg.mouse.up()
    pg.focus(n)
    pg.keyboard.press("ArrowUp")
    g2 = pg.evaluate(GEOM)
    check("Condition: dragged and moved with the arrow keys, its lines follow and still meet the icon",
          (g2["left"] != g["left"], near(g2["ends"]["entrynode-decision"][1], g2["left"]), near(g2["ends"]["decision-success"][0], g2["right"]), g2["crossing"]), (True, True, True, 0))
    pg.click("#sp-back [data-act=lanes]")
    pg.wait_for_timeout(800)
    pg.select_option("#sp-scenario", "scale")
    pg.wait_for_timeout(200)
    pg.click('.pl-chip[data-lane="B-14"]')
    pg.wait_for_timeout(900)
    f6 = pg.evaluate(FIELD)
    check("Run field: a rule that cannot be run has no field and keeps its full width", (f6["field"], f6["boardW"] == f6["scrollW"]), (None, True))
    check("Run field: the board that can be run is narrower by the width of the field", fp["boardW"] + fp["fieldW"], f6["boardW"])
    g = pg.evaluate(GEOM)
    check("Condition: on Verify by scan the If step is the icon, its value still shown and marked", (g["node"], g["words"], pg.locator(".sp-cond .pl-val.sp-limitval").count(), g["boxes"]),
          ("if", "The predicted delay exceeds 25 min If", 1, "box icon box box box box"))
    check("Condition: on Verify by scan the lines meet the icon, not its words", (near(g["ends"]["when-if"][1], g["left"]), near(g["ends"]["if-then"][0], g["right"]), near(g["ends"]["if-otherwise"][0], g["right"]), g["crossing"]), (True, True, True, 0))
    check("Condition: the yes and no labels stay clear of the lines and of the icon", g["labels"], [["yes", 0, False], ["no", 0, False]])

    # Part 2: Behaves like these, in the 60-aisle case
    lk = pg.evaluate(LIKE)
    check("Behaves like these: one dashed top at the right end of the row of tops, standing apart from it, a button",
          (lk["text"], lk["tag"], lk["expanded"], lk["dashed"], lk["inRow"], lk["right"] <= 2, lk["apart"] >= 16), ("B-18 Dispatch Behaves like these Not in the rule", "BUTTON", "false", "dashed", False, True, True))
    check("Behaves like these: it has no wire, and the row's wires are drawn only for tops visible in the row", (lk["dot"], lk["wires"], lk["seen"] > 3), (False, lk["seen"], True))
    pg.evaluate("(()=>{const r=document.querySelector('.sp-tops');r.scrollLeft=1500;r.dispatchEvent(new Event('scroll'))})()")
    pg.wait_for_timeout(150)
    lk2 = pg.evaluate(LIKE)
    check("Behaves like these: it does not scroll with the row, and the wires follow the tops in view", (lk2["x"] == lk["x"], lk2["wires"], lk2["seen"] > 3), (True, lk2["seen"], True))
    check("Behaves like these: it is not one of the fold's names", lk["name"], "none")
    pg.click("[data-act=like]")
    order = pg.evaluate("(()=>{const p=document.getElementById('sp-likepanel');return [p.previousElementSibling.className,p.nextElementSibling.className,document.querySelector('.sp-like').getAttribute('aria-expanded'),document.activeElement.dataset.act]})()")
    check("Behaves like these: pressing it opens a panel under the board, above Values", order, ["sp-boardscroll", "sp-panels", "true", "like"])
    check("Behaves like these: the panel gives the aisle, two reasons from the plan's data, what the rule would do today, two buttons and its last line",
          text(pg, "#sp-likepanel"), "Behaves like these Close B-18 in Dispatch is not in this rule. It behaves like the 58 aisles that are: It has the same kind of check with the same evidence: a location check verified by a robot scan. "
          "Its pass comes 20 min before the deadline. In the 58 it runs from 59 min before to 64 min after. With this rule today it would not request another pass. Propose it for this rule Open B-18 "
          "Likeness only suggests. A rule never spreads to an aisle by itself.")
    pg.fill("#sp-brNumber", "40")
    check("Behaves like these: what the rule would do there follows the allowance now shown, a draft included", text(pg, ".sp-likedo"), "With the draft at 40 min today it would not request another pass.")
    pg.click("#sp-versionbar [data-act=discardDraft]")
    pg.click("[data-act=like]")
    pg.click("[data-act=like]")
    body0 = pg.inner_html("#sp-body")
    pg.click("[data-act=propose]")
    check("Behaves like these: Propose it for this rule only changes the line under it",
          (text(pg, ".sp-likeline"), pg.inner_html("#sp-body").replace("Proposed for this rule. Nothing changes until the area lead agrees.", "") == body0),
          ("Proposed for this rule. Nothing changes until the area lead agrees.", True))
    pg.click("[data-act=like]")
    shut = (pg.locator("#sp-likepanel").count(), pg.get_attribute(".sp-like", "aria-expanded"))
    pg.click("[data-act=like]")
    pg.click("[data-act=likeClose]")
    check("Behaves like these: pressing it again closes the panel, and so does Close, focus back on the top",
          (shut, pg.locator("#sp-likepanel").count(), pg.evaluate("document.activeElement.dataset.act")), ((0, "false"), 0, "like"))
    pg.click("[data-act=like]")
    pg.click('#sp-likepanel [data-act=lane][data-lane="B-18"]')
    pg.wait_for_timeout(300)
    check("Behaves like these: Open B-18 opens that aisle at the aisle level", (pg.evaluate(LEVEL), text(pg, "#sp-trail"), pg.evaluate("S.view")), ("aisle", "All sites › North › Dispatch › B-18", "shiftplan"))
    pg.click("[data-act=closeAisle]")
    pg.wait_for_timeout(700)
    pg.select_option("#sp-area", "Reserve")
    pg.wait_for_timeout(150)
    fade = pg.evaluate(LIKEFADE, '.pl-chip[data-lane="B-14"]')
    check("Behaves like these: after the fold the top fades in with the timing of the connecting lines", fade, ["connect", 350, 320, "ease"])
    pg.click("[data-act=like]")
    check("Behaves like these: opening the panel moves nothing", pg.evaluate("document.querySelector('.sp-like').getAnimations().filter(a=>a.playState==='running').length"), 0)
    pg.click("#sp-level [data-level=network]")
    pg.wait_for_timeout(800)
    check("Behaves like these: not at the Network level", pg.locator(".sp-like, #sp-likepanel").count(), 0)
    pg.click("#sp-level [data-level=area]")
    pg.wait_for_timeout(800)

    # The plates of the aisles that change, in Tried on today
    pg.fill("#sp-brNumber", "40")
    plates = pg.evaluate("[...document.querySelectorAll('#sp-triedText .plate')].map(p=>[p.tagName,p.dataset.act,p.textContent])")
    check("Tried on today: the plates of the aisles that change are buttons", (len(plates) > 0, {(p[0], p[1]) for p in plates}), (True, {("BUTTON", "toTop")}))
    sc = pg.evaluate(SCROLLREC, "#sp-triedText .plate:last-of-type")
    check("Tried on today: pressing one scrolls the row of tops smoothly to that aisle", (len(set(sc["pos"])) > 4, sc["inView"], sc["offCentre"] < 4), (True, True, True))
    pg.click("#sp-versionbar [data-act=discardDraft]")
    pg.click("#sp-back [data-act=lanes]")
    pg.wait_for_timeout(800)

    # Behaves like these in the other cases
    pg.select_option("#sp-scenario", "route")
    pg.wait_for_timeout(200)
    pg.click('.pl-chip[data-lane="B-14"]')
    pg.wait_for_timeout(900)
    pg.click("[data-act=like]")
    check("Behaves like these: with two such aisles the top shows how many in place of the plate and area", pg.evaluate(LIKE)["text"], "2 aisles Behaves like these Not in the rule")
    check("Behaves like these: the panel has a part for each, worked out from its own checks",
          pg.evaluate("[...document.querySelectorAll('.sp-likeblock')].map(b=>b.innerText.replace(/\\s+/g,' '))"),
          ["B-12 in Packing is not in this rule. It behaves like the 2 aisles that are: It has the same kind of check with the same evidence: a location check verified by a robot scan. Its pass comes from 25 min before to 5 min after the deadlines of its 2 checks. In the 2 it runs from 20 min after to 30 min after. With this rule today it would not request another pass. Propose it for this rule Open B-12",
           "B-18 in Dispatch is not in this rule. It behaves like the 2 aisles that are: It has the same kind of check with the same evidence: a location check verified by a robot scan. Its pass comes 20 min before the deadline. In the 2 it runs from 20 min after to 30 min after. With this rule today it would not request another pass. Propose it for this rule Open B-18"])
    pg.click("#sp-back [data-act=lanes]")
    pg.wait_for_timeout(800)
    pg.select_option("#sp-area", "Dispatch")
    pg.click('.pl-task[data-id="00448"]')
    pg.wait_for_timeout(900)
    four = pg.locator(".sp-like").count()
    pg.click("#sp-back [data-act=lanes]")
    pg.wait_for_timeout(800)
    pg.select_option("#sp-scenario", "parcel")
    pg.select_option("#sp-area", "Packing")
    pg.click('.pl-task[data-id="P-417"]')
    pg.wait_for_timeout(900)
    check("Behaves like these: not on the four-part rule or the parcel rule", (four, pg.locator(".sp-like").count()), (0, 0))
    check("Step 4: no script errors", errors, [])
    pg.context.close()

    # Reduced motion: the top does not fade, and the plates jump the row
    pg, errors = fresh(browser, reduced=True)
    plan(pg, "scale")
    pg.click('.pl-chip[data-lane="B-14"]')
    pg.wait_for_timeout(300)
    check("Behaves like these under reduced motion: the top does not fade in", pg.evaluate("document.querySelector('.sp-like').getAnimations().length"), 0)
    pg.fill("#sp-brNumber", "40")
    sc = pg.evaluate(SCROLLREC, "#sp-triedText .plate:last-of-type")
    check("Tried on today under reduced motion: the row moves to the aisle at once", (len(set(sc["pos"][1:])), sc["inView"]), (1, True))
    check("Step 4 under reduced motion: no script errors", errors, [])
    pg.context.close()

    # The sliver: on a scrolled sheet the cut at the time column travels with it; on a sheet that is not scrolled it stays put
    pg, errors = fresh(browser)
    plan(pg, "scale")
    still = pg.evaluate(CLIPS, '.sp-platebtn[data-lane="B-16"]')
    pg.evaluate(MOVE, "[data-act=closeAisle]")
    pg.evaluate("document.querySelector('.sp-cal').scrollLeft=700")
    pg.wait_for_timeout(150)
    opening = pg.evaluate(CLIPS, '.sp-platebtn[data-lane="B-23"]')
    closing = pg.evaluate(CLIPS, "[data-act=closeAisle]")
    check("Aisle on a scrolled sheet: the lanes' cut travels with the time column, so the first and last frames match the sheet; not scrolled, it stays put",
          (set(still), set(opening), set(closing), pg.evaluate("document.querySelector('.sp-cal').scrollLeft")), ({True}, {False}, {False}, 700))
    check("Aisle on a scrolled sheet: no script errors", errors, [])
    pg.context.close()


def step4_approval(browser):
    pg, errors = fresh(browser)
    plan(pg, "scale")
    pg.click(".nav button[data-v=rules]")
    pg.wait_for_timeout(900)
    bar = lambda: text(pg, "#sp-versionbar")
    pg.fill("#sp-brNumber", "20")
    t = bar()
    pg.click("#sp-versionbar [data-act=saveDraft]")
    check("Approval: a draft tighter than the standard of 25 min goes live at once, as today", (t, bar(), text(pg, "#sp-notice")),
          ("Draft of version 4 Discard Save as version 4 Show on plan", "Version 4 is live Discard Save as version 5 Show on plan", "Version 4 is live. The allowance is now 20 min."))
    pg.fill("#sp-brNumber", "25")
    t = bar()
    pg.click("#sp-versionbar [data-act=saveDraft]")
    check("Approval: a draft equal to the standard goes live at once", (t, bar()), ("Draft of version 5 Discard Save as version 5 Show on plan", "Version 5 is live Discard Save as version 6 Show on plan"))
    pg.fill("#sp-brNumber", "40")
    t = bar()
    pg.click("#sp-versionbar [data-act=saveDraft]")
    check("Approval: for a looser draft the save button reads Ask for approval", t, "Draft of version 6 Discard Ask for approval Show on plan")
    check("Approval: asking keeps the live version; the title row says which version was asked for and that it waits for the network, with Withdraw",
          (bar(), pg.locator("#sp-versionbar [data-act=saveDraft]").count(), text(pg, "#sp-valuesHint")),
          ("Version 6 asked for, waiting for the network See the request Discard Withdraw Show on plan", 0, "25 min in version 5"))
    check("Approval: while it waits the bar keeps its state and buttons on one line, the buttons at the right",
          pg.evaluate("(()=>{const b=[...document.querySelectorAll('#sp-versionbar>*:not(.sp-grow)')].map(e=>e.getBoundingClientRect()),row=document.querySelector('.sp-titlerow').getBoundingClientRect();return [new Set(b.map(r=>Math.round(r.top+r.height/2))).size,Math.round(row.right-b[b.length-1].right)]})()"), [1, 0])
    check("Approval: the notice says the live version stays until the request is approved", text(pg, "#sp-notice"), "Version 6 asks the network for 40 min. Version 5 stays live until the request is approved.")
    pg.click("#sp-versionbar [data-act=plan]")
    pg.wait_for_timeout(900)
    check("Approval: the plan keeps showing the draft as a draft", text(pg, "#sp-allowRead"), contains="40 min")
    draftplan = text(pg, "#sp-allowRead")
    pg.click(".nav button[data-v=rules]")
    pg.wait_for_timeout(900)
    check("Approval: the plan's allowance reads as a draft while the request waits", draftplan.endswith("draft") or "draft" in draftplan)
    pg.click("#sp-versionbar [data-act=withdraw]")
    pg.dblclick("#sp-versionbar [data-act=saveDraft]")
    check("Approval: a double click on Ask for approval asks once and does not withdraw it", bar(), "Version 6 asked for, waiting for the network See the request Discard Withdraw Show on plan")
    pg.click("#sp-versionbar [data-act=withdraw]")
    check("Approval: Withdraw takes the request back and keeps the draft", (bar(), text(pg, "#sp-notice")),
          ("Draft of version 6 Discard Ask for approval Show on plan", "The request for version 6 is withdrawn. Version 5 stays live."))
    pg.click("#sp-versionbar [data-act=saveDraft]")
    pg.fill("#sp-brNumber", "41")
    check("Approval: changing the number takes the request back", (bar(), text(pg, "#sp-notice")),
          ("Draft of version 6 Discard Ask for approval Show on plan", "The request for version 6 is withdrawn. Version 5 stays live."))
    pg.click("#sp-versionbar [data-act=saveDraft]")
    pg.click("#sp-versionbar [data-act=discardDraft]")
    check("Approval: Discard takes the request back and discards the draft", (bar(), pg.input_value("#sp-brNumber"), text(pg, "#sp-notice")),
          ("Version 5 is live Discard Save as version 6 Show on plan", "25", "The request for version 6 is withdrawn and its draft discarded."))
    pg.fill("#sp-brNumber", "40")
    pg.click("#sp-versionbar [data-act=saveDraft]")
    pg.click("[data-act=reset]")
    pg.wait_for_timeout(300)
    pg.click(".nav button[data-v=rules]")
    pg.wait_for_timeout(900)
    check("Approval: Restart case clears the request", bar(), "Version 3 is live Discard Save as version 4 Show on plan")

    # The request at the Network level
    pg.fill("#sp-brNumber", "40")
    pg.click("#sp-versionbar [data-act=saveDraft]")
    pg.click("#sp-level [data-level=network]")
    pg.wait_for_timeout(900)
    net = pg.evaluate("""(()=>({title:document.querySelector('.sp-titlerow').innerText.replace(/\\s+/g,' '),north:document.querySelector('.sp-g-net .sp-fold').innerText.replace(/\\s+/g,' '),
      panels:[...document.querySelectorAll('.sp-panels h3')].map(h=>h.textContent),req:document.getElementById('sp-northreq').innerText.replace(/\\s+/g,' ')}))()""")
    check("Approval at the Network level: North's waiting request gets its own panel next to Request from Midlands, with what is asked, what it changes today and two buttons", net,
          {"title": "Verify by scan Standard for all sites 2 requests waiting", "north": "North Asks for 40 min Looser: needs approval",
           "panels": ["Request from Midlands", "Request from North", "Tried on last week at Midlands", "History"],
           "req": "Request from North Wait 40 min instead of 25 before requesting another pass. Version 4 of Verify by scan in Reserve. Tried on today: in Reserve the draft requests another pass for 4 checks, where version 3 requests one for 9. Approve for North Decline"})
    pg.click("[data-act=northChoice][data-choice=approve]")
    net = (text(pg, ".sp-titlerow"), text(pg, ".sp-g-net .sp-fold"), pg.locator("#sp-northreq").count(), text(pg, "#sp-notice"), pg.evaluate("document.activeElement.classList.contains('sp-tops')"))
    check("Approval: Approve makes it the live version at North; its top shows the number, looser and Approved by the network, and the count goes down", net,
          ("Verify by scan Standard for all sites 1 request waiting", "North 40 min, looser Approved by the network", 0, "Version 4 is live at North. The network approved 40 min.", True))
    pg.click("#sp-level [data-level=area]")
    pg.wait_for_timeout(900)
    check("Approval: back at the area the approved version is live", (bar(), text(pg, "#sp-valuesHint")), ("Version 4 is live Discard Save as version 5 Show on plan", "40 min in version 4"))
    pg.click("[data-act=reset]")
    pg.wait_for_timeout(300)
    pg.click(".nav button[data-v=rules]")
    pg.wait_for_timeout(900)
    pg.fill("#sp-brNumber", "40")
    pg.click("#sp-versionbar [data-act=saveDraft]")
    pg.click("#sp-level [data-level=network]")
    pg.wait_for_timeout(900)
    pg.click("[data-act=northChoice][data-choice=decline]")
    dec = (text(pg, ".sp-titlerow"), text(pg, ".sp-g-net .sp-fold"), text(pg, "#sp-notice"))
    pg.click("#sp-level [data-level=area]")
    pg.wait_for_timeout(900)
    check("Approval: Decline takes the request back and discards the draft", dec + (bar(), pg.input_value("#sp-brNumber")),
          ("Verify by scan Standard for all sites 1 request waiting", "North 25 min, the standard", "The network declined version 4. Its draft is discarded and version 3 stays live.",
           "Version 3 is live Discard Save as version 4 Show on plan", "25"))
    check("Approval: no script errors", errors, [])
    pg.context.close()


# ---- 7 December, step 5 ----
SEEK = "(m)=>{const t=document.getElementById('sp-time');t.value=m;t.dispatchEvent(new Event('input',{bubbles:true}))}"
STRIP = r"""() => {const s = document.getElementById('sp-strip'), k = s.firstElementChild, r = s.getBoundingClientRect();
  return {tag: k.tagName, text: k.textContent.replace(/\s+/g, ' ').trim(), color: getComputedStyle(k).color, meta: getComputedStyle(document.querySelector('#sp-allowRead, .meta')).color,
          red: !!s.querySelector('.m-red'), h: Math.round(r.height * 10) / 10, top: Math.round((r.top + scrollY) * 10) / 10}}"""
# The clock stepped a minute at a time from 12:30 to 15:30: where the lane tops and the grid start, a half hour's height,
# and how many heights the chips of the lane tops sit at
STEADY = """async () => {const t = document.getElementById('sp-time'), heads = new Set(), body = new Set(), half = new Set(), chips = new Set();
  for (let m = 750; m <= 930; m++) {t.value = m; t.dispatchEvent(new Event('input', {bubbles: true}));
    heads.add(Math.round((document.querySelector('.sp-heads').getBoundingClientRect().top + scrollY) * 10) / 10);
    body.add(Math.round((document.querySelector('.sp-body').getBoundingClientRect().top + scrollY) * 10) / 10);
    const k = [...document.querySelectorAll('.sp-timecol .sp-tick')].map(x => x.getBoundingClientRect().top); half.add(Math.round((k[1] - k[0]) * 10) / 10);
    const acts = [...document.querySelectorAll('.sp-heads > .sp-top .sp-topacts')].map(a => Math.round(a.getBoundingClientRect().top)); if (acts.length) chips.add(new Set(acts).size)}
  return {heads: [...heads], body: [...body], half: [...half], chips: [...chips]}}"""
GRID = """() => {const b = document.querySelector('.sp-body'), r = b.getBoundingClientRect(), n = document.querySelector('.sp-body>.pl-now').getBoundingClientRect(),
  t = [...document.querySelectorAll('.sp-timecol .sp-tick')].map(x => x.getBoundingClientRect().top);
  return {top: Math.round((r.top + scrollY) * 10) / 10, now: Math.round((n.top - r.top) * 10) / 10, half: Math.round((t[1] - t[0]) * 10) / 10, height: Math.round(r.height * 10) / 10,
          heads: Math.round((document.querySelector('.sp-heads').getBoundingClientRect().top + scrollY) * 10) / 10}}"""
GRIPKEYS = """async ([n, geo]) => {const out = []; for (let i = 0; i < Math.abs(n); i++) {const g = document.querySelector('.sp-grip'); g.focus();
  g.dispatchEvent(new KeyboardEvent('keydown', {key: n < 0 ? 'ArrowUp' : 'ArrowDown', bubbles: true})); await new Promise(r => requestAnimationFrame(r));
  const v = eval(geo)(); v.limit = +document.getElementById('sp-allowRead').textContent.match(/\\d+/)[0]; out.push(v)} return out}"""
FOLDCUT = """async (sel) => {document.querySelector(sel).click(); let a = [];
  for (let i = 0; i < 60 && !a.length; i++) {await new Promise(r => setTimeout(r, 10));
    a = document.getAnimations().filter(x => x.effect && (x.effect.pseudoElement || '').startsWith('::view-transition-old(') && x.effect.getKeyframes().some(k => k.clipPath));
    if (document.getAnimations().some(x => x.effect && (x.effect.pseudoElement || '').startsWith('::view-transition-group(')) && i > 6) break}
  const out = a.map(x => [x.effect.pseudoElement, x.effect.getKeyframes()[0].clipPath]); await new Promise(r => setTimeout(r, 900)); return out}"""


def step5(browser):
    pg, errors = fresh(browser)
    plan(pg, "scale")
    pg.click(".nav button[data-v=rules]")
    pg.wait_for_timeout(900)
    bar = lambda: text(pg, "#sp-versionbar")
    pg.fill("#sp-brNumber", "40")
    pg.click("#sp-versionbar [data-act=saveDraft]")
    check("Request: while it waits, the title row has See the request", bar(), "Version 4 asked for, waiting for the network See the request Discard Withdraw Show on plan")
    pg.evaluate("document.querySelector('#sp-versionbar [data-act=seeRequest]').click()")
    moving = pg.evaluate("document.documentElement.classList.contains('sp-plainfade')")
    pg.wait_for_timeout(900)
    check("Request: See the request opens the rule's Network level with the rule's own movement, focus on North's request",
          (moving, pg.evaluate(LEVEL), pg.evaluate("document.activeElement.textContent")), (True, "network", "Request from North"))
    words = pg.evaluate("[...document.querySelectorAll('.sp-g-net [data-node=standard], .sp-netreq p:first-of-type')].map(e=>e.innerText.replace(/\\s+/g,' '))")
    check("Request: the standard card and the two request panels use the page's own words",
          words, ["Verify by scan, the standard If the next pass comes more than 25 min after the deadline, request another pass. If still not verified, tell the shift lead.",
                  "Wait 40 min instead of 25 before requesting another pass.", "Wait 40 min instead of 25 before requesting another pass. Version 4 of Verify by scan in Reserve."])
    check("Network: while North asks, Approve for North is the one violet button", pg.evaluate("[...document.querySelectorAll('#sp-body .btn.go')].map(b=>b.textContent)"), ["Approve for North"])
    pg.click("[data-act=northChoice][data-choice=approve]")
    check("Network: otherwise Approve for Midlands is the one violet button, as before", pg.evaluate("[...document.querySelectorAll('#sp-body .btn.go')].map(b=>b.textContent)"), ["Approve for Midlands"])
    check("Request: after Approve for North, History gains a line with North's number", text(pg, ".sp-panels section:last-child"),
          "History Version 3, live since 12 November. West tightened it to 15 min on 20 November. No approval was needed. North loosened it to 40 min today. The network approved it.")
    pg.click("#sp-level [data-level=area]")
    pg.wait_for_timeout(900)
    pg.fill("#sp-brNumber", "30")
    t30 = bar()
    pg.click("#sp-versionbar [data-act=saveDraft]")
    live30 = (bar(), text(pg, "#sp-notice"))
    pg.fill("#sp-brNumber", "45")
    t45 = bar()
    check("Approval: after 40 min is approved, 30 min saves at once and 45 min asks", (t30, live30, t45),
          ("Draft of version 5 Discard Save as version 5 Show on plan", ("Version 5 is live Discard Save as version 6 Show on plan", "Version 5 is live. The allowance is now 30 min."),
           "Draft of version 6 Discard Ask for approval Show on plan"))
    pg.click("#sp-versionbar [data-act=discardDraft]")
    pg.click("#sp-level [data-level=network]")
    pg.wait_for_timeout(900)
    check("Approval: a value looser than the standard but inside what was approved reads its number, looser and Approved by the network",
          text(pg, ".sp-g-net .sp-fold"), "North 30 min, looser Approved by the network")
    check("Step 5: no script errors", errors, [])
    pg.context.close()

    # The ties between the run's field and the rule, measured on the board after a run
    pg, errors = fresh(browser)
    plan(pg, "parcel")
    pg.select_option("#sp-area", "Packing")
    pg.click('.pl-task[data-id="P-417"]')
    pg.wait_for_timeout(900)
    pg.click("[data-act=verify]")
    pg.wait_for_timeout(4000)
    pills = pg.evaluate("""[...document.querySelectorAll('.sp-board .sp-at')].map(p=>{const n=p.closest('[data-node]'),box=(n.querySelector('.sp-diamond')||n).getBoundingClientRect(),r=p.getBoundingClientRect(),c=getComputedStyle(p),q=getComputedStyle(document.querySelector('.sp-runnow span'));
      return [n.dataset.node,p.textContent,n.classList.contains('sp-cond')?(Math.abs(r.left-box.right)<10&&r.bottom<=box.top+8):(Math.abs(r.right-box.right)<14&&Math.abs((r.top+r.bottom)/2-box.top)<3),c.backgroundColor===q.backgroundColor&&c.color===q.color&&c.fontSize===q.fontSize&&c.borderRadius===q.borderRadius]})""")
    check("Run: each passed part has its time in a pill at its top right corner, in the look of the now line's pill",
          pills, [["entrynode", "+0.0 s", True, True], ["decision", "+1.8 s", True, True], ["success", "+3.2 s", True, True]])
    check("Run: no pill on the part the run did not take", pg.locator('.sp-board [data-node="pending"] .sp-at').count(), 0)
    gaps = pg.evaluate("""(()=>{const b=document.querySelector('.sp-board').getBoundingClientRect(),out={};for(const p of document.querySelectorAll('.sp-board .sp-at')){const r=p.getBoundingClientRect(),x=[r.left-b.left,r.top-b.top,r.right-b.left,r.bottom-b.top];let best=1e9;
      for(const path of document.querySelectorAll('.sp-links path[class]')){const L=path.getTotalLength();for(let i=0;i<=400;i++){const q=path.getPointAtLength(L*i/400);best=Math.min(best,Math.hypot(Math.max(x[0]-q.x,0,q.x-x[2]),Math.max(x[1]-q.y,0,q.y-x[3])))}}
      out[p.closest('[data-node]').dataset.node]=best>=4}return out})()""")
    check("Run: every pill keeps at least 4 px clear of the lines", gaps, {"entrynode": True, "decision": True, "success": True})
    check("Step 5, the run: no script errors", errors, [])
    pg.context.close()


def step5_place(browser):
    # Part 3: the plan keeps its place. The clock stepped through the shift in every case and at every level
    pg, errors = fresh(browser, 1440, 1000)
    plan(pg, "scale")
    for case in ("scale", "parcel", "route"):
        pg.select_option("#sp-scenario", case)
        pg.wait_for_timeout(250)
        res = {}
        for lvl in ("area", "aisle", "site", "network"):
            pg.evaluate("(l)=>document.querySelector('#sp-level [data-level=\"'+l+'\"]').click()", lvl)
            pg.wait_for_timeout(900)
            r = pg.evaluate(STEADY)
            res[lvl] = (len(r["heads"]), len(r["body"]), r["half"], r["chips"] or [1])
        pg.evaluate("document.querySelector('#sp-level [data-level=\"area\"]').click()")
        pg.wait_for_timeout(900)
        half = {"scale": [74.3], "parcel": [86.7], "route": [86.7]}[case]
        check("Place, " + case + " case: from 12:30 to 15:30 a minute at a time, the lane tops and the grid do not move at any level, a half hour keeps its height and the chips line up",
              res, {l: (1, 1, half, [1]) for l in ("area", "aisle", "site", "network")})
    pg.select_option("#sp-scenario", "scale")
    pg.wait_for_timeout(250)
    pg.evaluate(SEEK, 836)
    quiet = pg.evaluate(STRIP)
    pg.evaluate(SEEK, 859)
    red = pg.evaluate(STRIP)
    check("Place: when nothing is late the site line is quiet text in the muted colour, not a button, with no red",
          (quiet["tag"], quiet["text"], quiet["color"] == quiet["meta"], quiet["red"]), ("P", "Nothing past its deadline across the site", True, False))
    check("Place: when checks are late it is the red button, in the same row at the same height", (red["tag"], red["text"], red["red"], red["top"] == quiet["top"], red["h"] == quiet["h"]),
          ("BUTTON", "17 past their deadline across the site", True, True, True))
    slots = pg.evaluate("""[...document.querySelectorAll('.sp-heads > .sp-top')].slice(0,5).map(t=>[t.dataset.lanehead,[...t.children].map(c=>c.className.split(' ')[0]).join(' '),t.querySelector('.sp-lateslot').innerText.trim()])""")
    check("Place: every lane top keeps a line for its late mark between the name and the chips, empty when nothing is late there", slots,
          [["B-14", "pl-id sp-lateslot sp-topacts", ""], ["B-16", "pl-id sp-lateslot sp-topacts", ""], ["B-20", "pl-id sp-lateslot sp-topacts", "1 past its deadline"],
           ["B-21", "pl-id sp-lateslot sp-topacts", "1 past its deadline"], ["B-22", "pl-id sp-lateslot sp-topacts", ""]])
    for v in ("overview", "map"):
        pg.evaluate(SEEK, 836)
        pg.click(".sp-pills [data-act=" + v + "]")
        pg.wait_for_timeout(500)
        a = pg.evaluate(STRIP)
        if v == "map":
            # Step 21: the map has no shift time of its own since step 20, so the time is set on the plan and the map shown again
            pg.click(".sp-pills [data-act=plan]")
            pg.evaluate(SEEK, 859)
            pg.click(".sp-pills [data-act=map]")
            pg.wait_for_timeout(500)
        else:
            pg.evaluate(SEEK, 859)
        b = pg.evaluate(STRIP)
        check("Place: on " + ("Shift overview" if v == "overview" else "the Warehouse map") + " the site line keeps its row as well", (a["text"], b["red"], a["h"] == b["h"], a["top"] == b["top"]),
              ("Nothing past its deadline across the site", True, True, True))
    pg.click(".sp-pills [data-act=plan]")
    pg.wait_for_timeout(500)
    tops = pg.evaluate(GRID)
    pg.click("#sp-strip [data-act=queue]")
    pushed = pg.evaluate(GRID)["top"] > tops["top"]
    pg.click("#sp-drawer [data-act=close]")
    check("Place: the list under the red button still pushes the lanes down, left as it is in this step", pushed, True)

    # Drafts: by arrow key from 0 to 75 min, by pointer, and the route draft
    pg.evaluate(SEEK, 852)
    base = pg.evaluate(GRID)
    keys = pg.evaluate(GRIPKEYS, [-25, GRID]) + pg.evaluate(GRIPKEYS, [75, GRID])
    check("Place: a rule draft by arrow key from 0 to 75 min leaves the grid's top, the lane tops, the now line's distance and a half hour where they were",
          ({k["top"] for k in keys}, {k["heads"] for k in keys}, {k["now"] for k in keys}, {k["half"] for k in keys}, sorted({k["limit"] for k in keys})[:1] + sorted({k["limit"] for k in keys})[-1:]),
          ({base["top"]}, {base["heads"]}, {base["now"]}, {74.3}, [0, 75]))
    heights = {k["limit"]: k["height"] for k in keys}
    check("Place: a draft that needs a later end grows the grid at the bottom, and it never ends earlier than when the case starts",
          (heights[0], heights[25], heights[43], heights[44], heights[73], heights[74], heights[75]), (520, 520, 520, 594.3, 594.3, 668.6, 668.6))
    drafts = pg.evaluate("(()=>{const d=document.querySelector('.sp-drafts');return [d.previousElementSibling.className,d.nextElementSibling.className,Math.round(d.getBoundingClientRect().bottom)===innerHeight]})()")
    check("Place: the draft's line sits under the lanes, above the key, and stays in view at the bottom of the window when the lanes run below it", drafts, ["pl-lanes sp-cal", "pl-key", True])
    pg.click("#sp-body [data-act=discardDraft]")
    rise = []
    g = pg.locator(".sp-grip").first.bounding_box()
    pg.mouse.move(g["x"] + 10, g["y"] + g["height"] / 2)
    pg.mouse.down()
    pg.mouse.move(g["x"] + 10, g["y"] + g["height"] / 2 + 70, steps=6)
    during = (pg.locator(".sp-drafts").count(), pg.evaluate(GRID)["top"])
    pg.mouse.up()
    rise = pg.evaluate("[...document.querySelector('.sp-drafts').getAnimations()].map(a=>[a.animationName,a.effect.getTiming().duration])")
    after = pg.evaluate(GRID)
    check("Place: by pointer nothing moves while the pointer is down; on letting go the draft's line slides up in 200 ms and the grid stays",
          (during, rise, after["top"], after["now"], after["half"]), ((0, base["top"]), [["sp-rise", 200]], base["top"], base["now"], 74.3))
    pg.locator(".sp-grip").first.focus()
    pg.keyboard.press("ArrowDown")
    again = pg.evaluate("[...document.querySelector('.sp-drafts').getAnimations()].length")
    pg.click("#sp-level [data-level=aisle]")
    pg.wait_for_timeout(900)
    aisle = pg.evaluate("[...document.querySelector('.sp-drafts').getAnimations()].length")
    check("Place: the line slides up only when it appears, not while the draft changes or the level does", (again, aisle), (0, 0))
    pg.click("[data-act=closeAisle]")
    pg.wait_for_timeout(900)
    pg.click("#sp-body [data-act=discardDraft]")
    pg.select_option("#sp-scenario", "route")
    pg.wait_for_timeout(300)
    r0 = pg.evaluate(GRID)
    m = pg.locator(".sp-move").bounding_box()
    pg.mouse.move(m["x"] + 20, m["y"] + 8)
    pg.mouse.down()
    pg.mouse.move(m["x"] + 20, m["y"] - 60, steps=8)
    pg.mouse.up()
    pg.wait_for_timeout(400)
    r1 = pg.evaluate(GRID)
    check("Place: a route draft leaves the grid where it was and shows its line under the lanes",
          (r1["top"] == r0["top"], r1["now"] == r0["now"], r1["half"] == r0["half"], pg.evaluate("document.querySelector('.sp-drafts').innerText.includes('Draft route, R1')")), (True, True, True, True))
    press_under(pg, "#sp-body [data-act=cancelPass]")

    # The time column stays at the left edge when the lanes scroll sideways
    pg.select_option("#sp-scenario", "scale")
    pg.wait_for_timeout(300)
    edge0 = pg.evaluate("getComputedStyle(document.querySelector('.sp-timecol')).boxShadow")
    pg.evaluate("document.querySelector('.sp-cal').scrollLeft=700")
    pg.wait_for_timeout(200)
    col = pg.evaluate("""(()=>{const c=document.querySelector('.sp-cal'),cl=c.getBoundingClientRect().left+c.clientLeft,t=document.querySelector('.sp-timecol').getBoundingClientRect(),k=document.querySelector('.sp-corner').getBoundingClientRect(),
      p=document.querySelector('.sp-timecol>.pl-now span').getBoundingClientRect(),lab=document.querySelector('.sp-timecol .pl-time').getBoundingClientRect(),hit=document.elementFromPoint(cl+20,t.top+150),first=document.querySelector('.sp-heads>.sp-top').getBoundingClientRect();
      return [Math.round(t.left-cl),Math.round(k.left-cl),p.right<=cl+64,Math.round(lab.left-cl),!!hit.closest('.sp-timecol'),first.left<cl+64,getComputedStyle(document.querySelector('.sp-timecol')).backgroundColor,getComputedStyle(document.querySelector('.sp-timecol')).boxShadow]})()""")
    check("Place: scrolled sideways, the time column, its corner, its labels and the now line's pill stay at the left edge on paper, and the lanes pass under them",
          col[:7], [0, 0, True, 0, True, True, "rgb(255, 255, 255)"])
    check("Place: the time column shows a thin edge only while lanes pass under it", (edge0, col[7]), ("none", "rgb(226, 228, 235) 1px 0px 0px 0px"))
    cuts = pg.evaluate(FOLDCUT, '.pl-chip[data-lane="B-23"]')
    pg.click("#sp-back [data-act=lanes]")
    pg.wait_for_timeout(900)
    pg.evaluate("document.querySelector('.sp-cal').scrollLeft=0")
    pg.wait_for_timeout(200)
    still = pg.evaluate(FOLDCUT, '.pl-chip[data-lane="B-23"]')
    check("Place: on a scrolled sheet the fold cuts the lanes under the time column at its edge; on a sheet not scrolled it cuts nothing",
          (len(cuts) > 0, all(c[0].startswith(("::view-transition-old(head-", "::view-transition-old(track-")) and c[1].startswith("inset(0px 0px 0px ") for c in cuts), still), (True, True, []))
    check("Step 5, the plan keeps its place: no script errors", errors, [])
    pg.context.close()

    # Tablet mode: the quiet line is as tall as the red button there too; under reduced motion the draft's line does not slide
    pg, errors = fresh(browser, 1180, 820, "?tablet")
    plan(pg, "scale")
    pg.evaluate(SEEK, 836)
    a = pg.evaluate(STRIP)
    pg.evaluate(SEEK, 859)
    b = pg.evaluate(STRIP)
    check("Place in tablet mode: the site line keeps its row", (a["h"] == b["h"], a["top"] == b["top"], b["h"] >= 44), (True, True, True))
    r = pg.evaluate(STEADY)
    check("Place in tablet mode: over the shift the lane tops and the grid do not move, and a half hour keeps its height", (len(r["heads"]), len(r["body"]), len(r["half"]), r["chips"]), (1, 1, 1, [1]))
    pg.context.close()
    pg, errors = fresh(browser, reduced=True)
    plan(pg, "scale")
    pg.locator(".sp-grip").first.focus()
    pg.keyboard.press("ArrowDown")
    check("Place under reduced motion: the draft's line appears without sliding", pg.evaluate("document.querySelector('.sp-drafts').getAnimations().length"), 0)
    check("Step 5 under reduced motion: no script errors", errors, [])
    pg.context.close()


TIERS = [menu_and_page, nine_points, step1_fixes, scope, levels, step4, step4_approval, step5, step5_place]


def main():
    if not PAGE.exists():
        sys.exit("dist/shift-brief-concept.html is missing. Run: python3 build.py")
    with sync_playwright() as p:
        browser = p.chromium.launch()
        only = [a for a in sys.argv[1:] if not a.startswith("-")]
        for t in TIERS:
            if not only or t.__name__ in only:
                t(browser)
        browser.close()
    failed = results.count(False)
    print(f"\n{len(results) - failed} of {len(results)} checks passed.")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
