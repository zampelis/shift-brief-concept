#!/usr/bin/env python3
"""Step 24: the rule page of the weekend plan, "A destination is not empty", takes the frame of the plan.

  python3 tests/test_rule_page.py

Run `python3 build.py` first. Needs Playwright with Chromium, like the other test files. The page is opened as a plain
file, so no port is used and this file can run beside any other. Exit code 0 means every check passed.

On the weekend case, with "To the deadline" chosen, the eleven points of step 24:
  1. from the job "Re-slot, wave 1: 48 pallets", its rule: the small line (Back to the plan, Rule, Set for this plan), the
     title and the sentence; the breadcrumb, the level switch, Site time, Open the plan again, the mark, the title row's
     buttons and Show on plan are gone, and the plan's last message is not shown at the foot
  2. at 1440 by 900 the head and the bar have the plan's boxes, and the page ends clear of the bar
  3. Back to the plan gives the same range, the same plan, the level Site and no job open
  4. a change: the chip Draft, the bar's message, both buttons enabled, Save in the look of Review and send, and the
     sentence, the drawing, Syntax and Sat 22:04 follow the draft
  5. Discard: the values back, the chip, the message, both disabled, the focus on Back to the plan, no scroll
  6. Save for this plan: the chip, the message, both disabled, the focus on Back to the plan, the plan keeps the values
  7. a draft is kept when she leaves and comes back
  8. the same page from "All plans follow" and from Rules in the menu, Rules marked in the menu
  9. after sending, at Sat 22:04, the page opens the same way and Back to the plan returns to the running plan
 10. at 1280 by 800 nothing overlaps and nothing is cut off
 11. under the head the page is as in the step 23 build (milestones/before-rule-head.html), part by part
No page errors anywhere, with motion and with reduced motion.
"""
import pathlib, sys

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGE = ROOT / "dist" / "shift-brief-concept.html"
BEFORE = ROOT / "milestones" / "before-rule-head.html"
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
    pg.evaluate("scrollTo(0, 0)")
    pg.click("#sp-wkrange")
    pg.click("#sp-wkrangepop [data-end=deadline]")
    pg.wait_for_timeout(600)
    return pg


def wait(pg, ms=500):
    pg.wait_for_timeout(ms if pg.reduced else ms + 900)


def open_job(pg, key):
    loc = pg.locator(f'#sp-wkdiary [data-wk="{key}"]').first
    loc.scroll_into_view_if_needed()
    pg.wait_for_timeout(100)
    loc.click()
    wait(pg, 350)


def by_job(pg):
    open_job(pg, "w1:0")
    pg.click("#sp-wkdetail [data-act=wkrules]")
    wait(pg, 700)


def by_menu(pg):
    pg.click(".nav button[data-v=rules]")
    wait(pg, 700)


def back(pg):
    pg.click("#sp-wkrst [data-act=wkplan]")
    wait(pg, 700)


def reach(pg, v):
    pg.select_option("#sp-wkr-reach", v)
    wait(pg, 300)


T = "s => (e => e ? e.innerText.replace(/\\s+/g, ' ').trim() : null)(document.querySelector(s))"
BOX = "s => (e => { if (!e) return null; const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)] })(document.querySelector(s))"
SMALL = "#sp-wkrst"
CHIP = "#sp-wkrchip"
MSG = "#sp-wkrmsg"
BTNS = "[...document.querySelectorAll('#sp-wkrulebar button')].map(b => [b.textContent, b.disabled, b.classList.contains('go')])"
FOCUS = "(a => a ? (a.dataset.act || '') + ':' + a.textContent.trim() : '')(document.activeElement)"
GONE = """(() => { const a = document.getElementById('sp-app'), t = a.innerText;
  return { crumb: !!a.querySelector('.pl-crumb'), level: document.getElementById('sp-level').children.length, mark: !!a.querySelector('.sp-wkrule .sp-kind16, .sp-titlerow'),
    words: ['All sites', 'Site time', 'Open the plan again', 'Show on plan'].filter(w => t.includes(w)),
    notice: getComputedStyle(document.getElementById('sp-notice')).display } })()"""
PLANSTATE = """(() => [document.getElementById('sp-wkrange').innerText.replace(/\\s+/g, ' ').trim(), document.querySelector('.sp-wkplanv').textContent,
  (document.querySelector('#sp-level [aria-pressed=true]') || {}).textContent, !!document.getElementById('sp-wkdetail').open, document.getElementById('sp-app').dataset.view])()"""
MARKED = "[...document.querySelectorAll('.nav button[aria-current]')].map(b => b.dataset.v)"
UNDER = "() => ['sp-wkruleboard', 'sp-wkrvalues', 'sp-wkrsyntax', 'sp-wkrprev'].map(i => document.getElementById(i).innerHTML).concat([document.querySelector('.sp-wkrule > .sp-bar').outerHTML])"


def head_ok(pg, label):
    check(f"{label}: the small line, the title and the sentence",
          [pg.evaluate(T, SMALL), pg.evaluate(T, "#sp-app h1"), (pg.evaluate(T, "#sp-wkrulesent") or "")[:52]],
          ["Back to the plan Rule Set for this plan", "A destination is not empty", "When a driver reports that a destination is not empt"])
    check(f"{label}: nothing of the old head, and the plan's message not shown at the foot", pg.evaluate(GONE),
          {"crumb": False, "level": 0, "mark": False, "words": [], "notice": "none"})


def part_a(browser):
    print("\n1 to 7. The head, the boxes, the way back, a draft, Discard, Save and a kept draft (1440 by 900)")
    pg = fresh(browser)
    plan_box = {k: pg.evaluate(BOX, s) for k, s in [("small", "#sp-wkst"), ("h1", "h1.sp-wktitle"), ("lead", ".sp-wkintro"), ("bar", "#sp-wkcommit")]}
    plan_h1 = pg.evaluate("(c => [c.fontSize, c.fontWeight])(getComputedStyle(document.querySelector('h1.sp-wktitle')))")
    before = pg.evaluate(PLANSTATE)
    open_job(pg, "w1:0")
    check("1: the job is Re-slot, wave 1: 48 pallets", pg.evaluate(T, "#sp-wkdh"), contains="Re-slot, wave 1: 48 pallets")
    pg.click("#sp-wkdetail [data-act=wkrules]")
    wait(pg, 700)
    head_ok(pg, "1")
    check("1: the chip has the look of the plan's chip Sent", pg.evaluate("document.querySelector('#sp-wkrchip .sp-wkchip').className"), "sp-wkchip sp-wksent")
    check("1: the bar's message is the page's status", [pg.evaluate(T, MSG), pg.evaluate("document.getElementById('sp-wkrmsg').getAttribute('role')"),
          pg.evaluate("document.querySelector('#sp-wkrmsg strong').textContent")], ["No changes to save.", "status", "No changes to save."])
    rule_box = {k: pg.evaluate(BOX, s) for k, s in [("small", "#sp-wkrst"), ("h1", "#sp-app h1"), ("lead", "#sp-wkrulesent"), ("bar", "#sp-wkrcommit")]}
    check("2: the title has the plan's box and type, 34 px, weight 600, at 280, 59",
          [rule_box["h1"], pg.evaluate("(c => [c.fontSize, c.fontWeight])(getComputedStyle(document.querySelector('#sp-app h1')))")],
          [[280, 59, plan_box["h1"][2], plan_box["h1"][3]], ["34px", "600"]])
    check("2: the plan's title for comparison", [plan_box["h1"][:2], plan_h1], [[280, 59], ["34px", "600"]])
    check("2: the small line at top 32 and the plan's height; the sentence at top 106; the bar at 838, 62 high, as the plan's",
          [rule_box["small"][:2], rule_box["small"][3], rule_box["lead"][1], rule_box["bar"]],
          [[280, 32], plan_box["small"][3], 106, plan_box["bar"]])
    check("2: Back to the plan and the chip are as high as the line", [pg.evaluate(BOX, "#sp-wkrst .sp-wkrtoplan")[3], pg.evaluate(BOX, "#sp-wkrchip .sp-wkchip")[3]], [25, 25])
    fold = pg.evaluate(BOX, ".sp-wkrule > .sp-bar")
    check("2: the folded plan's line about 24 px under the sentence", 20 <= fold[1] - (rule_box["lead"][1] + rule_box["lead"][3]) <= 28)
    pg.evaluate("scrollTo(0, document.documentElement.scrollHeight)")
    pg.wait_for_timeout(200)
    check("2: at the end of the page the content stays clear of the bar",
          pg.evaluate("document.getElementById('sp-wkrprev').getBoundingClientRect().bottom <= document.getElementById('sp-wkrcommit').getBoundingClientRect().top"))
    pg.evaluate("scrollTo(0, 0)")
    back(pg)
    check("3: Back to the plan: the same range, the same plan, the level Site, no job open", pg.evaluate(PLANSTATE), before)
    check("3: the plan's range is the deadline and the level Site", [before[0][:2] != "", before[2], before[3], before[4]], [True, "Site", False, "lanes"])
    by_job(pg)
    board0, syn0, prev0 = pg.evaluate(T, "#sp-wkruleboard"), pg.evaluate(T, "#sp-wkrsyntax"), pg.evaluate(T, "#sp-wkrprev")
    reach(pg, "same")
    check("4: a change: the chip Draft, the bar's message, both buttons enabled, Save in the look of Review and send",
          [pg.evaluate(T, CHIP), pg.evaluate("document.querySelector('#sp-wkrchip .sp-wkchip').className"), pg.evaluate(T, MSG),
           pg.evaluate("document.querySelector('#sp-wkrmsg strong').textContent"), pg.evaluate(BTNS)],
          ["Draft", "sp-wkchip sp-wkdraft", "Changed, not saved yet. The plan still follows the saved values.", "Changed, not saved yet.",
           [["Discard", False, False], ["Save for this plan", False, True]]])
    check("4: the sentence, the drawing, Syntax and Sat 22:04 follow the draft",
          ["within the same aisle" in pg.evaluate(T, "#sp-wkrulesent"), pg.evaluate(T, "#sp-wkruleboard") != board0, pg.evaluate(T, "#sp-wkrsyntax") != syn0,
           pg.evaluate(T, "#sp-wkrprev") != prev0, "With the draft." in pg.evaluate(T, "#sp-wkrprev")], [True] * 5)
    check("4: the bar keeps its height with the buttons enabled", pg.evaluate(BOX, "#sp-wkrcommit")[3], 62)
    y0 = pg.evaluate("Math.round(scrollY)")
    pg.click("#sp-wkrulebar [data-act=wkrdiscard]")
    wait(pg, 300)
    check("5: Discard: the values back, the chip, the message, both disabled, the focus on Back to the plan, no scroll",
          [pg.evaluate("document.getElementById('sp-wkr-reach').value"), "within 2 aisles" in pg.evaluate(T, "#sp-wkrulesent"), pg.evaluate(T, CHIP), pg.evaluate(T, MSG),
           pg.evaluate(BTNS), pg.evaluate(FOCUS), pg.evaluate("Math.round(scrollY)"), pg.evaluate(T, "#sp-wkrprev") == prev0],
          ["2", True, "Set for this plan", "The draft is discarded.", [["Discard", True, False], ["Save for this plan", True, False]], "wkplan:Back to the plan", y0, True])
    reach(pg, "same")
    y0 = pg.evaluate("Math.round(scrollY)")
    pg.click("#sp-wkrulebar [data-act=wkrsave]")
    wait(pg, 300)
    check("6: Save for this plan: the chip, the message, both disabled, the focus on Back to the plan, no scroll",
          [pg.evaluate(T, CHIP), pg.evaluate(T, MSG), pg.evaluate("document.querySelector('#sp-wkrmsg strong').textContent"), pg.evaluate(BTNS),
           pg.evaluate(FOCUS), pg.evaluate("Math.round(scrollY)")],
          ["Set for this plan", "Saved for this plan. The weekend follows these values.", "Saved for this plan.", [["Discard", True, False], ["Save for this plan", True, False]],
           "wkplan:Back to the plan", y0])
    check("6: the saved values hold, with no draft", ["within the same aisle" in pg.evaluate(T, "#sp-wkrulesent"), "With the draft." in pg.evaluate(T, "#sp-wkrprev")], [True, False])
    reach(pg, "ask")
    check("6: the saved message stays until the next change", pg.evaluate(T, MSG), "Changed, not saved yet. The plan still follows the saved values.")
    back(pg)
    by_job(pg)
    check("7: a draft is kept when she leaves and comes back: the value, the chip Draft, the message for a change",
          [pg.evaluate("document.getElementById('sp-wkr-reach').value"), pg.evaluate(T, CHIP), pg.evaluate(T, MSG), pg.evaluate(BTNS)],
          ["ask", "Draft", "Changed, not saved yet. The plan still follows the saved values.", [["Discard", False, False], ["Save for this plan", False, True]]])
    pg.click("#sp-wkrulebar [data-act=wkrdiscard]")
    wait(pg, 300)
    back(pg)
    by_job(pg)
    check("6: the saved message goes when she leaves the page", [pg.evaluate(T, MSG), pg.evaluate("document.getElementById('sp-wkr-reach').value")], ["No changes to save.", "same"])
    pg.context.close()


def part_b(browser):
    print("\n8 and 9. The other ways in, and after sending")
    for reduced in (True, False):
        label = "reduced motion" if reduced else "with motion"
        pg = fresh(browser, reduced=reduced)
        pg.evaluate("scrollTo(0, 0)")
        pg.click("#sp-wkplan1")
        pg.wait_for_timeout(400)
        pg.click("#sp-wkplans .sp-wkplrule")
        wait(pg, 700)
        head_ok(pg, f"8, All plans follow, {label}")
        check(f"8, All plans follow, {label}: Rules is the marked item of the menu", pg.evaluate(MARKED), ["rules"])
        back(pg)
        by_menu(pg)
        head_ok(pg, f"8, Rules in the menu, {label}")
        check(f"8, Rules in the menu, {label}: Rules is the marked item of the menu", pg.evaluate(MARKED), ["rules"])
        back(pg)
        check(f"8, {label}: back on the plan, Shift plan marked", [pg.evaluate("document.getElementById('sp-app').dataset.view"), pg.evaluate(MARKED)], ["lanes", ["shiftplan"]])
        pg.evaluate("scrollTo(0, 0)")
        pg.click("#sp-wkcommit [data-act=wksend]")
        pg.wait_for_timeout(300)
        pg.click("#sp-wksend [data-act=wksendgo]")
        wait(pg)
        pg.select_option("#sp-wkjump", label="Sat 22:04, a driver's report")
        wait(pg)
        by_menu(pg)
        head_ok(pg, f"9, sent, at Sat 22:04, {label}")
        check(f"9, {label}: the bar with no changes", [pg.evaluate(T, MSG), pg.evaluate(BTNS)], ["No changes to save.", [["Discard", True, False], ["Save for this plan", True, False]]])
        back(pg)
        check(f"9, {label}: Back to the plan returns to the running plan at Sat 22:04",
              [pg.evaluate("document.getElementById('sp-app').dataset.view"), pg.evaluate(T, "#demo .dr-now"), pg.evaluate("!!document.querySelector('#sp-wkst .sp-wksent')")],
              ["lanes", "Sat 22:04, a driver's report", True])
        pg.context.close()


def part_c(browser):
    print("\n10. At 1280 by 800")
    pg = fresh(browser, 1280, 800)
    by_job(pg)
    for state in ("as she opens it", "with a draft"):
        if state == "with a draft":
            reach(pg, "same")
            pg.evaluate("scrollTo(0, 0)")
            pg.wait_for_timeout(200)
        got = pg.evaluate("""(() => { const R = e => e.getBoundingClientRect(), s = [...document.querySelectorAll('#sp-wkrst > *')].map(R), w = innerWidth,
          h1 = R(document.querySelector('#sp-app h1')), se = R(document.getElementById('sp-wkrulesent')), m = R(document.getElementById('sp-wkrmsg')),
          bs = [...document.querySelectorAll('#sp-wkrulebar button')].map(R), bar = R(document.getElementById('sp-wkrcommit'));
          return { line: s.every((r, i) => i === 0 || r.left >= s[i - 1].right), inside: s.concat([h1, se, m, bar], bs).every(r => r.left >= 0 && r.right <= w + 0.5),
            stack: s.every(r => r.bottom <= h1.top + 1) && h1.bottom <= se.top + 1, msg: bs.every(b => b.left >= m.right), oneRow: bs.every(b => Math.abs(b.top - bs[0].top) < 1),
            barH: Math.round(bar.height), barBottom: Math.round(bar.bottom), wide: document.documentElement.scrollWidth <= document.documentElement.clientWidth,
            nowrap: [...document.querySelectorAll('#sp-wkrst > *, #sp-wkrulebar button')].every(e => e.scrollWidth <= e.clientWidth + 1) } })()""")
        check(f"10, {state}: nothing overlaps or is cut off in the head and the bar", got,
              {"line": True, "inside": True, "stack": True, "msg": True, "oneRow": True, "barH": 62, "barBottom": 800, "wide": True, "nowrap": True})
    pg.context.close()


def part_d(browser):
    print("\n11. Under the head, the page as in the step 23 build")
    if not BEFORE.exists():
        check("11: milestones/before-rule-head.html is there", False)
        return
    got = []
    for page in (BEFORE, PAGE):
        pg = fresh(browser, page=page)
        by_job(pg)
        a = pg.evaluate(UNDER)
        reach(pg, "same")
        b = pg.evaluate(UNDER)
        got.append((a, b))
        pg.context.close()
    names = ["the drawing", "Values", "Syntax", "Sat 22:04", "the folded plan's line"]
    for i, n in enumerate(names):
        check(f"11: {n}, as opened and with a draft, the same as in step 23", [got[1][0][i] == got[0][0][i], got[1][1][i] == got[0][1][i]], [True, True])


with sync_playwright() as p:
    browser = p.chromium.launch()
    part_a(browser)
    part_b(browser)
    part_c(browser)
    part_d(browser)
    browser.close()

print()
check("no page errors", ERRORS, [])
print(f"\n{sum(results)} of {len(results)} checks passed")
sys.exit(0 if all(results) else 1)
