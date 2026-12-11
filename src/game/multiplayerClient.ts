import type { GodId, SkillSlot } from './gods';
import type {
  ChatMessage,
  ClientMessage,
  HitFeedback,
  ServerMessage,
  VfxBroadcast,
  WorldSnapshot,
} from './protocol';

export interface MultiplayerCallbacks {
  onWelcome: (playerId: string, snapshot: WorldSnapshot, chat: ChatMessage[]) => void;
  onSnapshot: (snapshot: WorldSnapshot) => void;
  onVfx: (event: VfxBroadcast) => void;
  onHit: (hit: HitFeedback) => void;
  onChat: (msg: ChatMessage) => void;
  onKillFeed: (killerName: string, victimName: string, godId?: GodId) => void;
  onStatusChange: (connected: boolean) => void;
}

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private callbacks: MultiplayerCallbacks;
  private reconnectTimer: number | null = null;
  private disposed = false;
  private lastJoin: { name: string; godId: GodId } | null = null;
  private lastMoveSentAt = 0;

  constructor(callbacks: MultiplayerCallbacks) {
    this.callbacks = callbacks;
  }

  public connect(name: string, godId: GodId): void {
    this.lastJoin = { name, godId };
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      if (this.ws.readyState === WebSocket.OPEN) {
        this.send({ type: 'join', name, godId });
      }
      return;
    }
    this.openSocket();
  }

  private openSocket(): void {
    if (this.disposed) return;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${protocol}//${window.location.host}/ws`;

    try {
      const ws = new WebSocket(url);
      this.ws = ws;

      ws.onopen = () => {
        this.callbacks.onStatusChange(true);
        if (this.lastJoin) {
          this.send({ type: 'join', name: this.lastJoin.name, godId: this.lastJoin.godId });
        }
      };

      ws.onmessage = (ev) => {
        let msg: ServerMessage;
        try {
          msg = JSON.parse(String(ev.data)) as ServerMessage;
        } catch {
          return;
        }
        switch (msg.type) {
          case 'welcome':
            this.callbacks.onWelcome(msg.playerId, msg.snapshot, msg.chat);
            break;
          case 'snapshot':
            this.callbacks.onSnapshot(msg.snapshot);
            break;
          case 'vfx':
            this.callbacks.onVfx(msg.event);
            break;
          case 'hit':
            this.callbacks.onHit(msg.hit);
            break;
          case 'chat':
            this.callbacks.onChat(msg.message);
            break;
          case 'kill_feed':
            this.callbacks.onKillFeed(msg.killerName, msg.victimName, msg.godId);
            break;
        }
      };

      ws.onclose = () => {
        this.callbacks.onStatusChange(false);
        this.ws = null;
        if (!this.disposed && this.lastJoin) {
          this.reconnectTimer = window.setTimeout(() => this.openSocket(), 2000);
        }
      };

      ws.onerror = () => {
        // onclose handles reconnect cleanly
      };
    } catch {
      this.callbacks.onStatusChange(false);
    }
  }

  public send(msg: ClientMessage): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  public sendMove(x: number, z: number, vx: number, vz: number, yaw: number): void {
    const now = performance.now();
    if (now - this.lastMoveSentAt < 45) return; // ~22Hz throttled delta
    this.lastMoveSentAt = now;
    this.send({ type: 'move', x, z, vx, vz, yaw });
  }

  public sendSkill(slot: SkillSlot, yaw: number, targetX: number, targetZ: number): void {
    this.send({ type: 'skill', slot, yaw, targetX, targetZ });
  }

  public sendDash(yaw: number): void {
    this.send({ type: 'dash', yaw });
  }

  public switchGod(godId: GodId): void {
    if (this.lastJoin) this.lastJoin.godId = godId;
    this.send({ type: 'switch_god', godId });
  }

  public respawn(godId?: GodId): void {
    if (godId && this.lastJoin) this.lastJoin.godId = godId;
    this.send({ type: 'respawn', godId });
  }

  public togglePvp(): void {
    this.send({ type: 'toggle_pvp' });
  }

  public sendChat(text: string): void {
    this.send({ type: 'chat', text });
  }

  public dispose(): void {
    this.disposed = true;
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }
}
