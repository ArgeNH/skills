"""Print only the logic of React screens (.jsx, .tsx): state, handlers and requests, plus the
markup lines that hold a handler or a condition. Usage: python3 logic.py FILE...
shortcut: finds the markup by two-space indentation; files formatted otherwise print whole."""
import re
import sys

MARKUP = re.compile(r"on[A-Z]\w+=\{(?!classes)|disabled|open=|href=|&& ?\(?$|\? ?\(?$|[<]\w*(Modal|Dialog)")
START = re.compile(r"(export |const \w+ = (memo\()?\(|(async )?function )")

for path in sys.argv[1:]:
    with open(path, encoding="utf-8") as f:
        lines = f.read().split("\n")
    print("#### " + path)
    start = next((i for i, l in enumerate(lines) if START.match(l) and "makeStyles" not in l), 0)
    in_markup = False
    for number, line in enumerate(lines[start:], start + 1):
        if re.match(r"  return (\(|<)", line):
            in_markup = True
        elif line[:1] in ("}", ")"):
            in_markup = False
        elif line.strip() and (not in_markup or MARKUP.search(line)):
            print(number, re.sub(r"^( +)", lambda m: " " * (len(m[1]) // 2), line)[:200])
