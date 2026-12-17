#!/usr/bin/env python3
"""Builds the prototype from src/ into one self-contained file. Python 3, nothing to install.

  python3 build.py

Writes dist/shift-brief-concept.html and copies it into bridge/ so the live bridge serves the new build.
Then writes the design library, dist/design-library.html, and dist/tokens.json from the same styles.
Never edit dist/ or bridge/shift-brief-concept.html by hand, and never touch fallback/.

The page is joined from these parts, in this order:
  src/head.html     head, the original CSS, the sidebar markup, the font placeholder __INTER__
                    and the placeholder __SITECSS__ where the CSS files below go
  CSS               the files in CSS, joined in order (the Site and Plan pages)
  PLAN_CSS          the shift plan's own styles, joined after them into the page only: the design library
                    shows the system as it was before the shift plan, until it is brought in there
  JS                the files in JS, joined in order. script.js is the original prototype and
                    init.js starts the page, so it comes last.
"""
# Names the page must not contain. The list is kept out of this repository:
# put one name per line in banned.txt at the root of the kit (it is not committed).
import os as _os
_bf = _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "banned.txt")
BANNED_NAMES = tuple(w.strip() for w in open(_bf, encoding="utf-8").read().splitlines() if w.strip()) if _os.path.exists(_bf) else ()

import base64, pathlib, shutil, sys

root = pathlib.Path(__file__).resolve().parent
src = root / "src"
CSS = ["site.css", "site2.css", "site3.css", "site4.css", "tablet.css", "menu.css", "remote.css"]
PLAN_CSS = ["shift_plan.css"]
JS = ["script.js", "site_data.js", "site_ui.js", "site_pages.js", "site_ask.js", "site_tools.js", "site_prop.js", "site_floor.js", "site_steel.js", "site_3d.js", "site_live.js", "site_brief.js", "site_log.js", "shift_plan.js", "tablet.js", "remote.js", "init.js"]

head = (src / "head.html").read_text(encoding="utf-8")
font = base64.b64encode((src / "inter-latin.woff2").read_bytes()).decode()
if head.count("__INTER__") != 1:
    sys.exit("src/head.html must contain the font placeholder __INTER__ exactly once")
if head.count("__SITECSS__") != 1:
    sys.exit("src/head.html must contain the placeholder __SITECSS__ exactly once")
missing = [f for f in CSS + PLAN_CSS + JS if not (src / f).exists()]
if missing:
    sys.exit(f"missing source files: {missing}")
css = "\n".join((src / f).read_text(encoding="utf-8") for f in CSS)
plan_css = "\n".join((src / f).read_text(encoding="utf-8") for f in PLAN_CSS)
script = "\n".join((src / f).read_text(encoding="utf-8") for f in JS)
page = head.replace("__INTER__", font).replace("__SITECSS__", css + "\n" + plan_css) + "<script>\n" + script + "\n</script>\n</body>\n</html>\n"

(root / "dist").mkdir(exist_ok=True)
out = root / "dist" / "shift-brief-concept.html"
out.write_text(page, encoding="utf-8")
shutil.copy(out, root / "bridge" / "shift-brief-concept.html")
print(f"built {out.relative_to(root)}  ({len(page.encode('utf-8')):,} bytes), copied to bridge/")

# The page is an independent concept: no company or product names, and no em-dashes.
BANNED = (BANNED_NAMES + ("\u2014",))
banned = [w for w in BANNED if w in page]
if banned:
    sys.exit(f"FAILED: the page contains {banned}. Remove them and build again.")

# ---------- The design library: dist/design-library.html and dist/tokens.json ----------
# Built from the same style source as the page, so that the two cannot drift apart: the library carries the page's
# own CSS, and the token values are read from it. The page does not link to the library.
import json, re
from collections import Counter

style = head[head.index("<style>") + len("<style>"):head.index("</style>")].replace("__INTER__", font).replace("__SITECSS__", css)


def blocks(t):
    """The top-level rules of a style sheet as (prelude, body), @-blocks included."""
    t, out, i = re.sub(r"/\*.*?\*/", "", t, flags=re.S), [], 0
    while True:
        j = t.find("{", i)
        if j < 0:
            return out
        d, k = 1, j + 1
        while d and k < len(t):
            d += {"{": 1, "}": -1}.get(t[k], 0)
            k += 1
        out.append((t[i:j].strip(), t[j + 1:k - 1]))
        i = k


def selectors(pre):
    parts, depth, cur = [], 0, ""
    for ch in pre:
        depth += {"(": 1, "[": 1, ")": -1, "]": -1}.get(ch, 0)
        if ch == "," and depth == 0:
            parts.append(cur.strip())
            cur = ""
        else:
            cur += ch
    return parts + ([cur.strip()] if cur.strip() else [])


def forced(t):
    """The page's :hover and :focus-visible rules again, as the classes .st-hover and .st-focus, so that the library
    can show each state side by side with the page's own styles."""
    out = []
    for pre, body in blocks(t):
        if pre.startswith("@media"):
            inner = forced(body)
            if inner:
                out.append(pre + "{" + inner + "}")
        elif not pre.startswith("@"):
            sel = [s.replace(":focus-visible", ".st-focus").replace(":hover", ".st-hover") for s in selectors(pre) if ":hover" in s or ":focus-visible" in s]
            if sel:
                out.append(",".join(sel) + "{" + body + "}")
    return "\n".join(out)


props = {}
for pre, body in blocks(style):
    if pre == ":root":
        for m in re.finditer(r"--([\w-]+)\s*:\s*([^;]+)", body):
            props[m.group(1)] = m.group(2).strip()


def value(name):
    v = props[name]
    m = re.fullmatch(r"var\(--([\w-]+)\)", v)
    return value(m.group(1)) if m else v


def alias(name):
    m = re.fullmatch(r"var\(--([\w-]+)\)", props[name])
    return m.group(1) if m else None


def rgba(v):
    v = value(v[2:]) if v.startswith("--") else v
    if v.startswith("#"):
        h = v[1:]
        return [int(h[i:i + 2], 16) for i in (0, 2, 4)] + [int(h[6:8], 16) / 255 if len(h) == 8 else 1.0]
    n = [float(x) for x in re.findall(r"[\d.]+", v)]
    return n[:3] + [n[3] if len(n) > 3 else 1.0]


def over(f, b):
    a = f[3]
    return [f[i] * a + b[i] * (1 - a) for i in range(3)] + [1.0]


def hexa(v):
    c = rgba(v)
    return "#" + "".join(f"{round(x):02X}" for x in c[:3]) + ("" if c[3] >= 1 else f"{round(c[3] * 255):02X}")


def lum(c):
    g = lambda x: x / 255 / 12.92 if x / 255 <= .03928 else ((x / 255 + .055) / 1.055) ** 2.4
    return .2126 * g(c[0]) + .7152 * g(c[1]) + .0722 * g(c[2])


def ratio(fg, bg):
    """Contrast of fg on bg. Either may be a variable, a value, or 'x over y' for a see-through colour on a surface."""
    def solid(x):
        if " over " in x:
            a, b = x.split(" over ")
            return over(rgba(a), solid(b))
        return over(rgba(x), [255, 255, 255, 1.0])
    b = solid(bg)
    f = over(rgba(fg), b) if " over " not in fg else solid(fg)
    hi, lo = sorted([lum(f), lum(b)], reverse=True)
    return round((hi + .05) / (lo + .05), 2)


# Each role: its name, what it means, and the pairs its contrast is checked on, with the least each needs
# (4.5 for text, 3 for shapes, markers and outlines, None for decoration).
ROLES = [
    ("action-primary", "Solid violet: the main action of a decision area, such as Approve and assign. Nothing else is solid violet.", [("White text on it", "#FFFFFF", "--action-primary", 4.5), ("On white", "--action-primary", "--surface-raised", 3)]),
    ("action-primary-hover", "The main action under the pointer.", [("White text on it", "#FFFFFF", "--action-primary-hover", 4.5)]),
    ("selection-surface", "Pale violet: a selected row or chip, and the chosen side of a switch. It means selected and nothing else.", [("Navy text on it", "--text-primary", "--selection-surface", 4.5), ("Secondary text on it", "--text-secondary", "--selection-surface", 4.5)]),
    ("selection-outline", "Violet edge and outline: the 3 px edge at the start of a selected row, the line under the chosen side of a switch, the outline of the chosen thing in a view.", [("On the selection surface", "--selection-outline", "--selection-surface", 3), ("On white", "--selection-outline", "--surface-raised", 3), ("On the page", "--selection-outline", "--surface-base", 3)]),
    ("selection-text", "Violet text on the selection surface: the chosen side of a switch.", [("On the selection surface", "--selection-text", "--selection-surface", 4.5)]),
    ("focus-ring", "Keyboard focus: its own blue ring, 2 px with a 2 px gap, inside the control where a parent clips it. Never used for selection.", [("On white", "--focus-ring", "--surface-raised", 3), ("On pale violet", "--focus-ring", "--selection-surface", 3), ("On navy", "--focus-ring", "--navy", 3), ("On the current menu item", "--focus-ring", "--nav-current over --navy", 3)]),
    ("nav-current", "Where you are: the current menu item, white at about 10 percent over the navy, with white text at 600.", [("White text on it", "#FFFFFF", "--nav-current over --navy", 4.5)]),
    ("nav-marker", "The 3 px marker at the start of the current menu item. A lighter violet, because violet on navy is only 2.4 to 1.", [("On navy", "--nav-marker", "--navy", 3), ("On the current menu item", "--nav-marker", "--nav-current over --navy", 3)]),
    ("surface-base", "The page behind the panels.", [("Navy text on it", "--text-primary", "--surface-base", 4.5), ("Secondary text on it", "--text-secondary", "--surface-base", 4.5)]),
    ("surface-raised", "Panels, lists, records and the model.", [("Navy text on it", "--text-primary", "--surface-raised", 4.5)]),
    ("text-primary", "Headings, values and body text.", [("On white", "--text-primary", "--surface-raised", 4.5)]),
    ("text-secondary", "Quieter text: labels, times and notes.", [("On white", "--text-secondary", "--surface-raised", 4.5), ("On the page", "--text-secondary", "--surface-base", 4.5), ("On the selection surface", "--text-secondary", "--selection-surface", 4.5)]),
    ("border-subtle", "Hairlines between rows and round panels. Decoration only: nothing depends on seeing them.", [("On white", "--border-subtle", "--surface-raised", None)]),
    ("border-strong", "The edges of controls: buttons, fields and switches.", [("On white", "--border-strong", "--surface-raised", None)]),
    ("hover-surface", "A row or a side of a switch under the pointer. Neutral, so that pale violet keeps meaning selected.", [("Navy text on it", "--text-primary", "--hover-surface", 4.5)]),
    ("status-attention", "Amber: stock that still needs checking. Its shapes are amber, its words a darker amber ink.", [("The shape on white", "--status-attention", "--surface-raised", 3), ("The shape on the selection surface", "--status-attention", "--selection-surface", 3), ("Its words on white", "--amber-ink", "--surface-raised", 4.5), ("Its words on the selection surface", "--amber-ink", "--selection-surface", 4.5)]),
    ("status-verified", "Green: matches now, verified, steady.", [("On white", "--status-verified", "--surface-raised", 4.5), ("On the selection surface", "--status-verified", "--selection-surface", 4.5)]),
    ("status-unknown", "Grey pattern: not known. The hatching and the word carry it; its words use the secondary text colour.", [("The hatched shape on white", "--status-unknown", "--surface-raised", 3), ("The hatched shape on the selection surface", "--status-unknown", "--selection-surface", 3), ("Its words on the selection surface", "--text-secondary", "--selection-surface", 4.5)]),
    ("status-over-limit", "Red: past a limit, no signal, still there.", [("On white", "--status-over-limit", "--surface-raised", 4.5), ("On the selection surface", "--status-over-limit", "--selection-surface", 4.5)]),
    ("time-running", "Calm blue: the running time on the shift plan, its line and the pill with the hour, and the tick a robot is scanning now. It comes from the family of the running shift's band. Only the clock is this blue: never a link, a selection or the focus ring.", [("White text on it, the hour in its pill", "#FFFFFF", "--time-running", 4.5), ("On white", "--time-running", "--surface-raised", 3), ("On the running shift", "--time-running", "#F3F7FE", 3), ("On the running shift's band", "--time-running", "#E6F0FD", 3)]),
    ("text-finished", "Quiet ink: the titles of work in a shift that is over, on the canvas grey. Quieter than the navy and still text, so never for work still to do.", [("On the canvas grey", "--text-finished", "--surface-base", 4.5), ("On white", "--text-finished", "--surface-raised", 4.5)]),
]
missing_roles = [r[0] for r in ROLES if r[0] not in props]
if missing_roles:
    sys.exit(f"FAILED: these roles are not defined in the styles: {missing_roles}")
roles = [{"name": n, "alias": alias(n), "value": hexa("--" + n), "meaning": d,
          "checks": [{"label": l, "ratio": ratio(f, b), "least": m} for l, f, b, m in checks]} for n, d, checks in ROLES]

PALETTE = [("navy", "Text, headings and the menu"), ("navy-2", "Fields in the menu"), ("violet", "The main action, selection edges and outlines"),
           ("violet-2", "Violet text; the main action under the pointer"), ("violet-soft", "The selection surface"), ("canvas", "The page behind the panels"),
           ("paper", "Panels, lists and records"), ("line", "Hairlines"), ("line-2", "The edges of controls"), ("muted", "Secondary text"),
           ("amber", "The shapes of the attention status"), ("amber-ink", "The words of the attention status"), ("amber-soft", "Attention banners"),
           ("amber-line", "Their edge"), ("ok", "Matches now, verified"), ("ok-soft", "Verified banners"), ("ok-line", "Their edge"),
           ("unk", "The not-known pattern"), ("red", "Past a limit, no signal"), ("red-soft", "Red banners")]
palette = [{"name": n, "value": hexa("--" + n), "use": u, "onWhite": ratio("--" + n, "--paper"), "onPage": ratio("--" + n, "--canvas"),
            "onNavy": ratio("--" + n, "--navy")} for n, u in PALETTE]


# The spacing and corner counts describe the desktop and phone styles. Tablet mode (tablet.css, where every selector
# starts with .tab) is left out, so that its touch sizes do not move the scale the library shows.
style_base = head[head.index("<style>") + len("<style>"):head.index("</style>")].replace("__INTER__", font).replace(
    "__SITECSS__", "\n".join((src / f).read_text(encoding="utf-8") for f in CSS if f != "tablet.css"))


def usage(prop_re, top):
    c = Counter()
    for m in re.finditer(r"(?<![\w-])(" + prop_re + r")\s*:\s*([^;}]+)", re.sub(r"/\*.*?\*/", "", style_base, flags=re.S)):
        for v in m.group(2).split():
            if re.fullmatch(r"[\d.]+(rem|px)", v) and float(re.sub("[a-z]", "", v)) > 0:
                c[v] += 1
    px = lambda v: float(v[:-3]) * 16 if v.endswith("rem") else float(v[:-2])
    return sorted([{"v": v, "px": round(px(v), 2), "n": n} for v, n in c.most_common(top)], key=lambda x: x["px"])


scale = {"space": usage(r"padding(?:-\w+)?|margin(?:-\w+)?|gap|row-gap|column-gap", 12), "radius": usage(r"border-radius", 8)}

js = script
esc_src = re.search(r"^const esc=.*$", js, re.M).group(0)
cmp_src = re.search(r"^function evCmp\(rows\).*$", js, re.M).group(0)
lib = (src / "library.html").read_text(encoding="utf-8")
for k, v in (("__STYLE__", style), ("__STATES__", forced(style)), ("__ROLES__", json.dumps(roles)), ("__PALETTE__", json.dumps(palette)),
             ("__SCALE__", json.dumps(scale)), ("__FACE__", (src / "library_face.html").read_text(encoding="utf-8")),
             ("__CMP__", esc_src + "\n" + cmp_src)):
    if lib.count(k) != 1:
        sys.exit(f"src/library.html must contain {k} exactly once")
    lib = lib.replace(k, v)
lout = root / "dist" / "design-library.html"
lout.write_text(lib, encoding="utf-8")
tokens = {"$description": "Shift brief concept: the roles of its small design system, with the values the page uses. Built by build.py from the page's own styles."}
for r in roles:
    tokens[r["name"]] = {"$value": r["value"], "$type": "color", "$description": r["meaning"] + (f" Alias of --{r['alias']} in the page." if r["alias"] else "")}
(root / "dist" / "tokens.json").write_text(json.dumps(tokens, indent=2) + "\n", encoding="utf-8")
print(f"built {lout.relative_to(root)}  ({len(lib.encode('utf-8')):,} bytes) and dist/tokens.json ({len(roles)} roles)")
banned = [w for w in BANNED if w in lib or w in json.dumps(tokens)]
if banned:
    sys.exit(f"FAILED: the library contains {banned}. Remove them and build again.")
if "design-library" in page:
    sys.exit("FAILED: the page links to the library. It must not.")
