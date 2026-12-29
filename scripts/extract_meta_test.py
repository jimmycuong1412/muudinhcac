import glob, os, sys
sys.path.insert(0, os.path.dirname(__file__))
import openpyxl
from extract_meta import parse_season_sheet, parse_team_sets

path = glob.glob(os.path.join(os.path.dirname(__file__), '..', 'docs', '*.xlsx'))
path = [p for p in path if 'KIM' in p][0]
wb = openpyxl.load_workbook(path, data_only=True)
teams = parse_season_sheet(wb['S1 • Đội hình'])
assert len(teams) == 28, len(teams)
assert [t['index'] for t in teams] == list(range(1, 29)), [t['index'] for t in teams]
t = teams[0]
assert t['nameVi'] == 'Chu Du Bạo Pháp', t['nameVi']
assert t['tier'] == 'T0'
assert t['formation']['primaryVi'] == 'Hình Quạt', t['formation']
assert [m['generalNameVi'] for m in t['members']] == ['Tào Tháo', 'Tuân Úc', 'Chu Du']
assert all(len(x['members']) == 3 for x in teams)
assert t['members'][0]['tactic1']['primaryVi'] == 'Né Tránh Nhuệ Khí'
assert t['members'][2]['tactic1']['primaryVi'] == 'Hiền Tài Phò Tá'
assert t['members'][2]['tactic1']['alternatesVi'] == ['Trù Hoạch']
assert t['members'][0]['statPlan'] == 'Toàn Trí'
assert t['members'][2]['statPlan'] == 'Toàn Trí, Trí 1'
print('OK extract_meta S1: 28 teams, team 01 verified')

s2 = parse_season_sheet(wb['S2 • Đội hình'], season=2)
assert len(s2) == 44, len(s2)
s3 = parse_season_sheet(wb['S3 • Đội hình'], season=3)
assert len(s3) == 45, len(s3)
t40 = [t for t in s3 if t['index'] == 40]
assert t40 and t40[0]['nameVi'] == 'Giả Hủ Thái Úy' and t40[0]['tier'] == 'Chưa xếp hạng', t40
# Dòng 2 của ô tên: đội thuộc bộ mấy đội cùng tồn tại.
assert [t.get('variantTag') for t in s2 if t['nameVi'] == 'Kỵ Thảo Nguyên'] == [None, 'Thảo Nguyên Mã • 4 đội cùng tồn tại']
assert [sum('variantTag' in t for t in s) for s in (teams, s2, s3)] == [0, 12, 10]
print('OK extract_meta S2=44, S3=45, S3#40 verified')

# --- Task 3: S2/S3 extras + team sets ---
s2t = s2[0]
assert s2t['nameVi'] == 'Kỵ Thảo Nguyên' and s2t['tier'] == 'T0'
m0 = s2t['members'][0]
assert m0['troopTypeVi'] == 'Trọng Thuẫn', m0
assert isinstance(m0['thaoLuoc'], list) and '《Binh Giáo》' in m0['thaoLuoc'], m0
assert m0['traitVi'].startswith('Vững Như Núi'), m0
assert 'Đội mạnh nhất đầu mùa' in s2t['note'], s2t.get('note')
assert s2[2]['members'][0]['thaoLuoc'] == ['Tàng Thư Các*'], s2[2]['members'][0]
assert all('troopTypeVi' not in mm and 'thaoLuoc' not in mm for tt in teams for mm in tt['members'])
assert all('note' not in tt for tt in teams)
assert s3[0]['members'][0]['uuTienVi'] == 'Võ / Tiên công', s3[0]['members'][0]
assert len(teams) == 28 and len(s2) == 44 and len(s3) == 45

sets1 = parse_team_sets(wb['S1 • Đội hình'], 1)
assert [x['nameVi'] for x in sets1] == ['Lữ Bố', 'Cổ điển', 'Huyền Lương'], [x['nameVi'] for x in sets1]
assert all(len(x['teams']) == 5 for x in sets1)
t0 = sets1[0]['teams'][0]
assert t0['nameVi'] == 'Đội 1' and t0['formationVi'] == 'Hình Quạt', t0
assert [m['generalNameVi'] for m in t0['members']] == ['Lưu Bị', 'Trương Phi', 'Hoàng Trung']
assert t0['members'][0]['tactic1Vi'] == 'Né Tránh Nhuệ Khí'
assert [t['nameVi'] for t in sets1[0]['teams']] == [f'Đội {i}' for i in range(1, 6)]
assert sets1[0]['teams'][4]['members'][0]['generalNameVi'] == 'Hạ Hầu Đôn'
sets2 = parse_team_sets(wb['S2 • Đội hình'], 2)
assert len(sets2) == 6 and all(len(x['teams']) == 5 for x in sets2), len(sets2)
sets3 = parse_team_sets(wb['S3 • Đội hình'], 3)
assert len(sets3) == 2 and all(len(x['teams']) == 5 for x in sets3), len(sets3)
print('OK Task3: extras verified; sets S1=3 S2=6 S3=2, 5 teams each')

# --- Task 4: reconcile + sinh JSON ---
import json
from extract_meta import (build_all, slug, norm_key, SEASON_SHEETS, DATA_DIR,
                          is_stub_general, is_stub_tactic)

assert slug('Tôn Kiên (Truyện)') == 'ton-kien-truyen'
assert slug('Đổng Trác (Truyện)') == 'dong-trac-truyen'
assert norm_key('Gia Cát  Lượng') == norm_key('gia cát lượng')

_load = lambda n: json.load(open(os.path.join(DATA_DIR, n + '.json'), encoding='utf-8'))
_gen = [g for g in _load('generals') if not is_stub_general(g)]
_tac = [t for t in _load('tactics') if not is_stub_tactic(t)]
_frm = _load('formations')
_orig_ids = [g['id'] for g in _gen]
assert len(_orig_ids) == 59, len(_orig_ids)
res = build_all(wb, _gen, _tac, _frm)

mt, ms, rep = res['metaTeams'], res['metaTeamSets'], res['report']
assert len(mt) == 28 + 44 + 45 == 117, len(mt)
assert len(ms) == 3 + 6 + 2 == 11, len(ms)
assert mt[0]['members'][2]['generalId'] == 'chu-du'
assert any(m['generalId'] == 'gia-cat-luong' for t in mt for m in t['members'])
miss = {g['nameVi']: g['stubId'] for g in rep['generalsMissing']}
assert len(miss) == 13, miss
assert miss['Tôn Kiên (Truyện)'] == 'ton-kien-truyen'
assert miss['Đổng Trác (Truyện)'] == 'dong-trac-truyen'
assert 'Gia Cát Lượng' not in miss
assert len(res['generals']) == 59 + 13
assert [g['id'] for g in res['generals'][:59]] == _orig_ids
assert res['generals'][59:] and all(g['needsReview'] for g in res['generals'][59:])
stub_ids = set(miss.values())
for t in mt:
    has_stub = any(m['generalId'] in stub_ids or m['generalId'] is None for m in t['members'])
    if has_stub:
        assert t['needsReview'], t['id']
        assert t['id'] in rep['teamsNeedingReview']
assert any(t['needsReview'] for t in mt)
# "A > B > C" và xuống dòng trong một ô là nhiều chiến pháp thay nhau, không phải một
assert not [x['nameVi'] for x in res['tactics'] if '>' in x['nameVi'] or '\n' in x['nameVi']]
_ma = next(t for t in mt if t['id'] == '3-thai-vien-ma-1')['members'][0]['tactic2']
assert [_ma['primaryId']] + _ma['alternateIds'] == ['cang-thang-cang-manh', 'khong-the-ngan-chan', 'the-che-tre'], _ma
_tu = next(t for t in mt if t['id'] == '2-tu-hoang-du-2')['members'][2]['tactic1']
assert [_tu['primaryVi']] + _tu['alternatesVi'] == ['Đúc Giáp Hạ Khiên', 'Né Tránh Nhuệ Khí'], _tu
assert all(x['nameVi'] == x['nameVi'].strip() for x in res['tactics'])
assert len(rep['tacticsMissing']) > 0
assert all(f['mappedId'] is None or f['mappedId'] in {x['id'] for x in res['formations']}
           for f in rep['formationsSeen'])
assert len(res['formations']) == len(_frm)  # không thêm stub trận pháp
# idempotent: chạy lại trên dữ liệu đã gồm stub cho kết quả y hệt
res2 = build_all(wb, [g for g in res['generals'] if not is_stub_general(g)],
                 [t for t in res['tactics'] if not is_stub_tactic(t)], _frm)
assert json.dumps(res2, ensure_ascii=False, sort_keys=True) == \
    json.dumps(res, ensure_ascii=False, sort_keys=True)
# file trên đĩa (sau khi chạy CLI)
_disk_ids = [g['id'] for g in _load('generals')]
assert _disk_ids[:59] == _orig_ids and set(stub_ids) <= set(_disk_ids)
assert len(_load('meta-teams')) == 117 and len(_load('meta-team-sets')) == 11
_r = _load('reconcile-report')
assert len(_r['generalsMissing']) == 13 and len(_r['tacticsMissing']) > 0
print(f"OK Task4: 117 teams, 11 sets, 13 general stubs, {len(rep['tacticsMissing'])} tactic stubs, "
      f"{len(rep['teamsNeedingReview'])} teams need review")
