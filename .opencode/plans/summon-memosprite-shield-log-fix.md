# Summon/Memosprite correctness and heal/shield logging

## Overview
Align simulator and UI with `D:\.WORK\FiniteHSR\docs`: generic Summons have no HP/EN and are normally not targetable; Memosprites have docs-defined HP/targeting; field presence must gate damage/heal/shield; heal and shield applications must be logged with source, target, and amount in the existing combat window.

## Tasks
- [x] **Audit docs and current behavior**: extract exact rules for Summon, Memosprite, Shield, Healing, HP; map Souldragon, Summer Songbirds, generic summons, and memosprites to engine units and UI rows.
- [x] **Fix field presence and target eligibility**: absent summons cannot receive damage/shields/heals; generic summons are not normal enemy/ally targets; active memosprites/Summer Songbirds are eligible where docs require; enemy targeting never selects Souldragon when absent.
- [x] **Fix HP/EN display**: generic Summons show neither HP nor EN; memosprites show HP only where canon; no fake EN; keep effect/heal/shield/damage actions.
- [x] **Log heal and shield applications**: record healer/shielder source, target, amount, and type in action/hit records and UI inspector using the same damage window; keep HP damage and shield damage separate.
- [x] **Add regressions and verify**: cover Souldragon absence, Summer Songbirds shield, summon HP/EN rows, heal/shield logs; run targeted tests then full suite, check, lab, diff-check.

completion_promise: all summon/memosprite target, HP/EN, and heal/shield logging regressions pass
