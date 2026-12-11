import { useCallback, useEffect, useRef, useState } from 'react';
import type { GodId, SkillSlot } from './game/gods';
import type { ChatMessage } from './game/protocol';
import { MultiplayerClient } from './game/multiplayerClient';
import { soundEngine } from './game/audio';
import { GameEngine, type GamePhase, type HudFrameState } from './game/scene/GameEngine';
import { TitleOverlay } from './components/TitleOverlay';
import { GameHud } from './components/GameHud';

const INITIAL_HUD: HudFrameState = {
  phase: 'title',
  localPlayer: null,
  players: [],
  enemies: [],
  boss: null,
  wave: 1,
  pvpEnabled: false,
  bossNextIn: 24,
  projectedLabels: [],
  floatingDamages: [],
  connected: false,
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const mpRef = useRef<MultiplayerClient | null>(null);

  const [phase, setPhase] = useState<GamePhase>('title');
  const [selectedGod, setSelectedGod] = useState<GodId>('poseidon');
  const [playerName, setPlayerName] = useState<string>('Olympian');
  const [hud, setHud] = useState<HudFrameState>(INITIAL_HUD);
  const [muted, setMuted] = useState(false);
  const [rosterOpen, setRosterOpen] = useState(false);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [killFeed, setKillFeed] = useState<Array<{ id: number; text: string }>>([]);

  const phaseRef = useRef<GamePhase>('title');
  const selectedGodRef = useRef<GodId>('poseidon');
  const playerNameRef = useRef<string>('Olympian');
  const killFeedSeqRef = useRef(1);

  phaseRef.current = phase;
  selectedGodRef.current = selectedGod;
  playerNameRef.current = playerName;

  // Mirror game state to document.body.dataset.state for deterministic testability
  useEffect(() => {
    document.body.dataset.state = phase;
  }, [phase]);

  const enterRealm = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setPhase('playing');
    setRosterOpen(false);
    document.body.dataset.state = 'playing';
    engineRef.current?.setPhase('playing');
    mpRef.current?.connect(playerNameRef.current || 'Olympian', selectedGodRef.current);
  }, []);

  // Mount Three.js GameEngine and WebSocket MultiplayerClient ONCE
  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    const mp = new MultiplayerClient({
      onWelcome: (playerId, snapshot, chat) => {
        engineRef.current?.setLocalPlayerId(playerId);
        engineRef.current?.applySnapshot(snapshot);
        setChatMessages(chat);
      },
      onSnapshot: (snapshot) => {
        engineRef.current?.applySnapshot(snapshot);
      },
      onVfx: (event) => {
        engineRef.current?.handleVfxEvent(event);
      },
      onHit: (hit) => {
        engineRef.current?.handleHitFeedback(hit);
      },
      onChat: (msg) => {
        setChatMessages((prev) => [...prev.slice(-30), msg]);
      },
      onKillFeed: (killerName, victimName) => {
        const id = killFeedSeqRef.current++;
        setKillFeed((prev) => [...prev.slice(-4), { id, text: `${killerName} vanquished ${victimName}` }]);
      },
      onStatusChange: (connected) => {
        engineRef.current?.setConnected(connected);
      },
    });
    mpRef.current = mp;

    const engine = new GameEngine(mountEl, {
      onHudUpdate: (nextHud) => setHud(nextHud),
      onMoveInput: (x, z, vx, vz, yaw) => mp.sendMove(x, z, vx, vz, yaw),
      onSkillInput: (slot, yaw, tx, tz) => mp.sendSkill(slot, yaw, tx, tz),
      onDashInput: (yaw) => mp.sendDash(yaw),
      onPhaseRequest: (nextPhase) => {
        setPhase(nextPhase);
        engine.setPhase(nextPhase);
      },
    });
    engineRef.current = engine;

    // Support ?autostart=1 to jump directly into active Olympus gameplay
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      const urlGod = params.get('god') as GodId | null;
      if (urlGod && ['poseidon', 'zeus', 'hades', 'ares'].includes(urlGod)) {
        setSelectedGod(urlGod);
        selectedGodRef.current = urlGod;
        engine.setShowcaseGod(urlGod);
      }
      enterRealm();
    }

    return () => {
      engine.dispose();
      mp.dispose();
      engineRef.current = null;
      mpRef.current = null;
    };
  }, [enterRealm]);

  // Global keyboard shortcuts (Enter/Space on Title, Esc/P for Pause, Tab for Roster, M for Mute)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA');

      if (phaseRef.current === 'title') {
        if (!inInput && (e.code === 'Enter' || e.code === 'Space')) {
          e.preventDefault();
          enterRealm();
        }
        return;
      }

      if (inInput) return;

      if (e.code === 'Escape' || e.code === 'KeyP') {
        e.preventDefault();
        if (phaseRef.current === 'playing') {
          setRosterOpen(false);
          setPhase('paused');
          engineRef.current?.setPhase('paused');
        } else if (phaseRef.current === 'paused') {
          setPhase('playing');
          engineRef.current?.setPhase('playing');
        }
      } else if (e.code === 'Tab' && phaseRef.current === 'playing') {
        e.preventDefault();
        setRosterOpen((v) => !v);
      } else if (e.code === 'KeyM') {
        setMuted((prev) => {
          const next = !prev;
          soundEngine.setMuted(next);
          return next;
        });
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enterRealm]);

  const handleSelectGod = (godId: GodId) => {
    setSelectedGod(godId);
    engineRef.current?.setShowcaseGod(godId);
  };

  const handleSwitchGod = (godId: GodId) => {
    setSelectedGod(godId);
    engineRef.current?.setShowcaseGod(godId);
    mpRef.current?.switchGod(godId);
  };

  const handleRespawn = (godId?: GodId) => {
    const targetGod = godId ?? selectedGod;
    setSelectedGod(targetGod);
    setPhase('playing');
    document.body.dataset.state = 'playing';
    engineRef.current?.setPhase('playing');
    mpRef.current?.respawn(targetGod);
  };

  const handlePause = () => {
    setRosterOpen(false);
    setPhase('paused');
    engineRef.current?.setPhase('paused');
  };

  const handleResume = () => {
    setPhase('playing');
    engineRef.current?.setPhase('playing');
  };

  const handleReturnTitle = () => {
    setRosterOpen(false);
    setPhase('title');
    engineRef.current?.setPhase('title');
  };

  const handleToggleMute = () => {
    setMuted((prev) => {
      const next = !prev;
      soundEngine.setMuted(next);
      return next;
    });
  };

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#0b0d12]">
      {/* Isolated Full-Viewport WebGL Mount Container */}
      <div
        ref={canvasMountRef}
        data-testid="olympus-canvas-container"
        className="fixed inset-0 w-full h-full"
      />

      {/* Title Screen Overlay over Live 3D Showcase */}
      {phase === 'title' && (
        <TitleOverlay
          selectedGod={selectedGod}
          playerName={playerName}
          onlineCount={hud.players.length}
          onSelectGod={handleSelectGod}
          onChangeName={setPlayerName}
          onEnterRealm={enterRealm}
        />
      )}

      {/* Playing / Paused / Game Over HUD */}
      {phase !== 'title' && (
        <GameHud
          hud={hud}
          muted={muted}
          rosterOpen={rosterOpen}
          chatMessages={chatMessages}
          killFeed={killFeed}
          onToggleMute={handleToggleMute}
          onToggleRoster={() => setRosterOpen((v) => !v)}
          onPause={handlePause}
          onResume={handleResume}
          onReturnTitle={handleReturnTitle}
          onSwitchGod={handleSwitchGod}
          onRespawn={handleRespawn}
          onTogglePvp={() => mpRef.current?.togglePvp()}
          onSendChat={(text) => mpRef.current?.sendChat(text)}
          onCastSkill={(slot: SkillSlot) => engineRef.current?.triggerSkillFromUi(slot)}
          onCastDash={() => engineRef.current?.triggerDashFromUi()}
        />
      )}
    </main>
  );
}
