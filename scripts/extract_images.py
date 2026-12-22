"""Trích ảnh chân dung tướng + sơ đồ trận từ drawing XML của file Excel Kim Hạo."""
import collections
import glob
import json
import os
import re
import sys
import zipfile
from xml.etree import ElementTree as ET

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from extract_meta import (BAND_STARTS, DATA_DIR, HEADER_RE, LABELS, SEASON_SHEETS, SET_TEAM_RE,
                          _dump_json, _load_json, _s, norm_key)

ROOT = os.path.join(DATA_DIR, '..')
NS = {
    'xdr': 'http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing',
    'a': 'http://schemas.openxmlformats.org/drawingml/2006/main',
    'r': 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
    'm': 'http://schemas.openxmlformats.org/spreadsheetml/2006/main',
    'rel': 'http://schemas.openxmlformats.org/package/2006/relationships',
}
R_EMBED = '{%s}embed' % NS['r']
R_ID = '{%s}id' % NS['r']


def _rels(z, part):
    d, f = part.rsplit('/', 1)
    name = f'{d}/_rels/{f}.rels'
    if name not in z.namelist():
        return {}
    root = ET.fromstring(z.read(name))
    out = {}
    for rel in root:
        out[rel.get('Id')] = (rel.get('Type', ''), rel.get('Target'))
    return out


def _resolve(base_dir, target):
    if target.startswith('/'):
        return target.lstrip('/')
    parts = base_dir.split('/')
    for seg in target.split('/'):
        if seg == '..':
            parts.pop()
        elif seg and seg != '.':
            parts.append(seg)
    return '/'.join(parts)


def sheet_drawing_anchors(z, sheet_name):
    """-> list[(row0, col0, 'xl/media/imageN.ext')] cho 1 sheet (chỉ drawingN.xml, bỏ vml)."""
    wb = ET.fromstring(z.read('xl/workbook.xml'))
    rid = None
    for s in wb.find('m:sheets', NS):
        if s.get('name') == sheet_name:
            rid = s.get(R_ID)
    if rid is None:
        raise KeyError(sheet_name)
    sheet_part = _resolve('xl', _rels(z, 'xl/workbook.xml')[rid][1])
    drawing = None
    for _id, (typ, tgt) in _rels(z, sheet_part).items():
        if typ.endswith('/drawing'):  # không khớp '/vmlDrawing'
            drawing = _resolve(sheet_part.rsplit('/', 1)[0], tgt)
    if drawing is None:
        return []
    drels = _rels(z, drawing)
    root = ET.fromstring(z.read(drawing))
    out = []
    for anc in root:
        frm = anc.find('xdr:from', NS)
        blip = anc.find('.//a:blip', NS)
        if frm is None or blip is None:
            continue
        tgt = drels.get(blip.get(R_EMBED))
        if not tgt:
            continue
        out.append((int(frm.find('xdr:row', NS).text), int(frm.find('xdr:col', NS).text),
                    _resolve(drawing.rsplit('/', 1)[0], tgt[1])))
    return out


def general_cells(ws):
    """Ô tên tướng của mọi đội: {(row0, col0): tên}. Dùng cùng bố cục parse_season_sheet."""
    rows = [list(r) for r in ws.iter_rows(values_only=True)]

    def cell(r, c):
        return rows[r][c] if r < len(rows) and c < len(rows[r]) else None

    out = {}
    for r in range(len(rows)):
        for c0 in BAND_STARTS:
            if not (HEADER_RE.match(_s(cell(r, c0))) or SET_TEAM_RE.match(_s(cell(r, c0)))):
                continue
            rr = r + 1
            while rr < len(rows):
                lab = _s(cell(rr, c0))
                if HEADER_RE.match(lab) or SET_TEAM_RE.match(lab) or any(
                        HEADER_RE.match(_s(cell(rr, b))) for b in BAND_STARTS):
                    break
                if LABELS.get(lab.lower()) == 'generals':
                    for i in (1, 2, 3):
                        lines = [x.strip() for x in _s(cell(rr, c0 + i)).split('\n') if x.strip()]
                        if lines:
                            out[(rr, c0 + i)] = lines[0]
                    break
                rr += 1
    return out


def map_images(wb, z, sheet_name):
    """{tên tướng: Counter(media)} cho 1 sheet."""
    cells = general_cells(wb[sheet_name])
    res = collections.defaultdict(collections.Counter)
    for r, c, media in sheet_drawing_anchors(z, sheet_name):
        # ảnh nằm ở hàng 'Thẻ tướng' ngay trên hàng 'Võ tướng' -> tướng ở (r+1, c)
        if (r + 1, c) in cells:
            res[cells[(r + 1, c)]][media] += 1
    return res


def pick_canonical(counter):
    """Media nhiều nhất; hoà -> tên file nhỏ nhất (ổn định)."""
    return sorted(counter.items(), key=lambda kv: (-kv[1], kv[0]))[0][0]


def collect(wb, z):
    """-> (by_general_id: {gid: Counter(media)}, media_to_generals: {media: set(gid)}),
    dựa trên tên→id của data/generals.json."""
    gkey = {norm_key(g['nameVi']): g['id'] for g in _load_json('generals')}
    by_gid = collections.defaultdict(collections.Counter)
    for sheet in SEASON_SHEETS.values():
        for name, cnt in map_images(wb, z, sheet).items():
            gid = gkey.get(norm_key(name))
            if gid:
                by_gid[gid].update(cnt)
    return by_gid


def _base(gid):
    return gid[:-len('-truyen')] if gid.endswith('-truyen') else gid


def extract(xlsx_path, out_root=None):
    import openpyxl
    out_root = out_root or os.path.join(ROOT, 'public')
    wb = openpyxl.load_workbook(xlsx_path, data_only=True)
    z = zipfile.ZipFile(xlsx_path)
    by_gid = collect(wb, z)
    media_gens = collections.defaultdict(set)
    for gid, cnt in by_gid.items():
        for m in cnt:
            media_gens[m].add(gid)
    gens = _load_json('generals')
    imap = {}
    chosen = {}
    variants = {}  # tướng "(Truyện)" dùng chung ảnh với tướng gốc (Excel đặt cùng ảnh)
    for g in gens:
        cnt = by_gid.get(g['id'])
        if not cnt:
            continue
        # loại media dùng chung giữa các tướng KHÁC NHAU (icon/trang trí);
        # cặp gốc/(Truyện) là cùng một nhân vật nên không tính
        own = collections.Counter({m: n for m, n in cnt.items()
                                   if len({_base(x) for x in media_gens[m]}) == 1})
        if not own:
            continue
        media = pick_canonical(own)
        ext = os.path.splitext(media)[1].lower()
        if g['id'].endswith('-truyen'):
            variants[g['id']] = (media, _base(g['id']))
            continue
        chosen[g['id']] = (media, f"img/generals/{g['id']}{ext}")
    for vid, (media, base) in variants.items():
        if base in chosen and chosen[base][0] == media:
            chosen[vid] = chosen[base]
    gdir = os.path.join(out_root, 'img', 'generals')
    os.makedirs(gdir, exist_ok=True)
    files = {rel: media for media, rel in chosen.values()}
    for f in os.listdir(gdir):  # xoá ảnh không còn được chọn / đổi đuôi
        if f'img/generals/{f}' not in files:
            os.remove(os.path.join(gdir, f))
    for rel, media in files.items():
        data = z.read(media)
        p = os.path.join(out_root, rel)
        if not (os.path.exists(p) and open(p, 'rb').read() == data):
            with open(p, 'wb') as f:
                f.write(data)
    for gid, (media, rel) in chosen.items():
        if not gid.endswith('-truyen'):
            imap[os.path.basename(media)] = {'kind': 'general', 'target': gid, 'out': rel}
    for g in gens:
        g['image'] = chosen[g['id']][1] if g['id'] in chosen else None
    _dump_json('generals', gens)
    _dump_json('image-map', imap)
    return chosen, by_gid, media_gens


if __name__ == '__main__':
    paths = [p for p in glob.glob(os.path.join(ROOT, 'docs', '*.xlsx')) if 'KIM' in p]
    ch, _, _ = extract(sys.argv[1] if len(sys.argv) > 1 else paths[0])
    print(f'{len(ch)} ảnh tướng')
