"""Trích xuất đội hình meta từ một sheet mùa của file Excel Kim Hạo."""
import json
import os
import re
import sys
import unicodedata

HEADER_RE = re.compile(r'^\s*(\d+)\s*\|\s*(.+?)\s*\[([^\]]+)\]')
BAND_STARTS = (0, 5, 10)  # 0-based: A, F, K

LABELS = {
    'võ tướng': 'generals', 'trận pháp': 'formation',
    'chiến pháp 1': 'tactic1', 'chiến pháp 2': 'tactic2',
    'cộng điểm': 'statPlan',
    # S2/S3 extras
    'thao lược': 'thaoLuoc', 'binh chủng': 'troop', 'đặc tính': 'trait',
    'ưu tiên': 'uuTien', 'ghi chú': 'note',
}
SET_BANNER_RE = re.compile(r'^\s*S\d[^•\n]*•\s*(.+?)\s*\|\s*Về mục lục')
SET_TEAM_RE = re.compile(r'^\s*(Đội\s*(\d+))\s*(?:\|\s*(.*))?$', re.S)



def _s(v):
    return '' if v is None else str(v).strip()


def split_choice(text):
    """'A / B' -> {'primaryVi': 'A', 'alternatesVi': ['B']}.

    Có ô ghi 'A > B > C' (theo thứ tự ưu tiên) hoặc mỗi món một dòng: cũng là các món thay nhau.
    """
    parts = [p.strip() for p in re.split(r'[/>\n]', _s(text)) if p.strip()]
    if not parts:
        return {'primaryVi': '', 'alternatesVi': []}
    return {'primaryVi': parts[0], 'alternatesVi': parts[1:]}


def parse_season_sheet(ws, season=1):
    rows = [list(r) for r in ws.iter_rows(values_only=True)]

    def cell(r, c):
        return rows[r][c] if r < len(rows) and c < len(rows[r]) else None

    teams = []
    for r in range(len(rows)):
        for c0 in BAND_STARTS:
            m = HEADER_RE.match(_s(cell(r, c0)))
            if not m:
                continue
            fields = {}
            rr = r + 1
            while rr < len(rows):
                lab = _s(cell(rr, c0))
                if HEADER_RE.match(lab) or SET_BANNER_RE.match(lab) \
                        or SET_TEAM_RE.match(lab):
                    break
                # header of another column in the same band means new band
                if any(HEADER_RE.match(_s(cell(rr, b))) for b in BAND_STARTS):
                    break
                key = LABELS.get(lab.lower())
                if key and key not in fields:
                    fields[key] = [cell(rr, c0 + i) for i in (1, 2, 3)]
                rr += 1
            gens = fields.get('generals', [None] * 3)
            members = []
            for i in range(3):
                lines = [x.strip() for x in _s(gens[i]).split('\n') if x.strip()]
                members.append({
                    'generalId': None,
                    'generalNameVi': lines[0] if lines else '',
                    'extraNamesVi': lines[1:],
                    'tactic1': split_choice(fields.get('tactic1', [None] * 3)[i]),
                    'tactic2': split_choice(fields.get('tactic2', [None] * 3)[i]),
                    'statPlan': _s(fields.get('statPlan', [None] * 3)[i]),
                })
                mem = members[-1]
                if 'thaoLuoc' in fields:
                    mem['thaoLuoc'] = [x.strip() for x in
                                       _s(fields['thaoLuoc'][i]).split('\n') if x.strip()]
                if 'troop' in fields:
                    mem['troopTypeVi'] = _s(fields['troop'][i])
                if 'trait' in fields:
                    mem['traitVi'] = _s(fields['trait'][i])
                if 'uuTien' in fields:  # S3: per-member priority, e.g. "Võ / Tiên công"
                    mem['uuTienVi'] = _s(fields['uuTien'][i])
            idx = int(m.group(1))
            extra = {}
            tag = _s(_s(cell(r, c0))[m.end():])
            if tag:  # dòng 2 của ô tên, vd "Đào Viên • 4 đội cùng tồn tại"
                extra['variantTag'] = tag
            if 'note' in fields:  # Ghi chú: first value column only
                extra['note'] = _s(fields['note'][0])
            teams.append({
                **extra,
                'id': f'{season}-{idx}',
                'season': season,
                'index': idx,
                'nameVi': m.group(2),
                'tier': m.group(3).strip(),
                'formation': split_choice((fields.get('formation') or [None])[0]),
                'members': members,
                'needsReview': False,
            })
    teams.sort(key=lambda t: t['index'])
    bm = re.search(r'(\d+)\s*đội hình', _s(cell(0, 0)))
    if bm and int(bm.group(1)) != len(teams):
        print(f"WARNING: banner says {bm.group(1)} teams but parsed {len(teams)} "
              f"in sheet {getattr(ws, 'title', '?')}", file=sys.stderr)
    return teams


def parse_team_sets(ws, season=1):
    """Các bộ '5 đội đồng thời': banner 'S1 • Lữ Bố | Về mục lục ↑' + 'Đội N | Trận'."""
    rows = [list(r) for r in ws.iter_rows(values_only=True)]

    def cell(r, c):
        return rows[r][c] if r < len(rows) and c < len(rows[r]) else None

    sets = []
    cur = None
    for r in range(len(rows)):
        bm = SET_BANNER_RE.match(_s(cell(r, 0)))
        if bm:
            full = _s(cell(r, 0)).split('|')[0].strip()
            prefix = full.split('•')[0].strip()
            cur = {'id': f'{season}-set-{len(sets) + 1}', 'season': season,
                   'nameVi': bm.group(1).strip(),
                   'phaseVi': prefix if prefix != f'S{season}' else '',
                   'teams': []}
            sets.append(cur)
            continue
        if HEADER_RE.match(_s(cell(r, 0))):
            cur = None  # named team region: leave set
            continue
        if cur is None:
            continue
        for c0 in BAND_STARTS:
            tm = SET_TEAM_RE.match(_s(cell(r, c0)))
            if not tm:
                continue
            formation = _s(tm.group(3)) or _s(cell(r, c0 + 1))
            fields = {}
            rr = r + 1
            while rr < len(rows):
                lab = _s(cell(rr, c0))
                if SET_TEAM_RE.match(lab) or SET_BANNER_RE.match(lab):
                    break
                key = LABELS.get(lab.lower())
                if key in ('generals', 'tactic1', 'tactic2') and key not in fields:
                    fields[key] = [_s(cell(rr, c0 + i)) for i in (1, 2, 3)]
                rr += 1
            blank = [''] * 3
            cur['teams'].append({
                'nameVi': tm.group(1).strip(),
                'formationVi': formation,
                'members': [{
                    'generalId': None,
                    'generalNameVi': fields.get('generals', blank)[i],
                    'tactic1Vi': fields.get('tactic1', blank)[i],
                    'tactic2Vi': fields.get('tactic2', blank)[i],
                } for i in range(3)],
            })
    for st in sets:
        st['teams'].sort(key=lambda t: int(re.search(r'\d+', t['nameVi']).group()))
        if len(st['teams']) != 5:
            print(f"WARNING: set {st['nameVi']} has {len(st['teams'])} teams",
                  file=sys.stderr)
    return sets


# ---------------------------------------------------------------- reconcile
DATA_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data')
SEASON_SHEETS = {1: 'S1 • Đội hình', 2: 'S2 • Đội hình', 3: 'S3 • Đội hình'}

# Trận pháp meta (đã bỏ '*' và phần '(...)') -> id trong data/formations.json.
# Chỉ ánh xạ khi tương ứng rõ ràng; còn lại để None (giữ tên Việt, không bịa chỉ số).
FORMATION_MAP = {
    'hinh chop': 'truy-hinh', 'vay ca': 'ngu-lan', 'yen nguyet': 'yen-nguyet',
    'canh nhan': 'nhan-hinh', 'tran nhan hanh': 'nhan-hinh',
    'chu nhat': 'hinh-nhat', 'tran nhat tu': 'hinh-nhat',
}


def _strip_marks(text):
    t = unicodedata.normalize('NFD', _s(text).replace('đ', 'd').replace('Đ', 'D'))
    return ''.join(c for c in t if unicodedata.category(c) != 'Mn')


def norm_key(text):
    return re.sub(r'\s+', '', _strip_marks(text).lower())


def slug(text):
    return re.sub(r'[^a-z0-9]+', '-', _strip_marks(text).lower()).strip('-')


def is_stub_general(g):
    return bool(g.get('needsReview')) and g.get('nameCn') == '' \
        and g.get('roleSource') == 'suy ra'


def is_stub_tactic(t):
    return bool(t.get('needsReview')) and t.get('nameCn') == '' \
        and t.get('effectMin') == '' and not str(t.get('id', '')).startswith('self-')


def map_formation(name):
    """Tên trận pháp meta -> id hoặc None."""
    clean = re.sub(r'\(.*?\)', '', _s(name)).replace('*', '').strip()
    if re.search(r'\bhoặc\b', clean):
        return None
    return FORMATION_MAP.get(re.sub(r'\s+', ' ', _strip_marks(clean).lower()))


def build_all(wb, generals, tactics, formations):
    """Reconcile toàn bộ. generals/tactics = bản gốc (không stub). Trả về cấu trúc đầy đủ."""
    generals = list(generals)
    tactics = list(tactics)
    gkey = {norm_key(g['nameVi']): g['id'] for g in generals}
    tid_by_name = {norm_key(t['nameVi']): t['id'] for t in tactics}
    used_g = {g['id'] for g in generals}
    used_t = {t['id'] for t in tactics}
    new_g, new_t = [], []
    gmiss, tmiss = {}, {}
    fseen = {}

    def gen_id(name, season):
        name = _s(name)
        if not name:
            return None
        k = norm_key(name)
        if k in gkey:
            return gkey[k]
        sid = slug(name)
        assert sid not in used_g, f'trùng id tướng {sid}'
        used_g.add(sid)
        gkey[k] = sid
        new_g.append({
            'id': sid, 'nameVi': name, 'nameCn': '', 'season': season,
            'faction': None, 'troopTypes': [], 'quality': '',
            'stats': {x: {'base': 0, 'growth': 0}
                      for x in ('voLuc', 'triLuc', 'thongSoai', 'tocDo')},
            'selfTacticId': '', 'bondIds': [], 'tier': None, 'role': 'DPS',
            'roleSource': 'suy ra', 'image': None, 'needsReview': True})
        gmiss[sid] = {'nameVi': name, 'stubId': sid, 'season': season}
        if '(Truyện)' in name:
            gmiss[sid]['note'] = 'biến thể (Truyện): stub riêng, không gộp vào tướng gốc'
        return sid

    def tac_id(name, season):
        name = _s(name).rstrip('*').strip()  # '*' cuối tên = dấu chú thích trong Excel
        if not name:
            return None
        k = norm_key(name)
        if k in tid_by_name:
            return tid_by_name[k]
        sid = slug(name)
        assert sid not in used_t, f'trùng id chiến pháp {sid}'
        used_t.add(sid)
        tid_by_name[k] = sid
        new_t.append({
            'id': sid, 'nameVi': name, 'nameCn': '', 'season': season,
            'type': 'Chủ Động', 'traits': [], 'damageStat': None, 'triggerRate': 0,
            'troopTypes': [], 'quality': '', 'effectMin': '', 'effectMax': '',
            'isSelfOnly': False, 'needsReview': True})
        tmiss[sid] = {'nameVi': name, 'stubId': sid, 'season': season}
        return sid

    def tchoice(ch, season):
        out = dict(ch)
        out['primaryId'] = tac_id(ch['primaryVi'], season)
        out['alternateIds'] = [i for i in (tac_id(a, season) for a in ch['alternatesVi']) if i]
        return out

    def fchoice(ch):
        for n in [ch['primaryVi']] + ch['alternatesVi']:
            if n and n not in fseen:
                fseen[n] = map_formation(n)
        return {**ch, 'primaryId': map_formation(ch['primaryVi']) if ch['primaryVi'] else None}

    teams, sets = [], []
    for season, sheet in SEASON_SHEETS.items():
        ws = wb[sheet]
        for t in parse_season_sheet(ws, season):
            members = []
            for m in t['members']:
                m = dict(m)
                m['generalId'] = gen_id(m['generalNameVi'], season)
                m['tactic1'] = tchoice(m['tactic1'], season)
                m['tactic2'] = tchoice(m['tactic2'], season)
                members.append(m)
            t['members'] = members
            t['formation'] = fchoice(t['formation'])
            t['seasonSheet'] = sheet
            t['id'] = f"{season}-{slug(t['nameVi'])}-{t['index']}"
            teams.append(t)
        for st in parse_team_sets(ws, season):
            for tm in st['teams']:
                if tm['formationVi'] and tm['formationVi'] not in fseen:
                    fseen[tm['formationVi']] = map_formation(tm['formationVi'])
                for m in tm['members']:
                    m['generalId'] = gen_id(m['generalNameVi'], season)
                    for key in ('tactic1Vi', 'tactic2Vi'):
                        for part in split_choice(m[key])['alternatesVi'] + \
                                [split_choice(m[key])['primaryVi']]:
                            tac_id(part, season)
            sets.append(st)
    # needsReview: có tướng chưa có trong generals gốc, hoặc thiếu id
    for t in teams:
        bad = False
        for m in t['members']:
            if m['generalId'] is None or m['generalId'] in gmiss:
                bad = True
            for ch in (m['tactic1'], m['tactic2']):
                if (ch['primaryVi'] and not ch['primaryId']) or \
                        len(ch['alternateIds']) != len(ch['alternatesVi']):
                    bad = True
        t['needsReview'] = bad
    # (mọi chiến pháp meta hiện là stub => hầu hết đội đều needsReview; xem report)
    report = {
        'generalsMissing': list(gmiss.values()),
        'tacticsMissing': list(tmiss.values()),
        'formationsSeen': [{'nameVi': n, 'mappedId': i} for n, i in sorted(fseen.items())],
        'teamsNeedingReview': [t['id'] for t in teams if t['needsReview']],
        'counts': {
            'metaTeams': len(teams), 'metaTeamSets': len(sets),
            'generalStubs': len(new_g), 'tacticStubs': len(new_t),
            'formationsMapped': sum(1 for v in fseen.values() if v),
            'formationsUnmapped': sum(1 for v in fseen.values() if not v),
            'teamsNeedingReview': sum(1 for t in teams if t['needsReview']),
        },
    }
    return {'metaTeams': teams, 'metaTeamSets': sets, 'generals': generals + new_g,
            'tactics': tactics + new_t, 'formations': list(formations), 'report': report}


def _load_json(name):
    with open(os.path.join(DATA_DIR, name + '.json'), encoding='utf-8') as f:
        return json.load(f)


def _dump_json(name, data):
    with open(os.path.join(DATA_DIR, name + '.json'), 'w', encoding='utf-8', newline='\n') as f:
        f.write(json.dumps(data, ensure_ascii=False, indent=2) + '\n')


def main(xlsx_path):
    import openpyxl
    wb = openpyxl.load_workbook(xlsx_path, data_only=True)
    gens = [g for g in _load_json('generals') if not is_stub_general(g)]
    tacs = [t for t in _load_json('tactics') if not is_stub_tactic(t)]
    res = build_all(wb, gens, tacs, _load_json('formations'))
    _dump_json('generals', res['generals'])
    _dump_json('tactics', res['tactics'])
    _dump_json('formations', res['formations'])
    _dump_json('meta-teams', res['metaTeams'])
    _dump_json('meta-team-sets', res['metaTeamSets'])
    _dump_json('reconcile-report', res['report'])
    print(json.dumps(res['report']['counts'], ensure_ascii=False))


if __name__ == '__main__':
    import glob
    paths = [p for p in glob.glob(os.path.join(os.path.dirname(os.path.abspath(__file__)),
                                               '..', 'docs', '*.xlsx')) if 'KIM' in p]
    main(sys.argv[1] if len(sys.argv) > 1 else paths[0])
