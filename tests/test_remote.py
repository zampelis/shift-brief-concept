#!/usr/bin/env python3
"""Step 19: the demo remote, the one small floating panel that holds everything that exists only to run the demo.

  python3 tests/test_remote.py

Run `python3 build.py` first. Needs Playwright with Chromium, like the other test files. The page is opened as a plain
file, so no port is used and this file can run beside any other. Exit code 0 means every check passed.

  1. it is open when the page first opens, at the lower right, a region named "Demo controls", last in the tab order,
     and opening the page leaves the focus where it was; on a page with no clock it shows the pickers; the Shift plan opens
     on the weekend's draft, the pickers folded under "Case and scenario" with the weekend chosen (step 23)
  2. the product's pages carry no demo control: the menu has no picker, nothing under the plan, and after sending the bar
     holds the sentence and the questions only, no Back, Next or list
  3. D hides and shows it, and the menu's line says how to bring it back; N and B move the clock, also while it is
     hidden; the keys do nothing while she types in Name, while the list of moments has the cursor, while the sheet that
     covers the page is open, or with Ctrl held
  4. a drag by its head keeps it inside the window; its place and its being hidden are kept through a reload
  5. the clock from the remote to Monday, Restart, the two pickers under "Case and scenario", and "The script"
No page errors, at 1440 by 900 and 1280 by 800, with motion and with reduced motion.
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
    pg.reduced = reduced
    return pg


def wait(pg, ms=400):
    pg.wait_for_timeout(ms if pg.reduced else ms + 900)


def weekend(pg):
    # Step 23: the Shift plan opens on the weekend, so nothing is chosen in the remote
    pg.click(".nav button[data-v=shiftplan]")
    pg.wait_for_timeout(250)
    wait(pg)


def send(pg):
    pg.evaluate("scrollTo(0, 0)")
    pg.click("#sp-wkcommit [data-act=wksend]")
    pg.wait_for_timeout(300)
    pg.click("#sp-wksend [data-act=wksendgo]")
    wait(pg)


SHOWN = "(e => !!e && e.getClientRects().length > 0)(document.getElementById('demo'))"
BOX = "(r => [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)])(document.getElementById('demo').getBoundingClientRect())"
TIME = "document.querySelector('#sp-wkclock .sp-wktime').textContent"
NOW = "document.querySelector('#demo .dr-now').textContent"
VIS = "s => (e => !!e && e.getClientRects().length > 0)(document.querySelector(s))"


def opening(b):
    print("\n1. Open when the page first opens")
    pg = fresh(b)
    box, vw, vh = pg.evaluate(BOX), *pg.evaluate("[document.documentElement.clientWidth, document.documentElement.clientHeight]")
    check("open, at the lower right, about 310 px wide", [pg.evaluate(SHOWN), box[2] > vw - 40, box[3] > vh - 40, box[2] - box[0]], [True, True, True, 310])
    check("a region named Demo controls, its controls last in the tab order", [pg.evaluate("document.getElementById('demo').getAttribute('aria-label')"),
          pg.evaluate("(a => a[a.length - 1].closest('#demo') !== null)([...document.querySelectorAll('button, select, input, [tabindex]:not([tabindex=\"-1\"])')].filter(e => e.getClientRects().length))")],
          ["Demo controls", True])
    check("opening the page leaves the focus on the page", pg.evaluate("document.activeElement === document.body || !document.activeElement.closest('#demo')"), True)
    check("on the Morning brief, no clock: the Demo scenario picker shows, nothing to restart", [pg.evaluate(VIS, "#scenario"), pg.evaluate(VIS, "#sp-scenario"), pg.evaluate(VIS, "#demo-restart"), pg.evaluate(VIS, "#demo-clock")],
          [True, False, False, False])
    pg.click(".nav button[data-v=shiftplan]")
    pg.wait_for_timeout(300)
    # Step 23: the Shift plan opens on the weekend's draft, so its first case has the clock, waiting for sending, and the two
    # pickers are folded under Case and scenario; unfolded, both show, with the weekend chosen and the four cases in their order
    first = [pg.evaluate(VIS, "#demo-clock"), pg.evaluate(NOW), pg.evaluate(VIS, "#demo-restart"), pg.evaluate(VIS, "#demo-cases"),
             pg.evaluate("document.getElementById('demo-cases').getAttribute('aria-expanded')"), pg.evaluate(VIS, "#sp-scenario"), pg.evaluate(VIS, "#scenario")]
    pg.click("#demo-cases")
    pg.wait_for_timeout(200)
    first += [pg.evaluate(VIS, "#sp-scenario"), pg.evaluate(VIS, "#scenario"), pg.evaluate("(s => s.options[s.selectedIndex].textContent)(document.getElementById('sp-scenario'))"),
              pg.evaluate("[...document.querySelectorAll('#sp-scenario option')].map(o => o.textContent)")]
    check("on the Shift plan's first case, the weekend's draft: its clock waits for sending, Restart, and both pickers folded under Case and scenario, the weekend chosen",
          first, [True, "Fri 09:00, not sent yet", True, True, "false", False, False, True, True, "Grocery site, Friday to Monday",
                  ["Dispatch check past its deadline", "Delayed robot pass", "60 aisles, 58 share one rule", "Grocery site, Friday to Monday"]])
    pg.context.close()


def product(b):
    print("\n2. The product's pages without a demo control")
    pg = fresh(b)
    check("the menu holds no picker", pg.evaluate("document.querySelectorAll('.side select').length"), 0)
    check("the menu's foot line", pg.evaluate("document.querySelector('.disc').innerText.trim()"), "Independent concept with sample data.")
    weekend(pg)
    check("under the plan: no Restart, no script", [pg.evaluate("document.querySelectorAll('#sp-app [data-act=reset]').length"), pg.evaluate("!!document.querySelector('#sp-app #sp-wkfacts')")], [0, False])
    check("the draft's remote: the clock waits for sending", [pg.evaluate(NOW), pg.evaluate("document.querySelector('#demo .dr-line').textContent"),
          pg.evaluate("[...document.querySelectorAll('#demo [data-act=wkback], #demo [data-act=wknext], #sp-wkjump')].map(e => e.disabled)")],
          ["Fri 09:00, not sent yet", "The clock starts when the plan is sent.", [True, True, True]])
    check("the pickers are folded under Case and scenario", [pg.evaluate(VIS, "#scenario"), pg.evaluate("document.getElementById('demo-cases').getAttribute('aria-expanded')")], [False, "false"])
    send(pg)
    check("after sending the bar holds no Back, Next or list", pg.evaluate("document.querySelectorAll('#sp-wkcommit [data-act=wkback], #sp-wkcommit [data-act=wknext], #sp-wkcommit select').length"), 0)
    check("the bar: the sentence on the left, the questions on the right", pg.evaluate("document.getElementById('sp-wkcommit').innerText.replace(/\\s+/g, ' ').trim()"),
          "Sent to the floor. 1 task went to handhelds now. 3 questions")
    check("the remote's clock: the moment, Back and Next with their keys, the next one in words, all the moments",
          [pg.evaluate(NOW), pg.evaluate("[...document.querySelectorAll('#demo .dr-nav button')].map(x => x.innerText.replace(/\\s+/g, ' ').trim())"),
           pg.evaluate("document.querySelector('#demo .dr-line').textContent"), pg.evaluate("document.getElementById('sp-wkjump').options[0].textContent")],
          ["Fri 09:00, sent", ["B Back", "N Next"], "Next is Fri 14:00, shift starts", "All 15 moments"])
    pg.context.close()


def keys(b):
    print("\n3. The keys")
    pg = fresh(b)
    weekend(pg)
    pg.keyboard.press("d")
    pg.wait_for_timeout(300)
    check("D hides it; nothing of it shows; the menu's line says how to bring it back", [pg.evaluate(SHOWN), pg.evaluate("document.querySelector('.disc').innerText.trim()")],
          [False, "Independent concept with sample data. Press D for the demo controls."])
    pg.keyboard.press("d")
    pg.wait_for_timeout(300)
    check("D shows it again, and the focus stays where it was", [pg.evaluate(SHOWN), pg.evaluate("!document.activeElement.closest('#demo')")], [True, True])
    # Step 31: New job left the bar; the slot of Forward pick on the running shift opens the same form with the same values
    pg.click('#sp-wkdiary .sp-wkslot[data-addlane="fwd"][data-addrow="0"]')
    wait(pg, 600)
    pg.keyboard.type("Bend the dock barrier back")
    check("typing in Name: the letters go into Name, the remote stays", [pg.input_value("#sp-wkf-name"), pg.evaluate(SHOWN)], ["Bend the dock barrier back", True])
    pg.keyboard.press("Escape")
    pg.wait_for_timeout(300)
    pg.evaluate("scrollTo(0, 0)")
    pg.click("#sp-wkcommit [data-act=wksend]")
    pg.wait_for_timeout(300)
    pg.keyboard.press("d")
    pg.wait_for_timeout(200)
    check("while the sheet that covers the page is open, D does nothing", pg.evaluate(SHOWN), True)
    pg.click("#sp-wksend [data-act=wksendgo]")
    wait(pg)
    pg.keyboard.press("n")
    wait(pg)
    check("N is Next", pg.evaluate(TIME), "Fri 14:00")
    pg.keyboard.press("b")
    wait(pg)
    check("B is Back", pg.evaluate(TIME), "Fri 09:00")
    pg.keyboard.press("Control+n")
    pg.keyboard.press("Alt+n")
    wait(pg)
    check("with Ctrl or Alt held, N does nothing", pg.evaluate(TIME), "Fri 09:00")
    pg.focus("#sp-wkjump")
    pg.keyboard.press("n")
    wait(pg)
    check("while the list of moments has the cursor, N does nothing", pg.evaluate(TIME), "Fri 09:00")
    pg.evaluate("document.activeElement.blur()")
    pg.keyboard.press("d")
    pg.wait_for_timeout(300)
    pg.keyboard.press("n")
    wait(pg)
    pg.keyboard.press("n")
    wait(pg)
    check("N moves the clock while the remote is hidden", [pg.evaluate(SHOWN), pg.evaluate(TIME)], [False, "Fri 22:00"])
    pg.keyboard.press("d")
    pg.wait_for_timeout(300)
    check("shown again, it says where the clock is", pg.evaluate(NOW), "Fri 22:00, shift starts")
    pg.click("#demo [data-act=wknext]")
    wait(pg)
    check("pressed, Next keeps the focus", [pg.evaluate(TIME), pg.evaluate("document.activeElement.dataset.act")], ["Sat 01:00", "wknext"])
    pg.click("#demo-hide")
    pg.wait_for_timeout(300)
    check("its own D hides it, and the focus goes to the line that brings it back", [pg.evaluate(SHOWN), pg.evaluate("document.activeElement.textContent")], [False, "Press D for the demo controls."])
    pg.keyboard.press("Enter")
    pg.wait_for_timeout(300)
    check("that line shows it again", pg.evaluate(SHOWN), True)
    pg.context.close()


def place(b):
    print("\n4. The drag, and what a reload keeps")
    pg = fresh(b)
    weekend(pg)
    send(pg)
    h = pg.locator("#demo-head").bounding_box()
    pg.mouse.move(h["x"] + 60, h["y"] + h["height"] / 2)
    pg.mouse.down()
    pg.mouse.move(600, 300, steps=6)
    pg.mouse.up()
    moved = pg.evaluate(BOX)
    check("dragged by its head, it goes where it is put", [abs(moved[0] - (600 - 60)) <= 2, abs(moved[1] - 300 + h["height"] / 2) <= 3], [True, True])
    hb = pg.locator("#demo-head").bounding_box()
    pg.mouse.move(hb["x"] + 60, hb["y"] + hb["height"] / 2)
    pg.mouse.down()
    pg.mouse.move(-300, 2000, steps=6)
    pg.mouse.up()
    box = pg.evaluate(BOX)
    vw, vh = pg.evaluate("[document.documentElement.clientWidth, document.documentElement.clientHeight]")
    check("dragged past the corner, it stays inside the window", [box[0], box[3] <= vh, box[0] >= 0], [0, True, True])
    pg.click(".nav button[data-v=brief]")
    pg.wait_for_timeout(300)
    check("it keeps its place while the page changes", pg.evaluate(BOX)[:2], box[:2])
    pg.reload()
    pg.wait_for_timeout(400)
    check("its place is kept through a reload", pg.evaluate(BOX)[0], 0)
    pg.keyboard.press("d")
    pg.wait_for_timeout(300)
    pg.reload()
    pg.wait_for_timeout(400)
    check("hidden, it stays hidden through a reload", [pg.evaluate(SHOWN), pg.evaluate("document.querySelector('.disc').innerText.trim()")],
          [False, "Independent concept with sample data. Press D for the demo controls."])
    pg.context.close()


def run(b):
    print("\n5. The clock to Monday, Restart, the pickers, the script")
    for w, h, reduced in ((1440, 900, True), (1280, 800, True), (1440, 900, False)):
        n = len(ERRORS)
        pg = fresh(b, w, h, reduced)
        weekend(pg)
        send(pg)
        stops = [pg.evaluate(NOW)]
        while not pg.evaluate("document.querySelector('#demo [data-act=wknext]').disabled") and len(stops) < 30:
            pg.click("#demo [data-act=wknext]")
            wait(pg, 250)
            stops.append(pg.evaluate(NOW))
        label = f"{w} by {h}{'' if reduced else ', with motion'}"
        check(f"{label}: Next from the remote to Monday, every moment once", [len(stops), stops[-1], pg.evaluate("document.querySelector('#demo .dr-line').textContent")],
              [15, "Mon 06:00, the plan ends", "This is the last moment."])
        pg.select_option("#sp-wkjump", label="Sat 22:04, a driver's report")
        wait(pg)
        check(f"{label}: the list goes to a moment", pg.evaluate(NOW), "Sat 22:04, a driver's report")
        pg.click("#demo-scriptbtn")
        pg.wait_for_timeout(200)
        check(f"{label}: The script unfolds the scripted facts", [pg.evaluate("document.getElementById('demo-scriptbtn').getAttribute('aria-expanded')"),
              pg.evaluate("document.querySelectorAll('#demo #sp-wkfacts li').length"), pg.evaluate(VIS, "#sp-wkfacts")], ["true", 6, True])
        pg.click("#demo-scriptbtn")
        pg.click("#demo-cases")
        pg.wait_for_timeout(200)
        check(f"{label}: Case and scenario unfolds the two pickers", [pg.evaluate(VIS, "#sp-scenario"), pg.evaluate(VIS, "#scenario")], [True, True])
        pg.click("#demo [data-act=reset]")
        wait(pg)
        check(f"{label}: Restart starts the case again, the plan not sent", [pg.evaluate(NOW), pg.evaluate("document.querySelectorAll('#sp-wkcommit [data-act=wksend]').length")],
              ["Fri 09:00, not sent yet", 1])
        pg.select_option("#sp-scenario", "scale")
        wait(pg)
        check(f"{label}: another case from the remote: no clock, the pickers and Restart", [pg.evaluate(VIS, "#demo-clock"), pg.evaluate(VIS, "#sp-scenario"), pg.evaluate(VIS, "#demo-restart")],
              [False, True, True])
        pg.select_option("#scenario", "conflict")
        wait(pg)
        check(f"{label}: the demo scenario from the remote opens its finding", pg.evaluate("document.querySelector('h1').innerText"), "Two pallets now match. Nine still need checking.")
        check(f"{label}: no page errors", ERRORS[n:], [])
        pg.context.close()


def main():
    if not PAGE.exists():
        sys.exit("Run `python3 build.py` first.")
    with sync_playwright() as p:
        b = p.chromium.launch()
        for part in (opening, product, keys, place, run):
            part(b)
        b.close()
    check("no page errors anywhere", ERRORS, [])
    print(f"\n{sum(results)} of {len(results)} checks passed")
    sys.exit(0 if all(results) else 1)


if __name__ == "__main__":
    main()
