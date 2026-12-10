import { chk, run, raw, all, mob } from '../../_helpers/battle'

/**
 * A transformation is not a buff on the character: Phainon's Ultimate registers a separate
 * `kind: 'transformed'` entity (Khaslana) that owns its own actions and mirrors the owner's
 * live ATK/CRIT, while the original is off the action order. The family rule: the transformed
 * entity is distinct from its owner (`ownerId`), it is the one dealing damage, and the owner
 * stops acting once the transformation is up.
 */
export default () => {
  const c = run({
    team: [{ kitId: 'phainon', skillPriority: 1, stats: { spd: 160 } }],
    enemy: mob({ hp: 6000000, spd: 90 }),
    cycles: 8,
  })
  const created = all(c, 'SUMMON_CREATED').filter(n => n.payload.kind === 'transformed')
  const khEv = created[0] as unknown as { payload: Record<string, unknown> } | undefined
  const khDmg = all(c, 'DAMAGE_DEALT').filter(n => n.source === 'Khaslana')
  const firstKhDmg = khDmg.length ? c.nodes.indexOf(khDmg[0]!) : -1
  const khGone = c.nodes.findIndex(n => n.type === 'SUMMON_DESPAWNED' && n.target === 'Khaslana')
  // The owner must not act inside the transformation window (after Khaslana's first
  // damage, before Khaslana despawns). Phainon may act again after the window.
  const ownerDuringTransform = c.nodes
    .map((n, i) => ({ n, i }))
    .filter(x => x.n.type === 'ABILITY_USED' && x.n.source === 'Phainon'
      && x.i > firstKhDmg && (khGone < 0 || x.i < khGone)).length
  return [
    chk('transformed entity registered', c, { assert: 'present', of: { type: 'SUMMON_CREATED', payload: { kind: 'transformed' } } }),
    raw('transformed entity is distinct from its owner', !!khEv && !!khEv.payload.ownerId && khEv.payload.ownerId !== khEv.payload.id,
      `id=${String(khEv?.payload.id ?? '?')} ownerId=${String(khEv?.payload.ownerId ?? '?')}`),
    raw('damage is attributed to the transformed entity', khDmg.length > 0, `hits=${khDmg.length}`),
    raw('owner stops acting once transformed', firstKhDmg >= 0 && ownerDuringTransform === 0,
      `firstKhDmg#${firstKhDmg} ownerDuring=${ownerDuringTransform} khGone#${khGone}`),
  ]
}
