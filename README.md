# Shift brief

A design concept for a warehouse that runs on a robot's scan. It shows what the robot found overnight and follows each decision until the next scan checks the work. Its shift plan takes one weekend, Friday 09:00 to Monday 06:00, from the first what-if to the driver's handheld. Site, people and numbers are invented.

Designed by Dimitrios Zampelis and built with Claude under my direction. Live at https://www.zampelis.com/shiftbrief/shiftbriefconcept.html

## What is here

| Path | What it is |
|---|---|
| `index.html` | The built page, one self-contained file. Open it in a browser. Add `?core` to the address to see only the five core pages. |
| `design-library.html` | The concept's own design system on one page, built from the same styles as the page. |
| `src/` | The source: the page shell, the styles and the scripts, one file per part of the site. The shift plan and its rules are `shift_plan.js` and `shift_plan.css`. |
| `build.py` | Joins `src/` into the page and the design library. |
| `tests/` | Twenty suites that drive the built page in a browser. |
| `milestones/` | Earlier builds that the suites compare the page with, character for character. |
| `bridge/` | A small relay that passes events from a warehouse simulator to the page, and a stand-in simulator that plays one night. |

## The shift plan

Open the page and choose Shift plan in the menu. It opens on the shift that is running, as a draft the platform has worked out. Nothing is sent.

- **Four plans, worked out, never placed by hand.** The plan picker compares them on driver hours, hours saved on Monday, space for the trailers and what is left undone. Under them are the values every plan assumes, and each can be changed.
- **Her own plan.** She can move, remove or add a job or a robot scan, and sees what it changes before she adds it.
- **By the hour.** The button By the hour draws the running shift as an hour grid. She adds a job by pressing an empty hour and drags her own job or scan. The plan re-places its own jobs around hers: later, with another driver, or on the next shift. It never moves what she placed.
- **Review and send.** One sheet, grouped by when work reaches the floor. Open questions have an owner, a deadline and what happens with no answer.
- **The weekend replays.** After sending, press D for the demo remote: Next and Back step through the moments, Play runs the clock, and it stops by itself where a person has to decide. Saturday 22:00 is the moment the plan meets the floor: six trailers early, a full location, a driver's handheld.
- **Four levels.** Aisle, Area, Site and Network draw the same plan at four scales.

Everything that exists only to run the demo is in the remote. The plan's own pages carry none of it.

## Build and test

Python 3 only. The page itself has no dependencies.

```
python3 build.py
python3 tests/test_demo_path.py --live
python3 tests/test_general_live.py
python3 tests/test_proposals.py --live
python3 tests/test_site_pages.py
python3 tests/test_shift_plan.py
python3 tests/test_levels.py
python3 tests/test_results_hour.py
python3 tests/test_jobs.py
python3 tests/test_add.py
python3 tests/test_remote.py
python3 tests/test_send.py
python3 tests/test_rule_page.py
python3 tests/test_clock.py
python3 tests/test_hours.py
python3 tests/test_alive.py
python3 tests/test_hands.py
python3 tests/test_slot.py
python3 tests/test_engine_hours.py
python3 tests/test_answer_after_send.py
python3 tests/test_scan_found.py
python3 tests/test_pallet_question.py
```

`build.py` writes `dist/shift-brief-concept.html`. The `index.html` in this repository is that file, byte for byte.

The tests need Playwright once: `pip install playwright`, then `playwright install chromium`. `test_site_pages.py` takes about twenty minutes. The suites of the shift plan open the built file and use no port.

As run on 18 December 2026 against this build: the demo path 27 of 27 checks, the link to the simulator 12 of 12, the proposal pages 379 of 379, the site pages 958 of 958, and the seventeen suites of the shift plan 1,378 of 1,378. In all 2,754 checks.

## Live mode

The page can follow a simulator instead of its sample data.

```
python3 build.py
python3 bridge/relay.py
python3 bridge/fake_sim.py --fast
```

Then open http://127.0.0.1:8787/?live. The relay serves the copy of the page that `build.py` puts beside it. `bridge/README.txt` lists the other nights the stand-in can play.

## Rules of the build

- The page is never edited by hand. A change goes into `src/` and through `build.py`.
- `test_demo_path.py` and `test_general_live.py` protect the main path through the page and the link to the simulator. They must pass after every change, and a check is never edited to make it pass.
- Every step has a written brief, its own suite and its own commit.
- A status is always a shape and a word, never colour alone. Unknown is never shown as clear.
- Nothing is shown as done because time passed. A move is real only when the WMS says so.
- Each colour has one job. The design library lists them.
