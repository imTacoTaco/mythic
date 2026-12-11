import type { GodId, SkillSlot } from '../game/gods';

export function PantheonCrestSvg({ className = 'w-11 h-11' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
      <path
        d="M32 4L56 16V34C56 47.5 45.2 56.5 32 60C18.8 56.5 8 47.5 8 34V16L32 4Z"
        fill="#141821"
        stroke="#D9AD5B"
        strokeWidth="2.5"
      />
      <path
        d="M32 10L50 19.2V33.6C50 43.8 41.8 51 32 54C22.2 51 14 43.8 14 33.6V19.2L32 10Z"
        stroke="#D9AD5B"
        strokeOpacity="0.45"
        strokeWidth="1.2"
      />
      {/* Stylized Olympus Temple Pediment & Sun Spear */}
      <path d="M20 26L32 18L44 26H20Z" fill="#E6C27A" />
      <path d="M23 29V42M29 29V42M35 29V42M41 29V42" stroke="#F4DFB0" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M19 44H45" stroke="#D9AD5B" strokeWidth="2.8" strokeLinecap="round" />
      <circle cx="32" cy="14" r="2.4" fill="#FFF3C4" />
    </svg>
  );
}

export function GodEmblemIcon({
  godId,
  className = 'w-6 h-6',
}: {
  godId: GodId;
  className?: string;
}) {
  if (godId === 'poseidon') {
    return (
      <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
        <path
          d="M12 21V4M12 4L9.5 7.5M12 4L14.5 7.5M6 7V11C6 13.8 8.7 15 12 15C15.3 15 18 13.8 18 11V7M6 7L4.5 9.5M18 7L19.5 9.5"
          stroke="#091318"
          strokeWidth="3.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M12 21V4M12 4L9.5 7.5M12 4L14.5 7.5M6 7V11C6 13.8 8.7 15 12 15C15.3 15 18 13.8 18 11V7M6 7L4.5 9.5M18 7L19.5 9.5"
          stroke="#3BC9DB"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (godId === 'zeus') {
    return (
      <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
        <path
          d="M13.8 2.5L5.5 13.2H11.5L10.2 21.5L18.5 10.8H12.5L13.8 2.5Z"
          fill="#FFE066"
          stroke="#0D111A"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (godId === 'hades') {
    return (
      <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
        <path
          d="M12 21V13M12 13C8.5 13 6.5 10.8 6.5 7.2V3.5L9 6M12 13C15.5 13 17.5 10.8 17.5 7.2V3.5L15 6"
          stroke="#140910"
          strokeWidth="3.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M12 21V13M12 13C8.5 13 6.5 10.8 6.5 7.2V3.5L9 6M12 13C15.5 13 17.5 10.8 17.5 7.2V3.5L15 6"
          stroke="#FF4D6D"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="12" cy="8.5" r="2.2" fill="#CC5DE8" stroke="#140910" strokeWidth="1.1" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M5 19L17 7M14 4L20 4L20 10M19 19L7 7M10 4L4 4L4 10"
        stroke="#180D08"
        strokeWidth="3.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M5 19L17 7M19 19L7 7"
        stroke="#FF7B29"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      <path d="M12 12L15 15M12 12L9 15" stroke="#FFD43B" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

export function SkillGlyphIcon({
  godId,
  slot,
  className = 'w-6 h-6',
}: {
  godId: GodId;
  slot: SkillSlot | 'dash';
  className?: string;
}) {
  if (slot === 'dash') {
    return (
      <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
        <path
          d="M4 15C7 15 9.5 12.5 12 9.5C14.5 6.5 17 6 20 6M4 18.5C8 18.5 11.5 16.5 15 13L19.5 13"
          stroke="#E9DEC8"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
        <path d="M16 9.5L20 13L16 16.5" stroke="#E9DEC8" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }

  if (slot === 'primary') {
    return <GodEmblemIcon godId={godId} className={className} />;
  }

  if (godId === 'poseidon') {
    if (slot === 'q') {
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M3 16C5.5 11 9.5 8 14 8C17.5 8 20 10.2 20 13C20 15.2 18.2 16.8 16 16.8C14.2 16.8 13 15.6 13 14C13 12.6 14 11.6 15.5 11.6"
            stroke="#3BC9DB"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <path d="M4 19.5H20" stroke="#66D9E8" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    }
    if (slot === 'e') {
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M12 20V5M9 19V9M15 19V9" stroke="#3BC9DB" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M7 7L12 3L17 7" stroke="#A5F3FC" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <ellipse cx="12" cy="19.5" rx="7" ry="2.2" stroke="#22B8CF" strokeWidth="1.8" />
        </svg>
      );
    }
    return (
      <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
        <circle cx="12" cy="12" r="8.5" stroke="#22B8CF" strokeWidth="2" strokeDasharray="6 3" />
        <path d="M12 12C12 9.5 14.5 8.5 16 10.5C17.5 12.5 15.5 16.5 12 16.5C8 16.5 6.5 12 8.5 8.5" stroke="#A5F3FC" strokeWidth="2.1" strokeLinecap="round" />
      </svg>
    );
  }

  if (godId === 'zeus') {
    if (slot === 'q') {
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M4 14L10 9L13 13L20 6" stroke="#74C0FC" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="20" cy="6" r="2.2" fill="#FFE066" />
          <circle cx="4" cy="14" r="2" fill="#74C0FC" />
        </svg>
      );
    }
    if (slot === 'e') {
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M5 18L11 12L9 10L19 5L14 15L12 13L6 19" stroke="#FFE066" strokeWidth="2" strokeLinejoin="round" />
        </svg>
      );
    }
    return (
      <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
        <path d="M7 3L5 11H9L7 19M13 2L10.5 11.5H15L12.5 21M19 4L17 11H20.5L18.5 18" stroke="#FFE066" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }

  if (godId === 'hades') {
    if (slot === 'q') {
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <rect x="4" y="13" width="7" height="4" rx="2" transform="rotate(-35 4 13)" stroke="#FF4D6D" strokeWidth="2" />
          <rect x="11" y="8" width="7" height="4" rx="2" transform="rotate(-35 11 8)" stroke="#CC5DE8" strokeWidth="2" />
          <path d="M16 4L20 4L20 8" stroke="#FF4D6D" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    }
    if (slot === 'e') {
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M12 4C7.5 4 5 7.5 5 12C5 16.5 8 19.5 12 20C16 19.5 19 16.5 19 12C19 7.5 16.5 4 12 4Z" stroke="#CC5DE8" strokeWidth="2" />
          <circle cx="9.5" cy="11" r="1.4" fill="#FF4D6D" />
          <circle cx="14.5" cy="11" r="1.4" fill="#FF4D6D" />
        </svg>
      );
    }
    return (
      <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
        <ellipse cx="12" cy="17.5" rx="8.5" ry="3.2" stroke="#FF4D6D" strokeWidth="2" />
        <path d="M8 17V7M12 17V4M16 17V7" stroke="#CC5DE8" strokeWidth="2.1" strokeLinecap="round" />
      </svg>
    );
  }

  // Ares
  if (slot === 'q') {
    return (
      <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
        <path d="M4 16L18 8M13 5L20 7.5L16.5 14" stroke="#FF6B2B" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M5 10L11 8" stroke="#FFD43B" strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }
  if (slot === 'e') {
    return (
      <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
        <path d="M12 3V15M8 11L12 15L16 11" stroke="#FF8829" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M4 18.5C6.5 17 9 16.5 12 16.5C15 16.5 17.5 17 20 18.5" stroke="#FF4500" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path d="M12 3C15.5 7.5 19 9.5 19 14C19 17.8 15.8 21 12 21C8.2 21 5 17.8 5 14C5 11.2 7 8.5 9 6.5C9.2 9.2 11 10.5 11.5 8.5C12.2 6.5 12 4.5 12 3Z" stroke="#FF6B2B" strokeWidth="2" fill="#FF4500" fillOpacity="0.28" />
    </svg>
  );
}
