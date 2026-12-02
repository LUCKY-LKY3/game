import { FighterProfile, StageId } from '../types/game';
import type { CharacterFaceSculptSpec } from '../engine/faceSculptor';
import type { CharacterBodySpec } from '../engine/fighterRig';

/**
 * Arcade 1v1 boss ladder: five big village bosses, each tougher than the last.
 * The player fights them in order; bosses are not selectable fighters.
 */
export interface ArcadeBossTraits {
  /** Multiplies the round health bar */
  hpMult: number;
  /** Multiplies damage the boss deals */
  dmgMult: number;
  /** Move and swing speed (1 = normal) */
  speedMult: number;
  /** Added to the AI's chance to press the attack */
  aggroBonus: number;
  /** Added to the AI's chance to guard a swing */
  blockBonus: number;
  /** Chance that a light hit does not stagger him */
  armor: number;
  /** Chance a guard turns into a sidestep (dodge style) */
  sidestep: number;
  /** Rage meter fills this many times faster */
  rageMul: number;
  /** Every 4th hit he lands is a chilli burn: extra damage and a stun */
  chilli?: boolean;
  /** Below 40% health he enters a rage phase: faster, harder, armoured */
  phase2?: boolean;
  /** Short name of his passive, shown at the start of the round */
  passive: string;
  stage: StageId;
  /** Line shown when the round begins */
  intro: string;
  /** Banter during the fight */
  lines: string[];
  blurb: string;
}

interface BossDef {
  profile: FighterProfile;
  traits: ArcadeBossTraits;
  face: CharacterFaceSculptSpec;
  body: CharacterBodySpec;
}

const FACE_BASE = {
  headWidth: 0.9,
  headHeight: 1.16,
  headDepth: 1.02,
  jawWidth: 1.1,
  chinProject: 0.026,
  browProminence: 0.022,
  browFurrow: 0.26,
  eyeSquint: 0.38,
  noseLength: 1.04,
  noseProjection: 0.04,
  noseWidth: 1.1,
  cheekProminence: 0.015,
  lipFullness: 0.01,
  eyeColor: '#2A170B',
};

const mk = (
  id: string,
  name: string,
  nickname: string,
  p: Omit<FighterProfile, 'id' | 'name' | 'nickname' | 'isCustom' | 'portraitUrl' | 'wins'>
): FighterProfile => ({ id, name, nickname, isCustom: false, portraitUrl: '', wins: 0, ...p });

const BOSS_DEFS: BossDef[] = [
  {
    profile: mk('boss_sam', "Jugaadu 'Samosa' Sam", 'The Gadget Halwai', {
      archetype: 'pehelwan',
      fightingStyle: 'weapon_master',
      appearance: {
        skinTone: '#C98A5A',
        vestColor: '#2FA39A',
        pantsColor: '#35649E',
        wrapColor: '#EF7B2C',
        hairColor: '#17130F',
        headgear: 'goggles',
        buildScale: 1.2,
        bald: false,
        lowerOutfitStyle: 'rolled_trousers',
        plaidLungi: false,
        gadgetVest: true,
        hasSamosa: true,
      },
      stats: { power: 8, speed: 5, reach: 7, defense: 7 },
      specialMoveName: 'Samosa Supernova',
      taunt: 'Fresh samosas. Fresh pain.',
    }),
    traits: {
      hpMult: 1.4, dmgMult: 0.9, speedMult: 1.0, aggroBonus: 0.05, blockBonus: 0, armor: 0.25, sidestep: 0, rageMul: 1,
      passive: 'CRISPY SHELL: shrugs off some light hits',
      stage: 'chai_chowk',
      intro: 'Fresh samosas! Fresh pain!',
      lines: ['Careful, it is hot!', 'Patent pending, bro.', 'My samosa runs on Wi-Fi.', 'Free chutney with every knockout!'],
      blurb: 'Gadget halwai with a glowing mega-samosa. An easy start.',
    },
    face: { ...FACE_BASE, headWidth: 1.0, headHeight: 1.12, jawWidth: 1.06, cheekProminence: 0.022, lipFullness: 0.014, browProminence: 0.012, browFurrow: 0.0, eyeSquint: 0.02, noseWidth: 1.12, beardStyle: 'none', mustacheStyle: 'handlebar', hairStyle: 'short', beardColor: '#17130F', eyeColor: '#2A170B' },
    body: { heightScale: 1.32, widthScale: 1.2, depthScale: 1.18, bellyBulge: 0.14, limbScale: 1.08, headScale: 1.06, shoulderMass: 1.04, vTaper: 0.95 },
  },
  {
    profile: mk('boss_mirchi', 'Swami Mirchi Nand', 'The Spicy Swami', {
      archetype: 'kicker',
      fightingStyle: 'kalari_kicker',
      appearance: {
        skinTone: '#B77746',
        vestColor: '#E2711D',
        pantsColor: '#9B1C1C',
        wrapColor: '#F59E0B',
        hairColor: '#E8E2D5',
        headgear: 'tilak',
        buildScale: 1.0,
        bald: false,
        lowerOutfitStyle: 'pathani_salwar',
        plaidLungi: false,
      },
      stats: { power: 6, speed: 10, reach: 9, defense: 5 },
      specialMoveName: 'Ghost Chilli Whirl',
      taunt: 'You are mild. I am extra hot.',
    }),
    traits: {
      hpMult: 1.7, dmgMult: 1.0, speedMult: 1.22, aggroBonus: 0.15, blockBonus: 0.1, armor: 0, sidestep: 0.15, rageMul: 1.3, chilli: true,
      passive: 'CHILLI BURN: every 4th hit scorches and stuns',
      stage: 'banyan_akhara',
      intro: 'Namaste! Prepare your tongue for pain.',
      lines: ['I meditate on hot sauce.', 'Feel the burn, beta.', 'Too slow! Even my tea is faster.', 'Mirchi! Mirchi! Mirchi!'],
      blurb: 'Lightning kicker in saffron. Every fourth hit burns.',
    },
    face: { ...FACE_BASE, headWidth: 0.84, jawWidth: 0.96, beardStyle: 'full_salt_pepper', mustacheStyle: 'bushy', hairStyle: 'swept_silver', beardColor: '#E8E2D5', hairHighlightColor: '#FFFFFF', eyeSquint: 0.3 },
    body: { heightScale: 1.25, widthScale: 0.8, depthScale: 0.8, bellyBulge: -0.05, limbScale: 0.86, headScale: 1.0, shoulderMass: 0.95, vTaper: 1.12 },
  },
  {
    profile: mk('boss_bhim', "Bhim 'The Gate' Bouncer", 'Velvet Rope', {
      archetype: 'boxer',
      fightingStyle: 'street_boxer',
      appearance: {
        skinTone: '#8E5632',
        vestColor: '#15161A',
        pantsColor: '#1B1C21',
        wrapColor: '#DC2626',
        hairColor: '#0E0C0B',
        headgear: 'sunglasses',
        buildScale: 1.25,
        bald: true,
        lowerOutfitStyle: 'rolled_trousers',
        plaidLungi: false,
        fittedTop: true,
      },
      stats: { power: 8, speed: 6, reach: 7, defense: 10 },
      specialMoveName: 'Guest List Uppercut',
      taunt: 'You are not on the list.',
    }),
    traits: {
      hpMult: 1.9, dmgMult: 1.1, speedMult: 0.95, aggroBonus: 0.1, blockBonus: 0.3, armor: 0.15, sidestep: 0.1, rageMul: 1, 
      passive: 'GUARD UP: blocks a lot, counters hard',
      stage: 'mela_dusk',
      intro: 'Names on the list only. Yours is not.',
      lines: ['Not tonight.', 'Dress code: pain.', 'I do not do refunds.', 'Move along, sir.'],
      blurb: 'Big bouncer with a near-perfect guard. Wait for gaps.',
    },
    face: { ...FACE_BASE, jawWidth: 1.18, beardStyle: 'stubble', mustacheStyle: 'none', hairStyle: 'bald', beardColor: '#0E0C0B', browFurrow: 0.3 },
    body: { heightScale: 1.5, widthScale: 1.2, depthScale: 1.15, bellyBulge: 0.0, limbScale: 1.15, headScale: 0.88, shoulderMass: 1.12, vTaper: 1.15 },
  },
  {
    profile: mk('boss_bagula', 'Ustad Bagula Baba', 'The Crane', {
      archetype: 'kicker',
      fightingStyle: 'kung_fu_master',
      appearance: {
        skinTone: '#C99464',
        vestColor: '#EDE6D6',
        pantsColor: '#EDE6D6',
        wrapColor: '#4B5563',
        hairColor: '#E8E8E8',
        headgear: 'none',
        buildScale: 0.95,
        bald: false,
        lowerOutfitStyle: 'pathani_salwar',
        plaidLungi: false,
      },
      stats: { power: 8, speed: 9, reach: 10, defense: 7 },
      specialMoveName: 'Crane Gets The Chai',
      taunt: 'Patience. You will learn it next life.',
    }),
    traits: {
      hpMult: 2.1, dmgMult: 1.15, speedMult: 1.1, aggroBonus: 0.2, blockBonus: 0.25, armor: 0, sidestep: 0.45, rageMul: 1.2,
      passive: 'FLOW: slips your attacks and punishes',
      stage: 'chai_chowk',
      intro: 'The crane stands on one leg. And still wins.',
      lines: ['Be like water. Or chai.', 'You hit the air. The air is wise.', 'Breathe. Then lose.', 'My student could beat you. He is asleep.'],
      blurb: 'Tall old master with long reach. Slips attacks, counters.',
    },
    face: { ...FACE_BASE, headWidth: 0.84, jawWidth: 0.94, beardStyle: 'full_salt_pepper', mustacheStyle: 'handlebar', hairStyle: 'swept_silver', beardColor: '#E8E8E8', hairHighlightColor: '#FFFFFF', eyeSquint: 0.5, browFurrow: 0.14 },
    body: { heightScale: 1.5, widthScale: 0.74, depthScale: 0.76, bellyBulge: -0.06, limbScale: 0.82, headScale: 1.0, shoulderMass: 0.9, vTaper: 1.1 },
  },
  {
    profile: mk('boss_mooch', 'Thakur Mooch Singh', 'The Final Moustache', {
      archetype: 'pehelwan',
      fightingStyle: 'weapon_master',
      appearance: {
        skinTone: '#A36A40',
        vestColor: '#7A1F2B',
        pantsColor: '#2A2420',
        wrapColor: '#D4A017',
        hairColor: '#1A1512',
        headgear: 'turban',
        buildScale: 1.35,
        bald: false,
        lowerOutfitStyle: 'pathani_salwar',
        plaidLungi: false,
        hasAxe: true,
      },
      stats: { power: 10, speed: 6, reach: 9, defense: 9 },
      specialMoveName: 'Moustache Of Doom',
      taunt: 'The village is mine. So is the chai.',
    }),
    traits: {
      hpMult: 2.6, dmgMult: 1.3, speedMult: 1.0, aggroBonus: 0.2, blockBonus: 0.2, armor: 0.25, sidestep: 0.1, rageMul: 1.4, phase2: true,
      passive: 'MOOCH MODE: below 40% health he goes berserk',
      stage: 'mela_dusk',
      intro: 'You have reached the end. I am the end.',
      lines: ['Bow to the moustache.', 'Nobody beats the Thakur.', 'Is that all? My axe is bored.', 'I own the chai stall AND the road.'],
      blurb: 'The final boss. Huge, armoured, goes berserk when hurt.',
    },
    face: { ...FACE_BASE, headWidth: 0.95, jawWidth: 1.14, browProminence: 0.028, beardStyle: 'boxed', mustacheStyle: 'handlebar', hairStyle: 'short', beardColor: '#1A1512', browFurrow: 0.32 },
    body: { heightScale: 1.65, widthScale: 1.25, depthScale: 1.2, bellyBulge: 0.1, limbScale: 1.2, headScale: 0.92, shoulderMass: 1.15, vTaper: 1.0 },
  },
];

const BY_ID = new Map(BOSS_DEFS.map((d) => [d.profile.id, d]));

/** Boss profiles in ladder order (portrait filled in by `withBossPortraits`) */
export const ARCADE_BOSS_IDS = BOSS_DEFS.map((d) => d.profile.id);

export function getArcadeBossProfile(id: string): FighterProfile | undefined {
  return BY_ID.get(id)?.profile;
}
export function getBossTraits(id: string): ArcadeBossTraits | undefined {
  return BY_ID.get(id)?.traits;
}
export function getBossFaceSpec(id: string): CharacterFaceSculptSpec | undefined {
  return BY_ID.get(id)?.face;
}
export function getBossBodySpec(id: string): CharacterBodySpec | undefined {
  return BY_ID.get(id)?.body;
}
export function isArcadeBoss(id: string): boolean {
  return BY_ID.has(id);
}
export function arcadeBossRound(id: string): number {
  return ARCADE_BOSS_IDS.indexOf(id) + 1;
}
