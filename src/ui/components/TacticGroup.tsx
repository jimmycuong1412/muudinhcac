/** Sáu nhóm chiến pháp, mỗi nhóm một màu. */
export const TACTIC_GROUPS: Record<string, string> = {
  'Binh Đao': 'dao',
  'Mưu Lược': 'muu',
  'Phòng Ngự': 'thu',
  'Trị Liệu': 'tri',
  'Phụ Trợ': 'tro',
  'Văn Võ': 'vanvo',
}

export function TacticGroups({ traits }: { traits: readonly string[] }) {
  return (
    <>
      {traits.map((trait) => (
        <span key={trait} className={`tb-cat tb-cat-${TACTIC_GROUPS[trait] ?? 'khac'}`}>
          {trait}
        </span>
      ))}
    </>
  )
}
