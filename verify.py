import os
import json
import re
import fitz


def is_visible(page, bbox):
    rect = fitz.Rect(bbox)
    if rect.is_empty or rect.width <= 0 or rect.height <= 0:
        return False
    pix = page.get_pixmap(clip=rect, colorspace=fitz.csGRAY)
    samples = pix.samples
    if not samples:
        return False
    return (max(samples) - min(samples)) > 15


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
    w_id = None
    w_sku = None
    w_qty = None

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

    if w_id and w_sku and w_qty:
        return w_id, w_sku, w_qty
    return None


def main():
    target_dir = os.getcwd()
    pdf_path = os.path.join(target_dir, "print.pdf")
    order_path = os.path.join(target_dir, "order.json")

    order_items = []
    if os.path.exists(order_path):
        with open(order_path, "r", encoding="utf-8") as f:
            order_items = json.load(f)

    expected_count = len(order_items)
    order_ids = [item.get("id") for item in order_items if item.get("id")]
    order_skus = {item.get("sku") for item in order_items if item.get("sku")}
    order_map = {item["id"]: item for item in order_items if "id" in item}

    pages_count = 0
    empty_pages = False
    recovered_rows = []
    invisible_found = False

    if os.path.exists(pdf_path):
        doc = fitz.open(pdf_path)
        pages_count = len(doc)
        for idx, page in enumerate(doc):
            p_num = idx + 1
            mat = fitz.Matrix(1.4, 1.4)
            pix = page.get_pixmap(matrix=mat)
            pix.save(os.path.join(target_dir, f"page-{p_num}.png"))

            words = page.get_text("words")
            if not words:
                empty_pages = True
                continue

            lines = group_words_to_lines(words)
            for line in lines:
                l_words = line["words"]
                parsed = parse_line(l_words, set(order_ids), order_skus)
                if parsed:
                    w_id, w_sku, w_qty = parsed
                    v_id = is_visible(page, w_id[:4])
                    v_sku = is_visible(page, w_sku[:4])
                    v_qty = is_visible(page, w_qty[:4])
                    if not (v_id and v_sku and v_qty):
                        invisible_found = True

                    x0 = min(w[0] for w in l_words)
                    y0 = min(w[1] for w in l_words)
                    x1 = max(w[2] for w in l_words)
                    y1 = max(w[3] for w in l_words)
                    bbox = [round(x0, 2), round(y0, 2), round(x1, 2), round(y1, 2)]

                    row_dict = {
                        "id": w_id[4].strip(),
                        "sku": w_sku[4].strip(),
                        "qty": int(w_qty[4].strip()),
                        "page": p_num,
                        "bbox": bbox,
                    }
                    recovered_rows.append(row_dict)

    found_count = len(recovered_rows)
    seen_ids = []
    duplicates = []
    wrong = []
    unexpected = []

    for r in recovered_rows:
        rid = r["id"]
        if rid in seen_ids:
            if rid not in duplicates:
                duplicates.append(rid)
        else:
            seen_ids.append(rid)

        if rid not in order_map:
            if rid not in unexpected:
                unexpected.append(rid)
        else:
            exp = order_map[rid]
            if int(r["qty"]) != int(exp.get("qty", 0)) or r["sku"] != exp.get("sku"):
                if rid not in wrong:
                    wrong.append(rid)

    missing = [oid for oid in order_ids if oid not in seen_ids]
    order_changed = (seen_ids != order_ids)

    pass_result = (
        pages_count > 0
        and not empty_pages
        and len(missing) == 0
        and len(duplicates) == 0
        and len(wrong) == 0
        and len(unexpected) == 0
        and not invisible_found
        and not order_changed
    )

    artifacts = []
    if os.path.exists(target_dir):
        artifacts = sorted([
            f for f in os.listdir(target_dir)
            if os.path.isfile(os.path.join(target_dir, f))
        ])

    clean_rows = []
    for r in recovered_rows:
        clean_rows.append({
            "id": r["id"],
            "sku": r["sku"],
            "qty": r["qty"],
            "page": r["page"],
            "bbox": r["bbox"],
        })

    out = {
        "expected": expected_count,
        "found": found_count,
        "missing": missing,
        "duplicates": duplicates,
        "wrong": wrong,
        "pass": pass_result,
        "pages": pages_count,
        "artifacts": artifacts,
        "rows": clean_rows, "unexpected": unexpected, "orderChanged": order_changed, "emptyPages": empty_pages, "invisible": invisible_found,
    }

    print(json.dumps(out, indent=2))


if __name__ == "__main__":
    main()
