import { Fragment } from 'react'
import type { GameData, General } from '../../engine/types'
import { Owned } from '../pages/MetaTeams'
import { toHash } from '../route'

/** Kỹ năng và số liệu hay dùng của một tướng. Không có gì để nói thì không hiện. */
export function GeneralInfo({
  general,
  data,
  missingTactics,
}: {
  general: General
  data: GameData
  missingTactics: Set<string>
}) {
  const skill = data.byId.tactics.get(general.selfTacticId)
  const usage = general.usage
  if (!skill && !usage) return null
  const carried = new Map<string, number>()
  for (const t of usage?.tactics ?? []) carried.set(t.name, (carried.get(t.name) ?? 0) + t.count)
  const byName = new Map(data.tactics.filter((t) => !t.isSelfOnly).map((t) => [t.nameVi, t.id]))

  return (
    <div className="tb-general-info" data-testid="general-info">
      {skill && (
        <div>
          <h3>Kỹ năng</h3>
          <p>
            <a className="tb-tactic-link" href={toHash({ tab: 'tactics', tacticId: skill.id })}>
              {skill.nameVi}
            </a>
            <span className="tb-card-meta">
              {' '}
              {skill.type} · {Math.round(skill.triggerRate * 100)}%
            </span>
          </p>
          {skill.effectMax && <p className="tb-general-effect">{skill.effectMax}</p>}
        </div>
      )}
      {usage && usage.tactics.length > 0 && (
        <div>
          <h3>Chiến pháp hay mang</h3>
          <p>
            {[...carried].sort((a, b) => b[1] - a[1]).map(([name, count], i) => {
              const id = byName.get(name)
              return (
                <Fragment key={name}>
                  {i > 0 && ', '}
                  {id ? (
                    <a className="tb-tactic-link" href={toHash({ tab: 'tactics', tacticId: id })}>
                      <Owned id={id} missing={missingTactics}>
                        {name}
                      </Owned>
                    </a>
                  ) : (
                    <span>{name}</span>
                  )}
                  <span className="tb-card-meta"> ({count})</span>
                </Fragment>
              )
            })}
          </p>
        </div>
      )}
      {usage?.troops && (
        <div>
          <h3>Binh chủng hay dùng</h3>
          <p>{usage.troops}</p>
        </div>
      )}
      {usage?.statPlan && (
        <div>
          <h3>Cộng điểm / Tốc độ</h3>
          <p>{usage.statPlan}</p>
        </div>
      )}
      {usage && (
        <p className="tb-card-meta">
          Số liệu hay dùng theo{' '}
          <a href={`https://wikimdth2.netlify.app/tuong/${usage.wiki}/`} target="_blank" rel="noreferrer">
            MDTH Wiki ↗
          </a>
        </p>
      )}
    </div>
  )
}
