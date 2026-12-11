export type GodId = 'poseidon' | 'zeus' | 'hades' | 'ares';

export type SkillSlot = 'primary' | 'q' | 'e' | 'r';

export type SkillShape = 'cone' | 'line' | 'aoe' | 'chain' | 'dash_nova' | 'whirlpool';

export interface SkillDefinition {
  slot: SkillSlot;
  keyLabel: string;
  name: string;
  role: string;
  cooldown: number; // seconds
  manaCost: number;
  damageMultiplier: number;
  range: number;
  radius: number;
  coneAngleRad?: number;
  knockback: number;
  lifestealRatio?: number;
  dashDistance?: number;
  shape: SkillShape;
  windup: number; // seconds
  duration: number; // seconds
  accentHex: string;
}

export interface GodDefinition {
  id: GodId;
  name: string;
  title: string;
  domain: string;
  weaponName: string;
  loreBrief: string;
  primaryColor: string;
  secondaryColor: string;
  emissiveColor: string;
  armorMetalHex: number;
  armorTrimHex: number;
  capeHex: number;
  glowHex: number;
  stats: {
    maxHp: number;
    maxMana: number;
    manaRegen: number;
    moveSpeed: number;
    attackPower: number;
    armor: number; // damage reduction %
  };
  skills: Record<SkillSlot, SkillDefinition>;
}

export const GODS: Record<GodId, GodDefinition> = {
  poseidon: {
    id: 'poseidon',
    name: 'Poseidon',
    title: 'Earthshaker of the Abyss',
    domain: 'Water & Tides',
    weaponName: 'Triaina Trident',
    loreBrief: 'Commands crushing surf, pressurized sea geysers, and sweeping trident arcs.',
    primaryColor: '#22b8cf',
    secondaryColor: '#0c8599',
    emissiveColor: '#3bc9db',
    armorMetalHex: 0x204e5e,
    armorTrimHex: 0xd9b36c,
    capeHex: 0x0d4f63,
    glowHex: 0x2de1fc,
    stats: {
      maxHp: 240,
      maxMana: 120,
      manaRegen: 13,
      moveSpeed: 9.8,
      attackPower: 28,
      armor: 0.16,
    },
    skills: {
      primary: {
        slot: 'primary',
        keyLabel: 'LMB',
        name: 'Tidal Cleave',
        role: '3-Hit Trident Arc',
        cooldown: 0.42,
        manaCost: 0,
        damageMultiplier: 1.0,
        range: 5.2,
        radius: 5.2,
        coneAngleRad: Math.PI * 0.68,
        knockback: 4.5,
        shape: 'cone',
        windup: 0.08,
        duration: 0.36,
        accentHex: '#3bc9db',
      },
      q: {
        slot: 'q',
        keyLabel: 'Q',
        name: 'Maelstrom Surge',
        role: 'Crashing Wave Line',
        cooldown: 4.5,
        manaCost: 22,
        damageMultiplier: 1.85,
        range: 15.0,
        radius: 3.4,
        knockback: 11.5,
        shape: 'line',
        windup: 0.12,
        duration: 0.52,
        accentHex: '#22b8cf',
      },
      e: {
        slot: 'e',
        keyLabel: 'E',
        name: 'Abyssal Geyser',
        role: 'Water Vortex Eruption',
        cooldown: 6.5,
        manaCost: 30,
        damageMultiplier: 2.25,
        range: 9.5,
        radius: 5.0,
        knockback: 9.0,
        shape: 'aoe',
        windup: 0.14,
        duration: 0.65,
        accentHex: '#66d9e8',
      },
      r: {
        slot: 'r',
        keyLabel: 'R',
        name: 'Wrath of Atlantis',
        role: 'Tidal Whirlpool Nova',
        cooldown: 14.0,
        manaCost: 50,
        damageMultiplier: 3.4,
        range: 0,
        radius: 11.5,
        knockback: 14.0,
        shape: 'whirlpool',
        windup: 0.2,
        duration: 1.1,
        accentHex: '#00f0ff',
      },
    },
  },
  zeus: {
    id: 'zeus',
    name: 'Zeus',
    title: 'Sovereign of the Sky',
    domain: 'Lightning & Storm',
    weaponName: 'Astrape Thunderbolt',
    loreBrief: 'Strikes with blinding chain lightning, thunder blinks, and sky-shattering spears.',
    primaryColor: '#f5b82e',
    secondaryColor: '#5c9eff',
    emissiveColor: '#74c0fc',
    armorMetalHex: 0xd4d0c8,
    armorTrimHex: 0xe6b84c,
    capeHex: 0x1e2c59,
    glowHex: 0x82cfff,
    stats: {
      maxHp: 210,
      maxMana: 140,
      manaRegen: 16,
      moveSpeed: 10.6,
      attackPower: 31,
      armor: 0.1,
    },
    skills: {
      primary: {
        slot: 'primary',
        keyLabel: 'LMB',
        name: 'Stormstrike',
        role: 'Fast Bolt Thrust',
        cooldown: 0.36,
        manaCost: 0,
        damageMultiplier: 0.96,
        range: 5.6,
        radius: 5.6,
        coneAngleRad: Math.PI * 0.58,
        knockback: 3.8,
        shape: 'cone',
        windup: 0.06,
        duration: 0.32,
        accentHex: '#74c0fc',
      },
      q: {
        slot: 'q',
        keyLabel: 'Q',
        name: 'Chain Bolt',
        role: 'Arcing Sky Lightning',
        cooldown: 4.0,
        manaCost: 24,
        damageMultiplier: 1.95,
        range: 17.5,
        radius: 9.0,
        knockback: 5.0,
        shape: 'chain',
        windup: 0.1,
        duration: 0.45,
        accentHex: '#74c0fc',
      },
      e: {
        slot: 'e',
        keyLabel: 'E',
        name: 'Tempest Blink',
        role: 'Thunder Flash Dash',
        cooldown: 5.5,
        manaCost: 26,
        damageMultiplier: 1.7,
        range: 11.0,
        radius: 5.2,
        dashDistance: 10.5,
        knockback: 7.5,
        shape: 'dash_nova',
        windup: 0.05,
        duration: 0.36,
        accentHex: '#ffd43b',
      },
      r: {
        slot: 'r',
        keyLabel: 'R',
        name: 'Judgment of Olympus',
        role: '5-Pillar Sky Smite',
        cooldown: 13.5,
        manaCost: 55,
        damageMultiplier: 3.65,
        range: 0,
        radius: 12.5,
        knockback: 12.0,
        shape: 'whirlpool',
        windup: 0.18,
        duration: 1.1,
        accentHex: '#ffe066',
      },
    },
  },
  hades: {
    id: 'hades',
    name: 'Hades',
    title: 'Warden of Tartarus',
    domain: 'Underworld & Souls',
    weaponName: 'Bident of Tartarus',
    loreBrief: 'Reaps souls with cursed Stygian iron, spectral chains, and health-siphoning rifts.',
    primaryColor: '#e04f6d',
    secondaryColor: '#862e9c',
    emissiveColor: '#ff4d6d',
    armorMetalHex: 0x241d26,
    armorTrimHex: 0xb85c6e,
    capeHex: 0x3b1224,
    glowHex: 0xff4569,
    stats: {
      maxHp: 235,
      maxMana: 130,
      manaRegen: 14,
      moveSpeed: 9.9,
      attackPower: 29,
      armor: 0.14,
    },
    skills: {
      primary: {
        slot: 'primary',
        keyLabel: 'LMB',
        name: 'Soulreaper',
        role: 'Siphoning Bident Cleave',
        cooldown: 0.44,
        manaCost: 0,
        damageMultiplier: 1.04,
        range: 5.4,
        radius: 5.4,
        coneAngleRad: Math.PI * 0.72,
        knockback: 4.0,
        lifestealRatio: 0.18,
        shape: 'cone',
        windup: 0.09,
        duration: 0.38,
        accentHex: '#ff4d6d',
      },
      q: {
        slot: 'q',
        keyLabel: 'Q',
        name: 'Stygian Chains',
        role: 'Spectral Lash & Pull',
        cooldown: 5.0,
        manaCost: 24,
        damageMultiplier: 1.8,
        range: 15.5,
        radius: 3.5,
        knockback: -7.5, // pulls enemies inward!
        lifestealRatio: 0.2,
        shape: 'line',
        windup: 0.11,
        duration: 0.48,
        accentHex: '#f06595',
      },
      e: {
        slot: 'e',
        keyLabel: 'E',
        name: 'Wraith Step',
        role: 'Shadow Surge Nova',
        cooldown: 6.0,
        manaCost: 28,
        damageMultiplier: 1.85,
        range: 9.5,
        radius: 5.6,
        dashDistance: 9.0,
        knockback: 6.5,
        lifestealRatio: 0.22,
        shape: 'dash_nova',
        windup: 0.06,
        duration: 0.4,
        accentHex: '#cc5de8',
      },
      r: {
        slot: 'r',
        keyLabel: 'R',
        name: 'Tartarus Rift',
        role: 'Soul-Drain Abyss Ring',
        cooldown: 14.5,
        manaCost: 52,
        damageMultiplier: 3.35,
        range: 0,
        radius: 12.0,
        knockback: 9.5,
        lifestealRatio: 0.32,
        shape: 'whirlpool',
        windup: 0.2,
        duration: 1.15,
        accentHex: '#ff4569',
      },
    },
  },
  ares: {
    id: 'ares',
    name: 'Ares',
    title: 'Scourge of Sparta',
    domain: 'War & Magma',
    weaponName: 'Twin Blades of Phobos',
    loreBrief: 'Tears through battlefields with relentless dual-blade fury and volcanic shockwaves.',
    primaryColor: '#ff6b2b',
    secondaryColor: '#c92a2a',
    emissiveColor: '#ff8829',
    armorMetalHex: 0x5c3624,
    armorTrimHex: 0xd99b43,
    capeHex: 0x7a1717,
    glowHex: 0xff6a1a,
    stats: {
      maxHp: 265,
      maxMana: 110,
      manaRegen: 15,
      moveSpeed: 10.2,
      attackPower: 33,
      armor: 0.2,
    },
    skills: {
      primary: {
        slot: 'primary',
        keyLabel: 'LMB',
        name: 'Warlord Fury',
        role: 'Dual-Blade Whirlwind',
        cooldown: 0.38,
        manaCost: 0,
        damageMultiplier: 1.05,
        range: 4.8,
        radius: 4.8,
        coneAngleRad: Math.PI * 0.85,
        knockback: 5.4,
        shape: 'cone',
        windup: 0.07,
        duration: 0.34,
        accentHex: '#ff8829',
      },
      q: {
        slot: 'q',
        keyLabel: 'Q',
        name: 'Searing Charge',
        role: 'Molten Bull-Rush',
        cooldown: 4.8,
        manaCost: 22,
        damageMultiplier: 2.0,
        range: 11.5,
        radius: 4.8,
        dashDistance: 11.0,
        knockback: 11.0,
        shape: 'dash_nova',
        windup: 0.08,
        duration: 0.42,
        accentHex: '#ff6b2b',
      },
      e: {
        slot: 'e',
        keyLabel: 'E',
        name: 'Volcanic Slam',
        role: 'Magma Shockwave Leap',
        cooldown: 6.2,
        manaCost: 28,
        damageMultiplier: 2.45,
        range: 7.5,
        radius: 6.2,
        knockback: 12.5,
        shape: 'aoe',
        windup: 0.16,
        duration: 0.6,
        accentHex: '#ff551a',
      },
      r: {
        slot: 'r',
        keyLabel: 'R',
        name: 'Cataclysm of Sparta',
        role: 'Infernal Blade Storm',
        cooldown: 13.0,
        manaCost: 48,
        damageMultiplier: 3.55,
        range: 0,
        radius: 11.2,
        knockback: 14.5,
        shape: 'whirlpool',
        windup: 0.16,
        duration: 1.1,
        accentHex: '#ff4500',
      },
    },
  },
};

export const GOD_LIST: GodDefinition[] = [
  GODS.poseidon,
  GODS.zeus,
  GODS.hades,
  GODS.ares,
];
