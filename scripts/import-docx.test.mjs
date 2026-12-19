import { describe, it, expect } from 'vitest'
import { parseMetaDoc, slugify } from './import-docx.mjs'

// Đoạn XML tối giản, trích từ document.xml thật (bảng tier list 4 cột + 1 dòng
// tướng cốt lõi), đủ để kiểm tra các ca bẩn ở §4 của thiết kế.
const SNIPPET = `
<w:document><w:body>
<w:tbl>
  <w:tr>
    <w:tc><w:p><w:r><w:t>Võ Tướng</w:t></w:r></w:p></w:tc>
    <w:tc><w:p><w:r><w:t>Phe / Binh Chủng</w:t></w:r></w:p></w:tc>
    <w:tc><w:p><w:r><w:t>Ghi chú &amp; Vai trò</w:t></w:r></w:p></w:tc>
  </w:tr>
  <w:tr>
    <w:tc><w:p><w:r><w:t>Gia Cát Lượng </w:t></w:r></w:p></w:tc>
    <w:tc><w:p><w:r><w:t>Thục - Cung/Thương</w:t></w:r></w:p></w:tc>
    <w:tc>
      <w:p><w:r><w:t>Tướng Trí Lực chống chịu mạnh nhất.</w:t></w:r></w:p>
      <w:p><w:r><w:drawing><a:blip r:embed="rId15"/></w:drawing></w:r></w:p>
      <w:p><w:r><w:drawing><a:blip r:embed="rId16"/></w:drawing></w:r></w:p>
    </w:tc>
  </w:tr>
</w:tbl>
<w:tbl>
  <w:tr>
    <w:tc><w:p><w:r><w:t>Tier</w:t></w:r></w:p></w:tc>
    <w:tc><w:p><w:r><w:t>Sát Thương</w:t></w:r></w:p></w:tc>
    <w:tc><w:p><w:r><w:t>Hàng Trước / Chống Chịu</w:t></w:r></w:p></w:tc>
    <w:tc><w:p><w:r><w:t>Hỗ Trợ / Hồi Máu</w:t></w:r></w:p></w:tc>
  </w:tr>
  <w:tr>
    <w:tc><w:p><w:r><w:t>T0</w:t></w:r></w:p></w:tc>
    <w:tc><w:p><w:r><w:t>• Gia Cát Lượng</w:t></w:r></w:p></w:tc>
    <w:tc><w:p><w:r><w:t>• Tào Tháo</w:t></w:r></w:p></w:tc>
    <w:tc><w:p><w:r><w:t>• Lưu Bị</w:t></w:r></w:p></w:tc>
  </w:tr>
  <w:tr>
    <w:tc><w:p><w:r><w:t>T0.3</w:t></w:r></w:p></w:tc>
    <w:tc>
      <w:p><w:r><w:t>• Trương Cáp</w:t></w:r></w:p>
      <w:p><w:r><w:t>• Cam Ninh</w:t></w:r></w:p>
    </w:tc>
    <w:tc><w:p><w:r><w:t>• Hạ Hầu Đôn</w:t></w:r></w:p></w:tc>
    <w:tc><w:p><w:r><w:t>• Hoa Đà</w:t></w:r></w:p></w:tc>
  </w:tr>
  <w:tr>
    <w:tc><w:p><w:r><w:t>T0.5</w:t></w:r></w:p></w:tc>
    <w:tc>
      <w:p><w:r><w:t>• Hứa Chử</w:t></w:r></w:p>
      <w:p><w:r><w:t>• Trương Cáp / Trương Liêu </w:t></w:r></w:p>
    </w:tc>
    <w:tc><w:p><w:r><w:t>Từ Hoảng</w:t></w:r></w:p></w:tc>
    <w:tc><w:p><w:r><w:t>• Chân Cơ</w:t></w:r></w:p></w:tc>
  </w:tr>
  <w:tr>
    <w:tc><w:p><w:r><w:t>T0.8-</w:t></w:r><w:r><w:t>T1</w:t></w:r></w:p></w:tc>
    <w:tc><w:p><w:r><w:t>• Tào Chân / Tào Chương</w:t></w:r></w:p></w:tc>
    <w:tc></w:tc>
    <w:tc></w:tc>
  </w:tr>
</w:tbl>
</w:body></w:document>`

describe('slugify', () => {
  it('bỏ dấu tiếng Việt, viết thường, nối gạch ngang', () => {
    expect(slugify('Gia Cát Lượng')).toBe('gia-cat-luong')
    expect(slugify('Đổng Trác')).toBe('dong-trac')
    expect(slugify('Lữ Bố')).toBe('lu-bo')
    expect(slugify('Điêu Thuyền')).toBe('dieu-thuyen')
  })
})

describe('parseMetaDoc — ca bẩn ở §4', () => {
  const parsed = parseMetaDoc(SNIPPET)
  const byId = new Map(parsed.generals.map((g) => [g.id, g]))

  it('tách "Trương Cáp / Trương Liêu" thành hai tướng', () => {
    expect(byId.has('truong-cap')).toBe(true)
    expect(byId.has('truong-lieu')).toBe(true)
  })

  it('gộp Trương Cáp về mức cao hơn (T0.3, không phải T0.5)', () => {
    expect(byId.get('truong-cap').tier).toBe('T0.3')
  })

  it('Trương Liêu nhận T0.5 (từ dòng tách đôi)', () => {
    expect(byId.get('truong-lieu').tier).toBe('T0.5')
  })

  it('Từ Hoảng (thiếu dấu gạch đầu dòng) vẫn được nhập ở cột Chống Chịu T0.5', () => {
    const th = byId.get('tu-hoang')
    expect(th).toBeTruthy()
    expect(th.tier).toBe('T0.5')
    expect(th.role).toBe('Tank')
  })

  it('tách "Tào Chân / Tào Chương" thành hai tướng cùng mức T1', () => {
    expect(byId.get('tao-chan').tier).toBe('T1')
    expect(byId.get('tao-chuong').tier).toBe('T1')
  })

  it('gán vai trò theo cột: Sát Thương→DPS, Chống Chịu→Tank, Hồi Máu→Support', () => {
    expect(byId.get('gia-cat-luong').role).toBe('DPS')
    expect(byId.get('tao-thao').role).toBe('Tank')
    expect(byId.get('luu-bi').role).toBe('Support')
  })

  it('tướng cốt lõi lấy phe và binh chủng từ bảng Core', () => {
    const gcl = byId.get('gia-cat-luong')
    expect(gcl.faction).toBe('Thục')
    expect(gcl.troopTypes).toEqual(expect.arrayContaining(['Cung', 'Thương/Giáo']))
  })
})
