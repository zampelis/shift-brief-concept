#!/usr/bin/env python3
"""Protects the demo path of the Shift brief prototype.

  python3 tests/test_demo_path.py            checks dist/shift-brief-concept.html as a plain file
  python3 tests/test_demo_path.py --live     also plays two nights through the bridge (uses port 8799)

Needs Playwright once:   pip install playwright   then   playwright install chromium
Run `python3 build.py` first. Exit code 0 means every check passed.

These checks describe the main path through the page. If one fails after a change,
the change broke that path: fix the change, do not edit the check.
"""
# Names the page must not contain. The list is kept out of this repository:
# put one name per line in banned.txt at the root of the kit (it is not committed).
import os as _os
_bf = _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), ".." , "banned.txt")
BANNED_NAMES = tuple(w.strip() for w in open(_bf, encoding="utf-8").read().splitlines() if w.strip()) if _os.path.exists(_bf) else ()

import os, pathlib, subprocess, sys, time

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGE = ROOT / "dist" / "shift-brief-concept.html"
BRIDGE = ROOT / "bridge"
PORT = "8799"
URL = f"http://127.0.0.1:{PORT}"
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


def text(page, sel):
    return " ".join(page.inner_text(sel).split())


def static(browser):
    errors = []
    pg = browser.new_page(viewport={"width": 1440, "height": 900})
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto(PAGE.as_uri())

    views = pg.eval_on_selector_all(".nav button", "els => els.map(e => e.dataset.v)")
    check("navigation still has the four original pages", all(v in views for v in ("brief", "finding", "floor", "follow")))

    # The evidence disagrees: the main scenario of the demo
    pg.select_option("#scenario", "conflict")
    check("headline of the main scenario", text(pg, "h1"), "Two pallets now match. Nine still need checking.")
    check("timeline title", text(pg, ".tl h2"), "Why the count changed")
    check("timeline shows the three times", text(pg, ".tl"), contains=["05:42", "06:58", "07:01"])
    pg.locator("button.cell.cleared").first.click()
    check("a pallet booked in after the scan reads as matching now", text(pg, ".rec .out"), contains="Matches now")
    found = False
    for i in range(pg.locator("button.cell.flag").count()):
        pg.locator("button.cell.flag").nth(i).click()
        if "00422" in text(pg, ".rec h3"):
            found = True
            break
    check("pallet 00422 is still not booked in", found and text(pg, ".rec .out"), contains="Still not booked in")
    check("proposed task covers nine pallets", text(pg, ".task h2"), "Check and book in 9 pallets across 2 aisles")

    pg.click("text=Approve and assign")
    check("handheld shows the same task", text(pg, ".scr h2"), "Check and book in 9 pallets across 2 aisles")
    check("handheld lists nine stops", pg.locator(".scr .list li").count(), 9)

    # After the task has gone out
    pg.click("text=Receiving books in two pallets now")
    check("handheld says what changed and removes nothing", text(pg, ".cb"),
          "2 stops changed since Sam sent this. Nothing was taken off your list.")
    check("still nine stops after the booking", pg.locator(".scr .list li").count(), 9)
    pg.locator(".scr li.chg").nth(0).locator("text=Skip this stop").click()
    pg.locator(".scr li.chg").nth(1).locator("text=Record what I found").click()
    pg.locator(".scr li.chg").nth(1).locator("text=It is there").click()
    pg.click("text=See the finding")
    check("the approver sees booking and the floor's answer as separate facts", text(pg, ".since"),
          contains=["Reconciled by booking", "Seen there by Priya"])

    # Tasks
    pg.click(".nav button[data-v=follow]")
    check("tasks page has four separate counts", pg.locator(".tally .bbtn").count(), 4)
    row = pg.locator(".tracks li").first
    row.locator("button").click()
    check("a scan of one aisle verifies only part of the task", " ".join(row.locator(".rail3").inner_text().split()),
          contains="7 verified · 2 awaiting scan")

    # Other scenarios
    pg.select_option("#scenario", "stale")
    check("old evidence is sent as a check, not as a booking task", pg.locator("text=Send as a check").count(), 1)
    pg.select_option("#scenario", "empty")
    check("empty morning", text(pg, "h1"), "Nothing needs a decision from you this morning")
    pg.select_option("#scenario", "normal")
    check("normal morning opens on the brief", text(pg, "h1"), contains="before the day shift")

    # Narrow screen: the four original pages must not scroll sideways
    pg.set_viewport_size({"width": 390, "height": 844})
    pg.locator("button.find").first.click()
    for v in ("brief", "finding", "floor", "follow"):
        pg.click(f".nav button[data-v={v}]")
        w = pg.evaluate("[document.documentElement.clientWidth, document.documentElement.scrollWidth]")
        check(f"no sideways scroll at 390 px on '{v}'", w[1] <= w[0])

    check("no script errors in the plain prototype", errors, [])
    pg.close()

    html = PAGE.read_text(encoding="utf-8")
    check("no company or product names in the page", [w for w in BANNED_NAMES if w in html], [])


def live(browser):
    env = dict(os.environ, PORT=PORT)
    relay = subprocess.Popen([sys.executable, str(BRIDGE / "relay.py")], cwd=BRIDGE, env=env,
                             stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1.5)
    try:
        errors = []
        pg = browser.new_page(viewport={"width": 1440, "height": 900})
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.goto(URL + "/?live")
        time.sleep(0.5)

        subprocess.run([sys.executable, str(BRIDGE / "fake_sim.py"), "--fast", "--url", URL], cwd=BRIDGE, capture_output=True)
        time.sleep(1.0)
        pg.click(".nav button[data-v=brief]"); pg.locator("button.find").first.click()
        time.sleep(0.6)
        check("live: headline after the demo night", text(pg, "h1"), "Two pallets now match. Nine still need checking.")
        chk = subprocess.run([sys.executable, str(BRIDGE / "check_events.py"), "--demo", "--url", URL], cwd=BRIDGE, capture_output=True, text=True)
        check("live: the event checker accepts the demo night", chk.returncode, 0)

        subprocess.run([sys.executable, str(BRIDGE / "fake_sim.py"), "--fast", "--block", "B-14-04-D", "--url", URL], cwd=BRIDGE, capture_output=True)
        time.sleep(1.0)
        pg.click(".nav button[data-v=brief]"); pg.locator("button.find").first.click()
        time.sleep(0.6)
        check("live: a blocked view does not shorten the morning", text(pg, "h1"),
              "Two pallets now match. Eight still need checking. One location could not be scanned.")
        check("live: no script errors", errors, [])
        pg.close()
    finally:
        relay.terminate()


def main():
    if not PAGE.exists():
        sys.exit("dist/shift-brief-concept.html is missing. Run: python3 build.py")
    with sync_playwright() as p:
        browser = p.chromium.launch()
        static(browser)
        if "--live" in sys.argv:
            live(browser)
        browser.close()
    failed = results.count(False)
    print(f"\n{len(results) - failed} of {len(results)} checks passed.")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
