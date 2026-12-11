import { GOD_LIST, GODS, type GodId } from '../game/gods';
import { GodEmblemIcon, PantheonCrestSvg } from './GodIcons';

interface TitleOverlayProps {
  selectedGod: GodId;
  playerName: string;
  onlineCount: number;
  onSelectGod: (godId: GodId) => void;
  onChangeName: (name: string) => void;
  onEnterRealm: () => void;
}

export function TitleOverlay({
  selectedGod,
  playerName,
  onlineCount,
  onSelectGod,
  onChangeName,
  onEnterRealm,
}: TitleOverlayProps) {
  const activeGod = GODS[selectedGod];

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between">
      {/* Measured Left & Bottom Scrims for WCAG AA contrast over live 3D Olympus backdrop */}
      <div
        className="absolute inset-y-0 left-0 w-full md:w-[600px] pointer-events-none"
        style={{
          background:
            'linear-gradient(90deg, rgba(8,10,16,0.96) 0%, rgba(8,10,16,0.88) 66%, rgba(8,10,16,0) 100%)',
        }}
      />
      <div
        className="absolute inset-x-0 bottom-0 h-20 pointer-events-none"
        style={{
          background: 'linear-gradient(0deg, rgba(8,10,16,0.86) 0%, rgba(8,10,16,0) 100%)',
        }}
      />

      {/* Main Left-Third Lockup & God Selector */}
      <div className="relative z-10 flex-1 flex items-center px-6 sm:px-10 py-6 overflow-y-auto">
        <div className="w-full max-w-[420px] pointer-events-auto flex flex-col gap-5">
          {/* Bespoke SVG Crest + Title Lockup */}
          <div className="flex items-center gap-3.5">
            <PantheonCrestSvg className="w-12 h-12 shrink-0" />
            <div>
              <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-[0.08em] text-[#f5ead4] leading-none hud-text-shadow">
                PANTHEON
              </h1>
              <p className="text-xs sm:text-sm tracking-[0.22em] text-[#d9ad5b] uppercase mt-1.5 font-medium">
                Olympus Reckoning
              </p>
            </div>
          </div>

          {/* Quiet Unboxed Realm Metadata (Zero Pills) */}
          <div className="flex items-center gap-2 text-xs text-[#b8b2a6]">
            <span>Multiplayer 3D Action Arena</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num text-[#e6d5b8]">
              {onlineCount > 0 ? `${onlineCount} Online` : 'Olympus Realm Ready'}
            </span>
          </div>

          {/* Champion Callsign Input */}
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="champion-name"
              className="text-xs font-medium tracking-wide text-[#c8bfa9]"
            >
              Champion Name
            </label>
            <input
              id="champion-name"
              type="text"
              maxLength={18}
              value={playerName}
              onChange={(e) => onChangeName(e.target.value)}
              placeholder="Enter your name"
              className="w-full px-3.5 py-2.5 rounded-md bg-[#121620] border border-[#c9a561]/40 text-sm text-[#f7f2e8] placeholder-[#6e7482] focus:outline-none focus:border-[#e6b85c]"
            />
          </div>

          {/* Mythic God Selection Grid */}
          <div className="flex flex-col gap-2">
            <span className="text-xs font-medium tracking-wide text-[#c8bfa9]">
              Choose Your Mythic God
            </span>
            <div className="grid grid-cols-2 gap-2.5" role="radiogroup" aria-label="Mythic God">
              {GOD_LIST.map((god) => {
                const isSelected = god.id === selectedGod;
                return (
                  <button
                    key={god.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    onClick={() => onSelectGod(god.id)}
                    className={`flex items-center gap-2.5 px-3 py-2.5 rounded-md text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#1d2230] border border-[#e6b85c] text-[#fff8ea]'
                        : 'bg-[#12151e]/90 border border-white/10 text-[#b8b5ad] hover:border-[#c9a561]/50 hover:text-[#f4efe6]'
                    }`}
                  >
                    <GodEmblemIcon godId={god.id} className="w-6 h-6 shrink-0" />
                    <div className="min-w-0">
                      <div className="font-display text-sm font-bold leading-tight truncate">
                        {god.name}
                      </div>
                      <div className="text-[11px] text-[#9b968c] truncate mt-0.5">
                        {god.domain}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected God Weapon & Lore Summary */}
          <div className="pt-2 border-t border-[#c9a561]/25 flex flex-col gap-2">
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-display text-base font-bold text-[#f4ead5]">
                {activeGod.name} — {activeGod.title}
              </span>
              <span
                className="text-xs font-medium whitespace-nowrap shrink-0"
                style={{ color: activeGod.primaryColor }}
              >
                {activeGod.weaponName}
              </span>
            </div>
            <p className="text-xs leading-relaxed text-[#bdb7aa]">
              {activeGod.loreBrief}
            </p>
            <div className="grid grid-cols-3 gap-2 text-[11px] text-[#d9d2c4] pt-1">
              <div>
                <span className="text-[#8e8a80] block">Q Ability</span>
                <span className="font-medium truncate block">{activeGod.skills.q.name}</span>
              </div>
              <div>
                <span className="text-[#8e8a80] block">E Ability</span>
                <span className="font-medium truncate block">{activeGod.skills.e.name}</span>
              </div>
              <div>
                <span className="text-[#8e8a80] block">R Ultimate</span>
                <span className="font-medium truncate block">{activeGod.skills.r.name}</span>
              </div>
            </div>
          </div>

          {/* Single Primary CTA */}
          <button
            type="button"
            data-start="true"
            onClick={onEnterRealm}
            className="w-full py-3.5 px-6 rounded-md font-display text-sm sm:text-base font-bold tracking-[0.12em] uppercase bg-[#d9a648] hover:bg-[#e6b85c] active:bg-[#c59338] text-[#111318] transition-colors cursor-pointer shadow-lg"
          >
            Enter Olympus
          </button>
        </div>
      </div>

      {/* Bottom Safe-Margin Single Flat Control Hint */}
      <div className="relative z-10 px-6 pb-4 text-center md:text-left md:pl-10">
        <p className="text-xs text-[#c7c0b3]/90 hud-text-shadow">
          WASD Move · LMB / J Combo · Q / E / R Mythic Skills · Space Dash · Right-Drag Orbit · Esc Pause
        </p>
      </div>
    </div>
  );
}
