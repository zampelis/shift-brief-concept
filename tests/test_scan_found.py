#!/usr/bin/env python3
"""Step 34: what a scan found, said the same way on its line and in the hours.

  python3 tests/test_scan_found.py [path to a built page]

Run `python3 build.py` first. Needs Playwright with Chromium, like the other test files. The page is opened as a plain file, so
no port is used. Exit code 0 means every check passed.

The path is the weekend with the rescan asked for, "By the hour" on, sent, then the hours after Friday's two scans.

  1. before the results hour the band reads its results time, and the line has no result yet
  2. Sat 01:00: the forward scan saw all 48 moves of wave 1 and one of them has no booking in the WMS. Its line says so in amber,
     "Wave 1 seen, 48 of 48: 1 to book", with the ticks of one location amber, and its spoken label says the same
  3. the band in the hours says the same in a few words, "Results in. 1 to book.", and the rescan's "Results in. 69 to check."
  4. at five times across the weekend, every scan's band after its results is amber exactly when its line's mark is amber, and its
     words are the count on its line
  5. a press on a band opens the scan's popover; the line above the hours is marked as open; a second press closes it
  6. the popover says what was found and what happens next: the booking on the next shift's list, the job that takes what the
     rescan did not clear
  7. with one scan's popover open a press on the other scan's band moves it there; a press elsewhere closes it
  8. once the next shift has booked the move, the popover says when
  9. before sending a band takes no press
 10. the same with motion and under reduced motion; no page error
 11. played at 15 min a second from Sat 00:40 and paused after Sat 01:10: the hour grid is what a jump to that minute draws,
     character for character, and the two lines say what they say after a jump
"""
import pathlib, sys

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGE = pathlib.Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else ROOT / "dist" / "shift-brief-concept.html"
results = []
ERRORS = []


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
        print(f"        got:      {got!r}")
    return ok


YES = """() => {document.querySelector('#sp-wkdiary [data-wk^="back:"]').click();
  document.querySelector('#sp-wkdetail [data-act=wkans][data-q=clear][data-a=yes]').click();
  document.querySelector('#sp-wkdetail [data-act=wkclose]').click()}"""
BAND = """k => {const e = document.querySelector('.sp-wkhgrid [data-scan="' + k + '"]'); if (!e) return null; const cs = getComputedStyle(e), r = e.getBoundingClientRect();
  return {look: e.dataset.wkal || null, words: e.dataset.wkalw === undefined ? null : e.dataset.wkalw, press: cs.pointerEvents, cursor: cs.cursor,
    box: [r.x, r.y, r.width, r.height], cut: e.scrollHeight > e.clientHeight + 1}}"""
LINE = """k => {const e = document.querySelector('#sp-wkdiary [data-wk="' + k + '"]'); if (!e) return null; const m = e.querySelector('.sp-wkscanw:not([hidden]) .mark');
  return {words: m ? m.textContent.trim() : null, amber: !!(m && m.classList.contains('m-new')), label: e.getAttribute('aria-label'), amberTicks: e.querySelectorAll('.sp-wktx line').length,
    ticks: e.querySelectorAll('.sp-wktc line').length, open: e.classList.contains('sp-wkchosen') && e.getAttribute('aria-expanded') === 'true'}}"""
POP = """() => {const d = document.getElementById('sp-wkdetail'); if (!d || !d.open || d.classList.contains('sp-wkclosing')) return null;
  const dl = {}; d.querySelectorAll('dl.sp-wkdl dt').forEach(t => {dl[t.textContent.trim()] = t.nextElementSibling ? t.nextElementSibling.textContent.replace(/\\s+/g, ' ').trim() : ''});
  const h = d.querySelector('#sp-wkdh'); return {title: h ? h.textContent.trim() : '', dl}}"""
# Every scan's band in the hours that has its results, beside its line: [key, the band's look, the band's words, the line's mark is amber, the line's words]
PAIRS = """() => [...document.querySelectorAll('.sp-wkhgrid .sp-wkhscan[data-scan]')].filter(e => e.dataset.wkal === 'in' || e.dataset.wkal === 'find').map(e => {
  const l = document.querySelector('#sp-wkdiary [data-wk="' + e.dataset.scan + '"]'), m = l && l.querySelector('.sp-wkscanw:not([hidden]) .mark, .sp-wkscanw:not([hidden]) .sp-wkfound');
  return [e.dataset.scan, e.dataset.wkal, e.dataset.wkalw, !!(m && m.classList.contains('m-new')), m ? m.textContent.trim() : null]})"""


def fresh(browser, reduced, rescan=True):
    ctx = browser.new_context(viewport={"width": 1440, "height": 900}, reduced_motion="reduce" if reduced else "no-preference")
    pg = ctx.new_page()
    pg.on("pageerror", lambda e: ERRORS.append(str(e)))
    pg.on("console", lambda m: ERRORS.append(m.text) if m.type == "error" else None)
    pg.goto(PAGE.as_uri())
    pg.wait_for_timeout(300)
    pg.click(".nav button[data-v=shiftplan]")
    pg.wait_for_timeout(600)
    pg.reduced = reduced
    if rescan:
        pg.evaluate(YES)
        pg.wait_for_timeout(500)
    pg.evaluate("scrollTo(0, 0)")
    pg.click("#sp-wkhours")
    pg.wait_for_timeout(600 if reduced else 2400)
    return pg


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


def press(pg, key, dy=0):
    b = pg.evaluate(BAND, key)["box"]
    pg.mouse.move(b[0] + b[2] / 2, b[1] + b[3] / 2 + dy)
    pg.wait_for_timeout(120)
    pg.mouse.click(b[0] + b[2] / 2, b[1] + b[3] / 2 + dy)
    pg.wait_for_timeout(700 if pg.reduced else 1200)


def expect_words(pair):
    """The count a band must say, from the words of its line."""
    import re
    w = pair[4] or ""
    m = re.search(r"\d+ to (?:check|correct|book)", w)
    n = re.search(r"seen, (\d+ of \d+)", w)
    return "Results in. " + (m.group(0) if m else n.group(1) + " seen" if n else w) + "."


def weekend(b, reduced):
    tag = "reduced motion" if reduced else "with motion"
    print(f"\n== the weekend with the rescan, {tag}")
    pg = fresh(b, reduced)
    check(f"{tag} 9. before sending a scan's band in the hours takes no press",
          [pg.evaluate("[...document.querySelectorAll('.sp-wkhgrid .sp-wkhscan')].map(e => getComputedStyle(e).pointerEvents)")], [["none"] * pg.evaluate("document.querySelectorAll('.sp-wkhgrid .sp-wkhscan').length")])
    send(pg)
    goto(pg, 24.5)
    f, k = pg.evaluate(BAND, "scan:0:fwd"), pg.evaluate(LINE, "scan:0:fwd")
    check(f"{tag} 1. Sat 00:30: the forward scan's band reads its results time, and its line has no result yet",
          [f and f["look"], f and f["words"], k and k["words"], k and k["amberTicks"]], ["done", "Results at 01:00", None, 0])
    goto(pg, 25)
    k = pg.evaluate(LINE, "scan:0:fwd")
    check(f"{tag} 2. Sat 01:00: the forward scan's line says what it found in amber, with one location's ticks amber",
          [k["words"], k["amber"], k["amberTicks"], k["ticks"]], ["Wave 1 seen, 48 of 48: 1 to book", True, 2, 124])
    check(f"{tag} 2. its spoken label says the same", k["label"], contains="Results in at Sat 01:00: wave 1 seen, 48 of 48: 1 to book.")
    r = pg.evaluate(LINE, "scan:0:back")
    check(f"{tag} 2. the rescan's line is as it was", [r["words"], r["amber"], r["amberTicks"]], ["Cleared 41, not 44: 69 to check", True, 69])
    f, bk = pg.evaluate(BAND, "scan:0:fwd"), pg.evaluate(BAND, "scan:0:back")
    check(f"{tag} 3. the bands in the hours say the same in a few words, in amber, and nothing of them is cut off",
          [[f["look"], f["words"], f["cut"]], [bk["look"], bk["words"], bk["cut"]]], [["find", "Results in. 1 to book.", False], ["find", "Results in. 69 to check.", False]])
    check(f"{tag} 5. a sent band can be pressed", [f["press"], f["cursor"], bk["press"], bk["cursor"]], ["auto", "pointer", "auto", "pointer"])
    goto(pg, 26.25)
    press(pg, "scan:0:fwd")
    p = pg.evaluate(POP)
    check(f"{tag} 5. Sat 02:15: a press on the forward scan's band opens its popover, and its line is marked as open",
          [p and p["title"], pg.evaluate(LINE, "scan:0:fwd")["open"]], ["Robot scan, forward pick first", True])
    check(f"{tag} 6. it says what the scan found", p and p["dl"].get("What it found"), "62 destinations scanned, 23:00 to 00:00. 1 move without a booking, at F-02-07-B.")
    check(f"{tag} 6. and what happens next", p and p["dl"].get("What happens next"), "Booking it is on the Sat 06:00 list as desk work. It takes no driver and asks nobody.")
    press(pg, "scan:0:fwd")
    check(f"{tag} 5. a second press closes it", [pg.evaluate(POP), pg.evaluate(LINE, "scan:0:fwd")["open"]], [None, False])
    press(pg, "scan:0:back")
    p = pg.evaluate(POP)
    check(f"{tag} 6. the rescan's band: its popover says where the locations it did not clear go",
          [p and p["title"], p and p["dl"].get("What it found"), p and p["dl"].get("What happens next")],
          ["Robot scan, then the 110 disputed", "110 locations scanned, 00:00 to 01:00.", 'The 69 still to check are the job "Check what is still disputed", on the Sat 06:00 shift.'])
    press(pg, "scan:0:fwd")
    p = pg.evaluate(POP)
    check(f"{tag} 7. with it open, a press on the other scan's band moves the popover there", p and p["title"], "Robot scan, forward pick first")
    pg.mouse.click(300, 700)
    pg.wait_for_timeout(700 if reduced else 1200)
    check(f"{tag} 7. a press elsewhere closes it", pg.evaluate(POP) is None, True)
    # 4. The band and the line never disagree, at five times across the weekend
    bad, seen = [], 0
    for t in (25, 28, 52.5, 54, 77.5):
        goto(pg, t)
        for pair in pg.evaluate(PAIRS):
            seen += 1
            if (pair[1] == "find") != pair[3] or pair[2] != expect_words(pair):
                bad.append([t] + pair)
    check(f"{tag} 4. at five times every band with results is amber exactly when its line is, and says its line's count ({seen} bands looked at)", [seen > 4, bad], [True, []])
    # 8. After the next shift has booked the move
    goto(pg, 39)
    k = pg.evaluate(LINE, "scan:0:fwd")
    if k:
        pg.evaluate("""() => {const e = document.querySelector('#sp-wkdiary [data-wk="scan:0:fwd"]'); e.scrollIntoView({block: 'center'}); e.click()}""")
        pg.wait_for_timeout(900 if reduced else 1600)
        p = pg.evaluate(POP)
        check(f"{tag} 8. Sat 15:00: the forward scan's popover says the move was booked, and when", p and p["dl"].get("What happens next"), "It was booked in the WMS on the Sat 06:00 shift.")
    else:
        check(f"{tag} 8. Sat 15:00: Friday's scan line is on the page", False, True)
    pg.context.close()


def plain(b):
    print("\n== the weekend as it opens, no rescan asked for")
    pg = fresh(b, True, rescan=False)
    send(pg)
    bad, seen, said = [], 0, []
    for t in (25, 28, 52.5, 54, 77.5):
        goto(pg, t)
        for pair in pg.evaluate(PAIRS):
            seen += 1
            said.append(pair[2])
            if (pair[1] == "find") != pair[3] or pair[2] != expect_words(pair):
                bad.append([t] + pair)
    print(f"      bands said: {sorted(set(said))}")
    check(f"4. without the rescan the same holds ({seen} bands looked at)", [seen >= 4, bad], [True, []])
    check("4. no band says the old words", [w for w in said if "Something to check" in w], [])
    pg.context.close()


SLIDE = "(m) => {const s = document.getElementById('sp-wkslide'); s.focus(); s.value = m; s.dispatchEvent(new Event('input', {bubbles: true})); s.dispatchEvent(new Event('change', {bubbles: true}))}"
SPEED = "v => {const s = document.getElementById('sp-wkspeed'); s.value = v; s.dispatchEvent(new Event('change', {bubbles: true}))}"


def played(b):
    print("\n== played across the results hour")
    pg = fresh(b, True)
    send(pg)
    pg.evaluate(SLIDE, 24 * 60 + 40)
    pg.wait_for_timeout(900)
    pg.evaluate(SPEED, "15")
    at = pg.evaluate("""async () => {const P = () => (document.activeElement || document.body).dispatchEvent(new KeyboardEvent('keydown', {key: 'p', bubbles: true})),
      min = () => +document.getElementById('sp-wkslide').value; P();
      return await new Promise(r => {const f = () => {if (min() >= 25 * 60 + 10) {P(); r(min()); return} requestAnimationFrame(f)}; f(); setTimeout(() => r(min()), 20000)})}""")
    pg.wait_for_timeout(900)
    a = pg.evaluate("document.querySelector('.sp-wkhgrid').outerHTML")
    la = [pg.evaluate(LINE, "scan:0:fwd"), pg.evaluate(LINE, "scan:0:back")]
    ba = [pg.evaluate(BAND, "scan:0:fwd"), pg.evaluate(BAND, "scan:0:back")]
    pg.evaluate(SLIDE, 9 * 60)
    pg.wait_for_timeout(900)
    pg.evaluate(SLIDE, at)
    pg.wait_for_timeout(2600)
    j = pg.evaluate("document.querySelector('.sp-wkhgrid').outerHTML")
    lj = [pg.evaluate(LINE, "scan:0:fwd"), pg.evaluate(LINE, "scan:0:back")]
    print(f"      paused at minute {at}")
    check("11. played at 15 min a second and paused after Sat 01:10: the bands say what the scans found",
          [at >= 25 * 60 + 10, [x and [x["look"], x["words"]] for x in ba]], [True, [["find", "Results in. 1 to book."], ["find", "Results in. 69 to check."]]])
    check("11. the hour grid is what a jump to that minute draws, character for character", a == j, True)
    check("11. the two lines say what they say after a jump", [[x and [x["words"], x["amber"], x["amberTicks"]] for x in la], la == lj],
          [[["Wave 1 seen, 48 of 48: 1 to book", True, 2], ["Cleared 41, not 44: 69 to check", True, 69]], True])
    pg.context.close()


with sync_playwright() as p:
    b = p.chromium.launch()
    weekend(b, True)
    weekend(b, False)
    plain(b)
    played(b)
    b.close()
check("10. no page error", ERRORS, [])
print(f"\n{sum(results)} of {len(results)} checks passed")
sys.exit(0 if all(results) else 1)
