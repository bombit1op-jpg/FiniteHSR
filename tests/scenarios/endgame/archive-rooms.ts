import { endgameEffects, endgameSections, endgameSetup, endgameStage } from '../../../src/core/endgame'
import { t } from '../../suites'

export default () => {
  const oldFloor = endgameStage('MoC', '1.0', 'Stage_1')
  const floor44 = endgameStage('MoC', '4.4', 'Stage_12')
  const stage12Variants = endgameSections('MoC', '2.0').filter(stage => stage.id.startsWith('Stage_12'))
  const older20 = endgameStage('MoC', '2.0', 'Stage_12__layout_1')
  const current20 = endgameStage('MoC', '2.0', 'Stage_12__layout_2')
  const oldStages = endgameSections('MoC', '1.0')
  const effects = endgameEffects('MoC', '1.0')
  const roomZero = endgameSetup('MoC', '2.0', 'Stage_12__layout_2', [], { room: 0 })
  const roomOne = endgameSetup('MoC', '2.0', 'Stage_12__layout_2', [], { room: 1 })

  return [
    t.eq('historical MoC floor has two named rooms', oldFloor?.rooms.map(room => room.id), ['Node 1', 'Node 2']),
    t.eq('the 4.4 Stage 12 layout has two rooms', floor44?.rooms.map(room => room.id), ['Node 1', 'Node 2']),
    t.eq('2.0 Stage 12 exposes both rotations', stage12Variants.map(stage => stage.id), ['Stage_12__layout_2', 'Stage_12__layout_1']),
    t.eq('the current 2.0 rotation keeps two rooms', current20?.rooms.length, 2),
    t.ok('both 2.0 rotations resolve rooms with waves', !!older20?.rooms.every(r => (r.waves?.length ?? 0) > 0) && !!current20?.rooms.every(r => (r.waves?.length ?? 0) > 0)),
    t.eq('a MoC stage run keeps the real wave sequence of its rooms', current20?.battles[0]?.waves.length,
      current20?.rooms.reduce((n, room) => n + (room.waves?.length ?? 1), 0)),
    t.eq('historical two-room floor keeps its wave sequence', oldFloor?.battles[0]?.waves.length,
      oldFloor?.rooms.reduce((n, room) => n + (room.waves?.length ?? 1), 0)),
    t.eq('4.4 Stage 12 waves match the room wave counts', floor44?.battles[0]?.waves.length,
      floor44?.rooms.reduce((n, room) => n + (room.waves?.length ?? 1), 0)),
    t.ok('MoC stage has one run with a shared cycle budget', current20?.battles.length === 1),
    t.ok('archive stage selector excludes Memory Turbulence metadata', !oldStages.some(stage => stage.id === 'Memory_Turbulence')),
    t.ok('historical MoC effect descriptions are available', effects.length > 0 && effects.every(effect => !!effect.description)),
    t.ok('each selected room carries resolved enemy profiles', !!current20?.rooms.every(room => room.enemies.length > 0)),
    t.ok('every wave enemy carries stage-resolved HP', !!current20?.rooms.every(room =>
      room.waves?.every(wave => wave.every(enemy => enemy.hp > 0 && enemy.spd > 0))),
    ),
    t.eq('choosing the first half runs its own waves', roomZero?.enemyWaves?.length, current20?.rooms[0]?.waves?.length),
    t.eq('choosing the second half runs its own waves', roomOne?.enemyWaves?.length, current20?.rooms[1]?.waves?.length),
    t.eq('the chosen half keeps its exact first wave lineup', roomZero?.enemyWaves?.[0]?.map(e => e.name),
      current20?.rooms[0]?.waves?.[0]?.map(e => e.name)),
    t.eq('the second half keeps its exact first wave lineup', roomOne?.enemyWaves?.[0]?.map(e => e.name),
      current20?.rooms[1]?.waves?.[0]?.map(e => e.name)),
  ]
}
