#!/usr/bin/env python3
"""Step 13: scan results arrive when the scan ends.

  python3 tests/test_results_hour.py              every check, against tests/baseline_step12.json
  python3 tests/test_results_hour.py --record     once only: records tests/baseline_step12.json from the step 12 build

Run `python3 build.py` first. Needs Playwright with Chromium, like the other test files. The page is opened as a plain
file, so no port is used and this file can run beside any other. Exit code 0 means every check passed.

The baseline was recorded from the step 12 build (milestones/fixes-after-devices.html) before step 13 changed anything,
at 1440 by 900, on three paths of the weekend case:
  path 1  nothing answered
  path 2  "Yes, a fresh scan may clear it" answered in the draft
  path 3  that same yes, with the supervisor lending 2 drivers on the tablet at Sat 22:04
At every stop of the clock, and in the draft of paths 1 and 2, it holds the four figures under the plan line and the note
of ages beside them, every job with its shift, its words and its marks, the live shift's handover line and the parts of
its opened handover, every row's handover line, the scans and their windows, the "seen by" lines and the people. It is
data, and it is never made again from a later build: --record reads only the step 12 build, checked by its md5, and will
not write over the file.

The checks:
  1. part 4 of step 13 against the baseline, with the default "when the scan ends", on the three paths
  2. the scan results stops are Sat 01:00, Sun 04:00 and Mon 01:00, on the three paths
  3. on every path and every 22:00 shift, no results hour named anywhere on the page (the page, every job's and every
     scan's detail, Compare options, Send to the floor, the devices) is earlier than the end of its scan
  4. with 05:00 chosen in "What this plan assumes", every stop matches the baseline in full, hours included
  and the assumption itself: its words, its first choice as the default, the morning hours, the counts, and the words on
  Saturday when the plan moves the scans
"""
import hashlib, json, pathlib, re, sys

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGE = ROOT / "dist" / "shift-brief-concept.html"
STEP12 = ROOT / "milestones" / "fixes-after-devices.html"
STEP12_MD5 = "af7cfd0aa2e383eee30d7583966361cb"
BASELINE = ROOT / "tests" / "baseline_step12.json"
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
    return ok


def fresh(browser, page=PAGE, w=1440, h=900, reduced=True):
    errors = []
    ctx = browser.new_context(viewport={"width": w, "height": h}, reduced_motion="reduce" if reduced else "no-preference")
    pg = ctx.new_page()
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    pg.goto(pathlib.Path(page).as_uri())
    pg.wait_for_timeout(300)
    return pg, errors


# ---------------------------------------------------------------------------------------------------------------------
# Reading the weekend at a stop. The same reader made the baseline, so it must keep reading the same things.
READ = r"""() => {
  const T = e => (e ? e.textContent.replace(/\s+/g, ' ').trim() : '');
  const clock = document.querySelector('#sp-wkclock .sp-wktime'), time = clock ? T(clock) : 'draft';
  // Step 19: the list of moments is in the demo remote; its first line names how many there are, so the moments are the options with a value
  const jump = document.getElementById('sp-wkjump'), opts = jump ? [...jump.options].filter(o => o.value !== '').map(o => T(o)) : [];
  const moment = time === 'draft' ? 'draft' : (opts.find(o => o.startsWith(time + ',')) || time);
  const figures = [...document.querySelectorAll('#sp-wkline .sp-wkfig')].map(f => [f.dataset.wkline, T(f.querySelector('strong')), T(f.querySelector('.sp-wkcap')), T(f.querySelector('.sp-wkcap2'))]);
  const ages = T(document.querySelector('#sp-wkline .sp-wkages'));
  const rows = [...document.querySelectorAll('#sp-wkdiary .sp-wkrow')], jobs = [];
  for (const r of rows) {const sh = T(r.querySelector('.pl-time'));
    for (const b of r.querySelectorAll('.pl-task')) jobs.push({wk: b.dataset.wk, shift: sh, title: T(b.querySelector('b')), meta: [...b.querySelectorAll('.meta')].map(T), marks: [...b.querySelectorAll('.mark')].map(T)})}
  const live = rows.find(r => r.classList.contains('sp-wklive'));
  const handover = live ? T(live.querySelector('.sp-wkhotxt')) : '';
  let parts = null;
  if (live && live.querySelector('.sp-wkhoopen')) parts = [...live.querySelectorAll('.sp-wkhoopen .sp-wkhocol > .sp-wkhoh')].map(h => {const items = []; let e = h.nextElementSibling;
    while (e && !e.classList.contains('sp-wkhoh')) {if (e.tagName === 'UL' || e.tagName === 'OL') items.push(...[...e.children].map(T)); else items.push(T(e)); e = e.nextElementSibling}
    return [T(h), items]});
  const aux = {
    lines: rows.map(r => [T(r.querySelector('.pl-time')), T(r.querySelector('.sp-wkhotxt'))]),
    // Step 14: a scan is a line now, found by its key. Step 15: what the suite compares of it are its hours, read from its spoken
    // label, which says them all: the hours it keeps the aisles clear and the hour its results are in (see scan_hours below)
    scans: [...document.querySelectorAll('#sp-wkdiary [data-wk^="scan:"]')].map(p => [T(p.closest('.sp-wkrow').querySelector('.pl-time')), p.getAttribute('aria-label') || '']),
    due: [...[...document.querySelectorAll('#sp-wkdiary [data-wk^="scan:"]')].map(p => [T(p.closest('.sp-wkrow').querySelector('.pl-time')), p.getAttribute('aria-label') || '']),
      ...[...document.querySelectorAll('#sp-wkdiary .pl-due')].map(d => [T(d.closest('.sp-wkrow') ? d.closest('.sp-wkrow').querySelector('.pl-time') : null), T(d)])],
    people: [...document.querySelectorAll('#sp-wkdiary .sp-wknote')].map(T)};
  return {moment, time, live: live ? Number(live.dataset.shift) : null, figures, ages, jobs, handover, parts, aux, stops: opts}}"""

YES = """() => {document.querySelector('#sp-wkdiary [data-wk^="back:"]').click();
  document.querySelector('#sp-wkdetail [data-act=wkans][data-q=clear][data-a=yes]').click();
  document.querySelector('#sp-wkdetail [data-act=wkclose]').click()}"""


def open_weekend(pg):
    pg.click(".nav button[data-v=shiftplan]")
    pg.wait_for_timeout(250)
    # Step 23: the Shift plan opens on the weekend; the step 12 build, which made the baseline, opens on another case, and the
    # weekend is chosen there, in the page as it was then
    if pg.input_value("#sp-scenario") != "weekend":
        pg.select_option("#sp-scenario", "weekend")
    pg.wait_for_timeout(300)
    # Step 15: the plan opens on "This shift". This suite reads every row, so it chooses "To the deadline" first, where the
    # control is there (the step 12 build, which made the baseline, has no such control)
    if pg.locator("#sp-wkrange").count():
        pg.click("#sp-wkrange")
        pg.click("#sp-wkrangepop [data-end=deadline]")
        pg.wait_for_timeout(600)


def choose(pg, key, value):
    """An assumption, as she sets it in What this plan assumes, before sending"""
    pg.evaluate("([k, v]) => {const f = document.querySelector('[data-wkv=' + k + ']'); f.value = v; f.dispatchEvent(new Event('change', {bubbles: true}))}", [key, str(value)])
    pg.wait_for_timeout(200)


def send(pg):
    # Step 16: Send to the floor is in the bar at the foot of the window
    pg.evaluate("document.querySelector('#sp-wkcommit [data-act=wksend]').click()")
    pg.wait_for_timeout(200)
    pg.evaluate("document.querySelector('#sp-wksend [data-act=wksendgo]').click()")
    pg.wait_for_timeout(300)


def next_stop(pg, reduced=True):
    # Step 16: after sending, Back, Next and Moments are in the bar at the foot of the window. Step 19: they are in the demo remote
    if pg.evaluate("document.querySelector('#demo [data-act=wknext]').disabled"):
        return False
    pg.evaluate("document.querySelector('#demo [data-act=wknext]').click()")
    # Step 14: with motion, moving on across a scan plays it for about 1.6 s; the stop is read once it has played
    pg.wait_for_timeout(120 if reduced else 2300)
    return True


def lend(pg, reduced=True):
    """The supervisor lends 2 drivers on the tablet, in the opened handover of the Sat 22:00 shift"""
    pg.evaluate("document.querySelector('.sp-wkscreens .sp-wktab [data-act=wkans][data-a=lend]').click()")
    pg.wait_for_timeout(150 if reduced else 900)


def walk(browser, path, page=PAGE, results_choice=None, each=None, reduced=True):
    """The three paths, stop by stop. `each(pg, state)` may read more at a stop (after the stop is read)."""
    pg, errors = fresh(browser, page, reduced=reduced)
    open_weekend(pg)
    if results_choice is not None:
        choose(pg, "results", results_choice)
    if path in (2, 3):
        pg.evaluate(YES)
        pg.wait_for_timeout(300)
    draft = pg.evaluate(READ)
    if each:
        each(pg, draft)
    send(pg)
    if not reduced:
        pg.wait_for_timeout(900)
    # the live handover open from the start: each new live one opens as the clock reaches it
    pg.evaluate("document.querySelector('#sp-wkdiary [data-act=wkho][data-row=\"0\"]').click()")
    pg.wait_for_timeout(150 if reduced else 900)
    stops = []
    while True:
        st = pg.evaluate(READ)
        if path == 3 and st["time"] == "Sat 22:04":
            lend(pg, reduced)
            st = pg.evaluate(READ)
        stops.append(st)
        if each:
            each(pg, st)
        if not next_stop(pg, reduced):
            break
    pg.context.close()
    return draft, stops, errors


def record():
    if BASELINE.exists():
        sys.exit(f"{BASELINE.name} exists. It is never made again: it is the step 12 build as it was.")
    md5 = hashlib.md5(STEP12.read_bytes()).hexdigest()
    if md5 != STEP12_MD5:
        sys.exit(f"{STEP12.name} is not the step 12 build ({md5}).")
    data = {"made_from": "milestones/fixes-after-devices.html", "md5": md5, "viewport": [1440, 900],
            "paths": {"1": "nothing answered", "2": "Yes, a fresh scan may clear it, answered in the draft",
                      "3": "the same yes, with the supervisor lending 2 drivers on the tablet at Sat 22:04"}}
    with sync_playwright() as p:
        browser = p.chromium.launch()
        for path in (1, 2, 3):
            draft, stops, errors = walk(browser, path, page=STEP12)
            if errors:
                sys.exit(f"path {path}: page errors on the step 12 build: {errors}")
            data["draft_" + str(path)] = draft if path in (1, 2) else None
            data["stops_" + str(path)] = stops
            print(f"path {path}: {len(stops)} stops, {', '.join(s['moment'] for s in stops)}")
        browser.close()
    BASELINE.write_text(json.dumps(data, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"wrote {BASELINE.relative_to(ROOT)} ({BASELINE.stat().st_size:,} bytes)")


if __name__ == "__main__" and "--record" in sys.argv:
    record()
    sys.exit(0)


# ---------------------------------------------------------------------------------------------------------------------
# Where the page names a results hour. To compare two builds apart from that hour, the hour is masked and the day kept.
DAYS = "Thu|Fri|Sat|Sun|Mon"
NAMED = [re.compile(x) for x in (
    r"(?P<pre>\b(?P<day>" + DAYS + r") )(?P<hh>\d\d:\d\d)(?=, scan results)",                       # the stops, Next:
    r"(?P<pre>\bScan (?:results )?at (?:(?P<day>" + DAYS + r") )?)(?P<hh>\d\d:\d\d)",                # handover lines and parts
    r"(?P<pre>\b[Rr]esults (?:are in )?(?:at|still by|by) (?:(?P<day>" + DAYS + r") )?)(?P<hh>\d\d:\d\d)",   # details, notes, Send
    r"(?P<pre>\b[Ss]een by (?:a scan by )?(?P<day>" + DAYS + r") )(?P<hh>\d\d:\d\d)",                # "Wave 1 seen by", Compare
    r"(?P<pre>\bresults (?P<day>" + DAYS + r") )(?P<hh>\d\d:\d\d)",                                  # what your move changes
)]


def mask(t):
    for rx in NAMED:
        t = rx.sub(lambda m: m.group("pre") + "##:##", t)
    return t


def masked(x):
    if isinstance(x, str):
        return mask(x)
    if isinstance(x, list):
        return [masked(y) for y in x]
    if isinstance(x, dict):
        return {k: masked(v) for k, v in x.items()}
    return x


def is_results(st):
    return st["moment"].endswith(", scan results")


# Step 15: the scans and their 'seen by' lines are compared by their hours and not their words. The hours a scan keeps the
# aisles clear, and the hour its results are in where the old 'seen by' line gave it. The baseline has them in its old
# sentences (the pill's note "Kept clear of trucks 23:00 to 00:00 (1 h)" and "Wave 1 seen by Sat 05:00"); this build in each
# scan line's spoken label ("23:00 to 00:00, trucks keep out", "Wave 1 seen by Sat 01:00", once the results are in
# "62 destinations scanned, 23:00 to 00:00. Results in at Sat 01:00: wave 1 seen"). Other lines keep their words.
WINDOW = re.compile(r"(\d\d:\d\d) to (\d\d:\d\d)")


def scan_hours(st):
    if not isinstance(st, dict) or "aux" not in st:
        return st
    aux, scans, due = st["aux"], [], []
    for s in aux["scans"]:
        if len(s) == 3:     # the baseline: [row, the pill's words, its note on keeping the trucks out]
            m = WINDOW.search(s[2])
        else:               # this build: [row, the scan line's spoken label]
            asked = not re.match(r"Robot scan, (own round|last look)", s[1])
            m = re.search(r"(\d\d:\d\d) to (\d\d:\d\d), trucks keep out", s[1]) or (re.search(r"scanned, (\d\d:\d\d) to (\d\d:\d\d)", s[1]) if asked else None)
        scans.append([s[0], f"{m.group(1)} to {m.group(2)}" if m else ""])
    for row, t in aux["due"]:
        m = re.search(r"seen by (\w{3} \d\d:\d\d)", t) or re.search(r"Results in at (\w{3} \d\d:\d\d): waves? ", t)
        if m:
            due.append([row, "seen by " + m.group(1)])
        elif not t.startswith("Robot scan"):
            due.append([row, t])
    return {**st, "aux": {**aux, "scans": scans, "due": due}}


def scan_part(st):
    """What the scan results say at a results stop: the column of the live shift's opened handover"""
    for head, items in st["parts"] or []:
        if head.startswith("Scan results at "):
            return [mask(head), items]
    return None


def diff(a, b, keys):
    out = []
    for k in keys:
        if k == "jobs":
            ja, jb = {(j["wk"]): j for j in a["jobs"]}, {(j["wk"]): j for j in b["jobs"]}
            for w in sorted(set(ja) | set(jb)):
                if ja.get(w) != jb.get(w):
                    out.append(f"job {w}: {ja.get(w)} -> {jb.get(w)}")
        elif a[k] != b[k]:
            out.append(f"{k}: {a[k]!r} -> {b[k]!r}")
    return out


# ---------------------------------------------------------------------------------------------------------------------
def part4(browser, base, errors):
    """1. Part 4 of step 13 against the baseline, with the default "when the scan ends", on the three paths"""
    walks = {}
    for path in (1, 2, 3):
        draft, stops, errs = walk(browser, path)
        errors += errs
        walks[path] = (draft, stops)
        B = base["stops_" + str(path)]
        bn, nn = [s for s in B if not is_results(s)], [s for s in stops if not is_results(s)]
        check(f"Path {path}: the stops that are not scan results are the same, in the same order", [s["moment"] for s in nn], [s["moment"] for s in bn])
        if path in (1, 2):
            d = diff(masked(scan_hours(base["draft_" + str(path)])), masked(scan_hours(draft)), ["figures", "ages", "jobs", "handover", "aux"])
            check(f"Path {path}: the draft is the same as the step 12 build, apart from the results hour it names", d, [])
        bad = []
        for b, n in zip(bn, nn):
            # the four figures, the note of ages, every job with its shift, words and marks, and the scans: as they were.
            # The handover lines, the 'seen by' lines and the rest: as they were apart from the results hour they name
            d = diff(b, n, ["figures", "ages", "jobs", "live"]) + diff(masked(scan_hours(b)), masked(scan_hours(n)), ["handover", "aux"])
            if d:
                bad.append((n["moment"], d))
        check(f"Path {path}: at every stop that is not scan results, the figures, every job's shift, words and marks, the scans and the people "
              "are as in the step 12 build, and the handover lines differ only in the results hour", bad, [])
        br_, nr_ = [s for s in B if is_results(s)], [s for s in stops if is_results(s)]
        check(f"Path {path}: three scan results stops, as before", (len(br_), len(nr_)), (3, 3))
        said, other = [], []
        for b, n in zip(br_, nr_):
            if scan_part(b) != scan_part(n) or mask(b["handover"]) != mask(n["handover"]):
                said.append((n["moment"], scan_part(b), scan_part(n), b["handover"], n["handover"]))
            other += [(n["moment"], x) for x in diff(b, n, ["figures", "jobs"])]
        check(f"Path {path}: at the three scan results stops, the results say what they said, only the hour differs", said, [])
        if other:
            print(f"      path {path}, at the scan results stops beyond the results (allowed, as less of the shift has passed): {other}")
        last = stops[-1]
        sat = {j["wk"]: j for j in last["jobs"]}
        check(f"Path {path}: wave 2 still goes on Sat 06:00", sat.get("w2:0", {}).get("shift"), "Sat 06:00")
        check(f'Path {path}: "Book 1 move in the WMS: F-02-07-B" still lands on the Sat 06:00 shift as desk work',
              (sat.get("book", {}).get("shift"), sat.get("book", {}).get("title"), sat.get("book", {}).get("meta", [""])[0].startswith("Desk work")),
              ("Sat 06:00", "Book 1 move in the WMS: F-02-07-B", True))
        if path in (2, 3):
            check(f"Path {path}: the 69 still to check still go on Sat 06:00", (sat.get("back:0", {}).get("shift"), sat.get("back:0", {}).get("meta", [""])[0].startswith("69 to check")), ("Sat 06:00", True))
        mon = dict((h, items) for h, items in (last["parts"] or []))
        check(f"Path {path}: Monday 06:00 ends as today: 62 of 62 moved, confirmed by the WMS and seen by a scan",
              mon.get("By Monday 06:00", [""])[0], "62 of 62 moved, confirmed by the WMS and seen by a scan")
    return walks


def ages(browser, errors):
    """The scan ages do not change: wave 1 rests on a scan 15 h old at Fri 14:00, 23 h old if moved to Fri 22:00"""
    pg, errs = fresh(browser)
    open_weekend(pg)
    a = pg.evaluate(READ)["ages"]
    pg.evaluate("document.querySelector('#sp-wkdiary [data-wk^=\"w1:\"]').click()")
    pg.wait_for_timeout(200)
    pg.evaluate("() => {const f = document.getElementById('sp-wkhand'); f.value = '2'; f.dispatchEvent(new Event('change', {bubbles: true}))}")
    pg.wait_for_timeout(300)
    pg.keyboard.press("Escape")
    pg.wait_for_timeout(150)
    st = pg.evaluate(READ)
    w1 = {j["wk"]: j for j in st["jobs"]}.get("w1:0", {})
    check("The scan ages do not change: wave 1 rests on a scan 15 h old at Fri 14:00", a, contains="Wave 1 rests on a scan 15 h old")
    check("The scan ages do not change: moved by hand to Fri 22:00, wave 1 rests on a scan 23 h old", (w1.get("shift"), "Wave 1 rests on a scan 23 h old" in st["ages"]), ("Fri 22:00", True))
    pg.context.close()
    errors += errs


def stops_default(walks):
    """2. The stops with the default are Sat 01:00, Sun 04:00 and Mon 01:00, on the three paths"""
    for path, (draft, stops) in walks.items():
        listed = [x for x in stops[0]["stops"] if x.endswith(", scan results")]
        visited = [s["moment"] for s in stops if is_results(s)]
        want = ["Sat 01:00, scan results", "Sun 04:00, scan results", "Mon 01:00, scan results"]
        check(f"Path {path}: the scan results stops in Moments and on the way with Next are Sat 01:00, Sun 04:00 and Mon 01:00", (listed, visited), (want, want))


# ---------------------------------------------------------------------------------------------------------------------
# 3. Every results hour named anywhere on the page, with the scan night it belongs to. The page is read row by row, so a
# results hour with no day takes its night from the row it is in (a 22:00 row, or the 06:00 row after it, whose handover reports
# that night's results), or
# from the scan it names ("the 02:00 scan" is Saturday's, moved). The tablet's lines that give a scan's results carry the
# results hour as their time.
GATHER = r"""() => {const T = e => (e ? e.innerText : ''), out = [];
  for (const r of document.querySelectorAll('#sp-wkdiary .sp-wkrow')) out.push({ctx: 'row', row: Number(r.dataset.shift), text: T(r)});
  // Step 16: the status row is gone; its chip and words are in the head (sp-trail) and the bar at the foot (sp-wkcommit)
  // Step 19: Back, Next and the next moment in words are in the demo remote's clock (demo-clock)
  const top = [document.getElementById('sp-trail'), document.getElementById('sp-wkcommit'), document.getElementById('sp-wkline'), document.getElementById('sp-wkclock'), document.getElementById('demo-clock')];
  for (const e of top) if (e) out.push({ctx: 'top', row: null, text: T(e)});
  const j = document.getElementById('sp-wkjump'); if (j) out.push({ctx: 'top', row: null, text: [...j.options].map(o => o.textContent).join('\n')});
  const tab = [];
  for (const r of document.querySelectorAll('#sp-wkdiary .sp-wkrow')) {const items = [...r.querySelectorAll('.sp-wkhoopen .sp-wkhocol > .sp-wkhoh')].filter(h => h.textContent.startsWith('Scan results at ')).flatMap(h => {const o = []; let e = h.nextElementSibling;
      while (e && !e.classList.contains('sp-wkhoh')) {if (e.tagName === 'UL') o.push(...[...e.children].map(li => li.textContent.trim())); else o.push(e.textContent.trim()); e = e.nextElementSibling} return o});
    const t = r.querySelector('.sp-wkscreens .sp-wktab'); if (t) tab.push({row: Number(r.dataset.shift), lines: t.innerText.split('\n'), items})}
  return {chunks: out, tab}}"""
SHEETS = r"""async () => {const out = [], wait = () => new Promise(r => setTimeout(r, 30));
  for (const b of [...document.querySelectorAll('#sp-wkdiary .pl-task, #sp-wkdiary [data-wk^="scan:"]')]) {
    const row = Number(b.closest('.sp-wkrow').dataset.shift); b.click(); await wait();
    const d = document.getElementById('sp-wkdetail'); out.push({ctx: 'sheet', row, key: b.dataset.wk, text: d.innerText});
    d.querySelector('[data-act=wkclose]').click(); await wait()}
  // Step 16: Compare options is the plan picker (Plan, in the head); its table, then each plan's differences in turn
  const c = document.getElementById('sp-wkplan1');
  if (c) {c.click(); await wait(); const pl = document.getElementById('sp-wkplans'), txt = [pl.innerText];
    // Step 19: a plan whose four figures equal the chosen plan's opens with its differences unfolded, so it is read as it is
    for (let k = 0; ; k++) {const d = pl.querySelectorAll('[data-act=wkpldiff]')[k]; if (!d) break; if (d.getAttribute('aria-expanded') !== 'true') {d.click(); await wait()} const o = document.getElementById('sp-wkpld-' + d.dataset.opt); txt.push(o ? o.innerText : '')}
    out.push({ctx: 'compare', row: null, text: txt.join('\n')}); if (!pl.hidden) document.getElementById('sp-wkplan1').click(); await wait()}
  const s = document.querySelector('#sp-wkcommit [data-act=wksend]');
  if (s) {s.click(); await wait(); out.push({ctx: 'send', row: null, text: document.getElementById('sp-wksend').innerText}); document.querySelector('#sp-wksend [data-act=wkcancel]').click(); await wait()}
  return out}"""
DAYN = {"Thu": -1, "Fri": 0, "Sat": 1, "Sun": 2, "Mon": 3}
ROW_NIGHT = {2: 0, 3: 0, 5: 1, 6: 1, 8: 2, 9: 2}   # a 22:00 row, and the row whose handover reports that night's results


def named_hours(chunks, tab):
    """Every (night, hour after Friday 00:00, words) the page names as a results hour; unassigned ones have night None"""
    found = []
    for c in chunks:
        text = c["text"]
        for rx in NAMED:
            for m in rx.finditer(text):
                h, mm = map(int, m.group("hh").split(":"))
                before = text[max(0, m.start() - 160):m.start()]
                if m.group("day"):
                    at = 24 * DAYN[m.group("day")] + h + mm / 60
                    night = DAYN[m.group("day")] - 1
                else:
                    night = 1 if "02:00 scan" in before or "early trailers" in before or "scans move" in before or "quiet hour" in before else ROW_NIGHT.get(c.get("row"))
                    at = None if night is None else 24 * (night + 1) + h + mm / 60
                found.append((night, at, text[max(0, m.start() - 60):m.end() + 10].replace("\n", " "), c["ctx"]))
    for t in tab:
        items = {x.rstrip(".") for x in t["items"]}
        for line in t["lines"]:
            m = re.match(r"^(\d\d):(\d\d) (.+)$", line.strip())
            if m and m.group(3).rstrip(".") in items:
                night = ROW_NIGHT.get(t["row"])
                at = None if night is None else 24 * (night + 1) + int(m.group(1)) + int(m.group(2)) / 60
                found.append((night, at, line.strip(), "tablet"))
    return found


def scan_end(night, t):
    """Where each night's scans end, with the default values (forward pick 23:00 to 00:00, then the back aisles 00:00 to
    01:00), as the plan knows it at the clock's time t: from Sat 22:00 Saturday's scans run 02:00 to 04:00"""
    if night == 1 and t is not None and t >= 46:
        return 52
    return 24 * (night + 1) + 1


def never_early(browser, errors):
    """3. On every path and every 22:00 shift, no results hour named anywhere on the page is earlier than the end of its scan"""
    for path in (1, 2, 3):
        early, unassigned, nights, seen = [], [], set(), 0

        def each(pg, st):
            nonlocal seen
            t = None
            if st["time"] != "draft":
                d, hm = st["time"].split()
                t = 24 * DAYN[d] + int(hm[:2]) + int(hm[3:]) / 60
            # every handover of the 22:00 shifts open, as well as the live one: their parts name the hour too
            pg.evaluate("""() => {for (const i of [2, 5, 8]) {const b = document.querySelector('#sp-wkdiary [data-act=wkho][data-row="' + i + '"]');
              if (b && b.getAttribute('aria-expanded') !== 'true') b.click()}}""")
            g = pg.evaluate(GATHER)
            chunks = g["chunks"] + pg.evaluate(SHEETS)
            for night, at, words, ctx in named_hours(chunks, g["tab"]):
                seen += 1
                if night is None:
                    unassigned.append((st["moment"], ctx, words))
                    continue
                nights.add(night)
                if at < scan_end(night, t) - 1e-6:
                    early.append((st["moment"], ctx, words))
        draft, stops, errs = walk(browser, path, each=each)
        errors += errs
        check(f"Path {path}: every results hour the page names at every stop, in the draft, the details, Compare options, Send to the floor "
              f"and the devices ({seen} of them) is at or after the end of its scan", early, [])
        check(f"Path {path}: each of them belongs to a scan night, by its day, its row or the scan it names", unassigned, [])
        check(f"Path {path}: hours were found for every 22:00 shift, Friday's, Saturday's and Sunday's", sorted(n for n in nights if n >= 0), [0, 1, 2])


def at_five(browser, base, errors):
    """4. With 05:00 chosen in What this plan assumes, every stop matches the baseline in full, hours included"""
    for path in (1, 2, 3):
        draft, stops, errs = walk(browser, path, results_choice=5)
        errors += errs
        if path in (1, 2):
            check(f"Path {path}, 05:00 chosen: the draft is the step 12 build's in full", diff(scan_hours(base["draft_" + str(path)]), scan_hours(draft), list(draft)), [])
        B = base["stops_" + str(path)]
        check(f"Path {path}, 05:00 chosen: the same stops as the step 12 build", [s["moment"] for s in stops], [s["moment"] for s in B])
        bad = [(n["moment"], diff(scan_hours(b), scan_hours(n), list(n))) for b, n in zip(B, stops) if scan_hours(b) != scan_hours(n)]
        check(f"Path {path}, 05:00 chosen: every stop is the step 12 build's in full, hours included", bad, [])


def the_assumption(browser, errors):
    """Part 1 and 2: the assumption's words, choices and counts, and what Saturday says"""
    pg, errs = fresh(browser)
    open_weekend(pg)
    f = pg.evaluate("""() => {const f = document.querySelector('[data-wkv=results]');
      return {label: document.querySelector('label[for=' + f.id + ']').textContent, value: f.value, options: [...f.options].map(o => [o.value, o.textContent]),
        given: document.querySelectorAll('.sp-wkgiven > div').length, assumed: document.querySelectorAll('.sp-wkfields [data-wkv]').length,
        inAssumed: !!f.closest('.sp-wkfields'), sum: document.getElementById('sp-wkasum').textContent}}""")
    check('Part 1: the value reads "Scan results arrive", with "when the scan ends" first and chosen, then "the next morning at 03:00" to 08:00',
          (f["label"], f["value"], f["options"]), ("Scan results arrive", "end", [["end", "when the scan ends"]] + [[str(h), f"the next morning at {h:02d}:00"] for h in range(3, 9)]))
    check("Part 1: it stays among the assumed values, and the counts do not change", (f["inAssumed"], f["given"], f["assumed"], f["sum"]), (True, 13, 15, "13 values given, 17 assumed"))
    # In Friday's draft the plan cannot know about the trailers: what it expects of Saturday night still says Sun 01:00
    pg.evaluate("document.querySelector('#sp-wkdiary [data-wk=\"scan:1:fwd\"], #sp-wkdiary [data-wk^=\"scan:1\"]').click()")
    pg.wait_for_timeout(150)
    sheet = pg.evaluate("document.getElementById('sp-wkdetail').innerText")
    check("Part 2: in Friday's draft, Saturday night's scan says what the plan expects: results at Sun 01:00", sheet, contains="Results at Sun 01:00.")
    pg.keyboard.press("Escape")
    pg.context.close()
    errors += errs
    # From Sat 22:00 the results follow the moved scans, and the Saturday notes say so; with a morning hour, as before
    for choice, note, own in (("end", "Results at 04:00, 3 h later than planned.", "results at 04:00, 3 h later than planned"),
                              (5, "Results still by 05:00.", "results still by 05:00"),
                              (3, "Results at 04:00, 1 h later than planned.", "results at 04:00, 1 h later than planned")):
        pg, errs = fresh(browser)
        open_weekend(pg)
        if choice != "end":
            choose(pg, "results", choice)
        send(pg)
        pg.select_option("#sp-wkjump", label="Sat 22:00, shift starts")
        pg.wait_for_timeout(150)
        pg.evaluate("document.querySelector('#sp-wkdiary [data-act=wkho][data-row=\"5\"]').click()")
        pg.wait_for_timeout(150)
        tab = pg.evaluate("document.querySelector('.sp-wkscreens .sp-wktab').innerText")
        st = pg.evaluate(READ)
        ownp = dict((h, i) for h, i in st["parts"]).get("On its own", [])
        pg.evaluate("document.querySelector('#sp-wkdiary [data-wk=\"scan:1:fwd\"]').click()")
        pg.wait_for_timeout(150)
        sheet = pg.evaluate("document.getElementById('sp-wkdetail').innerText")
        pg.keyboard.press("Escape")
        name = "when the scan ends" if choice == "end" else f"{choice:02d}:00 chosen"
        check(f"Part 2, {name}: the tablet's note at Sat 22:00 says where the results now come",
              tab, contains="The forward scan moved from 23:00 to 02:00, into the gap the early trailers leave. " + note)
        check(f"Part 2, {name}: the change the plan made on its own says it too", ownp, contains="The scans move to 02:00 and 03:00, " + own)
        check(f"Part 2, {name}: Saturday night's scan, in its detail", sheet, contains=note)
        pg.context.close()
        errors += errs


def main():
    if not BASELINE.exists():
        sys.exit("No baseline: tests/baseline_step12.json is recorded once from the step 12 build (--record).")
    base = json.loads(BASELINE.read_text(encoding="utf-8"))
    check("The baseline is the step 12 build's", (base["made_from"], base["md5"]), ("milestones/fixes-after-devices.html", STEP12_MD5))
    errors = []
    with sync_playwright() as p:
        browser = p.chromium.launch()
        the_assumption(browser, errors)
        walks = part4(browser, base, errors)
        ages(browser, errors)
        stops_default(walks)
        never_early(browser, errors)
        at_five(browser, base, errors)
        # once more with motion, path 3: the page moves as it always has, and says the same
        draft, stops, errs = walk(browser, 3, reduced=False)
        errors += errs
        check("Path 3 with motion: the same stops and words as with reduced motion", [masked(s) for s in stops], [masked(s) for s in walks[3][1]])
        browser.close()
    check("No page errors on any path", errors, [])
    print(f"\n{sum(results)} of {len(results)} checks passed.")
    return 0 if all(results) else 1


if __name__ == "__main__":
    sys.exit(main())
