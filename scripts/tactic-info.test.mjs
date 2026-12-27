import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { applyTacticInfo, buildUpdateStatements } from './tactic-info.mjs'

const read = (name) => JSON.parse(readFileSync(new URL(`../data/${name}`, import.meta.url), 'utf8'))

const blank = {
  id: 'a',
  nameVi: 'A',
  type: 'Chủ Động',
  traits: [],
  triggerRate: 0,
  quality: '',
  effectMin: '',
  effectMax: '',
  isSelfOnly: false,
  needsReview: true,
}
const info = {
  a: { name: 'A', type: 'Chỉ Huy', traits: ['Phòng Ngự'], triggerRate: 1, quality: 'Tím', effect: "Giảm sát thương 'nhận vào'." },
}

describe('applyTacticInfo', () => {
  it('điền số liệu và mô tả cho chiến pháp chưa có mô tả', () => {
    const [t] = applyTacticInfo([blank], info)
    expect(t).toMatchObject({
      type: 'Chỉ Huy',
      traits: ['Phòng Ngự'],
      triggerRate: 1,
      quality: 'Tím',
      effectMin: info.a.effect,
      effectMax: info.a.effect,
      needsReview: true,
    })
  })

  it('không đè chiến pháp đã có mô tả (admin đã sửa)', () => {
    const written = { ...blank, effectMin: 'của admin' }
    expect(applyTacticInfo([written], info)[0]).toEqual(written)
  })

  it('mục chỉ biết loại: điền loại và nhóm, giữ nguyên phần còn lại', () => {
    const [t] = applyTacticInfo([blank], { a: { name: 'A', type: 'Đột Kích', traits: ['Binh Đao'] } })
    expect(t).toEqual({ ...blank, type: 'Đột Kích', traits: ['Binh Đao'] })
  })
})

describe('buildUpdateStatements', () => {
  it('tăng version trước, mỗi chiến pháp một UPDATE chỉ khi chưa có mô tả', () => {
    const [bump, update, ...rest] = buildUpdateStatements(info, 123)
    expect(bump).toContain('INSERT INTO gamedata_meta')
    expect(bump).toContain('123')
    expect(rest).toEqual([])
    expect(update).toContain("WHERE id = 'a' AND COALESCE(json_extract(data, '$.effectMin'), '') = ''")
    expect(update).toContain("'$.traits', json('[\"Phòng Ngự\"]')")
    expect(update).toContain("''nhận vào''") // dấu nháy đơn được thoát
    expect(update).not.toContain('DELETE')
  })
})

describe('data/tactic-info.json', () => {
  const tactics = read('tactics.json')
  const entries = Object.entries(read('tactic-info.json'))

  it('mọi mục trỏ tới một chiến pháp học được có thật, đúng tên', () => {
    const byId = new Map(tactics.map((t) => [t.id, t]))
    for (const [id, e] of entries) {
      expect(byId.get(id)?.nameVi, id).toBe(e.name)
      expect(byId.get(id).isSelfOnly, id).toBe(false)
    }
  })

  it('data/tactics.json đã được áp dụng', () => {
    expect(applyTacticInfo(tactics, read('tactic-info.json'))).toEqual(tactics)
  })
})
