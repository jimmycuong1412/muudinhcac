#!/usr/bin/env python3
"""Trích các sheet "Khai hoang • …" trong file cẩm nang Excel ra
data/khai-hoang.json và ảnh tướng public/img/khai-hoang/*.

Chạy từ thư mục team-builder:  python scripts/extract_khai_hoang.py
Các link nội bộ Google Sheets trong file được bỏ qua (không đưa lên web).
"""
import glob
import json
import re
import unicodedata
from pathlib import Path

import openpyxl

ROOT = Path(__file__).resolve().parent.parent
OUT_JSON = ROOT / "data" / "khai-hoang.json"
OUT_IMG = ROOT / "public" / "img" / "khai-hoang"


def text(value):
    """Ô → chuỗi gọn; số nguyên kiểu 17.0 → '17'; ô trống → ''."""
    if value is None:
        return ""
    if isinstance(value, float) and value.is_integer():
        value = int(value)
    return str(value).strip()


def thousands(value):
    """89000.0 → '89.000' (cách viết số của file gốc)."""
    if isinstance(value, (int, float)):
        return f"{int(value):,}".replace(",", ".")
    return text(value)


def slug(name):
    s = unicodedata.normalize("NFD", name.replace("Đ", "D").replace("đ", "d"))
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")


def checklist(ws, sheet_id, label, has_priority):
    steps = []
    for row in range(6, ws.max_row + 1):
        if not isinstance(ws[f"A{row}"].value, (int, float)):
            continue
        steps.append(
            {
                "no": int(ws[f"A{row}"].value),
                "phase": text(ws[f"B{row}"].value),
                "when": text(ws[f"C{row}"].value),
                "task": text(ws[f"D{row}"].value),
                "note": text(ws[f"E{row}"].value),
                "priority": text(ws[f"G{row}"].value) if has_priority else "",
            }
        )
    return {
        "id": sheet_id,
        "label": label,
        "title": re.sub(r"\s*\|\s*", " · ", text(ws["A1"].value)),
        "intro": text(ws["A3"].value),
        "steps": steps,
    }


def block(cell_value):
    """'Tiêu đề\\nNội dung' → {title, body}."""
    title, _, body = text(cell_value).partition("\n")
    return {"title": re.sub(r"\s{2,}/\s{2,}", " · ", title), "body": body.strip()}


def team_blocks(ws):
    images = {}
    for im in ws._images:
        anchor = im.anchor._from
        images[(anchor.row + 1, anchor.col + 1)] = (im.format.lower(), im._data())

    OUT_IMG.mkdir(parents=True, exist_ok=True)
    teams = []
    # (dòng tiêu đề, dòng điều kiện, dòng ảnh, dòng tên, 4 dòng chỉ số, dòng ghi chú)
    for head, cond, img_row, name_row, first, note in (
        (5, 6, 8, 7, 11, 15),
        (22, 23, 25, 24, 28, 32),
        (39, 40, 42, 41, 45, 49),
    ):
        members = []
        for col, letter in ((2, "B"), (5, "E"), (8, "H")):
            name = text(ws[f"{letter}{name_row}"].value)
            image = None
            if (img_row, col) in images:
                ext, data = images[(img_row, col)]
                ext = "jpg" if ext == "jpeg" else ext
                (OUT_IMG / f"{slug(name)}.{ext}").write_bytes(data)
                image = f"img/khai-hoang/{slug(name)}.{ext}"
            members.append(
                {
                    "name": name,
                    "image": image,
                    "tactic1": text(ws[f"{letter}{first}"].value),
                    "tactic2": text(ws[f"{letter}{first + 1}"].value),
                    "stats": text(ws[f"{letter}{first + 2}"].value),
                    "alternative": text(ws[f"{letter}{first + 3}"].value),
                }
            )
        remark = re.sub(r"^Ghi chú:\s*", "", text(ws[f"A{note}"].value))
        teams.append(
            {
                "title": re.sub(r"^\d+\s*·\s*", "", text(ws[f"A{head}"].value)),
                "when": text(ws[f"A{cond}"].value),
                "members": members,
                "note": remark[:1].upper() + remark[1:],
            }
        )
    return teams


def table(ws, title, header_row, rows, columns, formats=None):
    formats = formats or {}
    return {
        "title": title,
        "headers": [text(ws[f"{c}{header_row}"].value) for c in columns],
        "rows": [
            [formats.get(c, text)(ws[f"{c}{r}"].value) for c in columns]
            for r in rows
        ],
    }


def equipment(ws):
    """Sheet Trang bị • Cơ chế: mỗi phần một bảng, giữ nguyên chữ từng ô."""
    def rows(first, last):
        out = [[text(ws[f"{c}{r}"].value) for c in "ABCD"] for r in range(first, last + 1)]
        # Câu mời bấm chỉ có nghĩa trong file gốc.
        return [["" if v == "Bấm để mở Meta." else v for v in row] for row in out]

    return [
        {"title": "Chọn thuộc tính theo vai trò", "headers": ["Vai trò", "Tướng", "Cách dùng", "Ghi chú"], "rows": rows(3, 6)},
        {"title": "Đặc kỹ", "headers": ["Đặc kỹ", "Áp dụng", "Hiệu ứng", "Đặc kỹ cùng nhóm"], "rows": rows(7, 14)},
        {"title": "Cơ chế", "headers": ["Nhóm", "Nội dung", "Giải thích", "Ghi chú"], "rows": rows(15, 18)},
        {"title": "Diễn Võ S1 – nguyên tắc chọn đội", "headers": ["Nhóm", "Nội dung", "Cách dùng", "Ghi chú"], "rows": rows(21, 23)},
    ]


def main():
    source = glob.glob(str(ROOT / "docs" / "*.xlsx"))
    if len(source) != 1:
        raise SystemExit(f"Cần đúng 1 file .xlsx trong docs/, thấy {len(source)}")
    wb = openpyxl.load_workbook(source[0])
    sheet = lambda name: wb[f"Khai hoang • {name}"]

    over = sheet("Tổng quan")
    levels = sheet("Mốc cấp")
    notes = sheet("Chú giải")

    data = {
        "source": "Cẩm nang đội hình toàn mùa giải & kịch bản – Kim Hạo",
        "version": text(over["A3"].value),
        "overview": {
            "milestones": [
                {
                    "when": text(over[f"B{r}"].value),
                    "items": [text(over[f"D{r}"].value), text(over[f"F{r}"].value)],
                }
                for r in (7, 9, 11, 13)
            ],
            "switchTeam": [
                {"when": text(over[f"B{r}"].value), "team": text(over[f"D{r}"].value)}
                for r in range(18, 22)
            ],
            # Dòng 30 chỉ trỏ tới tab Chú giải của file gốc.
            "prepare": [text(over[f"B{r}"].value) for r in range(26, 30)],
        },
        "days": [
            checklist(sheet("Ngày 1"), "ngay-1", "Ngày 1", True),
            checklist(sheet("Ngày 2"), "ngay-2", "Ngày 2", True),
            checklist(sheet("Ngày 3–4"), "ngay-3-4", "Ngày 3–4", True),
            checklist(sheet("Đội 2"), "doi-2", "Đội 2", False),
        ],
        "teams": team_blocks(sheet("Đội hình")),
        "levelNote": text(levels["A3"].value),
        "levels": [
            table(levels, "Mốc đánh đất ngày 1", 6, range(7, 12), "ABCDEFG"),
            table(
                levels, "Phồn vinh ngày 4 theo nghề (tham khảo)", 15, range(16, 22),
                "ABCDE", {"C": thousands},
            ),
            table(
                levels, "Các mốc tiến độ theo ngày", 25, range(26, 31),
                "ABCDEFG", {"F": thousands},
            ),
        ],
        # Dòng 52 (S4) chỉ là liên kết sang lộ trình 4 ngày ở trên.
        "seasons": [block(over[f"A{r}"].value) for r in range(43, 58) if r != 52],
        "glossary": [
            {
                "cn": text(notes[f"A{r}"].value),
                "vi": text(notes[f"B{r}"].value),
                "group": text(notes[f"C{r}"].value),
                "meaning": text(notes[f"D{r}"].value),
            }
            for r in range(6, 40)
            if notes[f"A{r}"].value
        ],
        "equipment": equipment(wb["Trang bị • Cơ chế"]),
    }
    OUT_JSON.write_text(
        json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n"
    )
    print(
        "steps", [len(d["steps"]) for d in data["days"]],
        "teams", len(data["teams"]),
        "images", sum(bool(m["image"]) for t in data["teams"] for m in t["members"]),
        "seasons", len(data["seasons"]),
        "glossary", len(data["glossary"]),
        "equipment", [len(t["rows"]) for t in data["equipment"]],
    )


if __name__ == "__main__":
    main()
