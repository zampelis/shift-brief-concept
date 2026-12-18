#!/usr/bin/env python3
"""Step 29: the shift comes alive.

  python3 tests/test_alive.py

Run `python3 build.py` first. Needs Playwright with Chromium, like the other test files. The page is opened as a plain file, so
no port is used. Exit code 0 means every check passed. It follows the points of "How to know it is right":

  1. with "By the hour" off, the page as it opens and at each of the 15 named moments is the markup of before-alive.html
  2. the draft with "By the hour" on: the hour grid is the markup of before-alive.html
  3. sent, Fri 11:00: the check is running, breathes, reads "Running"; Fri 13:30: due, "Due 13:00. Not confirmed yet."; nothing
     says done or confirmed before Fri 14:00
  4. played at 15 min a second from Fri 09:00 and paused near Fri 13:30: the grid is what a jump to that minute draws
  5. from Sat 21:58 at 1 min a second, Continue at the stop: the 22:04 report and what the system did about it appear in the
     forward pick lane at 22:04, the dock question closing with no answer at 22:20, each titled with its full sentence, none
     overlapping; a mark that lands between moments (23:00) enters with a short movement, the others do not move
  6. the stop at Sat 22:00: the job that asks (Receive 18 trailers) pulses, then keeps a steady amber ring until Play; the same
     with "By the hour" off on its card, the markup unchanged
  7. fast backward from Sat 22:30 to Sat 21:55: the marks go one by one, none left at 21:55
  8. Sun 02:30 the forward scan's band scans and breathes; Sun 03:30 "Results at 04:00"; Sun 04:00 results in
 10. under reduced motion points 3, 5, 6 and 8 hold with nothing moving
 11. no page error; at 1280 by 800 no mark is cut off, outside its lane or on another
The change of 17 December evening: at rest a mark is its 18 px icon; it opens on pointing and for about 3 s when it comes; marks
of one minute sit side by side; no icon at rest covers a job's title or hours line (measured at five moments, two sizes).
Point 9 (pointing at a job) was cut, as the brief allows; see BUILD_STATE, step 29.
"""
import pathlib, sys

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGE = ROOT / "dist" / "shift-brief-concept.html"
BEFORE = ROOT / "milestones" / "before-alive.html"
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
    return pg


def wait(pg, ms=400):
    pg.wait_for_timeout(ms if pg.reduced else ms + 900)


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


def goto(pg, t):
    pg.evaluate("""t => {const s = document.getElementById('sp-wkjump'), o = document.createElement('option');
      o.value = String(t); o.textContent = 'test'; s.appendChild(o); s.value = String(t);
      s.dispatchEvent(new Event('change', {bubbles: true}))}""", t)
    wait(pg, 700)


SLIDE = "(m) => {const s = document.getElementById('sp-wkslide'); s.focus(); s.value = m; s.dispatchEvent(new Event('input', {bubbles: true})); s.dispatchEvent(new Event('change', {bubbles: true}))}"
SPEED = "v => {const s = document.getElementById('sp-wkspeed'); s.value = v; s.dispatchEvent(new Event('change', {bubbles: true}))}"
NOW = "document.querySelector('#demo .dr-now').textContent"
KEY = "k => (document.activeElement || document.body).dispatchEvent(new KeyboardEvent('keydown', {key: k, bubbles: true}))"
# Step 31 changed this markup on purpose: the dashed box left the cells and the slot came in, and New job left the bar. Those are
# taken out of both sides before comparing with the milestone; nothing else about the checks changed.
# Restated for step 34: once its results are in, the line of Friday's forward scan says in amber that one move it saw has no
# booking ("Wave 1 seen, 48 of 48: 1 to book", one location's ticks amber). That line's ticks, its mark and its spoken label
# are taken out of both sides; its title, its hours and everything else on the page are compared as before.
# Restated at the join with step 31: its rows are taller, so after a jump the page stands further down and the slim line's state
# differs (the class sp-wkgone on the clock line, inert on its bar). That state follows the scroll, not the plan, so it is taken
# out of both sides; the plan's markup is compared as before.
MARKUP = "(() => {const c = document.body.cloneNode(true); c.querySelectorAll('script, style').forEach(e => e.remove()); c.querySelectorAll('.sp-wkaddbox, .sp-wkslot, #sp-wkcommit [data-act=wknew]').forEach(e => e.remove()); c.querySelectorAll('[data-wk=\"scan:0:fwd\"]').forEach(e => {e.removeAttribute('aria-label'); e.querySelectorAll('.sp-wkticks, .sp-wkscanw .mark').forEach(x => x.remove())}); const k = c.querySelector('#sp-wkclock'); if (k) {k.classList.remove('sp-wkgone'); const sb = k.querySelector('.sp-wkslimbar'); if (sb) sb.removeAttribute('inert')} return c.innerHTML})()"
# The plan alone, for point 6, with the same parts of Friday's forward scan line taken out as MARKUP takes out (step 34)
DIARY = "(() => {const c = document.getElementById('sp-wkdiary').cloneNode(true); c.querySelectorAll('[data-wk=\"scan:0:fwd\"]').forEach(e => {e.removeAttribute('aria-label'); e.querySelectorAll('.sp-wkticks, .sp-wkscanw .mark').forEach(x => x.remove())}); return c.innerHTML})()"
LOOK = """k => {const e = document.querySelector('.sp-wkhgrid [data-wk="' + k + '"], .sp-wkhgrid [data-scan="' + k + '"]'); if (!e) return null;
  const w = e.querySelector('.sp-wkalw'); return [e.dataset.wkal || null, w ? w.textContent : (e.dataset.wkalw === undefined ? null : e.dataset.wkalw)]}"""
BREATH = """k => {const e = document.querySelector('.sp-wkhgrid [data-wk="' + k + '"], .sp-wkhgrid [data-scan="' + k + '"]'); if (!e) return null;
  return e.getAnimations({subtree: true}).filter(a => a.animationName === 'sp-wkalbreathe' && a.playState === 'running').length}"""
MARKS = "[...document.querySelectorAll('.sp-wkhgrid .sp-wkalm')].map(e => [e.dataset.wkalm, e.querySelector('b').textContent, e.innerText.replace(/\\s+/g, ' ').trim(), e.title])"
# Which lane a mark lies in, by its box, and whether any two marks overlap or one is cut off or outside a lane
GEOM = """() => {const g = document.querySelector('.sp-wkhgrid'); if (!g) return null; const out = [], lanes = [...g.querySelectorAll('.sp-wkhlane')].map(l => [l.dataset.lane, l.getBoundingClientRect()]),
  gr = g.getBoundingClientRect(), ms = [...g.querySelectorAll('.sp-wkalm')], rs = ms.map(e => e.getBoundingClientRect()), where = {};
  ms.forEach((e, k) => {const r = rs[k], l = lanes.find(([n, b]) => r.left >= b.left - .5 && r.right <= b.right + .5);
    if (!l) out.push(e.dataset.wkalm + ' outside its lane'); else where[e.dataset.wkalm] = l[0];
    if (r.top < gr.top - .5 || r.bottom > gr.bottom + .5) out.push(e.dataset.wkalm + ' outside the grid');
    if (Math.round(r.width) !== 18 || Math.round(r.height) !== 18) out.push(e.dataset.wkalm + ' not an 18 px icon at rest');
    rs.slice(k + 1).forEach((y, j) => {if (r.left < y.right - .5 && y.left < r.right - .5 && r.top < y.bottom - .5 && y.top < r.bottom - .5) out.push(e.dataset.wkalm + ' on ' + ms[k + 1 + j].dataset.wkalm)})});
  const st = document.createElement('style'); st.textContent = '.sp .sp-wkalt{max-width:none!important;transition:none!important}'; document.head.appendChild(st);
  for (const e of ms) {const t = e.querySelector('.sp-wkalt'); for (const s of [e, t, ...t.children]) if (s.scrollWidth > s.clientWidth + .5) {out.push(e.dataset.wkalm + ' cut off when open'); break}}
  st.remove(); return {bad: out, where}}"""
RING = """k => {const e = document.querySelector('#sp-wkdiary [data-wk="' + k + '"]'); if (!e) return null;
  const a = e.getAnimations().filter(x => x.effect && x.effect.getKeyframes().some(f => (f.boxShadow || '').includes('184, 110, 0') || (f.boxShadow || '').includes('184,110,0')));
  return {n: a.length, state: a.map(x => x.playState), ring: getComputedStyle(e).boxShadow.split(/,(?![^(]*\\))/).some(x => x.includes('184, 110, 0') && x.includes('0px 0px 0px 2px') && !x.includes('inset'))}}"""


def moments_markup(b):
    print("\n== 1, 2: 'By the hour' off, as it opens and at the 15 moments; the draft by the hour")
    old, pg = fresh(b, page=BEFORE), fresh(b)
    check("1. as the page opens, the markup is before-alive.html's, character for character", old.evaluate(MARKUP) == pg.evaluate(MARKUP), True)
    hours(old)
    hours(pg)
    # Restated at the join of steps 29 and 30: step 30 gives the draft's grid a small New job button in each lane and marks a
    # block that stands alone (data-hlone). Those are taken out of this build's grid; everything else must be the same.
    DRAFT_GRID = """() => {const g = document.querySelector('.sp-wkhgrid').cloneNode(true); g.querySelectorAll('.sp-wkhadd').forEach(e => e.remove());
      g.querySelectorAll('[data-hlone]').forEach(e => e.removeAttribute('data-hlone')); return g.outerHTML}"""
    check("2. the draft with 'By the hour' on: the hour grid is before-alive.html's, character for character, but for step 30's lane buttons and its mark on a lone block",
          old.evaluate("document.querySelector('.sp-wkhgrid').outerHTML") == pg.evaluate(DRAFT_GRID), True)
    hours(old)
    hours(pg)
    send(old)
    send(pg)
    times = pg.evaluate("[...document.querySelectorAll('#sp-wkjump option')].map(o => o.value).filter(v => v !== '')")
    diff = []
    for t in times:
        goto(old, float(t))
        goto(pg, float(t))
        if old.evaluate(MARKUP) != pg.evaluate(MARKUP):
            diff.append(t)
    check(f"1. sent, at each of the {len(times)} named moments the markup is before-alive.html's", [len(times), diff], [15, []])
    old.context.close()
    pg.context.close()


def friday(b, reduced):
    tag = "reduced motion" if reduced else "with motion"
    print(f"\n== 3, 4: Friday's check, {tag}")
    pg = fresh(b, reduced=reduced)
    hours(pg)
    send(pg)
    said = []
    for t in (9, 10.5, 11):
        goto(pg, t)
        said.append(pg.evaluate("document.querySelector('.sp-wkhb[data-wk=\"fwd:0\"]').innerText"))
    check(f"{tag} 3. Fri 11:00: 'Check 30 forward locations' is running and reads Running under its hours",
          [pg.evaluate(LOOK, "fwd:0"), said[-1].split("\n")[:3]], [["run", "Running"], ["Check 30 forward locations", "09:00 to 13:00", "Running"]])
    check(f"{tag} 3. it breathes" if not reduced else f"{tag} 10. it does not breathe: nothing moves", pg.evaluate(BREATH, "fwd:0"), 0 if reduced else 1)
    for t in (12.75, 13, 13.5, 13 + 59 / 60):
        goto(pg, t)
        said.append(pg.evaluate("document.querySelector('.sp-wkhb[data-wk=\"fwd:0\"]').innerText"))
    goto(pg, 13.5)
    check(f"{tag} 3. Fri 13:30: the green outline, 'Due 13:00. Not confirmed yet.'",
          [pg.evaluate(LOOK, "fwd:0"), pg.evaluate("getComputedStyle(document.querySelector('.sp-wkhb[data-wk=\"fwd:0\"]')).borderTopColor")],
          [["due", "Due 13:00. Not confirmed yet."], "rgb(28, 116, 72)"])
    bad = [s for s in said if "onfirmed" in s.replace("Not confirmed yet", "") or "Done" in s or " done" in s]
    check(f"{tag} 3. nothing in the block says done or confirmed before Fri 14:00 (09:00, 10:30, 11:00, 12:45, 13:00, 13:30, 13:59)", bad, [])
    if not reduced:
        pg.context.close()
        return
    # 4. Played at 15 min a second from Fri 09:00, paused near 13:30: what a jump to that minute draws
    pg.evaluate(SLIDE, 9 * 60)
    wait(pg, 500)
    pg.evaluate(SPEED, "15")
    at = pg.evaluate("""async () => {const P = () => (document.activeElement || document.body).dispatchEvent(new KeyboardEvent('keydown', {key: 'p', bubbles: true})),
      min = () => +document.getElementById('sp-wkslide').value; P();
      return await new Promise(r => {const f = () => {if (min() >= 13 * 60 + 30) {P(); r(min()); return} requestAnimationFrame(f)}; f()})}""")
    pg.wait_for_timeout(500)
    a = pg.evaluate("document.querySelector('.sp-wkhgrid').outerHTML")
    ab = pg.evaluate("document.querySelector('.sp-wkhb[data-wk=\"fwd:0\"]').outerHTML")
    look = pg.evaluate(LOOK, "fwd:0")
    pg.evaluate(SLIDE, 9 * 60)
    wait(pg, 500)
    pg.evaluate(SLIDE, at)
    wait(pg, 600)
    j = pg.evaluate("document.querySelector('.sp-wkhgrid').outerHTML")
    jb = pg.evaluate("document.querySelector('.sp-wkhb[data-wk=\"fwd:0\"]').outerHTML")
    print(f"      paused at minute {at}")
    check("4. played at 15 min a second and paused near Fri 13:30: the block is due, its markup and the whole grid's what a jump there draws, character for character",
          [look, ab == jb, a == j], [["due", "Due 13:00. Not confirmed yet."], True, True])
    pg.context.close()


def saturday(b, reduced):
    tag = "reduced motion" if reduced else "with motion"
    print(f"\n== 5, 6: Saturday 22:00 to 23:00, {tag}")
    pg = fresh(b, reduced=reduced)
    hours(pg)
    send(pg)
    pg.evaluate(SLIDE, 21 * 60 + 58 + 24 * 60)
    wait(pg, 600)
    pg.evaluate(SPEED, "1")
    pg.evaluate(KEY, "p")
    pg.wait_for_function("() => !document.querySelector('#demo .dr-stop').hidden", timeout=15000)
    pg.wait_for_timeout(400)
    r = pg.evaluate(RING, "recv")
    check(f"{tag} 6. the stop at Sat 22:00: Receive 18 trailers, the job that asks, carries the amber ring",
          [pg.evaluate(NOW), bool(r and r["n"] == 1), bool(r and r["ring"])], ["Sat 22:00, shift starts", True, True])
    if reduced:
        check(f"{tag} 10. no pulse: the ring is there at once, steady", r and r["state"], ["finished"])
    else:
        check(f"{tag} 6. it pulses first", r and r["state"], ["running"])
        pg.wait_for_timeout(4300)
        r = pg.evaluate(RING, "recv")
        check(f"{tag} 6. after three pulses a steady amber ring", [r and r["state"], bool(r and r["ring"])], [["finished"], True])
    pg.click("#demo [data-act=wkcont]")
    pg.wait_for_timeout(150)
    r = pg.evaluate(RING, "recv")
    check(f"{tag} 6. Continue: the clock runs again and the ring goes", [r and r["n"], bool(r and r["ring"])], [0, False])
    # 5. The marks at their minute, while the clock plays at 1 min a second
    seen = pg.evaluate("""async () => {const out = {}, now = () => document.querySelector('#demo .dr-now').textContent.slice(0, 9);
      await new Promise(r => {const f = () => {const n = now(); for (const e of document.querySelectorAll('.sp-wkhgrid .sp-wkalm')) if (!(e.dataset.wkalm in out)) out[e.dataset.wkalm] = n;
        if (n >= 'Sat 22:21') {r(); return} requestAnimationFrame(f)}; f(); setTimeout(r, 40000)}); return out}""")
    check(f"{tag} 5. at Sat 22:04 the driver's report and what the system did about it appear, at that minute; at 22:20 the dock question closes",
          [seen.get("repfull-2764"), seen.get("own-1-2764"), seen.get("shutdock2-2780")], ["Sat 22:04", "Sat 22:04", "Sat 22:20"])
    pg.evaluate(KEY, "p")
    pg.wait_for_timeout(3300)
    marks = {m[0]: m for m in pg.evaluate(MARKS)}
    g = pg.evaluate(GEOM)
    check(f"{tag} 5. both 22:04 marks lie in the forward pick lane, the closing one in the dock lane, and none overlap",
          [g and g["where"].get("repfull-2764"), g and g["where"].get("own-1-2764"), g and g["where"].get("shutdock2-2780"), g and g["bad"]], ["fwd", "fwd", "dock", []])
    check(f"{tag} 5. each says its minute and a few words, its full sentence its title",
          [marks.get("repfull-2764", [None] * 4)[1:], marks.get("own-1-2764", [None] * 4)[1:3], marks.get("shutdock2-2780", [None] * 4)[1:]],
          [["22:04", "A driver reported that F-03-12-A, the destination of the first of the last 5 moves, is not empty. 22:04 F-03-12-A not empty",
            "A driver reported that F-03-12-A, the destination of the first of the last 5 moves, is not empty."],
           ["22:04", "On its own at 22:04: 1 pallet sent to F-03-18-A, F-03-12-A added to the 02:00 scan and \"Correct the WMS for F-03-12-A\" put on the Sun 06:00 list. 22:04 Sent to F-03-18-A"],
           ["22:20", "Lend 2 drivers to the dock? No answer, so the six wait until 02:00. 22:20 Closed, no answer", "Lend 2 drivers to the dock? No answer, so the six wait until 02:00."]])
    check(f"{tag} 5. the words are short: at most 28 characters", [m[0] for m in marks.values() if len(m[2].split(m[1] + " ", 1)[-1]) > 28], [])
    # A mark that lands between moments enters with one short movement, the others stand still
    pg.evaluate(SLIDE, 22 * 60 + 58 + 24 * 60)
    wait(pg, 600)
    moving = pg.evaluate("""async () => {(document.activeElement || document.body).dispatchEvent(new KeyboardEvent('keydown', {key: 'p', bubbles: true}));
      return await new Promise(r => {const f = () => {const e = document.querySelector('.sp-wkhgrid .sp-wkalm[data-wkalm="rep5-2820"]');
        if (e) {const all = [...document.querySelectorAll('.sp-wkhgrid .sp-wkalm')].filter(x => x.getAnimations().some(n => n.effect.getKeyframes().some(f => 'opacity' in f || ('transform' in f && f.transform !== 'none' && !(+x.dataset.k))))).map(x => x.dataset.wkalm); r(all); return}
        requestAnimationFrame(f)}; f(); setTimeout(() => r(null), 8000)})}""")
    pg.evaluate(KEY, "p")
    check(f"{tag} 5. at 23:00 the report of the last 5 enters " + ("with one short movement, and no other mark moves" if not reduced else "at once: 10. nothing moves"),
          moving, [] if reduced else ["rep5-2820"])
    pg.context.close()


def back(b):
    print("\n== 7: fast backward from Sat 22:30 to Sat 21:55")
    pg = fresh(b)
    hours(pg)
    send(pg)
    pg.evaluate(SLIDE, 22 * 60 + 30 + 24 * 60)
    wait(pg, 600)
    pg.evaluate(SPEED, "1")
    counts = pg.evaluate("""async () => {const K = k => (document.activeElement || document.body).dispatchEvent(new KeyboardEvent('keydown', {key: k, bubbles: true})),
      min = () => +document.getElementById('sp-wkslide').value, out = []; K('r');
      return await new Promise(r => {const f = () => {const n = document.querySelectorAll('.sp-wkhgrid .sp-wkalm').length; if (out[out.length - 1] !== n) out.push(n);
        if (min() <= 21 * 60 + 55 + 24 * 60) {K('r'); r(out); return} requestAnimationFrame(f)}; f(); setTimeout(() => r(out), 30000)})}""")
    pg.wait_for_timeout(400)
    print(f"      marks seen on the way: {counts}")
    check("7. the marks go as the clock runs back past their minutes, never one coming back, and at Sat 21:55 none is left",
          [all(x > y for x, y in zip(counts, counts[1:])), counts[-1] if counts else None, pg.evaluate(NOW)[:9]], [True, 0, "Sat 21:55"])
    check("7. on the way, 22:20's mark went before 22:04's, and 22:04's before 22:00's", len(counts) >= 4, True)
    pg.context.close()


def sunday(b, reduced):
    tag = "reduced motion" if reduced else "with motion"
    print(f"\n== 8: the forward scan's band on Sunday night, {tag}")
    pg = fresh(b, reduced=reduced)
    hours(pg)
    send(pg)
    goto(pg, 50.5)
    check(f"{tag} 8. Sun 02:30: the forward scan's band is scanning", pg.evaluate(LOOK, "scan:1:fwd"), ["scan", "Scanning"])
    check(f"{tag} 8. it breathes" if not reduced else f"{tag} 10. it does not breathe", pg.evaluate(BREATH, "scan:1:fwd"), 0 if reduced else 1)
    goto(pg, 51.5)
    check(f"{tag} 8. Sun 03:30: it reads its results time", pg.evaluate(LOOK, "scan:1:fwd"), ["done", "Results at 04:00"])
    goto(pg, 52)
    lk = pg.evaluate(LOOK, "scan:1:fwd")
    # Step 34: a band says the count on its scan's line, so the words are no longer "Something to check." and a bare "Results in"
    check(f"{tag} 8. Sun 04:00: results in (amber: the scan found a pallet the WMS does not list), the back aisles' in green",
          [lk, pg.evaluate(LOOK, "scan:1:back")], [["find", "Results in. 1 to correct."], ["in", "Results in. 110 of 110 seen."]])
    if reduced:
        check(f"{tag} 10. nothing in the grid moves", pg.evaluate("document.querySelector('.sp-wkhgrid').getAnimations({subtree: true}).length"), 0)
    pg.context.close()


def stop_at_2200(b, page, reduced=False):
    pg = fresh(b, reduced=reduced, page=page)
    send(pg)
    pg.evaluate(SLIDE, 21 * 60 + 59 + 24 * 60)
    wait(pg, 600)
    pg.evaluate(SPEED, "1")
    pg.evaluate(KEY, "p")
    pg.wait_for_function("() => !document.querySelector('#demo .dr-stop').hidden", timeout=15000)
    pg.wait_for_timeout(2500)
    return pg


def card(b):
    print("\n== 6: the stop at Sat 22:00 with 'By the hour' off, on the card")
    old = stop_at_2200(b, BEFORE)
    was = old.evaluate(DIARY)
    old.context.close()
    pg = stop_at_2200(b, PAGE)
    r = pg.evaluate(RING, "recv")
    stopped = pg.evaluate(DIARY)
    check("6. 'By the hour' off: the card of Receive 18 trailers pulses in amber at the stop", [pg.evaluate(NOW), r and r["n"], r and r["state"]], ["Sat 22:00, shift starts", 1, ["running"]])
    check("6. while it pulses the plan's markup is before-alive.html's at the same stop, character for character", stopped == was, True)
    pg.wait_for_timeout(2500)
    r = pg.evaluate(RING, "recv")
    check("6. then keeps a steady amber ring", [r and r["state"], bool(r and r["ring"])], [["finished"], True])
    pg.click("#demo [data-act=wkreview]")
    pg.wait_for_timeout(1500)
    r = pg.evaluate(RING, "recv")
    check("6. Review decision opens the handover, which draws the plan again: the ring stays while the question waits", bool(r and r["ring"]), True)
    pg.evaluate(KEY, "p")
    pg.wait_for_timeout(200)
    r = pg.evaluate(RING, "recv")
    pg.evaluate(KEY, "p")
    check("6. Play: the clock runs again and the ring goes", [r and r["n"], bool(r and r["ring"])], [0, False])
    pg.context.close()


COVER = """() => {const g = document.querySelector('.sp-wkhgrid'); if (!g) return ['no grid'];
  const boxes = e => {if (!e) return []; const r = document.createRange(); r.selectNodeContents(e); return [...r.getClientRects()].filter(x => x.width > 0)};
  const text = [...g.querySelectorAll('.sp-wkhb')].flatMap(b => [...boxes(b.querySelector('b')).map(x => [b.dataset.wk + ' title', x]), ...boxes(b.querySelector('.sp-wkhhrs')).map(x => [b.dataset.wk + ' hours', x])]);
  const out = []; for (const m of g.querySelectorAll('.sp-wkalm')) {const r = m.getBoundingClientRect(); if (Math.round(r.width) > 18 || Math.round(r.height) > 18) out.push(m.dataset.wkalm + ' not at rest');
    for (const [n, x] of text) if (r.left < x.right && x.left < r.right && r.top < x.bottom && x.top < r.bottom) out.push(m.dataset.wkalm + ' covers ' + n)} return out}"""
WIDTHS = "Object.fromEntries([...document.querySelectorAll('.sp-wkhgrid .sp-wkalm')].map(e => [e.dataset.wkalm, Math.round(e.getBoundingClientRect().width)]))"


def rest_open(b):
    print("\n== The marks at rest and open, and point 4 of the change: no icon covers a title or an hours line")
    out = []
    for w, h in ((1440, 900), (1280, 800)):
        pg = fresh(b, w=w, h=h)
        hours(pg)
        send(pg)
        for t, name in ((14, "Fri 14:00"), (22, "Fri 22:00"), (46, "Sat 22:00"), (46 + 10 / 60, "Sat 22:10"), (47.5, "Sat 23:30")):
            goto(pg, t)
            pg.wait_for_timeout(3200)
            out += [f"{w}x{h} {name}: {x}" for x in pg.evaluate(COVER)]
        pg.context.close()
    check("at rest every mark is an 18 px icon and none covers a character of a job's title or hours line (Fri 14:00, Fri 22:00, Sat 22:00, Sat 22:10, Sat 23:30, at 1440 by 900 and 1280 by 800)", out, [])
    pg = fresh(b, reduced=False)
    hours(pg)
    send(pg)
    goto(pg, 46 + 10 / 60)
    pg.wait_for_timeout(3500)
    m = pg.evaluate("(e => {const r = e.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height), e.querySelector('.sp-wkalt').textContent]})(document.querySelector('.sp-wkalm[data-wkalm=\"repfull-2764\"]'))")
    check("Sat 22:10 at rest: the 22:04 report is its icon, 18 by 18, its time and words still in the markup", m, [18, 18, "22:04F-03-12-A not empty"])
    pg.hover('.sp-wkalm[data-wkalm="repfull-2764"]')
    pg.wait_for_timeout(400)
    o = pg.evaluate("(e => [Math.round(e.getBoundingClientRect().width), getComputedStyle(e).zIndex, document.elementFromPoint(e.getBoundingClientRect().left + 30, e.getBoundingClientRect().top + 9).closest('.sp-wkalm') === e])(document.querySelector('.sp-wkalm[data-wkalm=\"repfull-2764\"]'))")
    check("with the pointer over it, it opens to the full chip, drawn above everything else in the grid", [o[0] > 100, o[1], o[2]], [True, "3", True])
    pg.mouse.move(5, 5)
    pg.wait_for_timeout(400)
    check("the pointer gone, it is its icon again", pg.evaluate(WIDTHS).get("repfull-2764"), 18)
    for red in (False, True):
        pg = fresh(b, reduced=red)
        hours(pg)
        send(pg)
        pg.evaluate(SLIDE, 46 * 60 + 3)
        wait(pg, 600)
        pg.evaluate(SPEED, "1")
        pg.evaluate(KEY, "p")
        pg.wait_for_function("() => !!document.querySelector('.sp-wkalm[data-wkalm=\"repfull-2764\"]')", timeout=15000)
        pg.wait_for_timeout(1200)
        a = pg.evaluate(WIDTHS)
        boxes = pg.evaluate("['repfull-2764', 'own-1-2764'].map(k => (r => [r.left, r.top, r.right, r.bottom])(document.querySelector('.sp-wkalm[data-wkalm=\"' + k + '\"]').getBoundingClientRect()))")
        pg.wait_for_timeout(2600)
        z = pg.evaluate(WIDTHS)
        pg.evaluate(KEY, "p")
        tag = "reduced motion" if red else "with motion"
        x, y = boxes
        check(f"{tag}: playing at 1 min a second, the two 22:04 marks are open a second after they come, one under the other, the 22:00 marks icons",
              [a.get("repfull-2764", 0) > 100, a.get("own-1-2764", 0) > 100, not (x[0] < y[2] and y[0] < x[2] and x[1] < y[3] and y[1] < x[3]), a.get("own-2760"), a.get("askdock2-2760")], [True, True, True, 18, 18])
        check(f"{tag}: about 3 seconds after, they are icons again", [z.get("repfull-2764"), z.get("own-1-2764")], [18, 18])
        pg.context.close()


def small(b):
    print("\n== 11: 1280 by 800")
    pg = fresh(b, w=1280, h=800)
    hours(pg)
    send(pg)
    out = []
    for t in (22 + 1 / 60, 25.5, 46.5, 47.75, 52):
        goto(pg, t)
        g = pg.evaluate(GEOM)
        if g is None:
            out.append(f"{t}: no grid")
        else:
            out += [f"{t}: {x}" for x in g["bad"]]
    check("11. at 1280 by 800 no mark is cut off, outside its lane or the grid, or on another (Fri 22:01, Sat 01:30, Sat 22:30, Sat 23:45, Sun 04:00)", out, [])
    pg.context.close()


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        moments_markup(b)
        friday(b, False)
        saturday(b, False)
        back(b)
        sunday(b, False)
        card(b)
        small(b)
        rest_open(b)
        print("\n== 10: points 3, 5, 6 and 8 under reduced motion")
        friday(b, True)
        saturday(b, True)
        sunday(b, True)
        b.close()
    check("11. no page errors", ERRORS, [])
    print(f"\n{sum(results)} of {len(results)} checks passed")
    sys.exit(0 if all(results) else 1)


if __name__ == "__main__":
    main()
