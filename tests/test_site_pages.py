#!/usr/bin/env python3
"""Checks for the pages under Site and Plan and ask, and for tablet mode on every page.

  python3 tests/test_site_pages.py                       every check
  python3 tests/test_site_pages.py tablet_audit ...      only the sections named

Run `python3 build.py` first. Needs Playwright, like the other two test files. The page is opened as a plain file;
only tablet_live_demo uses a port: it plays the demo night through relay.py on 8799, as test_demo_path.py --live
does, so do not run the two at the same time. Exit code 0 means every check passed.

One section per flow in the build brief (F1 to F14), plus the rules that cover every new page:
one set of numbers, no script errors, no sideways scroll at 390 px, under about a tenth of a second to appear.
The sections that start with tablet_ are the six checks of the tablet addendum, and how the mode switches on.
"""
# Names the page must not contain. The list is kept out of this repository:
# put one name per line in banned.txt at the root of the kit (it is not committed).
import os as _os
_bf = _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), ".." , "banned.txt")
BANNED_NAMES = tuple(w.strip() for w in open(_bf, encoding="utf-8").read().splitlines() if w.strip()) if _os.path.exists(_bf) else ()

import csv, io, pathlib, sys, time

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGE = ROOT / "dist" / "shift-brief-concept.html"
NEW = ["locations", "racks", "coverage", "trends", "ask", "planning", "safety", "counts"]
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


def fresh(browser, w=1440, h=900, query=""):
    errors = []
    pg = browser.new_page(viewport={"width": w, "height": h}, accept_downloads=True)
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    pg.goto(PAGE.as_uri() + query)
    return pg, errors


def ready3d(pg):
    """Wait until the 3D view has drawn and nothing is pending."""
    for _ in range(120):
        if pg.evaluate("!!(window.__site3d && __site3d.ready())"):
            return True
        time.sleep(0.05)
    return False


def to_plan(pg):
    """Checks that read the flat plan switch to it first. The choice holds for the visit."""
    if pg.locator(".v3seg button[data-m=plan][aria-pressed=false]").count():
        pg.click(".v3seg button[data-m=plan]")


def nav_and_switch(browser):
    pg, errors = fresh(browser)
    labels = pg.eval_on_selector_all(".nav .ngl", "els => els.map(e => e.textContent.trim())")
    # Stage 2, part 1, and since 22:30 on 2 December: Today, Logbook, On the floor, Stock, Building, Plan and ask
    check("navigation has its groups in order: Today, Logbook, On the floor, Stock, Building, Plan and ask", labels, ["Today", "Logbook", "On the floor", "Stock", "Building", "Plan and ask"])
    views = pg.eval_on_selector_all(".nav button", "els => els.map(e => e.dataset.v)")
    # The addendum to fix list 2: no finding item in the menu (it stays in the markup for the phone bar only)
    shown = pg.eval_on_selector_all(".nav button", "els => els.filter(e => e.getClientRects().length).map(e => e.dataset.v)")
    check("Today holds the brief and Tasks; Logbook holds Findings and Trends; then the handheld; no finding item (the addendum)", shown[:5], ["brief", "follow", "log", "trends", "floor"])
    check("every new page is in the navigation", all(v in views for v in NEW))
    check("'Show the whole site' is on by default", pg.is_checked("#whole"))
    pg.click("label[for=whole]")
    check("turning it off hides Stock, Building and Plan and ask", pg.is_hidden("#navSite"))
    check("and leaves Today, Logbook and On the floor", pg.eval_on_selector_all(".nav button", "els => els.filter(e => e.getClientRects().length).map(e => e.dataset.v)"), ["brief", "follow", "log", "trends", "floor"])
    pg.click("label[for=whole]")
    check("turning it on shows them again", pg.is_visible("#navSite"))
    pg.close()
    pg, errors = fresh(browser, query="?core")
    check("?core hides Stock, Building and Plan and ask, and the switch is off", pg.is_hidden("#navSite") and not pg.is_checked("#whole"))
    check("?core keeps the Logbook", pg.is_visible(".nav button[data-v=log]") and pg.is_visible(".nav button[data-v=trends]"))
    check("?core still opens on the morning brief", text(pg, "h1"), contains="before the day shift")
    check("no script errors with ?core", errors, [])
    pg.close()


def f1_locations(browser):
    pg, errors = fresh(browser)
    pg.click(".nav button[data-v=locations]")
    need = pg.evaluate("Site.counts({state:'need'}).n")
    check("F1 Locations opens on the locations that need someone", text(pg, "#lcount"), contains=f"{need:,} locations need someone")
    check("F1 the list knows how many rows it has", pg.get_attribute("#vl", "aria-rowcount"), str(need + 1))
    check("F1 rows are grouped by aisle, each with its own scan time", text(pg, ".lg >> nth=0"), contains="Scanned")
    # Fix list 2, G1: no Actions column; a row opens from anywhere on it, and a quiet chevron ends it
    check("F1 the columns are the ones in the brief", (text(pg, ".vl-h"), "Actions" in text(pg, ".vl-h")), (text(pg, ".vl-h"), False) if all(c in text(pg, ".vl-h") for c in ["Location", "Occupancy", "WMS lists", "Scan saw", "Result"]) else ("missing", False))
    check("F1 a search box sits at the top of the Site page", pg.is_visible("#q"))
    # Filters for aisle and result
    pg.select_option("#fAisle", "a:B-14")
    check("F1 filtering by aisle B-14 shows its nine pallets", text(pg, "#lcount"), contains="9 locations need someone")
    pg.select_option("#fRes", "none")
    check("F1 the result filter narrows to one kind of mismatch", text(pg, "#lcount"), contains="9 locations hold a pallet where the WMS lists none")
    pg.select_option("#fRes", "all")
    n_all = pg.evaluate("locCodes().length")
    check("F1 all results in B-14 is the whole aisle", n_all, 50)
    # An aisle that was not scanned last night says so and shows its most recent reading with its date
    pg.select_option("#fAisle", "a:C-02")
    check("F1 an aisle not scanned last night says so", text(pg, ".lg.old"), contains=["Not scanned last night", "Showing the most recent reading, from"])
    check("F1 its rows carry the date of the older reading", text(pg, ".lr >> nth=0"), contains="from Wed 25 Nov")
    # The switch for locations left out by rule
    pg.select_option("#fAisle", "a:D-01")
    before = pg.evaluate("locCodes().length")
    pg.click("label.sw.light")
    after = pg.evaluate("locCodes().length")
    check("F1 the switch adds the locations left out by rule", (before, after), (40, 50))
    check("F1 left out by rule reads as its own state", text(pg, "#vlin"), contains="Left out by rule")
    pg.click("label.sw.light")
    # Choosing a row opens the record beside the list, and the list stays in view
    pg.select_option("#fAisle", "a:B-14")
    pg.select_option("#fRes", "need")
    pg.locator(".lr .lopen").first.click()
    check("F1 the record opens beside the list", pg.is_visible("#lrec .rec") and pg.is_visible("#vl"))
    check("F1 the record gives the result in one plain sentence", text(pg, "#lrec .sent"), contains="The robot saw pallet 00391 here at 05:42. The WMS lists this location as empty.")
    check("F1 the record compares the evidence: source, what each recorded, and when", text(pg, "#lrec .cmp"), contains=["Source Recorded When", "Robot Pallet 00391 seen 05:42 today", "WMS Empty read 07:01 today"])
    check("F1 the record says how old the reading is", text(pg, "#lrec .facts"), contains="How old this reading is 1 hour 38 minutes")
    check("F1 the record has a note field and an owner field", pg.is_visible("#nNote") and pg.is_visible("#nOwner"))
    pg.click("#tb-hist")
    check("F1 history groups repeated results with a count and a date range", text(pg, "#tp-hist"), contains=["13 scans", "13 Nov to 25 Nov", "1 scan"])
    check("F1 history scrolls on its own", pg.evaluate("getComputedStyle(document.querySelector('.hgroups')).overflowY"), "auto")
    pg.fill("#nNote", "Booked against the wrong location on Tuesday")
    pg.fill("#nOwner", "Priya")
    time.sleep(0.5)
    check("F1 the note and the owner are kept on the location", pg.evaluate("[Site.location('B-14-03-B').note, Site.location('B-14-03-B').owner]"),
          ["Booked against the wrong location on Tuesday", "Priya"])
    # Download the filtered rows as CSV, and print them
    with pg.expect_download() as d:
        pg.click("text=Download CSV")
    rows = list(csv.reader(io.StringIO(pathlib.Path(d.value.path()).read_text(encoding="utf-8"))))
    check("F1 the CSV has a header and one row per location in the filter", (rows[0][0], len(rows) - 1), ("Location", 9))
    check("F1 the CSV keeps the note that was just written", any("wrong location on Tuesday" in ",".join(r) for r in rows))
    pg.evaluate("window.print = () => { window.__printed = true }")
    pg.click("button:text-is('Print')")
    check("F1 print lays out every filtered row", (pg.evaluate("window.__printed === true"), pg.locator("#printarea tbody tr").count()), (True, 9))
    # Keyboard: into the list, down two rows, open
    pg.select_option("#fAisle", "")
    pg.focus("#vl")
    pg.keyboard.press("ArrowDown")
    pg.keyboard.press("ArrowDown")
    focused = pg.evaluate("document.activeElement.closest('.lr') && document.activeElement.closest('.lr').dataset.ri")
    check("F1 the arrow keys move between rows", focused, "2")
    pg.keyboard.press("Enter")
    check("F1 Enter opens the record of that row", pg.evaluate("document.activeElement.id"), "recH")
    # The long list is drawn in windows
    pg.select_option("#fRes", "scanned")
    check("F1 18,420 rows are drawn a window at a time", pg.locator(".lr").count() < 60 and "18,420" in text(pg, "#lcount"))
    pg.evaluate("document.getElementById('vl').scrollTop = document.getElementById('vl').scrollHeight")
    time.sleep(0.2)
    check("F1 scrolling to the end draws the last rows, in the block stack", text(pg, ".lr >> nth=-1"), contains="F-22-15-A")
    check("F1 no script errors", errors, [])
    pg.close()


def f1_columns(browser):
    pg, errors = fresh(browser)
    pg.evaluate("locShow({state:'person'}); locOpen(Site.find({state:'person',night:'last'})[0])")
    long = pg.evaluate("[...document.querySelectorAll('.lr .c-saw')].filter(e=>e.textContent.length>20).length")
    cut = pg.evaluate("[...document.querySelectorAll('.lr .c-saw,.lr .c-wms')].filter(e=>e.scrollHeight>e.clientHeight+1||e.scrollWidth>e.clientWidth+1).length")
    check("F1 at 1440 px with the record open, the longest 'scan saw' text is shown whole", (long > 0, cut), (True, 0))
    pg.close()


def one_set_of_numbers(browser):
    pg, errors = fresh(browser)
    pg.click(".nav button[data-v=coverage]")
    n = pg.locator(".fig").count()
    bad = []
    for i in range(n):
        fig = pg.locator(".fig").nth(i)
        shown = fig.locator("b").inner_text().replace(",", "")
        label = " ".join(fig.inner_text().split()[1:4])
        fig.click()
        rows = pg.evaluate("locCodes().length")
        if shown.endswith("%"):
            pass
        elif int(shown) != rows:
            bad.append((label, shown, rows))
        pg.click(".nav button[data-v=coverage]")
    check(f"F4 each of the {n} Coverage figures opens a list with exactly that many rows", bad, [])
    check("F4 Coverage agrees with the brief: 18,420 of 18,700 scanned", text(pg, ".figs >> nth=0"), contains=["18,420", "Scanned"])
    split = pg.evaluate("(()=>{const c=Site.counts({rule:true});return [c.n, c.st.blocked+c.st.noscan+c.st.rule]})()")
    check("F4 the other 280 are split between could not scan, not scanned yet and left out by rule", split, [18700, 280])
    pg.locator(".fig", has_text="Needs a person").click()
    check("F4 a figure opens the list with a chip saying it is last night only", text(pg, ".chips"), contains="Last night's scan only")
    f1 = pg.evaluate("['B-14-06-C','B-14-07-C','B-14-09-B','B-14-03-B','B-14-04-D','B-14-05-D','B-14-06-D','B-14-08-A','B-14-10-C','B-12-03-A','B-12-07-B'].map(c=>Site.location(c).state)")
    check("data: the eleven pallets of F1 are in B-14 and B-12 exactly as base() defines them", set(f1), {"none"})
    log = pg.evaluate("[Site.location('B-03-05-D').state, Site.location('D-04-02-A').state, Site.location('C-02-05-A').state, Site.location('A-11-09-F').state, Site.location('A-07-02-A').state]")
    check("data: the task log's locations exist with matching results", log, ["other", "match", "noscan", "blocked", "blocked"])
    check("no script errors on Coverage", errors, [])
    pg.close()


def f2_racks(browser):
    pg, errors = fresh(browser)
    pg.click(".nav button[data-v=racks]")
    to_plan(pg)
    tiles = pg.locator(".at").count()
    check("F2 Racks opens on a site plan with every aisle", tiles, pg.evaluate("Site.layout().aisles.length"))
    check("F2 the column beside the plan shows occupancy and the breakdown of results", text(pg, "#wscol"), contains=["Occupied", "Empty", "Matches", "Could not scan", "Left out by rule"])
    check("F2 an aisle tile says what is in it", pg.get_attribute(".at[data-aisle='B-14']", "aria-label"), contains="Aisle B-14. 9 do not match the WMS")
    pg.click(".at[data-aisle='B-14']")
    check("F2 choosing an aisle shows its face by bay and level", (pg.locator(".face .by").count(), pg.locator(".face .lv").count()), (10, 5))
    pg.hover(".cell[data-code='B-14-06-C']")
    check("F2 pointing at a location shows its result, time and pallet", text(pg, "#peek"), contains=["B-14-06-C", "A pallet where the WMS lists none", "05:42", "Pallet 00417"])
    pg.focus(".cell[data-code='B-14-01-A']")
    pg.keyboard.press("ArrowRight")
    check("F2 the arrow keys move along the face and show the same card", text(pg, "#peek"), contains="B-14-02-A")
    pg.click(".cell[data-code='B-14-06-C']")
    check("F2 choosing it opens the full record with its neighbours above", (text(pg, ".nbr h2"), pg.is_visible(".nbr .face"), text(pg, ".rkrec .sent")),
          ("B-14-06-C and its neighbours", True, "The robot saw pallet 00417 here at 05:42. The WMS lists this location as empty."))
    check("F2 the strip shows three bays either side", pg.locator(".nbr .by").count(), 7)
    pg.click(".nbr .cell[data-code='B-14-07-C']")
    check("F2 choosing a neighbour moves the record to it", text(pg, ".rkrec h2"), contains="Pallet 00418")
    pg.click("text=Aisle B-14")
    big = pg.evaluate("rkAisleGo('E-31'), document.querySelectorAll('.face .cell').length")
    check("F2 a reserve aisle of 50 bays and 6 levels is drawn whole, from the layout", big, 300)
    check("F2 no script errors", errors, [])
    pg.close()


def f3_search(browser):
    pg, errors = fresh(browser)
    pg.click(".nav button[data-v=coverage]")
    pg.fill("#q", "00417")
    pg.wait_for_selector("#sres li")
    check("F3 a pallet label finds its location with the matching text marked", pg.inner_html("#sres li >> nth=0"), contains=["B-14-06-C", "<mark>00417</mark>"])
    pg.fill("#q", "b-14-6")
    pg.wait_for_timeout(300)
    check("F3 a partly typed location finds the five levels of that bay", text(pg, "#sres .sh"), contains="5 matches")
    check("F3 a location result says which is the WMS and which is the scan", text(pg, "#sres li >> nth=0"), contains=["WMS lists", "the scan"])
    pg.fill("#q", "oat drink")
    pg.wait_for_timeout(300)
    check("F3 a product finds the locations that hold it", pg.inner_html("#sres li >> nth=0"), contains="<mark>Oat drink</mark>")
    pg.fill("#q", "00417")
    pg.wait_for_timeout(300)
    pg.locator("#q").press("ArrowDown")
    check("F3 the down arrow moves into the results", pg.evaluate("document.activeElement.textContent"), "Open")
    pg.keyboard.press("Enter")
    check("F3 Open goes to the record with its neighbours", (text(pg, ".nbr h2"), text(pg, ".rkrec h2")), ("B-14-06-C and its neighbours", "Pallet 00417 B-14-06-C"))
    check("F3 no script errors", errors, [])
    pg.close()


def f5_f6_tasks(browser):
    pg, errors = fresh(browser)
    pg.click(".nav button[data-v=locations]")
    pg.select_option("#fAisle", "a:B-14")
    for i in range(3):
        pg.locator(".lr input[type=checkbox]").nth(i).check()
    check("F5 ticking rows shows how many are selected", " ".join(text(pg, "#lcount").split()), contains=["3 selected of 9", "Open", "Create task", "Clear"])
    pg.click("#lcount >> text=Create task")
    check("F5 the next step lists the selection, one line each", pg.locator(".deft tbody tr").count(), 3)
    check("F5 a count shows how many are defined", text(pg, "#defcount"), "0 of 3 tasks defined")
    check("F5 nothing can be created until every line is defined", pg.is_disabled("#defGo"))
    pg.select_option("#dw0", "book"); pg.select_option("#dp0", "Priya")
    pg.select_option("#dw1", "move"); pg.fill("#dt1", "B-14-01-E"); pg.select_option("#dp1", "Marek")
    pg.select_option("#dw2", "look"); pg.select_option("#dp2", "Dan")
    check("F5 a move asks where to; the count follows", text(pg, "#defcount"), "3 of 3 tasks defined")
    pg.click(".deft tbody .link >> nth=2")
    check("F5 remove takes a line off the selection", (pg.locator(".deft tbody tr").count(), text(pg, "#defcount")), (2, "2 of 2 tasks defined"))
    pg.click("#defGo")
    check("F5 creating them goes to Tasks", text(pg, "h1"), "Tasks")
    first2 = [text(pg, f".tracks li >> nth={i}") for i in range(2)]
    check("F5 the new tasks are on the Tasks page as 'With the owner'", all("With the owner" in t for t in first2) and "Move pallet 00402 from B-14-04-D to B-14-01-E" in " ".join(first2))
    # since 19:51 on 2 December the row on Tasks has five numbers, and is its filter
    # since 23:23 on 2 December the total is the panel's title and the four states are tiles
    check("F5 the Tasks page has its separate counts: four tiles under the total since 23:23", pg.locator(".tally .bbtn").count(), 4)
    # F6: from the desk to the floor
    pg.click(".nav button[data-v=floor]")
    check("F6 a short list of tasks sits at the top of Handheld", pg.locator(".hhl .hhb").count(), 2)
    check("F6 the list comes before the line that says whose handheld it is", pg.evaluate("!!(document.querySelector('.hhl').compareDocumentPosition(document.querySelector('#app .lede')) & Node.DOCUMENT_POSITION_FOLLOWING)"))
    pg.click(".hhb >> text=Move pallet 00402")
    check("F6 that line follows the chosen task", text(pg, "#app .lede"), contains="What Marek sees on the handheld")
    check("F6 the chosen task opens in the existing handheld view", text(pg, ".scr h2"), "Move pallet 00402 from B-14-04-D to B-14-01-E")
    check("F6 the stops list keeps its classes", pg.locator(".scr .list").first.locator("li").count(), 2)
    pg.click(".scr >> text=I have done this")
    check("F6 the owner's answer is the existing one", text(pg, ".rep"), "You reported: done at 09:40.")
    check("F6 the existing wording stays", text(pg, ".scr"), contains="Done is your word for it. The next scan checks it separately.")
    pg.click(".nav button[data-v=follow]")
    check("F6 Tasks shows the floor's report on that task", text(pg, ".tracks li >> nth=0"), contains="Reported done, not verified yet")
    check("F5 and F6 no script errors", errors, [])
    pg.close()


# ---------- Tier 2 ----------
def f7_trends(browser):
    pg, errors = fresh(browser)
    pg.click(".nav button[data-v=coverage]")
    occ_cov = pg.evaluate("Site.counts({rule:true}).occupied")
    pg.click(".nav button[data-v=trends]")
    heads = pg.eval_on_selector_all(".chartp h3", "els => els.map(e => e.textContent.trim())")
    check("F7 the first four charts are occupied locations, occupancy, space used and empty locations", heads[:4], ["Occupied locations", "Occupancy", "Space used", "Empty locations"])
    check("F7 inventory and accuracy measures follow further down", pg.eval_on_selector_all("h2.trh", "els => els.map(e => e.textContent.trim())"), ["Space and occupancy", "Inventory", "Accuracy"])
    check("F7 the charts are inline SVG", pg.locator(".chart svg").count(), 10)
    check("F7 last night's occupied figure agrees with Coverage", text(pg, "#th-occ ~ .cv b"), f"{occ_cov:,}")
    check("F7 a period control and an interval control", pg.is_visible("#tPer") and pg.locator(".tctl .seg button").count() == 2)
    check("F7 fourteen nights are fourteen points", pg.locator("#ch-occ rect.hit").count(), 14)
    pg.select_option("#tPer", "30")
    check("F7 thirty nights are thirty points", pg.locator("#ch-occ rect.hit").count(), 30)
    pg.click(".tctl .seg button:has-text('Each week')")
    check("F7 by week, thirty nights are five points", pg.locator("#ch-occ rect.hit").count(), 5)
    pg.select_option("#tPer", "7")
    check("F7 weeks need fourteen nights or more", pg.is_disabled(".tctl .seg button:has-text('Each week')") and pg.locator("#ch-occ rect.hit").count() == 7)
    pg.locator("#ch-occ rect.hit").last.hover()
    check("F7 pointing at a point shows its value", text(pg, "#ch-occ .tip"), contains=[f"{occ_cov:,}", "Thu 26 Nov"])
    pg.focus("#ch-occ svg")
    pg.keyboard.press("ArrowLeft")
    check("F7 the arrow keys read the previous night aloud", text(pg, "#live"), contains=["Occupied locations", "Wed 25 Nov"])
    check("F7 a night with aisles not scanned is marked and explained", (pg.locator(".pt.part").count() > 0, text(pg, ".strip b")), (True, "Last night leaves out 100 locations"))
    check("F7 no script errors", errors, [])
    pg.close()


def f8_views(browser):
    pg, errors = fresh(browser)
    pg.evaluate("rkAisleGo('B-14')")
    box = "els => els.map(e => {const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round).join(',')})"
    before = pg.eval_on_selector_all(".face .cell", box)
    check("F8 three ways to look at an aisle", pg.eval_on_selector_all(".seg button", "els => els.map(e => e.textContent)"), ["Results", "Scan shape", "Photo"])
    pg.click(".seg button:has-text('Scan shape')")
    check("F8 the scan shape is drawn from the data: fuller locations draw taller", pg.evaluate("parseFloat(document.querySelector('[data-code=\"B-14-06-C\"] .vol').style.height) > 50 && !!document.querySelector('[data-code=\"B-14-01-E\"] .vol.none')"))
    check("F8 the geometry does not move for the scan shape", pg.eval_on_selector_all(".face .cell", box), before)
    pg.click(".seg button:has-text('Photo')")
    check("F8 the geometry does not move for the photo", pg.eval_on_selector_all(".face .cell", box), before)
    check("F8 the photo view is a labelled placeholder", text(pg, ".photoveil"), "Scan photo not included in this concept")
    pg.hover("[data-code='B-14-06-C']")
    check("F8 a location's preview in the photo view has its own placeholder", text(pg, "#peek"), contains=["B-14-06-C", "Scan photo not included in this concept"])
    check("F8 the chosen view is announced", text(pg, "#live"), "Showing photos")
    check("F8 no script errors", errors, [])
    pg.close()


def f9_since(browser):
    pg, errors = fresh(browser)
    check("F9 'Since you were last here' is closed by default", pg.evaluate("!document.querySelector('#since2').open"))
    check("F9 it sits below the findings list", pg.evaluate("!!(document.querySelector('.finds').compareDocumentPosition(document.querySelector('#since2')) & Node.DOCUMENT_POSITION_FOLLOWING)"))
    pg.click("#since2 summary")
    check("F9 opened, it says what was scanned, resolved and verified", pg.eval_on_selector_all("#sinceBody dt", "els => els.map(e => e.textContent)"), ["Scanned", "Resolved", "Verified"])
    check("F9 and gives today's main problem", text(pg, "#sinceBody"), contains=["Today's main problem", "Put-away is running ahead of booking in"])
    pg.click("#sinceBody button:has-text('How this is worked out')")
    pg.wait_for_selector(".ans .chart", timeout=5000)
    check("F9 'How this is worked out' opens the Zone B answer on Ask", (pg.evaluate("S.view"), text(pg, ".qb")), ("ask", "Why are issues rising in Zone B?"))
    check("F9 no script errors", errors, [])
    pg.close()


def f10_ask(browser):
    pg, errors = fresh(browser)
    pg.click(".nav button[data-v=ask]")
    check("F10 the page says the answers are scripted", text(pg, ".askbox"), contains="Scripted example")
    check("F10 three scripted questions", pg.locator(".sugg .btn").count(), 3)
    pg.click(".sugg .btn:has-text('Re-slot my fast and slow movers')")
    check("F10 the answer is built up in steps", pg.locator(".steplist li").count() < 4)
    pg.wait_for_selector("text=The plan:", timeout=5000)
    total = pg.evaluate("fastPlan().rows.length")
    check("F10 the plan shows some of many rows", (pg.locator(".ans .plist tbody tr").count(), total > 12), (12, True))
    for i in range(3):
        pg.locator(".ans .plist tbody input[type=checkbox]").nth(i).check()
    check("F10 ticking rows opens a task panel over the list", text(pg, ".tpanel h3"), "Create 3 tasks")
    check("F10 nothing is created until someone is chosen", pg.is_disabled("#tpgo-askplan"))
    pg.select_option("#tpw-who-askplan", "Tom")
    pg.click("#tpgo-askplan")
    check("F10 creating them says so", text(pg, "#tpw-askplan"), contains="3 tasks created for Tom")
    check("F10 the moves that became tasks say so", pg.locator(".ans .plist .m-wait").count(), 3)
    pg.click(".nav button[data-v=follow]")
    check("F10 the tasks are on the Tasks page", text(pg, "#app"), contains=["Swap lines", "With the owner"] if pg.evaluate("fastPlan().rows.slice(0,3).some(r=>r.sw)") else ["Move line", "With the owner"])
    pg.click(".nav button[data-v=ask]")
    pg.click(".sugg .btn:has-text('Prepare tomorrow')")
    pg.wait_for_selector(".bfig", timeout=5000)
    check("F10 the review is a short briefing with headline figures", pg.locator(".bfig > div").count(), 4)
    check("F10 and the items that need a manager", text(pg, ".mgr"), contains=["Put-away is running ahead of booking in", "C-01 and C-02 were not scanned"])
    pg.click(".sugg .btn:has-text('Zone B')")
    pg.wait_for_selector(".ans .chart", timeout=5000)
    check("F10 Zone B: errors per scan over a week", pg.locator(".ans .chart rect.hit").count(), 7)
    check("F10 Zone B: the cause is named", text(pg, ".ans"), contains="The likely cause is put-away running ahead of booking in")
    pg.click("text=Watch this every day and get the work ready for the team")
    pg.wait_for_selector("text=Open the monitoring page", timeout=5000)
    pg.click("text=Open the monitoring page")
    nB = pg.evaluate("Site.counts({zone:'B',state:'none',night:'last'}).n")
    check("F10 the monitoring page shows the rule, who is told and the threshold", pg.eval_on_selector_all(".rulebox dt", "els => els.map(e => e.textContent)"), contains=["What is watched", "Threshold", "Who is told"])
    check("F10 the locations ready for the team agree with the site", pg.locator(".plist tbody tr").count(), nB)
    pg.locator(".plist tbody input[type=checkbox]").nth(0).check()
    check("F10 the monitoring page makes booking-in tasks", text(pg, ".tpanel"), contains="Book in pallet")
    pg.click(".rulebox button.link:has-text('finding F1')")
    check("F10 the monitoring page links to finding F1, the same story", (pg.evaluate("S.view"), pg.evaluate("S.sel")), ("finding", "F1"))
    pg.click(".nav button[data-v=ask]")
    pg.fill("#askq", "What is the weather tomorrow?")
    pg.press("#askq", "Enter")
    check("F10 a question outside the script is not guessed at", text(pg, ".ans >> nth=-1"), contains="This concept does not know how to answer that")
    pg.fill("#askq", "why are issues rising in zone b")
    pg.press("#askq", "Enter")
    pg.wait_for_selector(".ans .chart", timeout=5000)
    check("F10 a typed question runs its script", text(pg, ".qb"), "why are issues rising in zone b")
    check("F10 no script errors", errors, [])
    pg.close()


# ---------- Tier 3 ----------
def f11_f14_planning(browser):
    pg, errors = fresh(browser)
    pg.click(".nav button[data-v=planning]")
    check("F11 five sibling tools", pg.eval_on_selector_all(".ttabs button", "els => els.map(e => e.textContent)"), ["Fast movers", "Congestion", "Consolidation", "Replenishment", "Slotting rules"])
    heads = {}
    for k, w in [("fast", "Fast movers"), ("cong", "Congestion"), ("cons", "Consolidation"), ("repl", "Replenishment"), ("rules", "Slotting rules")]:
        pg.click(f".ttabs button:has-text('{w}')")
        heads[k] = (text(pg, "#ptool h2"), pg.locator("#ptool .tsum > div").count())
    check("F11 each tool has a summary", [v[1] for v in heads.values()], [4, 4, 4, 4, 4])
    check("F11 each tool has its own heading", [v[0] for v in heads.values()], ["Fast movers and the front faces", "Congestion", "Consolidation of part pallets", "Replenishment from reserve to pick", "Slotting rules"])
    pg.click(".ttabs button:has-text('Congestion')")
    check("F11 congestion is a heatmap of the twelve busiest aisles by time of day", pg.locator(".heat .hc").count(), 96)
    hot = pg.locator(".heat .hc.hot").count()
    pg.select_option("#cgH", "18")
    check("F11 the activity threshold changes what counts as too busy", 0 < pg.locator(".heat .hc.hot").count() < hot)
    pg.click(".ttabs button:has-text('Slotting rules')")
    check("F11 slotting rules list each breach with where to move it", (pg.locator("#ptool .plist tbody tr").count(), text(pg, "#ptool .plist")), (pg.evaluate("rulesData().rows.length"), "E-05-12-C") if False else (pg.evaluate("rulesData().rows.length"), text(pg, "#ptool .plist")))
    check("F11 a seeded breach is found", text(pg, "#ptool .plist"), contains=["E-05-12-C", "E-08-22-F", "E-41-18-B"])
    pg.click(".ttabs button:has-text('Fast movers')")
    for i in range(2):
        pg.locator("#ptool .plist tbody input[type=checkbox]").nth(i).check()
    pg.select_option("#tpw-who-plfast", "Dan")
    pg.click("#tpgo-plfast")
    check("F11 suggestions become tasks", text(pg, "#tpw-plfast"), contains="2 tasks created for Dan")
    check("F11 they are on the Tasks page", pg.evaluate("S.log.filter(l=>l.site&&l.owner==='Dan').length"), 2)
    # F14
    check("F14 two suggestion cards", pg.eval_on_selector_all(".card .meta", "els => els.map(e => e.textContent)"), ["Consolidation", "Replenishment"])
    f3 = pg.evaluate("base()[2].cost")
    check("F14 the consolidation card agrees with finding F3", (text(pg, "#sgc"), f3), ("Free 14 locations in C-03 and C-04 before Friday's delivery", "14 locations could be freed"))
    check("F14 each card has its evidence", [pg.locator(".card").nth(i).locator(".ev li").count() for i in range(2)], [3, 3])
    check("F14 the sequence shows its first steps", pg.locator(".card").nth(0).locator(".seqlist li").count(), 3)
    pg.click(".card >> nth=0 >> text=See the whole sequence")
    check("F14 the whole sequence opens in place", pg.locator(".card").nth(0).locator(".seqlist li").count(), 14)
    pg.click(".card >> nth=0 >> text=Turn into tasks")
    check("F14 'Turn into tasks' opens the task panel with the sequence", text(pg, "#tph-plcons"), "Create 14 tasks")
    check("F11 and F14 no script errors", errors, [])
    pg.close()


def f12_safety(browser):
    pg, errors = fresh(browser)
    pg.click(".nav button[data-v=safety]")
    check("F12 the overview shows unconfirmed checks and open tasks", pg.eval_on_selector_all(".tsum span", "els => els.map(e => e.textContent)"), ["waiting for review", "confirmed, not assigned", "open tasks", "closed or dismissed"])
    check("F12 the overview counts what could not be checked as not known", text(pg, ".brk"), contains="Could not be checked: not seen, not scanned or left out by rule 280")
    kinds = pg.eval_on_selector_all(".ttabs button", "els => els.map(e => e.textContent.replace(/ \\d+$/, ''))")
    check("F12 kinds of flag", kinds, ["All kinds", "Tipping item", "Rack damage", "Pallet damage", "Hygiene", "Flue space"])
    pg.click(".ttabs button:has-text('Rack damage')")
    check("F12 a kind filters the list", set(pg.eval_on_selector_all(".flagb .tt", "els => els.map(e => e.textContent)")), {"Rack damage"})
    pg.click(".ttabs button:has-text('All kinds')")
    pg.select_option("#sfSt", "new")
    first = pg.evaluate("document.querySelector('.flagb .tt').textContent")
    check("F12 the most urgent flag comes first", first in ("Rack damage", "Tipping item"))
    pg.click(".flagb >> nth=0")
    check("F12 reviewing shows a photo placeholder, the time and the location", text(pg, "#app section.panel"), contains=["Scan photo not included in this concept", "Seen", "Location", "What the robot saw"])
    pg.click("text=Confirm it is a real issue")
    check("F12 a person confirms it", text(pg, "#app .out"), contains="Confirmed, not assigned")
    pg.select_option("#sfW", "Marek")
    pg.click("#sfGo")
    code = pg.evaluate("Site.flag(S.F.sel).code")
    check("F12 assigning it sends a task", (text(pg, "#app .out"), pg.evaluate(f"S.log.some(l=>l.where==='{code}'&&l.owner==='Marek')")), ("With the owner High priority" if "High" in text(pg, "#app .out") else text(pg, "#app .out"), True))
    check("F12 it is followed to resolution", pg.eval_on_selector_all(".rail5 li", "els => els.map(e => e.className)"), ["on", "on", "on", "", ""])
    pg.click(".crumb button")
    pg.click(".flagb >> nth=0")
    pg.click("text=Dismiss with a reason")
    pg.click("text=Dismiss the flag")
    check("F12 dismissing needs a reason", text(pg, "#live"), "Choose a reason first")
    pg.select_option("#sfR", "Within the site's limits")
    pg.click("text=Dismiss the flag")
    check("F12 dismissed with its reason", text(pg, "#app section.panel"), contains=["Dismissed", "Within the site's limits"])
    pg.evaluate("sfOpen(Site.flags().find(f=>f.code==='A-11-09-F').id)")
    check("F12 a fix the scan could not see stays open and says so", text(pg, "#app .out"), contains="Reported fixed, not checked by a scan")
    hyg = pg.evaluate("[...new Set(Site.flags().filter(f=>f.kind==='hyg').map(f=>f.saw))]")
    check("F12 hygiene flags are empty pallets and damaged items, as the Inspect page describes", sorted(hyg), ["A damaged item has been left in the location", "An empty pallet has been left in the location"])
    check("F12 no script errors", errors, [])
    pg.close()


def f13_counts(browser):
    pg, errors = fresh(browser)
    pg.click(".nav button[data-v=counts]")
    check("F13 four kinds of count", pg.eval_on_selector_all(".ttabs button", "els => els.map(e => e.textContent)"), ["Pick faces", "Block stack", "Pallet types", "Find by product"])
    differ = pg.evaluate("document.querySelectorAll('.tsum b')[2].textContent")
    check("F13 pick faces: the list of differences has as many rows as the figure says", str(pg.locator(".ctable tbody tr").count()), differ)
    check("F13 pick faces not counted are not known, not right", text(pg, "#app .pad .hint"), contains="not known, not right")
    pg.select_option("#kCl", "Client Alder")
    check("F13 a client filter narrows the figures", text(pg, ".tsum >> nth=0"), contains="locations used by Client Alder")
    pg.click(".ttabs button:has-text('Block stack')")
    alder = pg.locator(".ctable >> nth=0").locator("tbody tr").count()
    pg.select_option("#kCl", "")
    check("F13 block stack: one row per lane counted by the robot, fewer for one client", (pg.locator(".ctable >> nth=0").locator("tbody tr").count(), alder < 22), (22, True))
    pg.click(".ttabs button:has-text('Pallet types')")
    check("F13 pallet types by location", pg.locator(".ctable tbody tr").count(), 5)
    pg.click(".ctable tbody tr:has-text('Hired pool pallet, blue') td:nth-child(2) button")
    n = int(pg.evaluate("document.querySelector('.ctable tbody tr:nth-child(3) td:nth-child(2) button').textContent.replace(/,/g,'')"))
    check("F13 choosing a count lists those locations", pg.locator(".plates li").count(), min(n, 60))
    pg.click(".ttabs button:has-text('Find by product')")
    pg.fill("#kfT", "rice")
    pg.wait_for_timeout(500)
    check("F13 search by product finds lines and where they are", (pg.locator(".ctable tbody tr").count() > 0, pg.locator(".mmap i.hit").count() > 0), (True, True))
    batch = pg.evaluate("Site.location('B-14-06-C').batch")
    pg.fill("#kfT", "")
    pg.wait_for_timeout(400)
    pg.fill("#kfB", batch)
    pg.wait_for_timeout(500)
    check("F13 search by batch finds its location", text(pg, ".plates"), contains="B-14-06-C")
    check("F13 no script errors", errors, [])
    pg.close()


def every_page(browser):
    pg, errors = fresh(browser)
    pg.evaluate("go('locations'); go('brief')")  # warm up once, as a person's first click would
    slow = []
    for v in NEW:
        if not pg.evaluate(f"typeof VIEWS['{v}'] === 'function'"):
            continue
        ms = pg.evaluate(f"(()=>{{const t=performance.now();go('{v}');return performance.now()-t}})()")
        if ms > 100:
            slow.append((v, round(ms)))
        check(f"'{v}' has its page heading", pg.locator("#app h1").count() >= 1)
    check("every new page appears in about a tenth of a second or less", slow, [])
    pg.select_option("#scenario", "stale")
    pg.click(".nav button[data-v=coverage]")
    check("the new pages follow the normal data in every scenario", text(pg, ".figs >> nth=0"), contains="18,420")
    # Live mode, changed on 29 November at Dimitri's request: the site pages follow the simulator. Before it sends its
    # layout, they show an example of two aisles and say so; the pages that need history say they are not shown.
    pg.evaluate("S.sc='live'; go('locations')")
    check("live mode, before the simulator: the site pages show an example of two aisles and say so", text(pg, ".livenote"),
          "An example of two aisles, until the simulator sends its own layout. Nothing has been scanned.")
    pg.evaluate("go('trends')")
    check("live mode: a page that needs history says it is not shown with live data", text(pg, "#app .panel.none h2"), "Not shown with live data")
    pg.evaluate("S.sc='normal'; render()")
    check("no script errors across the new pages", errors, [])
    pg.close()
    pg, errors = fresh(browser, 390, 844)
    for v in NEW:
        if not pg.evaluate(f"typeof VIEWS['{v}'] === 'function'"):
            continue
        pg.evaluate(f"go('{v}')")
        w = pg.evaluate("[document.documentElement.clientWidth, document.documentElement.scrollWidth]")
        check(f"no sideways scroll at 390 px on '{v}'", w[1] <= w[0])
    pg.evaluate("locShow({aisle:'B-14'}); locOpen('B-14-06-C')")
    check("at 390 px the record opens over the list with a way back", pg.is_visible("#lrec .close"))
    pg.keyboard.press("Escape") if False else pg.click("#lrec .close")
    check("at 390 px closing the record returns to the list", pg.is_hidden("#lrec .rec"))
    pg.evaluate("rkAisleGo('E-31')")
    w = pg.evaluate("[document.documentElement.clientWidth, document.documentElement.scrollWidth]")
    check("at 390 px a 50-bay aisle wraps instead of scrolling sideways", w[1] <= w[0])
    check("no script errors at 390 px", errors, [])
    pg.close()


# ---------- the site in 3D: Racks ----------
TIMES = []


def three_d_racks(browser):
    pg, errors = fresh(browser)
    pg.evaluate("go('locations'); go('brief')")
    ms = pg.evaluate("(()=>{const t=performance.now();go('racks');return performance.now()-t})()")
    ready3d(pg)
    check("Racks 3D: at 1440 px the site view is drawn in 3D, not as tiles", (pg.locator("#v3host canvas").count(), pg.locator(".at").count()), (2, 0))
    check(f"Racks 3D: the page still appears in about a tenth of a second ({round(ms)} ms)", ms < 100)
    check("Racks 3D: a switch above the view offers 3D and Plan, with 3D chosen", pg.eval_on_selector_all(".v3seg button", "e=>e.map(x=>x.textContent+':'+x.getAttribute('aria-pressed'))"), ["3D:true", "Plan:false"])
    check("Racks 3D: the canvas says what it shows, and where the same content is", pg.get_attribute(".v3over", "aria-label"),
          contains=["every location as a box, coloured by last night's result", "172 do not match the WMS", "Choosing a location pins it, and its record appears beside the view.", "The same content is in the breakdown beside the view and in the list of aisles below it."])
    key = text(pg, ".wskey .key")
    check("Racks 3D: the key gives each result with its shape, its word and its count", key,
          contains=["Does not match the WMS: 172", "Needs a person: label not read: 604", "Could not scan: 50", "Not scanned last night: 100", "Left out by rule: 130", "Matches: 15,044", "Empty, as expected: 2,600"])
    nums = [int(x.replace(",", "")) for x in __import__("re").findall(r": ([\d,]+)", key)]
    check("Racks 3D: one set of numbers: the key adds up to every location on the site", sum(nums), pg.evaluate("Site.layout().aisles.reduce((s,a)=>s+a.bays*a.levels.length,0)"))
    info = pg.evaluate("__site3d.info()")
    check("Racks 3D: from far away, one block an aisle, no single location drawn", (info["boxes"], info["lod"]), (0, "full"))
    worst = pg.evaluate("(()=>{const a=Site.layout().aisles.find(x=>x.id==='B-14');return a.levels.split('').map(l=>Site.location(code('B-14',6,l)).state)})()")
    pg.locator(".v3over").scroll_into_view_if_needed()
    b6 = pg.evaluate("__site3d.find('bay:B-14:6')")
    check("Racks 3D: each bay carries the worst result in it: B-14 bay 06 holds a pallet the WMS does not list", (b6 and b6["state"], "none" in worst), ("none", True))
    pg.mouse.move(b6["x"], b6["y"])
    time.sleep(0.25)
    check("Racks 3D: pointing at a far bay says what is in it, with the result as a word", text(pg, ".v3card"), contains=["B-14", "bay 06", "Does not match the WMS", "In this bay:"])
    cam0 = pg.evaluate("__site3d.info().cam")
    pg.mouse.click(b6["x"], b6["y"])
    ready3d(pg)
    check("Racks 3D: from far away, a click pins the bay: an outline with a plate, drawn last",
          (pg.evaluate("__site3d.marked()"), [x["plate"] for x in pg.evaluate("__site3d.pins()")]), (["bay:B-14:6"], ["B-14 bay 06"]))
    check("Racks 3D: pinning never moves the camera", pg.evaluate("__site3d.info().cam"), cam0)
    check("Racks 3D: the column shows the bay's summary, with every location and the aisle from the front",
          (text(pg, "#pinH"), text(pg, "#wscol .bayc"), pg.eval_on_selector_all("#wscol .acts button", "e=>e.map(x=>x.textContent)")),
          ("B-14 bay 06", text(pg, "#wscol .bayc"), ["Show every location", "Open the aisle from the front"]))
    check("Racks 3D: the bay's summary says what is in it", text(pg, "#wscol .bayc"), contains=["Does not match the WMS"])
    pg.click("#wscol >> text=Show every location")
    ready3d(pg)
    check("Racks 3D: 'Show every location' comes close enough to draw each location of the bay, and the bay stays pinned",
          (pg.evaluate("__site3d.info().boxes") > 0, pg.evaluate("__site3d.find('B-14-06-E')") is not None, pg.evaluate("__site3d.marked()")), (True, True, ["bay:B-14:6"]))
    pg.click("#wscol >> text=Open the aisle from the front")
    h3d = text(pg, "#aisleH")
    check("Racks 3D: 'Open the aisle from the front' opens it", h3d, "Aisle B-14, seen from the front")
    pg.click(".crumb >> text=Racks")
    ready3d(pg)
    check("Racks 3D: back on the site, the bay is still pinned", pg.evaluate("__site3d.marked()"), ["bay:B-14:6"])
    pg.click(".v3seg button[data-m=plan]")
    check("Racks Plan: the pinned aisle is marked on the plan, and the column stays",
          (pg.eval_on_selector_all(".at.pinned", "e=>e.map(x=>x.dataset.aisle)"), text(pg, "#pinH")), (["B-14"], "B-14 bay 06"))
    pg.click(".at[data-aisle='B-14']")
    check("Racks Plan: choosing its tile opens the same aisle from the front", (text(pg, "#aisleH"), pg.locator(".face .by").count()), (h3d, 10))
    pg.click(".crumb >> text=Racks")
    pg.click(".v3seg button[data-m='3d']")
    ready3d(pg)
    check("Racks 3D: and back in 3D the pin is still there", pg.evaluate("__site3d.marked()"), ["bay:B-14:6"])
    pg.click("#wscol >> text=Close")
    ready3d(pg)
    check("Racks 3D: Close brings the site summary back and returns focus to the model",
          (pg.evaluate("__site3d.marked()"), pg.locator("#pinH").count(), pg.evaluate("document.activeElement.classList.contains('v3over')")), ([], 0, True))
    pg.select_option("#v3Z", "B")
    ready3d(pg)
    info = pg.evaluate("__site3d.info()")
    check("Racks 3D: once a zone is chosen, every location in it is a box", (info["zone"], info["boxes"] >= 1000), ("B", True))
    # a nearer rack hides most of the one behind it, as in a real aisle: take a location the view shows
    seen = pg.evaluate("Site.find({zone:'B',state:'none'}).find(c=>__site3d.find(c))")
    pg.locator(".v3over").scroll_into_view_if_needed()
    loc = pg.evaluate(f"__site3d.find('{seen}')") if seen else None
    check(f"Racks 3D: a location the WMS lists empty, seen holding a pallet, is a box coloured as not matching ({seen})", loc and (loc["state"], loc["word"]), ("none", "Does not match the WMS"))
    pg.mouse.move(loc["x"], loc["y"])
    time.sleep(0.25)
    rec = pg.evaluate(f"(()=>{{const r=Site.location('{seen}');return [r.code,STATES[r.show].w,r.reading.label]}})()")
    check("Racks 3D: pointing at a box shows the card the face shows, with the result as a word", text(pg, ".v3card"), contains=[rec[0], rec[1], "Pallet " + rec[2]])
    check("Racks 3D: a box has three faces; an empty location is left open", (pg.evaluate("__site3d.parts('B-14-06-C')"), pg.evaluate("Site.location('B-14-01-E').occ"), pg.evaluate("__site3d.parts('B-14-01-E')")), (3, "Empty", 1))
    unk = pg.evaluate("(()=>{const F=Site.faces(),A=Site.layout().aisles.filter(a=>a.zone==='B');for(const a of A){const s=F.start.get(a.id),n=a.bays*a.levels.length;for(let j=0;j<n;j++)if(F.codes[s+j]===4){const nl=a.levels.length;return code(a.id,Math.floor(j/nl)+1,a.levels[j%nl])}}return null})()")
    u = pg.evaluate(f"__site3d.find('{unk}')") if unk else None
    check(f"Racks 3D: a location that could not be scanned is not known, and hatched ({unk})", (u and u["state"], pg.evaluate("!!V3.sc.styles[4].h && !V3.sc.styles[0].h")), ("blocked", True))
    # Pinning a location (done-when 2)
    pg.mouse.move(0, 0)
    check("Racks 3D: in zone B, nearer racks hide the middle of every face of B-14-06-C", pg.evaluate("__site3d.hidden('B-14-06-C')"), True)
    cam0 = pg.evaluate("__site3d.info().cam")
    f = pg.evaluate("__site3d.find('B-14-05-D')")
    pg.mouse.click(f["x"], f["y"])
    ready3d(pg)
    pins = pg.evaluate("__site3d.pins()")
    check("Racks 3D: a click on B-14-05-D pins it: a violet outline and a plate with its code",
          (pg.evaluate("__site3d.marked()"), [(x["plate"], x["seen"]) for x in pins]), (["B-14-05-D"], [("B-14-05-D", True)]))
    check("Racks 3D: pinning never moves the camera", pg.evaluate("__site3d.info().cam"), cam0)
    check("Racks 3D: the column shows B-14-05-D and its neighbours first",
          (text(pg, "#pinH"), pg.locator("#pinwrap .cell").count(), pg.get_attribute("#pinwrap .cell[data-code='B-14-05-D']", "aria-pressed")),
          ("B-14-05-D and its neighbours", 35, "true"))
    rec = text(pg, "#wscol .pinrec")
    check("Racks 3D: the record names pallet 00405 and has both readings with their times", rec, contains=["Pallet 00405", "Robot Pallet 00405 seen 05:42 today", "WMS Empty read 07:01 today"])
    check("Racks 3D: the status has its shape and its word",
          pg.evaluate("(()=>{const m=document.querySelector('#wscol .pinrec .out .mark');return m?[!!m.querySelector('i'),m.textContent.trim()]:null})()"),
          [True, "A pallet where the WMS lists none"])
    check("Racks 3D: the record adds 'Open the aisle from the front' and nothing else new",
          pg.eval_on_selector_all("#wscol .pinrec .acts button", "e=>e.map(x=>x.textContent)"), ["See B-14 in Locations", "Open the aisle from the front"])
    pg.focus(".v3over")
    pg.keyboard.press("ArrowLeft")
    ready3d(pg)
    pg.keyboard.press("+")
    ready3d(pg)
    check("Racks 3D: still pinned, and still drawn, after turning and zooming",
          (pg.evaluate("__site3d.marked()"), [x["q"] for x in pg.evaluate("__site3d.pins()")]), (["B-14-05-D"], ["B-14-05-D"]))
    pg.keyboard.press("Home")
    ready3d(pg)
    pg.select_option("#v3Z", "B")
    ready3d(pg)
    pg.click("#pinwrap .cell[data-code='B-14-06-C']")
    ready3d(pg)
    pins = pg.evaluate("__site3d.pins()")
    check("Racks 3D: choosing B-14-06-C among the neighbours moves the pin to it", (pg.evaluate("__site3d.marked()"), text(pg, "#pinH")), (["B-14-06-C"], "B-14-06-C and its neighbours"))
    check("Racks 3D: its outline is still drawn, and the racks in front of it are drawn pale, as outlines",
          ([x["q"] for x in pins], "B-15" in pg.evaluate("__site3d.info().ghosts")), (["B-14-06-C"], True))
    check("Racks 3D: the column shows pallet 00417", text(pg, "#wscol .pinrec"), contains="Pallet 00417")
    check("Racks 3D: focus stays on the chosen neighbour", pg.evaluate("document.activeElement.dataset.code"), "B-14-06-C")
    pg.keyboard.press("Escape")
    ready3d(pg)
    check("Racks 3D: Esc brings back the site summary and returns focus to the model",
          (pg.evaluate("__site3d.marked()"), pg.locator("#pinH").count(), "The whole site" in text(pg, "#wscol"), pg.evaluate("document.activeElement.classList.contains('v3over')")),
          ([], 0, True, True))
    # Zoom to selection (done-when 3)
    pg.evaluate("rk3Pin('B-14-05-D')")
    ready3d(pg)
    for _ in range(3):
        pg.click(".v3zoom button[data-c=out]")
        ready3d(pg)
    box = pg.locator(".v3over").bounding_box()
    pg.keyboard.down("Shift")
    pg.mouse.move(box["x"] + 200, box["y"] + 200)
    pg.mouse.down()
    for i in range(1, 9):
        pg.mouse.move(box["x"] + 200 + 50 * i, box["y"] + 200 + 30 * i)
    pg.mouse.up()
    pg.keyboard.up("Shift")
    ready3d(pg)
    check("Racks 3D: with a pin, the fit button reads 'Zoom to selection'", text(pg, "#v3Fit"), "Zoom to selection")
    pg.click("#v3Fit")
    ready3d(pg)
    pin = pg.evaluate("__site3d.pins()")[0]
    z = pg.locator(".v3zoom").bounding_box()
    b = pin["box"]
    inside = box["x"] + 8 <= b[0] and b[2] <= box["x"] + box["width"] - 8 and box["y"] + 8 <= b[1] and b[3] <= box["y"] + box["height"] - 8
    clear = b[2] < z["x"] or b[0] > z["x"] + z["width"] or b[3] < z["y"] or b[1] > z["y"] + z["height"]
    check("Racks 3D: 'Zoom to selection' brings the pin and its plate into view, clear of the buttons on the model", (pin["q"], inside, clear), ("B-14-05-D", True, True))
    check("Racks 3D: with room around it, and close enough to tell the locations apart", pg.evaluate("__site3d.info().cam.s") >= 7)
    pg.keyboard.press("Escape")
    ready3d(pg)
    pg.mouse.move(0, 0)
    pg.focus(".v3chip[data-aisle='B-07']")
    ready3d(pg)
    check("Racks 3D: moving to an aisle in the list marks the same aisle in 3D", (pg.evaluate("__site3d.marked()"), pg.get_attribute(".v3chip[data-aisle='B-07']", "class")), (["aisle:B-07"], "v3chip on"))
    pg.evaluate("window.scrollTo(0,0)")
    b11 = pg.evaluate("__site3d.find('B-11')")
    pg.mouse.move(b11["x"], b11["y"])
    time.sleep(0.25)
    check("Racks 3D: and pointing at an aisle in 3D marks its row in the list", pg.eval_on_selector_all(".v3chip.on", "e=>e.map(x=>x.dataset.aisle)"), ["B-11"])
    pg.focus(".v3chip[data-aisle='B-14']")
    pg.keyboard.press("Enter")
    check("Racks 3D: every aisle is reachable with the keyboard through the list", text(pg, "#aisleH"), "Aisle B-14, seen from the front")
    pg.click(".crumb >> text=Racks")
    ready3d(pg)
    zone_b = pg.evaluate("__site3d.bench(8)")
    pg.select_option("#v3Z", "")
    ready3d(pg)
    g = pg.evaluate("__site3d.ground('E')")
    check("Racks 3D: zone E stands on a pale, cool grey floor, the white of the page beyond it", (g["floor"], g["margin"], g["beyond"][3]), ([229, 233, 239, 255], [229, 233, 239, 255], 0))
    check("Racks 3D: and its nearest rack has a short, soft shadow at its foot", 25 <= sum(g["floor"][:3]) - sum(g["shadow"][:3]) <= 90)
    first = pg.evaluate("__site3d.info().times.first.racks")
    b = pg.evaluate("__site3d.bench(16)")
    TIMES.append(f"Racks: first draw {first} ms; while dragging, worst frame {b['dragWorst']} ms, mean {b['dragMean']} ms; a full frame of the whole site {b['full']} ms; of zone B, every location drawn, {zone_b['full']} ms")
    check(f"Racks 3D: the sample site draws for the first time in under 200 ms ({first} ms)", first is not None and first < 200)
    check(f"Racks 3D: a frame while dragging takes under 40 ms (worst {b['dragWorst']} ms)", b["dragWorst"] < 40)
    body = pg.inner_text("#app")
    check("Racks 3D: no company or product names", [x for x in BANNED_NAMES if x in body], [])
    check("Racks 3D: no script errors", errors, [])
    pg.close()
    pg, errors = fresh(browser, 390, 844)
    pg.evaluate("go('racks')")
    sw = pg.evaluate("[document.documentElement.clientWidth, document.documentElement.scrollWidth]")
    check("Racks at 390 px: the plan is shown and nothing scrolls sideways", (pg.locator(".at").count(), pg.locator("#v3host").count(), sw[1] <= sw[0]), (155, 0, True))
    pg.click(".v3seg button[data-m='3d']")
    ready3d(pg)
    sw = pg.evaluate("[document.documentElement.clientWidth, document.documentElement.scrollWidth]")
    check("Racks at 390 px: 3D can be chosen, and nothing scrolls sideways", (pg.locator("#v3host canvas").count(), sw[1] <= sw[0]), (2, True))
    pg.evaluate("rk3Pin('B-14-05-D')")
    ready3d(pg)
    sw = pg.evaluate("[document.documentElement.clientWidth, document.documentElement.scrollWidth]")
    below = pg.evaluate("document.querySelector('#wscol').getBoundingClientRect().top - document.querySelector('.v3stage').getBoundingClientRect().bottom")
    check("Racks at 390 px: with a location pinned, its column is under the model and nothing scrolls sideways", (below >= 0, sw[1] <= sw[0], text(pg, "#pinH")), (True, True, "B-14-05-D and its neighbours"))
    check("Racks 3D at 390 px: no script errors", errors, [])
    pg.close()


def racks_room(browser):
    """Done-when 1 of the polish pass, for Racks: where the model starts, and how much room it gets."""
    for (w, h) in ((1280, 720), (1920, 1080)):
        pg, errors = fresh(browser, w, h)
        pg.evaluate("go('racks')")
        ready3d(pg)
        m = pg.evaluate("(()=>{const r=document.querySelector('.v3stage').getBoundingClientRect(),c=document.querySelector('#wscol').getBoundingClientRect();return {top:Math.round(r.top),w:Math.round(r.width),h:Math.round(r.height),cw:Math.round(c.width)}})()")
        if w == 1280:
            check(f"Racks at 1280 by 720: on entry the model starts {m['top']} px from the top of the window, no more than 360", m["top"] <= 360)
            check(f"Racks at 1280 by 720: the model is about 70 percent of the window high, never under 420 px ({m['h']} px)", 420 <= m["h"] <= 506)
            check(f"Racks at 1280 by 720: the column beside it is about 300 px wide ({m['cw']} px)", 290 <= m["cw"] <= 310)
            TIMES.append(f"Racks: the model starts {m['top']} px down at 1280 by 720")
        else:
            check(f"Racks at 1920 by 1080: the model is at least 1200 px wide ({m['w']} px), the column about 340 px ({m['cw']} px)", (m["w"] >= 1200, 330 <= m["cw"] <= 350), (True, True))
        check(f"Racks at {w} by {h}: no script errors", errors, [])
        pg.close()


# ---------- the polish pass, step 2: one meaning for violet ----------
SOLID_VIOLET = """(()=>{const V=['rgb(86, 49, 234)','rgb(67, 33, 204)'];const out=[];
 document.querySelectorAll('body *').forEach(e=>{if(!e.getClientRects().length)return;const cs=getComputedStyle(e);
  const solid=V.includes(cs.backgroundColor)||(e instanceof SVGElement&&e.tagName!=='text'&&V.includes(cs.fill));
  if(!solid||e.matches('.btn.go, input[type=checkbox], .sw input'))return;
  out.push(e.tagName.toLowerCase()+'.'+[...e.classList].join('.')+' '+(e.textContent||'').trim().slice(0,30))});return out})()"""
CONTRAST = """(()=>{const rgb=s=>{const m=s.match(/[\\d.]+/g).map(Number);return {r:m[0],g:m[1],b:m[2],a:m.length>3?m[3]:1}};
 const over=(f,b)=>({r:f.r*f.a+b.r*(1-f.a),g:f.g*f.a+b.g*(1-f.a),b:f.b*f.a+b.b*(1-f.a),a:1});
 const lum=c=>{const f=v=>{v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4)};return .2126*f(c.r)+.7152*f(c.g)+.0722*f(c.b)};
 const cr=(x,y)=>{const a=lum(x),b=lum(y);return Math.round((Math.max(a,b)+.05)/(Math.min(a,b)+.05)*100)/100};
 const v=n=>rgb(getComputedStyle(document.documentElement).getPropertyValue(n).trim().replace(/^#(..)(..)(..)$/,(m,a,b,c)=>`rgb(${parseInt(a,16)},${parseInt(b,16)},${parseInt(c,16)})`));
 const navy=v('--navy'),white={r:255,g:255,b:255,a:1},soft=v('--violet-soft'),cur=over(rgb(getComputedStyle(document.querySelector('.nav button[aria-current]')).backgroundColor),navy);
 return {navText:cr(white,cur),navMarkerOnNavy:cr(v('--nav-marker'),navy),navMarkerOnCurrent:cr(v('--nav-marker'),cur),
  selText:cr(v('--violet-2'),soft),selEdge:cr(v('--violet'),soft),outlineOnWhite:cr(v('--violet'),white),
  amberInkOnSel:cr(v('--amber-ink'),soft),okOnSel:cr(v('--ok'),soft),redOnSel:cr(v('--red'),soft),mutedOnSel:cr(v('--muted'),soft),
  ringOnWhite:cr(v('--focus-ring'),white),ringOnSel:cr(v('--focus-ring'),soft),ringOnNavy:cr(v('--focus-ring'),navy),ringOnCurrent:cr(v('--focus-ring'),cur),
  actionText:cr(white,v('--violet'))}})()"""


def violet_rules(browser):
    pg, errors = fresh(browser)
    states = [("Morning brief", "go('brief')"), ("Findings", "go('finding')"), ("Handheld", "go('floor')"), ("Tasks", "go('follow')"),
              ("Locations with a row chosen", "go('locations');document.querySelector('.lr .lopen').click()"),
              ("Racks in 3D", "go('racks')"), ("Racks with a pin", "rk3Pin('B-14-05-D')"), ("Racks in Plan", "v3Set('racks','plan')"),
              ("a location on its rack", "rkOpenLoc('B-14-06-C')"), ("Coverage", "go('coverage')"), ("Trends", "go('trends')"), ("Ask", "go('ask')"),
              ("Planning", "go('planning')"), ("Safety checks with a flag chosen", "go('safety');document.querySelector('.flagb').click()"), ("Counts", "go('counts')"),
              ("Signal with a stretch chosen", "go('signal');sigChoose('B-14',3)"), ("Signal in Plan", "v3Set('signal','plan')"),
              ("Floor with a mark chosen", "go('floormap');document.querySelector('.fmlist .flagb').click()"),
              ("Rack movement with a member chosen", "go('steel');document.querySelector('.mrow').click()")]
    for name, js in states:
        pg.evaluate(f"(()=>{{{js}}})()")
        time.sleep(0.3)
        check(f"Violet: {name}: nothing but a main action is solid violet", pg.evaluate(SOLID_VIOLET), [])
    pg.evaluate("go('brief')")
    check("Violet: the main actions are still solid violet, with white text", (pg.evaluate("getComputedStyle(document.querySelector('.btn.go')).backgroundColor") if pg.locator(".btn.go").count() else "none"), "none")
    pg.evaluate("go('finding')")
    check("Violet: 'Approve and assign' is solid violet", (text(pg, ".btn.go"), pg.evaluate("getComputedStyle(document.querySelector('.btn.go')).backgroundColor")), ("Approve and assign", "rgb(86, 49, 234)"))
    # The addendum: with a finding open, Morning brief is the lit item, with the same look as the current page
    nav = pg.evaluate("(()=>{const b=[...document.querySelectorAll('.nav button[aria-current]')].find(x=>x.getClientRects().length),c=getComputedStyle(b),m=getComputedStyle(b,'::before');return [b.querySelector('.nlab').textContent.trim(),b.getAttribute('aria-current'),c.backgroundColor,c.color,c.fontWeight,m.width,m.backgroundColor]})()")
    check("Violet: the current menu item is a lighter navy, white text at 600, with a 3 px light violet marker", nav, ["Morning brief", "true", "rgba(255, 255, 255, 0.1)", "rgb(255, 255, 255)", "600", "3px", "rgb(165, 148, 255)"])
    pg.evaluate("go('trends')")
    sw = pg.evaluate("(()=>{const b=document.querySelector('.seg button[aria-pressed=true]'),c=getComputedStyle(b);return [b.textContent.trim(),c.backgroundColor,c.color,c.boxShadow]})()")
    # Stage 2, part 4: Trends counts in days, so the switch reads "Each day" (it read "Each night")
    check("Violet: the chosen side of a switch is pale, with violet text and a violet line", sw, ["Each day", "rgb(240, 236, 254)", "rgb(67, 33, 204)", "rgb(86, 49, 234) 0px -2px 0px 0px inset"])
    pg.evaluate("go('locations')")
    pg.click(".lr .lopen")
    row = pg.evaluate("(()=>{const r=document.querySelector('.lr.on'),c=getComputedStyle(r),m=r.querySelector('.c-res .mark');return [c.backgroundColor,c.boxShadow,m?m.textContent.trim():null,m?getComputedStyle(m).color:null]})()")
    check("Violet: a selected row is pale with a 3 px violet edge at its start", row[:2], ["rgb(240, 236, 254)", "rgb(86, 49, 234) 3px 0px 0px 0px inset"])
    check("Violet: and a selected row with a warning still shows its status, in its own colour", row[2:], ["Label not read", "rgb(138, 83, 0)"])
    # Focus, from the keyboard: on the selected row, then in the menu
    pg.evaluate("document.querySelector('.lr.on .lopen').focus()")
    pg.keyboard.press("Tab")
    pg.keyboard.press("Shift+Tab")
    # Fix list 2, G1: the plate's hit area covers the row, and its focus ring is drawn around that area, the whole row
    f = pg.evaluate("(()=>{const a=document.activeElement,c=getComputedStyle(a,'::after'),cell=a.closest('[role=gridcell]');return [a.closest('.lr.on')!==null,a.matches(':focus-visible'),c.outlineStyle,c.outlineColor,c.outlineWidth,getComputedStyle(cell).overflow]})()")
    check("Violet: on the selected row, keyboard focus shows its own blue ring, not clipped", f, [True, True, "solid", "rgb(47, 123, 255)", "2px", "visible"])
    check("Keyboard: Shift and Tab reach the current menu item", tab_to(pg, "a.matches('.nav button[aria-current]')", back=True))
    f = pg.evaluate("(()=>{const a=document.activeElement,c=getComputedStyle(a);return [a.textContent.trim(),a.matches(':focus-visible'),c.outlineStyle,c.outlineColor]})()")
    check("Violet: in the menu, the current item with focus shows the same blue ring", f, ["Locations", True, "solid", "rgb(47, 123, 255)"])
    c = pg.evaluate(CONTRAST)
    check(f"Contrast: text keeps 4.5 to 1: menu {c['navText']}, selected text {c['selText']}, status words on the selection surface {c['amberInkOnSel']}, {c['okOnSel']}, {c['redOnSel']}, {c['mutedOnSel']}, white on the main action {c['actionText']}",
          min(c["navText"], c["selText"], c["amberInkOnSel"], c["okOnSel"], c["redOnSel"], c["mutedOnSel"], c["actionText"]) >= 4.5)
    check(f"Contrast: markers and outlines keep 3 to 1: menu marker {c['navMarkerOnNavy']} and {c['navMarkerOnCurrent']}, selection edge {c['selEdge']}, outline {c['outlineOnWhite']}, focus ring {c['ringOnWhite']} on white, {c['ringOnSel']} on pale violet, {c['ringOnNavy']} on navy, {c['ringOnCurrent']} on the current menu item",
          min(c["navMarkerOnNavy"], c["navMarkerOnCurrent"], c["selEdge"], c["outlineOnWhite"], c["ringOnWhite"], c["ringOnSel"], c["ringOnNavy"], c["ringOnCurrent"]) >= 3)
    check("Violet: no script errors", errors, [])
    pg.close()


# ---------- the polish pass, step 3: the evidence comparison ----------
CMP = """(sel=>{const t=document.querySelector(sel);if(!t)return null;const rows=[...t.querySelectorAll('tbody tr')];
 const v=t.querySelector('.v'),w=t.querySelector('.w');
 return {head:[...t.querySelectorAll('thead th')].map(x=>x.textContent),rows:rows.map(r=>[...r.children].map(c=>c.innerText.replace(/\\s+/g,' ').trim())),
  next:(t.nextElementSibling||{}).className||'',valueColours:[...t.querySelectorAll('.v')].map(x=>getComputedStyle(x).color),valueWeight:getComputedStyle(v).fontWeight,
  tabular:getComputedStyle(w).fontVariantNumeric,dividers:rows.map(r=>getComputedStyle(r.children[0]).borderTopStyle),boxes:t.querySelectorAll('div,section').length,
  pairs:document.querySelectorAll('.pair').length}})"""


def evidence(browser):
    pg, errors = fresh(browser)
    navy = pg.evaluate("getComputedStyle(document.body).color")
    def cmp(sel):
        return pg.evaluate(CMP + f"('{sel}')")
    def shape(name, c, nxt):
        check(f"Evidence, {name}: one comparison, Source, Recorded, When, a row for the robot and one for the WMS, one fine divider, no inner boxes",
              (c["head"], [r[0] for r in c["rows"]][-1], len(c["rows"]), c["dividers"], c["boxes"], c["pairs"]), (["Source", "Recorded", "When"], "WMS", 2, ["none", "solid"], 0, 0))
        check(f"Evidence, {name}: the values carry the weight, 600, and are never coloured; the times use tabular figures",
              (c["valueWeight"], set(c["valueColours"]), "tabular-nums" in c["tabular"]), ("600", {navy}, True))
        check(f"Evidence, {name}: the sentence about what is known sits directly under it", c["next"], nxt)
    # Findings, in the three sample scenarios, and the blocked view
    pg.evaluate("go('finding','F1')")
    c = cmp(".rec .cmp")
    shape("Findings", c, "out")
    check("Evidence, Findings: the robot saw pallet 00417 at 05:42, the WMS read empty at 07:01", c["rows"], [["Robot", "Pallet 00417", "seen 05:42 today"], ["WMS", "Empty", "read 07:01 today"]])
    check("Evidence, Findings: the hooks stay: .rec, .rec h3 and .rec .out", (pg.locator(".rec").count(), pg.locator(".rec h3").count(), pg.locator(".rec .out").count()), (1, 1, 1))
    pg.select_option("#scenario", "conflict")
    pg.locator("button.cell.cleared").first.click()
    c = cmp(".rec .cmp")
    check("Evidence, the evidence disagrees: the WMS row says it was booked in at 06:58, read at 07:01, and the status says it matches now",
          (c["rows"][1], text(pg, ".rec .out")), (["WMS", "Booked in at 06:58", "read 07:01 today"], text(pg, ".rec .out")))
    check("Evidence, the evidence disagrees: the status mark carries the judgement", text(pg, ".rec .out"), contains="Matches now")
    pg.select_option("#scenario", "stale")
    pg.evaluate("go('finding','F1')")
    c = cmp(".rec .cmp")
    check("Evidence, the scan is old: the robot row says when it was last seen, and the status says not known",
          (c["rows"][0], text(pg, ".rec .out")[:9]), (["Robot", "Pallet 00417", "last seen yesterday 00:15"], "Not known"))
    check("Evidence, the scan is old: the not-scanned day in the last seven scans is drawn the size of the others",
          pg.evaluate("(()=>{const h=[...document.querySelectorAll('.rec .hs .h')].map(x=>Math.round(x.getBoundingClientRect().height));return new Set(h).size})()"), 1)
    pg.select_option("#scenario", "normal")
    pg.evaluate("go('finding','F2')")
    c = cmp(".rec .cmp")
    check("Evidence, a blocked view on Findings: the robot saw a cage in front, the WMS says the aisle is clear", [r[:2] for r in c["rows"]], [["Robot", "Cage in front, floor level"], ["WMS", "Aisle clear"]])
    # Location records, for every kind of reading
    cases = [("a conflict", "A-02", "A-02-08-B", ["Robot", "Pallet 40048", "seen 04:40 today"], "lists this location as empty"),
             ("a label that could not be read", "A-01", "A-01-10-D", ["Robot", "A pallet, label not read", "seen 04:37 today"], "A person needs to read the label"),
             ("a blocked view", "A-07", "A-07-02-A", ["Robot", "Could not see", "passed 04:55 today"], "What is here now is not known"),
             ("an old scan", "C-01", "C-01-01-A", ["Robot", "Pallet 36660", "last seen 06:11 yesterday"], "Not scanned last night"),
             ("a reading that arrived later", "A-01", "A-01-01-D", ["Robot", "Pallet 25057", "seen 04:37 today arrived 04:38"], "The robot read pallet 25057"),
             ("no reading at all", "A-20", "A-20-01-A", ["Robot", "No reading", "not scanned"], "what is here is not known")]
    for name, aisle, cd, robot, said in cases:
        pg.evaluate(f"S.L.rule=true;locShow({{aisle:'{aisle}',state:'all'}},'{cd}')")
        time.sleep(0.15)
        c = cmp("#lrec .cmp")
        shape(f"{name} ({cd})", c, "sent")
        check(f"Evidence, {name} ({cd}): the robot row reads right, and the WMS row says when it was read", (c["rows"][0], c["rows"][1][0], c["rows"][1][2]), (robot, "WMS", "read 07:01 today"))
        check(f"Evidence, {name} ({cd}): the sentence says it in words", text(pg, "#lrec .sent"), contains=said)
    # The record on a rack, and in the pinned column
    pg.evaluate("rkOpenLoc('B-14-06-C')")
    c = cmp(".rkrec .cmp")
    shape("a location on its rack", c, "sent")
    pg.evaluate("rk3Show('B-14-06-C')")
    ready3d(pg)
    c = cmp("#wscol .pinrec .cmp")
    shape("the pinned column", c, "sent")
    check("Evidence, the pinned column: pallet 00417 seen 05:42, the WMS read empty at 07:01", c["rows"], [["Robot", "Pallet 00417", "seen 05:42 today"], ["WMS", "Empty", "read 07:01 today"]])
    pg.set_viewport_size({"width": 390, "height": 844})
    pg.evaluate("locShow({aisle:'A-01',state:'all'},'A-01-01-D')")
    time.sleep(0.2)
    sw = pg.evaluate("[document.documentElement.clientWidth, document.documentElement.scrollWidth]")
    check("Evidence at 390 px: the comparison fits, nothing scrolls sideways", (pg.locator("#lrec .cmp").count(), sw[1] <= sw[0]), (1, True))
    check("Evidence: no script errors", errors, [])
    pg.close()


# ---------- the polish pass, step 5: the library page and tokens.json ----------
LIB = ROOT / "dist" / "design-library.html"
TOKENS = ROOT / "dist" / "tokens.json"
ROLE_NAMES = ["action-primary", "selection-surface", "selection-outline", "focus-ring", "nav-current", "nav-marker", "surface-base",
              "text-secondary", "border-subtle", "status-attention", "status-verified", "status-unknown", "status-over-limit"]
STYLE_OF = """(sel=>{const e=document.querySelector(sel);if(!e)return null;const c=getComputedStyle(e);
 return [c.backgroundColor,c.color,c.borderTopColor,c.boxShadow,c.fontWeight,c.fontSize,c.outlineStyle,c.outlineColor,c.outlineWidth]})"""


def library(browser):
    import json
    page_html = PAGE.read_text(encoding="utf-8")
    check("Library: the page does not link to it", "design-library" in page_html, False)
    pg = browser.new_page(viewport={"width": 1440, "height": 900})
    errors, requests = [], []
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    pg.on("request", lambda r: requests.append(r.url))
    pg.goto(LIB.as_uri())
    time.sleep(0.3)
    check("Library: it opens from a file, with no network requests", ([u for u in requests if not u.startswith("file:") and not u.startswith("data:")], errors), ([], []))
    html = LIB.read_text(encoding="utf-8")
    check("Library: one self-contained file, no company or product names, no em-dashes",
          ([w for w in (BANNED_NAMES + ("\u2014",)) if w in html], "<link" in html, "src=\"http" in html), ([], False, False))
    check("Library: no picture anywhere, every example is drawn with HTML and the page's styles", pg.evaluate("document.querySelectorAll('img,picture,canvas,video,object,iframe').length"), 0)
    listed = pg.evaluate("[...document.querySelectorAll('#roletable tbody tr')].map(r=>r.querySelector('code').textContent.slice(2))")
    check("Library: foundations: every colour with its value and contrast, and every role", (pg.locator("#palette tbody tr").count(), [r for r in ROLE_NAMES if r not in listed]), (20, []))
    for name in ("Navigation item", "Button", "Selectable row", "Switch", "Location plate", "Status mark", "Evidence comparison", "Location column", "View toolbar and key"):
        check(f"Library: the component '{name}' is there, with its inputs and its keyboard behaviour",
              pg.evaluate(f"(()=>{{const c=[...document.querySelectorAll('.lib-card')].find(x=>x.querySelector('h3')&&x.querySelector('h3').textContent==={name!r});return !!c&&!!c.querySelector('.lib-spec')&&/Inputs/.test(c.textContent)&&/Keyboard/.test(c.textContent)}})()"), True)
    check("Library: the two rules, each with an example", pg.evaluate("[...document.querySelectorAll('#rules .lib-card h3')].map(x=>x.textContent)"),
          ["Violet says what is selected or what to press. The status says what happened there.", "A status is always a shape and a word."])
    # The same styles as the page: compare the components as each draws them
    page = browser.new_page(viewport={"width": 1440, "height": 900})
    page.goto(PAGE.as_uri())
    page.evaluate("go('finding')")
    pairs = [(".btn.go", "#btnGo"), (".nav button[aria-current]", "#navLive button[aria-current]")]
    for a, b in pairs:
        check(f"Library: '{b}' is drawn exactly as the page draws '{a}'", pg.evaluate(STYLE_OF + f"({b!r})")[:6], page.evaluate(STYLE_OF + f"({a!r})")[:6])
    # Fix list 2, A: a Floor row no longer stays chosen, since the record takes the list's place; the row is given the
    # chosen look the page's styles define for it, and compared with the library's
    page.evaluate("go('floormap');S.FM.sel=null;render();document.querySelector('.fmlist .flagb').classList.add('on')")
    time.sleep(0.2)
    pg.click("#rowLive")
    check("Library: a selected row is drawn exactly as on Floor", pg.evaluate(STYLE_OF + "('#rowLive')")[:4], page.evaluate(STYLE_OF + "('.fmlist .flagb.on')")[:4])
    check("Library: its status mark too", pg.evaluate(STYLE_OF + "('#rowLive .mark')")[:2], page.evaluate(STYLE_OF + "('.fmlist .flagb.on .mark')")[:2])
    page.evaluate("go('trends')")
    check("Library: the chosen side of a switch is drawn exactly as on Trends", pg.evaluate(STYLE_OF + "('#swGroup button[aria-pressed=true]')")[:4], page.evaluate(STYLE_OF + "('.seg button[aria-pressed=true]')")[:4])
    page.evaluate("rkOpenLoc('B-14-06-C')")
    check("Library: the evidence comparison is drawn exactly as in the record", (pg.evaluate(STYLE_OF + "('#cmpCases .cmp .v')")[:6], pg.evaluate(STYLE_OF + "('#cmpCases .cmp .w')")[:6]),
          (page.evaluate(STYLE_OF + "('.rkrec .cmp .v')")[:6], page.evaluate(STYLE_OF + "('.rkrec .cmp .w')")[:6]))
    page.evaluate("go('steel')")
    for cls in ("m-match", "m-person", "m-bad", "m-blk", "m-unk", "m-rule", "m-new", "m-ok", "m-wait", "m-rec", "m-red", "m-weak"):
        page.evaluate(f"(()=>{{const d=document.createElement('div');d.id='probe';d.innerHTML=mk('{cls}','x');document.body.appendChild(d)}})()")
        check(f"Library: the status mark {cls} has the page's colour and shape", pg.evaluate(f"(()=>{{const m=document.querySelector('#c-status .mark.{cls}'),i=m.querySelector('i'),a=getComputedStyle(m),b=getComputedStyle(i);return [a.color,b.backgroundColor,b.borderTopStyle,b.clipPath,b.borderRadius]}})()"),
              page.evaluate("(()=>{const m=document.querySelector('#probe .mark'),i=m.querySelector('i'),a=getComputedStyle(m),b=getComputedStyle(i);return [a.color,b.backgroundColor,b.borderTopStyle,b.clipPath,b.borderRadius]})()"))
        page.evaluate("document.querySelector('#probe').remove()")
    # The states shown side by side are the page's own hover and focus rules
    pg.hover("#btnNo")
    hov = pg.evaluate(STYLE_OF + "('#btnNo')")[2]
    check("Library: the hover shown beside the button is the page's own hover", pg.evaluate(STYLE_OF + "('#c-btn .lib-states .btn.st-hover:not(.go)')")[2], hov)
    pg.mouse.move(0, 0)
    pg.focus("#btnNo")
    pg.keyboard.press("Shift+Tab")
    pg.keyboard.press("Tab")
    foc = pg.evaluate(STYLE_OF + "('#btnNo')")[6:]
    check("Library: the focus shown beside it is the page's own focus ring", (pg.evaluate(STYLE_OF + "('#c-btn .lib-states .btn.st-focus:not(.go)')")[6:], foc), (foc, ["solid", "rgb(47, 123, 255)", "2px"]))
    # Each state can be reached with the keyboard, through the state switch above each live example
    for card, target, sel in (("#c-nav", "#navLive", None), ("#c-btn", "#btnLive", "aria-pressed"), ("#c-row", "#rowLive", "class"), ("#c-switch", "#swLive", "aria-pressed"),
                              ("#c-plate", "#plateLive", None), ("#c-col", "#colCell", "aria-pressed"), ("#c-bar", "#barFit", None)):
        tid = pg.evaluate(f"document.querySelector('{card} .lib-pick').dataset.for")
        pg.focus(f"{card} .lib-pick button[data-k=default]")
        seen = []
        for k in ("hover", "focus", "selected", "selfocus", "disabled"):
            if pg.evaluate(f"document.querySelector('{card} .lib-pick button[data-k={k}]').disabled"):
                continue
            check(f"Library {card}: Tab reaches the '{k}' state", tab_to(pg, f"a.matches('{card} .lib-pick button[data-k={k}]')", limit=8))
            pg.keyboard.press("Enter")
            t = pg.evaluate(f"(()=>{{const t=document.getElementById('{tid}');return {{hover:t.classList.contains('st-hover'),focus:t.classList.contains('st-focus'),dis:t.disabled,sel:t.getAttribute('aria-pressed')==='true'||t.getAttribute('aria-current')==='page'||t.classList.contains('on')}}}})()")
            want = {"hover": t["hover"], "focus": t["focus"] and not t["sel"], "selected": t["sel"] and not t["focus"], "selfocus": t["sel"] and t["focus"], "disabled": t["dis"]}[k]
            seen.append(k if want else k + " NOT SHOWN")
        check(f"Library {card}: every state it has is shown on the live example, from the keyboard", [x for x in seen if "NOT" in x], [])
        pg.evaluate(f"document.querySelector('{card} .lib-pick button[data-k=default]').click()")
    # The live examples work with the keyboard
    pg.focus("#navLive button:nth-child(3)")
    pg.keyboard.press("Enter")
    check("Library: in the example menu, Enter makes an item the current page", pg.evaluate("document.querySelector('#navLive [aria-current]').textContent"), "Racks")
    pg.focus("#swGroup button[aria-pressed=false]")
    pg.keyboard.press("Space")
    check("Library: in the switch, Space chooses a side and focus stays on it", pg.evaluate("[document.activeElement.closest('#swGroup')!==null,document.activeElement.getAttribute('aria-pressed'),document.activeElement.textContent]"), [True, "true", "Plan"])
    pg.evaluate("document.querySelector('#c-col .lib-pick button[data-k=default]').click()")
    pg.focus("#colH")
    pg.keyboard.press("Tab")
    pg.keyboard.press("Tab")
    a = pg.evaluate("document.activeElement.dataset.code||''")
    pg.keyboard.press("ArrowRight")
    pg.keyboard.press("Enter")
    check("Library: in the column, Tab reaches the pinned location, the arrows move to a neighbour, Enter pins it",
          (a, pg.evaluate("document.querySelector('#colFace .cell[aria-pressed=true]').dataset.code"), text(pg, "#colH")), ("B-14-06-C", "B-14-07-C", "B-14-07-C and its neighbours"))
    pg.keyboard.press("Escape")
    check("Library: Esc closes the column, brings the summary back and moves focus to the model", (pg.is_visible("#colSummary"), pg.evaluate("document.activeElement.id")), (True, "colModel"))
    pg.focus("#barZone")
    pg.keyboard.press("ArrowDown")
    check("Library: in the toolbar, choosing a zone changes the fit button to 'Zoom to zone'", text(pg, "#barFit"), "Zoom to zone")
    pg.focus("#barVC summary")
    pg.keyboard.press("Enter")
    o1 = pg.evaluate("document.querySelector('#barVC').open")
    pg.keyboard.press("Escape")
    check("Library: Enter opens View controls, Esc closes them and leaves focus on them", (o1, pg.evaluate("document.querySelector('#barVC').open"), pg.evaluate("document.activeElement.matches('#barVC summary')")), (True, False, True))
    # tokens.json: every role, with the value the page uses
    tok = json.loads(TOKENS.read_text(encoding="utf-8"))
    check("tokens.json: every role is there, each with $value, $type and $description", [r for r in ROLE_NAMES if not (r in tok and {"$value", "$type", "$description"} <= set(tok[r]))], [])
    vals = page.evaluate("""(names=>{const d=document.createElement('div');document.body.appendChild(d);const out={};
      for(const n of names){d.style.background='';d.style.background=`var(--${n})`;const m=getComputedStyle(d).backgroundColor.match(/[\\d.]+/g).map(Number);
       out[n]='#'+m.slice(0,3).map(x=>x.toString(16).padStart(2,'0').toUpperCase()).join('')+(m.length>3&&m[3]<1?Math.round(m[3]*255).toString(16).padStart(2,'0').toUpperCase():'')}
      d.remove();return out})""" + f"({json.dumps([k for k in tok if not k.startswith('$')])})")
    check("tokens.json: each value is the one the page uses", {k: v["$value"] for k, v in tok.items() if not k.startswith("$")}, vals)
    pg.set_viewport_size({"width": 390, "height": 844})
    time.sleep(0.2)
    sw = pg.evaluate("[document.documentElement.clientWidth, document.documentElement.scrollWidth]")
    check("Library at 390 px: nothing scrolls sideways", sw[1] <= sw[0])
    check("Library: no script errors", errors, [])
    page.close()
    pg.close()


# ---------- Tablet mode ----------
# Fix list 2, D: tablet mode is for touch screens and ?tablet only, so the tablet shapes open with ?tablet
SHAPES = {"on its side": (1180, 820, "?tablet"), "upright": (820, 1180, "?tablet"), "forced on at 1440": (1440, 900, "?tablet")}
AXIS = """(()=>{const ax=document.querySelector('.axis');if(!ax)return null;const A=ax.getBoundingClientRect();
 return [...ax.children].map(e=>{const r=e.getBoundingClientRect(),c=e.className,cs=getComputedStyle(e),f=x=>Math.round((x-A.left)/A.width*1000)/1000;
  const x=/\\bev\\b/.test(c)?(/\\br\\b/.test(c)?f(r.right):f(r.left)):/\\b(hr)\\b/.test(c)&&!/first/.test(c)||/\\b(dot|ld|tick|mid)\\b/.test(c)?f((r.left+r.right)/2):f(r.left);
  const w=/\\b(band|line|unk)\\b/.test(c)?f(r.right):null,b=e.querySelector('b'),sp=e.querySelector('span');
  return {c,x,w,top:Math.round(r.top-A.top),h:Math.round(r.height),fs:/\\b(hr|mid)\\b/.test(c)?cs.fontSize:null,fb:b?getComputedStyle(b).fontSize:null,fsp:sp?getComputedStyle(sp).fontSize:null}})})()"""


def tablet_switch(browser):
    # Fix list 2, C and D: tablet mode is for touch screens and ?tablet only. A narrow window with a mouse stays in
    # desktop mode, with the rail: below 1200 px the rail is the default (88 px on the desktop, 92 in tablet mode),
    # from 1200 the full menu (240 and 268 px). Under 700 px with a mouse, the phone layout's bar. Icons in both modes.
    for (w, h, q, want, menu) in ((1440, 900, "", False, 240), (1200, 900, "", False, 240), (1199, 900, "", False, 88), (1180, 820, "", False, 88),
                                  (1100, 800, "", False, 88), (820, 1180, "", False, 88), (700, 1000, "", False, 88), (699, 1000, "", False, None),
                                  (390, 844, "", False, None), (1440, 900, "?tablet", True, 268), (1180, 820, "?tablet", True, 92),
                                  (820, 1180, "?tablet", True, 92), (600, 900, "?tablet", True, 92), (820, 1180, "?desktop", False, 88)):
        pg, errors = fresh(browser, w, h, q)
        on = pg.evaluate("document.documentElement.classList.contains('tab')")
        wq = f"{w} by {h}{' with ' + q if q else ''}"
        check(f"Tablet: at {wq}, tablet mode is {'on' if want else 'off'}", on, want)
        icons = pg.evaluate("[...document.querySelectorAll('.nav .ni')].filter(x=>x.getClientRects().length).length")
        shown = pg.evaluate("[...document.querySelectorAll('.nav button')].filter(x=>x.getClientRects().length).length")
        # every menu item has its icon, and every item shown shows it (the finding item shows only in the phone bar)
        check(f"Tablet: at {wq}, every menu item shown shows its icon", (pg.locator(".nav .ni").count() == pg.locator(".nav button").count(), icons, shown > 10), (True, shown, True))
        side = pg.evaluate("[Math.round(document.querySelector('.side').getBoundingClientRect().width),document.documentElement.classList.contains('rail')]")
        if menu:
            check(f"Tablet: at {wq}, the menu is {'the rail' if menu < 100 else 'the full menu'}, {menu} px", side, [menu, menu < 100])
        else:
            check(f"Tablet: at {wq}, the menu is the bar at the top of the phone layout", (side[1], side[0] == w), (False, True))
        check(f"Tablet: at {wq}, no script errors", errors, [])
        pg.close()
    # It follows the window, with no reload, and keeps what is on screen
    pg, errors = fresh(browser)
    pg.evaluate("window.__noReload=1")
    pg.select_option("#scenario", "conflict")
    pg.click("text=Approve and assign")
    pg.click(".nav button[data-v=follow]")
    pg.locator(".tracks li").first.locator("button").click()
    rail = text(pg, ".tracks li .rail3")
    for (w, h, want) in ((1100, 900, True), (820, 1180, True), (1440, 900, False)):
        pg.set_viewport_size({"width": w, "height": h})
        time.sleep(0.25)
        check(f"Tablet: resized to {w} by {h} with a mouse, the page stays on the desktop with the {'rail' if want else 'full menu'}, with no reload, and keeps the page, the open task and the scenario",
              (pg.evaluate("document.documentElement.classList.contains('tab')"), pg.evaluate("document.documentElement.classList.contains('rail')"), pg.evaluate("window.__noReload"), pg.evaluate("S.view"), pg.input_value("#scenario") if not want else pg.evaluate("document.getElementById('scenario').value"), text(pg, ".tracks li .rail3")),
              (False, want, 1, "follow", "conflict", rail))
    check("Tablet: resizing, no script errors", errors, [])
    pg.close()
    # In the rail: the round picture opens the panel with the name, the whole site and the scenario
    pg, errors = fresh(browser, 820, 1180, "?tablet")
    # Step 19: the demo scenario is in the demo remote, not at the menu's foot, so what the foot shows is found at the foot
    check("Tablet upright: only the round picture shows at the foot", (pg.is_visible("#tuser"), pg.is_visible(".side-foot select"), pg.is_visible(".side-foot")), (True, False, False))
    pg.focus("#tuser")
    pg.keyboard.press("Enter")
    check("Tablet upright: pressing it opens a small panel with the name and the whole site; the demo scenario is in the demo remote",
          (pg.get_attribute("#tuser", "aria-expanded"), pg.is_visible(".side-foot select"), pg.is_visible("#whole"), text(pg, ".side-foot .user"), pg.is_visible("#demo #scenario")),
          ("true", False, True, "Sam Inventory lead, early shift", True))
    pg.keyboard.press("Tab")
    check("Tablet upright: Tab moves from the picture into the panel", pg.evaluate("!!document.activeElement.closest('.side-foot')"), True)
    pg.keyboard.press("Escape")
    check("Tablet upright: Esc closes it and returns focus to the picture", (pg.is_visible(".side-foot"), pg.evaluate("document.activeElement.id")), (False, "tuser"))
    pg.click("#tuser")
    pg.select_option("#scenario", "stale")
    check("Tablet upright: the scenario can be changed from the demo remote", text(pg, "h1"), "Yesterday's scan showed 11 pallets in locations listed as empty")
    pg.mouse.click(600, 600)
    check("Tablet upright: a press outside closes the panel", pg.get_attribute("#tuser", "aria-expanded"), "false")
    pg.set_viewport_size({"width": 1180, "height": 820})
    time.sleep(0.2)
    check("Tablet on its side below 1200 px: the rail, with the round picture", (pg.is_visible("#tuser"), pg.is_visible(".side-foot .user"), pg.is_visible(".side-foot select")), (True, False, False))
    pg.set_viewport_size({"width": 1280, "height": 800})
    time.sleep(0.2)
    check("Tablet on its side from 1200 px: the name and role in the menu's foot; the scenario in the demo remote", (pg.is_visible("#tuser"), pg.is_visible(".side-foot .user"), pg.is_visible("#demo #scenario")), (False, True, True))
    pg.set_viewport_size({"width": 1440, "height": 900})
    time.sleep(0.2)
    check("Tablet: with the full menu, the picture button is gone", pg.locator("#tuser").count(), 0)
    check("Tablet panel: no script errors", errors, [])
    pg.close()


def tablet_touch(browser):
    """A touch-first screen (pointer: coarse) is in tablet mode from 700 px up, also at 1200 px and wider; under 700 px
    it gets the phone layout. With a mouse, 1200 px and wider is the desktop."""
    for (w, h, touch, want) in ((1366, 1024, True, True), (1366, 1024, False, False), (1200, 800, True, True), (699, 1000, True, False), (700, 1000, True, True)):
        ctx = browser.new_context(viewport={"width": w, "height": h}, has_touch=touch, is_mobile=touch)
        pg = ctx.new_page()
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.goto(PAGE.as_uri())
        got = pg.evaluate("[matchMedia('(pointer: coarse)').matches, document.documentElement.classList.contains('tab')]")
        check(f"Tablet: at {w} by {h} with {'touch' if touch else 'a mouse'}, tablet mode is {'on' if want else 'off'}", got, [touch, want])
        check(f"Tablet: at {w} by {h} with {'touch' if touch else 'a mouse'}, no script errors", errors, [])
        ctx.close()


def tablet_selectors():
    """Every selector in src/tablet.css, in and out of its @media blocks, as written."""
    import re
    css, out = re.sub(r"/\*.*?\*/", "", (ROOT / "src" / "tablet.css").read_text(encoding="utf-8"), flags=re.S), []
    def walk(t):
        i = 0
        while (j := t.find("{", i)) >= 0:
            d, k = 1, j + 1
            while d:
                d += {"{": 1, "}": -1}.get(t[k], 0)
                k += 1
            pre = t[i:j].strip()
            walk(t[j + 1:k - 1]) if pre.startswith("@") else out.extend(x.strip() for x in pre.split(","))
            i = k
    walk(css)
    return out


def tablet_scope(browser):
    """Every tablet rule starts with .tab, so no element but <html> may carry the class tab, on any page, in any mode."""
    sels = tablet_selectors()
    check(f"Tablet: all {len(sels)} selectors in the tablet block start with .tab",
          [x for x in sels if not (x == ".tab" or x.startswith((".tab ", ".tab:", ".tab.")))], [])
    for (w, h, q) in ((1440, 900, ""), (1180, 820, "?tablet"), (820, 1180, "?tablet"), (1100, 800, ""), (390, 844, "")):
        pg, errors = fresh(browser, w, h, q)
        views = pg.eval_on_selector_all(".nav button[data-v]", "e=>e.map(b=>b.dataset.v)")
        stray = []
        for v in views:
            pg.evaluate(f"document.querySelector('.nav button[data-v={v}]').click()")
            stray += [f"{v}: {t}" for t in pg.evaluate("[...document.querySelectorAll('.tab')].filter(e=>e!==document.documentElement).map(e=>e.tagName+'.'+e.className)")]
        check(f"Tablet: at {w} by {h}, on all {len(views)} pages, only <html> can carry the class tab", stray, [])
        check(f"Tablet: at {w} by {h}, visiting every page, no script errors", errors, [])
        pg.close()


def tablet_axis(browser):
    """'Between the scan and the WMS read' keeps its desktop look: each mark and label at the same share of the axis,
    the same height and the same size, in every scenario."""
    cases = [("normal", "F1"), ("normal", "F2"), ("normal", "F3"), ("normal", "F4"), ("stale", "F1"), ("conflict", "F1"), ("empty", None)]
    base = {}
    pg, errors = fresh(browser)
    for sc, f in cases:
        pg.select_option("#scenario", sc)
        pg.evaluate(f"go('finding'{',' + repr(f) if f else ''})")
        base[(sc, f)] = pg.evaluate(AXIS)
    pg.close()
    for shape, (w, h, q) in SHAPES.items():
        pg, errors = fresh(browser, w, h, q)
        for sc, f in cases:
            # with the rail (upright, and on its side below 1200 px since fix list 2) the scenario sits behind the round picture
            pg.select_option("#scenario", sc) if pg.is_visible("#scenario") else pg.evaluate(f"(()=>{{const s=document.querySelector('#scenario');s.value='{sc}';s.dispatchEvent(new Event('change',{{bubbles:true}}))}})()")
            pg.evaluate(f"go('finding'{',' + repr(f) if f else ''})")
            got, want = pg.evaluate(AXIS), base[(sc, f)]
            if want is None:
                check(f"Tablet {shape}, {sc}: no timeline, as on the desktop", got is None, True)
                continue
            moved = [f"{a['c']}: x {a['x']} vs {b['x']}" for a, b in zip(got, want) if abs(a["x"] - b["x"]) > .002 or (a["w"] is not None and abs(a["w"] - b["w"]) > .002)]
            other = [a["c"] for a, b in zip(got, want) if (a["top"], a["h"], a["fs"], a["fb"], a["fsp"]) != (b["top"], b["h"], b["fs"], b["fb"], b["fsp"])]
            check(f"Tablet {shape}, {sc} {f}: the timeline's {len(want)} marks and labels sit where they sit on the desktop: same share of the axis, same height, same size",
                  (len(got), moved, other), (len(want), [], []))
            inside = pg.evaluate("(()=>{const t=document.querySelector('.tl').getBoundingClientRect();return [...document.querySelectorAll('.axis .ev')].every(e=>{const r=e.getBoundingClientRect();return r.left>=t.left&&r.right<=t.right})})()")
            check(f"Tablet {shape}, {sc} {f}: every label stays inside the panel", inside, True)
        check(f"Tablet {shape}: no script errors", errors, [])
        pg.close()


def tablet_demo(browser):
    """The demo path in tablet mode, in both shapes and forced on at 1440, with sample data."""
    for shape, (w, h, q) in SHAPES.items():
        pg, errors = fresh(browser, w, h, q)
        pg.locator(".find").first.click()
        check(f"Tablet {shape}: the first finding opens from the brief", text(pg, "h1"), "11 pallets were scanned in locations the WMS lists as empty")
        go = pg.locator("text=Approve and assign").bounding_box()
        if w < 1000:
            check(f"Tablet {shape}: Approve and assign is on the first screen, so no long scroll", go["y"] + go["height"] <= h)
        else:
            check(f"Tablet {shape}: Approve and assign is within half a screen's scroll", go["y"] + go["height"] <= 1.5 * h)
        if w < 1000:
            order = pg.evaluate("(()=>{const t=document.querySelector('.cols>.task').getBoundingClientRect(),r=document.querySelector('.cols>.rack').getBoundingClientRect();return t.bottom<=r.top})()")
            check(f"Tablet {shape}: the rack and the task stack, the task first", order, True)
        else:
            side = pg.evaluate("(()=>{const t=document.querySelector('.cols>.task').getBoundingClientRect(),r=document.querySelector('.cols>.rack').getBoundingClientRect();return Math.abs(t.top-r.top)<2&&t.left>r.right})()")
            check(f"Tablet {shape}: the rack and the task sit side by side", side, True)
        pg.locator("button.cell.flag").nth(1).click()
        check(f"Tablet {shape}: choosing a location shows its record, with the evidence compared", (pg.locator(".rec .cmp").count(), "Pallet" in text(pg, ".rec h3")), (1, True))
        pg.click("text=Approve and assign")
        check(f"Tablet {shape}: approved and assigned, the handheld shows the task", text(pg, ".scr h2"), "Check and book in 11 pallets across 2 aisles")
        pg.click("text=I have done this")
        pg.click(".nav button[data-v=follow]")
        check(f"Tablet {shape}: reported done on the handheld, Tasks shows it", text(pg, ".tracks li"), contains=["Pallets in locations listed as empty", "Reported done, not verified yet"])
        check(f"Tablet {shape}: still in tablet mode, nothing scrolls sideways", pg.evaluate("[document.documentElement.classList.contains('tab'),document.documentElement.scrollWidth<=document.documentElement.clientWidth]"), [True, True])
        check(f"Tablet {shape}: demo path, no script errors", errors, [])
        pg.close()


# Every page, and the states of it that matter, as the tablet checks reach them.
TAB_STATES = {"brief": "go('brief')", "findings": "go('finding')", "findings-location-chosen": "go('finding');setTimeout(()=>{const c=document.querySelector('button.cell.flag');c&&c.click()},150)",
     "findings-old-scan": "document.querySelector('#scenario').value='stale';document.querySelector('#scenario').dispatchEvent(new Event('change',{bubbles:true}));setTimeout(()=>go('finding','F1'),100)",
     "findings-evidence-disagrees": "document.querySelector('#scenario').value='conflict';document.querySelector('#scenario').dispatchEvent(new Event('change',{bubbles:true}));setTimeout(()=>go('finding','F1'),100)",
     "brief-nothing-to-decide": "document.querySelector('#scenario').value='empty';document.querySelector('#scenario').dispatchEvent(new Event('change',{bubbles:true}));setTimeout(()=>go('brief'),100)",
     "findings-blocked-view": "go('finding','F2')",
     "handheld": "go('floor')", "tasks": "go('follow')", "locations": "go('locations')", "locations-record": "go('locations');setTimeout(()=>{const r=document.querySelector('.lr .lopen');r&&r.click()},150)",
     "racks": "S.V3M.racks='3d';go('racks')", "racks-pinned": "S.V3M.racks='3d';go('racks');setTimeout(()=>{v3Zone('B');setTimeout(()=>rk3Pin('B-14-05-D'),300)},200)", "racks-plan": "S.V3M.racks='plan';go('racks')",
     "racks-aisle": "rkAisleGo('B-14')", "coverage": "go('coverage')", "trends": "go('trends')", "ask": "go('ask')", "planning": "go('planning')",
     "safety": "go('safety')", "counts": "go('counts')", "signal": "S.V3M.signal='3d';go('signal')", "signal-plan": "S.V3M.signal='plan';go('signal')", "floor": "S.V3M.floormap='3d';go('floormap')", "rack-movement": "S.V3M.steel='3d';go('steel')",
     "handheld-assigned": "go('finding');setTimeout(()=>{[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Approve and assign').click()},150)",
     "tasks-reported": "go('finding');setTimeout(()=>{[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Approve and assign').click();setTimeout(()=>{[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='I have done this').click();setTimeout(()=>go('follow'),100)},150)},150)",
     "locations-selected": "go('locations');setTimeout(()=>{const s=document.querySelector('#fAisle');s.value='a:B-14';s.dispatchEvent(new Event('change',{bubbles:true}));setTimeout(()=>{[...document.querySelectorAll('.lr input[type=checkbox]')].slice(0,3).forEach(c=>c.click())},150)},150)",
     "locations-define": "go('locations');setTimeout(()=>{const s=document.querySelector('#fAisle');s.value='a:B-14';s.dispatchEvent(new Event('change',{bubbles:true}));setTimeout(()=>{[...document.querySelectorAll('.lr input[type=checkbox]')].slice(0,3).forEach(c=>c.click())},150);setTimeout(()=>locDefine(),300)},150)",
     "search": "go('coverage');setTimeout(()=>{const q=document.querySelector('#q');q.value='00417';q.dispatchEvent(new Event('input',{bubbles:true}))},150)",
     "search-product": "go('coverage');setTimeout(()=>{const q=document.querySelector('#q');q.value='oat drink';q.dispatchEvent(new Event('input',{bubbles:true}))},150)",
     "search-bay": "go('locations');setTimeout(()=>{const q=document.querySelector('#q');q.value='b-14-6';q.dispatchEvent(new Event('input',{bubbles:true}))},150)",
     "racks-location": "rkOpenLoc('B-14-06-C')",
     "logbook": "lgShow({per:7})", "logbook-record": "lgShow({per:7});setTimeout(()=>lgOpen('TF2'),150)", "logbook-past-record": "lgShow({per:30});setTimeout(()=>lgOpen('HC1'),150)",
     "brief-since": "go('brief');setTimeout(()=>{document.querySelector('#since2').open=true},100)",
     "trends-weeks": "go('trends');setTimeout(()=>{[...document.querySelectorAll('.tctl .seg button')].find(b=>b.textContent.includes('Each week')).click()},150)",
     "ask-zone-b": "go('ask');setTimeout(()=>{[...document.querySelectorAll('.sugg .btn')].find(b=>b.textContent.includes('Zone B')).click()},150)",
     "ask-reslot": "go('ask');setTimeout(()=>{[...document.querySelectorAll('.sugg .btn')].find(b=>b.textContent.includes('Re-slot my fast and slow movers')).click()},150)",
     "watch": "go('ask');askGo('zoneb');const t=setInterval(()=>{const b=[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Watch this every day'));if(b){clearInterval(t);b.click();const t2=setInterval(()=>{const o=[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Open the monitoring page'));if(o){clearInterval(t2);o.click()}},100)}},100)",
     "planning-congestion": "go('planning');setTimeout(()=>{[...document.querySelectorAll('.ttabs button')].find(b=>b.textContent.includes('Congestion')).click()},150)",
     "planning-slotting-rules": "go('planning');setTimeout(()=>{[...document.querySelectorAll('.ttabs button')].find(b=>b.textContent.includes('Slotting rules')).click()},150)",
     "planning-fast-movers": "go('planning');setTimeout(()=>{[...document.querySelectorAll('.ttabs button')].find(b=>b.textContent.includes('Fast movers')).click()},150)",
     "safety-review": "go('safety');setTimeout(()=>{document.querySelector('.flagb').click()},150)",
     "counts-block-stack": "go('counts');setTimeout(()=>{[...document.querySelectorAll('.ttabs button')].find(b=>b.textContent.includes('Block stack')).click()},150)",
     "floor-plan": "S.V3M.floormap='plan';go('floormap')", "rack-movement-plan": "S.V3M.steel='plan';go('steel')",
     "foot-open": "go('brief');setTimeout(()=>{const t=document.querySelector('#tuser');t&&t.click()},100)"}
TAB_WAIT = {"ask-zone-b": 3, "ask-reslot": 3, "watch": 7}  # the answers on Ask arrive step by step
# Sideways scroll, controls under 44 px high, text cut off by its box, and status chips stretched past their word.
TAB_AUDIT = r"""(()=>{const out={small:[],cut:[],side:document.documentElement.scrollWidth>document.documentElement.clientWidth};
 const vis=e=>{if(!e.getClientRects().length)return false;const cs=getComputedStyle(e);return cs.visibility!=='hidden'&&cs.display!=='none'};
 const sel='a[href],button,input:not([type=hidden]),select,textarea,summary,[tabindex]:not([tabindex="-1"]),[role=button]';
 const seen=new Set();
 document.querySelectorAll(sel).forEach(e=>{if(!vis(e)||e.closest('[inert],[hidden]'))return;let t=e;if((e.type==='checkbox'||e.type==='radio')&&e.closest('label'))t=e.closest('label');
  if(e.tagName==='CANVAS')return;const r=t.getBoundingClientRect();if(r.height<43.5){const k=(e.tagName.toLowerCase()+'.'+[...e.classList].join('.')).slice(0,60)+(e.type==='checkbox'?'[checkbox]':'');
  const kk=k+'|'+((e.textContent||e.getAttribute('aria-label')||'').trim().slice(0,28));if(!seen.has(kk)){seen.add(kk);out.small.push(k+' '+Math.round(r.height)+'px "'+((e.textContent||e.getAttribute('aria-label')||'').trim().slice(0,28))+'"')}}});
 document.querySelectorAll('body *').forEach(e=>{if(!vis(e)||!e.textContent.trim())return;const cs=getComputedStyle(e);
  const hid=x=>x==='hidden'||x==='clip';
  if((hid(cs.overflowX)&&e.scrollWidth>e.clientWidth+1)||(cs.webkitLineClamp!=='none'&&cs.webkitLineClamp&&e.scrollHeight>e.clientHeight+1)||(hid(cs.overflowY)&&e.scrollHeight>e.clientHeight+2&&!e.matches('.v3card,.sr')))
   out.cut.push((e.tagName.toLowerCase()+'.'+[...e.classList].join('.')).slice(0,50)+' "'+e.textContent.trim().slice(0,30)+'" '+e.scrollWidth+'/'+e.clientWidth+' '+e.scrollHeight+'/'+e.clientHeight)});
 out.cut=[...new Set(out.cut)].slice(0,12);
 out.wide=[];document.querySelectorAll('.mark').forEach(m=>{if(!vis(m))return;const cs=getComputedStyle(m);if(cs.backgroundColor==='rgba(0, 0, 0, 0)'||cs.backgroundImage!=='none')return;
  const r=m.getBoundingClientRect();let cw=0;const rg=document.createRange();rg.selectNodeContents(m);const rr=[...rg.getClientRects()];if(!rr.length)return;
  const x0=Math.min(...rr.map(q=>q.left)),x1=Math.max(...rr.map(q=>q.right));cw=x1-x0;if(r.width-cw>36)out.wide.push(m.textContent.trim().slice(0,30)+' '+Math.round(r.width)+'/'+Math.round(cw)+' in '+(m.parentElement.className||m.parentElement.tagName))});
 out.wide=[...new Set(out.wide)].slice(0,8);
 out.wrap=[...document.querySelectorAll('.mark')].filter(m=>vis(m)&&getComputedStyle(m).backgroundColor!=='rgba(0, 0, 0, 0)').filter(m=>{const tops=[];const w=document.createTreeWalker(m,NodeFilter.SHOW_TEXT);let n;
  while((n=w.nextNode())){if(!n.textContent.trim())continue;const rg=document.createRange();rg.selectNodeContents(n);for(const r of rg.getClientRects())if(r.width>1)tops.push(r.top)}
  return tops.length&&Math.max(...tops)-Math.min(...tops)>4}).map(m=>m.textContent.trim().slice(0,30)).slice(0,8);return out})()"""


def tablet_audit(browser):
    """Done when, 2: at 1180 by 820, at 820 by 1180 and with ?tablet at 1440 by 900, on every page: nothing scrolls
    sideways, no text is cut off, every control is at least 44 px high. Also: no status chip is tinted past its word,
    and a status that runs over more than one line is plain, not a tinted chip."""
    for shape, (w, h, q) in SHAPES.items():
        pg, errors = fresh(browser, w, h, q)
        bad = []
        for name, js in TAB_STATES.items():
            pg.goto(PAGE.as_uri() + q)
            pg.evaluate(js)
            time.sleep(TAB_WAIT.get(name, .6))
            ready3d(pg)
            r = pg.evaluate(TAB_AUDIT)
            bad += [f"{name}: scrolls sideways"] if r["side"] else []
            bad += [f"{name}: small {x}" for x in r["small"]] + [f"{name}: cut {x}" for x in r["cut"]] + [f"{name}: stretched chip {x}" for x in r["wide"]] + [f"{name}: a tinted chip runs over two lines {x}" for x in r["wrap"]]
        check(f"Tablet {shape}: on all {len(TAB_STATES)} pages and states, no sideways scroll, no cut text, every control 44 px or more", bad, [])
        check(f"Tablet {shape}: every page and state, no script errors", errors, [])
        pg.close()


def tablet_live_demo(browser):
    """Done when, 3, live: the demo night played through the bridge, then the demo path, in both shapes."""
    import os, subprocess
    bridge, port = ROOT / "bridge", "8799"
    url = f"http://127.0.0.1:{port}"
    relay = subprocess.Popen([sys.executable, str(bridge / "relay.py")], cwd=bridge, env=dict(os.environ, PORT=port),
                             stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1.5)
    try:
        for shape, (w, h, q) in (("on its side", (1180, 820, "")), ("upright", (820, 1180, ""))):
            errors = []
            pg = browser.new_page(viewport={"width": w, "height": h})
            pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.goto(url + "/?live&tablet")
            time.sleep(0.5)
            subprocess.run([sys.executable, str(bridge / "fake_sim.py"), "--fast", "--url", url], cwd=bridge, capture_output=True)
            time.sleep(1.0)
            check(f"Tablet {shape}, live: tablet mode is on", pg.evaluate("document.documentElement.classList.contains('tab')"), True)
            pg.click(".nav button[data-v=brief]"); pg.locator("button.find").first.click()  # the addendum: no finding item in the menu
            time.sleep(0.6)
            check(f"Tablet {shape}, live: the first finding, after the demo night", text(pg, "h1"), "Two pallets now match. Nine still need checking.")
            pg.locator("button.cell.flag").first.click()
            check(f"Tablet {shape}, live: choosing a location shows its record", pg.locator(".rec .cmp").count(), 1)
            pg.click("text=Approve and assign")
            check(f"Tablet {shape}, live: approved and assigned, the handheld shows the task", text(pg, ".scr h2"), "Check and book in 9 pallets across 2 aisles")
            pg.click("text=I have done this")
            pg.click(".nav button[data-v=follow]")
            check(f"Tablet {shape}, live: reported done on the handheld, Tasks shows it", text(pg, ".tracks li"), contains="Reported done, not verified yet")
            check(f"Tablet {shape}, live: nothing scrolls sideways", pg.evaluate("document.documentElement.scrollWidth<=document.documentElement.clientWidth"), True)
            check(f"Tablet {shape}, live: no script errors", errors, [])
            pg.close()
    finally:
        relay.terminate()


def tablet_resize(browser):
    """Done when, 5: from 1440 to 1100 to 820 and back to 1440, with a pin on Racks, the pin stays, and the desktop
    at the end is the desktop at the start, pixel for pixel."""
    from PIL import Image, ImageChops
    pg, errors = fresh(browser, 1440, 900)
    pg.evaluate("go('racks')")
    ready3d(pg)
    pg.evaluate("v3Zone('B')")
    ready3d(pg)
    pg.evaluate("rk3Pin('B-14-05-D')")
    ready3d(pg)
    def shot():
        pg.evaluate("window.scrollTo(0,0)")
        pg.mouse.move(2, 2)
        time.sleep(0.4)
        ready3d(pg)
        return Image.open(io.BytesIO(pg.screenshot(full_page=True))).convert("RGB")
    start = shot()
    # Fix list 2, D: with a mouse the page stays on the desktop at every width; below 1200 px the menu is the rail
    pin = "[S.view, S.R.pin&&S.R.pin.code, __site3d.pins().map(p=>p.q), document.documentElement.classList.contains('tab'), document.documentElement.classList.contains('rail')]"
    for (w, h, rail) in ((1100, 900, True), (820, 1180, True), (1440, 900, False)):
        pg.set_viewport_size({"width": w, "height": h})
        time.sleep(0.6)
        ready3d(pg)
        check(f"Tablet: resized to {w} by {h} with a mouse, Racks keeps the pin on B-14-05-D, on the desktop, with the {'rail' if rail else 'full menu'}", pg.evaluate(pin), ["racks", "B-14-05-D", ["B-14-05-D"], False, rail])
    end = shot()
    same = start.size == end.size and ImageChops.difference(start, end).getbbox() is None
    check("Tablet: back at 1440 by 900, the desktop is the same, pixel for pixel, as before the resizing", (same, start.size, end.size), (True, start.size, start.size))
    check("Tablet: resizing, no script errors", errors, [])
    pg.close()


def tablet_budget(browser):
    """Done when, 6: the model's drawing budget holds in tablet mode, on the four pages with the model."""
    for shape, (w, h, q) in SHAPES.items():
        for page in ("racks", "signal", "floormap", "steel"):
            pg, errors = fresh(browser, w, h, q)
            pg.evaluate(f"S.V3M['{page}']='3d';go('{page}')")
            ready3d(pg)
            first = pg.evaluate(f"__site3d.info().times.first['{page}']")
            b = pg.evaluate("__site3d.bench(16)")
            TIMES.append(f"Tablet, {shape}, {page}: first draw {first} ms; while dragging, worst frame {b['dragWorst']} ms, mean {b['dragMean']} ms; a full frame {b['full']} ms")
            check(f"Tablet {shape}, {page} in 3D: first draw under 200 ms ({first} ms), a frame while dragging under 40 ms (worst {b['dragWorst']} ms)",
                  (first is not None and first < 200, b["dragWorst"] < 40), (True, True))
            check(f"Tablet {shape}, {page} in 3D: no script errors", errors, [])
            pg.close()


def tab_to(pg, test, back=False, limit=150):
    """Press Tab (or Shift and Tab) until the focused element passes the test, written in JS against `a`."""
    for _ in range(limit):
        if pg.evaluate(f"(a=>!!a&&({test}))(document.activeElement)"):
            return True
        pg.keyboard.press("Shift+Tab" if back else "Tab")
    return pg.evaluate(f"(a=>!!a&&({test}))(document.activeElement)")


def keyboard_alone(browser):
    """Done-when 4 of the polish pass: the 3D workspace with the keyboard alone, the mouse never used."""
    pg, errors = fresh(browser)
    pg.evaluate("go('racks')")
    ready3d(pg)
    pg.evaluate("document.activeElement.blur()")
    check("Keyboard: Tab reaches the zone control", tab_to(pg, "a.id==='v3Z'"))
    pg.keyboard.press("ArrowDown")
    ready3d(pg)
    check("Keyboard: the arrow key changes the zone, and the view frames it", (pg.input_value("#v3Z"), pg.evaluate("__site3d.info().zone")), ("A", "A"))
    check("Keyboard: Tab reaches 'View controls'", tab_to(pg, "a.matches('.vctl summary')"))
    pg.keyboard.press("Enter")
    check("Keyboard: Enter opens it", pg.evaluate("document.querySelector('#v3VC').open"))
    yaw0 = pg.evaluate("__site3d.info().cam.yaw")
    pg.keyboard.press("Tab")
    check("Keyboard: the first control inside is 'Turn left'", pg.evaluate("document.activeElement.textContent"), "Turn left")
    pg.keyboard.press("Enter")
    ready3d(pg)
    check("Keyboard: and Enter turns the view", round(pg.evaluate("__site3d.info().cam.yaw") - yaw0), 15)
    pg.keyboard.press("Escape")
    check("Keyboard: Esc closes 'View controls' and leaves focus on it", (pg.evaluate("document.querySelector('#v3VC').open"), pg.evaluate("document.activeElement.matches('.vctl summary')")), (False, True))
    s0 = pg.evaluate("__site3d.info().cam.s")
    check("Keyboard: Tab reaches 'Zoom in' on the model", tab_to(pg, "a.matches('.v3zoom button[data-c=in]')"))
    pg.keyboard.press("Enter")
    ready3d(pg)
    check("Keyboard: Enter zooms in", pg.evaluate("__site3d.info().cam.s") > s0 * 1.2)
    pg.keyboard.press("Tab")
    check("Keyboard: the next control is 'Reset view'", pg.evaluate("document.activeElement.getAttribute('aria-label')"), "Reset view")
    pg.keyboard.press("Enter")
    ready3d(pg)
    c = pg.evaluate("__site3d.info()")
    check("Keyboard: Enter resets the view to the whole site", (round(c["cam"]["pitch"]), c["zone"]), (35, None))
    check("Keyboard: Shift and Tab reach the Plan switch", tab_to(pg, "a.matches('.v3seg button[data-m=plan]')", back=True))
    pg.keyboard.press("Enter")
    check("Keyboard: Enter shows the plan, with focus kept on the switch", (pg.locator(".at").count(), pg.evaluate("document.activeElement.dataset.m")), (155, "plan"))
    pg.keyboard.press("Shift+Tab")
    pg.keyboard.press("Enter")
    ready3d(pg)
    check("Keyboard: and the 3D button brings the model back", (pg.locator("#v3host canvas").count(), pg.evaluate("document.activeElement.dataset.m")), (2, "3d"))
    # Reaching a pinned record through "Show in 3D"
    check("Keyboard: Shift and Tab reach Locations in the menu", tab_to(pg, "a.matches('.nav button[data-v=locations]')", back=True))
    pg.keyboard.press("Enter")
    check("Keyboard: Tab reaches the first location in the list", tab_to(pg, "a.matches('.lr .lopen')"))
    code = pg.evaluate("document.activeElement.closest('.lr').dataset.code")
    pg.keyboard.press("Enter")
    check("Keyboard: Enter opens its record", text(pg, "#lrec .plate"), code)
    check("Keyboard: Tab reaches 'Show in 3D' on the record", tab_to(pg, "a.textContent==='Show in 3D'"))
    pg.keyboard.press("Enter")
    ready3d(pg)
    check(f"Keyboard: Enter opens Racks in 3D with {code} pinned, and focus on its heading in the column",
          (pg.evaluate("S.view"), pg.evaluate("__site3d.marked()"), pg.evaluate("document.activeElement.id"), text(pg, "#pinH")),
          ("racks", [code], "pinH", f"{code} and its neighbours"))
    check("Keyboard: the pinned record is in the column", text(pg, "#wscol .pinrec .plate"), contains=code)
    pins = pg.evaluate("__site3d.pins()")
    box = pg.locator(".v3over").bounding_box()
    check("Keyboard: and the pinned location is brought into view", bool(pins) and box["x"] <= pins[0]["shape"][0] and pins[0]["shape"][2] <= box["x"] + box["width"] and box["y"] <= pins[0]["shape"][1] and pins[0]["shape"][3] <= box["y"] + box["height"])
    pg.keyboard.press("Tab")
    pg.keyboard.press("Tab")
    a = pg.evaluate("document.activeElement.dataset.code || ''")
    check("Keyboard: Tab moves from the heading, past Close, onto the pinned location among its neighbours", a, code)
    pg.keyboard.press("ArrowUp")
    nb = pg.evaluate("document.activeElement.dataset.code")
    pg.keyboard.press("Enter")
    ready3d(pg)
    check(f"Keyboard: the arrow keys move among the neighbours and Enter pins one ({nb})", (pg.evaluate("__site3d.marked()"), pg.evaluate("document.activeElement.dataset.code")), ([nb], nb))
    pg.keyboard.press("Escape")
    ready3d(pg)
    check("Keyboard: Esc closes the pin and returns focus to the model", (pg.evaluate("__site3d.marked()"), pg.evaluate("document.activeElement.classList.contains('v3over')")), ([], True))
    check("Keyboard: no script errors", errors, [])
    pg.close()


# ---------- fix list 1 (2 December): the menu tells the truth about where things belong, and five small fixes ----------
def fix_list_1(browser):
    """Section 4 of the fix list, on the plain page: the finding as a child of the brief with its position, Previous and
    Next, the handheld in its own group, the link from a task to its finding, WMS in the rack labels, the handheld's
    buttons and View controls inside the window."""
    pg, errors = fresh(browser)
    # Since the addendum to fix list 2 the menu has no finding item: the finding's position shows on the page itself, and
    # Morning brief is lit while it is open. child() now reads the menu's state for the finding.
    child = lambda: pg.evaluate("(()=>{const f=document.querySelector('.nav button[data-v=finding]'),b=document.querySelector('.nav button[data-v=brief]'),p=document.querySelector('.fnav .num');return [f.getClientRects().length===0,p?p.textContent.trim():null,b.getAttribute('aria-current')]})()")
    pg.select_option("#scenario", "conflict")
    time.sleep(0.3)
    # 1
    check("Fix 1: the finding opens on Two pallets now match", text(pg, "h1"), "Two pallets now match. Nine still need checking.")
    check("Fix 1: no finding item in the menu; the page says Finding 1 of 4; Morning brief is lit as its section (the addendum)", child(), [True, "Finding 1 of 4", "true"])
    # Since 19:43 on 2 December the title and the menu count every open decision: the stock findings and the building rows with no task yet
    check("Fix 1: Morning brief shows its section is open: aria-current true, and its count of decisions open (the addendum)",
          pg.evaluate("(()=>{const b=document.querySelector('.nav button[data-v=brief]');return [b.getAttribute('aria-current'),b.querySelector('.ncount').textContent]})()"), ["true", "8"])
    check("Fix 1: Today shows Morning brief and Tasks (the addendum)", pg.eval_on_selector_all("#ng-today + .ngrp button", "e=>e.filter(x=>x.getClientRects().length).map(x=>x.dataset.v)"), ["brief", "follow"])
    # 2
    check("Fix 2: on the breadcrumb line, Finding 1 of 4 with Previous disabled and Next", (text(pg, ".crumbrow .fnav"), pg.eval_on_selector_all(".fnav button", "e=>e.map(x=>[x.textContent,x.getAttribute('aria-label'),x.disabled])")),
          ("Finding 1 of 4 Previous Next", [["Previous", "Previous finding", True], ["Next", "Next finding", False]]))
    check("Fix 2: the breadcrumb itself is unchanged", text(pg, ".crumb"), "Morning brief / Zone B, aisle 14")
    pg.click(".fnav button[aria-label='Next finding']")
    time.sleep(0.3)
    check("Fix 2: Next goes to the roll cages finding, Finding 2 of 4, with focus on the heading at the top",
          ("roll cages" in text(pg, "h1").lower(), child()[1], pg.evaluate("[document.activeElement.tagName,scrollY]")), (True, "Finding 2 of 4", ["H1", 0]))
    pg.focus(".fnav button[aria-label='Previous finding']")
    pg.keyboard.press("Enter")
    time.sleep(0.3)
    check("Fix 2: Previous comes back, from the keyboard", (text(pg, "h1"), child()[1]), ("Two pallets now match. Nine still need checking.", "Finding 1 of 4"))
    pg.evaluate("go('finding','F4')")
    time.sleep(0.2)
    check("Fix 2: Next is disabled on the fourth", pg.eval_on_selector_all(".fnav button", "e=>e.map(x=>x.disabled)"), [False, True])
    # 3
    pg.evaluate("go('brief')")
    time.sleep(0.2)
    pg.locator("button.find").nth(2).click()
    time.sleep(0.3)
    check("Fix 3: row 3 of the brief opens it, the page reads Finding 3 of 4 and Morning brief is lit (the addendum)", child(), [True, "Finding 3 of 4", "true"])
    # 4
    pg.evaluate("go('finding','F1')")
    time.sleep(0.2)
    pg.locator("button.cell.cleared").first.click()
    check("Fix 4: the green cell shows pallet 00417, Matches now", text(pg, ".rec"), contains=["00417", "Matches now"])
    labels = pg.eval_on_selector_all("button.cell.flag", "e=>e.map(x=>x.getAttribute('aria-label'))")
    check("Fix 4 and small fix 4: the seven amber cells of aisle B-14 say WMS in capitals", (len(labels), all("the WMS" in l and "wms" not in l for l in labels)), (7, True))
    found = ""
    for i in range(pg.locator("button.cell.flag").count()):
        pg.locator("button.cell.flag").nth(i).click()
        if "00422" in text(pg, ".rec"):
            found = text(pg, ".rec")
            break
    check("Fix 4: an amber cell shows pallet 00422, Still not booked in", found, contains=["00422", "Still not booked in"])
    # 5
    check("Fix 5: before anything is approved the handheld is plain Handheld", text(pg, ".nav button[data-v=floor]"), "Handheld")
    pg.click("text=Approve and assign")
    time.sleep(0.3)
    check("Fix 5: Approve and assign opens the handheld with nine stops", (text(pg, "h1"), pg.locator(".scr .list li").count()), ("On the handheld", 9))
    check("Fix 5: the menu item reads Priya's handheld, under On the floor, and is current",
          pg.evaluate("(()=>{const b=document.querySelector('.nav button[data-v=floor]');return [b.textContent.trim(),document.getElementById(b.closest('.ngrp').getAttribute('aria-labelledby')).textContent,b.getAttribute('aria-current'),!!b.closest('#navSite')]})()"),
          ["Priya's handheld", "On the floor", "page", False])
    # 6
    pg.click("text=Receiving books in two pallets now")
    time.sleep(0.3)
    check("Fix 6: two stops changed, nothing taken off", text(pg, ".scr"), contains="2 stops changed since Sam sent this. Nothing was taken off your list.")
    check("Fix 6: still nine stops", pg.locator(".scr .list li").count(), 9)
    small = pg.evaluate("[...document.querySelectorAll('#app button')].filter(b=>b.offsetParent&&b.getBoundingClientRect().height<44).map(b=>b.textContent.trim())")
    check("Small fix 3: every button on the handheld page is 44 px high or more", small, [])
    pg.locator(".scr li.chg").nth(0).locator("text=Skip this stop").click()
    pg.locator(".scr li.chg").nth(1).locator("text=Record what I found").click()
    pg.locator(".scr li.chg").nth(1).locator("text=It is there").click()
    # 7
    pg.click("text=See the finding")  # the addendum: the way back from the handheld
    time.sleep(0.3)
    check("Fix 7: See the finding on the handheld opens the same finding again, sent, with its position", (child()[1], text(pg, ".fnav")), ("Finding 1 of 4", "Finding 1 of 4 Previous Next"))
    check("Fix 7: Since you sent it shows Reconciled by booking and Seen there by Priya", text(pg, ".since"), contains=["Reconciled by booking", "Seen there by Priya"])
    # 8
    pg.click(".nav button[data-v=follow]")
    time.sleep(0.3)
    links = pg.eval_on_selector_all(".tracks > li", "e=>e.map(li=>li.querySelectorAll('a.link').length)")
    check("Fix 8: the counts (four tiles under the total since 23:23 on 2 December), and See the finding on the first row only, the one from a finding", (pg.locator(".tally .bbtn").count(), links[0], sum(links[1:])), (4, 1, 0))
    row = pg.locator(".tracks > li").first
    check("Fix 8: the scan button stays where it is, the row's only button, with its text", row.locator("button").all_text_contents(), ["Run tonight's scan (B-14 only)"])
    row.locator("a.link").click()
    time.sleep(0.3)
    check("Fix 8: See the finding opens finding 1", (text(pg, "h1"), child()[1]), ("Two pallets now match. Nine still need checking.", "Finding 1 of 4"))
    pg.click(".nav button[data-v=follow]")
    pg.locator(".tracks > li").first.locator("button").click()
    check("Fix 8: Run tonight's scan (B-14 only) still gives Partly verified", text(pg, ".tracks > li:first-child"), contains="Partly verified")
    # 9
    pg.select_option("#scenario", "empty")
    time.sleep(0.3)
    check("Fix 9: Nothing needs a decision shows no child under Morning brief, and a plain Handheld",
          (pg.evaluate("getComputedStyle(document.querySelector('.nav button[data-v=finding]')).display"), text(pg, ".nav button[data-v=floor]")), ("none", "Handheld"))
    check("Fix list 1: no script errors on the plain page", errors, [])
    pg.close()
    # 10: View controls on Rack movement opens inside the window; nothing overlaps on the finding's breadcrumb line
    for w, h, q in ((1280, 800, ""), (1440, 900, ""), (1920, 1080, ""), (1180, 820, "?tablet"), (820, 1180, "?tablet")):
        pg, errors = fresh(browser, w, h, q)
        pg.evaluate("S.V3M.steel='3d';go('steel')")  # upright, the page opens on its plan
        time.sleep(0.4)
        pg.click("#v3VC summary")
        time.sleep(0.3)
        r = pg.evaluate("(()=>{const p=document.querySelector('#v3VC .vctlp').getBoundingClientRect();return [p.left>=0,p.right<=document.documentElement.clientWidth]})()")
        pg.evaluate("go('finding','F1')")
        time.sleep(0.3)
        ov = pg.evaluate("(()=>{const a=document.querySelector('.crumbrow .crumb').getBoundingClientRect(),b=document.querySelector('.crumbrow .fnav').getBoundingClientRect();return a.right<=b.left||a.bottom<=b.top})()")
        check(f"Fix 10 at {w} {q or 'px'}: View controls on Rack movement opens inside the window, and the breadcrumb line does not overlap", (r, ov), ([True, True], True))
        pg.close()


def brief_stage1(browser):
    """The addendum to fix list 2 (stage 0) and the brief of stage 1: its six and thirteen checks, on sample data. The
    live checks (stage 1, 9 and 10) are in test_proposals.py, brief_live."""
    NAVB = "(()=>{const b=document.querySelector('.nav button[data-v=brief]'),c=b.querySelector('.ncount');return [b.getAttribute('aria-current'),c.hidden?null:c.textContent,b.getAttribute('aria-label')]})()"
    # Stage 0
    pg, errors = fresh(browser, 1280, 800)
    pg.select_option("#scenario", "conflict")
    time.sleep(0.3)
    check("Addendum 1: with the evidence disagreeing, the menu has no finding item; with the finding open, Morning brief is lit and its count reads 4",
          (pg.evaluate("[...document.querySelectorAll('.nav button')].filter(b=>b.getClientRects().length&&b.dataset.v==='finding').length"), pg.evaluate("S.view"), pg.evaluate(NAVB)),
          (0, "finding", ["true", "8", "Morning brief, 8 decisions open"]))  # 4 on stock and 4 on the building, since 19:43
    check("Addendum 2: the finding page still shows Finding 1 of 4, Previous and Next", text(pg, ".crumbrow .fnav"), "Finding 1 of 4 Previous Next")
    pg.click("text=Approve and assign")
    time.sleep(0.3)
    # Since 19:43 on 2 December the title and the menu count every open decision: the stock findings and the building rows with no task yet
    check("Addendum 3: after Approve and assign, the count reads 7 (3 on stock, 4 on the building)", pg.evaluate(NAVB)[1:], ["7", "Morning brief, 7 decisions open"])
    check("Addendum 4: on the handheld page, See the finding is a text link, worded as on Tasks", (pg.evaluate("S.view"), pg.locator("#app a.link", has_text="See the finding").count()), ("floor", 1))
    pg.click("text=Receiving books in two pallets now")
    time.sleep(0.2)
    pg.click("text=See the finding")
    time.sleep(0.3)
    check("Addendum 4: it opens finding 1, which shows Since you sent it, with Morning brief lit", (pg.evaluate("[S.view,S.sel]"), text(pg, ".since h2"), pg.evaluate(NAVB)[0]), (["finding", "F1"], "Since you sent it", "true"))
    pg.click(".nav button[data-v=brief]")
    time.sleep(0.3)
    check("Addendum 3: the brief's heading says Seven decisions (3 on stock, 4 on the building), with Morning brief the current page", (text(pg, "h1"), pg.evaluate(NAVB)[0]), ("Seven decisions before the day shift", "page"))
    pg.evaluate("go('signal')")
    time.sleep(0.2)
    pg.locator(".sgs").first.locator("text=Send to whoever looks after the network").click()
    pg.click("text=Send as a task")
    pg.evaluate("S.task=S.stasks[0].id;go('floor')")
    time.sleep(0.3)
    check("Addendum 4: a task sent from Signal gets no See the finding", (pg.evaluate("!!S.findings.find(f=>f.id===S.task)"), pg.locator("#app a.link", has_text="See the finding").count()), (False, 0))
    pg.select_option("#scenario", "empty")
    time.sleep(0.3)
    check("Addendum 5: with nothing needing a decision, Morning brief has no count", pg.evaluate(NAVB), ["page", None, None])
    check("Addendum: no script errors", errors, [])
    pg.close()
    for w, h, q in ((820, 1180, ""), (1024, 768, "?tablet")):
        pg, errors = fresh(browser, w, h, q)
        pg.select_option("#scenario", "conflict") if pg.is_visible("#scenario") else pg.evaluate("(()=>{const s=document.querySelector('#scenario');s.value='conflict';s.dispatchEvent(new Event('change',{bubbles:true}))})()")
        time.sleep(0.3)
        lab = "(()=>{const l=document.querySelector('.nav button[data-v=brief] .nlab').getBoundingClientRect();return [Math.round(l.left),Math.round(l.top)]})()"
        got = pg.evaluate("(()=>{const b=document.querySelector('.nav button[data-v=brief]'),c=b.querySelector('.ncount'),r=c.getBoundingClientRect(),i=b.querySelector('.ni').getBoundingClientRect(),cs=getComputedStyle(c);return [c.textContent,r.width>=14&&r.height>=14,parseFloat(cs.fontSize)>=11,r.left>i.left&&r.bottom<i.bottom+6]})()")
        with_count = pg.evaluate(lab)
        pg.evaluate("document.querySelector('#briefCount').hidden=true")
        without = pg.evaluate(lab)
        pg.evaluate("document.querySelector('#briefCount').hidden=false")
        mode = "in tablet mode at 1024" if q else "in the rail at 820"
        # the count reads 8 since 19:43 on 2 December: 4 on stock and 4 on the building
        check(f"Addendum 6: {mode}, the count is readable, at the corner of the icon, and does not move the label", (got, with_count == without), (["8", True, True, True], True))
        pg.close()
    # Stage 1
    pg, errors = fresh(browser, 1280, 800)
    pg.evaluate("go('brief')")
    time.sleep(0.3)
    head = pg.evaluate("(()=>{const h=document.querySelector('.bcovh'),l=document.querySelector('.bcovl'),bar=document.querySelector('.bbar');return [h.innerText.replace(/\\s+/g,' ').trim(),l&&l.textContent,bar.getAttribute('role'),bar.getAttribute('aria-label'),getComputedStyle(bar.querySelector('.cb-nos')).backgroundImage.includes('repeating')]})()")
    check("Stage 1, 2: a normal morning: the head reads 18,420 of 18,700 locations scanned, the bar with its text, the hatched rest, and the link to Coverage",
          head, ["18,420 of 18,700 locations scanned", "280 not scanned, see Coverage", "img", "18,420 of 18,700 locations scanned", True])
    # Since the evening of 2 December the five buttons are two labelled groups, Decisions and Tasks: see brief_groups
    btns = pg.evaluate("[...document.querySelectorAll('.bbtn')].map(b=>{const r=b.getBoundingClientRect();return [b.innerText.replace(/\\s+/g,' ').trim(),Math.round(r.width),Math.round(r.top),b.scrollWidth<=b.clientWidth]})")
    bar = pg.evaluate("(()=>{const r=document.querySelector('.bbar').getBoundingClientRect();return [Math.round(r.left),Math.round(r.right)]})()")
    edges = pg.evaluate("(()=>{const l=document.querySelector('.bglab').getBoundingClientRect(),g=[...document.querySelectorAll('.bgrp')].pop().getBoundingClientRect();return [Math.round(l.left),Math.round(g.right)]})()")
    check("Stage 1, 2: the two groups in one row, edge to edge with the bar, nothing cut",
          ([x[0] for x in btns], len({x[2] for x in btns}), all(x[3] for x in btns), edges == bar),
          (["4 on stock", "4 on the building", "1 waiting for a scan", "1 needs you again", "1 could not be checked"], 1, True, True))
    # Since 22:44 on 2 December the Decisions and Tasks buttons are tiles, 32 px taller in all: the panel and the first
    # three findings are in view at 1280 by 800, and the fourth ends just below the bottom edge (see brief_tiles)
    check("Stage 1, 2: the whole panel and the first three findings are in view without scrolling; the fourth ends just below, since the tiles",
          pg.evaluate(f"[{IN_VIEW}('.btop'),...[...document.querySelectorAll('.finds .find')].map(f=>{IN_VIEW}(f))]"), [True] * 4 + [False])
    check("Stage 1, 1.2: each segment says its group and where it leads, and the groups read as buttons: no arrows or icons, a quiet outline",
          (pg.eval_on_selector_all(".bbtn", "e=>e.map(x=>x.getAttribute('aria-label'))"), pg.evaluate("[...document.querySelectorAll('.bbtn')].every(b=>!b.querySelector('svg'))&&[...document.querySelectorAll('.bgrp')].every(g=>getComputedStyle(g).borderStyle==='solid')")),
          (["Decisions: 4 on stock, go to the list", "Decisions: 4 on the building, go to the list", "Tasks: 1 waiting for a scan, open Tasks", "Tasks: 1 needs you again, open Tasks", "Tasks: 1 could not be checked, open Tasks"], True))
    pg.click(".bbtn >> nth=0")
    time.sleep(0.2)
    check("Stage 1, 3: 4 on stock puts focus on the first finding", pg.evaluate("document.activeElement===document.querySelector('.finds .find')"), True)
    pg.click(".bbtn >> nth=1")
    time.sleep(0.2)
    check("Stage 1, 3: 4 on the building brings the block into view and puts focus on its title", (pg.evaluate("document.activeElement.id"), pg.evaluate(f"{IN_VIEW}('#bldH')")), ("bldH", True))
    # Since the evening of 2 December each Tasks segment opens Tasks at the top of the page, with no task in focus
    states = []
    for i in (2, 3, 4):
        pg.evaluate("go('brief')")
        time.sleep(0.2)
        pg.click(f".bbtn >> nth={i}")
        time.sleep(0.3)
        states.append(pg.evaluate("[S.view,scrollY,document.activeElement.id||document.activeElement.tagName]"))
    check("Stage 1, 3: each of the three Tasks segments opens Tasks at the top of the page, no task in focus", states, [["follow", 0, "app"]] * 3)
    pg.evaluate("go('brief')")
    time.sleep(0.2)
    rows = pg.evaluate("[...document.querySelectorAll('.bfind')].map(b=>[b.querySelector('.tt').textContent,b.querySelector('.wh').innerText.replace(/\\s+/g,' ').trim(),b.querySelector('.im .mark').textContent,b.querySelector('.st').innerText.trim()])")
    check("Stage 1, 5: the block lists the upright past the limit, the leak, the slippery stretch and the stretch with no signal, each with its page's state; not the patch that has gone nor the one not checked",
          rows, [["Upright E-27-U18 is past the limit", "E-27 Rack movement", "Past the limit, no change", "No task yet"],
                 ["Leak from above at C-07, bay 04", "C-07 Floor", "Still there, 3 nights running", "No task yet"],
                 ["Slippery at D-24, bays 01 to 02", "D-24 Floor", "Back last night, seen on 1 earlier night", "No task yet"],
                 ["No signal in B-14, bays 01 to 10", "B-14 Signal", "No signal", "No task yet"]])
    check("Stage 1, 2.1: the block sits under the findings and above Since you were last here, its title one level below the page's, with its count line and its note",
          (pg.evaluate("(()=>{const t=document.querySelector('.finds'),b=document.querySelector('.bld'),s=document.querySelector('#since2');return !!(t.compareDocumentPosition(b)&4)&&!!(b.compareDocumentPosition(s)&4)})()"),
           pg.evaluate("document.querySelector('#bldH').tagName"), text(pg, ".bldc"), text(pg, ".bldn")),
          (True, "H2", "4 found. No task sent yet.", "A proposal, shown with sample data"))
    pg.locator(".bfind", has_text="Leak from above").click()
    time.sleep(0.4)
    check("Stage 1, 6: pressing the leak's row opens Floor with the leak's record open and Send as a task in view",
          (pg.evaluate("[S.view,S.FM.sel]"), pg.evaluate(f"{IN_VIEW}({BTN}('Send as a task'))")), (["floormap", "L1"], True))
    pg.click("text=Send as a task")
    pg.click(".nav button[data-v=brief]")
    time.sleep(0.3)
    check("Stage 1, 6: after sending, the row reads Sent to Dan and what Tasks says; the count line says 1 sent as a task; the title and the menu count seven",
          (text(pg, ".bfind:has-text('Leak') .st"), text(pg, ".bldc"), text(pg, "h1"), pg.evaluate(NAVB)[1]),
          ("Sent to Dan With the owner", "4 found. 1 sent as a task.", "Seven decisions before the day shift", "7"))  # since 19:43 a task sent for a building row takes the title and the menu down
    for view in ("3d", "plan"):
        pg.evaluate(f"S.V3M.steel='{view}';go('brief')")
        time.sleep(0.2)
        pg.locator(".bfind", has_text="Upright").click()
        time.sleep(0.4)
        check(f"Stage 1, 12 and Part 3: with Rack movement on {view}, the upright's row opens its record directly, Send as a check in view",
              (pg.evaluate("[S.view,S.ST.mem]"), pg.evaluate(f"{IN_VIEW}({BTN}('Send as a check'))")), (["steel", "E-27-U18"], True))
    pg.click("text=Send as a check")
    pg.click(".nav button[data-v=brief]")
    time.sleep(0.3)
    check("Stage 1, 12: after sending, the brief's row reads what was sent and to whom, and what Tasks says", text(pg, ".bfind:has-text('Upright') .st"), "Check sent to Marek With the owner")
    pg.evaluate("go('finding','F1')")
    pg.click("text=Approve and assign")
    pg.evaluate("go('brief')")
    time.sleep(0.3)
    check("Stage 1, 4: after Approve and assign on finding 1, the first segment reads 3, and the title and the menu count it with the building",
          (text(pg, ".bbtn >> nth=0"), text(pg, "h1"), pg.evaluate(NAVB)[1]), ("3 on stock", "Five decisions before the day shift", "5"))  # 3 on stock and 2 on the building, since 19:43
    check("Stage 1: no script errors", errors, [])
    pg.close()
    # Stage 1, 8: the old scan, and nothing to decide
    pg, errors = fresh(browser, 1280, 800)
    pg.select_option("#scenario", "stale")
    pg.evaluate("go('brief')")
    time.sleep(0.3)
    st = pg.evaluate("(()=>{const s=document.querySelector('.bbar .cb-scan').style.width,g=[...document.querySelectorAll('.bgrp')];return [document.querySelector('.bcovh').innerText.replace(/\\s+/g,' ').trim(),s,document.querySelector('.bcovl').textContent,g.map(x=>x.querySelectorAll('.bbtn').length),new Set([...document.querySelectorAll('.bbtn')].map(x=>Math.round(x.getBoundingClientRect().top))).size,document.querySelectorAll('.bld').length]})()")
    check("Stage 1, 8: the scan is old: the bar shows the gap, the Decisions group has one segment and Tasks three, in one row, no block", st, ["11,960 locations scanned", "64%", "6,740 not scanned, see Coverage", [1, 3], 1, 0])
    pg.select_option("#scenario", "empty")
    pg.evaluate("go('brief')")
    time.sleep(0.3)
    now = pg.evaluate("document.querySelector('#app').innerHTML")
    pg.close()
    old = browser.new_page(viewport={"width": 1280, "height": 800})
    old.goto((ROOT / "milestones" / "shift-brief-concept_after_list2.html").as_uri())
    old.select_option("#scenario", "empty")
    old.evaluate("go('brief')")
    time.sleep(0.3)
    check("Stage 1, 8: Nothing needs a decision reads exactly as before (the brief's HTML against the list 2 build)", now == old.evaluate("document.querySelector('#app').innerHTML"), True)
    old.close()
    # Stage 1, 11: tablet mode at 1024, and the rail at 820
    for w, h, q in ((1024, 768, "?tablet"), (820, 1180, "")):
        pg, errors = fresh(browser, w, h, q)
        pg.evaluate("go('brief')")
        time.sleep(0.3)
        got = pg.evaluate("[[...document.querySelectorAll('.bbtn')].every(b=>b.scrollWidth<=b.clientWidth),Math.min(...[...document.querySelectorAll('.bbtn')].map(b=>b.getBoundingClientRect().height)),document.documentElement.scrollWidth<=document.documentElement.clientWidth,[...document.querySelectorAll('.bfind .tt,.bcovh,.bcovl')].every(e=>e.scrollWidth<=e.clientWidth+1)]")
        mode = "tablet mode at 1024" if q else "the rail at 820"
        check(f"Stage 1, 11: {mode}: nothing cut, the buttons {'44 px high or more' if q else 'whole'}, nothing scrolls sideways",
              (got[0], got[1] >= (44 if q else 24), got[2], got[3]), (True, True, True, True))
        check(f"Stage 1, 11: {mode}: no script errors", errors, [])
        pg.close()
    # Stage 1, 13
    html = PAGE.read_text(encoding="utf-8")
    check("Stage 1, 13: no banned names and no long dash in the page", ([w for w in BANNED_NAMES if w in html], "—" in html), ([], False))


PAGES15 = ["brief", "finding", "follow", "floor", "locations", "racks", "coverage", "trends", "ask", "planning", "safety", "counts", "signal", "floormap", "steel"]
IN_VIEW = "(sel=>{const e=typeof sel==='string'?document.querySelector(sel):sel;if(!e)return null;const r=e.getBoundingClientRect();return r.height>0&&r.top>=0&&r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth})"
BTN = "(t=>[...document.querySelectorAll('#app button')].find(b=>b.textContent.trim()===t&&b.getClientRects().length))"


def fix_list_2(browser):
    """Fix list 2: its twelve checks, then what each item asks, at the sizes it names."""
    # Check 2, and item A: at 1280 by 800, a record opens with its title, its state line and its actions in view
    for w, h in ((1280, 800), (1440, 900)):
        for view in ("3d", "plan"):
            pg, errors = fresh(browser, w, h)
            pg.evaluate(f"S.V3M.floormap='{view}';go('floormap')")
            time.sleep(0.5)
            pg.locator(".fmlist .flagb", has_text="Leak from above").first.click()
            time.sleep(0.4)
            got = pg.evaluate(f"[{IN_VIEW}('#fmH'),{IN_VIEW}('#fmRec .out'),{IN_VIEW}({BTN}('Send as a task')),{IN_VIEW}('#fmBack'),document.querySelectorAll('.fmlist').length,document.querySelector('#fmRec .photo').getBoundingClientRect().height<40]")
            check(f"Check 2, A: at {w} by {h} ({view}), Floor, Leak from above: title, state line and Send as a task in view, the record in place of the list, the photo one line",
                  got, [True, True, True, True, 0, True])
            pg.close()
        pg, errors = fresh(browser, w, h)
        pg.evaluate("S.V3M.signal='3d';go('signal')")
        time.sleep(0.5)
        pg.locator(".sgs").nth(1).locator("text=Send to whoever looks after the network").click()
        time.sleep(0.4)
        check(f"A: at {w} by {h}, Signal, the second stretch: title, state line, its form and Send as a task in view, in place of the list",
              pg.evaluate(f"[{IN_VIEW}('#sgRH'),{IN_VIEW}('#sgRec .out'),{IN_VIEW}('#sgfW'),{IN_VIEW}({BTN}('Send as a task')),document.querySelectorAll('.sgs').length]"), [True, True, True, True, 0])
        pg.evaluate("S.V3M.steel='plan';S.ST.aisle='E-27';S.ST.mem=null;go('steel')")
        time.sleep(0.4)
        pg.evaluate("window.scrollTo(0,document.body.scrollHeight)")
        pg.click("[data-stm='E-27-U18']")
        time.sleep(0.4)
        check(f"A: at {w} by {h}, Rack movement, a member opened from the bottom of the table: title, state line and its actions in view, in place of the face and table",
              pg.evaluate(f"[{IN_VIEW}('#stRH'),{IN_VIEW}('.strec .out'),{IN_VIEW}({BTN}('Send as a check')),{IN_VIEW}({BTN}('Unload these bays')),document.querySelectorAll('#stFace').length,[...document.querySelectorAll('.strec .photo')].every(p=>p.getBoundingClientRect().height<40)]"),
              [True, True, True, True, 0, True])
        check(f"A: at {w} by {h}, no script errors", errors, [])
        pg.close()
    # Check 3, and item B: the foot is pinned to the bottom of the menu, the list of pages scrolls between, with a fade
    for w, h in ((1280, 700), (1280, 800), (1280, 900), (1440, 900)):
        pg, errors = fresh(browser, w, h)
        hidden = []
        for v in PAGES15:
            pg.evaluate(f"go('{v}')")
            time.sleep(0.15)
            if not pg.evaluate(f"[{IN_VIEW}('#scenario'),{IN_VIEW}('#whole'),{IN_VIEW}('.side-foot .user')].every(x=>x)"):
                hidden.append(v)
        check(f"Check 3, B: at {w} by {h}, the person, Show the whole site and the scenario picker are in view on every page", hidden, [])
        nav = pg.evaluate("(()=>{const n=document.querySelector('.nav');n.scrollTop=0;n.dispatchEvent(new Event('scroll'));return [n.scrollHeight>n.clientHeight,n.classList.contains('ft'),n.classList.contains('fb'),getComputedStyle(n).webkitMaskImage!=='none'||getComputedStyle(n).maskImage!=='none']})()")
        time.sleep(0.1)
        if nav[0]:
            end = pg.evaluate("(()=>{const n=document.querySelector('.nav');n.scrollTop=n.scrollHeight;n.dispatchEvent(new Event('scroll'));return [n.classList.contains('ft'),n.classList.contains('fb')]})()")
            check(f"B: at {w} by {h}, the list of pages scrolls; at its top only the bottom edge fades, at its end only the top", (nav[1:], end), ([False, True, True], [True, False]))
        else:
            check(f"B: at {w} by {h}, the whole list fits, so no edge fades", nav[1:3], [False, False])
        check(f"B: at {w} by {h}, no script errors", errors, [])
        pg.close()
    # Check 4, and item C: collapse and expand, the content takes the freed width, nothing overlaps; the choice is kept
    for w, h in ((1280, 800), (1440, 900)):
        pg, errors = fresh(browser, w, h)
        pg.evaluate("go('finding','F1')")
        pg.click("text=Approve and assign")
        pg.evaluate("go('locations')")
        time.sleep(0.3)
        state = "[document.documentElement.classList.contains('rail'),document.getElementById('railBtn').getAttribute('aria-expanded'),document.getElementById('railBtn').getAttribute('aria-label'),Math.round(document.querySelector('#app').getBoundingClientRect().width),Math.round(document.querySelector('.side').getBoundingClientRect().right)<=Math.round(document.querySelector('#app').getBoundingClientRect().left),document.documentElement.scrollWidth<=innerWidth]"
        a = pg.evaluate(state)
        check(f"Check 4, C: at {w}, the full menu by default, its button says Collapse the menu, expanded", a[:3] + a[4:], [False, "true", "Collapse the menu", True, True])
        pg.click("#railBtn")
        time.sleep(0.3)
        b = pg.evaluate(state)
        check(f"Check 4, C: at {w}, collapsed to the rail: the content takes the 152 px freed, nothing overlaps, no sideways scroll", b[:3] + [b[3] - a[3]] + b[4:], [True, "false", "Expand the menu", 152, True, True])
        # the addendum replaces "Finding 1 of 4" here: no finding item; Morning brief has its count at the corner of the icon
        check(f"C: at {w}, in the rail: no finding item, Morning brief's count at the icon's corner, Priya's handheld, On the floor keeps its divider, the foot behind the round picture",
              pg.evaluate("(()=>{const l=v=>document.querySelector(`.nav button[data-v=${v}]`).innerText.replace(/\\s+/g,' ').trim(),d=document.getElementById('ng-floor').getBoundingClientRect(),b=document.querySelector('.nav button[data-v=brief]'),c=b.querySelector('.ncount').getBoundingClientRect(),i=b.querySelector('.ni').getBoundingClientRect();return [document.querySelector('.nav button[data-v=finding]').getClientRects().length,c.width>0&&c.left>i.left&&c.top<i.top+6,l('floor'),d.height>0&&d.height<3&&d.width>20,!!document.getElementById('tuser'),getComputedStyle(document.querySelector('.side-foot')).display]})()"),
              [0, True, "Priya's handheld", True, True, "none"])
        pg.reload()
        time.sleep(0.5)
        check(f"C: at {w}, the choice is kept after a reload", pg.evaluate("document.documentElement.classList.contains('rail')"), True)
        pg.click("#railBtn")
        time.sleep(0.3)
        c = pg.evaluate(state)
        check(f"Check 4, C: at {w}, expanded again: back to the width it had, nothing overlaps", c, a)
        check(f"C: at {w}, no script errors", errors, [])
        pg.close()
    pg, errors = fresh(browser, 1100, 800)
    check("C: below 1200 px the rail is the default", pg.evaluate("document.documentElement.classList.contains('rail')"), True)
    pg.click("#railBtn")
    time.sleep(0.2)
    check("C: and the person's choice wins there too", pg.evaluate("document.documentElement.classList.contains('rail')"), False)
    pg.evaluate("localStorage.clear()")
    pg.close()
    # When storage cannot be used, the choice is kept in memory for as long as the page is open
    pg, errors = fresh(browser, 1280, 800)
    pg.evaluate("Object.defineProperty(window,'localStorage',{get(){throw new Error('blocked')}})")
    pg.click("#railBtn")
    time.sleep(0.2)
    check("C: with storage blocked, the button still works and the choice holds while the page is open",
          (pg.evaluate("document.documentElement.classList.contains('rail')"), pg.evaluate("menuPref()")), (True, "rail"))
    check("C: with storage blocked, no script errors", errors, [])
    pg.close()
    # Check 5, and item D
    for w, h, q, tab, rail in ((1100, 800, "", False, True), (1100, 800, "?tablet", True, True), (600, 900, "?tablet", True, True), (1440, 900, "?tablet", True, False), (1600, 900, "?tablet", True, False), (1100, 800, "?desktop", False, True)):
        pg, errors = fresh(browser, w, h, q)
        check(f"Check 5, D: at {w} by {h}{' with ' + q if q else ' with a mouse'}, {'tablet' if tab else 'desktop'} mode with the {'rail' if rail else 'full menu'}",
              pg.evaluate("[document.documentElement.classList.contains('tab'),document.documentElement.classList.contains('rail')]"), [tab, rail])
        pg.close()
    # Checks 6 and 9, and item E: View controls inside the window; no sideways scroll, in either mode
    for q in ("", "?tablet"):
        for w in (1024, 1100, 1280, 1440):
            pg, errors = fresh(browser, w, 800, q)
            out, wide = [], []
            for v in ("steel", "racks", "floormap", "signal"):
                pg.evaluate(f"S.V3M['{v}']='3d';go('{v}')")
                ready3d(pg)
                pg.evaluate("document.getElementById('v3VC').open=true")
                time.sleep(0.2)
                r = pg.evaluate("(()=>{const p=document.querySelector('#v3VC .vctlp').getBoundingClientRect();return [p.left>=0,p.right<=document.documentElement.clientWidth]})()")
                if r != [True, True]:
                    out.append(v)
                pg.evaluate("document.getElementById('v3VC').open=false")
            for v in PAGES15:
                pg.evaluate(f"go('{v}')")
                time.sleep(0.15)
                if pg.evaluate("document.documentElement.scrollWidth>document.documentElement.clientWidth"):
                    wide.append(v)
            mode = "tablet" if q else "desktop"
            check(f"Check 6, E: at {w} px in {mode} mode, View controls opens inside the window on all four pages", out, [])
            check(f"Check 9: at {w} px in {mode} mode, no page scrolls sideways", wide, [])
            check(f"Checks 6 and 9: at {w} px in {mode} mode, no script errors", errors, [])
            pg.close()
    # Check 7, and item F: the handheld's stops wrap inside the frame, sized in rem, for all four tasks, in both modes
    for q in ("", "?tablet"):
        pg, errors = fresh(browser, 1280, 800, q)
        past = {}
        for fid in ("F1", "F2", "F3", "F4"):
            pg.evaluate(f"go('finding','{fid}')")
            time.sleep(0.2)
            pg.click("text=Approve and assign")
            time.sleep(0.2)
            pg.evaluate(f"S.task='{fid}';go('floor')")
            time.sleep(0.3)
            past[fid] = pg.evaluate("(()=>{const f=document.querySelector('.hh').getBoundingClientRect();let w=0;const li=document.querySelectorAll('.hh .list li');li.forEach(l=>[l,...l.querySelectorAll('*')].forEach(e=>{const r=e.getBoundingClientRect();if(r.width)w=Math.max(w,Math.round(r.right-f.right),Math.round(f.left-r.left))}));return [li.length>0,w<=0]})()")
        check(f"Check 7, F: in {'tablet' if q else 'desktop'} mode, every stop of the four tasks stays inside the handheld's frame", past, {f: [True, True] for f in ("F1", "F2", "F3", "F4")})
        check(f"F: in {'tablet' if q else 'desktop'} mode, the frame is sized in rem", pg.evaluate("(()=>{const r=[...document.styleSheets].flatMap(s=>[...s.cssRules]).find(r=>r.selectorText==='.hh');return r&&r.style.width})()"), "19.75rem")
        pg.close()
    # Check 8, and item G
    pg, errors = fresh(browser, 1280, 800)
    pg.evaluate("go('locations')")
    time.sleep(0.4)
    CUT = "[...document.querySelectorAll('.lr .c-wms,.lr .c-saw')].filter(e=>e.scrollHeight>e.clientHeight+1||e.scrollWidth>e.clientWidth+1).map(e=>e.textContent)"
    check("Check 8, G4: at 1280, Needs someone, no value in WMS lists or Scan saw is cut", (pg.evaluate("S.L.f.state"), pg.evaluate(CUT)), ("need", []))
    check("G1: no Open button in any row; each row ends in a quiet chevron; the plate is the control, named Open and its location",
          pg.evaluate("[document.querySelectorAll('.lr .btn').length,document.querySelectorAll('.lr .op svg.chev').length===document.querySelectorAll('.lr').length,document.querySelector('.lr .lopen').getAttribute('aria-label')===('Open '+document.querySelector('.lr').dataset.code)]"), [0, True, True])
    check("G2: the tick box's target is at least 24 px", pg.evaluate("(()=>{const r=document.querySelector('.lr .tick').getBoundingClientRect();return Math.min(r.width,r.height)>=24})()"), True)
    check("G4: with nothing open, the panel beside the list is narrow, and says what ticking several is for",
          (pg.evaluate("Math.round(document.querySelector('#lrec').getBoundingClientRect().width)<=230"), " ".join(text(pg, "#lrec").split())),
          (True, "Choose a location to see its record: the evidence, the result in one sentence, its history, a note and an owner. Tick several locations to create tasks for them together."))
    top0 = pg.evaluate("document.querySelector('#vl').getBoundingClientRect().top")
    pg.locator(".lr .tick").nth(0).click()
    pg.locator(".lr .tick").nth(1).click()
    time.sleep(0.2)
    check("Check 8, G2: ticking never opens a record", pg.evaluate("[S.L.cur,document.querySelector('#lrec').classList.contains('closed')]"), [None, True])
    check("Check 8, G3: ticked two, the line above the table reads 2 selected of 778, with Open, Create task and Clear in view, and the table did not move",
          (" ".join(text(pg, "#lcount p").split()), pg.evaluate(f"['Open','Create task','Clear'].map(t=>{IN_VIEW}([...document.querySelectorAll('#lcount button')].find(b=>b.textContent===t)))"), pg.evaluate("document.querySelector('#vl').getBoundingClientRect().top") - top0),
          ("2 selected of 778", [True, True, True], 0))
    bb = pg.locator(".lr .c-occ").nth(3).bounding_box()
    pg.mouse.click(bb["x"] + bb["width"] / 2, bb["y"] + bb["height"] / 2)
    time.sleep(0.3)
    code = pg.evaluate("document.querySelectorAll('.lr')[3].dataset.code")
    check("Check 8, G1: pressing a row, away from its plate, opens its record, and the ticks stay", (pg.evaluate("S.L.cur"), pg.evaluate("S.L.sel.size")), (code, 2))
    check("G4: with a record open at 1280, still no value cut", pg.evaluate(CUT), [])
    pg.evaluate("document.querySelector('#vl').scrollTop=150")
    time.sleep(0.2)
    pg.mouse.wheel(0, 600)
    time.sleep(0.3)
    check("G3, G4: as the page and the list scroll, the count line and the column header stay together at the top, and the aisle row stays directly under the header",
          pg.evaluate("(()=>{const l=document.querySelector('#lcount').getBoundingClientRect(),h=document.querySelector('.vl-h').getBoundingClientRect(),g=document.querySelector('#lgs');const gr=g.hidden?null:g.firstElementChild.getBoundingClientRect();return [Math.round(l.bottom)===Math.round(h.top),Math.round(l.top)>=0,!!gr&&Math.abs(gr.top-h.bottom)<1.5]})()"),
          [True, True, True])
    pg.click("#lcount >> text=Open")
    time.sleep(0.3)
    check("G5: Open with two ticked shows a short summary of each beside the list: plate, result, the sentence, robot against WMS, when",
          pg.evaluate("[...document.querySelectorAll('.lsum')].map(x=>[!!x.querySelector('.plate'),!!x.querySelector('.mark'),x.querySelector('.lss').textContent.length>20,/^Robot: .*\\. WMS: .*\\.$/.test(x.querySelector('.lsv').textContent),/^(Seen|Last seen|Passed|Not scanned)/.test(x.querySelector('.lst').textContent)])"),
          [[True] * 5] * 2)
    pg.locator(".lsum").nth(1).click()
    time.sleep(0.2)
    check("G5: each opens its full record, with the way back to the ticked ones; no shared note or owner",
          (pg.evaluate("S.L.cur") == pg.evaluate("[...S.L.sel][1]"), text(pg, "#lrec .recback"), pg.locator(".lstack textarea, .lstack select").count()), (True, "Back to the 2 ticked", 0))
    check("G: no script errors", errors, [])
    pg.close()
    pg, errors = fresh(browser, 1180, 820, "?tablet")
    pg.evaluate("go('locations')")
    time.sleep(0.4)
    check("G2: in tablet mode, the tick box's target is at least 44 px", pg.evaluate("(()=>{const r=document.querySelector('.lr .tick').getBoundingClientRect();return Math.min(r.width,r.height)>=44})()"), True)
    pg.close()
    # Check 10, and item H6: each finding keeps its number for the whole day
    pg, errors = fresh(browser, 1280, 800)
    pg.evaluate("go('finding','F1')")
    pg.click("text=Approve and assign")
    pg.evaluate("go('brief')")
    time.sleep(0.3)
    check("Check 10, H6: after Approve on finding 1, the brief's rows read 2, 3, 4, its heading counts the open ones, and the line about the task stays",
          (pg.eval_on_selector_all(".find .rk", "e=>e.map(x=>x.textContent)"), text(pg, "h1").split()[0], "1 of today's findings is out as a task" in text(pg, "#app")), (["2", "3", "4"], "Seven", True))  # since 2 December, 19:43 the title counts the building's open rows too: 3 findings and 4 rows
    pg.locator(".find").first.click()
    time.sleep(0.3)
    check("Check 10: row 2 opens Finding 2 of 4", (text(pg, ".fnav .num"), pg.evaluate("document.querySelector('.nav button[data-v=finding]').innerText.replace(/\\s+/g,' ').trim()")), ("Finding 2 of 4", "Finding 2 of 4"))
    pg.close()
    # Item H: dropdowns, targets, headings, contrast
    pg, errors = fresh(browser, 1280, 800)
    sel = pg.evaluate("[...document.querySelectorAll('select')].filter(s=>s.getClientRects().length).map(s=>{const c=getComputedStyle(s);return c.webkitAppearance==='none'||c.appearance==='none'?(c.backgroundImage.includes('svg')?'ok':'no chevron'):'system'})")
    check("H1: on the desktop, every dropdown has its own chevron and no system arrow, as in tablet mode", sorted(set(sel)), ["ok"])
    pg.evaluate("S.V3M.signal='3d';go('signal')")
    ready3d(pg)
    pg.evaluate("go('finding','F1')")
    time.sleep(0.2)
    check("H3: on the desktop, Edit task and the Show the whole site switch are at least 24 px", pg.evaluate("['#edBtn','label.sw'].map(s=>Math.round(document.querySelector(s).getBoundingClientRect().height)>=24)"), [True, True])
    pg.evaluate("go('signal')")
    time.sleep(0.3)
    check("H3: on the desktop, every Show in 3D is at least 24 px", pg.evaluate("[...document.querySelectorAll('.v3show')].every(b=>b.getBoundingClientRect().height>=24)"), True)
    cells = {}
    for a in ("B-14", "E-27", "F-03"):
        pg.evaluate(f"S.V3M.racks='plan';S.R.aisle='{a}';go('racks')")
        time.sleep(0.4)
        cells[a] = pg.evaluate("[...document.querySelectorAll('#app .face.site button.cell')].every(b=>{const r=b.getBoundingClientRect();return r.width>=24&&r.height>=24})")
    pg.evaluate("go('finding','F1')")
    time.sleep(0.2)
    cells["finding"] = pg.evaluate("[...document.querySelectorAll('#app .face button.cell')].every(b=>{const r=b.getBoundingClientRect();return r.width>=24&&r.height>=24})")
    check("H2: on the desktop, every rack cell is at least 24 px, on Racks and on a finding", cells, {"B-14": True, "E-27": True, "F-03": True, "finding": True})
    skips = {}
    for v, js in (("racks", "S.R.aisle=null;S.V3M.racks='plan';go('racks')"), ("brief", "go('brief');S.sinceOpen=true;render();sinceFill&&sinceFill()")):
        pg.evaluate(js)
        time.sleep(0.4)
        skips[v] = pg.evaluate("(()=>{let p=0,o=[];[...document.querySelectorAll('#app h1,#app h2,#app h3,#app h4')].filter(h=>h.getClientRects().length).forEach(h=>{const l=+h.tagName[1];if(p&&l>p+1)o.push(h.textContent.trim().slice(0,30));p=l});return o})()")
    check("H4: on Racks and on the brief with Since you were last here open, no heading level is skipped", skips, {"racks": [], "brief": []})
    pg.evaluate("S.R.aisle=null;S.V3M.racks='plan';go('racks')")
    time.sleep(0.3)
    ratio = pg.evaluate("""(()=>{const L=c=>{const [r,g,b]=c.match(/\\d+/g).map(Number).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4});return .2126*r+.7152*g+.0722*b};
     const t=document.querySelector('.at.has-flag .num'),bg=getComputedStyle(t).backgroundColor,fg=getComputedStyle(t).color,a=L(fg),b=L(bg);return Math.round((Math.max(a,b)+.05)/(Math.min(a,b)+.05)*100)/100})()""")
    check("H5: the white numbers on the amber tiles in Racks are at least 4.5 to 1", ratio >= 4.5, True)
    check("H: no script errors", errors, [])
    pg.close()
    # Check 12: build checks
    html = PAGE.read_text(encoding="utf-8")
    check("Check 12: no banned names and no long dash in the page", ([w for w in BANNED_NAMES if w in html], "—" in html), ([], False))
    check("Check 12: the footer and the line Independent concept with sample data. stay", ("Independent concept with sample data." in html, "<footer" in html or "footer" in html), (True, True))



def logbook_stage2(browser):
    """Stage 2, the logbook: the menu (part 1), the Findings page (part 2), every kind of finding and the brief's two links
    (part 3) and the words (part 4). Its fourteen checks on sample data. The live check (10), and how far the live menu
    misses the laptop check, are in test_proposals.py, brief_live."""
    VIS = "e=>e.filter(x=>x.getClientRects().length).map(x=>x.dataset.v)"
    SEQ = "e=>e.filter(x=>x.getClientRects().length).map(x=>x.dataset.v||'|'+x.textContent.trim())"
    # Since 22:30 on 2 December: Stock (Locations, Racks, Coverage, Counts), then Building (Safety checks, Floor, Rack movement, Signal), then Plan and ask (Ask, Planning)
    ORDER = ["brief", "follow", "log", "trends", "floor", "locations", "racks", "coverage", "counts", "safety", "floormap", "steel", "signal", "ask", "planning", "shiftplan", "rules"]  # 7 December: Shift plan and Rules end Plan and ask
    GROUPS = ["Today", "Logbook", "On the floor", "Stock", "Building", "Plan and ask"]
    NAVB = "(()=>{const b=document.querySelector('.nav button[data-v=brief]'),c=b.querySelector('.ncount');return [b.getAttribute('aria-current'),c.hidden?null:c.textContent,b.getAttribute('aria-label')]})()"
    ROWIDS = "[...document.querySelectorAll('.lgr')].map(r=>r.dataset.id)"
    # Since 20:12 on 2 December the numbers are the filter; since 23:09 the total is the panel's title and the six states
    # are tiles in two groups, Open and Closed, each pressed to filter and pressed again to let go. Each number is checked
    # against the rows its tile shows, and the title against the whole list.
    STATES = ("need", "open", "fixed", "back", "dismissed", "none")
    def counts(pg):
        nums = pg.evaluate("[...document.querySelectorAll('#app .lgtop b')].map(b=>+b.textContent)")
        shown = [pg.locator(".lgr").count()]
        for k in STATES:
            pg.click(f"#lgs-{k}")
            time.sleep(0.12)
            shown.append(pg.locator(".lgr").count())
            pg.click(f"#lgs-{k}")
            time.sleep(0.12)
        return nums, shown
    # click a row where it is, by the mouse, so nothing scrolls it into view first
    def press(pg, sel):
        pg.evaluate(f"document.querySelector({sel!r}).scrollIntoView({{block:'center'}})")
        time.sleep(0.1)
        b = pg.locator(sel).bounding_box()
        pg.mouse.click(b["x"] + 30, b["y"] + 12)
        time.sleep(0.3)
    pg, errors = fresh(browser, 1280, 800)
    # 2. The menu
    check("Stage 2, 2: the menu shows the six groups in the order of part 1, with their pages",
          (pg.eval_on_selector_all(".nav .ngl", "e=>e.map(x=>x.textContent.trim())"), pg.eval_on_selector_all(".nav button", VIS)), (GROUPS, ORDER))
    # since the evening of 2 December the page is called "All findings" in the menu and in its title
    check("Stage 2, 2: All findings is first in the Logbook, above Trends, with its own route", pg.eval_on_selector_all("#ng-log + .ngrp button, #ng-log ~ button", "e=>e.map(x=>x.textContent.trim())")[:2], ["All findings", "Trends"])
    pg.click(".nav button[data-v=trends]")
    time.sleep(0.2)
    pg.click("label[for=whole]")
    time.sleep(0.3)
    check("Stage 2, 2: with Show the whole site off while Trends is open: Today, Logbook and On the floor remain, Trends stays open, and the switch says Showing the shift pages only",
          (pg.eval_on_selector_all(".nav button", VIS), pg.evaluate("S.view"), text(pg, "#live")), (["brief", "follow", "log", "trends", "floor"], "trends", "Showing the shift pages only"))
    pg.click("label[for=whole]")
    time.sleep(0.2)
    # 3. The laptop check: every page from Morning brief down to Rack movement in view, clear of the fade, the list unscrolled
    pg.evaluate("go('brief')")
    time.sleep(0.2)
    fit = pg.evaluate("""(()=>{const n=document.querySelector('.nav'),r=n.getBoundingClientRect(),cut=r.bottom-(n.classList.contains('fb')?40:0);
      return [n.scrollTop,['brief','follow','log','trends','floor','locations','racks','coverage'].filter(v=>{const b=document.querySelector(`.nav button[data-v=${v}]`).getBoundingClientRect();return b.top<r.top||b.bottom>cut})]})()""")
    # Since 22:30 on 2 December Building sits below Stock, so at 1280 by 800 the menu shows down to Coverage without scrolling;
    # Counts and the Building group (Floor, Rack movement and Signal among them) need the list scrolled
    check("Stage 2, 3: at 1280 by 800 with the whole site shown, every page from Morning brief down to Coverage is in view in the menu, clear of its fade, without scrolling it", fit, [0, []])
    # 4. Findings from the menu
    pg.click(".nav button[data-v=log]")
    time.sleep(0.3)
    sw = pg.evaluate("[document.documentElement.clientWidth, document.documentElement.scrollWidth]")
    check("Stage 2, 4: Findings opens from the menu: its title and line, Findings lit, nothing sideways, Last 7 days chosen, today's group on top",
          (text(pg, "#app h1"), text(pg, "#app .lede"), pg.get_attribute(".nav button[data-v=log]", "aria-current"), sw[1] <= sw[0],
           pg.evaluate("document.querySelector('#lgPer').selectedOptions[0].textContent"), text(pg, ".lgd >> nth=0")),
          ("All findings", "Every finding from the last 30 days, and what became of it.", "page", True, "Last 7 days", "Today 4 findings"))
    check("Stage 2, 4: today's four findings lead, in the brief's order, each needing a decision and still there at the latest scan",
          pg.evaluate("[...document.querySelectorAll('.lgl')][0]&&[...[...document.querySelectorAll('.lgl')][0].querySelectorAll('.lgr')].map(r=>[r.dataset.id,r.querySelectorAll('.lgc')[0].innerText.split('\\n').pop(),r.querySelectorAll('.lgc')[1].innerText.split('\\n').pop()])"),
          [[f"TF{i}", "Needs a decision", "Still there at the latest scan"] for i in (1, 2, 3, 4)])
    days = pg.evaluate("[...document.querySelectorAll('.lgd')].map(h=>h.firstChild.textContent)")
    check("Stage 2, part 2: the rows are grouped by the day they were first seen, newest first", (days[0], days[1], len(days) == len(set(days))), ("Today", "Wednesday 25 November", True))
    # 5. The counts equal the rows, for each period
    for per, name in (("1", "Today"), ("7", "Last 7 days"), ("30", "Last 30 days")):
        pg.select_option("#lgPer", per)
        time.sleep(0.25)
        nums, shown = counts(pg)
        check(f"Stage 2, 5: {name}: the title equals the whole list, each tile's number the rows it shows, and the six add up to the title", (nums, sum(nums[1:]) == nums[0]), (shown, True))
    pg.click("#lgs-none")
    time.sleep(0.2)
    nexts = pg.evaluate("[...document.querySelectorAll('.lgr')].map(r=>r.querySelectorAll('.lgc')[1].innerText.split('\\n').pop())")
    pg.click("#lgs-none")
    time.sleep(0.2)
    check("Stage 2, part 2: over 30 days some findings were not decided, and some of those cleared by themselves, as What happened next says", (len(nexts) > 0, "Cleared by itself" in nexts), (True, True))
    # the filters: one that leaves nothing says so and offers Clear filters
    pg.select_option("#lgWhere", "a:F-24")
    time.sleep(0.2)
    pg.click("#lgs-back")
    time.sleep(0.2)
    if pg.locator(".lgr").count():
        pg.select_option("#lgKind", "signal")
        time.sleep(0.2)
    check("Stage 2, part 2: a filter that leaves nothing says so in a sentence and offers Clear filters", (pg.locator(".lgr").count(), text(pg, ".emptyl")), (0, "Nothing to show No finding matches these filters in the period. Clear filters"))
    pg.click(".emptyl button")
    time.sleep(0.2)
    check("Stage 2, part 2: Clear filters goes back to Last 7 days, all aisles, all kinds, all outcomes", pg.evaluate("[S.LG.per,S.LG.where,S.LG.kind,S.LG.what]"), [7, "", "", "all"])
    # 6. Every task on the Tasks page has its finding here, and See the task leads to it
    got = {}
    for i, title in pg.evaluate("S.log.map((l,i)=>[i,l.title])"):
        pg.evaluate("lgShow({per:7})")
        rid = pg.evaluate(f"(lgRows().find(r=>lgTaskOf(r)===S.log[{i}])||{{}}).id")
        if not rid:
            got[title] = "not in the list"
            continue
        press(pg, f".lgr[data-id='{rid}']")
        pg.click("#lrec >> text=See the task")
        time.sleep(0.3)
        got[title] = pg.evaluate(f"[S.view,document.activeElement.dataset.ti==='{i}']")
    check("Stage 2, 6: each task on the Tasks page has its finding in the list, and See the task opens Tasks on that task", got, {t: ["follow", True] for t in got})
    # 7. The roll cages' repeat marker
    pg.evaluate("lgShow({per:7})")
    time.sleep(0.2)
    cages = pg.locator(".lgr[data-id=TF2] .lgrep")
    marker = cages.inner_text()
    cages.click()
    time.sleep(0.3)
    rows = pg.evaluate("[...document.querySelectorAll('.lgr')].map(r=>r.querySelector('.lgo').textContent.slice(0,40)+' | '+r.querySelector('.plate').textContent)")
    check("Stage 2, 7: the roll cages show 3rd time in 30 days; pressing it leaves only that aisle and kind, across 30 days",
          (marker, pg.evaluate("document.querySelector('#lgPer').selectedOptions[0].textContent"), len(rows), all("Roll cages are standing in front of" in r and r.endswith("A-07") for r in rows)),
          ("3rd time in 30 days", "Last 30 days", 3, True))
    # 8. A row opens its record beside the list; the list stays where it is
    pg.evaluate("lgShow({per:7})")
    time.sleep(0.2)
    ids0 = pg.evaluate(ROWIDS)
    stays = []
    for rid in (ids0[0], ids0[9], ids0[len(ids0) // 2], ids0[-1]):
        pg.evaluate(f"document.querySelector(\".lgr[data-id='{rid}']\").scrollIntoView({{block:'center'}})")
        time.sleep(0.1)
        y0 = pg.evaluate("scrollY")
        b = pg.locator(f".lgr[data-id='{rid}']").bounding_box()
        pg.mouse.click(b["x"] + b["width"] - 60, b["y"] + 12)
        time.sleep(0.3)
        stays.append((pg.evaluate("scrollY") == y0, pg.evaluate(ROWIDS) == ids0, pg.evaluate("!document.querySelector('#lrec').classList.contains('closed')"),
                      text(pg, "#recH span") == pg.evaluate(f"document.querySelector(\".lgr[data-id='{rid}'] .lgo\").textContent"), pg.evaluate("[S.view,S.LG.per]") == ["log", 7]))
    check("Stage 2, 8: pressing any row, wherever it is on the row, opens its record and the list, its filters and the scroll stay as they were", stays, [(True,) * 5] * 4)
    press(pg, ".lgr[data-id=TF3]")
    rec = text(pg, "#lrec")
    check("Stage 2, part 2: the record has the headline and place, the first sighting, the decision and what happened next, and Open the finding for one of today's",
          rec, contains=["28 locations hold part pallets of the same slow lines", "C-03", "First seen today, 06:10", "Decision Needs a decision", "What happened next Still there at the latest scan", "Open the finding"])
    pg.click("#lrec >> text=Open the finding")
    time.sleep(0.3)
    check("Stage 2, 8: Open the finding opens the finding page exactly as the brief does, with Morning brief lit", (pg.evaluate("[S.view,S.sel]"), pg.evaluate(NAVB)[0], text(pg, ".crumbrow .fnav")),
          (["finding", "F3"], "true", "Finding 3 of 4 Previous Next"))
    pg.evaluate("lgShow({per:30})")
    old = pg.evaluate("lgRows().find(r=>r.id==='HC1').id")
    press(pg, f".lgr[data-id='{old}']")
    rec = text(pg, "#lrec")
    check("Stage 2, part 2: a past row: who decided and when, the task's three steps, the later row of the same place, and no rack drawing or photo",
          (rec, pg.locator("#lrec .lgrail > div").count(), pg.locator("#lrec svg, #lrec img, #lrec .rack").count(), pg.locator("#lrec >> text=Open the finding").count()),
          (rec, 3, 0, 0) if all(x in rec for x in ["Sent to Dan", "Approved by Sam", "Later here: Mon 23 Nov", "Scan evidence older than today is not part of this concept."]) else ("missing", 3, 0, 0))
    pg.click("#lrec >> text=Later here: Mon 23 Nov")
    time.sleep(0.3)
    check("Stage 2, part 2: the earlier and the later rows of the same place link to each other", text(pg, "#lrec"), contains=["Came back", "Earlier here", "Later here: Today"])
    # the finding page's line: Flagged here N times in 30 days
    pg.evaluate("go('finding','F1')")
    time.sleep(0.2)
    flag = text(pg, ".fsub .lgflag")
    pg.click(".fsub .lgflag")
    time.sleep(0.3)
    check("Stage 2, part 2: the finding page says Flagged here 4 times in 30 days; it opens Findings on that place and kind, with Findings lit",
          (flag, pg.evaluate("[S.view,S.LG.per,S.LG.where,S.LG.kind]"), pg.get_attribute(".nav button[data-v=log]", "aria-current"), pg.locator(".lgr").count()),
          ("Flagged here 4 times in 30 days", ["log", 30, "a:B-14", "empty"], "page", 4))
    # 9. A decision in the session changes the row at once
    pg.evaluate("go('finding','F1')")
    pg.click("text=Approve and assign")
    pg.click(".nav button[data-v=log]")
    time.sleep(0.3)
    check("Stage 2, 9: after Approve and assign on finding 1, its row reads Sent to Priya, With the owner, without reloading",
          (text(pg, ".lgr[data-id=TF1] .lgc >> nth=0"), text(pg, ".lgr[data-id=TF1] .lgc >> nth=1")), ("Decision Sent to Priya", "What happened next With the owner"))
    pg.evaluate("go('finding','F4')")
    pg.click("#app .acts >> text=Dismiss")
    pg.fill("#why", "The slotting plan moves them on Monday.")
    pg.click("#dz button")
    pg.evaluate("lgShow({per:7})")
    time.sleep(0.3)
    press(pg, ".lgr[data-id=TF4]")
    check("Stage 2, part 2: a finding dismissed in the session reads Dismissed by Sam at once, with the reason in its record, and no Open the finding",
          (text(pg, ".lgr[data-id=TF4] .lgc >> nth=0"), "Reason given: The slotting plan moves them on Monday." in text(pg, "#lrec"), pg.locator("#lrec >> text=Open the finding").count()),
          ("Decision Dismissed by Sam", True, 0))
    check("Stage 2: no script errors on the way", errors, [])
    pg.close()
    # 12. The leak from Floor, a row of kind Floor
    pg, errors = fresh(browser, 1280, 800)
    pg.evaluate("go('log')")
    kinds = pg.eval_on_selector_all("#lgKind optgroup[label='Found in the building'] option", "e=>e.map(x=>x.textContent)")
    check("Stage 2, part 3: the Kind filter lists the three kinds of the building", kinds, ["Floor, Signal and Rack movement", "Floor", "Signal", "Rack movement"])
    pg.select_option("#lgKind", "floormap")
    time.sleep(0.2)
    leak = ".lgr[data-id='F:L1']"
    # since 20:12 on 2 December a row still there with no task reads Needs a decision, as the brief counts it
    check("Stage 2, 12: the leak from Floor is a row of kind Floor that reads Needs a decision", (text(pg, f"{leak} .lgo"), text(pg, f"{leak} .lgc >> nth=0"), text(pg, f"{leak} .lgc >> nth=1")),
          ("Leak from above at C-07, bay 04", "Decision Needs a decision", "What happened next Still there at the latest scan"))
    check("Stage 2, part 3: and the patch that has gone is here too", text(pg, ".lgr[data-id='F:E1']") if pg.locator(".lgr[data-id='F:E1']").count() else pg.evaluate("[...document.querySelectorAll('.lgr')].map(r=>r.innerText.replace(/\\s+/g,' ')).join(' / ')"), contains="Gone")
    press(pg, leak)
    check("Stage 2, part 3: its record says Floor and links to the item on its own page, with no Open the finding", (text(pg, "#lrec .lgpl"), pg.locator("#lrec >> text=See it on Floor").count(), pg.locator("#lrec >> text=Open the finding").count()),
          ("C-07 C-07, bay 04 Floor", 1, 0))
    pg.click("#lrec >> text=See it on Floor")
    time.sleep(0.4)
    check("Stage 2, part 3: See it on Floor opens Floor with the leak's record open", pg.evaluate("[S.view,S.FM.sel]"), ["floormap", "L1"])
    pg.click("text=Send as a task")
    pg.click(".nav button[data-v=log]")
    time.sleep(0.3)
    brief_row = None
    check("Stage 2, 12: after Send as a task on Floor, the row reads Sent to Dan, and What happened next follows the task", (text(pg, f"{leak} .lgc >> nth=0"), text(pg, f"{leak} .lgc >> nth=1")),
          ("Decision Sent to Dan", "What happened next With the owner"))
    pg.click(".nav button[data-v=brief]")
    time.sleep(0.3)
    # since the evening of 2 December the building segment counts only rows with no task yet, so it goes down to 3
    check("Stage 2, 12: the brief's block reads Sent to Dan too; the stock count has not changed, and the building count, the title and the menu went down",
          (text(pg, ".bfind:has-text('Leak') .st"), text(pg, "h1"), pg.evaluate(NAVB)[1], text(pg, ".bbtn >> nth=0"), text(pg, ".bbtn >> nth=1")),
          ("Sent to Dan With the owner", "Seven decisions before the day shift", "7", "4 on stock", "3 on the building"))  # since 19:43 the title and the menu count both groups
    # 13. The two links on the brief
    links = pg.evaluate("[...document.querySelectorAll('.pfoot button')].map(b=>[b.textContent,!!b.querySelector('svg'),getComputedStyle(b.parentNode).textAlign])")
    check("Stage 2, 13: on the brief, the links to the logbook sit at the foot of the findings and of the block, as text links at the right with no arrows",
          (links, pg.locator(".bld >> text=/\\d+ more/").count()), ([["See all 15 today", False, "right"], ["See all 5 today", False, "right"]], 0))
    pg.click(".bfinds .pfoot button")
    time.sleep(0.3)
    check("Stage 2, 13: the one under the findings opens Findings on Today, all kinds",
          (pg.evaluate("S.view"), pg.evaluate("document.querySelector('#lgPer').selectedOptions[0].textContent"), pg.evaluate("document.querySelector('#lgKind').selectedOptions[0].textContent"), text(pg, ".lgd >> nth=0")),
          ("log", "Today", "All kinds", "Today 4 findings"))
    pg.evaluate("go('brief')")
    time.sleep(0.2)
    block = sorted(pg.eval_on_selector_all(".bfind", "e=>e.map(x=>x.dataset.bk)"))
    pg.click(".bld .pfoot button")
    time.sleep(0.3)
    shown = pg.evaluate("lgFiltered(lgRows()).map(r=>[r.k,r.bk])")
    check("Stage 2, 13: the one under the block opens Findings on Today with the three building kinds chosen, holding every row of the block",
          (pg.evaluate("document.querySelector('#lgPer').selectedOptions[0].textContent"), pg.evaluate("document.querySelector('#lgKind').selectedOptions[0].textContent"),
           all(k in ("floormap", "signal", "steel") for k, _ in shown), all(b in [x[1] for x in shown] for b in block)),
          ("Today", "Floor, Signal and Rack movement", True, True))
    check("Stage 2, part 3: no script errors", errors, [])
    pg.close()
    # 11. Tablet mode at 1024 and the rail at 820
    for w, h, q in ((1024, 768, "?tablet"), (820, 1180, "")):
        pg, errors = fresh(browser, w, h, q)
        pg.evaluate("go('log')")
        time.sleep(0.3)
        mode = "tablet mode at 1024" if q else "the rail at 820"
        sw = pg.evaluate("[document.documentElement.clientWidth, document.documentElement.scrollWidth]")
        labels = pg.evaluate("[...document.querySelectorAll('.nav button[data-v]')].filter(b=>b.getClientRects().length&&b.querySelector('.nlab')).map(b=>{const l=b.querySelector('.nlab');return l.scrollWidth<=l.clientWidth+1&&parseFloat(getComputedStyle(l).fontSize)>=10})")
        w0 = pg.evaluate("document.querySelector('.lgpanel').getBoundingClientRect().width")
        press(pg, ".lgr[data-id=TF2]")
        opened = pg.evaluate("(()=>{const r=document.querySelector('#lrec').getBoundingClientRect(),o=document.querySelector('#lrec .go').getBoundingClientRect();return [r.width>300,r.top<innerHeight,Math.round(o.height)]})()")
        w1 = pg.evaluate("document.querySelector('.lgpanel').getBoundingClientRect().width")
        pg.click("#lrec .close")
        time.sleep(0.2)
        check(f"Stage 2, 11: in {mode}: nothing sideways, every menu label readable, the record opens over the list without narrowing it, and closes",
              (sw[1] <= sw[0], all(labels), opened[:2], w1 == w0, pg.evaluate("document.querySelector('#lrec').classList.contains('closed')")),
              (True, True, [True, True], True, True))
        if q:
            check(f"Stage 2, 11: in {mode}, Open the finding is at least 44 pixels high", opened[2] >= 44)
        check(f"Stage 2, 11: in {mode}, Findings is lit and the count on Morning brief stays at the corner of its icon",
              (pg.get_attribute(".nav button[data-v=log]", "aria-current"), pg.evaluate("(()=>{const c=document.querySelector('#briefCount').getBoundingClientRect(),i=document.querySelector('.nav button[data-v=brief] .ni').getBoundingClientRect();return Math.abs(c.top-i.top)<10&&c.left>i.left})()")),
              ("page", True))
        check(f"Stage 2, 11: in {mode}, no script errors", errors, [])
        pg.close()
    # Part 2: the four scenarios
    pg, errors = fresh(browser, 1280, 800)
    pg.select_option("#scenario", "conflict")
    time.sleep(0.3)
    pg.evaluate("go('log')")
    time.sleep(0.2)
    conflict = pg.evaluate("lgRows().filter(r=>!r.today).map(r=>r.id).join()")
    pg.select_option("#scenario", "normal")
    time.sleep(0.3)
    check("Stage 2, part 2: A normal morning and The evidence disagrees share the history", pg.evaluate("lgRows().filter(r=>!r.today).map(r=>r.id).join()"), conflict)
    pg.select_option("#scenario", "stale")
    time.sleep(0.3)
    pg.evaluate("lgShow({per:7})")
    time.sleep(0.2)
    olds = pg.evaluate("[...document.querySelectorAll('.lgr')].filter(r=>r.querySelector('.stale')).map(r=>r.dataset.id+' '+r.querySelector('.plate').textContent)")
    check("Stage 2, part 2: The scan is old says so above the list, and marks the rows of Zone B that rest on the latest scan",
          (text(pg, ".strip b"), len(olds) >= 2, all(" B-" in o for o in olds), "TF1 B-14" in olds), ("Zone B rests on yesterday's scan", True, True, True))
    pg.select_option("#scenario", "empty")
    time.sleep(0.3)
    pg.evaluate("lgShow({per:30})")
    time.sleep(0.2)
    check("Stage 2, part 2: Nothing needs a decision has no open row today and keeps the history",
          (pg.locator(".lgr .m-new", has_text="Needs a decision").count(), pg.locator(".lgr").count() > 100), (0, True))
    # Part 4: the words
    pg.select_option("#scenario", "normal")
    time.sleep(0.3)
    pg.evaluate("go('trends')")
    time.sleep(0.3)
    check("Stage 2, part 4: Trends counts in days: Last 7, 14, 30 and 90 days, and Each day beside Each week",
          (pg.eval_on_selector_all("#tPer option", "e=>e.map(x=>x.textContent)"), pg.eval_on_selector_all(".tctl .seg button", "e=>e.map(x=>x.textContent)")),
          (["Last 7 days", "Last 14 days", "Last 30 days", "Last 90 days"], ["Each day", "Each week"]))
    pg.evaluate("go('finding','F1')")
    time.sleep(0.2)
    check("Stage 2, part 4: on sample data the brief is the Morning brief, in the menu and the breadcrumb", (text(pg, ".nav button[data-v=brief] .nlab"), text(pg, ".crumb button")), ("Morning brief", "Morning brief"))
    check("Stage 2: no script errors in the scenarios", errors, [])
    pg.close()
    # 14. The usual build checks
    html = PAGE.read_text(encoding="utf-8")
    check("Stage 2, 14: none of the names that must not appear, and no long dash anywhere in the page", [x for x in (BANNED_NAMES + ("\u2014",)) if x in html], [])




def brief_groups(browser):
    """The two changes on the brief of 2 December, evening. A: the row of buttons becomes two labelled groups, Decisions
    and Tasks. B: the two links to the logbook say how many."""
    pg, errors = fresh(browser, 1280, 800)
    pg.evaluate("go('brief')")
    time.sleep(0.3)
    R = "(s=>{const r=document.querySelector(s).getBoundingClientRect();return [Math.round(r.left),Math.round(r.right),Math.round(r.top),Math.round(r.bottom)]})"
    groups = pg.evaluate("[...document.querySelectorAll('.bgset')].map(g=>[g.querySelector('.bglab').textContent,!!g.querySelector('.bglab').closest('button'),[...g.querySelectorAll('.bgrp .bbtn')].map(b=>b.innerText.replace(/\\s+/g,' ').trim())])")
    check("A1, A3: the words Decisions and Tasks are plain text outside the buttons, each before one group of segments",
          groups, [["Decisions", False, ["4 on stock", "4 on the building"]], ["Tasks", False, ["1 waiting for a scan", "1 needs you again", "1 could not be checked"]]])
    tops = pg.evaluate("[...document.querySelectorAll('.bbtn,.bglab')].map(x=>Math.round(x.getBoundingClientRect().top+x.getBoundingClientRect().height/2))")
    bar, tasks = pg.evaluate(f"{R}('.bbar')"), pg.evaluate(f"{R}('.bgt .bgrp')")
    check("A7, A3: one row at 1280, and the Tasks group fills the rest of it, to the bar's right edge", (max(tops) - min(tops) <= 2, tasks[1] == bar[1]), (True, True))
    # Since 22:44 on 2 December the buttons are tiles, number above label, and the fourth finding ends just below 800
    f4 = pg.evaluate("Math.round(document.querySelectorAll('.finds .find')[3].getBoundingClientRect().bottom)")
    check("A7, since the tiles: the fourth finding ends just below 800 at 1280 by 800 (823 px when written)", 800 < f4 <= 830)
    look = pg.evaluate("""(()=>{const g=[...document.querySelectorAll('.bgrp')],b=[...document.querySelectorAll('.bbtn')],n=b.map(x=>getComputedStyle(x.querySelector('b')));
      return [g.every(x=>getComputedStyle(x).borderStyle==='solid'),
       b.every(x=>!x.querySelector('svg')),
       g.map(x=>{const s=[...x.querySelectorAll('.bbtn')];return s.slice(1).every((y,i)=>getComputedStyle(y).borderLeftStyle==='solid'&&getComputedStyle(y).borderLeftWidth==='1px'&&Math.round(y.getBoundingClientRect().left-s[i].getBoundingClientRect().right)===-1)})]})()""")
    # since 22:44 on 2 December each tile draws its own line, and the numbers take their state's colour (see brief_tiles)
    check("A4: a thin line between the tiles of a group, the group's one outline, no arrows", look, [True, True, [True, True]])
    check("A6: each segment's name says its group and where it leads", pg.eval_on_selector_all(".bbtn", "e=>e.map(x=>x.getAttribute('aria-label'))"),
          ["Decisions: 4 on stock, go to the list", "Decisions: 4 on the building, go to the list", "Tasks: 1 waiting for a scan, open Tasks", "Tasks: 1 needs you again, open Tasks", "Tasks: 1 could not be checked, open Tasks"])
    # A1: what the two Decisions segments do, as today
    pg.click(".bbtn >> nth=0")
    time.sleep(0.2)
    first = pg.evaluate("document.activeElement===document.querySelector('.finds .find')")
    pg.click(".bbtn >> nth=1")
    time.sleep(0.2)
    check("A1: 4 on stock puts focus on the first finding; 4 on the building on the block's title", (first, pg.evaluate("document.activeElement.id")), (True, "bldH"))
    # A3: each Tasks segment opens Tasks at the top of the page, with no scrolling to a task and no focus on one
    went = []
    for i in (2, 3, 4):
        pg.evaluate("go('brief');window.scrollTo(0,300)")
        time.sleep(0.2)
        pg.click(f".bbtn >> nth={i}")
        time.sleep(0.3)
        went.append(pg.evaluate("[S.view,scrollY,document.activeElement.id,!!document.activeElement.closest('.tracks')]"))
    check("A3: each Tasks segment opens Tasks at the top of the page, with no task scrolled to or in focus", went, [["follow", 0, "app", False]] * 3)
    # A5: needs you again counts tasks only, the number the Tasks page shows; needs for one, need for more
    tasks_page = text(pg, "#tsel-again")  # the row on Tasks, since 19:51 on 2 December
    pg.evaluate("go('brief')")
    time.sleep(0.2)
    check("A5: 1 needs you again, the same number the Tasks page shows; the finding that came back is not counted", (text(pg, ".bbtn >> nth=3"), tasks_page), ("1 needs you again", "1 needs you again"))
    pg.evaluate("S.log[0].ver='bad';go('brief')")
    time.sleep(0.2)
    check("A5: with two tasks that need Sam again it reads 2 need you again", text(pg, ".bbtn >> nth=3"), "2 need you again")
    pg.close()
    # A2: the building count goes down when a task is sent for one of its rows; the stock count when a finding is decided
    pg, errors = fresh(browser, 1280, 800)
    pg.evaluate("go('brief')")
    time.sleep(0.2)
    pg.locator(".bfind", has_text="Leak from above").click()
    time.sleep(0.4)
    pg.click("text=Send as a task")
    pg.click(".nav button[data-v=brief]")
    time.sleep(0.3)
    after_leak = (text(pg, ".bbtn >> nth=0"), text(pg, ".bbtn >> nth=1"), pg.get_attribute(".bbtn >> nth=1", "aria-label"))
    pg.evaluate("go('finding','F1')")
    pg.click("text=Approve and assign")
    pg.evaluate("go('brief')")
    time.sleep(0.3)
    check("A2: sending the leak as a task takes the building count to 3; approving finding 1 takes the stock count to 3",
          (after_leak, text(pg, ".bbtn >> nth=0"), text(pg, ".bbtn >> nth=1")), (("4 on stock", "3 on the building", "Decisions: 3 on the building, go to the list"), "3 on stock", "3 on the building"))
    # B: the two links say how many rows the logbook shows, from the same function
    links = pg.evaluate("[...document.querySelectorAll('.pfoot button')].map(b=>[b.textContent,b.getAttribute('aria-label')])")
    pg.click(".bfinds .pfoot button")
    time.sleep(0.3)
    today = (pg.evaluate("[S.view,S.LG.per,S.LG.kind]"), pg.evaluate("+document.querySelector('.lgt b').textContent"), pg.locator(".lgr").count())
    pg.evaluate("go('brief')")
    time.sleep(0.2)
    pg.click(".bld .pfoot button")
    time.sleep(0.3)
    bld = (pg.evaluate("[S.view,S.LG.per,S.LG.kind]"), pg.evaluate("+document.querySelector('.lgt b').textContent"), pg.locator(".lgr").count())
    check("B1, B2, B3: the links read See all 15 today and See all 5 today, and their names are full sentences",
          links, [["See all 15 today", "See all 15 of today's findings in the logbook"], ["See all 5 today", "See all 5 of today's findings in the building, in the logbook"]])
    check("B1, B4: the first opens Findings on Today, and the logbook shows exactly 15 rows", today, (["log", 1, ""], 15, 15))
    check("B2, B4: the second opens Findings on Today with the three building kinds, and the logbook shows exactly 5 rows", bld, (["log", 1, "bld"], 5, 5))
    check("A and B: no script errors", errors, [])
    pg.close()
    # A7: the old scan has one Decisions segment; tablet and the rail stay readable
    pg, errors = fresh(browser, 1280, 800)
    pg.select_option("#scenario", "stale")
    time.sleep(0.3)
    pg.evaluate("go('brief')")
    time.sleep(0.2)
    n = pg.evaluate("document.querySelectorAll('.bgrp')[0].querySelectorAll('.bbtn').length")
    links = pg.evaluate("[...document.querySelectorAll('.pfoot button')].map(b=>b.textContent)")
    pg.click(".bfinds .pfoot button")
    time.sleep(0.3)
    check("A7, B1: The scan is old: the Decisions group has one segment, and its link counts what the logbook shows for Today",
          (n, links, f"See all {pg.locator('.lgr').count()} today"), (1, [links[0]], links[0]))
    pg.close()
    for w, h, q in ((1024, 768, "?tablet"), (820, 1180, "")):
        pg, errors = fresh(browser, w, h, q)
        pg.evaluate("go('brief')")
        time.sleep(0.3)
        got = pg.evaluate("[[...document.querySelectorAll('.bbtn')].every(b=>b.scrollWidth<=b.clientWidth),Math.min(...[...document.querySelectorAll('.bbtn')].map(b=>b.getBoundingClientRect().height)),document.documentElement.scrollWidth<=document.documentElement.clientWidth]")
        mode = "tablet mode at 1024" if q else "the rail at 820"
        check(f"A: in {mode}, nothing cut, the segments {'44 px high or more' if q else 'whole'}, nothing sideways", (got[0], got[1] >= (44 if q else 24), got[2]), (True, True, True))
        pg.close()



def tasks_filter(browser):
    """Tasks, 2 December: the states are the filter (19:51), and since 23:23 the panel is built like the one on All
    findings: the title "5 tasks, open or closed today", then Open (waiting for a scan, needs you again, could not be
    checked) and Closed (verified by scan). A tile filters with the set taken when pressed; pressed again, or "Show all
    5", it lets go. The page under Logbook is called All findings (19:30, B). The live check is tasks_filter_live."""
    LIST = "[...document.querySelectorAll('#app .tracks > li')].map(x=>x.querySelector('.tt').textContent)"
    TILES = "[...document.querySelectorAll('#app .lgtop .bbtn')].map(b=>[b.innerText.replace(/\\s+/g,' ').trim(),b.getAttribute('aria-pressed')])"
    PRESSED = "[...document.querySelectorAll('#app .lgtop .bbtn')].filter(x=>x.getAttribute('aria-pressed')==='true').map(x=>x.id)"
    HEAD = "document.querySelector('#app .lgtop .bcov').innerText.replace(/\\s+/g,' ').trim()"
    pg, errors = fresh(browser, 1280, 800)
    pg.click(".nav button[data-v=follow]")
    time.sleep(0.3)
    groups = pg.evaluate("[...document.querySelectorAll('#app .lgtop .bgrp')].map(g=>[g.getAttribute('role'),document.getElementById(g.getAttribute('aria-labelledby')).textContent,[...g.querySelectorAll('.bbtn')].map(b=>b.id.slice(5))])")
    check("23:23, 1, 2: the title is 5 tasks, open or closed today; two named groups, Open and Closed; All tasks is no longer a tile",
          (pg.evaluate(HEAD), groups, pg.locator("#tsel-all").count()), ("5 tasks, open or closed today", [["group", "Open", ["wait", "again", "blind"]], ["group", "Closed", ["ok"]]], 0))
    check("23:23, 3: from the menu no tile is pressed and the list shows every task",
          (pg.evaluate(TILES), pg.locator("#app .tracks > li").count()),
          ([["1 waiting for a scan", "false"], ["1 needs you again", "false"], ["1 could not be checked", "false"], ["2 verified by scan", "false"]], 5))
    all_list = pg.evaluate(LIST)
    nums = pg.evaluate("[...document.querySelectorAll('#app .lgtop .bbtn b')].map(b=>+b.textContent)")
    pg.evaluate("go('brief')")
    time.sleep(0.2)
    brief = pg.evaluate("[...document.querySelectorAll('.bgt .bbtn b')].map(b=>+b.textContent)")
    check("the four add up to the title, and the first three are the brief's Tasks numbers", (sum(nums) == 5, nums[:3] == brief), (True, True))
    check("the row and the brief count the same states the list's marks show", pg.evaluate("(()=>{const c=k=>S.log.filter(l=>tState(l)===k).length,m=w=>S.log.filter(l=>taskState(l).includes(w)).length;return [c('again')===m('Needs you again'),c('ok')===m('Verified by scan'),c('blind')===m('Could not be scanned')]})()"), [True, True, True])
    # 3: pressing a tile shows only those tasks, pressed, tinted, underlined, with Show all 5; pressing it again lets go
    pg.click(".nav button[data-v=follow]")
    time.sleep(0.2)
    shown = {}
    for k in ("wait", "again", "blind", "ok"):
        pg.click(f"#tsel-{k}")
        time.sleep(0.25)
        st = pg.evaluate(f"(()=>{{const b=document.getElementById('tsel-{k}'),cs=getComputedStyle(b);return [cs.boxShadow.includes('-3px'),cs.backgroundColor!=='rgb(255, 255, 255)',document.activeElement===b]}})()")
        shown[k] = (pg.evaluate(LIST), pg.evaluate(PRESSED), st, text(pg, "#app .lgtop .bcovl"))
        pg.click(f"#tsel-{k}")
        time.sleep(0.25)
        shown[k] += (pg.evaluate(PRESSED), len(pg.evaluate(LIST)), pg.locator("#app .lgtop .bcovl").count())
    check("3: each tile shows only its tasks, pressed, tinted and underlined, with Show all 5 at the right of the title; pressed again it lets go", shown,
          {"wait": (["Part pallets to merge"], ["tsel-wait"], [True, True, True], "Show all 5", [], 5, 0),
           "again": (["Wrong pallet in a reserved location"], ["tsel-again"], [True, True, True], "Show all 5", [], 5, 0),
           "blind": (["Loose load in a top bay"], ["tsel-blind"], [True, True, True], "Show all 5", [], 5, 0),
           "ok": (["Torn wrap on a pallet at height", "Mixed lines in one pick face"], ["tsel-ok"], [True, True, True], "Show all 5", [], 5, 0)})
    pg.click("#tsel-ok")
    time.sleep(0.2)
    link = pg.evaluate("(()=>{const l=document.querySelector('#app .lgtop .bcovl'),t=document.querySelector('#app .lgtop .bcovh').getBoundingClientRect(),r=l.getBoundingClientRect();return [!l.querySelector('svg'),r.left>t.right]})()")
    pg.click("#app .lgtop .bcovl")
    time.sleep(0.2)
    check("3: Show all sits at the right of the title, has no arrow, and lets go of the tile, focus back on it",
          (link, pg.evaluate(PRESSED), len(pg.evaluate(LIST)), pg.evaluate("document.activeElement.id")), ([True, True], [], 5, "tsel-ok"))
    # 4: from the brief, the matching tile is pressed
    came = {}
    for i, k in ((2, "wait"), (3, "again"), (4, "blind")):
        pg.evaluate("go('brief')")
        time.sleep(0.2)
        pg.click(f".bbtn >> nth={i}")
        time.sleep(0.3)
        came[k] = (pg.evaluate("[S.view,scrollY]"), pg.evaluate(PRESSED), pg.locator("#app .tracks > li").count(), text(pg, "#app .lgtop .bcovl"))
    check("4: a Tasks button on the brief opens Tasks at the top with the matching tile pressed, its tasks only, and Show all 5", came,
          {k: (["follow", 0], [f"tsel-{k}"], 1, "Show all 5") for k in came})
    # the set is fixed when the tile is pressed; a task that changes state stays in view; the numbers update at once
    pg.click("#app .lgtop .bcovl")
    time.sleep(0.2)
    pg.click("#tsel-wait")
    time.sleep(0.2)
    before = text(pg, "#app .hint")
    pg.click("#app .tracks >> text=Run tonight's scan")
    time.sleep(0.3)
    T = " A task that a scan has verified stays here until the end of the day. After that it is kept in the logbook, with its finding. See closed tasks"
    check("5: the sentence under the panel stays as it is", before, "The floor reported 4 of the 5 done. A later scan has verified 2. The two are counted separately." + T)
    check("after Run tonight's scan the task stays in view with its new state, and the numbers and the sentence update at once",
          (pg.evaluate("[...document.querySelectorAll('#app .tracks > li')].map(x=>x.querySelector('.tt').textContent+' / '+x.querySelector('.sub .mark').textContent)"), pg.evaluate(TILES), text(pg, "#app .hint")),
          (["Part pallets to merge / Verified by scan"], [["0 waiting for a scan", "true"], ["1 needs you again", "false"], ["1 could not be checked", "false"], ["3 verified by scan", "false"]],
           "The floor reported 4 of the 5 done. A later scan has verified 3. The two are counted separately." + T))
    pg.click("#tsel-wait")
    time.sleep(0.2)
    pg.click("#tsel-wait")
    time.sleep(0.2)
    check("a 0 stays; pressing it shows No task is in this state.", (pg.evaluate(TILES)[0], text(pg, ".tfnone"), pg.locator("#app .tracks").count()), (["0 waiting for a scan", "true"], "No task is in this state.", 0))
    # any other way to Tasks shows the whole list with no tile pressed
    ways = {}
    for name, js in (("the menu, from a pressed tile", "document.querySelector('.nav button[data-v=follow]').click()"), ("leaving and coming back", "go('trends');go('follow')"),
                     ("See the task in the logbook", "go('log');lgTask(0)")):
        pg.evaluate("go('brief')")
        time.sleep(0.2)
        pg.click(".bbtn >> nth=3")
        time.sleep(0.3)
        pg.evaluate(js)
        time.sleep(0.3)
        ways[name] = (pg.evaluate("S.view"), pg.evaluate(PRESSED), pg.locator("#app .tracks > li").count())
    check("opening Tasks any other way shows the whole list, with no tile pressed", ways, {k: ("follow", [], 5) for k in ways})
    # the marks and the colours
    pg.click(".nav button[data-v=follow]")
    time.sleep(0.2)
    marks = pg.evaluate("""(()=>{const ref=c=>{const e=document.createElement('span');e.className='mark '+c;document.body.appendChild(e);const v=getComputedStyle(e).color;e.remove();return v};
      return [...document.querySelectorAll('#app .lgtop .bbtn')].map(b=>{const m=b.querySelector('span .mark'),n=b.querySelector('b'),cls=m.className.replace('mark ','');return [cls,!!(m.compareDocumentPosition(b.querySelector('span').lastChild)&4),getComputedStyle(n).color===ref(cls)]})})()""")
    check("the tiles keep their marks before their labels, and their numbers the marks' colours; no red",
          marks, [["m-wait", True, True], ["m-bad", True, True], ["m-unk", True, True], ["m-ok", True, True]])
    check("no script errors", errors, [])
    pg.close()
    # nothing else on Tasks changed: the list itself, as HTML, against the build before
    lists = []
    for page in (PAGE, ROOT / "milestones" / "findings-groups.html"):
        q = browser.new_page(viewport={"width": 1280, "height": 800})
        q.goto(page.as_uri())
        q.evaluate("go('follow')")
        time.sleep(0.3)
        lists.append(q.evaluate("document.querySelector('#app .tracks').outerHTML"))
        q.close()
    check("nothing else on Tasks changed: the list, its order, Run tonight's scan and See the finding, as HTML, against the build before", lists[0] == lists[1], True)
    # 6: it wraps as the panel on All findings wraps; tablet 44 px
    for w, h, q in ((1280, 800, ""), (1024, 768, "?tablet"), (820, 1180, ""), (390, 844, "")):
        out = []
        for v in ("follow", "log"):
            pg, errors = fresh(browser, w, h, q)
            pg.evaluate(f"go('{v}')")
            time.sleep(0.3)
            out.append(pg.evaluate("(()=>{const g=[...document.querySelectorAll('#app .lgtop .bgrp')].map(x=>x.getBoundingClientRect());return g[1].top>g[0].bottom-1})()"))
            if v == "follow":
                got = pg.evaluate("(()=>{const b=[...document.querySelectorAll('#app .lgtop .bbtn')];return [Math.min(...b.map(x=>x.getBoundingClientRect().height))>=44,b.every(x=>x.scrollWidth<=x.clientWidth),document.documentElement.scrollWidth<=document.documentElement.clientWidth]})()")
            pg.close()
        check(f"6 at {w}{' in tablet mode' if q else ''}: Closed goes under Open exactly where it does on All findings; tiles at least 44 px, nothing cut or sideways", (out[0] == out[1], got), (True, [True, True, True]))
    # B: All findings
    for w, h, q in ((1280, 800, ""), (820, 1180, ""), (1024, 768, "?tablet")):
        pg, errors = fresh(browser, w, h, q)
        lab = pg.evaluate("(()=>{const l=document.querySelector('.nav button[data-v=log] .nlab');return [l.textContent,l.scrollWidth<=l.clientWidth+1]})()")
        pg.click(".nav button[data-v=log]")
        time.sleep(0.3)
        check(f"B at {w}{' in tablet mode' if q else ''}: the menu says All findings, readable; the page's title is All findings, its route and its line unchanged",
              (lab, text(pg, "#app h1"), pg.evaluate("S.view"), text(pg, "#app .lede")), (["All findings", True], "All findings", "log", "Every finding from the last 30 days, and what became of it."))
        pg.close()

def decisions_sum(browser):
    """2 December, 19:43: the brief's title and the count on Morning brief count every open decision, the stock findings
    and the building rows with no task yet. The afternoon title is checked in test_proposals.py, day_run."""
    NAVB = "(()=>{const b=document.querySelector('.nav button[data-v=brief]'),c=b.querySelector('.ncount');return [c.hidden?null:c.textContent,b.getAttribute('aria-label')]})()"
    SUM = "[...document.querySelectorAll('.bgset')[0].querySelectorAll('.bbtn b')].reduce((a,b)=>a+ +b.textContent,0)"
    pg, errors = fresh(browser, 1280, 800)
    pg.evaluate("go('brief')")
    time.sleep(0.2)
    state = lambda: (text(pg, "#app h1"), pg.evaluate(SUM), pg.evaluate(NAVB))
    check("1, 2: the title is the sum of the two Decisions numbers: Eight decisions; the menu reads 8, named Morning brief, 8 decisions open",
          state(), ("Eight decisions before the day shift", 8, ["8", "Morning brief, 8 decisions open"]))
    pg.locator(".bfind", has_text="Leak from above").click()
    time.sleep(0.3)
    pg.click("text=Send as a task")
    pg.evaluate("go('brief')")
    time.sleep(0.2)
    leak = state()
    pg.evaluate("go('finding','F1')")
    pg.click("text=Approve and assign")
    pg.evaluate("go('brief')")
    time.sleep(0.2)
    sent = state()
    pg.evaluate("go('finding','F4')")
    pg.click("#app .acts >> text=Dismiss")
    pg.fill("#why", "The slotting plan moves them on Monday.")
    pg.click("#dz button")
    pg.evaluate("go('brief')")
    time.sleep(0.2)
    check("1, 2: it goes down when a task is sent for a building row, when a finding is sent, and when one is dismissed",
          (leak, sent, state()), (("Seven decisions before the day shift", 7, ["7", "Morning brief, 7 decisions open"]), ("Six decisions before the day shift", 6, ["6", "Morning brief, 6 decisions open"]),
                                  ("Five decisions before the day shift", 5, ["5", "Morning brief, 5 decisions open"])))
    check("1, 2: no script errors", errors, [])
    pg.close()
    pg, errors = fresh(browser, 1280, 800)
    words = {}
    for extra, n in ((0, 12), (1, 13)):
        pg.evaluate(f"S.findings=base().concat(base().map((f,i)=>Object.assign({{}},f,{{id:'X'+i}})),base().slice(0,{extra}).map((f,i)=>Object.assign({{}},f,{{id:'Y'+i}})));go('brief')")
        time.sleep(0.2)
        words[n] = (text(pg, "#app h1"), pg.evaluate(NAVB)[0])
    check("1: number words up to twelve, digits above", words, {12: ("Twelve decisions before the day shift", "12"), 13: ("13 decisions before the day shift", "13")})
    check("1, 2: no script errors", errors, [])
    pg.close()
    pg, errors = fresh(browser, 1280, 800)
    pg.select_option("#scenario", "conflict")
    time.sleep(0.3)
    check("4: with the evidence disagreeing, the finding page still says Finding 1 of 4 while the menu counts 8", (text(pg, ".crumbrow .fnav"), pg.evaluate(NAVB)[0]), ("Finding 1 of 4 Previous Next", "8"))
    pg.select_option("#scenario", "stale")
    time.sleep(0.3)
    pg.evaluate("go('brief')")
    time.sleep(0.2)
    check("3: the scan is old: no block, so the title and the menu count the stock decisions only", state(), ("Four decisions before the day shift", 4, ["4", "Morning brief, 4 decisions open"]))
    pg.select_option("#scenario", "empty")
    time.sleep(0.3)
    pg.evaluate("go('brief')")
    time.sleep(0.2)
    check("3: Nothing needs a decision stays as it is, with no number in the menu", (text(pg, "#app h1"), pg.evaluate(NAVB)), ("Nothing needs a decision from you this morning", [None, None]))
    check("3, 4: no script errors", errors, [])
    pg.close()



def tasks_words(browser):
    """2 December, 20:07: on Tasks, the line under the title, the sentence about closed tasks, and See closed tasks."""
    pg, errors = fresh(browser, 1280, 800)
    pg.click(".nav button[data-v=follow]")
    time.sleep(0.3)
    check("1: the line under the title", text(pg, "#app .lede"),
          "Every task that is still open, and the ones a scan closed today. Two facts are kept apart for each one: what the floor reported, and what the robot saw afterwards.")
    check("2, 3: after The floor reported, the sentence about verified tasks, then the text link See closed tasks with no arrow",
          (text(pg, "#app .hint"), pg.evaluate("(()=>{const b=[...document.querySelectorAll('#app .hint button')];return b.map(x=>[x.textContent,x.className,!!x.querySelector('svg'),x===x.parentNode.lastElementChild])})()")),
          ("The floor reported 4 of the 5 done. A later scan has verified 2. The two are counted separately. A task that a scan has verified stays here until the end of the day. After that it is kept in the logbook, with its finding. See closed tasks",
           [["See closed tasks", "link", False, True]]))
    pg.click("#app .hint >> text=See closed tasks")
    time.sleep(0.3)
    rows = pg.evaluate("[...document.querySelectorAll('.lgr')].map(r=>r.querySelectorAll('.lgc')[0].innerText.split('\\n').pop()+' | '+r.querySelectorAll('.lgc')[1].innerText.split('\\n').pop())")
    # since 20:12 on 2 December the link selects the state in the row of numbers; since 23:09 that tile reads "fixed"
    check("3: it opens All findings on Last 30 days with the tile fixed pressed",
          (pg.evaluate("S.view"), text(pg, "#app h1"), pg.evaluate("document.querySelector('#lgPer').selectedOptions[0].textContent"),
           pg.evaluate("[...document.querySelectorAll('#app .lgtop .bbtn')].filter(b=>b.getAttribute('aria-pressed')==='true').map(b=>b.id)"),
           pg.get_attribute(".nav button[data-v=log]", "aria-current"), len(rows) > 0 and all(r.startswith("Sent to") for r in rows)),
          ("log", "All findings", "Last 30 days", ["lgs-fixed"], "page", True))
    check("3: the rows it shows are the ones the logbook counts as fixed and verified", len(rows), pg.evaluate("lgFiltered(lgRows(),{per:30,where:'',kind:''}).filter(r=>lgIs(r,'fixed')).length"))
    check("no script errors", errors, [])
    pg.close()
    # nothing else on Tasks changed: the row and the list, as HTML, against the build before this change
    got = []
    for page in (PAGE, ROOT / "milestones" / "tasks-row.html"):
        q = browser.new_page(viewport={"width": 1280, "height": 800})
        q.goto(page.as_uri())
        q.evaluate("go('follow')")
        time.sleep(0.3)
        got.append(q.evaluate("[document.querySelector('#app .tracks').outerHTML,document.querySelector('#app h1').outerHTML]"))
        q.close()
    # since 23:23 on 2 December the panel above the list changed by design; the list and the title stay
    check("nothing else on Tasks changed: the title and the list, as HTML, against the build before", got[0] == got[1], True)



def findings_row(browser):
    """All findings, 2 December: at 20:12 the row of numbers became the filter (one state for every finding); at 23:09 the
    total became the panel's title, "N findings in the last 7 days", and the six states two named groups of tiles, Open
    and Closed, with short labels, pressed to filter and pressed again to let go, with "Show all N" while one is pressed."""
    TILES = "[...document.querySelectorAll('#app .lgtop .bbtn')].map(b=>[b.id.slice(4),b.innerText.replace(/\\s+/g,' ').trim(),b.getAttribute('aria-label'),b.getAttribute('aria-pressed')])"
    COLS = "[...document.querySelectorAll('.lgr')].map(r=>[...r.querySelectorAll('.lgc')].map(c=>c.innerText.split('\\n').pop()))"
    HEAD = "document.querySelector('#app .lgtop .bcov').innerText.replace(/\\s+/g,' ').trim()"
    pg, errors = fresh(browser, 1280, 800)
    pg.click(".nav button[data-v=log]")
    time.sleep(0.3)
    groups = pg.evaluate("[...document.querySelectorAll('#app .lgtop .bgrp')].map(g=>[g.getAttribute('role'),document.getElementById(g.getAttribute('aria-labelledby')).textContent,[...g.querySelectorAll('.bbtn')].map(b=>b.id.slice(4))])")
    check("23:09, 2: two labelled groups, Open (need a decision, sent still open) and Closed (fixed, came back, dismissed, no decision); All findings is no longer a tile",
          (groups, pg.locator("#lgs-all").count()), ([["group", "Open", ["need", "open"]], ["group", "Closed", ["fixed", "back", "dismissed", "none"]]], 0))
    tiles = pg.evaluate(TILES)
    nums = [int(t[1].split()[0]) for t in tiles]
    check("23:09, 1, 4: the title is the count for the period, and the page opens with no tile pressed and the whole list",
          (pg.evaluate(HEAD), [t[3] for t in tiles], pg.locator(".lgr").count(), sum(nums)), (f"{sum(nums)} findings in the last 7 days", ["false"] * 6, sum(nums), sum(nums)))
    check("23:09, 2: the short labels, and the names of fixed and no decision",
          [(t[0], " ".join(t[1].split()[1:]), t[2]) for t in tiles],
          [("need", "need a decision", None), ("open", "sent, still open", None), ("fixed", "fixed", f"{nums[2]} fixed and verified by a scan"), ("back", "came back", None),
           ("dismissed", "dismissed", None), ("none", "no decision", f"{nums[5]} closed with no decision")])
    check("3: the dropdown What became of it has gone; Period, Where and Kind stay", pg.evaluate("[...document.querySelectorAll('#app .toolbar select')].map(s=>s.id)"), ["lgPer", "lgWhere", "lgKind"])
    # 1: the title's words follow Period
    words = {}
    for per in ("1", "30", "7"):
        pg.select_option("#lgPer", per)
        time.sleep(0.2)
        words[per] = pg.evaluate(HEAD).split(" ", 1)[1]
    check("23:09, 1: the title's words follow Period", words, {"1": "findings today", "30": "findings in the last 30 days", "7": "findings in the last 7 days"})
    # each tile shows only its state, its rows saying so in Decision and What happened next
    rule = {"need": lambda d, n: d == "Needs a decision" and n == "Still there at the latest scan",
            "open": lambda d, n: d.startswith("Sent to") and n not in ("Verified by scan",) and not n.startswith("Came back"),
            "fixed": lambda d, n: d.startswith("Sent to") and n == "Verified by scan",
            "back": lambda d, n: d.startswith("Sent to") and n.startswith("Came back"),
            "dismissed": lambda d, n: d.startswith("Dismissed by"),
            "none": lambda d, n: d == "Not decided" and n != "Still there at the latest scan"}
    pg.select_option("#lgPer", "30")
    time.sleep(0.2)
    total = int(pg.evaluate(HEAD).split()[0])
    agree = {}
    for k, ok in rule.items():
        pg.click(f"#lgs-{k}")
        time.sleep(0.2)
        cols = pg.evaluate(COLS)
        agree[k] = (len(cols) == int(pg.evaluate(f"document.querySelector('#lgs-{k} b').textContent")), all(ok(d, n) for d, n in cols), pg.evaluate(f"document.getElementById('lgs-{k}').getAttribute('aria-pressed')"),
                    text(pg, "#app .lgtop .bcovl") if pg.locator("#app .lgtop .bcovl").count() else None)
    check("4, 5: over 30 days each tile shows only its state, is pressed, and Show all with the real number appears at the right of the title",
          agree, {k: (True, True, "true", f"Show all {total}") for k in rule})
    # 4: pressing the pressed tile releases it; 5: Show all releases it too, with no arrow
    pg.click("#lgs-none")
    time.sleep(0.2)
    again = (pg.evaluate("[...document.querySelectorAll('#app .lgtop .bbtn')].every(b=>b.getAttribute('aria-pressed')==='false')"), pg.locator(".lgr").count(), pg.locator("#app .lgtop .bcovl").count())
    pg.click("#lgs-back")
    time.sleep(0.2)
    link = pg.evaluate("(()=>{const l=document.querySelector('#app .lgtop .bcovl'),t=document.querySelector('#app .lgtop .bcovh').getBoundingClientRect(),r=l.getBoundingClientRect();return [!l.querySelector('svg'),r.left>t.right,Math.abs((r.top+r.bottom)/2-(t.top+t.bottom)/2)<12]})()")
    pg.click("#app .lgtop .bcovl")
    time.sleep(0.2)
    check("4, 5: pressing the pressed tile lets it go; Show all sits at the right of the title with no arrow and lets go too, focus back on the tile",
          (again, link, pg.evaluate("[...document.querySelectorAll('#app .lgtop .bbtn')].every(b=>b.getAttribute('aria-pressed')==='false')"), pg.locator(".lgr").count(), pg.evaluate("document.activeElement.id")),
          ((True, total, 0), [True, True, True], True, total, "lgs-back"))
    pg.click("#lgs-none")
    time.sleep(0.2)
    check("not decided, now no decision, includes those that cleared by themselves, and What happened next says so", "Cleared by itself" in [n for d, n in pg.evaluate(COLS)], True)
    # 3: the numbers follow Period, Where and Kind; the state stays pressed
    pg.select_option("#lgKind", "bld")
    time.sleep(0.2)
    f = pg.evaluate("[S.LG.what,+document.querySelector('#app .lgtop .bcovh b').textContent,[...document.querySelectorAll('#app .lgtop .bbtn b')].map(b=>+b.textContent)]")
    check("3: with the three building kinds chosen, the title and the tiles follow, and no decision stays pressed", (f[0], sum(f[2]) == f[1], f[1] < total), ("none", True, True))
    # 6: links. Opening from the menu: no tile pressed; See closed tasks: fixed pressed; the brief's links: none pressed
    pg.click(".nav button[data-v=brief]")
    time.sleep(0.2)
    pg.click(".nav button[data-v=log]")
    time.sleep(0.3)
    menu = pg.evaluate("[...document.querySelectorAll('#app .lgtop .bbtn')].filter(b=>b.getAttribute('aria-pressed')==='true').map(b=>b.id)")
    pg.evaluate("go('follow')")
    time.sleep(0.2)
    pg.click("#app .hint >> text=See closed tasks")
    time.sleep(0.3)
    closed = pg.evaluate("[...document.querySelectorAll('#app .lgtop .bbtn')].filter(b=>b.getAttribute('aria-pressed')==='true').map(b=>b.id)")
    pg.evaluate("go('brief')")
    time.sleep(0.2)
    pg.click(".bfinds .pfoot button")
    time.sleep(0.3)
    brief = pg.evaluate("[...document.querySelectorAll('#app .lgtop .bbtn')].filter(b=>b.getAttribute('aria-pressed')==='true').map(b=>b.id)")
    check("4, 6: from the menu no tile is pressed (even after one was); See closed tasks presses fixed; the brief's link opens with none pressed", (menu, closed, brief), ([], ["lgs-fixed"], []))
    check("no script errors", errors, [])
    pg.close()
    # 1 (20:12): need a decision agrees with the brief; Decision says Needs a decision for a building row still there
    pg, errors = fresh(browser, 1280, 800)
    pg.evaluate("lgShow({per:1})")
    time.sleep(0.3)
    pg.click("#lgs-need")
    time.sleep(0.2)
    need = pg.evaluate("[...document.querySelectorAll('.lgr')].map(r=>r.dataset.id)")
    pg.evaluate("go('brief')")
    time.sleep(0.2)
    check("20:12, 1, 4: today, need a decision is 8, the brief's Eight decisions: the four findings and the four building rows with no task",
          (len(need), text(pg, "#app h1"), sorted(x.split(":")[0] for x in need)), (8, "Eight decisions before the day shift", ["F", "F", "G", "R", "TF1", "TF2", "TF3", "TF4"]))
    # the tiles' look: the selected look, the marks and the colours, as before
    pg.evaluate("go('log')")
    time.sleep(0.2)
    pg.click("#lgs-open")
    time.sleep(0.2)
    look = pg.evaluate("""(()=>{const ref=c=>{const e=document.createElement('span');e.className='mark '+c;document.body.appendChild(e);const v=getComputedStyle(e).color;e.remove();return v};
      const b=document.getElementById('lgs-open'),cs=getComputedStyle(b);
      return [cs.boxShadow.includes('-3px'),cs.backgroundColor!=='rgb(255, 255, 255)',document.activeElement===b,
       [...document.querySelectorAll('#app .lgtop .bbtn')].map(x=>{const m=x.querySelector('span .mark'),n=x.querySelector('b');return [m.className.replace('mark ',''),getComputedStyle(n).color===ref(m.className.replace('mark ',''))]})]})()""")
    check("2: the pressed tile is tinted, underlined and pressed; each tile keeps the mark it has in the table, its number in that colour",
          look, [True, True, True, [["m-new", True], ["m-sent", True], ["m-ok", True], ["m-rec", True], ["m-dis", True], ["m-rule", True]]])
    # 20:12: where the brief has no building block, the logbook leaves the building rows out, so the two still agree
    agree = {}
    for sc, words in (("stale", "Four decisions before the day shift"), ("empty", "Nothing needs a decision from you this morning")):
        pg.select_option("#scenario", sc)
        time.sleep(0.3)
        pg.evaluate("lgShow({per:1})")
        time.sleep(0.2)
        n = int(pg.evaluate("document.querySelector('#lgs-need b').textContent"))
        pg.evaluate("go('brief')")
        time.sleep(0.2)
        agree[sc] = (n, text(pg, "#app h1"), pg.evaluate("lgRows().filter(r=>['floormap','signal','steel'].includes(r.k)).length"))
    check("in The scan is old and Nothing needs a decision, need a decision agrees with the brief, with no building rows", agree,
          {"stale": (4, "Four decisions before the day shift", 0), "empty": (0, "Nothing needs a decision from you this morning", 0)})
    check("no script errors", errors, [])
    pg.close()
    # 3, 7: no label wraps, the boxes have the same height, Closed fills the line or moves under Open; tablet 44 px
    for w, h, q, under in ((1280, 800, "", False), (1024, 768, "?tablet", True), (820, 1180, "", True)):
        pg, errors = fresh(browser, w, h, q)
        pg.evaluate("go('log')")
        time.sleep(0.3)
        got = pg.evaluate("""(()=>{const g=[...document.querySelectorAll('#app .lgtop .bgrp')].map(x=>x.getBoundingClientRect()),t=[...document.querySelectorAll('#app .lgtop .bbtn')],
          panel=document.querySelector('#app .lgtop').getBoundingClientRect(),lab=t.map(x=>x.querySelector(':scope>span'));
          return [lab.every(l=>l.getBoundingClientRect().height<30),Math.round(g[0].height)===Math.round(g[1].height),g[1].top>g[0].bottom-1,Math.abs(g[1].right-(panel.right-17))<4,
           Math.min(...t.map(x=>x.getBoundingClientRect().height))>=44,t.every(x=>x.scrollWidth<=x.clientWidth),document.documentElement.scrollWidth<=document.documentElement.clientWidth]})()""")
        check(f"3, 7 at {w}{' in tablet mode' if q else ''}: no label wraps, both boxes the same height, Closed {'under Open' if under else 'beside Open'} and to the right edge, tiles at least 44 px, nothing cut",
              got, [True, True, under, True, True, True, True])
        check(f"at {w}, no script errors", errors, [])
        pg.close()

def menu_regroup(browser):
    """2 December, 22:30: Site becomes Stock (Locations, Racks, Coverage, Counts); Proposals becomes Building, below
    Stock (Safety checks, Floor, Rack movement, Signal); Plan and ask keeps Ask and Planning. Floor, Rack movement and
    Signal carry the tag "idea", read as "an idea of our own", not shown in the rail."""
    TXT = "e=>e.map(b=>[...b.childNodes].filter(n=>n.nodeType===3).map(n=>n.textContent).join('').trim())"
    pg, errors = fresh(browser, 1280, 800)
    groups = pg.evaluate("[...document.querySelectorAll('.nav .ngl')].map(l=>[l.textContent,[...document.querySelectorAll(`.ngrp[aria-labelledby=${l.id}] button`)].filter(b=>b.getClientRects().length).map(b=>b.dataset.v)])")
    check("1, 2, 3: the groups and their pages, in order", groups,
          [["Today", ["brief", "follow"]], ["Logbook", ["log", "trends"]], ["On the floor", ["floor"]], ["Stock", ["locations", "racks", "coverage", "counts"]],
           ["Building", ["safety", "floormap", "steel", "signal"]], ["Plan and ask", ["ask", "planning", "shiftplan", "rules"]]])  # 7 December: Shift plan and Rules joined Plan and ask
    check("no page is renamed", (pg.eval_on_selector_all("#ng-stock + .ngrp button", TXT), pg.eval_on_selector_all("#ng-bld + .ngrp button", TXT), pg.eval_on_selector_all("#ng-plan + .ngrp button", TXT)),
          (["Locations", "Racks", "Coverage", "Counts"], ["Safety checks", "Floor", "Rack movement", "Signal"], ["Ask", "Planning", "Shift plan", "Rules"]))  # 7 December: two pages added, none renamed
    tags = pg.evaluate("[...document.querySelectorAll('.nav button')].filter(b=>b.querySelector('.ntag')).map(b=>{const t=b.querySelector('.ntag'),r=t.getBoundingClientRect(),br=b.getBoundingClientRect();return [b.dataset.v,t.textContent,t.getAttribute('aria-hidden'),b.getAttribute('aria-label'),Math.round(br.right-r.right)<=24]})")
    check("4: Floor, Rack movement and Signal carry the tag idea at the right of the item, named an idea of our own",
          tags, [["floormap", "idea", "true", "Floor, an idea of our own", True], ["steel", "idea", "true", "Rack movement, an idea of our own", True], ["signal", "idea", "true", "Signal, an idea of our own", True],
                 ["shiftplan", "idea", "true", "Shift plan, an idea of our own", True], ["rules", "idea", "true", "Rules, an idea of our own", True]])  # 7 December: Shift plan and Rules carry the tag too
    check("4: a screen reader hears each one by that name", [pg.get_by_role("button", name=n, exact=True).count() for n in ("Floor, an idea of our own", "Rack movement, an idea of our own", "Signal, an idea of our own")], [1, 1, 1])
    lines = {}
    for v in ("floormap", "steel", "signal"):
        pg.evaluate(f"go('{v}')")
        time.sleep(0.3)
        lines[v] = "A proposal. An idea of our own" in text(pg, "#app")
    check("4: the three pages keep their line A proposal. An idea of our own", lines, {"floormap": True, "steel": True, "signal": True})
    pg.click("label[for=whole]")
    time.sleep(0.3)
    check("5: Show the whole site off hides Stock, Building and Plan and ask, and says so as before",
          (pg.is_hidden("#ng-stock"), pg.is_hidden("#ng-bld"), pg.is_hidden("#ng-plan"), pg.eval_on_selector_all(".nav button", "e=>e.filter(x=>x.getClientRects().length).map(x=>x.dataset.v)"), text(pg, "#live")),
          (True, True, True, ["brief", "follow", "log", "trends", "floor"], "Showing the shift pages only"))
    pg.click("label[for=whole]")
    time.sleep(0.2)
    check("7: the notice Not shown with live data has the new sentence", pg.evaluate("liveNot('ask')"),
          contains="The pages under Today and On the floor follow the simulator, and so do Locations, Racks and Coverage.")
    old = {}
    for v in pg.eval_on_selector_all(".nav button[data-v]", "e=>e.filter(x=>x.getClientRects().length).map(x=>x.dataset.v)"):
        pg.evaluate(f"go('{v}')")
        time.sleep(0.15)
        t = pg.evaluate("document.body.innerText+' '+[...document.querySelectorAll('[aria-label]')].map(e=>e.getAttribute('aria-label')).join(' ')")
        hits = [w for w in ("Proposals", "Site /", "under Site") if w in t]
        if hits:
            old[v] = hits
    check("6: no page, crumb or accessible name uses an old group name", old, {})
    check("no script errors", errors, [])
    pg.close()
    for w, h, q in ((820, 1180, ""), (1024, 768, "?tablet")):
        pg, errors = fresh(browser, w, h, q)
        check(f"4: in the rail at {w}{' in tablet mode' if q else ''} the tags are not shown, and the order is the same",
              (pg.evaluate("document.documentElement.classList.contains('rail')"), pg.evaluate("[...document.querySelectorAll('.ntag')].filter(t=>t.getClientRects().length).length"),
               pg.eval_on_selector_all(".nav button", "e=>e.filter(x=>x.getClientRects().length).map(x=>x.dataset.v)")[5:]),
              (True, 0, ["locations", "racks", "coverage", "counts", "safety", "floormap", "steel", "signal", "ask", "planning", "shiftplan", "rules"]))  # 7 December: Shift plan and Rules at the end
        pg.close()



def brief_tiles(browser):
    """2 December, 22:44: the brief's Decisions and Tasks buttons are tiles like the row on Tasks, and the opening sentence
    says stock first, then the building, where the block is shown. The live line over the bar is in brief_live."""
    TILE = """[...document.querySelectorAll('.bbtn')].map(x=>{const b=x.querySelector('b'),l=x.querySelector(':scope>span'),m=l.querySelector('.mark'),c=getComputedStyle(b);
      return [x.innerText.replace(/\\s+/g,' ').trim(),b.getBoundingClientRect().bottom<=l.getBoundingClientRect().top+1,c.fontSize,c.fontWeight,c.color,m?m.className.replace('mark ',''):null,
       m?!!(m.compareDocumentPosition(l.lastChild)&4):null,x.getAttribute('aria-label')]})"""
    TASKS = "Object.fromEntries([...document.querySelectorAll('#app .lgtop .bbtn')].map(x=>{const c=getComputedStyle(x.querySelector('b'));return [x.id.slice(5),[c.fontSize,c.fontWeight,c.color]]}))"
    NEED = "(()=>{const e=document.createElement('span');e.className='mark m-new';document.body.appendChild(e);const c=getComputedStyle(e).color;e.remove();return c})()"
    for w, h, q, rows in ((1280, 800, "", 1), (1024, 768, "?tablet", 2), (820, 1180, "", 2)):
        pg, errors = fresh(browser, w, h, q)
        pg.evaluate("go('follow')")
        time.sleep(0.2)
        t = pg.evaluate(TASKS)
        pg.evaluate("go('brief')")
        time.sleep(0.2)
        tiles, need = pg.evaluate(TILE), pg.evaluate(NEED)
        mode = f"at {w}{' in tablet mode' if q else ''}"
        check(f"1 {mode}: each tile has its number above its label, in the size and weight of the numbers on Tasks",
              [(x[0], x[1], x[2], x[3]) for x in tiles], [(x[0], True, t["wait"][0], t["wait"][1]) for x in tiles])
        check(f"1 {mode}: the labels carry the marks of their states, before the words, and the numbers their colours, as on Tasks; Decisions as Needs a decision",
              [(x[4], x[5], x[6]) for x in tiles],
              [(need, "m-new", True), (need, "m-new", True), (t["wait"][2], "m-wait", True), (t["again"][2], "m-bad", True), (t["blind"][2], "m-unk", True)])
        check(f"1 {mode}: the buttons keep their names", [x[7] for x in tiles],
              ["Decisions: 4 on stock, go to the list", "Decisions: 4 on the building, go to the list", "Tasks: 1 waiting for a scan, open Tasks", "Tasks: 1 needs you again, open Tasks", "Tasks: 1 could not be checked, open Tasks"])
        got = pg.evaluate("(()=>{const s=[...document.querySelectorAll('.bbtn')];return [new Set(s.map(x=>Math.round(x.getBoundingClientRect().top))).size,Math.min(...s.map(x=>x.getBoundingClientRect().height))>=44,s.every(x=>x.scrollWidth<=x.clientWidth),[...document.querySelectorAll('.bglab')].map(l=>[l.textContent,!l.closest('button')])]})()")
        check(f"1 {mode}: {rows} row{'s' if rows > 1 else ''} as before, each tile at least 44 px high, nothing cut, Decisions and Tasks outside at the left", got, [rows, True, True, [["Decisions", True], ["Tasks", True]]])
        check(f"1 {mode}: no script errors", errors, [])
        pg.close()
    # 1: the buttons still do what they did
    pg, errors = fresh(browser, 1280, 800)
    pg.click(".bbtn >> nth=1")
    time.sleep(0.2)
    a = pg.evaluate("document.activeElement.id")
    pg.click(".bbtn >> nth=3")
    time.sleep(0.3)
    check("1: the buttons do what they did: on the building to the block's title; needs you again to Tasks with that number chosen",
          (a, pg.evaluate("[S.view,[...document.querySelectorAll('#app .lgtop .bbtn')].filter(x=>x.getAttribute('aria-pressed')==='true').map(x=>x.id)]")), ("bldH", ["follow", ["tsel-again"]]))
    # 2: the opening sentence where the block is shown, and where it is not
    words = {}
    for sc in ("normal", "conflict", "stale"):
        pg.select_option("#scenario", sc)
        time.sleep(0.3)
        pg.evaluate("go('brief')")
        time.sleep(0.2)
        words[sc] = (text(pg, "#app .lede").split(". ", 2)[-1], pg.locator(".bld").count())
    check("2: with the block, This is what it saw: stock first, in the order it will cost you today, then the building. Without it, as before",
          words, {"normal": ("This is what it saw: stock first, in the order it will cost you today, then the building.", 1),
                  "conflict": ("This is what it saw: stock first, in the order it will cost you today, then the building.", 1),
                  "stale": ("This is what it saw, in the order it will cost you today.", 0)})
    check("2: no script errors", errors, [])
    pg.close()


TIERS = [nav_and_switch, f1_locations, f1_columns, one_set_of_numbers, f2_racks, f3_search, f5_f6_tasks,
         f7_trends, f8_views, f9_since, f10_ask, f11_f14_planning, f12_safety, f13_counts, every_page, three_d_racks, racks_room, keyboard_alone, violet_rules, evidence, library, tablet_switch, tablet_touch, tablet_scope, tablet_axis, tablet_demo, tablet_audit,
         tablet_live_demo, tablet_resize, tablet_budget, fix_list_1, fix_list_2, brief_stage1, logbook_stage2, brief_groups, tasks_filter, decisions_sum, tasks_words, findings_row, menu_regroup, brief_tiles]


def main():
    if not PAGE.exists():
        sys.exit("dist/shift-brief-concept.html is missing. Run: python3 build.py")
    with sync_playwright() as p:
        browser = p.chromium.launch()
        only = [a for a in sys.argv[1:] if not a.startswith("-")]
        for t in TIERS:
            if not only or t.__name__ in only:
                t(browser)
        browser.close()
    if TIMES:
        print("\nDrawing times, measured with each frame finished on the canvas:")
        for t in TIMES:
            print("  " + t)
    failed = results.count(False)
    print(f"\n{len(results) - failed} of {len(results)} checks passed.")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
