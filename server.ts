import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import { GODS, type GodId, type SkillSlot } from './src/game/gods';
import {
  ARENA_RADIUS,
  DASH_COOLDOWN,
  DASH_DISTANCE,
  PLAYER_RADIUS,
  computeDamage,
  createSimEnemy,
  createSimPlayer,
  getSafePlayerSpawn,
  grantPlayerXp,
  isTargetInCone,
  isTargetInLine,
  isTargetInRadius,
  normalize2D,
  resolveArenaMovement,
  stepEnemyAI,
  type EnemyArchetype,
  type SimEnemy,
  type SimPlayer,
  type SimProjectile,
} from './src/game/combatMath';
import type {
  ChatMessage,
  ClientMessage,
  HitFeedback,
  ServerMessage,
  VfxBroadcast,
  WorldSnapshot,
} from './src/game/protocol';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

// Authoritative Olympus Realm State
const players = new Map<string, SimPlayer>();
const sockets = new Map<string, WebSocket>();
const enemies = new Map<string, SimEnemy>();
const projectiles = new Map<string, SimProjectile>();
const chatHistory: ChatMessage[] = [];

let nextEntitySeq = 1;
let joinSlotCounter = 0;
let pvpEnabled = false;
let wave = 1;
let bossSpawnCountdown = 24; // World Boss arrives quickly so players experience epic fights
let enemySpawnTimer = 1.5;

const ATTACK_TOKEN_POOL = { count: 0, max: 2 };

function makeId(prefix: string): string {
  return `${prefix}_${nextEntitySeq++}`;
}

function sendJson(ws: WebSocket, msg: ServerMessage): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function broadcast(msg: ServerMessage): void {
  const payload = JSON.stringify(msg);
  for (const ws of sockets.values()) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(payload);
    }
  }
}

function pushSystemChat(text: string): void {
  const msg: ChatMessage = {
    id: makeId('msg'),
    sender: 'Olympus',
    text,
    system: true,
    timestamp: Date.now(),
  };
  chatHistory.push(msg);
  if (chatHistory.length > 32) chatHistory.shift();
  broadcast({ type: 'chat', message: msg });
}

function buildSnapshot(): WorldSnapshot {
  return {
    serverTime: Date.now(),
    wave,
    pvpEnabled,
    bossNextIn: Math.max(0, Math.ceil(bossSpawnCountdown)),
    players: Array.from(players.values()),
    enemies: Array.from(enemies.values()),
    projectiles: Array.from(projectiles.values()),
  };
}

function getActiveBoss(): SimEnemy | undefined {
  for (const e of enemies.values()) {
    if (e.archetype === 'colossus' && e.koTimer <= 0 && e.hp > 0) return e;
  }
  return undefined;
}

function spawnWaveEnemy(archetype: EnemyArchetype): void {
  const angle = Math.random() * Math.PI * 2;
  const dist = archetype === 'colossus' ? 4.5 : 22 + Math.random() * 19;
  const x = Math.cos(angle) * dist;
  const z = Math.sin(angle) * dist;
  const diffScale = 1 + (wave - 1) * 0.18 + Math.max(0, players.size - 1) * 0.25;
  const enemy = createSimEnemy(makeId('en'), archetype, x, z, diffScale);
  enemies.set(enemy.id, enemy);
}

function seedInitialEnemies(): void {
  if (enemies.size > 0) return;
  const initialPlan: Array<{ archetype: EnemyArchetype; x: number; z: number }> = [
    { archetype: 'automaton', x: -11, z: -12 },
    { archetype: 'harpy', x: 14, z: -16 },
    { archetype: 'stalker', x: 0, z: -22 },
    { archetype: 'automaton', x: -24, z: -4 },
    { archetype: 'harpy', x: 24, z: -2 },
  ];
  for (const item of initialPlan) {
    const e = createSimEnemy(makeId('en'), item.archetype, item.x, item.z, 1);
    enemies.set(e.id, e);
  }
}

function damageEnemy(
  attacker: SimPlayer,
  enemy: SimEnemy,
  damage: number,
  isCrit: boolean,
  knockback: number,
  originX: number,
  originZ: number,
  lifestealRatio?: number
): void {
  if (enemy.koTimer > 0 || enemy.hp <= 0) return;
  enemy.hp = Math.max(0, enemy.hp - damage);
  enemy.hitFlashTimer = 0.1;

  // Apply knockback / pull impulse
  const dir = normalize2D(enemy.x - originX, enemy.z - originZ);
  const knockResistance = enemy.archetype === 'colossus' ? 0.18 : 1.0;
  const next = resolveArenaMovement(
    enemy.x + dir.x * knockback * 0.22 * knockResistance,
    enemy.z + dir.z * knockback * 0.22 * knockResistance,
    enemy.radius
  );
  enemy.x = next.x;
  enemy.z = next.z;

  const hit: HitFeedback = {
    targetId: enemy.id,
    targetType: 'enemy',
    x: enemy.x,
    z: enemy.z,
    damage,
    isCrit,
    attackerId: attacker.id,
    godId: attacker.godId,
  };
  broadcast({ type: 'hit', hit });

  // Lifesteal for Hades
  if (lifestealRatio && lifestealRatio > 0 && attacker.alive) {
    const heal = Math.max(2, Math.round(damage * lifestealRatio));
    attacker.hp = Math.min(attacker.maxHp, attacker.hp + heal);
    broadcast({
      type: 'hit',
      hit: {
        targetId: attacker.id,
        targetType: 'player',
        x: attacker.x,
        z: attacker.z,
        damage: heal,
        isCrit: false,
        isHeal: true,
        attackerId: attacker.id,
        godId: attacker.godId,
      },
    });
  }

  attacker.comboCount += 1;
  attacker.lastComboAt = Date.now();

  if (enemy.hp <= 0) {
    enemy.koTimer = 0.45;
    if (enemy.hasAttackToken) {
      enemy.hasAttackToken = false;
      ATTACK_TOKEN_POOL.count = Math.max(0, ATTACK_TOKEN_POOL.count - 1);
    }
    attacker.kills += 1;
    attacker.score += enemy.scoreReward;
    const leveled = grantPlayerXp(attacker, enemy.xpReward);
    if (leveled) {
      broadcast({
        type: 'vfx',
        event: {
          id: makeId('vfx'),
          kind: 'level_up',
          godId: attacker.godId,
          ownerId: attacker.id,
          x: attacker.x,
          z: attacker.z,
          yaw: attacker.yaw,
          targetX: attacker.x,
          targetZ: attacker.z,
          radius: 5.5,
        },
      });
    }
    broadcast({
      type: 'kill_feed',
      killerName: attacker.name,
      victimName: enemy.name,
      godId: attacker.godId,
    });
    if (enemy.archetype === 'colossus') {
      wave += 1;
      bossSpawnCountdown = 32;
      pushSystemChat(`${attacker.name} shattered the Colossus of Kronos! Wave ${wave} begins.`);
      // Reward all alive co-op champions in the realm
      for (const p of players.values()) {
        if (p.id !== attacker.id && p.alive) {
          p.score += 350;
          grantPlayerXp(p, 120);
        }
      }
    }
  }
}

function damagePlayer(
  victim: SimPlayer,
  damage: number,
  isCrit: boolean,
  attackerId: string,
  attackerName: string,
  attackerGod?: GodId
): void {
  if (!victim.alive || victim.invulnTimer > 0) return;
  const armor = GODS[victim.godId].stats.armor;
  const finalDmg = Math.max(1, Math.round(damage * (1 - armor)));
  victim.hp = Math.max(0, victim.hp - finalDmg);
  broadcast({
    type: 'hit',
    hit: {
      targetId: victim.id,
      targetType: 'player',
      x: victim.x,
      z: victim.z,
      damage: finalDmg,
      isCrit,
      attackerId,
      godId: attackerGod,
    },
  });

  if (victim.hp <= 0) {
    victim.alive = false;
    victim.actionAnim = 'dead';
    victim.respawnTimer = 4.5;
    victim.comboCount = 0;
    const killerPlayer = players.get(attackerId);
    if (killerPlayer) {
      killerPlayer.kills += 1;
      killerPlayer.score += 300;
      grantPlayerXp(killerPlayer, 95);
    }
    broadcast({
      type: 'kill_feed',
      killerName: attackerName,
      victimName: victim.name,
      godId: attackerGod,
    });
  }
}

function executePlayerSkill(
  player: SimPlayer,
  slot: SkillSlot,
  yaw: number,
  targetX: number,
  targetZ: number
): void {
  if (!player.alive) return;
  const god = GODS[player.godId];
  const skill = god.skills[slot];
  if (!skill) return;
  if (player.cooldowns[slot] > 0.05) return;
  if (player.mana < skill.manaCost) return;

  player.mana = Math.max(0, player.mana - skill.manaCost);
  player.cooldowns[slot] = skill.cooldown;
  player.yaw = yaw;
  player.actionAnim = slot;
  player.actionTimer = skill.duration;

  let comboStep = 0;
  if (slot === 'primary') {
    const now = Date.now();
    if (now - player.lastComboAt < 1200) {
      player.comboStep = (player.comboStep + 1) % 3;
    } else {
      player.comboStep = 0;
    }
    comboStep = player.comboStep;
    player.lastComboAt = now;
  }

  const originX = player.x;
  const originZ = player.z;
  const dirX = Math.sin(yaw);
  const dirZ = Math.cos(yaw);

  let vfxTargetX = originX + dirX * Math.max(4, skill.range);
  let vfxTargetZ = originZ + dirZ * Math.max(4, skill.range);
  const chainTargets: Array<{ x: number; z: number }> = [];

  if (skill.shape === 'aoe') {
    const dx = targetX - originX;
    const dz = targetZ - originZ;
    const dist = Math.hypot(dx, dz);
    const clampedDist = Math.min(skill.range, dist > 0.5 ? dist : skill.range * 0.72);
    const nd = dist > 0.5 ? { x: dx / dist, z: dz / dist } : { x: dirX, z: dirZ };
    const clamped = resolveArenaMovement(
      originX + nd.x * clampedDist,
      originZ + nd.z * clampedDist,
      1.0
    );
    vfxTargetX = clamped.x;
    vfxTargetZ = clamped.z;
    // Ares Volcanic Slam leaps to target!
    if (player.godId === 'ares' && slot === 'e') {
      player.x = clamped.x;
      player.z = clamped.z;
      player.invulnTimer = Math.max(player.invulnTimer, 0.35);
    }
  } else if (skill.shape === 'dash_nova' && skill.dashDistance) {
    const dest = resolveArenaMovement(
      originX + dirX * skill.dashDistance,
      originZ + dirZ * skill.dashDistance,
      PLAYER_RADIUS
    );
    player.x = dest.x;
    player.z = dest.z;
    player.invulnTimer = Math.max(player.invulnTimer, 0.42);
    vfxTargetX = dest.x;
    vfxTargetZ = dest.z;
  }

  const { damage, isCrit } = computeDamage(
    player.godId,
    player.level,
    skill.damageMultiplier,
    comboStep,
    0.08
  );

  // Collect enemy hits according to skill shape
  if (skill.shape === 'chain') {
    // Zeus Chain Bolt: arcs across up to 4 nearest targets within forward reach
    const candidates: Array<{ enemy: SimEnemy; dist: number }> = [];
    for (const enemy of enemies.values()) {
      if (enemy.koTimer > 0 || enemy.hp <= 0) continue;
      if (
        isTargetInCone(
          originX,
          originZ,
          yaw,
          enemy.x,
          enemy.z,
          enemy.radius,
          skill.range,
          Math.PI * 0.72
        ) ||
        isTargetInRadius(originX, originZ, enemy.x, enemy.z, enemy.radius, 8.5)
      ) {
        candidates.push({
          enemy,
          dist: Math.hypot(enemy.x - originX, enemy.z - originZ),
        });
      }
    }
    candidates.sort((a, b) => a.dist - b.dist);
    const hitList = candidates.slice(0, 4);
    for (const item of hitList) {
      chainTargets.push({ x: item.enemy.x, z: item.enemy.z });
      damageEnemy(
        player,
        item.enemy,
        damage,
        isCrit,
        skill.knockback,
        originX,
        originZ,
        skill.lifestealRatio
      );
    }
    if (hitList.length > 0) {
      vfxTargetX = hitList[0].enemy.x;
      vfxTargetZ = hitList[0].enemy.z;
    }
  } else {
    for (const enemy of enemies.values()) {
      if (enemy.koTimer > 0 || enemy.hp <= 0) continue;
      let hit = false;
      if (skill.shape === 'cone') {
        hit = isTargetInCone(
          originX,
          originZ,
          yaw,
          enemy.x,
          enemy.z,
          enemy.radius,
          skill.range,
          skill.coneAngleRad ?? Math.PI * 0.65
        );
      } else if (skill.shape === 'line') {
        hit = isTargetInLine(
          originX,
          originZ,
          yaw,
          enemy.x,
          enemy.z,
          enemy.radius,
          skill.range,
          skill.radius
        );
      } else if (skill.shape === 'aoe') {
        hit = isTargetInRadius(
          vfxTargetX,
          vfxTargetZ,
          enemy.x,
          enemy.z,
          enemy.radius,
          skill.radius
        );
      } else if (skill.shape === 'dash_nova') {
        hit =
          isTargetInRadius(vfxTargetX, vfxTargetZ, enemy.x, enemy.z, enemy.radius, skill.radius) ||
          isTargetInLine(
            originX,
            originZ,
            yaw,
            enemy.x,
            enemy.z,
            enemy.radius,
            skill.dashDistance ?? 9,
            2.4
          );
      } else if (skill.shape === 'whirlpool') {
        hit = isTargetInRadius(player.x, player.z, enemy.x, enemy.z, enemy.radius, skill.radius);
      }
      if (hit) {
        damageEnemy(
          player,
          enemy,
          damage,
          isCrit,
          skill.knockback,
          player.x,
          player.z,
          skill.lifestealRatio
        );
      }
    }
  }

  // PvP player hits when PvP is enabled in the realm
  if (pvpEnabled) {
    for (const other of players.values()) {
      if (other.id === player.id || !other.alive) continue;
      let hit = false;
      if (skill.shape === 'cone') {
        hit = isTargetInCone(
          originX,
          originZ,
          yaw,
          other.x,
          other.z,
          PLAYER_RADIUS,
          skill.range,
          skill.coneAngleRad ?? Math.PI * 0.65
        );
      } else if (skill.shape === 'line') {
        hit = isTargetInLine(
          originX,
          originZ,
          yaw,
          other.x,
          other.z,
          PLAYER_RADIUS,
          skill.range,
          skill.radius
        );
      } else if (skill.shape === 'aoe' || skill.shape === 'dash_nova') {
        hit = isTargetInRadius(
          vfxTargetX,
          vfxTargetZ,
          other.x,
          other.z,
          PLAYER_RADIUS,
          skill.radius
        );
      } else if (skill.shape === 'whirlpool' || skill.shape === 'chain') {
        hit = isTargetInRadius(player.x, player.z, other.x, other.z, PLAYER_RADIUS, skill.radius);
      }
      if (hit) {
        damagePlayer(other, Math.round(damage * 0.65), isCrit, player.id, player.name, player.godId);
      }
    }
  }

  const vfxEvent: VfxBroadcast = {
    id: makeId('vfx'),
    kind: slot,
    godId: player.godId,
    ownerId: player.id,
    x: originX,
    z: originZ,
    yaw,
    targetX: vfxTargetX,
    targetZ: vfxTargetZ,
    radius: skill.radius,
    comboStep,
    chainTargets: chainTargets.length > 0 ? chainTargets : undefined,
  };
  broadcast({ type: 'vfx', event: vfxEvent });
}

function tickWorld(dt: number): void {
  const playerList = Array.from(players.values());

  // Tick players (cooldowns, mana regen, passive out-of-combat regen, respawns)
  for (const p of playerList) {
    const stats = GODS[p.godId].stats;
    p.cooldowns.primary = Math.max(0, p.cooldowns.primary - dt);
    p.cooldowns.q = Math.max(0, p.cooldowns.q - dt);
    p.cooldowns.e = Math.max(0, p.cooldowns.e - dt);
    p.cooldowns.r = Math.max(0, p.cooldowns.r - dt);
    p.dashCooldown = Math.max(0, p.dashCooldown - dt);
    p.invulnTimer = Math.max(0, p.invulnTimer - dt);

    if (p.actionTimer > 0) {
      p.actionTimer = Math.max(0, p.actionTimer - dt);
      if (p.actionTimer <= 0 && p.alive) {
        p.actionAnim = Math.hypot(p.vx, p.vz) > 0.5 ? 'run' : 'idle';
      }
    }

    if (p.alive) {
      p.mana = Math.min(p.maxMana, p.mana + stats.manaRegen * dt);
      if (Date.now() - p.lastComboAt > 4000) {
        p.comboCount = 0;
      }
    } else if (p.respawnTimer > 0) {
      p.respawnTimer = Math.max(0, p.respawnTimer - dt);
    }
  }

  // Only advance active combat spawning when at least one player is connected
  if (playerList.length > 0) {
    seedInitialEnemies();

    // Maintain healthy enemy population with wave-scaled variety
    const livingMinions = Array.from(enemies.values()).filter(
      (e) => e.archetype !== 'colossus' && e.koTimer <= 0
    ).length;
    const targetMinions = Math.min(10, 5 + wave + Math.min(3, playerList.length - 1));
    enemySpawnTimer -= dt;
    if (enemySpawnTimer <= 0 && livingMinions < targetMinions) {
      enemySpawnTimer = Math.max(1.8, 3.6 - wave * 0.25);
      const roll = Math.random();
      const archetype: EnemyArchetype =
        roll < 0.38 ? 'automaton' : roll < 0.7 ? 'harpy' : 'stalker';
      spawnWaveEnemy(archetype);
    }

    // World Boss timer
    if (!getActiveBoss()) {
      bossSpawnCountdown -= dt;
      if (bossSpawnCountdown <= 0) {
        spawnWaveEnemy('colossus');
        pushSystemChat('The Colossus of Kronos has risen at the Sanctum Dais!');
      }
    }
  }

  // Tick enemy AI (scale concurrent attack token pool gently with wave)
  ATTACK_TOKEN_POOL.max = Math.min(4, 1 + wave);
  const diffScale = 1 + (wave - 1) * 0.16;
  for (const [id, enemy] of enemies.entries()) {
    const prevKo = enemy.koTimer;
    const ev = stepEnemyAI(enemy, playerList, dt, ATTACK_TOKEN_POOL, diffScale);
    if (prevKo > 0 && enemy.koTimer <= 0) {
      enemies.delete(id);
      continue;
    }
    if (!ev) continue;

    if (ev.type === 'windup_start') {
      broadcast({
        type: 'vfx',
        event: {
          id: makeId('vfx'),
          kind: 'enemy_windup',
          archetype: ev.archetype,
          ownerId: ev.enemyId,
          x: ev.x,
          z: ev.z,
          yaw: enemy.yaw,
          targetX: ev.targetX,
          targetZ: ev.targetZ,
          radius: ev.radius,
        },
      });
    } else if (ev.type === 'melee_slam') {
      broadcast({
        type: 'vfx',
        event: {
          id: makeId('vfx'),
          kind: 'enemy_slam',
          archetype: ev.archetype,
          ownerId: ev.enemyId,
          x: ev.x,
          z: ev.z,
          yaw: enemy.yaw,
          targetX: ev.targetX,
          targetZ: ev.targetZ,
          radius: ev.radius,
        },
      });
      for (const p of playerList) {
        if (!p.alive) continue;
        if (isTargetInRadius(ev.x, ev.z, p.x, p.z, PLAYER_RADIUS, ev.radius)) {
          damagePlayer(p, ev.damage, ev.archetype === 'colossus', enemy.id, enemy.name);
        }
      }
    } else if (ev.type === 'ranged_bolt') {
      const dir = normalize2D(ev.targetX - ev.x, ev.targetZ - ev.z);
      const bolt: SimProjectile = {
        id: makeId('proj'),
        ownerId: enemy.id,
        ownerType: 'enemy',
        colorHex: 0xb14cff,
        x: ev.x + dir.x * 1.4,
        z: ev.z + dir.z * 1.4,
        vx: dir.x * 19.5,
        vz: dir.z * 19.5,
        radius: 0.75,
        damage: ev.damage,
        life: 2.6,
      };
      projectiles.set(bolt.id, bolt);
    }
  }

  // Tick projectiles
  for (const [id, proj] of projectiles.entries()) {
    proj.life -= dt;
    proj.x += proj.vx * dt;
    proj.z += proj.vz * dt;
    if (proj.life <= 0 || Math.hypot(proj.x, proj.z) > ARENA_RADIUS + 2) {
      projectiles.delete(id);
      continue;
    }
    if (proj.ownerType === 'enemy') {
      let consumed = false;
      for (const p of playerList) {
        if (!p.alive) continue;
        if (isTargetInRadius(proj.x, proj.z, p.x, p.z, PLAYER_RADIUS, proj.radius)) {
          damagePlayer(p, proj.damage, false, proj.ownerId, 'Harpy Tempest-Weaver');
          consumed = true;
          break;
        }
      }
      if (consumed) projectiles.delete(id);
    }
  }

  if (sockets.size > 0) {
    broadcast({ type: 'snapshot', snapshot: buildSnapshot() });
  }
}

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      players: players.size,
      enemies: enemies.size,
      wave,
      pvpEnabled,
    });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({ server: httpServer, path: '/ws' });

  wss.on('connection', (ws) => {
    const playerId = makeId('god');
    sockets.set(playerId, ws);

    ws.on('message', (raw) => {
      let msg: ClientMessage;
      try {
        msg = JSON.parse(String(raw)) as ClientMessage;
      } catch {
        return;
      }

      if (msg.type === 'join') {
        const godId: GodId = GODS[msg.godId] ? msg.godId : 'poseidon';
        const existing = players.get(playerId);
        if (!existing) {
          const player = createSimPlayer(playerId, msg.name, godId, joinSlotCounter++);
          players.set(playerId, player);
          seedInitialEnemies();
          // Ensure enemies never ambush right on top of a newly joining champion
          for (const enemy of enemies.values()) {
            const dist = Math.hypot(enemy.x - player.x, enemy.z - player.z);
            if (dist < 17) {
              const push = normalize2D(enemy.x - player.x, enemy.z - player.z);
              const pushed = resolveArenaMovement(
                player.x + push.x * 19,
                player.z + push.z * 19,
                enemy.radius
              );
              enemy.x = pushed.x;
              enemy.z = pushed.z;
            }
          }
          pushSystemChat(`${player.name} descended as ${GODS[godId].name}.`);
        } else {
          existing.name = msg.name.trim().slice(0, 18) || existing.name;
          existing.godId = godId;
        }
        sendJson(ws, {
          type: 'welcome',
          playerId,
          snapshot: buildSnapshot(),
          chat: chatHistory,
        });
        return;
      }

      const player = players.get(playerId);
      if (!player) return;

      if (msg.type === 'move' && player.alive) {
        const clamped = resolveArenaMovement(msg.x, msg.z, PLAYER_RADIUS);
        // Anti-teleport sanity clamp while allowing smooth optimistic responsiveness
        const stepDist = Math.hypot(clamped.x - player.x, clamped.z - player.z);
        if (stepDist < 16) {
          player.x = clamped.x;
          player.z = clamped.z;
        }
        player.vx = Number.isFinite(msg.vx) ? Math.max(-24, Math.min(24, msg.vx)) : 0;
        player.vz = Number.isFinite(msg.vz) ? Math.max(-24, Math.min(24, msg.vz)) : 0;
        player.yaw = Number.isFinite(msg.yaw) ? msg.yaw : player.yaw;
        if (player.actionTimer <= 0) {
          player.actionAnim = Math.hypot(player.vx, player.vz) > 0.6 ? 'run' : 'idle';
        }
      } else if (msg.type === 'skill') {
        executePlayerSkill(player, msg.slot, msg.yaw, msg.targetX, msg.targetZ);
      } else if (msg.type === 'dash' && player.alive) {
        if (player.dashCooldown <= 0.05) {
          const ox = player.x;
          const oz = player.z;
          const dest = resolveArenaMovement(
            ox + Math.sin(msg.yaw) * DASH_DISTANCE,
            oz + Math.cos(msg.yaw) * DASH_DISTANCE,
            PLAYER_RADIUS
          );
          player.x = dest.x;
          player.z = dest.z;
          player.yaw = msg.yaw;
          player.dashCooldown = DASH_COOLDOWN;
          player.invulnTimer = Math.max(player.invulnTimer, 0.36);
          player.actionAnim = 'dash';
          player.actionTimer = 0.28;
          broadcast({
            type: 'vfx',
            event: {
              id: makeId('vfx'),
              kind: 'dash',
              godId: player.godId,
              ownerId: player.id,
              x: ox,
              z: oz,
              yaw: msg.yaw,
              targetX: dest.x,
              targetZ: dest.z,
              radius: 2.2,
            },
          });
        }
      } else if (msg.type === 'switch_god') {
        const nextGod: GodId = GODS[msg.godId] ? msg.godId : player.godId;
        player.godId = nextGod;
        const base = GODS[nextGod].stats;
        player.maxHp = Math.round(base.maxHp * (1 + (player.level - 1) * 0.1));
        player.maxMana = Math.round(base.maxMana * (1 + (player.level - 1) * 0.06));
        player.hp = player.maxHp;
        player.mana = player.maxMana;
        player.cooldowns = { primary: 0, q: 0, e: 0, r: 0 };
        pushSystemChat(`${player.name} invoked the aspect of ${GODS[nextGod].name}.`);
      } else if (msg.type === 'respawn') {
        const nextGod: GodId = msg.godId && GODS[msg.godId] ? msg.godId : player.godId;
        player.godId = nextGod;
        const spawn = getSafePlayerSpawn(joinSlotCounter++);
        const base = GODS[nextGod].stats;
        player.x = spawn.x;
        player.z = spawn.z;
        player.yaw = spawn.yaw;
        player.maxHp = Math.round(base.maxHp * (1 + (player.level - 1) * 0.1));
        player.maxMana = Math.round(base.maxMana * (1 + (player.level - 1) * 0.06));
        player.hp = player.maxHp;
        player.mana = player.maxMana;
        player.alive = true;
        player.respawnTimer = 0;
        player.invulnTimer = 2.0;
        player.actionAnim = 'idle';
        player.actionTimer = 0;
        player.cooldowns = { primary: 0, q: 0, e: 0, r: 0 };
      } else if (msg.type === 'toggle_pvp') {
        pvpEnabled = !pvpEnabled;
        pushSystemChat(
          pvpEnabled
            ? `${player.name} enabled Realm PvP Duels — Gods may strike one another!`
            : `${player.name} restored Co-op Pact — Gods stand united against Olympus foes.`
        );
      } else if (msg.type === 'chat') {
        const clean = String(msg.text || '').trim().slice(0, 140);
        if (!clean) return;
        const chatMsg: ChatMessage = {
          id: makeId('msg'),
          sender: player.name,
          godId: player.godId,
          text: clean,
          timestamp: Date.now(),
        };
        chatHistory.push(chatMsg);
        if (chatHistory.length > 32) chatHistory.shift();
        broadcast({ type: 'chat', message: chatMsg });
      }
    });

    ws.on('close', () => {
      const leaving = players.get(playerId);
      sockets.delete(playerId);
      players.delete(playerId);
      if (leaving) {
        pushSystemChat(`${leaving.name} departed Mount Olympus.`);
      }
    });
  });

  // 20Hz authoritative simulation tick
  const TICK_MS = 50;
  setInterval(() => tickWorld(TICK_MS / 1000), TICK_MS);

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Pantheon: Olympus Reckoning server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Pantheon server:', err);
  process.exit(1);
});
