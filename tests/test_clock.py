#!/usr/bin/env python3
"""Step 26: the clock runs. Play, Pause and P, the speed, the slider for the site time, and the stops for a decision, all in the
demo remote's clock group of the weekend plan.

  python3 tests/test_clock.py

Run `python3 build.py` first. Needs Playwright with Chromium, like the other test files. The page is opened as a plain file, so
no port is used. Exit code 0 means every check passed. The numbers follow "How to know it is right" in the step's brief:

   1. after sending: Play with its key, the speed with 10 min chosen, the slider at Fri 09:00; before sending all three disabled;
      nothing of it on the plan's own pages
   2. P at Fri 09:00: past Fri 09:10 within two seconds; looked at ten times, the remote's time, the time line's hour, the pinned
      line's time and the slider agree; how many times a second the readouts move at each speed
   3. played equals jumped, in the Fri 22:00 shift and after Sat 22:20 with no answer: the plan, the figures, the bar and the head
   4. across Sat 14:00 the clock rests on the moment while the page moves as on Next, then runs on; no page error
   5. from Sat 21:55 at 1 min it stops by itself at Sat 22:00; Review decision opens the dock question on the supervisor's tablet;
      Continue simulation without answering runs on through 22:04 and 22:20; Fri 14:00's stop reviews wave 2 on the tablet too
   6. Back or Next while it plays stops it and jumps as today
   7. the slider to Sun 02:30 and to Sun 04:00
   8. after a drag, with the focus on the slider, N and P work
   9. at 1 h from Sun 22:00 it stops at Mon 06:00, Play disabled
  10. Restart while it plays
  11. points 2, 4 and 5 under reduced motion
  12. at 1280 by 800 with the script open the remote fits or scrolls inside itself, nothing in it overlaps
  13. the whole weekend at 1 h, P again at each stop, with no page error; the stops it makes by itself (point 15)
  14. the other cases' clock in the remote looks and works as before (against milestones/before-clock.html)
The addition of 17 December (notes/step26_addition.md): fast backward (R), Play (P) and fast forward (F) in one row, the speed as
a list of five with "15 min a second" chosen; the brief's "1 min", "10 min" and "1 h" are read as "1 min a second", "15 min a
second" and "1 hour a second". Its points:
   A. after sending: three buttons with their keys, the list with 15 min a second chosen
   B. F from Fri 09:00: past Fri 10:30 within two seconds, the readouts agree; F again stops it
   C. from Sat 21:30 at 1 min a second, F stops by itself at Sat 22:00 for the decision
   D. R from Sat 23:00 at 15 min a second passes 22:20, 22:04 and 22:00; paused between moments it shows what a jump shows; run
      on, it stops at Fri 09:00 and fast backward is disabled
   E. with the focus on the speed list after choosing a speed, N goes to the next moment and P plays
   F. F at 4 hours a second to Mon 06:00, Continue at each stop, then R back to Fri 09:00, with no page error
"""
import pathlib, sys

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGE = ROOT / "dist" / "shift-brief-concept.html"
BEFORE = ROOT / "milestones" / "before-clock.html"
results = []
ERRORS = []
STOPS = []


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
    pg.errs = []
    pg.on("pageerror", lambda e: (ERRORS.append(str(e)), pg.errs.append(str(e))))
    pg.on("console", lambda m: (ERRORS.append(m.text), pg.errs.append(m.text)) if m.type == "error" or "skipped" in m.text.lower() else None)
    pg.goto(page.as_uri())
    pg.wait_for_timeout(300)
    pg.reduced = reduced
    pg.click(".nav button[data-v=shiftplan]")
    pg.wait_for_timeout(400 if reduced else 1200)
    return pg


def send(pg):
    pg.evaluate("scrollTo(0, 0)")
    pg.click("#sp-wkcommit [data-act=wksend]")
    pg.wait_for_timeout(300)
    pg.click("#sp-wksend [data-act=wksendgo]")
    pg.wait_for_timeout(500 if pg.reduced else 1400)


NOW = "document.querySelector('#demo .dr-now').textContent"
PLAYW = "document.querySelector('#demo [data-act=wkplay]').innerText.replace(/\\s+/g, ' ').trim()"
STOPBOX = "(e => e.hidden ? null : e.innerText.replace(/\\s+/g, ' ').trim())(document.querySelector('#demo .dr-stop'))"
# The four readouts of the site time: the remote's first line, the time line's hour, the pinned line's time, the slider
READ = """() => {const n = document.querySelector('#demo .dr-now').textContent.slice(0, 9), h = document.querySelector('#sp-wkdiary .sp-wknowbox .pl-now span'),
  p = document.querySelector('#sp-wkclock .sp-wktime'), s = document.getElementById('sp-wkslide'), f = m => ['Thu','Fri','Sat','Sun','Mon'][Math.floor(m / 1440) + 1] + ' ' + String(Math.floor(m % 1440 / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
  return [n, h ? h.textContent : null, p ? p.textContent : null, f(+s.value), s.getAttribute('aria-valuetext')]}"""
SLIDE = "(m) => {const s = document.getElementById('sp-wkslide'); s.focus(); s.value = m; s.dispatchEvent(new Event('input', {bubbles: true})); s.dispatchEvent(new Event('change', {bubbles: true}))}"
MIN = "+document.getElementById('sp-wkslide').value"
# Plays until the slider reaches minute `to`, pressing P where it stops by itself (a decision), then pauses with P. Returns the
# minute it paused at and the stops it made by itself, each with the remote's first line and the words of the stop.
PLAY_UNTIL = """async ([to, speed]) => {const P = () => (document.activeElement || document.body).dispatchEvent(new KeyboardEvent('keydown', {key: 'p', bubbles: true})),
  pl = () => document.querySelector('#demo [data-act=wkplay]'), min = () => +document.getElementById('sp-wkslide').value, stops = [];
  (s => {s.value = speed; s.dispatchEvent(new Event('change', {bubbles: true}))})(document.getElementById('sp-wkspeed'));
  if (pl().innerText.includes('Play')) P();
  return await new Promise(res => {const t0 = performance.now(); let wait = 0; const f = () => {
    const m = min(), playing = pl().innerText.includes('Pause');
    if (m >= to && playing) {P(); res({at: m, stops}); return}
    if (!playing && !pl().disabled) {if (!wait) wait = performance.now();
      if (performance.now() - wait > 600) {const b = document.querySelector('#demo .dr-stop'); stops.push([document.querySelector('#demo .dr-now').textContent, b.hidden ? '' : b.querySelector('.dr-stopw').textContent]); wait = 0; P()}}
    if (pl().disabled || performance.now() - t0 > 90000) {res({at: m, stops, end: true}); return}
    requestAnimationFrame(f)}; f()})}"""
PLAN = """() => {const T = s => (e => e ? e.innerText : null)(document.querySelector(s));
  return {plan: T('#sp-wkdiary'), figures: T('#sp-wkline'), bar: T('#sp-wkcommit'), head: T('#sp-trail'), pinned: document.getElementById('sp-wkclock').textContent,
    html: document.getElementById('sp-wkdiary').innerHTML.replace(/--p:[^%;"]*%/g, '--p:~').replace(/ sp-wkfade/g, '')}}"""


def wait_now(pg, text, ms=15000):
    pg.wait_for_function("t => document.querySelector('#demo .dr-now').textContent === t", arg=text, timeout=ms)


def setup(b):
    print("\n1. The controls, before and after sending")
    pg = fresh(b)
    st = pg.evaluate("""() => [...document.querySelectorAll('#demo [data-act=wkfb], #demo [data-act=wkplay], #demo [data-act=wkff], #sp-wkspeed, #sp-wkslide')].map(e => e.disabled)""")
    check("before sending, the three buttons, the speed list and the slider are disabled, as Back and Next are", [st, pg.evaluate(NOW)], [[True] * 5, "Fri 09:00, not sent yet"])
    check("nothing of the clock on the plan's own pages", pg.evaluate("document.querySelectorAll('#sp-app [data-act=wkplay], #sp-app [data-act=wkff], #sp-app [data-act=wkfb], #sp-app #sp-wkspeed, #sp-app input[type=range]').length"), 0)
    send(pg)
    check("after sending: Play with its key, as Back and Next show theirs", [pg.evaluate(PLAYW), pg.evaluate("document.querySelector('#demo [data-act=wkplay]').getAttribute('aria-keyshortcuts')"),
          pg.evaluate("[...document.querySelectorAll('#demo .dr-nav button')].map(x => x.innerText.replace(/\\s+/g, ' ').trim())")], ["P Play", "P", ["B Back", "N Next"]])
    check("A. three buttons side by side with their keys: fast backward R, Play P, fast forward F; named and titled for a screen reader; fast backward disabled at Fri 09:00",
          pg.evaluate("""() => [...document.querySelectorAll('#demo .dr-playrow button')].map(b => [b.dataset.act, b.querySelector('.dr-key').textContent, b.getAttribute('aria-keyshortcuts'),
            b.getAttribute('aria-label') || b.innerText.replace(/\\s+/g, ' ').trim(), b.title || null, !!b.querySelector('svg'), b.disabled])"""),
          [["wkfb", "R", "R", "Fast backward", "Fast backward", True, True], ["wkplay", "P", "P", "P Play", None, False, False], ["wkff", "F", "F", "Fast forward", "Fast forward", True, False]])
    check("A. the speed as a list labelled Speed, its five choices, 15 min a second chosen", [pg.evaluate("document.querySelector('label[for=sp-wkspeed]').textContent"),
          pg.evaluate("[...document.querySelectorAll('#sp-wkspeed option')].map(o => o.textContent)"), pg.evaluate("(s => s.options[s.selectedIndex].textContent)(document.getElementById('sp-wkspeed'))")],
          ["Speed", ["1 min a second", "5 min a second", "15 min a second", "1 hour a second", "4 hours a second"], "15 min a second"])
    check("the slider at Fri 09:00, Fri 09:00 to Mon 06:00 by the minute, named Site time", pg.evaluate("""(s => [s.value, s.min, s.max, s.step, s.disabled, s.getAttribute('aria-valuetext'), document.querySelector('label[for=sp-wkslide]').textContent])(document.getElementById('sp-wkslide'))"""),
          ["540", "540", "4680", "1", False, "Fri 09:00", "Site time"])
    check("from the top: the time, Back and Next, Play and the speed on one row, the slider, the next moment, the list", pg.evaluate("""() => {const c = document.getElementById('demo-clock'), y = s => Math.round(c.querySelector(s).getBoundingClientRect().top);
          return [y('.dr-now') < y('.dr-nav'), y('.dr-nav') < y('.dr-playrow'), y('[data-act=wkplay]') === y('[data-act=wkff]'), y('.dr-playrow') < y('#sp-wkspeed'), y('#sp-wkspeed') < y('#sp-wkslide'), y('#sp-wkslide') < y('.dr-line'), y('.dr-line') < y('#sp-wkjump')]}"""), [True] * 7)
    check("the three buttons fit their row, each on one line, Pause included", pg.evaluate("""() => {const bs = [...document.querySelectorAll('#demo .dr-playrow button')], w = document.querySelector('#demo .dr-playw'), was = w.textContent; w.textContent = 'Pause';
          const out = [bs.every(b => b.scrollWidth <= b.clientWidth + 1), new Set(bs.map(b => Math.round(b.getBoundingClientRect().height))).size]; w.textContent = was; return out}"""), [True, 1])
    pg.context.close()


def readouts(b, reduced):
    tag = "reduced motion" if reduced else "with motion"
    print(f"\n2. P at Fri 09:00, {tag}")
    pg = fresh(b, reduced=reduced)
    send(pg)
    pg.keyboard.press("p")
    pg.wait_for_timeout(2000)
    m = pg.evaluate(MIN)
    check(f"{tag}: within two seconds the time is past Fri 09:10, and the remote says playing", [m > 550, pg.evaluate(NOW).endswith(", playing"), pg.evaluate(PLAYW)], [True, True, "P Pause"])
    looks = []
    for _ in range(10):
        looks.append(pg.evaluate(READ))
        pg.wait_for_timeout(90)
    check(f"{tag}: looked at ten times, the remote's time, the time line's hour, the pinned line's time and the slider agree", [r for r in looks if not (r[0] == r[2] == r[3] == r[4] and r[1] == r[0][4:])], [])
    if not reduced:
        rate = pg.evaluate("""async () => {const out = {}; for (const sp of ['1', '5', '15', '60']) {(s => {s.value = sp; s.dispatchEvent(new Event('change', {bubbles: true}))})(document.getElementById('sp-wkspeed'));
          await new Promise(r => setTimeout(r, 300)); let n = 0, last = document.querySelector('#demo .dr-now').textContent; const t0 = performance.now();
          await new Promise(r => {const f = () => {const x = document.querySelector('#demo .dr-now').textContent; if (x !== last) {n++; last = x} if (performance.now() - t0 < 2000) requestAnimationFrame(f); else r()}; f()});
          out[sp] = n / 2} return out}""")
        print(f"      readouts moved {rate['1']} times a second at 1 min, {rate['5']} at 5 min, {rate['15']} at 15 min and {rate['60']} at 1 hour a second")
        check("at 1 min a second one change a second; at 15 min and at 1 hour a second the readouts move at least ten times a second", [0.5 <= rate["1"] <= 1.5, rate["15"] >= 10, rate["60"] >= 10], [True, True, True])
    pg.keyboard.press("p")
    pg.wait_for_timeout(300)
    check(f"{tag}: P pauses; paused between moments it reads between moments, and the bar says what a jump there says", [pg.evaluate(PLAYW), pg.evaluate(NOW).endswith(", between moments"),
          pg.evaluate("document.getElementById('sp-wkmsg').innerText").startswith(pg.evaluate(NOW)[:9] + ". ")], ["P Play", True, True])
    check(f"{tag}: no page errors", pg.errs, [])
    pg.context.close()


def played(b):
    print("\n3. Played equals jumped")
    for to, label in ((23 * 60 + 20, "in the Fri 22:00 shift"), (47 * 60 + 40, "after Sat 22:20, no answer given")):
        pg = fresh(b)
        send(pg)
        r = pg.evaluate(PLAY_UNTIL, [to, "60"])
        pg.wait_for_timeout(500)
        at, now = r["at"], pg.evaluate(NOW)
        a = pg.evaluate(PLAN)
        pg.click("#demo [data-act=reset]")
        pg.wait_for_timeout(500)
        send(pg)
        pg.evaluate(SLIDE, at)
        pg.wait_for_timeout(600)
        j = pg.evaluate(PLAN)
        print(f"      {label}: paused at {now}")
        # the pinned line by its words: whether it shows depends on where each path left the scroll, as after Next or a jump
        check(f"{label}: paused between two moments, and a jump there with the slider shows the same plan, figures, bar, head and pinned line, character for character",
              [now.endswith(", between moments"), pg.evaluate(NOW) == now] + [a[k] == j[k] for k in ("plan", "figures", "bar", "head", "pinned")], [True] * 7)
        check(f"{label}: the plan's markup is the same too, a scan's fill aside", a["html"] == j["html"], True)
        pg.context.close()


def across(b, reduced):
    tag = "reduced motion" if reduced else "with motion"
    print(f"\n4. Across Sat 14:00, {tag}")
    pg = fresh(b, reduced=reduced)
    send(pg)
    pg.evaluate(SLIDE, 37 * 60 + 55)
    pg.wait_for_timeout(700)
    pg.select_option("#sp-wkspeed", "15")
    seen = pg.evaluate("""async () => {const out = {rest: 0, moved: false, after: null, t0: 0}; (document.activeElement || document.body).dispatchEvent(new KeyboardEvent('keydown', {key: 'p', bubbles: true}));
      await new Promise(r => {const f = () => {const n = document.querySelector('#demo .dr-now').textContent;
        if (n === 'Sat 14:00, shift starts') {if (!out.t0) out.t0 = performance.now(); out.rest = performance.now() - out.t0; if (document.documentElement.classList.contains('sp-wkmove')) out.moved = true}
        else if (out.t0) {out.after = n; r(); return}
        requestAnimationFrame(f)}; f(); setTimeout(r, 8000)}); return out}""")
    print(f"      rested on Sat 14:00 for {round(seen['rest'])} ms")
    lo, hi = (250, 900) if reduced else (1000, 1900)
    check(f"{tag}: the clock rests on Sat 14:00, reading 'Sat 14:00, shift starts', then runs on", [lo <= seen["rest"] <= hi, (seen["after"] or "").endswith(", playing"), (seen["after"] or "")[:9] > "Sat 14:00"], [True, True, True])
    if not reduced:
        check(f"{tag}: the page's move plays at the moment, as on Next", seen["moved"], True)
    check(f"{tag}: the running shift came into view, as after Next", pg.evaluate("(r => r.top < innerHeight && r.bottom > 0)(document.querySelector('.sp-wkrow[data-shift=\"4\"] .sp-wkbline').getBoundingClientRect())"), True)
    pg.keyboard.press("p")
    pg.wait_for_timeout(300)
    check(f"{tag}: no page error, none that says a transition was skipped", pg.errs, [])
    pg.context.close()


def decision(b, reduced):
    tag = "reduced motion" if reduced else "with motion"
    print(f"\n5. A decision stops it, {tag}")
    pg = fresh(b, reduced=reduced)
    send(pg)
    pg.evaluate(SLIDE, 46 * 60 - 5)
    pg.wait_for_timeout(700)
    pg.select_option("#sp-wkspeed", "1")
    pg.keyboard.press("p")
    pg.wait_for_function("() => document.querySelector('#demo [data-act=wkplay]').innerText.includes('Play')", timeout=12000)
    pg.wait_for_timeout(300)
    check(f"{tag}: at 1 min from Sat 21:55 it stops by itself at Sat 22:00, the words and the two buttons under the Play row",
          [pg.evaluate(NOW), pg.evaluate(STOPBOX), pg.evaluate("(b => b.compareDocumentPosition(document.querySelector('#demo .dr-stop')) & 4)(document.querySelector('#demo .dr-playrow'))") > 0],
          ["Sat 22:00, shift starts", "Paused. A decision is waiting. Review decision Continue simulation without answering", True])
    check(f"{tag}: the two buttons one under the other at the group's full width", pg.evaluate("""() => {const [a, c] = [...document.querySelectorAll('#demo .dr-stop .dr-btn')].map(e => e.getBoundingClientRect()), g = document.getElementById('demo-clock').getBoundingClientRect();
          return [a.bottom <= c.top, Math.round(a.width) === Math.round(g.width), Math.round(c.width) === Math.round(g.width)]}"""), [True, True, True])
    pg.click("#demo [data-act=wkreview]")
    pg.wait_for_timeout(1500)
    check(f"{tag}: Review decision opens the Sat 22:00 handover and the dock question on the supervisor's tablet, in view, its first answer focused",
          [pg.evaluate("!!document.querySelector('.sp-wkrow[data-shift=\"5\"].sp-wkopen')"), pg.evaluate("[document.activeElement.dataset.q, document.activeElement.textContent, !!document.activeElement.closest('.sp-wktab')]"),
           pg.evaluate("(r => r.top >= 0 && r.bottom <= innerHeight)(document.querySelector('.sp-wkrow[data-shift=\"5\"] .sp-wktab .sp-wkq').getBoundingClientRect())")],
          [True, ["dock2", "Lend 2 drivers", True], True])
    pg.wait_for_timeout(1200)
    check(f"{tag}: the clock stays stopped", [pg.evaluate(NOW), pg.evaluate(PLAYW)], ["Sat 22:00, shift starts", "P Play"])
    pg.evaluate(SLIDE, 46 * 60 - 5)
    pg.wait_for_timeout(700)
    check(f"{tag}: moved with the slider, the words and the buttons go", pg.evaluate(STOPBOX) is None, True)
    pg.select_option("#sp-wkspeed", "15")
    pg.keyboard.press("p")
    pg.wait_for_function("() => !document.querySelector('#demo .dr-stop').hidden", timeout=12000)
    pg.click("#demo [data-act=wkcont]")
    pg.wait_for_timeout(100)
    check(f"{tag}: Continue simulation without answering: the two buttons go and it plays", [pg.evaluate(STOPBOX), pg.evaluate(PLAYW)], [None, "P Pause"])
    seen = pg.evaluate("""async () => {const out = []; await new Promise(r => {const f = () => {const n = document.querySelector('#demo .dr-now').textContent;
       if (out[out.length - 1] !== n) out.push(n); if (n.slice(0, 9) >= 'Sat 22:30' || out.length > 400) {r(); return} requestAnimationFrame(f)}; f(); setTimeout(r, 12000)}); return out}""")
    check(f"{tag}: at 22:04 it reads a driver's report and runs on by itself; at 22:20 the dock question closes with no answer and it runs on",
          ["Sat 22:04, a driver's report" in seen, "Sat 22:20, dock answer due" in seen, any(x.startswith("Sat 22:2") and x.endswith("playing") and x[:9] > "Sat 22:20" for x in seen), pg.evaluate(PLAYW)],
          [True, True, True, "P Pause"])
    pg.keyboard.press("p")
    pg.wait_for_timeout(300)
    check(f"{tag}: after 22:20 the dock question is closed: no question is open in the bar", pg.evaluate("document.querySelectorAll('#sp-wkcommit [data-act=wkqlist]').length"), 0)
    if reduced:
        pg.click("#demo [data-act=reset]")
        pg.wait_for_timeout(400)
        send(pg)
        pg.evaluate(SLIDE, 14 * 60 - 3)
        pg.wait_for_timeout(500)
        pg.select_option("#sp-wkspeed", "1")
        pg.keyboard.press("p")
        pg.wait_for_function("() => !document.querySelector('#demo .dr-stop').hidden", timeout=12000)
        pg.click("#demo [data-act=wkreview]")
        pg.wait_for_timeout(1200)
        check("Fri 14:00: wave 2 passes to the supervisor; Review decision opens it on the Fri 14:00 supervisor's tablet",
              [pg.evaluate(NOW), pg.evaluate("[document.activeElement.dataset.q, !!document.activeElement.closest('.sp-wkrow[data-shift=\"1\"] .sp-wktab')]")],
              ["Fri 14:00, shift starts", ["w2", True]])
    check(f"{tag}: no page errors", pg.errs, [])
    pg.context.close()


def jumps(b):
    print("\n6 to 10. Back and Next, the slider, the keys on the slider, the end, Restart")
    pg = fresh(b)
    send(pg)
    pg.keyboard.press("p")
    pg.wait_for_timeout(800)
    pg.keyboard.press("n")
    pg.wait_for_timeout(500)
    a = pg.evaluate(NOW)
    pg.wait_for_timeout(600)
    check("6. Next while it plays: the playing stops and Next jumps as today", [a, pg.evaluate(NOW), pg.evaluate(PLAYW)], ["Fri 14:00, shift starts", "Fri 14:00, shift starts", "P Play"])
    pg.keyboard.press("p")
    pg.wait_for_timeout(700)
    pg.click("#demo [data-act=wkback]")
    pg.wait_for_timeout(600)
    check("6. Back while it plays: the playing stops and Back jumps as today", [pg.evaluate(NOW), pg.evaluate(PLAYW)], ["Fri 14:00, shift starts", "P Play"])
    pg.evaluate(SLIDE, 50 * 60 + 30)
    pg.wait_for_timeout(700)
    check("7. dragged to Sun 02:30, the first scan of that shift reads Scanning, trucks keep out until 03:00",
          [pg.evaluate(NOW), pg.evaluate("document.querySelector('.sp-wkrow[data-shift=\"5\"] .sp-wkscan .sp-wkscanw').innerText.replace(/\\s+/g, ' ').trim()")],
          ["Sun 02:30, between moments", "Scanning, trucks keep out until 03:00 Results at 04:00"])
    check("7. the running shift is in view, as after Next", pg.evaluate("(r => r.top < innerHeight && r.bottom > 0)(document.querySelector('.sp-wkrow[data-shift=\"5\"] .sp-wkbline').getBoundingClientRect())"), True)
    pg.evaluate(SLIDE, 52 * 60)
    pg.wait_for_timeout(600)
    check("7. at Sun 04:00 the remote reads Sun 04:00, scan results", pg.evaluate(NOW), "Sun 04:00, scan results")
    pg.focus("#sp-wkslide")
    pg.keyboard.press("ArrowRight")
    pg.wait_for_timeout(400)
    check("8. the arrow keys move one minute", [pg.evaluate(NOW), pg.evaluate(MIN)], ["Sun 04:01, between moments", 52 * 60 + 1])
    pg.keyboard.press("n")
    pg.wait_for_timeout(500)
    check("8. with the focus on the slider, N goes to the next moment", [pg.evaluate(NOW), pg.evaluate("document.activeElement.id")], ["Sun 06:00, shift starts", "sp-wkslide"])
    pg.keyboard.press("p")
    pg.wait_for_timeout(600)
    check("8. and P plays", pg.evaluate(PLAYW), "P Pause")
    pg.keyboard.press("p")
    pg.evaluate(SLIDE, 70 * 60)
    pg.wait_for_timeout(500)
    r = pg.evaluate(PLAY_UNTIL, [99999, "60"])
    pg.wait_for_timeout(500)
    check("9. at 1 h from Sun 22:00 it stops at Mon 06:00, Play disabled, the plan ends", [r.get("end"), r["stops"], pg.evaluate(NOW), pg.evaluate("document.querySelector('#demo [data-act=wkplay]').disabled")],
          [True, [], "Mon 06:00, the plan ends", True])
    pg.evaluate(SLIDE, 30 * 60)
    pg.wait_for_timeout(500)
    pg.keyboard.press("p")
    pg.wait_for_timeout(500)
    pg.click("#demo [data-act=reset]")
    pg.wait_for_timeout(600)
    check("10. Restart while it plays: it stops, the group is back to not sent yet, the three buttons, the speed list and the slider disabled", [pg.evaluate(NOW), pg.evaluate(PLAYW),
          pg.evaluate("[...document.querySelectorAll('#demo [data-act=wkfb], #demo [data-act=wkplay], #demo [data-act=wkff], #sp-wkspeed, #sp-wkslide')].map(e => e.disabled)")],
          ["Fri 09:00, not sent yet", "P Play", [True] * 5])
    pg.wait_for_timeout(800)
    check("10. and it stays stopped", pg.evaluate(NOW), "Fri 09:00, not sent yet")
    check("no page errors", pg.errs, [])
    pg.context.close()


def fits(b):
    print("\n12. At 1280 by 800 with the script open")
    pg = fresh(b, 1280, 800)
    send(pg)
    pg.click("#demo-scriptbtn")
    pg.wait_for_timeout(300)
    for stopped in (False, True):
        if stopped:
            pg.evaluate(SLIDE, 46 * 60 - 1)
            pg.wait_for_timeout(500)
            pg.select_option("#sp-wkspeed", "15")
            pg.keyboard.press("p")
            pg.wait_for_function("() => !document.querySelector('#demo .dr-stop').hidden", timeout=12000)
        box = pg.evaluate("""() => {const d = document.getElementById('demo'), r = d.getBoundingClientRect(), vis = [...d.querySelectorAll('#demo-clock button, #demo-clock input, #demo-clock select, #demo-clock .dr-now, #demo-clock .dr-line, #demo-clock .dr-stopw')].filter(e => e.getClientRects().length).map(e => e.getBoundingClientRect());
          let hit = 0; for (let i = 0; i < vis.length; i++) for (let j = i + 1; j < vis.length; j++) {const a = vis[i], c = vis[j]; if (a.left < c.right - 1 && c.left < a.right - 1 && a.top < c.bottom - 1 && c.top < a.bottom - 1) hit++}
          return {inside: r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth, scrolls: d.scrollHeight > d.clientHeight ? getComputedStyle(d).overflowY : 'fits', hit}}""")
        label = "stopped for a decision" if stopped else "after sending"
        check(f"1280 by 800, {label}: the remote is inside the window and fits or scrolls inside itself; nothing in the clock group overlaps",
              [box["inside"], box["scrolls"] in ("fits", "auto"), box["hit"]], [True, True, 0])
        print(f"      {label}: {'fits' if box['scrolls'] == 'fits' else 'scrolls inside itself'}")
    check("no page errors", pg.errs, [])
    pg.context.close()


def weekend(b):
    print("\n13. The whole weekend at 1 h")
    pg = fresh(b, reduced=False)
    send(pg)
    r = pg.evaluate(PLAY_UNTIL, [99999, "60"])
    pg.wait_for_timeout(600)
    STOPS.extend(r["stops"])
    for s in r["stops"]:
        print(f"      stopped by itself at {s[0]}: {s[1]}")
    check("from Fri 09:00 to Mon 06:00, P again where it stops: at the end, Mon 06:00, the plan ends", [r.get("end"), pg.evaluate(NOW)], [True, "Mon 06:00, the plan ends"])
    check("15. on the default plan sent with no answers it stops by itself at Fri 14:00 and Sat 22:00, each for a decision",
          r["stops"], [["Fri 14:00, shift starts", "Paused. A decision is waiting."], ["Sat 22:00, shift starts", "Paused. A decision is waiting."]])
    check("no page error in the whole weekend, none that says a transition was skipped", pg.errs, [])
    pg.context.close()


def others(b):
    print("\n14. The other cases' clock in the remote")
    seen = []
    for page in (BEFORE, PAGE):
        pg = fresh(b, page=page)
        pg.click("#demo-cases")
        pg.wait_for_timeout(200)
        pg.select_option("#sp-scenario", "parcel")
        pg.wait_for_timeout(500)
        html = pg.evaluate("document.getElementById('demo-time').innerHTML")
        shot = pg.locator("#demo").screenshot()
        t0 = pg.evaluate("document.querySelector('#demo-time .dr-now').textContent")
        pg.click("#sp-play")
        pg.wait_for_timeout(1500)
        t1 = pg.evaluate("document.querySelector('#demo-time .dr-now').textContent")
        pg.click("#sp-play")
        seen.append((html, shot, t0, t1, pg.evaluate("document.getElementById('demo-clock').innerHTML")))
        pg.context.close()
    (h0, s0, a0, b0, c0), (h1, s1, a1, b1, c1) = seen
    check("the other case's clock in the remote is the same markup as before this step, and its clock group is empty", [h1 == h0, c1, c0], [True, "", ""])
    check("it looks as before, pixel for pixel", s1 == s0, True)
    check("Play shift runs its time as before", [a1 == a0, b1 != a1, b0 != a0], [True, True, True])


FAST = """async ([key, stopAt]) => {const K = k => (document.activeElement || document.body).dispatchEvent(new KeyboardEvent('keydown', {key: k, bubbles: true})),
  seen = [], min = () => +document.getElementById('sp-wkslide').value; K(key);
  return await new Promise(res => {const t0 = performance.now(); const f = () => {const n = document.querySelector('#demo .dr-now').textContent; if (seen[seen.length - 1] !== n) seen.push(n);
    const on = document.querySelector('#demo [data-act=wkff]').getAttribute('aria-pressed') === 'true' || document.querySelector('#demo [data-act=wkfb]').getAttribute('aria-pressed') === 'true';
    if (stopAt !== null && on && (key === 'r' ? min() <= stopAt : min() >= stopAt)) {K(key); res({seen, at: min(), paused: true}); return}
    if (!on || performance.now() - t0 > 60000) {res({seen, at: min(), on}); return} requestAnimationFrame(f)}; requestAnimationFrame(f)})}"""


def fast(b):
    print("\nThe addition: fast forward and fast backward")
    pg = fresh(b, reduced=False)
    send(pg)
    pg.keyboard.press("f")
    looks = []
    pg.wait_for_timeout(1200)
    for _ in range(10):
        looks.append(pg.evaluate(READ))
        pg.wait_for_timeout(70)
    m = pg.evaluate(MIN)
    check("B. F from Fri 09:00: within two seconds past Fri 10:30, fast forward pressed, Play reads Play, the remote says fast forward",
          [m > 10 * 60 + 30, pg.evaluate("document.querySelector('#demo [data-act=wkff]').getAttribute('aria-pressed')"), pg.evaluate(PLAYW), pg.evaluate(NOW).endswith(", fast forward")], [True, "true", "P Play", True])
    check("B. looked at ten times, the remote's time, the time line's hour, the pinned line's time and the slider agree", [r for r in looks if not (r[0] == r[2] == r[3] == r[4] and r[1] == r[0][4:])], [])
    pg.keyboard.press("f")
    pg.wait_for_timeout(300)
    a = pg.evaluate(MIN)
    pg.wait_for_timeout(500)
    check("B. F again stops it", [pg.evaluate(MIN) == a, pg.evaluate("document.querySelector('#demo [data-act=wkff]').getAttribute('aria-pressed')"), pg.evaluate(NOW).endswith(", between moments")], [True, "false", True])
    pg.evaluate(SLIDE, 46 * 60 - 30)
    pg.wait_for_timeout(600)
    pg.select_option("#sp-wkspeed", "1")
    r = pg.evaluate(FAST, ["f", None])
    pg.wait_for_timeout(400)
    check("C. from Sat 21:30 at 1 min a second, F stops by itself at Sat 22:00, with the words and the two buttons",
          [pg.evaluate(NOW), pg.evaluate(STOPBOX), r["on"]], ["Sat 22:00, shift starts", "Paused. A decision is waiting. Review decision Continue simulation without answering", False])
    pg.evaluate(SLIDE, 47 * 60)
    pg.wait_for_timeout(600)
    pg.select_option("#sp-wkspeed", "15")
    r = pg.evaluate(FAST, ["r", 45 * 60 + 30])
    pg.wait_for_timeout(600)
    at, now = r["at"], pg.evaluate(NOW)
    passed = [s for s in r["seen"] if s.startswith("Sat 22:") or s.startswith("Sat 21:5")]
    check("D. R from Sat 23:00 at 15 min a second runs back past 22:20, 22:04 and 22:00 without stopping",
          [any(s.startswith("Sat 22:1") for s in r["seen"]), any(s.startswith("Sat 21:5") for s in r["seen"]), r.get("paused"), all(s.endswith("fast backward") or ", " in s for s in passed)], [True, True, True, True])
    a = pg.evaluate(PLAN)
    pg.click("#demo [data-act=reset]")
    pg.wait_for_timeout(1200)
    send(pg)
    pg.evaluate(SLIDE, at)
    pg.wait_for_timeout(800)
    j = pg.evaluate(PLAN)
    print(f"      paused fast backward at {now}")
    check("D. paused between moments, the plan, figures, bar, head and pinned line are what a jump to that time shows, character for character, and the markup a scan's fill aside",
          [now.endswith(", between moments"), pg.evaluate(NOW) == now] + [a[k] == j[k] for k in ("plan", "figures", "bar", "head", "pinned", "html")], [True] * 8)
    pg.evaluate(SLIDE, 45 * 60)
    pg.wait_for_timeout(800)
    pg.select_option("#sp-wkspeed", "240")
    r = pg.evaluate(FAST, ["r", None])
    pg.wait_for_timeout(500)
    check("D. run on, fast backward stops at Fri 09:00 and is disabled there; it passed the decisions without stopping",
          [pg.evaluate(NOW), pg.evaluate("document.querySelector('#demo [data-act=wkfb]').disabled"), pg.evaluate(STOPBOX) is None, any(s.startswith("Fri 1") for s in r["seen"])], ["Fri 09:00, sent", True, True, True])
    pg.focus("#sp-wkspeed")
    pg.select_option("#sp-wkspeed", "5")
    pg.keyboard.press("n")
    pg.wait_for_timeout(1500)
    check("E. with the focus on the speed list after choosing a speed, N goes to the next moment", [pg.evaluate("document.activeElement.id"), pg.evaluate(NOW), pg.evaluate("document.getElementById('sp-wkspeed').value")],
          ["sp-wkspeed", "Fri 14:00, shift starts", "5"])
    pg.keyboard.press("p")
    pg.wait_for_timeout(1500)
    check("E. and P plays, the speed list keeping its choice", [pg.evaluate(PLAYW), pg.evaluate("document.getElementById('sp-wkspeed').value")], ["P Pause", "5"])
    pg.keyboard.press("f")
    pg.wait_for_timeout(300)
    check("E. F from the speed list switches to fast forward, Play reads Play", [pg.evaluate("document.querySelector('#demo [data-act=wkff]').getAttribute('aria-pressed')"), pg.evaluate(PLAYW)], ["true", "P Play"])
    pg.keyboard.press("r")
    pg.wait_for_timeout(300)
    check("E. R switches direction", [pg.evaluate("document.querySelector('#demo [data-act=wkfb]').getAttribute('aria-pressed')"), pg.evaluate("document.querySelector('#demo [data-act=wkff]').getAttribute('aria-pressed')")], ["true", "false"])
    pg.keyboard.press("p")
    pg.wait_for_timeout(300)
    check("E. P stops a fast one", [pg.evaluate("document.querySelector('#demo [data-act=wkfb]').getAttribute('aria-pressed')"), pg.evaluate(PLAYW)], ["false", "P Play"])
    pg.focus("#sp-wkslide")
    pg.keyboard.press("f")
    pg.wait_for_timeout(300)
    on = pg.evaluate("document.querySelector('#demo [data-act=wkff]').getAttribute('aria-pressed')")
    pg.keyboard.press("f")
    check("E. F and its stop work with the focus on the slider too", [on, pg.evaluate("document.activeElement.id")], ["true", "sp-wkslide"])
    check("no page errors", pg.errs, [])
    pg.context.close()
    pg = fresh(b, reduced=False)
    send(pg)
    pg.select_option("#sp-wkspeed", "240")
    stops = []
    for _ in range(8):
        r = pg.evaluate(FAST, ["f", None])
        pg.wait_for_timeout(500)
        if pg.evaluate(STOPBOX) is None:
            break
        stops.append(pg.evaluate(NOW))
        pg.click("#demo [data-act=wkcont]")
        pg.wait_for_timeout(100)
        if pg.evaluate("document.querySelector('#demo [data-act=wkff]').getAttribute('aria-pressed')") == "true":
            pg.keyboard.press("f")
            pg.wait_for_timeout(100)
    print(f"      fast forward stopped by itself at: {stops}")
    check("F. fast forward at 4 hours a second to Mon 06:00, Continue at each stop: it stops for the decisions at Fri 14:00 and Sat 22:00, and at the end Play and fast forward are disabled",
          [stops, pg.evaluate(NOW), pg.evaluate("[...document.querySelectorAll('#demo .dr-playrow button')].map(e => [e.dataset.act, e.disabled])")],
          [["Fri 14:00, shift starts", "Sat 22:00, shift starts"], "Mon 06:00, the plan ends", [["wkfb", False], ["wkplay", True], ["wkff", True]]])
    r = pg.evaluate(FAST, ["r", None])
    pg.wait_for_timeout(500)
    check("F. then R back to Fri 09:00 with no stop", [pg.evaluate(NOW), pg.evaluate("document.querySelector('#demo [data-act=wkfb]').disabled")], ["Fri 09:00, sent", True])
    check("F. no page error, none that says a transition was skipped", pg.errs, [])
    pg.context.close()


def main():
    if not PAGE.exists():
        sys.exit("Run `python3 build.py` first.")
    with sync_playwright() as p:
        b = p.chromium.launch()
        setup(b)
        readouts(b, False)
        played(b)
        across(b, False)
        decision(b, False)
        jumps(b)
        fits(b)
        weekend(b)
        fast(b)
        others(b)
        print("\n11. Points 2, 4 and 5 under reduced motion")
        readouts(b, True)
        across(b, True)
        decision(b, True)
        b.close()
    check("no page errors anywhere", ERRORS, [])
    print(f"\n{sum(results)} of {len(results)} checks passed")
    sys.exit(0 if all(results) else 1)


if __name__ == "__main__":
    main()
