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
