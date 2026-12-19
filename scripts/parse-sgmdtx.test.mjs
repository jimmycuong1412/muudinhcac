import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseGeneralPage, parseTacticPage, damageStatFromTraits, splitLevels } from './parse-sgmdtx.mjs'

const DIR = dirname(fileURLToPath(import.meta.url))
const fixture = (name) => readFileSync(resolve(DIR, 'fixtures', name), 'utf8')

// Test trên HTML MẪU ĐÃ LƯU (không chạm mạng). Fixture là HTML đã dựng của
// sgmdtx.com, lấy một lần cho 张辽 (trang tướng) và 雾笼山河 (trang chiến pháp).

describe('parseGeneralPage — 张辽 (Trương Liêu)', () => {
  const g = parseGeneralPage(fixture('general-zhang-liao.html'))

  it('tên Trung', () => {
    expect(g.nameCn).toBe('张辽')
  })

  it('phe = Ngụy (魏)', () => {
    expect(g.faction).toBe('Ngụy')
  })

  it('binh chủng phù hợp = Kỵ (骑)', () => {
    expect(g.troopTypes).toEqual(['Kỵ'])
  })

  it('chỉ số đúng: Võ Lực / Trí Lực / Thống Soái / Tốc Độ', () => {
    expect(g.stats.voLuc).toEqual({ base: 113, growth: 2.55 })
    expect(g.stats.triLuc).toEqual({ base: 92, growth: 1.49 })
    expect(g.stats.thongSoai).toEqual({ base: 103, growth: 1.95 })
    expect(g.stats.tocDo).toEqual({ base: 87, growth: 2.61 })
  })

  it('nhãn mùa của sgmdtx', () => {
    expect(g.season).toBe('s2')
  })

  it('chiến pháp tự mang (tên Trung)', () => {
    expect(g.selfTacticNameCn).toBe('风袭逍遥')
  })

  it('duyên phận: tên + thành viên + hiệu ứng', () => {
    const names = g.bonds.map((b) => b.nameCn)
    expect(names).toContain('五子良将')
    expect(names).toContain('骁龙飞将')
    const wuzi = g.bonds.find((b) => b.nameCn === '五子良将')
    expect(wuzi.memberNamesCn).toEqual(
      expect.arrayContaining(['于禁', '张郃', '徐晃', '张辽', '乐进']),
    )
    expect(wuzi.effect).toContain('破甲提升6%')
  })
})

describe('parseTacticPage — 雾笼山河 (Vụ Lung Sơn Hà)', () => {
  const t = parseTacticPage(fixture('tactic-wu-long-shan-he.html'))

  it('tên Trung', () => {
    expect(t.nameCn).toBe('雾笼山河')
  })

  it('loại = Chỉ Huy (指挥)', () => {
    expect(t.type).toBe('Chỉ Huy')
  })

  it('tỉ lệ phát động = 1.0 (100%)', () => {
    expect(t.triggerRate).toBe(1)
  })

  it('đặc tính = Phụ Trợ (辅助)', () => {
    expect(t.traits).toEqual(['Phụ Trợ'])
  })

  it('binh chủng phù hợp (适应兵种) = cả 4', () => {
    expect(t.troopTypes).toEqual(
      expect.arrayContaining(['Khiên', 'Cung', 'Thương/Giáo', 'Kỵ']),
    )
    expect(t.troopTypes.length).toBe(4)
  })

  it('damageStat suy từ đặc tính: Phụ Trợ → null', () => {
    expect(t.damageStat).toBeNull()
  })

  it('effectMin lấy vế sơ cấp, effectMax lấy vế mãn cấp, giữ nguyên số', () => {
    expect(t.effectMin).toContain('15%')
    expect(t.effectMin).toContain('50%')
    expect(t.effectMin).not.toContain('16.67%')
    expect(t.effectMax).toContain('16.67%')
    expect(t.effectMax).toContain('55.56%')
    expect(t.effectMax).not.toContain('->')
  })
})

describe('tiện ích thuần', () => {
  it('damageStatFromTraits', () => {
    expect(damageStatFromTraits(['Binh Đao'])).toBe('Võ Lực')
    expect(damageStatFromTraits(['Mưu Lược'])).toBe('Trí Lực')
    expect(damageStatFromTraits(['Văn Võ'])).toBe('Cả hai')
    expect(damageStatFromTraits(['Binh Đao', 'Mưu Lược'])).toBe('Cả hai')
    expect(damageStatFromTraits(['Phụ Trợ'])).toBeNull()
  })

  it('splitLevels tách "A->B"', () => {
    const { effectMin, effectMax } = splitLevels('hồi 50%->55.56% máu, giảm 5%->5.56%')
    expect(effectMin).toBe('hồi 50% máu, giảm 5%')
    expect(effectMax).toBe('hồi 55.56% máu, giảm 5.56%')
  })

  it('splitLevels không có mũi tên → hai cấp bằng nhau', () => {
    const { effectMin, effectMax } = splitLevels('hiệu ứng cố định 30%')
    expect(effectMin).toBe('hiệu ứng cố định 30%')
    expect(effectMax).toBe('hiệu ứng cố định 30%')
  })
})
