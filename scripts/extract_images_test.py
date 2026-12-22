import collections, glob, json, os, sys, zipfile
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import openpyxl
from extract_meta import DATA_DIR, SEASON_SHEETS
from extract_images import general_cells, map_images, sheet_drawing_anchors

ROOT = os.path.join(DATA_DIR, '..')
path = [p for p in glob.glob(os.path.join(ROOT, 'docs', '*.xlsx')) if 'KIM' in p][0]
wb = openpyxl.load_workbook(path, data_only=True)
z = zipfile.ZipFile(path)
S1 = SEASON_SHEETS[1]

# anchors: chỉ drawingN.xml, số lượng đúng
counts = {s: len(sheet_drawing_anchors(z, n)) for s, n in SEASON_SHEETS.items()}
assert counts == {1: 129, 2: 327, 3: 276}, counts

# ảnh nằm ở hàng "Thẻ tướng" ngay trên hàng "Võ tướng": mỗi ô tướng team-01 có >=1 ảnh
cells = general_cells(wb[S1])
anchors = sheet_drawing_anchors(z, S1)
at = collections.defaultdict(list)
for r, c, m in anchors:
    at[(r + 1, c)].append(m)
for c in (1, 2, 3):
    assert at[(5, c)], (5, c)
assert [cells[(5, c)] for c in (1, 2, 3)] == ['Tào Tháo', 'Tuân Úc', 'Chu Du']
assert all(a in {(r + 1, c) for r, c, _ in anchors} for a in cells)  # mọi ô tướng đều có ảnh

m = map_images(wb, z, S1)
assert m['Chu Du'], m.keys()
assert sum(m['Chu Du'].values()) >= 2  # cùng ảnh lặp qua nhiều đội

# sau khi chạy CLI
gens = json.load(open(os.path.join(DATA_DIR, 'generals.json'), encoding='utf-8'))
byid = {g['id']: g for g in gens}
gdir = os.path.join(ROOT, 'public', 'img', 'generals')
files = os.listdir(gdir)
assert 0 < len(files) <= 60, len(files)  # de-dup, không phải 1 file/anchor
for gid in ('gia-cat-luong', 'chu-du', 'ma-sieu', 'tao-thao', 'ton-quyen', 'trieu-van'):
    img = byid[gid]['image']
    assert img and img.startswith(f'img/generals/{gid}.'), (gid, img)
    p = os.path.join(ROOT, 'public', img)
    assert os.path.getsize(p) > 0, p
# tướng không có anchor -> null, không mượn ảnh khác
with_anchor = set()
for n in SEASON_SHEETS.values():
    with_anchor |= set(map_images(wb, z, n))
assert 'Trương Cáp' not in with_anchor and byid['truong-cap']['image'] is None
used = [g['image'] for g in gens if g['image']]
assert all(os.path.exists(os.path.join(ROOT, 'public', i)) for i in used)
# mỗi file ảnh khác nhau thuộc đúng 1 tướng gốc (không dùng chung)
owners = collections.defaultdict(set)
for g in gens:
    if g['image']:
        owners[g['image']].add(g['id'].replace('-truyen', ''))
assert all(len(v) == 1 for v in owners.values()), owners
assert set(files) == {os.path.basename(i) for i in used}
# image-map khớp
imap = json.load(open(os.path.join(DATA_DIR, 'image-map.json'), encoding='utf-8'))
assert all(v['kind'] == 'general' and byid[v['target']]['image'] == v['out'] for v in imap.values())
print(f'OK extract_images: {len(files)} file ảnh tướng, {sum(1 for g in gens if g["image"])} tướng có ảnh, '
      f'{sum(1 for g in gens if not g["image"])} null')
