"""
Builds the CV as a PDF from Prismic, for checking changes before they go live.

    python -m cv build                   # the published content
    python -m cv build --ref <ref>       # a release: needs PRISMIC_ACCESS_TOKEN
    python -m cv build --data cv.json    # content from a file
    python -m cv build --dump cv.json    # also save the content it used

Run it from the api/ folder. It fails if the CV is longer than three pages.
"""

from __future__ import annotations

import argparse
import json
import os
import sys

from cv.content import build_cv, fetch_documents, master_ref
from cv.render import MAX_PAGES, render


def main() -> int:
    parser = argparse.ArgumentParser(prog="python -m cv")
    commands = parser.add_subparsers(dest="command", required=True)
    build = commands.add_parser("build", help="write the CV as a PDF")
    build.add_argument("--out", default="cv.pdf", help="where to write the PDF (default: cv.pdf)")
    build.add_argument("--ref", help="a Prismic ref, such as a release's; default: the published content")
    build.add_argument("--data", help="read the content from this JSON file instead of Prismic")
    build.add_argument("--dump", help="save the content as JSON to this file")
    args = parser.parse_args()

    if args.data:
        with open(args.data, encoding="utf-8") as file:
            cv = json.load(file)
    else:
        documents = fetch_documents(args.ref or master_ref(), os.getenv("PRISMIC_ACCESS_TOKEN"))
        cv = build_cv(documents)

    if args.dump:
        with open(args.dump, "w", encoding="utf-8") as file:
            json.dump(cv, file, ensure_ascii=False, indent=2)

    pdf, pages = render(cv)
    with open(args.out, "wb") as file:
        file.write(pdf)

    print(f"Wrote {args.out}: {pages} page{'s' if pages != 1 else ''}.")
    if pages > MAX_PAGES:
        print(f"The CV is longer than {MAX_PAGES} pages. Shorten it before publishing.", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
