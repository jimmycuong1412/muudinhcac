/** Link có xem trước khi gửi qua Zalo, Facebook (functions/doi/[id].ts). */
export const teamShareUrl = (teamId: string) => `${window.location.origin}/doi/${encodeURIComponent(teamId)}`

// Không xét tên miền: web có hai địa chỉ, và id phải là đội có thật thì mới nhận.
const TEAM_LINK = /https?:\/\/[^\s/]+\/(?:#\/)?doi\/([^\s/?#]+)\S*/

/** Tách link đội đầu tiên ra khỏi tin nhắn, để gửi thành thẻ đội thay vì một dòng link dài. */
export function takeTeamLink(text: string, known: ReadonlySet<string>): { body: string; teamId: string | undefined } {
  const plain = { body: text, teamId: undefined }
  const match = TEAM_LINK.exec(text)
  if (!match) return plain
  let teamId: string
  try {
    teamId = decodeURIComponent(match[1])
  } catch {
    return plain
  }
  if (!known.has(teamId)) return plain
  const before = text.slice(0, match.index).trimEnd()
  const after = text.slice(match.index + match[0].length).trimStart()
  return { body: `${before} ${after}`.trim(), teamId }
}
