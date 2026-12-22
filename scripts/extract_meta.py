"""Trích xuất đội hình meta từ một sheet mùa của file Excel Kim Hạo."""
import re
import sys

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
    """'A / B' -> {'primaryVi': 'A', 'alternatesVi': ['B']}."""
    parts = [p.strip() for p in re.split(r'\s+/\s+|/', _s(text)) if p.strip()]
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
