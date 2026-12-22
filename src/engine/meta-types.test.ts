import { describe, expect, it } from 'vitest'
import type { MetaTeam, Season } from './types'

describe('meta catalog types', () => {
  it('accepts a valid MetaTeam with 3 members and a non-enum tier', () => {
    const tactic = { primaryVi: 'Chiến pháp A', alternatesVi: [], primaryId: null, alternateIds: [] }
    const member = (name: string) => ({
      generalId: null,
      generalNameVi: name,
      tactic1: tactic,
      tactic2: tactic,
      statPlan: 'Võ Lực',
    })
    const team: MetaTeam = {
      id: 's1-t1',
      season: 1,
      seasonSheet: 'S1',
      index: 1,
      nameVi: 'Đội test',
      tier: 'T0.3',
      formation: { primaryVi: 'Hình Quạt', alternatesVi: ['Vuông Tròn'], primaryId: null },
      members: [member('A'), member('B'), member('C')],
      needsReview: false,
    }
    expect(team.members.length).toBe(3)
    expect(team.tier).toBe('T0.3')
    expect(team.season).toBe(1)
    expect(team.members[0].tactic1.primaryVi).toBe('Chiến pháp A')
  })

  it('accepts Season value 3', () => {
    const s: Season = 3
    expect(s).toBe(3)
  })
})
