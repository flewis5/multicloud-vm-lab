#!/usr/bin/env python3
"""Build index.html from the files in src/.

The lab is one self-contained HTML page so it works on GitHub Pages, from a
USB stick or as a Claude artifact. Edit the files in src/, then run:

    python3 build.py
"""
import base64
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent
SRC = ROOT / "src"
OWNER = "0772fdc835d91f42d0241575f6b45bc24ee27f8e282e19d89bc13f2af2163ebf"
HOLDER = "Pitch & Create Limited, trading as 8/24 Elite IT Services"

BOOT = (
    "try { if (window.claude && window.claude.hot && window.claude.hot.ready) "
    "window.claude.hot.ready(boot); else boot(window.claude && window.claude.hot "
    "&& window.claude.hot.data || {}); } catch (e) { boot({}); }"
)


def main() -> None:
    css = "\n".join((SRC / name).read_text(encoding="utf-8").strip() for name in ("styles.css", "xstyles.css"))
    js = "\n".join(
        (SRC / name).read_text(encoding="utf-8").strip()
        for name in ("data.js", "app.js", "sims.js", "basics.js", "xexplain.js", "xhb.js", "xtrb.js", "xcases.js", "xcases2.js", "xlab.js", "xvideos.js", "xhandbook.js", "xtrouble.js")
    )
    js += "\n// ---- start ----\n" + BOOT
    if "</script" in js.lower():
        raise SystemExit("A source file contains </script, which would end the page script early.")
    rev = base64.b64encode(f"{OWNER}|{HOLDER}".encode()).decode()
    page = (SRC / "shell.html").read_text(encoding="utf-8")
    for key, value in {
        "{{REV}}": rev,
        "{{OWNER}}": OWNER,
        "{{REF}}": OWNER[:12],
        "{{REF16}}": OWNER[:16],
        "{{CSS}}": css,
        "{{JS}}": js,
    }.items():
        page = page.replace(key, value)
    for bad in ("\u2014", "\u2013"):
        if bad in page:
            raise SystemExit("The page contains a long dash; use a colon or comma instead.")
    (ROOT / "index.html").write_text(page, encoding="utf-8")
    print(f"index.html written: {len(page.encode()) / 1024:.0f} KB")


if __name__ == "__main__":
    main()
