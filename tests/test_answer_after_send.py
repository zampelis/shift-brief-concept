#!/usr/bin/env python3
"""Step 33: an answer given after sending. The plan sent with no answers stops by itself at Fri 14:00, where the question on
wave 2 has passed to the supervisor. "Send someone to look now" on the supervisor's tablet moves wave 2 to Fri 22:00, so on
Sat 06:00 something is finished and nothing starts. The handover that Review decision opened goes on with the clock, and the
opened handover of a live shift with something finished and nothing starting could not be drawn: the clock stood at Sat 06:00
while the remote read Pause, and the page threw "Cannot read properties of undefined (reading 'items')" four times.

  python3 tests/test_answer_after_send.py

Run `python3 build.py` first. Needs Playwright with Chromium, like the other test files. The page is opened as a plain file, so
no port is used. Exit code 0 means every check passed. Its points:
   1. the report's path, with real presses and motion: Shift plan, D, To the deadline, Review and send, Send to the floor with no
      answers, D, P; at the Fri 14:00 stop Review decision, D, Send someone to look now on the tablet, D, 1 hour a second, Play:
      the clock plays through Sat 06:00 and stops by itself at Sat 22:00 for the dock decision, as the plan sent with this answer
      does, the handover still open; no page error
   2. the same answer, then Next to Sat 06:00: the opened handover has Finished, the scan results, On its own and Open, no
      Starts, then who sees what; character for character the handover More details opens at Sat 06:00 after the same answer
      given on the send sheet before sending
   3. the same answer at that stop from wave 2's popover and from the list of questions, after Review decision, and on the
      tablet later, at Fri 18:00, in the handover More details opened: Next to Sat 06:00 and on to Sat 22:00 draws the live
      handover open, with no page error
   4. the same answer given on the send sheet before sending, the live handover opened by hand at Fri 09:00: Next to Sat 06:00
      and on to Sat 22:00 draws it open, with no page error
   5. from Fri 14:00 to Mon 06:00, moment by moment, after the tablet's answer, its handover closed again: the plan, the figures,
      the head, the bar and the pinned line are those of the same answer given before sending, but for what the page keeps of
      when it was given: the figure "planned on Friday" (the plan as sent) and the handover line that says "Answered: 1 question."
Points 1 and 2 run with motion, as the report did; 3 to 5 under reduced motion.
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


def fresh(browser, reduced=True, w=1440, h=900):
    ctx = browser.new_context(viewport={"width": w, "height": h}, reduced_motion="reduce" if reduced else "no-preference")
    pg = ctx.new_page()
    pg.errs = []
    pg.on("pageerror", lambda e: (ERRORS.append(str(e)), pg.errs.append(str(e))))
    pg.on("console", lambda m: (ERRORS.append(m.text), pg.errs.append(m.text)) if m.type == "error" or "skipped" in m.text.lower() else None)
    pg.goto(PAGE.as_uri())
    pg.wait_for_timeout(500)
    pg.reduced = reduced
    pg.click(".nav button[data-v=shiftplan]")
    pg.wait_for_timeout(500 if reduced else 1500)
    return pg


NOW = "document.querySelector('#demo .dr-now').textContent"
PLAYW = "document.querySelector('#demo [data-act=wkplay]').innerText.replace(/\\s+/g, ' ').trim()"
STOPBOX = "(e => e.hidden ? null : e.innerText.replace(/\\s+/g, ' ').trim())(document.querySelector('#demo .dr-stop'))"
STOPPED = "Paused. A decision is waiting. Review decision Continue simulation without answering"
OPEN = "i => !!document.querySelector('.sp-wkrow.sp-wklive.sp-wkopen[data-shift=\"' + i + '\"]')"
LOOK = "Send someone to look now"


def until(pg, js, ms):
    try:
        pg.wait_for_function(js, timeout=ms, polling=100)
        return True
    except Exception:
        return False


def settle(pg):
    pg.wait_for_timeout(400 if pg.reduced else 1200)
    until(pg, "() => !document.documentElement.classList.contains('sp-wkmove')", 15000)
    pg.wait_for_timeout(500 if pg.reduced else 1500)


def demo(pg, show):
    if pg.evaluate("document.getElementById('demo').hidden") == show:
        pg.keyboard.press("d")
        pg.wait_for_timeout(400)


def sheet(pg, answer=None):
    """D, To the deadline, Review and send, an answer on the sheet if asked, Send to the floor"""
    demo(pg, False)
    pg.click("#sp-wkrange")
    pg.wait_for_timeout(300)
    pg.click("#sp-wkrangepop [data-end=deadline]")
    pg.wait_for_timeout(600 if pg.reduced else 1200)
    pg.evaluate("scrollTo(0, 0)")
    pg.click("#sp-wkcommit [data-act=wksend]")
    pg.wait_for_timeout(500 if pg.reduced else 900)
    if answer:
        pg.click("#sp-wksend [data-act=wksq][data-q=w2]")
        pg.wait_for_timeout(500 if pg.reduced else 900)
        pg.locator("#sp-wksend [data-act=wkans][data-q=w2]", has_text=answer).click()
        pg.wait_for_timeout(600 if pg.reduced else 1500)
    pg.click("#sp-wksend [data-act=wksendgo]")
    pg.wait_for_timeout(800 if pg.reduced else 2000)


def to_stop(pg, speed=None):
    """Sent with no answers, D, P: plays to the stop at Fri 14:00"""
    sheet(pg)
    demo(pg, True)
    if speed:
        pg.select_option("#sp-wkspeed", speed)
    pg.keyboard.press("p")
    until(pg, "() => !document.querySelector('#demo .dr-stop').hidden", 90000)
    pg.wait_for_timeout(500 if pg.reduced else 900)


def review(pg):
    demo(pg, True)
    pg.click("#demo [data-act=wkreview]")
    pg.wait_for_timeout(800 if pg.reduced else 2000)


def tablet(pg, words=LOOK):
    demo(pg, False)
    pg.locator(".sp-wklive .sp-wktab [data-act=wkans][data-q=w2]", has_text=words).click()
    pg.wait_for_timeout(800 if pg.reduced else 1500)


def nexts(pg, to, most=6):
    """N until the remote reads `to`, at most `most` times"""
    for _ in range(most):
        if pg.evaluate(NOW) == to:
            break
        pg.keyboard.press("n")
        settle(pg)
    return pg.evaluate(NOW)


def report(b):
    print("\n1. The report's path, with real presses and motion")
    pg = fresh(b, reduced=False)
    to_stop(pg)
    check("sent with no answers and played, it stops by itself at Fri 14:00, where wave 2's question passes to the supervisor", [pg.evaluate(NOW), pg.evaluate(STOPBOX)],
          ["Fri 14:00, shift starts", STOPPED])
    review(pg)
    tablet(pg)
    demo(pg, True)
    check("Send someone to look now on the tablet: the stop's words go, the handover stays open, no page error", [pg.evaluate(STOPBOX), pg.evaluate(OPEN, 1), pg.errs], [None, True, []])
    pg.select_option("#sp-wkspeed", "60")
    pg.click("#demo [data-act=wkplay]")
    seen = pg.evaluate("""async () => {const seen = []; await new Promise(r => {const t0 = performance.now(); const f = () => {const n = document.querySelector('#demo .dr-now').textContent;
      if (seen[seen.length - 1] !== n) seen.push(n); if (!document.querySelector('#demo .dr-stop').hidden || performance.now() - t0 > 100000) {r(); return} requestAnimationFrame(f)}; f()}); return seen}""")
    pg.wait_for_timeout(900)
    print(f"      the remote read {len(seen)} times, from {seen[0] if seen else None} to {seen[-1] if seen else None}")
    check("at 1 hour a second the clock reaches Sat 06:00 and plays on past it", ["Sat 06:00, shift starts" in seen, any(s[:4] == "Sat " and "06:00" < s[4:9] and s.endswith(", playing") for s in seen)], [True, True])
    check("it stops by itself at Sat 22:00 for the dock decision, as the plan sent with this answer does; Play reads Play", [pg.evaluate(NOW), pg.evaluate(STOPBOX), pg.evaluate(PLAYW)],
          ["Sat 22:00, shift starts", STOPPED, "P Play"])
    check("the handover Review decision opened went on with the clock: the Sat 22:00 handover is open", pg.evaluate(OPEN, 5), True)
    check("no page error", pg.errs, [])
    pg.context.close()


HO = """() => {const o = document.getElementById('sp-wkho-3'); if (!o) return null; return {cols: [...o.querySelectorAll('.sp-wkhoh')].map(e => e.textContent),
  who: [...o.querySelectorAll('.sp-wkwho .sp-wkslabel')].map(e => e.textContent.replace(/\\s+/g, ' ').trim()), text: o.innerText, html: o.innerHTML.replace(/--p:[^%;"]*%/g, '--p:~')}}"""


def sat06(b):
    print("\n2. The opened handover at Sat 06:00")
    a = fresh(b, reduced=False)
    to_stop(a)
    review(a)
    tablet(a)
    demo(a, True)
    now = nexts(a, "Sat 06:00, shift starts", 3)
    ho = a.evaluate(HO) or {}
    check("Send someone to look now, then Next three times: Sat 06:00, its handover open", [now, a.evaluate(OPEN, 3)], ["Sat 06:00, shift starts", True])
    check("the opened handover: Finished, the scan results, On its own and Open, no Starts, then who sees what on the three screens",
          [ho.get("cols"), ho.get("who")], [["Finished", "Scan results at 01:00", "On its own", "Open"], ["Driver's handheld, 06:00", "Supervisor on the Sat 06:00 shift, tablet", "Site manager, phone"]])
    c = fresh(b, reduced=False)
    sheet(c, "Send someone to look")
    demo(c, True)
    nexts(c, "Sat 06:00, shift starts", 4)
    demo(c, False)
    c.click("[data-act=wkho][data-row='3']")
    settle(c)
    hc = c.evaluate(HO) or {}
    check("character for character the handover More details opens at Sat 06:00 after the same answer given on the send sheet", [bool(ho), ho.get("text") == hc.get("text"), ho.get("html") == hc.get("html")], [True, True, True])
    check("no page error", a.errs + c.errs, [])
    a.context.close()
    c.context.close()


def others(b):
    print("\n3. The same answer from wave 2's popover and from the list of questions, and on the tablet later")
    for how in ("popover", "list", "later"):
        pg = fresh(b)
        to_stop(pg, "60")
        if how == "later":
            pg.click("#demo [data-act=wkcont]")
            until(pg, "() => +document.getElementById('sp-wkslide').value >= 1080", 30000)
            pg.keyboard.press("p")
            pg.wait_for_timeout(600)
            label = "on the tablet at " + pg.evaluate(NOW)[:9]
            demo(pg, False)
            pg.click("[data-act=wkho][data-row='1']")
            settle(pg)
            tablet(pg)
        else:
            review(pg)
            demo(pg, False)
            if how == "popover":
                pg.click("#sp-wkdiary [data-wk='w2:0']")
                pg.wait_for_timeout(700)
                pg.locator("#sp-wkdetail [data-act=wkans][data-q=w2]", has_text=LOOK).click()
            else:
                pg.click("#sp-wkqbtn")
                pg.wait_for_timeout(600)
                pg.click("#sp-wkqlist [data-act=wkqopen][data-q=w2]")
                pg.wait_for_timeout(600)
                pg.locator("#sp-wkqlist [data-act=wkans][data-q=w2]", has_text=LOOK).click()
            pg.wait_for_timeout(800)
            pg.keyboard.press("Escape")
            pg.wait_for_timeout(500)
            label = "from wave 2's popover" if how == "popover" else "from the list of questions"
        demo(pg, True)
        now = nexts(pg, "Sat 06:00, shift starts", 3)
        check(f"{label}: Next to Sat 06:00 draws the live handover open", [now, pg.evaluate(OPEN, 3)], ["Sat 06:00, shift starts", True])
        now = nexts(pg, "Sat 22:00, shift starts", 2)
        check(f"{label}: on to Sat 22:00, the live handover still open", [now, pg.evaluate(OPEN, 5)], ["Sat 22:00, shift starts", True])
        check(f"{label}: no page error", pg.errs, [])
        pg.context.close()


def by_hand(b):
    print("\n4. The same answer given before sending, the live handover opened by hand")
    pg = fresh(b)
    sheet(pg, "Send someone to look")
    pg.click("[data-act=wkho][data-row='0']")
    settle(pg)
    demo(pg, True)
    now = nexts(pg, "Sat 06:00, shift starts", 4)
    check("More details at Fri 09:00, then Next to Sat 06:00: the live handover is drawn open", [now, pg.evaluate(OPEN, 3)], ["Sat 06:00, shift starts", True])
    now = nexts(pg, "Sat 22:00, shift starts", 2)
    check("on to Sat 22:00, the live handover still open", [now, pg.evaluate(OPEN, 5)], ["Sat 22:00, shift starts", True])
    check("no page error", pg.errs, [])
    pg.context.close()


READ = """() => {const T = s => (e => e ? e.innerText : '')(document.querySelector(s));
  return {now: document.querySelector('#demo .dr-now').textContent, head: T('#sp-trail'), figures: T('#sp-wkline'), plan: T('#sp-wkdiary'), bar: T('#sp-wkcommit'),
    pinned: document.getElementById('sp-wkclock').textContent, html: document.getElementById('sp-wkdiary').innerHTML.replace(/--p:[^%;"]*%/g, '--p:~').replace(/ sp-wkfade/g, ''),
    answered: [...document.querySelectorAll('#sp-wkdiary .sp-wkrow')].filter(r => /Answered: 1 question\\./.test((r.querySelector('.sp-wkhotxt') || {}).textContent || '')).map(r => r.dataset.shift),
    planned: ((document.getElementById('sp-wkline') || {}).innerText || '').match(/[\\d.]+(?= planned on Friday)/g)}}"""
# What the page keeps of when the answer was given, taken out of both sides before they are compared
KEPT = (re.compile(r" ?<span class=\"sp-wkhop\"><span class=\"sp-wkhol\">Answered:</span> <span class=\"sp-wkhov\">1 question\.</span></span>"), re.compile(r" Answered: 1 question\."),
        re.compile(r"[\d.]+(?= planned on Friday)"))


def plain(r):
    out = dict(r)
    for k in ("plan", "html", "figures"):
        for x in KEPT:
            out[k] = x.sub("~" if x is KEPT[2] else "", out[k])
    return {k: out[k] for k in ("now", "head", "figures", "plan", "bar", "pinned", "html")}


def moments(b):
    print("\n5. From Fri 14:00 to Mon 06:00, moment by moment, against the same answer given before sending")
    a = fresh(b)
    to_stop(a, "60")
    review(a)
    tablet(a)
    a.click(".sp-wklive [data-act=wkho]")
    settle(a)
    demo(a, True)
    c = fresh(b)
    sheet(c, "Send someone to look")
    demo(c, True)
    ma = a.evaluate("[...document.querySelectorAll('#sp-wkjump option')].map(o => [o.value, o.textContent]).filter(o => o[0] !== '' && +o[0] >= 14 - 1e-6)")
    mc = c.evaluate("[...document.querySelectorAll('#sp-wkjump option')].map(o => [o.value, o.textContent]).filter(o => o[0] !== '' && +o[0] >= 14 - 1e-6)")
    check("the same moments from Fri 14:00 in both", [len(ma) > 10, ma == mc], [True, True])
    same, kept = [], []
    for v, label in ma:
        for pg in (a, c):
            pg.select_option("#sp-wkjump", v)
            settle(pg)
        ra, rc = a.evaluate(READ), c.evaluate(READ)
        pa, pc = plain(ra), plain(rc)
        diff = [k for k in pa if pa[k] != pc[k]]
        same.append([label, diff])
        kept.append([label, ra["answered"], rc["answered"], ra["planned"], rc["planned"]])
    print(f"      compared at {len(same)} moments, {same[0][0] if same else None} to {same[-1][0] if same else None}")
    check("at every moment the plan, the figures, the head, the bar and the pinned line are the same, character for character, once what the page keeps of when the answer was given is taken out of both",
          [x for x in same if x[1]], [])
    check("what it keeps: after the tablet's answer the Fri 14:00 handover says Answered: 1 question and Friday's plan was 31.1 driver hours; after the sheet's, the Fri 06:00 handover and 32.9",
          [x for x in kept if x[1:] != [["1"], ["0"], ["31.1"], ["32.9"]]], [])
    check("no page error", a.errs + c.errs, [])
    a.context.close()
    c.context.close()


def main():
    if not PAGE.exists():
        sys.exit("Run `python3 build.py` first.")
    with sync_playwright() as p:
        b = p.chromium.launch()
        report(b)
        sat06(b)
        others(b)
        by_hand(b)
        moments(b)
        b.close()
    check("no page errors anywhere", ERRORS, [])
    print(f"\n{sum(results)} of {len(results)} checks passed")
    sys.exit(0 if all(results) else 1)


if __name__ == "__main__":
    main()
