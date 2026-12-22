import os
import json
import re
import fitz
from collections import Counter

def is_visible(page, bbox):
    rect = fitz.Rect(bbox)
    if rect.is_empty or rect.width <= 0 or rect.height <= 0:
        return False
    pix = page.get_pixmap(clip=rect, colorspace=fitz.csGRAY)
    if not pix.samples:
        return False
    return (max(pix.samples) - min(pix.samples)) > 15

def group_words_to_lines(words, y_tol=4.0):
    sorted_w = sorted(words, key=lambda w: (w[1], w[0]))
    lines = []
    for w in sorted_w:
        y0 = w[1]
        placed = False
        for line in lines:
            if abs(line["y0"] - y0) <= y_tol:
                line["words"].append(w)
                placed = True
                break
        if not placed:
            lines.append({"y0": y0, "words": [w]})
    for line in lines:
        line["words"].sort(key=lambda w: w[0])
    return lines

def parse_line(line_words, order_ids, order_skus):
    w_id = w_sku = w_qty = None
    for w in line_words:
        t = w[4].strip()
        if not w_id and (t in order_ids or re.match(r"^L\d+$", t, re.IGNORECASE)):
            w_id = w
        elif not w_sku and (t in order_skus or re.match(r"^SKU\d+$", t, re.IGNORECASE)):
            w_sku = w
    for w in line_words:
        t = w[4].strip()
        if w != w_id and w != w_sku and t.isdigit():
            w_qty = w
            break
    return (w_id, w_sku, w_qty) if (w_id and w_sku and w_qty) else None

def read_page(page, number, items):
    page.get_pixmap(matrix=fitz.Matrix(1.4, 1.4)).save(f"page-{number}.png")
    ids = {item["id"] for item in items}
    skus = {item["sku"] for item in items}
    rows = []
    invisible = malformed = False
    for line in group_words_to_lines(page.get_text("words")):
        words = line["words"]
        parsed = parse_line(words, ids, skus)
        if not parsed:
            malformed |= any(w[4] in ids or w[4] in skus for w in words)
            continue
        invisible |= any(not is_visible(page, w[:4]) for w in parsed)
        line_id, sku, qty = [w[4].strip() for w in parsed]
        bbox = [round(fn(w[i] for w in words), 2)
                for i, fn in enumerate((min, min, max, max))]
        rows.append(dict(id=line_id, sku=sku, qty=int(qty), page=number, bbox=bbox))
    return rows, invisible, malformed


def compare(items, rows):
    expected = {item["id"]: item for item in items}
    seen = [row["id"] for row in rows]
    counts = Counter(seen)
    wrong = [r["id"] for r in rows if r["id"] in expected and
             any(r[key] != expected[r["id"]][key] for key in ("qty", "sku"))]
    return dict(missing=[key for key in expected if key not in counts],
                duplicates=[key for key, count in counts.items() if count > 1],
                unexpected=[key for key in counts if key not in expected],
                orderChanged=seen != list(expected) or len(expected) != len(items),
                wrong=wrong)


def verify(items, doc):
    rows = []
    flags = dict(invisible=False, emptyPages=False, malformed=False)
    for number, page in enumerate(doc, 1):
        batch, invisible, malformed = read_page(page, number, items)
        flags["invisible"] |= invisible
        flags["emptyPages"] |= not batch
        flags["malformed"] |= malformed
        rows.extend(batch)
    flags.update(compare(items, rows))
    return {**flags, "pass": bool(items and len(doc) and not any(flags.values())),
            "pages": len(doc), "rows": rows, "expected": len(items), "found": len(rows),
            "artifacts": sorted(f for f in os.listdir() if os.path.isfile(f))}


if __name__ == "__main__":
    with open("order.json", encoding="utf-8") as source, fitz.open("print.pdf") as doc:
        print(json.dumps(verify(json.load(source), doc)))
