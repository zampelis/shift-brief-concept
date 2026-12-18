#!/usr/bin/env python3
"""Step 18: adding a job, her own or a robot scan, and the mending of Part 0.

  python3 tests/test_add.py

Run `python3 build.py` first. Needs Playwright with Chromium, like the other test files. The page is opened as a plain
file, so no port is used and this file can run beside any other. Exit code 0 means every check passed.

On the weekend case, with "To the deadline" chosen, from the plan she is shown first (Forward zone first), no answers:
  0. Part 0: the bar on one line at 1280 by 800 after a first change and at every stop after sending, Next with its hour only
     below 1400 and its full words as its name; the third tile's caption without "locations" and the two small lines beside
     the tiles at 1440; folding back after a removal put back and a move put back, Undo bringing her plan back, a renamed
     plan staying with "No changes"; the rule page at its top when opened from a job
  1. the two ways in: "New job" in the bar, and the dashed box in the free part of a lane cell under the pointer, hidden from
     screen readers and out of the tab order; nothing in the plan changes before "Add to the plan"; Escape, the X, a press
     outside and opening another job are Cancel
  2. the new job: the card follows the fields, a shift out of view grows the range, Cancel, Escape and the X leave the page as
     it was
  3. her own job: Back aisles, Sat 14:00, 2 drivers, 3 h each (37.1 h, 14 h, 62 of 62 by Sat 14:00, Nothing; 3 of 12 off the
     WMS queue, 9 stay), the preview equal to the page after "Add to the plan", the caption, the amber line over the limit;
     Forward pick, Fri 14:00, 2 drivers, 8 h each, and where each job lands
  4. the robot scan: Forward pick, Fri 14:00, from 18:00 (wave 2 on Fri 22:00, 31.1 h, 14 h, 62 of 62 by Sat 06:00,
     Nothing, two questions), the preview equal to the page after it
  5. opened again: a change takes effect at once and Undo takes it back; Delete and Undo; a removal put back while her job
     stays keeps her on her plan; the picker's lines; the menu's rows
  6. a plan with a job and a scan of hers, sent and replayed to Monday: her job on the driver's handheld when its shift
     starts and reported by its end, her scan's results as a moment of their own
  7. the keyboard: "New job" from the bar with the cursor in Name, the switch with the cursor on Where, the fields, Escape
No page errors anywhere, at 1440 by 900 and 1280 by 800, with motion and with reduced motion.
Step 31 (17 December): "New job" left the bar. Every press of it is now a press of the slot of forward pick on the running shift,
which opens the same form with the same values; point 1's checks of the box are restated for the slot, a real button in the tab
order named with its place and shift, and the focus after Escape goes back to the slot.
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


def fresh(browser, w=1440, h=900, reduced=True, deadline=True):
    ctx = browser.new_context(viewport={"width": w, "height": h}, reduced_motion="reduce" if reduced else "no-preference")
    pg = ctx.new_page()
    pg.on("pageerror", lambda e: ERRORS.append(str(e)))
    pg.on("console", lambda m: ERRORS.append(m.text) if m.type == "error" else None)
    pg.goto(PAGE.as_uri())
    pg.wait_for_timeout(300)
    # Step 23: the Shift plan opens on the weekend, so nothing is chosen in the remote
    pg.click(".nav button[data-v=shiftplan]")
    pg.wait_for_timeout(550)
    pg.reduced = reduced
    if deadline:
        rng(pg, "deadline")
    return pg


def wait(pg, ms=500):
    pg.wait_for_timeout(ms if pg.reduced else ms + 900)


def rng(pg, end):
    pg.evaluate("scrollTo(0, 0)")
    pg.click("#sp-wkrange")
    pg.click(f"#sp-wkrangepop [data-end={end}]")
    pg.wait_for_timeout(600)


def open_job(pg, key):
    loc = pg.locator(f'#sp-wkdiary [data-wk="{key}"]').first
    loc.scroll_into_view_if_needed()
    pg.wait_for_timeout(100)
    loc.click()
    wait(pg, 350)


def close(pg):
    pg.keyboard.press("Escape")
    pg.wait_for_timeout(300)


def new_job(pg):
    # Step 31: New job left the bar; the slot of Forward pick on the running shift opens the same form with the same values
    pg.click('#sp-wkdiary .sp-wkslot[data-addlane="fwd"][data-addrow="0"]')
    wait(pg, 700)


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


def add(pg):
    pg.click("#sp-wkdetail [data-act=wknewadd]")
    wait(pg, 700)


def the_job(pg, name="Clear broken pallets in B-12", lane="back", shift=4, people=2, hours=3):
    new_job(pg)
    pg.fill("#sp-wkf-name", name)
    field(pg, "lane", lane)
    field(pg, "shift", shift)
    step_to(pg, "people", people)
    step_to(pg, "hours", hours)


def the_scan(pg, lane="fwd", shift=1, frm=18):
    new_job(pg)
    pg.click("#sp-wkdetail [data-act=wknkind][data-kind=scan]")
    wait(pg, 600)
    field(pg, "lane", lane)
    field(pg, "shift", shift)
    field(pg, "from", frm)


FIG = "[...document.querySelectorAll('#sp-wkline .sp-wkfig')].map(f => f.querySelector('strong').textContent)"
# What shows: the words as laid out, less what is only for screen readers, first letters as the captions show them
SEEN = r"""el => {let t = el.innerText;for (const x of el.querySelectorAll('.sp-sr')) t = t.replace(x.textContent.trim(), '');return t.replace(/\s+/g, ' ').trim().toLowerCase()}"""
STATE = r"""() => {const T = e => (e ? e.textContent.replace(/\s+/g, ' ').trim() : '');
  const rows = [...document.querySelectorAll('#sp-wkdiary .sp-wkrow')];
  return {figures: [...document.querySelectorAll('#sp-wkline .sp-wkfig')].map(f => [f.dataset.wkline, T(f.querySelector('strong')), T(f.querySelector('.sp-wkcap')), T(f.querySelector('.sp-wkcap2'))]),
    lead: T(document.querySelector('.sp-wkintro')),
    jobs: rows.flatMap(r => [...r.querySelectorAll('.pl-task, .sp-wkscan')].map(b => [b.dataset.wk, T(r.querySelector('.pl-time')), T(b)])),
    lines: rows.map(r => [T(r.querySelector('.pl-time')), T(r.querySelector('.sp-wkhotxt'))]),
    people: [...document.querySelectorAll('#sp-wkdiary .sp-wknote')].map(T), plan: T(document.querySelector('#sp-wkplan1 .sp-wkplanv'))}}"""
PLAN = "document.querySelector('#sp-wkplan1 .sp-wkplanv').textContent"
BAR = "document.getElementById('sp-wkmsg').innerText.replace(/\\s+/g, ' ').trim()"
ONE = """() => {const b = document.getElementById('sp-wkcommit'), m = document.getElementById('sp-wkmsg'), g = b.querySelector('.sp-wkcommitr');
  return Math.abs(m.getBoundingClientRect().top - g.getBoundingClientRect().top) < 12}"""
PREVIEW = r"""() => {const d = document.getElementById('sp-wkdetail');
  return [...d.querySelectorAll('.sp-wkfwhat .sp-wkuline')].map(li => {const s = li.querySelector('.sp-wkpd'), c = s.cloneNode(true); c.querySelectorAll('.sp-sr').forEach(x => x.remove());
    const a = s.querySelector('.sp-wkarr path');
    return [li.firstElementChild.textContent, c.textContent.trim(), s.classList.contains('sp-wkworse') ? 'amber' : 'green', a ? (a.getAttribute('d').startsWith('M6 10') ? 'up' : 'down') : '']})
   .concat([...d.querySelectorAll('.sp-wkfwhat .sp-wkfnote')].map(p => [p.textContent]))}"""
SHIFT_OF = "k => (b => b ? b.closest('.sp-wkrow').querySelector('.pl-time').textContent : null)(document.querySelector('#sp-wkdiary [data-wk=\"' + k + '\"]'))"
PEOPLE = "i => document.querySelector('.sp-wkrow[data-shift=\"' + i + '\"] .sp-wknote').innerText.split('\\n')"


def part0_bar(b):
    print("\n0. Part 0: the bar at 1280, Next, the caption, folding back, the rule page")
    pg = fresh(b, 1280, 800)
    check("1280, the draft: one line", pg.evaluate(ONE), True)
    for what, act in (("a removal", lambda: (open_job(pg, "w2:0"), pg.click("#sp-wkdetail [data-act=wkremove]"), wait(pg))),
                      ("a move", lambda: (open_job(pg, "w1:0"), pg.select_option("#sp-wkhand", "2"), wait(pg), close(pg))),
                      ("the back-aisle checks moved", lambda: (open_job(pg, "back:0"), pg.select_option("#sp-wkhand", "3"), wait(pg), close(pg))),
                      ("a job added", lambda: (new_job(pg), pg.fill("#sp-wkf-name", "Clear broken pallets in B-12"), add(pg))),
                      ("a scan added", lambda: (new_job(pg), pg.click("#sp-wkdetail [data-act=wknkind][data-kind=scan]"), wait(pg), add(pg)))):
        act()
        check(f"1280, after a first change, {what}: one line ({pg.evaluate(BAR)[:60]})", pg.evaluate(ONE), True)
        pg.click("#sp-wkundo")
        wait(pg)
    check("1280, the first change's sentence is short: This is your own plan now.", (open_job(pg, "w2:0"), pg.click("#sp-wkdetail [data-act=wkremove]"), wait(pg), pg.evaluate(BAR))[-1],
          "Wave 2 removed. This is your own plan now. Rename Undo")
    pg.click("#sp-wkundo")
    wait(pg)
    pg.click("#sp-wkcommit [data-act=wksend]")
    pg.wait_for_timeout(300)
    pg.click("#sp-wksend [data-act=wksendgo]")
    wait(pg)
    two, n = [], 0
    while n < 30:
        if not pg.evaluate(ONE):
            two.append(pg.evaluate(BAR))
        nx = pg.locator("#demo [data-act=wknext]")
        if nx.is_disabled():
            break
        if n == 3:
            # Step 19: Next is in the demo remote, with its key; its name and the line under it have the full words
            check("1280: Next in the remote says Next with its key, its name has the full words, and so does the line under it",
                  [nx.inner_text().replace("\n", " ").strip(), nx.get_attribute("aria-label").replace("Next: ", "Next is "), pg.evaluate("document.querySelector('#demo .dr-line').textContent")],
                  ["N Next", pg.evaluate("document.querySelector('#demo .dr-line').textContent"), pg.evaluate("document.querySelector('#demo .dr-line').textContent")])
        nx.click()
        wait(pg, 200)
        n += 1
    check(f"1280: one line at every stop after sending ({n + 1} stops)", two, [])
    pg.context.close()
    pg = fresh(b, 1440, 900)
    check("1440: the third tile's caption shows without 'locations', and keeps it for screen readers",
          [pg.evaluate(SEEN, pg.query_selector("#sp-wkline [data-wkline=free]")), pg.evaluate("document.querySelector('#sp-wkline [data-wkline=free] .sp-wkcap').textContent")],
          ["62 of 62 free for inbound, by sat 14:00", "Locations free for inbound, by Sat 14:00"])
    check("1440, to the deadline, Forward zone first: the two small lines beside the tiles", pg.evaluate("document.getElementById('sp-wkline').classList.contains('sp-wkunder')"), False)
    pg.click("#sp-wkcommit [data-act=wksend]")
    pg.wait_for_timeout(300)
    pg.click("#sp-wksend [data-act=wksendgo]")
    wait(pg)
    nx = pg.locator("#demo [data-act=wknext]")
    check("1440: the remote says what is next in full", pg.evaluate("document.querySelector('#demo .dr-line').textContent"), "Next is Fri 14:00, shift starts")
    under, n = [], 0
    while n < 30:
        if pg.evaluate("document.getElementById('sp-wkline').classList.contains('sp-wkunder')"):
            under.append(pg.evaluate("document.querySelector('#sp-wkclock .sp-wktime').textContent"))
        nx = pg.locator("#demo [data-act=wknext]")
        if nx.is_disabled():
            break
        nx.click()
        wait(pg, 200)
        n += 1
    check(f"1440, Forward zone first sent: the small lines beside the tiles at every stop ({n + 1} stops)", under, [])
    pg.context.close()


def part0_fold(b):
    pg = fresh(b)
    s0 = pg.evaluate(STATE)
    open_job(pg, "w2:0")
    pg.click("#sp-wkdetail [data-act=wkremove]")
    wait(pg)
    pg.evaluate("scrollTo(0, 0)")
    pg.click("#sp-wkudoor1")
    pg.wait_for_timeout(300)
    pg.click("#sp-wkulist [data-act=wkputback][data-id=w2]")
    wait(pg)
    check("fold: wave 2 removed and put back, she is on Forward zone first again", [pg.evaluate(BAR), pg.evaluate(PLAN)],
          ["Wave 2 is back in the plan. You are on Forward zone first again.", "Forward zone first"])
    s1 = pg.evaluate(STATE)
    pg.evaluate("scrollTo(0, 0)")
    pg.click("#sp-wkplan1")
    pg.wait_for_timeout(300)
    check("fold: her plan is gone from the picker, the page as it was", [pg.evaluate("document.querySelectorAll('#sp-wkplans .sp-wkplmine, #sp-wkplans .sp-wkplgrp').length"), s1 == s0], [0, True])
    close(pg)
    open_job(pg, "w1:0")
    pg.select_option("#sp-wkhand", "2")
    wait(pg)
    pg.click("#sp-wkdetail [data-act=wkhandback]")
    wait(pg)
    check("fold: wave 1 moved and put back, with Undo", [pg.evaluate(BAR), pg.evaluate(PLAN)],
          ["Wave 1 is back on Fri 14:00. You are on Forward zone first again. Undo", "Forward zone first"])
    pg.click("#sp-wkundo")
    wait(pg)
    check("fold: Undo brings her plan back as it was", [pg.evaluate(PLAN), pg.evaluate(SHIFT_OF, "w1:0")], ["My plan", "Fri 22:00"])
    close(pg)
    pg.evaluate("scrollTo(0, 0)")
    pg.click("#sp-wkplan1")
    pg.wait_for_timeout(300)
    pg.click("#sp-wkplans [data-act=wkrename]")
    pg.wait_for_timeout(250)
    pg.fill("#sp-wkren", "Wave 1 at night")
    pg.keyboard.press("Enter")
    pg.wait_for_timeout(300)
    close(pg)
    open_job(pg, "w1:0")
    pg.click("#sp-wkdetail [data-act=wkhandback]")
    wait(pg)
    close(pg)
    pg.evaluate("scrollTo(0, 0)")
    pg.click("#sp-wkplan1")
    pg.wait_for_timeout(300)
    check("a renamed plan stays, with No changes", [pg.evaluate(PLAN), pg.evaluate("document.querySelector('#sp-wkplans .sp-wkplmine .sp-wkplname').innerText.replace(/\\s+/g, ' ').trim()")],
          ["Wave 1 at night", "Wave 1 at night From Forward zone first No changes Rename"])
    close(pg)
    # the rule page opens at its top
    open_job(pg, "w2:0")
    pg.click("#sp-wkdetail [data-act=wkrules]")
    pg.wait_for_timeout(900)
    check("the rule page opens at its top when she comes from a job", [pg.evaluate("Math.round(scrollY)"), pg.evaluate("!!document.querySelector('.sp-wkrule')")], [0, True])
    pg.context.close()


def ways_in(b):
    print("\n1. The two ways in")
    pg = fresh(b)
    s0 = pg.evaluate(STATE)
    new_job(pg)
    check("New job from the slot of forward pick on the running shift: a dashed card there, Not added yet",
          [pg.evaluate(SHIFT_OF, "new"), pg.evaluate("document.querySelector('#sp-wkdiary [data-wk=\"new\"]').closest('.sp-wkcell').style.gridColumn"),
           pg.evaluate("document.querySelector('#sp-wkdiary [data-wk=\"new\"]').innerText.replace(/\\s+/g, ' ').trim()")],
          ["Fri 06:00", "2", "New job 1 driver, 2 h Not added yet"])
    check("its popover opens beside it, titled New job, with the switch", [pg.locator("#sp-wkdetail").is_visible(), pg.evaluate("document.getElementById('sp-wkdh').textContent"),
          pg.evaluate("[...document.querySelectorAll('#sp-wkdetail [data-act=wknkind]')].map(b => b.textContent + ':' + b.getAttribute('aria-pressed'))")],
          [True, "New job", ["Your own job:true", "Robot scan:false"]])
    s1 = pg.evaluate(STATE)
    check("nothing in the plan changes before Add to the plan", [s1["figures"], s1["lead"], s1["lines"], s1["people"]], [s0["figures"], s0["lead"], s0["lines"], s0["people"]])
    close(pg)
    check("Escape is Cancel: the dashed card goes, the page as it was", [pg.locator('#sp-wkdiary [data-wk="new"]').count(), pg.evaluate(STATE) == s0], [0, True])
    # the box under the pointer; restated at step 31: the box became the slot, a real button named with its place and shift, in
    # the tab order, not shown at rest
    cell = pg.locator('#sp-wkdiary .sp-wkrow[data-shift="0"] .sp-wkcell[style*="grid-column:3"]')
    box = cell.locator(".sp-wkslot")
    check("the slot is a button named with its place and shift, in the tab order, and not shown at rest",
          [box.get_attribute("aria-label"), box.evaluate("e => e.tabIndex"), box.evaluate("e => getComputedStyle(e).opacity")], ["New job, Back aisles, Fri 06:00", 0, "0"])
    cell.scroll_into_view_if_needed()
    cell.hover()
    pg.wait_for_timeout(200)
    check("under the pointer the cell shows the dashed New job slot", [box.evaluate("e => getComputedStyle(e).opacity"), box.inner_text().strip()], ["1", "New job"])
    box.click()
    wait(pg, 700)
    check("a press starts a new job there, with its lane and shift filled in", [pg.evaluate(SHIFT_OF, "new"), pg.input_value("#sp-wkf-lane"), pg.input_value("#sp-wkf-shift")], ["Fri 06:00", "back", "0"])
    pg.click("#sp-wkdetail [data-act=wkclose]")
    pg.wait_for_timeout(400)
    check("the X is Cancel", [pg.locator('#sp-wkdiary [data-wk="new"]').count(), pg.evaluate(STATE) == s0], [0, True])
    new_job(pg)
    pg.mouse.click(700, 120)
    wait(pg)
    check("a press outside is Cancel", [pg.locator('#sp-wkdiary [data-wk="new"]').count(), pg.locator("#sp-wkdetail").is_visible(), pg.evaluate(STATE) == s0], [0, False, True])
    new_job(pg)
    open_job(pg, "w2:0")
    check("opening another job is Cancel: that job's popover opens", [pg.locator('#sp-wkdiary [data-wk="new"]').count(), pg.evaluate("document.getElementById('sp-wkdh').textContent")], [0, "Re-slot, wave 2: 14 pallets"])
    close(pg)
    check("no slot in the People lane, nor on the shift kept free", pg.evaluate("[document.querySelectorAll('#sp-wkdiary .sp-wkcell[style*=\"grid-column:5\"] .sp-wkslot').length, document.querySelectorAll('.sp-wkrow[data-shift=\"7\"] .sp-wkslot').length]"), [0, 0])
    pg.context.close()


def the_new_job(b):
    print("\n2. The new job, before it is added")
    pg = fresh(b, deadline=False)
    s0 = pg.evaluate(STATE)
    new_job(pg)
    field(pg, "lane", "back")
    check("the card follows the lane", pg.evaluate("document.querySelector('#sp-wkdiary [data-wk=\"new\"]').closest('.sp-wkcell').style.gridColumn"), "3")
    field(pg, "shift", 6)
    check("a shift out of view grows the range, and the card follows it", [pg.evaluate(SHIFT_OF, "new"), pg.locator('#sp-wkdiary [data-wk="new"]').is_visible(), pg.locator("#sp-wkdetail").is_visible()],
          ["Sun 06:00", True, True])
    pg.click("#sp-wkdetail [data-act=wknewcancel]")
    wait(pg)
    check("Cancel takes the card away", pg.locator('#sp-wkdiary [data-wk="new"]').count(), 0)
    s2 = pg.evaluate(STATE)
    check("the plan itself as it was (figures, people, handover lines)", [s2["people"][:3], s2["lines"][:3]], [s0["people"][:3], s0["lines"][:3]])
    new_job(pg)
    check("Add to the plan is off until the job has a name", pg.locator("#sp-wkdetail [data-act=wknewadd]").is_disabled(), True)
    pg.fill("#sp-wkf-name", "<b>Pallets</b> & more")
    check("as she types the card says the name, as words", pg.evaluate("document.querySelector('#sp-wkdiary [data-wk=\"new\"] .sp-wknewt').textContent"), "<b>Pallets</b> & more")
    check("with a name, Add to the plan is on", pg.locator("#sp-wkdetail [data-act=wknewadd]").is_enabled(), True)
    close(pg)
    pg.context.close()


def her_job(b):
    print("\n3. A job of her own")
    pg = fresh(b)
    the_job(pg)
    check("the dashed card follows the fields", [pg.evaluate(SHIFT_OF, "new"), pg.evaluate("document.querySelector('#sp-wkdiary [data-wk=\"new\"]').innerText.replace(/\\s+/g, ' ').trim()")],
          ["Sat 14:00", "Clear broken pallets in B-12 2 drivers, 3 h each Not added yet"])
    check("the line under the fields", pg.evaluate("document.querySelector('#sp-wkdetail .sp-wkfsum').textContent"), "6 h of driver time, off the WMS queue.")
    prev = pg.evaluate(PREVIEW)
    check("What it changes: driver hours, the shift's queue, nothing else moves", prev,
          [["Driver hours", "6 h more", "amber", "up"], ["Off the WMS queue, Sat 14:00", "2 more", "amber", "up"], ["Nothing else moves."]])
    check("nothing changed before adding", pg.evaluate(FIG), ["31.1 h", "14 h", "62 of 62", "Nothing"])
    add(pg)
    check("added: 37.1 h, 14 h, 62 of 62 free by Sat 14:00, Nothing", [pg.evaluate(FIG), pg.evaluate(SEEN, pg.query_selector("#sp-wkline [data-wkline=free]"))],
          [["37.1 h", "14 h", "62 of 62", "Nothing"], "62 of 62 free for inbound, by sat 14:00"])
    check("the preview was what the page shows now: 6 h more", round(float(pg.evaluate(FIG)[0].split()[0]) - 31.1, 1), 6.0)
    check("the bar: Job added. This is your own plan now. Rename and Undo; the focus on Undo", [pg.evaluate(BAR), pg.evaluate("document.activeElement.id")],
          ["Job added. This is your own plan now. Rename Undo", "sp-wkundo"])
    check("the People lane on Sat 14:00: 3 of 12, 9 stay", pg.evaluate(PEOPLE, 4)[:2], ["3 of 12 off the WMS queue", "9 stay"])
    check("the first tile: driver hours, your jobs included", pg.evaluate(SEEN, pg.query_selector("#sp-wkline [data-wkline=hours]")), "37.1 h driver hours, your jobs included")
    check("her card: its name, 2 drivers, 3 h each, Placed by you", pg.evaluate("document.querySelector('#sp-wkdiary [data-wk=\"j1:0\"]').innerText.replace(/\\s+/g, ' ').trim()"),
          "Clear broken pallets in B-12 2 drivers, 3 h each Placed by you")
    check("the handover names it with what starts", pg.evaluate("document.querySelector('.sp-wkrow[data-shift=\"4\"] .sp-wkhotxt').textContent"), contains="Starts: receiving set-up; clear broken pallets in B-12.")
    check("the lead counts it as a job", pg.evaluate("document.querySelector('.sp-wkintro').textContent"), contains="Eight jobs over nine shifts.")
    pg.context.close()
    # over what the plan may take
    pg = fresh(b)
    the_job(pg, "Sweep the dock", "dock", 3, 4, 2)
    check("over the limit: an amber line for its shift", pg.evaluate(PREVIEW)[0], ["Sat 06:00", "4 drivers, the plan may take 3", "amber", ""])
    add(pg)
    check("she can still add it", pg.evaluate("document.querySelectorAll('#sp-wkdiary [data-wk=\"j1:0\"]').length"), 1)
    pg.context.close()
    # the second example
    pg = fresh(b)
    the_job(pg, "Sort returns", "fwd", 1, 2, 8)
    prev = pg.evaluate(PREVIEW)
    add(pg)
    where = [pg.evaluate(SHIFT_OF, k) for k in ("fwd:0", "j1:0", "w1:0", "w2:0", "back:0", "setup:0", "put:0")]
    check("Forward pick, Fri 14:00, 2 drivers, 8 h each: 47.1 h, 14 h, 62 of 62 by Sat 14:00, Nothing",
          [pg.evaluate(FIG), pg.evaluate(SEEN, pg.query_selector("#sp-wkline [data-wkline=free]"))], [["47.1 h", "14 h", "62 of 62", "Nothing"], "62 of 62 free for inbound, by sat 14:00"])
    check("where each job lands: wave 1 moves on, the back-aisle checks follow", where, ["Fri 06:00", "Fri 14:00", "Fri 22:00", "Sat 06:00", "Sat 06:00", "Sat 14:00", "Sun 06:00"])
    check("its preview said so: wave 1 and the back-aisle checks go on, 16 h more", [x for x in prev if len(x) > 1][:3],
          [["Wave 1 goes on", "Fri 22:00, 8 h later", "amber", "up"], ["Back-aisle checks go on", "Sat 06:00, 8 h later", "amber", "up"], ["Driver hours", "16 h more", "amber", "up"]])
    pg.context.close()


def her_scan(b):
    print("\n4. A robot scan")
    pg = fresh(b)
    the_scan(pg)
    check("the dashed line at the head of Fri 14:00 in forward pick", [pg.evaluate(SHIFT_OF, "new"), pg.evaluate("document.querySelector('#sp-wkdiary [data-wk=\"new\"]').innerText.replace(/\\s+/g, ' ').trim()")],
          ["Fri 14:00", "Robot scan, forward pick 18:00 to 19:00, trucks keep out Results at 19:00 Not added yet"])
    check("From: to 19:00, 1 h; the line under the fields", [pg.evaluate("document.querySelector('#sp-wkf-from').nextElementSibling.textContent"), pg.evaluate("document.querySelector('#sp-wkdetail .sp-wkfsum').textContent")],
          ["to 19:00, 1 h", "Trucks keep out of forward pick from 18:00 to 19:00. Results at 19:00."])
    check("What it changes: wave 2 on Fri 22:00, free 8 h sooner, one question fewer, wave 1 loses the hour", pg.evaluate(PREVIEW),
          [["Wave 2 goes on", "Fri 22:00, 8 h sooner", "green", "down"], ["Locations free for inbound", "8 h sooner", "green", "down"], ["Questions for you", "1 fewer", "green", "down"],
           ["Wave 1 is in forward pick then. It loses the hour and still needs 2 drivers."]])
    add(pg)
    check("added: 31.1 h, 14 h, 62 of 62 free by Sat 06:00, Nothing", [pg.evaluate(FIG), pg.evaluate(SEEN, pg.query_selector("#sp-wkline [data-wkline=free]"))],
          [["31.1 h", "14 h", "62 of 62", "Nothing"], "62 of 62 free for inbound, by sat 06:00"])
    check("wave 2 on Fri 22:00, waiting for her scan; wave 1 still 2 drivers", [pg.evaluate(SHIFT_OF, "w2:0"), pg.evaluate("document.querySelector('#sp-wkdiary [data-wk=\"w2:0\"] .mark').textContent"),
          pg.evaluate(PEOPLE, 1)[0]], ["Fri 22:00", "Waits for your scan", "2 of 25 off the WMS queue"])
    check("two questions stay", pg.evaluate("document.getElementById('sp-wkqbtn').getAttribute('aria-label') || document.getElementById('sp-wkqbtn').innerText"), "2 questions for you")
    check("the bar, the handover, the menu", [pg.evaluate(BAR), pg.evaluate("document.querySelector('.sp-wkrow[data-shift=\"1\"] .sp-wkhotxt').textContent"),
          pg.evaluate("document.querySelector('#sp-cals [data-wkcal=scans]').innerText.replace(/\\s+/g, ' ').trim()")],
          ["Robot scan added. This is your own plan now. Rename Undo", "Starts: wave 1; your robot scan. 1 waits, 2 open.", "Robot scans 4"])
    check("her scan's line: its hours, its results, Placed by you", pg.evaluate("document.querySelector('#sp-wkdiary [data-wk=\"ms:s1\"]').innerText.replace(/\\s+/g, ' ').trim()"),
          "Robot scan, forward pick 18:00 to 19:00, trucks keep out Results at 19:00 Placed by you")
    open_job(pg, "w2:0")
    check("wave 2's popover: it rests on her scan, with its age", pg.evaluate("document.querySelector('#sp-wkdetail .sp-wkrests').innerText.replace(/\\s+/g, ' ').trim()"), "Rests on your scan 4 h old, limit 24 h")
    close(pg)
    s1 = pg.evaluate(STATE)
    open_job(pg, "ms:s1")
    check("her scan opens again as the same form: Your robot scan, Placed by you, no switch", [pg.evaluate("document.getElementById('sp-wkdh').textContent"),
          pg.locator("#sp-wkdetail [data-act=wknkind], #sp-wkdetail .sp-wkfwhat, #sp-wkdetail [data-act=wknewadd]").count()], ["Your robot scan", 0])
    field(pg, "from", 20)
    check("a later hour takes effect at once, with Undo", [pg.evaluate(BAR), pg.evaluate("document.querySelector('#sp-wkdiary [data-wk=\"ms:s1\"]').innerText.replace(/\\s+/g, ' ').trim()")],
          ["Your robot scan starts at 20:00. Undo", "Robot scan, forward pick 20:00 to 21:00, trucks keep out Results at 21:00 Placed by you"])
    pg.click("#sp-wkundo")
    wait(pg)
    check("Undo: as it was", [pg.evaluate(BAR), pg.evaluate(STATE) == s1], ["Your robot scan is back as it was.", True])
    pg.context.close()


def opened_again(b):
    print("\n5. Opened again, the picker, the menu")
    pg = fresh(b)
    the_job(pg)
    add(pg)
    s1 = pg.evaluate(STATE)
    open_job(pg, "j1:0")
    check("her job opens as the same form: Your job, Placed by you, no switch, no preview, no buttons",
          [pg.evaluate("document.getElementById('sp-wkdh').textContent"), pg.locator("#sp-wkdetail [data-act=wknkind], #sp-wkdetail .sp-wkfwhat, #sp-wkdetail [data-act=wknewadd]").count(),
           pg.evaluate("document.querySelector('#sp-wkdetail [data-act=wkmydel]').getAttribute('data-tip')")], ["Your job", 0, "Delete"])
    pg.click('#sp-wkdetail [data-act=wkfstep][data-f=people][data-d="1"]')
    wait(pg)
    check("a change takes effect at once and the bar says it, with Undo", [pg.evaluate(FIG)[0], pg.evaluate(BAR)], ["40.1 h", "Your job takes 3 drivers. Undo"])
    field(pg, "shift", 5)
    check("moved to another shift: the card goes there with the popover", [pg.evaluate(SHIFT_OF, "j1:0"), pg.locator("#sp-wkdetail").is_visible(), pg.evaluate(BAR)],
          ["Sat 22:00", True, "Your job moved to Sat 22:00. Undo"])
    pg.click("#sp-wkundo")
    wait(pg)
    check("Undo takes back the last change only", [pg.evaluate(SHIFT_OF, "j1:0"), pg.evaluate(FIG)[0]], ["Sat 14:00", "40.1 h"])
    open_job(pg, "j1:0")
    pg.click('#sp-wkdetail [data-act=wkfstep][data-f=people][data-d="-1"]')
    wait(pg)
    close(pg)
    check("back to what it was", pg.evaluate(STATE) == s1, True)
    open_job(pg, "j1:0")
    pg.click("#sp-wkdetail [data-act=wkmydel]")
    wait(pg)
    check("Delete: the job is gone, not left undone; she is back on Forward zone first", [pg.evaluate(BAR), pg.evaluate(FIG), pg.locator('#sp-wkdiary [data-wk="j1:0"]').count()],
          ["Job deleted. You are on Forward zone first again. Undo", ["31.1 h", "14 h", "62 of 62", "Nothing"], 0])
    pg.click("#sp-wkundo")
    wait(pg)
    check("Undo: the job and her plan are back", [pg.evaluate(STATE) == s1, pg.evaluate(PLAN)], [True, "My plan"])
    open_job(pg, "w2:0")
    pg.click("#sp-wkdetail [data-act=wkremove]")
    wait(pg)
    pg.evaluate("scrollTo(0, 0)")
    pg.click("#sp-wkudoor1")
    pg.wait_for_timeout(300)
    pg.click("#sp-wkulist [data-act=wkputback][data-id=w2]")
    wait(pg)
    check("wave 2 removed and put back while her job stays: she stays on her plan", [pg.evaluate(BAR), pg.evaluate(PLAN), pg.evaluate(STATE) == s1],
          ["Wave 2 is back in the plan.", "My plan", True])
    the_scan(pg)
    add(pg)
    pg.evaluate("scrollTo(0, 0)")
    pg.click("#sp-wkplan1")
    pg.wait_for_timeout(300)
    pg.click("#sp-wkplans [data-act=wkplchg]")
    pg.wait_for_timeout(300)
    check("the picker lists what she added with her changes", pg.evaluate("[...document.querySelectorAll('#sp-wkplans .sp-wkplchg li')].map(x => x.textContent)"),
          ["Clear broken pallets in B-12 added", "Robot scan of forward pick added, Fri 18:00"])
    close(pg)
    check("the menu: Robot scans 4, Your jobs 1", pg.evaluate("[...document.querySelectorAll('#sp-cals .pl-cal')].map(x => x.innerText.replace(/\\s+/g, ' ').trim())").__contains__("Your jobs 1")
          and "Robot scans 4" in pg.evaluate("[...document.querySelectorAll('#sp-cals .pl-cal')].map(x => x.innerText.replace(/\\s+/g, ' ').trim())"), True)
    pg.click("#sp-cals [data-wkcal=mine]")
    wait(pg)
    check("Your jobs hides her jobs, as the other rows do", pg.locator('#sp-wkdiary [data-wk="j1:0"]').count(), 0)
    pg.click("#sp-cals [data-wkcal=mine]")
    wait(pg)
    check("and shows them again", pg.locator('#sp-wkdiary [data-wk="j1:0"]').count(), 1)
    pg.context.close()


def sent(b):
    print("\n6. Her job and her scan, sent and replayed to Monday")
    n0 = len(ERRORS)
    pg = fresh(b)
    the_job(pg)
    add(pg)
    the_scan(pg)
    add(pg)
    pg.evaluate("scrollTo(0, 0)")
    pg.click("#sp-wkcommit [data-act=wksend]")
    pg.wait_for_timeout(300)
    # Step 20: the sheet is in groups by when work reaches the floor; her job and her scan are lines in theirs, with "Placed by you"
    # where who does it goes
    sheet = dict(pg.evaluate("[...document.querySelectorAll('#sp-wksend .sp-wksg')].map(g => [g.querySelector('h3').textContent, [...g.querySelectorAll('.sp-wksl')].map(l => l.innerText.replace(/\\s+/g, ' ').trim())])"))
    check("the send sheet: her job at shift start, her scan with the robot scans, each Placed by you", ["Sat 14:00 Clear broken pallets in B-12 Placed by you" in sheet.get("At shift start", []),
          "Fri 18:00 Forward pick Placed by you" in sheet.get("Robot scans", [])], [True, True])
    pg.click("#sp-wksend [data-act=wksendgo]")
    wait(pg)
    check("after sending: no New job, no slot", [pg.locator("#sp-wkcommit [data-act=wknew]").count(), pg.locator("#sp-wkdiary .sp-wkslot").count()], [0, 0])
    open_job(pg, "j1:0")
    check("her job opens as it is, nothing to change", [pg.locator("#sp-wkdetail input, #sp-wkdetail select, #sp-wkdetail [data-act=wkmydel]").count(),
          pg.evaluate("document.getElementById('sp-wkdh').textContent")], [0, "Clear broken pallets in B-12"])
    close(pg)
    moments = pg.evaluate("[...document.getElementById('sp-wkjump').options].map(o => o.textContent)")
    check("her scan's results are a moment of their own", "Fri 19:00, scan results" in moments, True)
    seen = {}
    for _ in range(30):
        t = pg.evaluate("document.querySelector('#sp-wkclock .sp-wktime').textContent")
        if t == "Fri 19:00":
            pg.evaluate("document.querySelector('.sp-wklive [data-act=wkho]').click()")
            pg.wait_for_timeout(300)
            seen["19"] = pg.evaluate("[...document.querySelectorAll('.sp-wklive .sp-wkhoopen .sp-wkhoh')].map(h => h.textContent + ': ' + h.nextElementSibling.textContent)")
            seen["strip"] = pg.evaluate("(e => e ? e.getAttribute('aria-label') : '')(document.querySelector('#sp-wkdiary [data-wk=\"ms:s1\"]'))")
            pg.evaluate("document.querySelector('.sp-wklive [data-act=wkho]').click()")
            pg.wait_for_timeout(300)
        if t == "Sat 14:00":
            seen["14"] = pg.evaluate("document.querySelector('#sp-wkdiary [data-wk=\"j1:0\"] .mark').textContent")
            pg.evaluate("document.querySelector('.sp-wklive [data-act=wkho]').click()")
            pg.wait_for_timeout(300)
            seen["hh"] = pg.evaluate("(e => e ? e.innerText.replace(/\\s+/g, ' ').trim() : '')(document.querySelector('.sp-wklive .sp-wkwho .hh'))")
            pg.evaluate("document.querySelector('.sp-wklive [data-act=wkho]').click()")
            pg.wait_for_timeout(300)
        if t == "Sat 22:00":
            seen["22"] = pg.evaluate("document.querySelector('#sp-wkdiary [data-wk=\"j1:0\"] .mark').textContent")
        nx = pg.locator("#demo [data-act=wknext]")
        if nx.is_disabled():
            break
        nx.click()
        wait(pg, 200)
    check("at Fri 19:00 the results say what the plan's own scan would have said for wave 2", [x for x in seen.get("19", []) if x.startswith("Scan results at 19:00")],
          ["Scan results at 19:00: Wave 2's 14 destinations seen empty, so wave 2 stops waiting."])
    check("its line: scanned, results in", seen.get("strip", ""), contains="62 destinations scanned, 18:00 to 19:00. Results in at Fri 19:00")
    check("her job on a handheld when its shift starts, reported by its end", [seen.get("14"), seen.get("22")], ["Assigned, no report yet", "Reported by a person"])
    check("the driver's handheld at Sat 14:00 shows it", seen.get("hh"), "Sat 14:00 shift. Placed by the site manager. Clear broken pallets in B-12 2 drivers, 3 h each. "
          "I have done this I could not do this Done is your word for it. Nothing is booked in the WMS for it.")
    check("Monday: 37.1 h, 14 h, 62 of 62, Nothing", [pg.evaluate("document.querySelector('#sp-wkclock .sp-wktime').textContent"), pg.evaluate(FIG)],
          ["Mon 06:00", ["37.1 h", "14 h", "62 of 62", "Nothing"]])
    check("no page errors", ERRORS[n0:], [])
    pg.context.close()


def keyboard(b):
    print("\n7. The keyboard")
    pg = fresh(b)
    # Step 31: from the slot of Forward pick on the running shift, as the bar's New job did
    pg.focus('#sp-wkdiary .sp-wkslot[data-addlane="fwd"][data-addrow="0"]')
    pg.keyboard.press("Enter")
    wait(pg, 700)
    # Step 19, Part 0: a new job opens with the cursor in Name, ready to type; for a robot scan on Where
    check("New job from the slot: the cursor is in Name", pg.evaluate("document.activeElement.id"), "sp-wkf-name")
    tabs = []
    for _ in range(3):
        pg.keyboard.press("Shift+Tab")
        tabs.append(pg.evaluate("(a => a.dataset.act ? a.dataset.act + (a.dataset.kind ? ':' + a.dataset.kind : '') : a.id)(document.activeElement)"))
    check("Shift+Tab: the switch's two parts, then the X", tabs, ["wknkind:scan", "wknkind:job", "wkclose"])
    pg.keyboard.press("Tab")
    pg.keyboard.press("Tab")
    pg.keyboard.press("Enter")
    wait(pg, 600)
    check("the switch by keyboard: Robot scan, and the cursor on Where", [pg.evaluate("document.querySelector('#sp-wkdetail [data-kind=scan]').getAttribute('aria-pressed')"), pg.evaluate("document.activeElement.id")], ["true", "sp-wkf-lane"])
    pg.keyboard.press("Tab")
    check("then On shift", pg.evaluate("document.activeElement.id"), "sp-wkf-shift")
    pg.keyboard.press("Escape")
    pg.wait_for_timeout(400)
    check("Escape: Cancel, and the focus back on the slot it was opened from", [pg.locator('#sp-wkdiary [data-wk="new"]').count(),
          pg.evaluate("(a => a.matches('.sp-wkslot') ? a.dataset.addlane + ':' + a.dataset.addrow : a.outerHTML.slice(0, 60))(document.activeElement)")], [0, "fwd:0"])
    pg.context.close()


def motion(b):
    print("\n8. With motion, and at 1280 by 800")
    for w, h, reduced in ((1440, 900, False), (1280, 800, True), (1280, 800, False)):
        n = len(ERRORS)
        pg = fresh(b, w, h, reduced)
        the_job(pg)
        add(pg)
        the_scan(pg)
        add(pg)
        open_job(pg, "j1:0")
        field(pg, "shift", 5)
        pg.click("#sp-wkundo")
        wait(pg)
        open_job(pg, "ms:s1")
        pg.click("#sp-wkdetail [data-act=wkmydel]")
        wait(pg)
        label = f"{w} by {h}{'' if reduced else ', with motion'}"
        check(f"{label}: Robot scan deleted, with Undo; her job keeps her on her plan", [pg.evaluate(BAR), pg.evaluate(PLAN)], ["Robot scan deleted. Undo", "My plan"])
        check(f"{label}: a job and a scan added, a change undone, the scan deleted: 37.1 h", pg.evaluate(FIG), ["37.1 h", "14 h", "62 of 62", "Nothing"])
        check(f"{label}: no page errors", ERRORS[n:], [])
        pg.context.close()


def main():
    if not PAGE.exists():
        sys.exit("Run `python3 build.py` first.")
    with sync_playwright() as p:
        b = p.chromium.launch()
        for part in (part0_bar, part0_fold, ways_in, the_new_job, her_job, her_scan, opened_again, sent, keyboard, motion):
            part(b)
        b.close()
    check("no page errors anywhere", ERRORS, [])
    print(f"\n{sum(results)} of {len(results)} checks passed")
    sys.exit(0 if all(results) else 1)


if __name__ == "__main__":
    main()
