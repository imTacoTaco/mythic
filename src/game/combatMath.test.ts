import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ARENA_PILLARS,
  ARENA_RADIUS,
  PLAYER_RADIUS,
  computeDamage,
  createSimEnemy,
  createSimPlayer,
  getSafePlayerSpawn,
  grantPlayerXp,
  isTargetInCone,
  isTargetInLine,
  isTargetInRadius,
  resolveArenaMovement,
  stepEnemyAI,
} from './combatMath';

test('resolveArenaMovement clamps outside outer rim and pushes out of pillars', () => {
  const far = resolveArenaMovement(120, 0, PLAYER_RADIUS);
  assert.ok(Math.hypot(far.x, far.z) <= ARENA_RADIUS - PLAYER_RADIUS);

  const pillar = ARENA_PILLARS[0];
  const insidePillar = resolveArenaMovement(pillar.x + 0.1, pillar.z, PLAYER_RADIUS);
  const distFromPillar = Math.hypot(insidePillar.x - pillar.x, insidePillar.z - pillar.z);
  assert.ok(distFromPillar >= pillar.radius + PLAYER_RADIUS - 0.01);
});

test('getSafePlayerSpawn places players on open ground facing the central landmark', () => {
  for (let i = 0; i < 8; i++) {
    const spawn = getSafePlayerSpawn(i);
    for (const pillar of ARENA_PILLARS) {
      const dist = Math.hypot(spawn.x - pillar.x, spawn.z - pillar.z);
      assert.ok(dist > pillar.radius + PLAYER_RADIUS + 4);
    }
    // Check facing vector points roughly toward origin (0, 0)
    const dirX = Math.sin(spawn.yaw);
    const dirZ = Math.cos(spawn.yaw);
    const toOriginX = -spawn.x / Math.hypot(spawn.x, spawn.z);
    const toOriginZ = -spawn.z / Math.hypot(spawn.x, spawn.z);
    const dot = dirX * toOriginX + dirZ * toOriginZ;
    assert.ok(dot > 0.99);
  }
});

test('cone, line, and radius hitboxes accurately classify targets', () => {
  // Facing +Z (yaw = 0)
  assert.equal(isTargetInCone(0, 0, 0, 0, 4, 1, 5, Math.PI * 0.6), true);
  assert.equal(isTargetInCone(0, 0, 0, 0, -4, 1, 5, Math.PI * 0.6), false);

  assert.equal(isTargetInLine(0, 0, 0, 1.5, 10, 1, 15, 2.5), true);
  assert.equal(isTargetInLine(0, 0, 0, 6.0, 10, 1, 15, 2.5), false);

  assert.equal(isTargetInRadius(10, 10, 13, 12, 1, 4), true);
  assert.equal(isTargetInRadius(10, 10, 20, 20, 1, 4), false);
});

test('damage calculation and XP level progression scale cleanly', () => {
  const hit1 = computeDamage('poseidon', 1, 1.0, 0, 0.2);
  const hitFinisher = computeDamage('poseidon', 1, 1.0, 2, 0.2);
  assert.ok(hitFinisher.damage > hit1.damage);
  assert.equal(hitFinisher.isCrit, true);

  const player = createSimPlayer('p1', 'TestGod', 'zeus', 0);
  const initialMaxHp = player.maxHp;
  const leveled = grantPlayerXp(player, 250);
  assert.equal(leveled, true);
  assert.ok(player.level >= 2);
  assert.ok(player.maxHp > initialMaxHp);
});

test('distinct enemy archetypes follow distinct movement policies and obey crowd attack token pool', () => {
  const player = createSimPlayer('p1', 'Hero', 'ares', 0);
  player.x = 0;
  player.z = 0;

  // Harpy should kite away when too close
  const harpy = createSimEnemy('e1', 'harpy', 0, 5, 1);
  const tokens = { count: 0, max: 2 };
  stepEnemyAI(harpy, [player], 0.1, tokens, 1);
  assert.ok(harpy.vz > 0, 'Harpy too close to player should back away (+Z)');

  // Automaton should move toward player when out of melee range
  const auto = createSimEnemy('e2', 'automaton', 0, 18, 1);
  stepEnemyAI(auto, [player], 0.1, tokens, 1);
  assert.ok(auto.vz < 0, 'Automaton should charge toward player (-Z)');

  // Attack token cap prevents 3 simultaneous melee windups when max = 1
  const limitedTokens = { count: 0, max: 1 };
  const s1 = createSimEnemy('s1', 'stalker', 0, 2.5, 1);
  const s2 = createSimEnemy('s2', 'stalker', 2.5, 0, 1);
  const ev1 = stepEnemyAI(s1, [player], 0.05, limitedTokens, 1);
  const ev2 = stepEnemyAI(s2, [player], 0.05, limitedTokens, 1);
  assert.equal(ev1?.type, 'windup_start');
  assert.equal(ev2, null);
  assert.equal(limitedTokens.count, 1);
});
