"""Trích xuất đội hình meta từ một sheet mùa của file Excel Kim Hạo."""
import re
import sys

HEADER_RE = re.compile(r'^\s*(\d+)\s*\|\s*(.+?)\s*\[([^\]]+)\]')
BAND_STARTS = (0, 5, 10)  # 0-based: A, F, K

LABELS = {
    'võ tướng': 'generals', 'trận pháp': 'formation',
    'chiến pháp 1': 'tactic1', 'chiến pháp 2': 'tactic2',
    'cộng điểm': 'statPlan',
}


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
                if HEADER_RE.match(lab):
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
            idx = int(m.group(1))
            teams.append({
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
