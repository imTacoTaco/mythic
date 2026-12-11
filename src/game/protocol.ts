import type { GodId, SkillSlot } from './gods';
import type { EnemyArchetype, SimEnemy, SimPlayer, SimProjectile } from './combatMath';

export interface ChatMessage {
  id: string;
  sender: string;
  godId?: GodId;
  text: string;
  system?: boolean;
  timestamp: number;
}

export interface VfxBroadcast {
  id: string;
  kind:
    | 'primary'
    | 'q'
    | 'e'
    | 'r'
    | 'dash'
    | 'enemy_slam'
    | 'enemy_windup'
    | 'level_up'
    | 'hit_impact';
  godId?: GodId;
  archetype?: EnemyArchetype;
  ownerId: string;
  x: number;
  z: number;
  yaw: number;
  targetX: number;
  targetZ: number;
  radius: number;
  comboStep?: number;
  chainTargets?: Array<{ x: number; z: number }>;
}

export interface HitFeedback {
  targetId: string;
  targetType: 'enemy' | 'player';
  x: number;
  z: number;
  damage: number;
  isCrit: boolean;
  isHeal?: boolean;
  attackerId: string;
  godId?: GodId;
}

export interface WorldSnapshot {
  serverTime: number;
  wave: number;
  pvpEnabled: boolean;
  bossNextIn: number;
  players: SimPlayer[];
  enemies: SimEnemy[];
  projectiles: SimProjectile[];
}

export type ClientMessage =
  | { type: 'join'; name: string; godId: GodId }
  | { type: 'move'; x: number; z: number; vx: number; vz: number; yaw: number }
  | { type: 'skill'; slot: SkillSlot; yaw: number; targetX: number; targetZ: number }
  | { type: 'dash'; yaw: number }
  | { type: 'switch_god'; godId: GodId }
  | { type: 'respawn'; godId?: GodId }
  | { type: 'toggle_pvp' }
  | { type: 'chat'; text: string };

export type ServerMessage =
  | {
      type: 'welcome';
      playerId: string;
      snapshot: WorldSnapshot;
      chat: ChatMessage[];
    }
  | { type: 'snapshot'; snapshot: WorldSnapshot }
  | { type: 'vfx'; event: VfxBroadcast }
  | { type: 'hit'; hit: HitFeedback }
  | { type: 'chat'; message: ChatMessage }
  | { type: 'kill_feed'; killerName: string; victimName: string; godId?: GodId };
