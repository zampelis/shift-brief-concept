#!/usr/bin/env python3
"""Step 17: removing a job, and her own plan. Step 18 changed three things here: after a first change the bar says
"This is your own plan now.", and when her plan has nothing removed, moved or added left, and was not renamed, she goes
back onto the plan it was made from (Part 0 of step 18; tests/test_add.py checks the rest of it).

  python3 tests/test_jobs.py

Run `python3 build.py` first. Needs Playwright with Chromium, like the other test files. The page is opened as a plain
file, so no port is used and this file can run beside any other. Exit code 0 means every check passed.

On the weekend case, with "To the deadline" chosen, from the plan she is shown first (Forward zone first):
  1. the bin: on the forward checks, the back-aisle checks and the two waves only, named "Remove from this plan", and on
     no job after sending
  2. each of the four removals, and wave 2 with the back-aisle checks, with its four figures; the job leaves, the popover
     closes, the focus goes to Undo, the bar says what happened, the Monday row says what is left undone
  3. without the forward checks wave 1 moves 37 pallets, not the 11 disputed, waits for nothing, and its popover says why
  4. Undo and "Put it back" return the page to what it was: the figures, every job with its shift, words and marks, and
     every row's handover line
  5. the copy made on the first change, a removal or a move by hand, and not on an answer; the four proposed plans
     untouched after it; Yours and Proposed in the picker; a change on another proposed plan makes "My plan 2"
  6. what is left undone: the door on the figure and on the pinned line, the fourth figure on "This shift", the popover
     (In total with losses first, amber and green, arrows up and down, "Show 2 more", one job's consequences), and the
     shorter popover of a proposed plan that leaves work out
  7. rename (Enter, Escape, empty, 40 characters, from the bar) and delete with Undo
  8. her plan with wave 2 removed, sent: the sheet names it, nothing can change after, the clock replays it to Monday with
     its figures, no Sat 22:04 moment, and Restart case clears her plans
  9. with motion, and at 1280 by 800: a removal, Undo and Put it back, with no page errors
No page errors anywhere.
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


def fresh(browser, w=1440, h=900, reduced=True):
    ctx = browser.new_context(viewport={"width": w, "height": h}, reduced_motion="reduce" if reduced else "no-preference")
    pg = ctx.new_page()
    pg.on("pageerror", lambda e: ERRORS.append(str(e)))
    pg.on("console", lambda m: ERRORS.append(m.text) if m.type == "error" else None)
    pg.goto(PAGE.as_uri())
    pg.wait_for_timeout(300)
    # Step 23: the Shift plan opens on the weekend, so nothing is chosen in the remote
    pg.click(".nav button[data-v=shiftplan]")
    pg.wait_for_timeout(550)
    rng(pg, "deadline")
    pg.reduced = reduced
    return pg


def wait(pg, ms=500):
    """With motion, a change plays for about half a second"""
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


def remove(pg, key):
    open_job(pg, key)
    pg.click("#sp-wkdetail [data-act=wkremove]")
    wait(pg)


def picker(pg):
    pg.evaluate("scrollTo(0, 0)")
    pg.click("#sp-wkplan1")
    pg.wait_for_timeout(300)


def close(pg):
    pg.keyboard.press("Escape")
    pg.wait_for_timeout(250)


def choose_plan(pg, key):
    picker(pg)
    pg.click(f'#sp-wkplans tr.sp-wkplr[data-opt="{key}"] .sp-wkplpick')
    wait(pg, 600)
    close(pg)


FIG = "[...document.querySelectorAll('#sp-wkline .sp-wkfig')].map(f => f.querySelector('strong').textContent)"
STATE = r"""() => {const T = e => (e ? e.textContent.replace(/\s+/g, ' ').trim() : '');
  const rows = [...document.querySelectorAll('#sp-wkdiary .sp-wkrow')];
  return {figures: [...document.querySelectorAll('#sp-wkline .sp-wkfig')].map(f => [f.dataset.wkline, T(f.querySelector('strong')), T(f.querySelector('.sp-wkcap')), T(f.querySelector('.sp-wkcap2'))]),
    ages: T(document.querySelector('#sp-wkline .sp-wkages')), lead: T(document.querySelector('.sp-wkintro')),
    jobs: rows.flatMap(r => [...r.querySelectorAll('.pl-task')].map(b => [b.dataset.wk, T(r.querySelector('.pl-time')), T(b.querySelector('b')),
      [...b.querySelectorAll('.meta')].map(T), [...b.querySelectorAll('.mark')].map(T)])),
    lines: rows.map(r => [T(r.querySelector('.pl-time')), T(r.querySelector('.sp-wkhotxt'))]),
    due: [...document.querySelectorAll('#sp-wkdiary .pl-due')].map(T), people: [...document.querySelectorAll('#sp-wkdiary .sp-wknote')].map(T)}}"""
PLAN = "document.querySelector('#sp-wkplan1 .sp-wkplanv').textContent"
PINNED = "document.querySelector('#sp-wkplan2 .sp-wkplanv').textContent"
BAR = "document.getElementById('sp-wkmsg').innerText.replace(/\\s+/g, ' ').trim()"
MONDAY = "(b => b ? b.textContent : '')(document.querySelector('#sp-wkdiary .sp-wkend .pl-due b'))"
ULIST = "document.getElementById('sp-wkulist')"
# A row of the picker, its figures without the spoken comparison
PROPOSED = r"""() => [...document.querySelectorAll('#sp-wkplans tr.sp-wkplr:not(.sp-wkplmine)')].map(r => [r.dataset.opt,
  ...[...r.querySelectorAll('td')].slice(1, 5).map(td => {const c = td.cloneNode(true); c.querySelectorAll('.sp-sr').forEach(x => x.remove()); return c.textContent.trim()})])"""
# The lines of a list in the Left undone popover: name, words, amber or green, arrow up or down
ULINES = r"""sel => [...document.querySelectorAll(sel)].map(li => {const s = li.querySelector('.sp-wkpd'), c = s.cloneNode(true);
  c.querySelectorAll('.sp-sr').forEach(x => x.remove());
  return [li.firstElementChild.textContent, c.textContent.trim(), s.classList.contains('sp-wkworse') ? 'amber' : s.classList.contains('sp-wkbetter') ? 'green' : '?',
    s.querySelector('.sp-wkarr path').getAttribute('d').startsWith('M6 10') ? 'up' : 'down']})"""

FROM = "This is your own plan now."
REMOVALS = [
    (["w2"], ["28.3 h", "10.8 h", "48 of 62", "14 moves"], "Wave 2 removed."),
    (["back"], ["16.4 h", "14 h", "62 of 62", "110 checks"], "Back-aisle checks removed."),
    (["w1"], ["21.5 h", "3.2 h", "14 of 62", "48 moves"], "Wave 1 removed."),
    (["fwd"], ["24.9 h", "11.5 h", "51 of 62", "11 moves, 30 checks"], "Forward checks removed."),
    (["w2", "back"], ["13.6 h", "10.8 h", "48 of 62", "14 moves, 110 checks"], "Back-aisle checks removed."),
]


def part_bins(b):
    print("\n1. The bin")
    pg = fresh(b)
    keys = pg.evaluate("[...document.querySelectorAll('#sp-wkdiary [data-act=wkopen]')].map(e => e.dataset.wk)")
    have = []
    for k in keys:
        open_job(pg, k)
        bin_ = pg.locator("#sp-wkdetail [data-act=wkremove]")
        if bin_.count():
            have.append(k.split(":")[0])
            check(f"the bin on {k} is named Remove from this plan, spoken and on its tooltip",
                  [bin_.get_attribute("aria-label"), bin_.get_attribute("data-tip")], ["Remove from this plan"] * 2)
        close(pg)
    check("a bin on the four jobs she can move by hand, and on no other job", sorted(have), ["back", "fwd", "w1", "w2"])
    check("every other job was opened too (receiving, set-up, put-away, the scans)", len(keys) > 8, True)
    pg.context.close()


def part_removals(b):
    print("\n2. Each removal and its four figures")
    for rem, figs, said in REMOVALS:
        pg = fresh(b)
        before = pg.evaluate(STATE)
        check(f"{'+'.join(rem)}: Forward zone first at the start, its figures", pg.evaluate(FIG), ["31.1 h", "14 h", "62 of 62", "Nothing"])
        for i, k in enumerate(rem):
            remove(pg, k + ":0")
            if i == 0:
                check(f"{k}: the bar says what happened, with Rename and Undo", pg.evaluate(BAR), f"{said if len(rem) == 1 else 'Wave 2 removed.'} {FROM} Rename Undo")
                check(f"{k}: the popover closed and the focus is on Undo", [pg.locator("#sp-wkdetail").is_visible(), pg.evaluate("document.activeElement.id")], [False, "sp-wkundo"])
        check(f"{'+'.join(rem)}: the job is no longer in the plan", pg.evaluate("ks => ks.filter(k => document.querySelector('#sp-wkdiary [data-wk^=\"' + k + ':\"]'))", rem), [])
        check(f"{'+'.join(rem)} removed: {' / '.join(figs)}", pg.evaluate(FIG), figs)
        if len(rem) > 1:
            check("the second removal on her plan: the bar names it only, with Undo", pg.evaluate(BAR), said + " Undo")
        check(f"{'+'.join(rem)}: the Monday row in bold", pg.evaluate(MONDAY), f"Left undone: {figs[3]}.")
        check(f"{'+'.join(rem)}: the plan is hers, on the control and on the pinned line", [pg.evaluate(PLAN), pg.evaluate(PINNED)], ["My plan"] * 2)
        check(f"{'+'.join(rem)}: the other jobs keep their place unless the plan moves them", len(pg.evaluate(STATE)["lines"]), len(before["lines"]))
        pg.context.close()


def part_wave1(b):
    print("\n3. Wave 1 without the forward checks")
    pg = fresh(b)
    w1 = "(b => [b.querySelector('b').textContent, [...b.querySelectorAll('.mark')].map(x => x.textContent)])(document.querySelector('#sp-wkdiary [data-wk=\"w1:0\"]'))"
    check("before: wave 1 moves 48 and waits for the forward checks", pg.evaluate(w1), ["Re-slot, wave 1: 48 pallets", ["Waits for the forward checks"]])
    remove(pg, "fwd:0")
    check("after: wave 1 moves 37 and waits for nothing", pg.evaluate(w1), ["Re-slot, wave 1: 37 pallets", ["Placed by the system"]])
    check("the lead counts one job that waits", pg.evaluate("document.querySelector('.sp-wkintro').textContent"),
          contains="One of them waits for something")
    open_job(pg, "w1:0")
    check("its popover says why", pg.evaluate("document.getElementById('sp-wkdetail').innerText"),
          contains="The forward checks are not in this plan, so nobody looks at the 11 disputed destinations: wave 1 moves the other 37 and leaves 11 moves undone.")
    close(pg)
    check("11 moves and 30 checks are left undone", pg.evaluate(FIG)[3], "11 moves, 30 checks")
    pg.context.close()


def part_undo(b):
    print("\n4. Undo and Put it back")
    pg = fresh(b)
    s0 = pg.evaluate(STATE)
    for k in ("w2", "back", "w1", "fwd"):
        remove(pg, k + ":0")
        pg.click("#sp-wkundo")
        wait(pg)
        s = pg.evaluate(STATE)
        check(f"remove {k}, Undo: the page as it was (figures, jobs, handover lines, Monday)", s == s0, True) or print("        ", [x for x in s0 if s0[x] != s[x]])
        check(f"remove {k}, Undo: the bar says it is back; the copy is gone", [pg.evaluate(BAR), pg.evaluate(PLAN)],
              [{"w2": "Wave 2 is", "back": "The back-aisle checks are", "w1": "Wave 1 is", "fwd": "The forward checks are"}[k] + " back in the plan.", "Forward zone first"])
    picker(pg)
    check("after Undo no plan of hers in the picker", pg.evaluate("document.querySelectorAll('#sp-wkplans .sp-wkplmine, #sp-wkplans .sp-wkplgrp').length"), 0)
    close(pg)
    # Undo takes back the last change only
    remove(pg, "w2:0")
    s_w2 = pg.evaluate(STATE)
    remove(pg, "back:0")
    pg.click("#sp-wkundo")
    wait(pg)
    check("two removals, Undo: only the last one is taken back", pg.evaluate(STATE) == s_w2, True)
    check("the Undo link goes when the sentence changes", pg.locator("#sp-wkundo").count(), 0)
    # Put it back, from the Left undone popover
    remove(pg, "back:0")
    pg.evaluate("scrollTo(0, 0)")
    pg.click("#sp-wkudoor1")
    pg.wait_for_timeout(300)
    pg.click("#sp-wkulist [data-act=wkputback][data-id=back]")
    wait(pg)
    check("Put it back: the popover follows, with the one job left in it", [pg.locator("#sp-wkulist").is_visible(),
          pg.evaluate("[...document.querySelectorAll('#sp-wkulist [data-act=wkputback]')].map(x => x.dataset.id)")], [True, ["w2"]])
    check("Put it back: the page as with wave 2 removed", pg.evaluate(STATE) == s_w2, True)
    check("Put it back: the focus goes to the next Put it back", pg.evaluate("[document.activeElement.dataset.act, document.activeElement.dataset.id]"), ["wkputback", "w2"])
    pg.click("#sp-wkulist [data-act=wkputback][data-id=w2]")
    wait(pg)
    s = pg.evaluate(STATE)
    check("Put it back, the last one: the popover closes", pg.locator("#sp-wkulist").is_visible(), False)
    check("with nothing left undone the door is gone, so the focus goes to the bar", pg.evaluate("document.activeElement.closest('#sp-wkcommit') !== null"), True)
    check("Put it back, the last one: the page as it was", s == s0, True) or print("        ", [x for x in s0 if s0[x] != s[x]])
    check("with nothing changed she is back on Forward zone first, and the bar says so", [pg.evaluate(PLAN), pg.evaluate(BAR)],
          ["Forward zone first", "Wave 2 is back in the plan. You are on Forward zone first again."])
    pg.context.close()


def part_copy(b):
    print("\n5. Her own plan, made on the first change")
    pg = fresh(b)
    base = {}
    for k in "ABCD":
        choose_plan(pg, k)
        base[k] = pg.evaluate(FIG)
    picker(pg)
    rows0 = pg.evaluate(PROPOSED)
    close(pg)
    choose_plan(pg, "B")
    check("an answer is not a change: no copy", [pg.evaluate("""() => {document.querySelector('#sp-wkdiary [data-wk^="back:"]').click();
      document.querySelector('#sp-wkdetail [data-act=wkans][data-q=clear][data-a=yes]').click();
      document.querySelector('#sp-wkdetail [data-act=wkclose]').click(); return 1}"""), pg.evaluate(PLAN)], [1, "Forward zone first"])
    pg.context.close()
    pg = fresh(b)
    remove(pg, "w2:0")
    picker(pg)
    check("the picker: Yours, then Proposed", pg.evaluate("[...document.querySelectorAll('#sp-wkplans .sp-wkplgrp')].map(x => x.textContent)"), ["Yours", "Proposed"])
    check("her row: its name, where it came from, its change, Rename",
          pg.evaluate("document.querySelector('#sp-wkplans .sp-wkplmine .sp-wkplname').innerText.replace(/\\s+/g, ' ').trim()"),
          "My plan From Forward zone first Show 1 change Rename")
    check("at its right end the bin that deletes it", pg.evaluate("document.querySelector('#sp-wkplans .sp-wkplmine [data-act=wkdelplan]').getAttribute('aria-label')"), "Delete this plan")
    pg.click("#sp-wkplans [data-act=wkplchg]")
    pg.wait_for_timeout(250)
    check("Show 1 change lists it", pg.evaluate("[...document.querySelectorAll('#sp-wkplans .sp-wkplchg li')].map(x => x.textContent)"), ["Wave 2 removed"])
    check("the proposed rows show the same figures as before her change", pg.evaluate(PROPOSED), rows0)
    close(pg)
    for k in "ABCD":
        choose_plan(pg, k)
        check(f"proposed plan {k} untouched: {' / '.join(base[k])}", pg.evaluate(FIG), base[k])
    choose_plan(pg, "m1")
    check("back on her plan: its figures", pg.evaluate(FIG), ["28.3 h", "10.8 h", "48 of 62", "14 moves"])
    # A change on another proposed plan makes My plan 2
    choose_plan(pg, "A")
    remove(pg, "back:0")
    check("a change on Count first makes My plan 2", [pg.evaluate(PLAN), pg.evaluate(BAR)],
          ["My plan 2", "Back-aisle checks removed. This is your own plan now. Rename Undo"])
    pg.context.close()
    # The first move by hand makes the copy too
    pg = fresh(b)
    open_job(pg, "w1:0")
    pg.select_option("#sp-wkhand", "2")
    wait(pg)
    check("a first move by hand: the copy, and the short sentence", [pg.evaluate(PLAN), pg.evaluate(BAR)],
          ["My plan", "Wave 1 moved to Fri 22:00. " + FROM + " Rename Undo"])
    pg.select_option("#sp-wkhand", "3")
    wait(pg)
    pg.click("#sp-wkmsg [data-act=wkundo]")
    wait(pg)
    check("Undo after a second move takes back that move only", [pg.evaluate(BAR), pg.evaluate(PLAN),
          pg.evaluate("document.querySelector('#sp-wkdiary [data-wk=\"w1:0\"]').closest('.sp-wkrow').dataset.shift")],
          ["Wave 1 is back on Fri 22:00.", "My plan", "2"])
    close(pg)
    picker(pg)
    pg.click("#sp-wkplans [data-act=wkplchg]")
    pg.wait_for_timeout(250)
    check("her changes list the move", pg.evaluate("[...document.querySelectorAll('#sp-wkplans .sp-wkplchg li')].map(x => x.textContent)"), ["Wave 1 moved to Fri 22:00"])
    close(pg)
    pg.context.close()


def part_undone(b):
    print("\n6. Left undone")
    pg = fresh(b)
    check("nothing left undone: the figure is no door", pg.evaluate("document.querySelector('#sp-wkline [data-wkline=undone]').tagName"), "DIV")
    remove(pg, "w2:0")
    remove(pg, "back:0")
    rng(pg, "shift")
    check("This shift: a fourth figure, a door", pg.evaluate("[...document.querySelectorAll('#sp-wkline .sp-wkfig')].map(f => f.dataset.wkline + ' ' + f.tagName)"),
          ["jobs DIV", "drivers DIV", "vhours DIV", "undone BUTTON"])
    rng(pg, "deadline")
    door = pg.locator("#sp-wkudoor1")
    check("the figure is a door: amber number, chevron, its popover", [door.evaluate("e => e.tagName"), door.get_attribute("aria-haspopup"),
          door.evaluate("e => getComputedStyle(e.querySelector('strong')).color !== getComputedStyle(e).color"), door.locator("svg").count() > 0],
          ["BUTTON", "dialog", True, True])
    check("the pinned line's figure is the same door", pg.evaluate("(e => [e.tagName, e.dataset.act, e.querySelector('strong').textContent])(document.getElementById('sp-wkudoor2'))"),
          ["BUTTON", "wkundone", "14 moves, 110 checks"])
    door.click()
    pg.wait_for_timeout(300)
    check("the popover opens under it, titled Left undone by Monday", [pg.locator("#sp-wkulist").is_visible(),
          pg.evaluate("document.querySelector('#sp-wkulist h2, #sp-wkulist .sp-wklhead').textContent.trim()").startswith("Left undone by Monday")], [True, True])
    check("2 jobs removed by you.", pg.evaluate("document.querySelector('#sp-wkulist .sp-wklsub').textContent"), "2 jobs removed by you.")
    total = "#sp-wkulist .sp-wkusec .sp-wkulines > li"
    check("In total: the losses first, amber, with their arrows; three show", pg.evaluate(ULINES, total), [
        ["Saved on Monday", "3.2 h less", "amber", "down"], ["Locations free for inbound", "14 fewer", "amber", "down"],
        ["Locations unchecked at the audit", "110 more", "amber", "up"]])
    pg.click("#sp-wkulist [data-act=wkumore]")
    pg.wait_for_timeout(250)
    check("Show 2 more: the gains, green", pg.evaluate(ULINES, total)[3:], [["Driver hours", "17.5 h less", "green", "down"], ["Questions for you", "2 fewer", "green", "down"]])
    rows = pg.evaluate("[...document.querySelectorAll('#sp-wkulist .sp-wkurow')].map(r => r.querySelector('.sp-wkurowt').innerText.replace(/\\s+/g, ' ').trim())")
    check("a row for each job she removed, where the plan had it", rows, ["Re-slot, wave 2: 14 pallets Removed by you. The plan had it on Sat 06:00.",
                                                                       "Check 110 back-aisle locations Removed by you. The plan had it on Fri 22:00."])
    pg.click("#sp-wkulist [data-act=wkucons][data-id=w2]")
    pg.wait_for_timeout(250)
    check("Show 4 consequences: wave 2's, against her plan with only it put back", pg.evaluate(ULINES, "#sp-wkuc-w2 > li"), [
        ["Saved on Monday", "3.2 h less", "amber", "down"], ["Locations free for inbound", "14 fewer", "amber", "down"],
        ["Driver hours", "2.8 h less", "green", "down"], ["Questions for you", "1 fewer", "green", "down"]])
    close(pg)
    check("Escape closes it and the focus goes back to the door", [pg.locator("#sp-wkulist").is_visible(), pg.evaluate("document.activeElement.id")], [False, "sp-wkudoor1"])
    pg.context.close()
    # A proposed plan that leaves work out
    pg = fresh(b)
    for k, monday, rows in (("C", "Left undone: 110 checks.", ["110 checks The back-aisle checks wait for after Monday."]),
                            ("D", "Left undone: 62 moves, 140 checks.", ["62 moves Inbound only moves no pallet this weekend.", "140 checks Inbound only checks no disputed location this weekend."])):
        choose_plan(pg, k)
        check(f"plan {k}: the Monday row", pg.evaluate(MONDAY), monday)
        pg.click("#sp-wkudoor1")
        pg.wait_for_timeout(300)
        check(f"plan {k}: the shorter popover, one row for each kind", [pg.evaluate("document.querySelector('#sp-wkulist .sp-wklsub').textContent"),
              pg.evaluate("[...document.querySelectorAll('#sp-wkulist .sp-wkurow')].map(r => r.innerText.replace(/\\s+/g, ' ').trim())")], ["Left out by this plan.", rows])
        check(f"plan {k}: no Put it back, no In total, no consequences", pg.locator("#sp-wkulist [data-act=wkputback], #sp-wkulist .sp-wkusec, #sp-wkulist [data-act=wkucons]").count(), 0)
        close(pg)
    pg.context.close()


def part_rename(b):
    print("\n7. Rename and delete")
    pg = fresh(b)
    remove(pg, "w2:0")
    pg.click("#sp-wkmsg [data-act=wkrenamebar]")
    pg.wait_for_timeout(400)
    check("Rename in the bar opens the picker with the field ready", [pg.locator("#sp-wkplans").is_visible(), pg.evaluate("document.activeElement.id"),
          pg.evaluate("document.activeElement.value")], [True, "sp-wkren", "My plan"])
    pg.keyboard.type("Lighter weekend")
    pg.keyboard.press("Enter")
    pg.wait_for_timeout(300)
    check("Enter keeps the new name: the picker, the control and the pinned line", [pg.evaluate("document.querySelector('#sp-wkplans .sp-wkplmine .sp-wkplpick').textContent"),
          pg.evaluate(PLAN), pg.evaluate(PINNED), pg.locator("#sp-wkplans").is_visible()], ["Lighter weekend"] * 3 + [True])
    for how, typed, want in (("Escape", "Something else", "Lighter weekend"), ("an empty field", "", "Lighter weekend"),
                             ("leaving the field", "Weekend <b>&</b> more", "Weekend <b>&</b> more"), ("Enter", "x" * 45, "x" * 40)):
        pg.click("#sp-wkplans [data-act=wkrename]")
        pg.wait_for_timeout(250)
        pg.fill("#sp-wkren", typed) if len(typed) <= 40 else pg.evaluate("v => {const f = document.getElementById('sp-wkren'); f.removeAttribute('maxlength'); f.value = v}", typed)
        if how == "Escape":
            pg.keyboard.press("Escape")
        elif how == "leaving the field":
            pg.evaluate("document.getElementById('sp-wkren').blur()")
        else:
            pg.keyboard.press("Enter")
        pg.wait_for_timeout(300)
        check(f"rename with {how}: the name is {want[:24]}", pg.evaluate(PLAN), want)
    check("Escape in the field keeps the picker open", pg.locator("#sp-wkplans").is_visible(), True)
    check("the name is shown as words, not as markup", pg.evaluate("document.querySelectorAll('#sp-wkplans .sp-wkplmine b, .sp-wkplanv b').length"), 0)
    pg.click("#sp-wkplans [data-act=wkdelplan]")
    wait(pg)
    name = "x" * 40
    check("delete, without a question: the bar says so with Undo", pg.evaluate(BAR), f"{name} deleted. Undo")
    check("she is back on the plan it was made from, as it was", [pg.evaluate(PLAN), pg.evaluate(FIG)], ["Forward zone first", ["31.1 h", "14 h", "62 of 62", "Nothing"]])
    check("no plan of hers in the picker", pg.evaluate("document.querySelectorAll('#sp-wkplans .sp-wkplmine, #sp-wkplans .sp-wkplgrp').length"), 0)
    pg.click("#sp-wkundo")
    wait(pg)
    check("Undo: her plan is back, chosen, with wave 2 removed", [pg.evaluate(BAR), pg.evaluate(PLAN), pg.evaluate(FIG)],
          [f"{name} is back.", name, ["28.3 h", "10.8 h", "48 of 62", "14 moves"]])
    close(pg)
    pg.context.close()


def part_send(b):
    print("\n8. Her plan sent and replayed to Monday")
    pg = fresh(b)
    remove(pg, "w2:0")
    pg.evaluate("scrollTo(0, 0)")
    pg.click("#sp-wkcommit [data-act=wksend]")
    pg.wait_for_timeout(300)
    # Step 20: the sheet's head names the plan on one line under its title
    check("the send sheet names her plan and where it came from", pg.evaluate("document.querySelector('#sp-wksend .sp-wksendname').textContent.trim()"),
          "My plan, made from Forward zone first")
    pg.click("#sp-wksend [data-act=wksendgo]")
    wait(pg)
    open_job(pg, "w1:0")
    check("after sending: no bin, no move by hand", pg.locator("#sp-wkdetail [data-act=wkremove], #sp-wkdetail #sp-wkhand").count(), 0)
    close(pg)
    picker(pg)
    check("after sending: Sent as My plan, no Rename, no bin, no pointer", [pg.evaluate("document.querySelector('#sp-wkplans .sp-wkplsent').textContent"),
          pg.locator("#sp-wkplans [data-act=wkrename], #sp-wkplans [data-act=wkdelplan]").count(),
          pg.evaluate("getComputedStyle(document.querySelector('#sp-wkplans .sp-wkplpick')).cursor")],
          ["Sent as My plan.", 0, "default"])
    close(pg)
    pg.click("#sp-wkudoor1")
    pg.wait_for_timeout(300)
    check("after sending: the popover can be read, nothing put back", pg.locator("#sp-wkulist [data-act=wkputback]").count(), 0)
    close(pg)
    moments = pg.evaluate("[...document.getElementById('sp-wkjump').options].map(o => o.textContent)")
    check("no moment for what wave 2 would have done (Sat 22:04)", [m for m in moments if m.startswith("Sat 22:04")], [])
    n = 0
    while not pg.evaluate("document.querySelector('#demo [data-act=wknext]').disabled") and n < 40:
        pg.click("#demo [data-act=wknext]")
        wait(pg, 200)
        n += 1
    check("replayed to Monday 06:00", pg.evaluate("document.querySelector('#sp-wkclock .sp-wktime').textContent"), "Mon 06:00")
    check("at Monday: 28.3 h, 10.8 h, 48 of 62, 14 moves", pg.evaluate(FIG), ["28.3 h", "10.8 h", "48 of 62", "14 moves"])
    check("no job of wave 2 on any shift", pg.locator('#sp-wkdiary [data-wk^="w2:"]').count(), 0)
    pg.click("#demo [data-act=reset]")
    wait(pg, 600)
    picker(pg)
    check("Restart case clears her plans", [pg.evaluate(PLAN), pg.evaluate("document.querySelectorAll('#sp-wkplans .sp-wkplmine').length")], ["Forward zone first", 0])
    close(pg)
    pg.context.close()


def part_motion(b):
    print("\n9. With motion, and at 1280 by 800")
    for w, h, reduced in ((1440, 900, False), (1280, 800, True), (1280, 800, False)):
        n = len(ERRORS)
        pg = fresh(b, w, h, reduced)
        s0 = pg.evaluate(STATE)
        remove(pg, "w2:0")
        remove(pg, "fwd:0")
        figs = pg.evaluate(FIG)
        pg.click("#sp-wkundo")
        wait(pg)
        pg.evaluate("scrollTo(0, 0)")
        pg.click("#sp-wkudoor1")
        pg.wait_for_timeout(400)
        box = pg.evaluate(f"(r => [r.left >= 0, r.right <= innerWidth, r.top >= 0])({ULIST}.getBoundingClientRect())")
        pg.click("#sp-wkulist [data-act=wkputback][data-id=w2]")
        wait(pg)
        s = pg.evaluate(STATE)
        label = f"{w} by {h}{'' if reduced else ', with motion'}"
        check(f"{label}: wave 2 and the forward checks removed (22.1 h, 8.4 h, 37 of 62); Undo, Put it back: the page as it was", [figs, s == s0], [["22.1 h", "8.4 h", "37 of 62", "25 moves, 30 checks"], True])
        check(f"{label}: the Left undone popover inside the window", box, [True, True, True])
        check(f"{label}: no page errors", ERRORS[n:], [])
        pg.context.close()


def main():
    if not PAGE.exists():
        sys.exit("Run `python3 build.py` first.")
    with sync_playwright() as p:
        b = p.chromium.launch()
        for part in (part_bins, part_removals, part_wave1, part_undo, part_copy, part_undone, part_rename, part_send, part_motion):
            part(b)
        b.close()
    check("no page errors anywhere", ERRORS, [])
    print(f"\n{sum(results)} of {len(results)} checks passed")
    sys.exit(0 if all(results) else 1)


if __name__ == "__main__":
    main()
