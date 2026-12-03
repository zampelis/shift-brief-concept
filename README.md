# Shift brief

A design concept for the start of a warehouse shift. It shows what the robot found overnight and follows each decision until the next scan checks the work. Site, people and numbers are invented.

Designed by Dimitrios Zampelis and built with Claude under my direction. Live at https://www.zampelis.com/shiftbrief/shiftbriefconcept.html

## What is here

| Path | What it is |
|---|---|
| `index.html` | The built page, one self-contained file. Open it in a browser. Add `?core` to the address to see only the five core pages. |
| `design-library.html` | The concept's own design system on one page, built from the same styles as the page. |
| `src/` | The source: the page shell, the styles and the scripts, one file per part of the site. |
| `build.py` | Joins `src/` into the page and the design library. |
| `tests/` | Four suites that drive the built page in a browser. |
| `bridge/` | A small relay that passes events from a warehouse simulator to the page, and a stand-in simulator that plays one night. |

## Build and test

Python 3 only. The page itself has no dependencies.

```
python3 build.py
python3 tests/test_demo_path.py --live
python3 tests/test_general_live.py
python3 tests/test_proposals.py --live
python3 tests/test_site_pages.py
```

`build.py` writes `dist/shift-brief-concept.html`. The `index.html` in this repository is that file, byte for byte.

The tests need Playwright once: `pip install playwright`, then `playwright install chromium`. The last suite takes about twenty minutes.

As run on 3 December 2026 against this build: the demo path 27 of 27 checks, the link to the simulator 12 of 12, the proposal pages 379 of 379.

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
- A status is always a shape and a word, never colour alone. Unknown is never shown as clear.
- Each colour has one job. The design library lists them.
