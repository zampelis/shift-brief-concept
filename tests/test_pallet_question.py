#!/usr/bin/env python3
"""Step 35: the question "where does the pallet go?" offers only what is still true, and the driver is heard after an answer.

  python3 tests/test_pallet_question.py [path to a built page]

Run `python3 build.py` first. Needs Playwright with Chromium, like the other test files. The page is opened as a plain file, so
no port is used. Exit code 0 means every check passed.

The path is Saturday 22:04 after sending: the driver finds F-03-12-A full. With the rule as given the plan looks for a place the
scan saw empty; with the rule set to "do not look, ask" the supervisor is asked at once.

The rule as given
  1. 22:04: the driver is sent on to F-03-18-A, nobody is asked; a second report sends the pallet on to F-04-17-A and raises the
     question about F-03. The three screens are, character for character, those of milestones/before-pallet-back.html, and so
     are they after "I have put it there" and after "I could not do this"
  2. a third report: the handheld says to wait and that the supervisor has been asked; the tablet asks whether to send the
     pallet back now, with the one answer "Back to R-22-07-C". F-03-18-A, which the tablet's own note says was taken, is not offered
  3. the job's panel says why the driver waits
  4. "Back to R-22-07-C": the handheld sends the pallet back, the tablet notes that F-04-17-A was taken too and what was answered,
     with the location in capitals; the job's panel says the pallet goes back
  5. left open, the pallet goes back by itself at 22:24
The rule set to ask first
  6. 22:04: the supervisor is asked where the pallet goes, F-03-18-A or back, as before: the three screens are those of the
     milestone
  7. the supervisor sends it to F-03-18-A: the tablet notes "You answered: send it to F-03-18-A.", capitals kept
  8. the driver then reports that one full too: the pallet goes back, the tablet says F-03-18-A was taken too, and the question
     about F-03 is raised. Before, this press did nothing
  9. the driver could not do it after the supervisor's answer: the pallet goes back. Before, this press did nothing
 10. the driver put it there after the supervisor's answer: reported in F-03-18-A, as before
 11. the supervisor says back: the pallet goes back, and the note keeps the capitals
Everywhere
 12. at no moment does an answer on the tablet name a location that the handheld or the tablet says is taken
 13. the same with motion and under reduced motion; no page error
"""
import pathlib, re, sys

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGE = pathlib.Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else ROOT / "dist" / "shift-brief-concept.html"
BEFORE = ROOT / "milestones" / "before-pallet-back.html"
results = []
ERRORS = []
T2204 = 46 + 4 / 60      # Saturday 22:04, in hours from Friday 00:00
BACK_NOTE = "The first of the last 5 moves goes back to R-22-07-C. It waits for the 02:00 scan."


def check(name, got, want=None, contains=None):
    if want is not None:
        ok = got == want
    elif contains is not None:
        ok = got is not None and all(c in got for c in ([contains] if isinstance(contains, str) else contains))
    else:
        ok = bool(got)
    results.append(ok)
    print(("PASS  " if ok else "FAIL  ") + name)
    if not ok:
        print(f"        expected: {want if want is not None else contains!r}")
        print(f"        got:      {got!r}"[:900])
    return ok


STATE = """() => {const L = document.querySelector('.sp-wkrow.sp-wklive'); if (!L) return null; const T = e => e ? e.innerText.replace(/\\s+/g, ' ').trim() : null;
  const tab = L.querySelector('.sp-wktab'), pal = tab && tab.querySelector('[aria-labelledby=sp-wkt-pal]');
  return {hh: T(L.querySelector('.hh')), hhButtons: [...L.querySelectorAll('.hh [data-act=wkhh]')].map(b => b.dataset.hh),
    pal: pal ? {q: T(pal.querySelector('p')), answers: [...pal.querySelectorAll('button[data-act=wkans]')].map(b => [b.dataset.a, T(b)]), all: T(pal)} : null,
    f03: !!(tab && tab.querySelector('[aria-labelledby=sp-wkt-f03]')),
    answers: tab ? [...tab.querySelectorAll('button[data-act=wkans]')].map(b => T(b)) : [],
    notes: tab ? [...tab.querySelectorAll('.sp-wknotes li')].map(T) : []}}"""
SCREENS = """() => {const L = document.querySelector('.sp-wkrow.sp-wklive'); return ['.hh', '.sp-wktab', '.sp-wkphone'].map(s => {const e = L && L.querySelector(s); return e ? e.outerHTML : null})}"""
PANEL = """() => {const d = document.getElementById('sp-wkdetail'); return d && d.open ? d.innerText.replace(/\\s+/g, ' ').trim() : null}"""


def fresh(browser, reduced, page=None):
    ctx = browser.new_context(viewport={"width": 1440, "height": 900}, reduced_motion="reduce" if reduced else "no-preference")
    pg = ctx.new_page()
    pg.on("pageerror", lambda e: ERRORS.append(str(e)))
    pg.on("console", lambda m: ERRORS.append(m.text) if m.type == "error" else None)
    pg.goto((page or PAGE).as_uri())
    pg.wait_for_timeout(300)
    pg.click(".nav button[data-v=shiftplan]")
    pg.wait_for_timeout(600)
    pg.reduced = reduced
    pg.seen = []
    return pg


def pause(pg, slow=1600, quick=700):
    pg.wait_for_timeout(quick if pg.reduced else slow)


def ask_first(pg):
    """On Friday, before sending: the rule for a full location set to "do not look, ask", saved for this plan."""
    pg.click("#sp-wkrange"); pg.wait_for_timeout(400)
    pg.click("#sp-wkr-deadline"); pause(pg)
    pg.evaluate("""() => document.querySelector('.sp-wkrow .pl-task[data-wk="w1:0"]').click()"""); pause(pg, 1200)
    pg.evaluate("() => document.querySelector('#sp-wkdetail .sp-wkprule').click()"); pause(pg)
    pg.select_option("#sp-wkr-reach", "ask"); pause(pg)
    pg.evaluate("() => document.querySelector('#sp-wkrcommit [data-act=wkrsave]').click()"); pause(pg, 1200)
    pg.evaluate("() => document.querySelector('#sp-wkrst [data-act=wkplan]').click()"); pause(pg)


def send(pg):
    pg.evaluate("scrollTo(0, 0)")
    pg.click("#sp-wkcommit [data-act=wksend]")
    pg.wait_for_timeout(400)
    pg.click("#sp-wksend [data-act=wksendgo]")
    pg.wait_for_timeout(900 if pg.reduced else 2200)


def goto(pg, t):
    pg.evaluate("""t => {const s = document.getElementById('sp-wkjump'), o = document.createElement('option');
      o.value = String(t); o.textContent = 'test'; s.appendChild(o); s.value = String(t);
      s.dispatchEvent(new Event('change', {bubbles: true}))}""", t)
    pg.wait_for_timeout(1100 if pg.reduced else 2600)
    pg.evaluate("""() => {const b = document.querySelector('[data-act=wkho][aria-label$="at Sat 22:00"]'); if (b && b.getAttribute('aria-expanded') !== 'true') b.click()}""")
    pause(pg, 1500)


def hh(pg, k):
    pg.evaluate("k => document.querySelector('.sp-wkrow.sp-wklive .hh [data-act=wkhh][data-hh=' + k + ']').click()", k)
    pause(pg, 1500)


def answer(pg, q, a):
    pg.evaluate("([q, a]) => document.querySelector('.sp-wkrow.sp-wklive .sp-wktab [data-act=wkans][data-q=' + q + '][data-a=' + a + ']').click()", [q, a])
    pause(pg, 1500)


def state(pg, label):
    s = pg.evaluate(STATE)
    pg.seen.append((label, s))
    return s


def panel(pg):
    """The words of the panel of the job "Re-slot, last 5 pallets", opened and closed again."""
    find = """() => [...document.querySelectorAll('.sp-wkrow.sp-wklive .pl-task')].find(b => b.innerText.replace(/\\s+/g, ' ').trim().startsWith('Re-slot, last 5'))"""
    pg.evaluate("(" + find + ")().scrollIntoView({block: 'center'})")      # a job's panel closes when its job is out of view
    pause(pg, 900, 500)
    pg.evaluate("(" + find + ")().click()")
    pause(pg, 1300)
    words = pg.evaluate(PANEL)
    pg.evaluate("() => {const c = document.querySelector('#sp-wkdetail [data-act=wkclose]'); if (c) c.click()}")
    pause(pg, 900)
    return words


def taken_offered(pg):
    """Point 12: for every moment looked at, the answers that name a location said to be taken. Must be empty."""
    bad = []
    for label, s in pg.seen:
        said = " ".join([s["hh"] or ""] + s["notes"] + ([s["pal"]["q"]] if s["pal"] else []))
        taken = set(re.findall(r"([A-Z]-\d\d-\d\d-[A-Z]) (?:was|is) taken", said))
        bad += [(label, a) for a in s["answers"] for loc in taken if loc in a]
    return bad


def as_given(b, reduced):
    tag = "reduced motion" if reduced else "with motion"
    print(f"\n== the rule as given, {tag}")
    old = fresh(b, reduced, BEFORE); send(old); goto(old, T2204)
    pg = fresh(b, reduced); send(pg); goto(pg, T2204)
    s = state(pg, "22:04")
    check(f"{tag} 1. 22:04: the driver is sent on to F-03-18-A and nobody is asked about the pallet",
          [("Take pallet 00731 to F-03-18-A" in s["hh"]), s["pal"], s["hhButtons"]], [True, None, ["put", "full", "cant"]])
    check(f"{tag} 1. 22:04: the three screens are those of the build before", pg.evaluate(SCREENS), old.evaluate(SCREENS))
    hh(pg, "full"); hh(old, "full")
    s = state(pg, "second report")
    check(f"{tag} 1. a second report sends the pallet on to F-04-17-A and raises the question about F-03",
          [("Take pallet 00731 to F-04-17-A" in s["hh"]), s["pal"], s["f03"]], [True, None, True])
    check(f"{tag} 1. after the second report the three screens are those of the build before", pg.evaluate(SCREENS), old.evaluate(SCREENS))
    hh(pg, "full")
    s = state(pg, "third report")
    check(f"{tag} 2. a third report: the handheld says to wait and that the supervisor has been asked",
          s["hh"], contains=["F-04-17-A is taken. Wait here with the pallet.", "Your supervisor has been asked.", "No answer by 22:24: take it back to R-22-07-C."])
    check(f"{tag} 2. the handheld has no button while it waits", s["hhButtons"], [])
    check(f"{tag} 2. the tablet asks whether to send the pallet back now", s["pal"] and s["pal"]["q"],
          "F-04-17-A is taken, and the scan saw no other place empty nearby. Send the pallet back now?")
    check(f"{tag} 2. its one answer is Back to R-22-07-C", s["pal"] and s["pal"]["answers"], [["back", "Back to R-22-07-C"]])
    check(f"{tag} 2. F-03-18-A is not named in that question, and the note above it says it was taken",
          [("F-03-18-A" in s["pal"]["all"]) if s["pal"] else None, any("F-03-18-A was taken too" in n for n in s["notes"])], [False, True])
    check(f"{tag} 3. the job's panel says why the driver waits", panel(pg),
          contains="F-04-17-A was full as well, and the scan saw no other place empty nearby. The supervisor is asked, and the driver waits with the pallet.")
    answer(pg, "pal", "back")
    s = state(pg, "third report, then back")
    check(f"{tag} 4. Back to R-22-07-C: the handheld sends the pallet back", s["hh"], contains=["Take this pallet back to R-22-07-C", "The move waits for the 02:00 scan."])
    check(f"{tag} 4. the tablet notes that F-04-17-A was taken too and that the pallet goes back", s["notes"], contains="22:04 F-04-17-A was taken too. " + BACK_NOTE)
    check(f"{tag} 4. the tablet notes the answer with the location in capitals", s["notes"], contains="22:04 You answered: back to R-22-07-C.")
    check(f"{tag} 4. the question is gone from the tablet", s["pal"] is None, True)
    check(f"{tag} 4. the job's panel says the pallet goes back", panel(pg), contains="F-04-17-A was full as well, so the pallet goes back to R-22-07-C and waits for the 02:00 scan.")
    check(f"{tag} 12. no answer names a location said to be taken", taken_offered(pg), [])
    old.context.close(); pg.context.close()

    # the two other buttons after the first report, against the build before
    for k, word in (("put", "I have put it there"), ("cant", "I could not do this")):
        old = fresh(b, reduced, BEFORE); send(old); goto(old, T2204); hh(old, k)
        pg = fresh(b, reduced); send(pg); goto(pg, T2204); hh(pg, k)
        check(f"{tag} 1. after \"{word}\" the three screens are those of the build before", pg.evaluate(SCREENS), old.evaluate(SCREENS))
        old.context.close(); pg.context.close()

    # left open
    pg = fresh(b, reduced); send(pg); goto(pg, T2204); hh(pg, "full"); hh(pg, "full"); goto(pg, 46.41)
    s = state(pg, "third report, 22:24 and no answer")
    check(f"{tag} 5. left open, at 22:24 the handheld sends the pallet back", s["hh"], contains="Take this pallet back to R-22-07-C")
    check(f"{tag} 5. the tablet says that nobody answered", s["notes"], contains="22:24 No answer by 22:24: the driver takes it back to R-22-07-C and the move waits for the scan.")
    check(f"{tag} 12. no answer names a location said to be taken, left open", taken_offered(pg), [])
    pg.context.close()


def asked_first(b, reduced):
    tag = "reduced motion" if reduced else "with motion"
    print(f"\n== the rule set to ask first, {tag}")
    old = fresh(b, reduced, BEFORE); ask_first(old); send(old); goto(old, T2204)
    pg = fresh(b, reduced); ask_first(pg); send(pg); goto(pg, T2204)
    s = state(pg, "asked, 22:04")
    check(f"{tag} 6. 22:04: the supervisor is asked where the pallet goes, F-03-18-A or back",
          [s["pal"] and s["pal"]["q"], s["pal"] and s["pal"]["answers"]],
          ["F-03-12-A is taken. Where does the pallet go?", [["alt", "Send it to F-03-18-A"], ["back", "Back to R-22-07-C"]]])
    check(f"{tag} 6. the handheld says the supervisor is choosing", s["hh"], contains=["F-03-12-A is taken. Wait here with the pallet.", "Your supervisor is choosing."])
    check(f"{tag} 6. the three screens are those of the build before", pg.evaluate(SCREENS), old.evaluate(SCREENS))
    old.context.close()
    answer(pg, "pal", "alt")
    s = state(pg, "asked, then F-03-18-A")
    check(f"{tag} 7. the supervisor sends it to F-03-18-A: the handheld says so", s["hh"], contains="Take pallet 00731 to F-03-18-A")
    check(f"{tag} 7. the tablet notes the answer with the location in capitals", s["notes"], contains="22:04 You answered: send it to F-03-18-A.")
    hh(pg, "full")
    s = state(pg, "asked, F-03-18-A, full too")
    check(f"{tag} 8. the driver reports that one full too: the pallet goes back", s["hh"], contains="Take this pallet back to R-22-07-C")
    check(f"{tag} 8. the tablet says F-03-18-A was taken too", s["notes"], contains="22:04 F-03-18-A was taken too. " + BACK_NOTE)
    check(f"{tag} 8. the question about F-03 is raised, and no pallet question is left", [s["f03"], s["pal"]], [True, None])
    check(f"{tag} 8. the job's panel says the pallet goes back", panel(pg), contains="F-03-18-A was full as well, so the pallet goes back to R-22-07-C and waits for the 02:00 scan.")
    check(f"{tag} 12. no answer names a location said to be taken, asked first", taken_offered(pg), [])
    pg.context.close()

    pg = fresh(b, reduced); ask_first(pg); send(pg); goto(pg, T2204); answer(pg, "pal", "alt"); hh(pg, "cant")
    s = state(pg, "asked, F-03-18-A, could not")
    check(f"{tag} 9. could not, after the supervisor's answer: the pallet goes back", s["hh"], contains="Take this pallet back to R-22-07-C")
    check(f"{tag} 9. the tablet notes it, without saying the place was taken", [("22:04 " + BACK_NOTE) in s["notes"], any("F-03-18-A was taken" in n for n in s["notes"])], [True, False])
    pg.context.close()

    pg = fresh(b, reduced); ask_first(pg); send(pg); goto(pg, T2204); answer(pg, "pal", "alt"); hh(pg, "put")
    s = state(pg, "asked, F-03-18-A, put")
    check(f"{tag} 10. put there, after the supervisor's answer: reported in F-03-18-A", s["hh"], contains="Reported: pallet 00731 in F-03-18-A")
    pg.context.close()

    pg = fresh(b, reduced); ask_first(pg); send(pg); goto(pg, T2204); answer(pg, "pal", "back")
    s = state(pg, "asked, back")
    check(f"{tag} 11. the supervisor says back: the pallet goes back, and the note keeps the capitals",
          [("Take this pallet back to R-22-07-C" in s["hh"]), ("22:04 You answered: back to R-22-07-C." in s["notes"]), ("22:04 " + BACK_NOTE) in s["notes"]], [True, True, True])
    check(f"{tag} 12. no answer names a location said to be taken, asked and back", taken_offered(pg), [])
    pg.context.close()


with sync_playwright() as p:
    b = p.chromium.launch()
    for reduced in (True, False):
        as_given(b, reduced)
        asked_first(b, reduced)
    b.close()
check("13. no page error", ERRORS, [])
print(f"\n{sum(results)} of {len(results)} checks passed")
sys.exit(0 if all(results) else 1)
