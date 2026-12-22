import glob, os, sys
sys.path.insert(0, os.path.dirname(__file__))
import openpyxl
from extract_meta import parse_season_sheet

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
