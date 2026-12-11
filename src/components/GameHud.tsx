import { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX, Pause, Users, MessageSquare, Swords, Shield } from 'lucide-react';
import { GOD_LIST, GODS, type GodId, type SkillSlot } from '../game/gods';
import { ARENA_PILLARS, ARENA_RADIUS, DASH_COOLDOWN, getXpForNextLevel } from '../game/combatMath';
import type { ChatMessage } from '../game/protocol';
import type { HudFrameState } from '../game/scene/GameEngine';
import { GodEmblemIcon, SkillGlyphIcon } from './GodIcons';

interface GameHudProps {
  hud: HudFrameState;
  muted: boolean;
  rosterOpen: boolean;
  chatMessages: ChatMessage[];
  killFeed: Array<{ id: number; text: string }>;
  onToggleMute: () => void;
  onToggleRoster: () => void;
  onPause: () => void;
  onResume: () => void;
  onReturnTitle: () => void;
  onSwitchGod: (godId: GodId) => void;
  onRespawn: (godId?: GodId) => void;
  onTogglePvp: () => void;
  onSendChat: (text: string) => void;
  onCastSkill: (slot: SkillSlot) => void;
  onCastDash: () => void;
}

export function GameHud({
  hud,
  muted,
  rosterOpen,
  chatMessages,
  killFeed,
  onToggleMute,
  onToggleRoster,
  onPause,
  onResume,
  onReturnTitle,
  onSwitchGod,
  onRespawn,
  onTogglePvp,
  onSendChat,
  onCastSkill,
  onCastDash,
}: GameHudProps) {
  const me = hud.localPlayer;
  const god = me ? GODS[me.godId] : GODS.poseidon;
  const [ghostHpRatio, setGhostHpRatio] = useState(1);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatDraft, setChatDraft] = useState('');
  const [respawnGod, setRespawnGod] = useState<GodId>(me?.godId ?? 'poseidon');
  const prevHpRatioRef = useRef(1);

  const hpRatio = me ? Math.max(0, Math.min(1, me.hp / Math.max(1, me.maxHp))) : 1;
  const manaRatio = me ? Math.max(0, Math.min(1, me.mana / Math.max(1, me.maxMana))) : 1;
  const xpNeeded = me ? getXpForNextLevel(me.level) : 100;
  const xpRatio = me ? Math.max(0, Math.min(1, me.xp / Math.max(1, xpNeeded))) : 0;

  // Delayed trailing damage ghost bar
  useEffect(() => {
    if (hpRatio < prevHpRatioRef.current) {
      const timer = window.setTimeout(() => setGhostHpRatio(hpRatio), 320);
      prevHpRatioRef.current = hpRatio;
      return () => clearTimeout(timer);
    } else {
      setGhostHpRatio(hpRatio);
      prevHpRatioRef.current = hpRatio;
    }
  }, [hpRatio]);

  useEffect(() => {
    if (me?.godId) setRespawnGod(me.godId);
  }, [me?.godId]);

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatDraft.trim()) return;
    onSendChat(chatDraft.trim());
    setChatDraft('');
  };

  const lowHpCritical = hud.phase === 'playing' && me && me.alive && hpRatio < 0.28;

  return (
    <div className="fixed inset-0 z-20 pointer-events-none select-none overflow-hidden">
      {/* Low HP Critical Peripheral Vignette */}
      {lowHpCritical && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            boxShadow: 'inset 0 0 110px rgba(205, 32, 48, 0.58)',
          }}
        />
      )}

      {/* Projected 3D World Overhead Health Bars & Floating Damage Numbers */}
      {hud.phase === 'playing' && (
        <div className="fixed inset-0 pointer-events-none overflow-hidden">
          {hud.projectedLabels.map((lbl) => (
            <div
              key={lbl.id}
              style={{
                transform: `translate(${Math.round(lbl.x)}px, ${Math.round(lbl.y)}px) translate(-50%, -100%)`,
              }}
              className="absolute top-0 left-0 flex flex-col items-center"
            >
              <span className="text-[11px] font-semibold tracking-wide text-[#f6efe2] hud-text-shadow whitespace-nowrap">
                {lbl.isPlayer && lbl.level ? `Lv.${lbl.level} ` : ''}
                {lbl.name}
              </span>
              <div
                className={`${
                  lbl.isBoss ? 'w-28 h-2' : 'w-16 h-1.5'
                } bg-[#101218]/90 border border-black/80 mt-0.5 overflow-hidden`}
              >
                <div
                  className="h-full"
                  style={{
                    width: `${Math.round(lbl.hpRatio * 100)}%`,
                    backgroundColor: lbl.accentColor,
                  }}
                />
              </div>
            </div>
          ))}

          {hud.floatingDamages.map((dmg) => (
            <div
              key={dmg.id}
              style={{
                transform: `translate(${Math.round(dmg.x)}px, ${Math.round(dmg.y)}px) translate(-50%, -50%)`,
                opacity: dmg.opacity,
              }}
              className={`absolute top-0 left-0 font-mono-num font-bold hud-text-shadow ${
                dmg.isHeal
                  ? 'text-sm text-[#51cf66]'
                  : dmg.isCrit
                  ? 'text-xl text-[#ffd43b]'
                  : 'text-sm text-[#fff4e6]'
              }`}
            >
              {dmg.isHeal ? `+${dmg.amount}` : dmg.amount}
            </div>
          ))}
        </div>
      )}

      {/* TOP-LEFT CLUSTER: Vitality Plate, Mana & Champion Progression */}
      {me && (
        <div className="fixed top-4 left-4 pointer-events-auto mythic-panel rounded-md px-3.5 py-2.5 w-[276px]">
          <div className="flex items-center justify-between gap-2 mb-2">
            <div className="flex items-center gap-2 min-w-0">
              <GodEmblemIcon godId={me.godId} className="w-6 h-6 shrink-0" />
              <div className="min-w-0">
                <div className="font-display text-sm font-bold text-[#f5ead4] leading-none truncate">
                  {me.name}
                </div>
                <div className="text-[11px] text-[#b4ad9e] mt-0.5 flex items-center gap-1.5">
                  <span>{god.name}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-num text-[#e6c27a]">Lv.{me.level}</span>
                </div>
              </div>
            </div>
            <div className="text-right shrink-0">
              <div className="font-mono-num text-sm font-bold text-[#f5ead4] leading-none">
                {Math.round(me.score)}
              </div>
              <div className="text-[10px] uppercase tracking-wider text-[#9d9689] mt-0.5">
                Wave {hud.wave} · {me.kills} KO
              </div>
            </div>
          </div>

          {/* Health Bar with Trailing Damage Ghost Bar */}
          <div className="relative h-3.5 bg-[#1b1f29] border border-[#c9a561]/35 overflow-hidden">
            <div
              className="absolute inset-y-0 left-0 bg-[#f08c00]/75 transition-[width] duration-300"
              style={{ width: `${Math.round(ghostHpRatio * 100)}%` }}
            />
            <div
              className="absolute inset-y-0 left-0 bg-[#c92a2a] transition-[width] duration-75"
              style={{ width: `${Math.round(hpRatio * 100)}%` }}
            />
            <div className="relative z-10 flex items-center justify-between px-1.5 h-full text-[10px] font-mono-num font-bold text-white hud-text-shadow">
              <span>HP</span>
              <span>
                {Math.round(me.hp)} / {Math.round(me.maxHp)}
              </span>
            </div>
          </div>

          {/* Divine Mana Bar */}
          <div className="relative h-2.5 bg-[#161a24] border border-white/10 mt-1.5 overflow-hidden">
            <div
              className="absolute inset-y-0 left-0 transition-[width] duration-75"
              style={{
                width: `${Math.round(manaRatio * 100)}%`,
                backgroundColor: god.primaryColor,
              }}
            />
            <div className="relative z-10 flex items-center justify-between px-1.5 h-full text-[9px] font-mono-num font-bold text-white hud-text-shadow">
              <span>AETHER</span>
              <span>
                {Math.round(me.mana)} / {Math.round(me.maxMana)}
              </span>
            </div>
          </div>

          {/* Slim XP Bar */}
          <div className="h-1 bg-[#161a24] mt-1.5 overflow-hidden">
            <div
              className="h-full bg-[#e6b85c]"
              style={{ width: `${Math.round(xpRatio * 100)}%` }}
            />
          </div>
        </div>
      )}

      {/* TOP-CENTER: Active World Boss Health Bar OR Boss Arrival Countdown + Combo Counter */}
      <div className="fixed top-4 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5 pointer-events-none">
        {hud.boss ? (
          <div className="mythic-panel rounded-md px-4 py-2 w-[320px] sm:w-[400px]">
            <div className="flex items-center justify-between text-xs mb-1">
              <span className="font-display font-bold tracking-wider text-[#ff922b] uppercase">
                {hud.boss.name}
              </span>
              <span className="font-mono-num text-[#f4efe6]">
                {Math.round(hud.boss.hp)} / {Math.round(hud.boss.maxHp)}
              </span>
            </div>
            <div className="h-2.5 bg-[#1a1418] border border-[#ff6b2b]/50 overflow-hidden">
              <div
                className="h-full bg-[#e8590c] transition-[width] duration-100"
                style={{
                  width: `${Math.round(
                    Math.max(0, Math.min(100, (hud.boss.hp / Math.max(1, hud.boss.maxHp)) * 100))
                  )}%`,
                }}
              />
            </div>
          </div>
        ) : (
          <div className="text-xs font-medium text-[#e4dac6] hud-text-shadow">
            <span>{hud.pvpEnabled ? 'PvP Realm' : 'Co-op Realm'}</span>
            <span className="mx-2 text-[#c9a561]" aria-hidden="true">
              ·
            </span>
            <span className="font-mono-num">
              {hud.bossNextIn > 0
                ? `Colossus in ${hud.bossNextIn}s`
                : 'Colossus Awakening'}
            </span>
            <span className="mx-2 text-[#c9a561]" aria-hidden="true">
              ·
            </span>
            <span className="font-mono-num">{hud.players.length} Online</span>
          </div>
        )}

        {me && me.comboCount >= 2 && hud.phase === 'playing' && (
          <div className="font-display text-xl font-bold tracking-wider text-[#ffd43b] hud-text-shadow">
            {me.comboCount}x COMBO
          </div>
        )}
      </div>

      {/* TOP-RIGHT CLUSTER: Utility Icon Buttons + Live Arena Minimap */}
      <div className="fixed top-4 right-4 flex flex-col items-end gap-2.5">
        <div className="flex items-center gap-1.5 pointer-events-auto">
          <button
            type="button"
            tabIndex={-1}
            aria-label={muted ? 'Unmute Audio' : 'Mute Audio'}
            title="Mute / Unmute [M]"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            className="w-9 h-9 mythic-panel rounded-md flex items-center justify-center text-[#e6d7ba] hover:border-[#e6b85c] cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <button
            type="button"
            tabIndex={-1}
            aria-label="Realm Roster"
            title="Realm Roster [Tab]"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleRoster();
            }}
            className="w-9 h-9 mythic-panel rounded-md flex items-center justify-center text-[#e6d7ba] hover:border-[#e6b85c] cursor-pointer"
          >
            <Users className="w-4 h-4" />
          </button>
          <button
            type="button"
            tabIndex={-1}
            aria-label="Pause Game"
            title="Pause [P / Esc]"
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            className="w-9 h-9 mythic-panel rounded-md flex items-center justify-center text-[#e6d7ba] hover:border-[#e6b85c] cursor-pointer"
          >
            <Pause className="w-4 h-4" />
          </button>
        </div>

        {/* Live Spatial Arena Minimap */}
        <div
          className="mythic-panel rounded-full p-1.5 hidden sm:block"
          aria-label="Olympus Arena Minimap"
        >
          <svg viewBox="-56 -56 112 112" className="w-[104px] h-[104px]">
            <circle cx="0" cy="0" r={ARENA_RADIUS} fill="#141822" stroke="#c9a561" strokeWidth="1.8" />
            <circle cx="0" cy="0" r="33.5" fill="none" stroke="#c9a561" strokeOpacity="0.22" strokeWidth="1" />
            <circle cx="0" cy="0" r="11.5" fill="#1e2432" stroke="#c9a561" strokeOpacity="0.45" strokeWidth="1" />
            {/* Actual Doric Pillars */}
            {ARENA_PILLARS.map((p, idx) => (
              <circle key={idx} cx={p.x} cy={p.z} r="2.3" fill="#9a9386" />
            ))}
            {/* Enemies & World Boss */}
            {hud.enemies
              .filter((e) => e.koTimer <= 0 && e.hp > 0)
              .map((e) => (
                <circle
                  key={e.id}
                  cx={e.x}
                  cy={e.z}
                  r={e.archetype === 'colossus' ? 4.4 : 2.3}
                  fill={e.archetype === 'colossus' ? '#ff922b' : '#fa5252'}
                />
              ))}
            {/* Multiplayer Gods */}
            {hud.players
              .filter((p) => p.alive)
              .map((p) => {
                const isSelf = me && p.id === me.id;
                return (
                  <circle
                    key={p.id}
                    cx={p.x}
                    cy={p.z}
                    r={isSelf ? 3.5 : 2.8}
                    fill={isSelf ? '#ffffff' : GODS[p.godId].primaryColor}
                    stroke="#0b0d12"
                    strokeWidth="1"
                  />
                );
              })}
          </svg>
        </div>

        {/* Quiet Kill Feed */}
        {killFeed.length > 0 && (
          <div className="hidden md:flex flex-col items-end gap-1 mt-1">
            {killFeed.slice(-3).map((item) => (
              <div
                key={item.id}
                className="text-[11px] text-[#e6dfd1] hud-text-shadow px-2 py-0.5 bg-[#0e1017]/75 rounded"
              >
                {item.text}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* BOTTOM-LEFT: Collapsible Live Multiplayer Realm Chat */}
      <div className="fixed bottom-4 left-4 pointer-events-auto hidden md:flex flex-col items-start gap-1.5 max-w-[280px]">
        {chatOpen ? (
          <div className="mythic-panel rounded-md p-2.5 w-[275px]">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[11px] font-semibold tracking-wide text-[#d9ad5b]">
                Realm Chat
              </span>
              <button
                type="button"
                tabIndex={-1}
                onClick={() => setChatOpen(false)}
                className="text-[11px] text-[#a6a095] hover:text-white cursor-pointer"
              >
                Hide
              </button>
            </div>
            <div className="max-h-28 overflow-y-auto flex flex-col gap-1 text-[11px] mb-2">
              {chatMessages.slice(-8).map((m) => (
                <div key={m.id} className={m.system ? 'text-[#d9ad5b]' : 'text-[#e5dfd3]'}>
                  {!m.system && <span className="font-semibold text-white">{m.sender}: </span>}
                  <span>{m.text}</span>
                </div>
              ))}
            </div>
            <form onSubmit={handleChatSubmit} className="flex gap-1.5">
              <input
                type="text"
                value={chatDraft}
                onChange={(e) => setChatDraft(e.target.value)}
                placeholder="Message realm..."
                maxLength={120}
                className="flex-1 min-w-0 px-2 py-1 text-xs bg-[#181c27] border border-white/15 rounded text-white placeholder-[#7d8494] focus:outline-none focus:border-[#d9ad5b]"
              />
              <button
                type="submit"
                className="px-2.5 py-1 text-xs font-medium bg-[#d9a648] text-[#111318] rounded cursor-pointer"
              >
                Send
              </button>
            </form>
          </div>
        ) : (
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              setChatOpen(true);
            }}
            className="mythic-panel rounded-md px-3 py-1.5 flex items-center gap-2 text-xs text-[#d6cec0] hover:border-[#e6b85c] cursor-pointer"
          >
            <MessageSquare className="w-3.5 h-3.5 text-[#d9ad5b]" />
            <span>Realm Chat</span>
          </button>
        )}
      </div>

      {/* BOTTOM-CENTER: Unified God-of-War Mythic Ability Dock */}
      {me && hud.phase === 'playing' && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 pointer-events-auto mythic-panel rounded-md px-3 py-2 flex items-center gap-2">
          {(['primary', 'q', 'e', 'r'] as SkillSlot[]).map((slot) => {
            const sk = god.skills[slot];
            const cd = me.cooldowns[slot] ?? 0;
            const onCooldown = cd > 0.05;
            const lowMana = me.mana < sk.manaCost;
            const cdPct = Math.min(100, (cd / Math.max(0.1, sk.cooldown)) * 100);

            return (
              <button
                key={slot}
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onCastSkill(slot);
                }}
                title={`${sk.name} — ${sk.role}${sk.manaCost ? ` (${sk.manaCost} Aether)` : ''}`}
                className={`relative w-[64px] sm:w-[74px] h-[64px] sm:h-[68px] rounded bg-[#141824] border flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer overflow-hidden ${
                  onCooldown || lowMana
                    ? 'border-white/10 opacity-75'
                    : 'border-[#c9a561]/55 hover:border-[#f0c775]'
                }`}
              >
                {/* Cooldown Sweep Overlay */}
                {onCooldown && (
                  <div
                    className="absolute bottom-0 inset-x-0 bg-black/70 pointer-events-none"
                    style={{ height: `${cdPct}%` }}
                  />
                )}
                <span className="absolute top-1 left-1.5 text-[10px] font-mono-num font-bold text-[#e6c27a]">
                  {sk.keyLabel}
                </span>
                {sk.manaCost > 0 && (
                  <span className="absolute top-1 right-1.5 text-[9px] font-mono-num text-[#74c0fc]">
                    {sk.manaCost}
                  </span>
                )}
                <SkillGlyphIcon godId={me.godId} slot={slot} className="w-6 h-6 mt-1.5" />
                <span className="text-[10px] text-[#e8e1d4] leading-none truncate max-w-[90%] px-1">
                  {onCooldown ? `${cd.toFixed(1)}s` : sk.name.split(' ')[0]}
                </span>
              </button>
            );
          })}

          {/* Dash Slot */}
          {(() => {
            const dashCd = me.dashCooldown ?? 0;
            const dashReady = dashCd <= 0.05;
            const dashPct = Math.min(100, (dashCd / DASH_COOLDOWN) * 100);
            return (
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onCastDash();
                }}
                title="Olympian Dash — Evade with brief invulnerability [Space]"
                className={`relative w-[58px] sm:w-[66px] h-[64px] sm:h-[68px] rounded bg-[#141824] border flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer overflow-hidden ${
                  dashReady ? 'border-[#c9a561]/45 hover:border-[#f0c775]' : 'border-white/10 opacity-70'
                }`}
              >
                {!dashReady && (
                  <div
                    className="absolute bottom-0 inset-x-0 bg-black/70 pointer-events-none"
                    style={{ height: `${dashPct}%` }}
                  />
                )}
                <span className="absolute top-1 left-1.5 text-[9px] font-mono-num font-bold text-[#c7c0b3]">
                  SPC
                </span>
                <SkillGlyphIcon godId={me.godId} slot="dash" className="w-5 h-5 mt-1.5" />
                <span className="text-[10px] text-[#d6cec0] leading-none">
                  {dashReady ? 'Dash' : `${dashCd.toFixed(1)}s`}
                </span>
              </button>
            );
          })()}
        </div>
      )}

      {/* REALM ROSTER MODAL ([Tab]) */}
      {rosterOpen && hud.phase === 'playing' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/55 pointer-events-auto p-4">
          <div className="mythic-panel-solid rounded-md w-full max-w-[520px] p-5">
            <div className="flex items-center justify-between pb-3 border-b border-[#c9a561]/30">
              <div>
                <h2 className="font-display text-lg font-bold text-[#f5ead4]">
                  Olympus Realm Roster
                </h2>
                <p className="text-xs text-[#aaa396] mt-0.5">
                  Wave {hud.wave} · {hud.players.length} Connected Champions
                </p>
              </div>
              <button
                type="button"
                onClick={onTogglePvp}
                className="px-3 py-1.5 rounded text-xs font-semibold flex items-center gap-1.5 border border-[#c9a561]/50 bg-[#1a1f2c] hover:bg-[#23293a] text-[#f5ead4] cursor-pointer"
              >
                {hud.pvpEnabled ? (
                  <>
                    <Swords className="w-3.5 h-3.5 text-[#ff6b6b]" />
                    <span>PvP Active</span>
                  </>
                ) : (
                  <>
                    <Shield className="w-3.5 h-3.5 text-[#51cf66]" />
                    <span>Co-op Pact</span>
                  </>
                )}
              </button>
            </div>

            <div className="mt-3 flex flex-col divide-y divide-white/10 max-h-64 overflow-y-auto">
              {[...hud.players]
                .sort((a, b) => b.score - a.score)
                .map((p) => (
                  <div key={p.id} className="py-2 flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <GodEmblemIcon godId={p.godId} className="w-5 h-5 shrink-0" />
                      <span className="font-semibold text-[#f5ead4] truncate">{p.name}</span>
                      <span className="text-[#9e988c]">
                        {GODS[p.godId].name} · Lv.{p.level}
                      </span>
                    </div>
                    <div className="font-mono-num text-[#e6c27a] shrink-0">
                      {p.kills} KO · {Math.round(p.score)} pts
                    </div>
                  </div>
                ))}
            </div>

            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={onToggleRoster}
                className="px-4 py-2 rounded text-xs font-semibold bg-[#d9a648] text-[#111318] hover:bg-[#e6b85c] cursor-pointer"
              >
                Close Roster
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PAUSE MODAL */}
      {hud.phase === 'paused' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/65 pointer-events-auto p-4">
          <div className="mythic-panel-solid rounded-md w-full max-w-[420px] p-6 flex flex-col gap-4">
            <div className="text-center">
              <h2 className="font-display text-2xl font-bold tracking-wider text-[#f5ead4]">
                PAUSED
              </h2>
              <p className="text-xs text-[#aba496] mt-1">
                Switch your Mythic God or adjust Realm rules at any time.
              </p>
            </div>

            {/* Instant Mid-Session God Switcher */}
            <div>
              <div className="text-xs font-medium text-[#c9bfa9] mb-2">Invoke Another God</div>
              <div className="grid grid-cols-2 gap-2">
                {GOD_LIST.map((g) => {
                  const active = me?.godId === g.id;
                  return (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => onSwitchGod(g.id)}
                      className={`px-3 py-2 rounded flex items-center gap-2 text-xs font-medium border cursor-pointer ${
                        active
                          ? 'bg-[#202636] border-[#e6b85c] text-white'
                          : 'bg-[#141822] border-white/10 text-[#b8b3a8] hover:border-[#c9a561]/50'
                      }`}
                    >
                      <GodEmblemIcon godId={g.id} className="w-5 h-5 shrink-0" />
                      <span>{g.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={onTogglePvp}
              className="w-full py-2.5 px-4 rounded text-xs font-semibold border border-[#c9a561]/40 bg-[#171c28] hover:bg-[#202738] text-[#f4efe6] flex items-center justify-center gap-2 cursor-pointer"
            >
              {hud.pvpEnabled ? (
                <>
                  <Swords className="w-4 h-4 text-[#ff6b6b]" />
                  <span>Realm Mode: PvP Duels Enabled (Click for Co-op)</span>
                </>
              ) : (
                <>
                  <Shield className="w-4 h-4 text-[#51cf66]" />
                  <span>Realm Mode: Co-op Pact (Click to Enable PvP)</span>
                </>
              )}
            </button>

            <div className="flex flex-col gap-2 pt-1">
              <button
                type="button"
                onClick={onResume}
                className="w-full py-3 rounded font-display text-sm font-bold tracking-wider uppercase bg-[#d9a648] hover:bg-[#e6b85c] text-[#111318] cursor-pointer"
              >
                Resume Battle
              </button>
              <button
                type="button"
                onClick={onReturnTitle}
                className="w-full py-2.5 rounded text-xs font-semibold bg-[#181c26] hover:bg-[#232938] border border-white/15 text-[#d7d0c2] cursor-pointer"
              >
                Return to Title
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DEFEAT / RESPAWN MODAL */}
      {hud.phase === 'gameover' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/72 pointer-events-auto p-4">
          <div className="mythic-panel-solid rounded-md w-full max-w-[440px] p-6 flex flex-col gap-5">
            <div className="text-center">
              <h2 className="font-display text-2xl font-bold tracking-wider text-[#ff6b6b]">
                FALLEN IN OLYMPUS
              </h2>
              <p className="text-xs text-[#b5ae9f] mt-1">
                Your divine spark endures. Re-enter the arena and reclaim the Sanctum.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2.5 text-center">
              <div className="bg-[#151924] border border-white/10 rounded py-2.5 px-2">
                <div className="font-mono-num text-lg font-bold text-[#f5ead4]">
                  {hud.wave}
                </div>
                <div className="text-[10px] uppercase tracking-wider text-[#999386]">Wave</div>
              </div>
              <div className="bg-[#151924] border border-white/10 rounded py-2.5 px-2">
                <div className="font-mono-num text-lg font-bold text-[#f5ead4]">
                  {me?.kills ?? 0}
                </div>
                <div className="text-[10px] uppercase tracking-wider text-[#999386]">
                  Vanquished
                </div>
              </div>
              <div className="bg-[#151924] border border-white/10 rounded py-2.5 px-2">
                <div className="font-mono-num text-lg font-bold text-[#e6c27a]">
                  {Math.round(me?.score ?? 0)}
                </div>
                <div className="text-[10px] uppercase tracking-wider text-[#999386]">Score</div>
              </div>
            </div>

            <div>
              <div className="text-xs font-medium text-[#c9bfa9] mb-2">Respawn As</div>
              <div className="grid grid-cols-4 gap-1.5">
                {GOD_LIST.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setRespawnGod(g.id)}
                    className={`py-2 px-1 rounded flex flex-col items-center gap-1 text-[11px] border cursor-pointer ${
                      respawnGod === g.id
                        ? 'bg-[#222838] border-[#e6b85c] text-white'
                        : 'bg-[#141822] border-white/10 text-[#aaa498]'
                    }`}
                  >
                    <GodEmblemIcon godId={g.id} className="w-5 h-5" />
                    <span>{g.name}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <button
                type="button"
                data-start="true"
                onClick={() => onRespawn(respawnGod)}
                className="w-full py-3 rounded font-display text-sm font-bold tracking-wider uppercase bg-[#d9a648] hover:bg-[#e6b85c] text-[#111318] cursor-pointer"
              >
                Rise Again
              </button>
              <button
                type="button"
                onClick={onReturnTitle}
                className="w-full py-2.5 rounded text-xs font-semibold bg-[#181c26] hover:bg-[#232938] border border-white/15 text-[#d7d0c2] cursor-pointer"
              >
                Return to Title
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
