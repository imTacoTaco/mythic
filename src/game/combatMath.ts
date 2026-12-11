import { GODS, type GodId, type SkillSlot } from './gods';

export const ARENA_RADIUS = 50;
export const CENTRAL_DAIS_RADIUS = 11.5;
export const PLAYER_RADIUS = 1.05;
export const DASH_COOLDOWN = 2.6;
export const DASH_DISTANCE = 8.2;

export interface Vec2 {
  x: number;
  z: number;
}

export interface PillarCollider {
  x: number;
  z: number;
  radius: number;
}

// 8 monumental outer colonnade pillars forming an open-air ring at radius 34m
export const ARENA_PILLARS: PillarCollider[] = Array.from({ length: 8 }, (_, idx) => {
  const angle = (idx / 8) * Math.PI * 2 + Math.PI / 8;
  return {
    x: Math.cos(angle) * 33.5,
    z: Math.sin(angle) * 33.5,
    radius: 2.05,
  };
});

export type EnemyArchetype = 'automaton' | 'harpy' | 'stalker' | 'colossus';

export type EnemyAIState = 'idle' | 'approach' | 'strafe' | 'windup' | 'attack' | 'recover';

export interface SimPlayer {
  id: string;
  name: string;
  godId: GodId;
  x: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  hp: number;
  maxHp: number;
  mana: number;
  maxMana: number;
  level: number;
  xp: number;
  kills: number;
  score: number;
  comboCount: number;
  comboStep: number;
  lastComboAt: number;
  alive: boolean;
  respawnTimer: number;
  invulnTimer: number;
  dashCooldown: number;
  cooldowns: Record<SkillSlot, number>;
  actionAnim: 'idle' | 'run' | 'primary' | 'q' | 'e' | 'r' | 'dash' | 'dead';
  actionTimer: number;
}

export interface SimEnemy {
  id: string;
  archetype: EnemyArchetype;
  name: string;
  x: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  hp: number;
  maxHp: number;
  radius: number;
  moveSpeed: number;
  attackRange: number;
  attackDamage: number;
  windupDuration: number;
  cooldownDuration: number;
  xpReward: number;
  scoreReward: number;
  aiState: EnemyAIState;
  stateTimer: number;
  targetPlayerId: string | null;
  strafeSign: number;
  telegraphX: number;
  telegraphZ: number;
  telegraphRadius: number;
  hasAttackToken: boolean;
  hitFlashTimer: number;
  koTimer: number; // > 0 while playing KO topple before removal
}

export interface SimProjectile {
  id: string;
  ownerId: string;
  ownerType: 'enemy' | 'player';
  colorHex: number;
  x: number;
  z: number;
  vx: number;
  vz: number;
  radius: number;
  damage: number;
  life: number;
}

export interface EnemyArchetypeSpec {
  archetype: EnemyArchetype;
  name: string;
  maxHp: number;
  radius: number;
  moveSpeed: number;
  attackRange: number;
  attackDamage: number;
  windupDuration: number;
  cooldownDuration: number;
  telegraphRadius: number;
  xpReward: number;
  scoreReward: number;
}

export const ENEMY_SPECS: Record<EnemyArchetype, EnemyArchetypeSpec> = {
  automaton: {
    archetype: 'automaton',
    name: 'Obsidian Automaton',
    maxHp: 175,
    radius: 1.45,
    moveSpeed: 4.8,
    attackRange: 4.8,
    attackDamage: 18,
    windupDuration: 0.72,
    cooldownDuration: 1.9,
    telegraphRadius: 4.2,
    xpReward: 48,
    scoreReward: 150,
  },
  harpy: {
    archetype: 'harpy',
    name: 'Harpy Tempest-Weaver',
    maxHp: 115,
    radius: 1.15,
    moveSpeed: 6.2,
    attackRange: 19.0,
    attackDamage: 15,
    windupDuration: 0.68,
    cooldownDuration: 2.1,
    telegraphRadius: 2.0,
    xpReward: 42,
    scoreReward: 140,
  },
  stalker: {
    archetype: 'stalker',
    name: 'Stygian Stalker',
    maxHp: 130,
    radius: 1.1,
    moveSpeed: 7.4,
    attackRange: 3.8,
    attackDamage: 14,
    windupDuration: 0.54,
    cooldownDuration: 1.65,
    telegraphRadius: 2.8,
    xpReward: 44,
    scoreReward: 145,
  },
  colossus: {
    archetype: 'colossus',
    name: 'Colossus of Kronos',
    maxHp: 1150,
    radius: 2.9,
    moveSpeed: 4.5,
    attackRange: 9.0,
    attackDamage: 38,
    windupDuration: 0.88,
    cooldownDuration: 2.2,
    telegraphRadius: 8.8,
    xpReward: 320,
    scoreReward: 1200,
  },
};

export function clampAngle(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function normalize2D(x: number, z: number): Vec2 {
  const len = Math.hypot(x, z);
  if (len < 1e-6) return { x: 0, z: 1 };
  return { x: x / len, z: z / len };
}

/**
 * Resolves entity position against circular arena boundary and all stone pillars.
 */
export function resolveArenaMovement(
  x: number,
  z: number,
  entityRadius: number
): Vec2 {
  let nx = x;
  let nz = z;

  // Push outside each pillar collider
  for (let i = 0; i < ARENA_PILLARS.length; i++) {
    const p = ARENA_PILLARS[i];
    const dx = nx - p.x;
    const dz = nz - p.z;
    const dist = Math.hypot(dx, dz);
    const minDist = p.radius + entityRadius;
    if (dist < minDist) {
      if (dist < 1e-5) {
        nx = p.x + minDist;
      } else {
        const push = (minDist - dist) / dist;
        nx += dx * push;
        nz += dz * push;
      }
    }
  }

  // Clamp inside arena outer rim
  const maxDist = ARENA_RADIUS - entityRadius - 0.5;
  const r = Math.hypot(nx, nz);
  if (r > maxDist) {
    const scale = maxDist / r;
    nx *= scale;
    nz *= scale;
  }

  return { x: nx, z: nz };
}

/**
 * Returns a clean open spawn position facing inward toward the central Aether Obelisk
 * (never facing a wall or inside a pillar).
 */
export function getSafePlayerSpawn(slotIndex: number): { x: number; z: number; yaw: number } {
  // Spawn ring at radius 22m, midway between outer pillars (33.5m) and central dais (11.5m)
  const angle = (slotIndex % 8) * ((Math.PI * 2) / 8);
  const x = Math.sin(angle) * 22;
  const z = Math.cos(angle) * 22;
  // Face toward center (0, 0) where the tall Aether Obelisk landmark stands
  const yaw = Math.atan2(-x, -z);
  return { x, z, yaw };
}

export function getXpForNextLevel(level: number): number {
  return Math.round(100 + (level - 1) * 75 + Math.pow(level - 1, 1.45) * 30);
}

export function grantPlayerXp(player: SimPlayer, amount: number): boolean {
  player.xp += amount;
  let leveledUp = false;
  while (player.xp >= getXpForNextLevel(player.level)) {
    player.xp -= getXpForNextLevel(player.level);
    player.level += 1;
    leveledUp = true;
    const base = GODS[player.godId].stats;
    player.maxHp = Math.round(base.maxHp * (1 + (player.level - 1) * 0.1));
    player.maxMana = Math.round(base.maxMana * (1 + (player.level - 1) * 0.06));
    player.hp = Math.min(player.maxHp, player.hp + Math.round(player.maxHp * 0.35));
    player.mana = player.maxMana;
  }
  return leveledUp;
}

export function computeDamage(
  attackerGod: GodId,
  attackerLevel: number,
  skillMultiplier: number,
  comboStep: number,
  defenderArmor: number
): { damage: number; isCrit: boolean } {
  const basePower = GODS[attackerGod].stats.attackPower * (1 + (attackerLevel - 1) * 0.12);
  const comboBonus = comboStep === 2 ? 1.25 : 1.0;
  const isCrit = comboStep === 2 || skillMultiplier >= 2.2;
  const raw = basePower * skillMultiplier * comboBonus;
  const mitigated = raw * (1 - Math.min(0.65, Math.max(0, defenderArmor)));
  return {
    damage: Math.max(1, Math.round(mitigated)),
    isCrit,
  };
}

export function isTargetInCone(
  originX: number,
  originZ: number,
  facingYaw: number,
  targetX: number,
  targetZ: number,
  targetRadius: number,
  range: number,
  coneAngleRad: number
): boolean {
  const dx = targetX - originX;
  const dz = targetZ - originZ;
  const dist = Math.hypot(dx, dz);
  if (dist > range + targetRadius) return false;
  if (dist < targetRadius + 0.8) return true;
  const angleToTarget = Math.atan2(dx, dz);
  const diff = Math.abs(clampAngle(angleToTarget - facingYaw));
  return diff <= coneAngleRad * 0.5;
}

export function isTargetInLine(
  originX: number,
  originZ: number,
  facingYaw: number,
  targetX: number,
  targetZ: number,
  targetRadius: number,
  length: number,
  halfWidth: number
): boolean {
  const dirX = Math.sin(facingYaw);
  const dirZ = Math.cos(facingYaw);
  const relX = targetX - originX;
  const relZ = targetZ - originZ;
  const along = relX * dirX + relZ * dirZ;
  if (along < -targetRadius || along > length + targetRadius) return false;
  const perp = Math.abs(relX * dirZ - relZ * dirX);
  return perp <= halfWidth + targetRadius;
}

export function isTargetInRadius(
  centerX: number,
  centerZ: number,
  targetX: number,
  targetZ: number,
  targetRadius: number,
  radius: number
): boolean {
  return Math.hypot(targetX - centerX, targetZ - centerZ) <= radius + targetRadius;
}

export interface EnemyStepEvent {
  type: 'melee_slam' | 'ranged_bolt' | 'windup_start';
  enemyId: string;
  x: number;
  z: number;
  targetX: number;
  targetZ: number;
  radius: number;
  damage: number;
  archetype: EnemyArchetype;
}

/**
 * Distinct enemy AI policies with fair crowd attack token pooling (max concurrent attackers).
 */
export function stepEnemyAI(
  enemy: SimEnemy,
  players: SimPlayer[],
  dt: number,
  activeTokenCount: { count: number; max: number },
  difficultyScale: number
): EnemyStepEvent | null {
  if (enemy.koTimer > 0) {
    enemy.koTimer = Math.max(0, enemy.koTimer - dt);
    enemy.vx *= Math.max(0, 1 - dt * 5);
    enemy.vz *= Math.max(0, 1 - dt * 5);
    return null;
  }

  if (enemy.hitFlashTimer > 0) {
    enemy.hitFlashTimer = Math.max(0, enemy.hitFlashTimer - dt);
  }

  // Find nearest alive player
  let nearest: SimPlayer | null = null;
  let nearestDist = Infinity;
  for (const p of players) {
    if (!p.alive) continue;
    const d = Math.hypot(p.x - enemy.x, p.z - enemy.z);
    if (d < nearestDist) {
      nearestDist = d;
      nearest = p;
    }
  }

  if (!nearest) {
    enemy.aiState = 'idle';
    enemy.vx = 0;
    enemy.vz = 0;
    if (enemy.hasAttackToken) {
      enemy.hasAttackToken = false;
      activeTokenCount.count = Math.max(0, activeTokenCount.count - 1);
    }
    return null;
  }

  enemy.targetPlayerId = nearest.id;
  const dx = nearest.x - enemy.x;
  const dz = nearest.z - enemy.z;
  const dist = Math.max(0.001, nearestDist);
  const dirX = dx / dist;
  const dirZ = dz / dist;
  const desiredYaw = Math.atan2(dx, dz);

  // State machine transitions
  if (enemy.aiState === 'windup') {
    enemy.vx *= Math.max(0, 1 - dt * 8);
    enemy.vz *= Math.max(0, 1 - dt * 8);
    enemy.stateTimer -= dt;
    // Track slowly during early windup for ranged harpy, lock ground spot for melee slam
    if (enemy.archetype === 'harpy') {
      enemy.yaw = desiredYaw;
      enemy.telegraphX = nearest.x;
      enemy.telegraphZ = nearest.z;
    }
    if (enemy.stateTimer <= 0) {
      enemy.aiState = 'recover';
      enemy.stateTimer = enemy.cooldownDuration / Math.max(1, 0.85 + difficultyScale * 0.15);
      if (enemy.hasAttackToken) {
        enemy.hasAttackToken = false;
        activeTokenCount.count = Math.max(0, activeTokenCount.count - 1);
      }
      const scaledDamage = Math.round(enemy.attackDamage * (1 + (difficultyScale - 1) * 0.14));
      if (enemy.archetype === 'harpy') {
        return {
          type: 'ranged_bolt',
          enemyId: enemy.id,
          x: enemy.x,
          z: enemy.z,
          targetX: enemy.telegraphX,
          targetZ: enemy.telegraphZ,
          radius: enemy.telegraphRadius,
          damage: scaledDamage,
          archetype: enemy.archetype,
        };
      }
      return {
        type: 'melee_slam',
        enemyId: enemy.id,
        x: enemy.telegraphX,
        z: enemy.telegraphZ,
        targetX: enemy.telegraphX,
        targetZ: enemy.telegraphZ,
        radius: enemy.telegraphRadius,
        damage: scaledDamage,
        archetype: enemy.archetype,
      };
    }
    return null;
  }

  if (enemy.aiState === 'recover') {
    enemy.stateTimer -= dt;
    // Slight tactical backstep for stalker/harpy during recovery
    if (enemy.archetype === 'stalker' || enemy.archetype === 'harpy') {
      const strafeX = -dirZ * enemy.strafeSign;
      const strafeZ = dirX * enemy.strafeSign;
      enemy.vx = (strafeX * 0.7 - dirX * 0.35) * enemy.moveSpeed * 0.55;
      enemy.vz = (strafeZ * 0.7 - dirZ * 0.35) * enemy.moveSpeed * 0.55;
    } else {
      enemy.vx *= Math.max(0, 1 - dt * 6);
      enemy.vz *= Math.max(0, 1 - dt * 6);
    }
    enemy.yaw = desiredYaw;
    const pos = resolveArenaMovement(enemy.x + enemy.vx * dt, enemy.z + enemy.vz * dt, enemy.radius);
    enemy.x = pos.x;
    enemy.z = pos.z;
    if (enemy.stateTimer <= 0) {
      enemy.aiState = 'approach';
    }
    return null;
  }

  // Movement policies per archetype
  const speed = enemy.moveSpeed * (1 + (difficultyScale - 1) * 0.08);
  enemy.yaw = desiredYaw;

  let canStartAttack = false;

  if (enemy.archetype === 'harpy') {
    // Ranged Kiter policy: keeps 12m - 17m distance and circles player
    const preferredMin = 11.5;
    const preferredMax = 17.0;
    const strafeX = -dirZ * enemy.strafeSign;
    const strafeZ = dirX * enemy.strafeSign;
    let radial = 0;
    if (dist < preferredMin) radial = -0.85;
    else if (dist > preferredMax) radial = 0.85;
    const move = normalize2D(dirX * radial + strafeX * 0.75, dirZ * radial + strafeZ * 0.75);
    enemy.vx = move.x * speed;
    enemy.vz = move.z * speed;
    enemy.aiState = 'strafe';
    if (dist <= enemy.attackRange && dist >= 5.5) {
      canStartAttack = true;
    }
  } else if (enemy.archetype === 'stalker') {
    // Flanker/Orbiter policy: spirals inward rapidly before lunging
    const strafeX = -dirZ * enemy.strafeSign;
    const strafeZ = dirX * enemy.strafeSign;
    const spiralWeight = dist > 7.5 ? 0.55 : 0.3;
    const move = normalize2D(dirX * 0.85 + strafeX * spiralWeight, dirZ * 0.85 + strafeZ * spiralWeight);
    enemy.vx = move.x * speed;
    enemy.vz = move.z * speed;
    enemy.aiState = dist > 6.5 ? 'strafe' : 'approach';
    if (dist <= enemy.attackRange) {
      canStartAttack = true;
    }
  } else {
    // Automaton & Colossus: Heavy Frontline Charger policy
    enemy.vx = dirX * speed;
    enemy.vz = dirZ * speed;
    enemy.aiState = 'approach';
    if (dist <= enemy.attackRange) {
      canStartAttack = true;
    }
  }

  const nextPos = resolveArenaMovement(
    enemy.x + enemy.vx * dt,
    enemy.z + enemy.vz * dt,
    enemy.radius
  );
  enemy.x = nextPos.x;
  enemy.z = nextPos.z;

  // Enforce fair crowd attack token pool (bosses always bypass crowd cap)
  const canTakeToken =
    enemy.archetype === 'colossus' || activeTokenCount.count < activeTokenCount.max;

  if (canStartAttack && canTakeToken) {
    enemy.aiState = 'windup';
    enemy.stateTimer = enemy.windupDuration;
    if (enemy.archetype !== 'colossus') {
      enemy.hasAttackToken = true;
      activeTokenCount.count += 1;
    }
    if (enemy.archetype === 'colossus') {
      // Boss slams centered on self with huge shockwave ring
      enemy.telegraphX = enemy.x;
      enemy.telegraphZ = enemy.z;
    } else if (enemy.archetype === 'harpy') {
      enemy.telegraphX = nearest.x;
      enemy.telegraphZ = nearest.z;
    } else {
      // Melee lunge/slam projects slightly ahead toward the player
      const lead = Math.min(dist, 2.2);
      enemy.telegraphX = enemy.x + dirX * lead;
      enemy.telegraphZ = enemy.z + dirZ * lead;
    }
    return {
      type: 'windup_start',
      enemyId: enemy.id,
      x: enemy.telegraphX,
      z: enemy.telegraphZ,
      targetX: nearest.x,
      targetZ: nearest.z,
      radius: enemy.telegraphRadius,
      damage: enemy.attackDamage,
      archetype: enemy.archetype,
    };
  }

  return null;
}

export function createSimPlayer(id: string, name: string, godId: GodId, slotIndex: number): SimPlayer {
  const god = GODS[godId];
  const spawn = getSafePlayerSpawn(slotIndex);
  return {
    id,
    name: name.trim().slice(0, 18) || `${god.name} Champion`,
    godId,
    x: spawn.x,
    z: spawn.z,
    vx: 0,
    vz: 0,
    yaw: spawn.yaw,
    hp: god.stats.maxHp,
    maxHp: god.stats.maxHp,
    mana: god.stats.maxMana,
    maxMana: god.stats.maxMana,
    level: 1,
    xp: 0,
    kills: 0,
    score: 0,
    comboCount: 0,
    comboStep: 0,
    lastComboAt: 0,
    alive: true,
    respawnTimer: 0,
    invulnTimer: 3.0,
    dashCooldown: 0,
    cooldowns: { primary: 0, q: 0, e: 0, r: 0 },
    actionAnim: 'idle',
    actionTimer: 0,
  };
}

export function createSimEnemy(
  id: string,
  archetype: EnemyArchetype,
  x: number,
  z: number,
  difficultyScale = 1
): SimEnemy {
  const spec = ENEMY_SPECS[archetype];
  const safe = resolveArenaMovement(x, z, spec.radius);
  const scaledHp = Math.round(spec.maxHp * (1 + (difficultyScale - 1) * 0.22));
  return {
    id,
    archetype,
    name: spec.name,
    x: safe.x,
    z: safe.z,
    vx: 0,
    vz: 0,
    yaw: Math.atan2(-safe.x, -safe.z),
    hp: scaledHp,
    maxHp: scaledHp,
    radius: spec.radius,
    moveSpeed: spec.moveSpeed,
    attackRange: spec.attackRange,
    attackDamage: spec.attackDamage,
    windupDuration: spec.windupDuration,
    cooldownDuration: spec.cooldownDuration,
    xpReward: spec.xpReward,
    scoreReward: spec.scoreReward,
    aiState: 'approach',
    stateTimer: 0,
    targetPlayerId: null,
    strafeSign: Math.random() > 0.5 ? 1 : -1,
    telegraphX: safe.x,
    telegraphZ: safe.z,
    telegraphRadius: spec.telegraphRadius,
    hasAttackToken: false,
    hitFlashTimer: 0,
    koTimer: 0,
  };
}
