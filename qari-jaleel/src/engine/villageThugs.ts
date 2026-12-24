import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { COUSIN_SCULPTS, ELITE_TURBAN } from '../data/cousinSculpts';
import { attachSculptedBody, attachSculptedHead, preloadSkins, sculptedProp } from './sculptedBody';
import { animateFace, type FaceState } from './faceAnim';
import { applyMocap, settleBody } from './mocap';
import type { ArticulatedFighterRig } from './fighterRig';
import { mergeStatic } from './mergeStatic';
import { stylizeCharacter } from './toon';

export type ThugArchetype = 'idiot' | 'thug' | 'ranged' | 'biker' | 'boss';

export type ThugAction =
  | 'idle'
  | 'walk'
  | 'windup'
  | 'attack'
  | 'hitstun'
  | 'clinched'
  | 'slammed'
  | 'bowled'
  | 'knockdown'
  | 'ko'
  | 'taunt'
  | 'dizzy'
  | 'rear_grab'
  | 'boss_roar'
  | 'boss_shockwave'
  | 'block';

export interface VillageThugSpec {
  id: string;
  name: string;
  subtitle: string;
  archetype: ThugArchetype;
  maxHp: number;
  damage: number;
  speed: number;
  scoreValue: number;
  skinTone: string;
  shirtColor: string;
  pantsColor: string;
  gamchaColor: string;
  hairColor: string;
  heightScale: number;
  widthScale: number;
  bellyBulge: number;
  hasClub: boolean;
  headAccessory: 'gamcha_knot' | 'cowlick' | 'bandana' | 'bowl_cut' | 'boss_turban';
  goofyEyes: boolean;
  buckTeeth: boolean;
  battleCry: string;
  /** shield: blocks light frontal hits. rusher: dashes in fast. */
  trait?: 'shield' | 'rusher' | 'screamer' | 'thief' | 'healer' | 'bowler';
  /** tougher gold-turban version */
  elite?: boolean;
  /** Boss special attacks, used in rotation (see street/bossMoves.ts) */
  bossMoves?: ('volley' | 'summon' | 'charge' | 'stomp')[];
  /** Specials only unlock once the boss enrages (below 50% HP) */
  specialsAfterRage?: boolean;
  rageLine?: string;
  ragePopup?: string;
}

export interface VillageThugRig {
  /** walk cycle driven by real ground speed (set by the engine each frame); phase in radians */
  gaitPhase?: number;
  /** 0..1.2 stride size from speed */
  gaitAmp?: number;
  root: THREE.Group;
  bodyRoot: THREE.Group;
  /** expressions of the sculpted head */
  face?: FaceState | null;
  hips: THREE.Group;
  torso: THREE.Group;
  headGroup: THREE.Group;
  leftShoulder: THREE.Group;
  leftElbow: THREE.Group;
  rightShoulder: THREE.Group;
  rightElbow: THREE.Group;
  leftHip: THREE.Group;
  leftKnee: THREE.Group;
  rightHip: THREE.Group;
  rightKnee: THREE.Group;
  shadowDisc: THREE.Mesh;
  hitFlashMaterials: THREE.MeshStandardMaterial[];
  faceSkinMat: THREE.MeshStandardMaterial;
  dizzyStarsGroup: THREE.Group;
  dizzyEyesGroup: THREE.Group;
  /** where the last hit landed: 0 head (snap left), 1 body, 2 legs, 3 head (snap right) */
  hitKind: number;
  /** last hit came from behind (lurch forward) */
  hitBack?: boolean;
  /** 0.65..1.6 size of the last hit reaction */
  hitPower?: number;
  bossRageAura?: THREE.Group;
  bikeGroup?: THREE.Group;
  bikeWheels?: THREE.Mesh[];
  dispose: () => void;
}

/** Funny procedural village cousins — idiots, street thugs, and Zone 3 boss Bade Tau */
export const VILLAGE_COUSIN_ROSTER: Record<string, Omit<VillageThugSpec, 'id'>> = {
  bunty: {
    name: 'Cousin Bunty',
    subtitle: 'Fast Nimble Skirmisher',
    archetype: 'idiot',
    maxHp: 46,
    damage: 6,
    speed: 3.15,
    scoreValue: 200,
    skinTone: '#C88E5B',
    shirtColor: '#EAB308', // Loud mustard kurta
    pantsColor: '#1E40AF', // Bright blue lungi
    gamchaColor: '#EF4444',
    hairColor: '#171311',
    heightScale: 0.94,
    widthScale: 0.88,
    bellyBulge: 0.06,
    hasClub: false,
    headAccessory: 'gamcha_knot',
    goofyEyes: true,
    buckTeeth: true,
    battleCry: 'Oye! Masi told me to stop you!',
  },
  golu: {
    name: 'Golu No-Teeth',
    subtitle: 'Quick Slap Flanker',
    archetype: 'idiot',
    maxHp: 42,
    damage: 5,
    speed: 3.45,
    scoreValue: 200,
    skinTone: '#B87A4B',
    shirtColor: '#EC4899', // Loud pink village shirt
    pantsColor: '#4D7C0F', // Olive dhoti
    gamchaColor: '#F59E0B',
    hairColor: '#1A1412',
    heightScale: 0.86,
    widthScale: 0.82,
    bellyBulge: 0.02,
    hasClub: false,
    headAccessory: 'cowlick',
    goofyEyes: true,
    buckTeeth: true,
    battleCry: 'Hehehe! Watch my flying slap!',
  },
  tinku: {
    name: 'Tinku Towel',
    subtitle: 'Agile Gamcha Runner',
    archetype: 'idiot',
    maxHp: 52,
    damage: 7,
    speed: 3.25,
    scoreValue: 240,
    skinTone: '#C99364',
    shirtColor: '#14B8A6', // Loud teal kurta
    pantsColor: '#7C2D12',
    gamchaColor: '#FACC15',
    hairColor: '#1F1A17',
    heightScale: 1.03,
    widthScale: 0.82,
    bellyBulge: 0.02,
    hasClub: false,
    headAccessory: 'bowl_cut',
    goofyEyes: true,
    buckTeeth: true,
    battleCry: 'Wait till Chacha hears about this!',
  },
  chintu: {
    name: 'Cousin Chintu',
    subtitle: 'Scooter Sprinter',
    archetype: 'idiot',
    maxHp: 50,
    damage: 9,
    speed: 4.1,
    scoreValue: 260,
    skinTone: '#C99262',
    shirtColor: '#2563EB',
    pantsColor: '#1E293B',
    gamchaColor: '#F97316',
    hairColor: '#111827',
    heightScale: 0.92,
    widthScale: 0.8,
    bellyBulge: 0,
    hasClub: false,
    headAccessory: 'bandana',
    goofyEyes: true,
    buckTeeth: true,
    battleCry: 'Zoom zoom, cousin!',
    trait: 'rusher',
  },
  thali_tiwari: {
    name: 'Thali Tiwari',
    subtitle: 'Steel Plate Shield-Bearer',
    archetype: 'thug',
    maxHp: 112,
    damage: 12,
    speed: 1.7,
    scoreValue: 380,
    skinTone: '#B5764A',
    shirtColor: '#FACC15',
    pantsColor: '#14532D',
    gamchaColor: '#DC2626',
    hairColor: '#292524',
    heightScale: 1.02,
    widthScale: 1.1,
    bellyBulge: 0.14,
    hasClub: false,
    headAccessory: 'gamcha_knot',
    goofyEyes: false,
    buckTeeth: false,
    battleCry: 'Try hitting a thali, na!',
    trait: 'shield',
  },
  bullhorn_bhai: {
    name: 'Bullhorn Bhai',
    subtitle: 'Wedding Loudspeaker Guy',
    archetype: 'idiot',
    maxHp: 64,
    damage: 7,
    speed: 2.1,
    scoreValue: 260,
    skinTone: '#A8693F',
    shirtColor: '#7C3AED',
    pantsColor: '#1E293B',
    gamchaColor: '#F97316',
    hairColor: '#171717',
    heightScale: 1.0,
    widthScale: 0.95,
    bellyBulge: 0.06,
    hasClub: false,
    headAccessory: 'cowlick',
    goofyEyes: true,
    buckTeeth: true,
    battleCry: 'TESTING TESTING, ONE TWO!',
    trait: 'screamer',
  },
  jeb_katra: {
    name: 'Jeb Katra',
    subtitle: 'Pickpocket of the Bazaar',
    archetype: 'idiot',
    maxHp: 48,
    damage: 6,
    speed: 3.4,
    scoreValue: 300,
    skinTone: '#9A5E36',
    shirtColor: '#0F766E',
    pantsColor: '#27272A',
    gamchaColor: '#FACC15',
    hairColor: '#0A0A0A',
    heightScale: 0.94,
    widthScale: 0.86,
    bellyBulge: 0,
    hasClub: false,
    headAccessory: 'bandana',
    goofyEyes: false,
    buckTeeth: false,
    battleCry: 'Nice power bar you have there...',
    trait: 'thief',
  },
  chappal_chaudhary: {
    name: 'Chappal Chaudhary',
    subtitle: 'Slipper-Slinging Kingpin',
    archetype: 'boss',
    maxHp: 175,
    damage: 14,
    speed: 2.1,
    scoreValue: 1100,
    skinTone: '#B87345',
    shirtColor: '#15803D',
    pantsColor: '#F5F0E1',
    gamchaColor: '#FACC15',
    hairColor: '#1C1917',
    heightScale: 1.12,
    widthScale: 1.0,
    bellyBulge: 0.1,
    hasClub: false,
    headAccessory: 'boss_turban',
    goofyEyes: false,
    buckTeeth: false,
    battleCry: 'You dare enter my lane? CHAPPAL STORM!',
    bossMoves: ['volley', 'charge', 'volley', 'summon'],
    rageLine: 'NOW YOU SEE MY FASTEST FLIP-FLOP!',
    ragePopup: 'SLIPPER RAGE!',
  },
  dhol_daku: {
    name: 'Dhol Daku',
    subtitle: 'Beat-Drop Bandit King',
    archetype: 'boss',
    maxHp: 215,
    damage: 16,
    speed: 1.95,
    scoreValue: 1500,
    skinTone: '#A8693D',
    shirtColor: '#7C2D12',
    pantsColor: '#1E3A8A',
    gamchaColor: '#EF4444',
    hairColor: '#0C0A09',
    heightScale: 1.16,
    widthScale: 1.18,
    bellyBulge: 0.18,
    hasClub: true,
    headAccessory: 'boss_turban',
    goofyEyes: false,
    buckTeeth: false,
    battleCry: 'Feel the beat, bhaiya! DHOL DROP!',
    bossMoves: ['summon', 'stomp', 'charge', 'summon'],
    rageLine: 'THE BEAT NEVER STOPS!',
    ragePopup: 'DHOL RAGE!',
  },
  pappu: {
    name: 'Chacha Pappu',
    subtitle: 'Slow Heavy Bruiser',
    archetype: 'thug',
    maxHp: 96,
    damage: 13,
    speed: 1.82,
    scoreValue: 300,
    skinTone: '#BC8151',
    shirtColor: '#F8F4EC', // Stretched white banyan vest
    pantsColor: '#991B1B', // Checkered red lungi
    gamchaColor: '#EA580C',
    hairColor: '#57534E', // Salt & pepper hair
    heightScale: 0.95,
    widthScale: 1.2,
    bellyBulge: 0.24,
    hasClub: false,
    headAccessory: 'gamcha_knot',
    goofyEyes: true,
    buckTeeth: false,
    battleCry: 'My belly is harder than brick!',
  },
  lathi_lala: {
    name: 'Lathi Lala',
    subtitle: 'Bazaar Street Thug',
    archetype: 'thug',
    maxHp: 84,
    damage: 11,
    speed: 2.5,
    scoreValue: 350,
    skinTone: '#AE6F41',
    shirtColor: '#1E293B', // Sleeveless dark thug vest
    pantsColor: '#3F3F46',
    gamchaColor: '#DC2626',
    hairColor: '#14110F',
    heightScale: 1.04,
    widthScale: 1.06,
    bellyBulge: 0.05,
    hasClub: true,
    headAccessory: 'bandana',
    goofyEyes: false,
    buckTeeth: false,
    battleCry: 'Pay the cousin toll or eat bamboo!',
  },
  kalu_goon: {
    name: 'Panchayat Kalu',
    subtitle: 'Heavy Alley Enforcer',
    archetype: 'thug',
    maxHp: 102,
    damage: 13,
    speed: 2.05,
    scoreValue: 380,
    skinTone: '#9A5F36',
    shirtColor: '#7F1D1D',
    pantsColor: '#27272A',
    gamchaColor: '#F59E0B',
    hairColor: '#120F0E',
    heightScale: 1.08,
    widthScale: 1.15,
    bellyBulge: 0.1,
    hasClub: true,
    headAccessory: 'bandana',
    goofyEyes: false,
    buckTeeth: false,
    battleCry: 'Nobody crosses Chai Chowk!',
  },
  chappal_chacha: {
    name: 'Chappal Chacha',
    subtitle: 'Flying Slipper Menace',
    archetype: 'ranged',
    maxHp: 56,
    damage: 9,
    speed: 2.35,
    scoreValue: 300,
    skinTone: '#C48B5B',
    shirtColor: '#7E22CE', // Loud purple kurta
    pantsColor: '#F5EFE6', // White pajama
    gamchaColor: '#F43F5E',
    hairColor: '#78716C',
    heightScale: 0.91,
    widthScale: 0.94,
    bellyBulge: 0.14,
    hasClub: false,
    headAccessory: 'gamcha_knot',
    goofyEyes: true,
    buckTeeth: true,
    battleCry: 'Eat my Size-10 Flying Chappal!',
  },
  mama_ji: {
    name: 'Mama Ji',
    subtitle: 'Revives Fallen Cousins',
    archetype: 'thug',
    maxHp: 92,
    damage: 9,
    speed: 1.75,
    scoreValue: 520,
    skinTone: '#A26B45',
    shirtColor: '#F5F5F4', // white kurta
    pantsColor: '#E7E5E4',
    gamchaColor: '#EA580C',
    hairColor: '#E7E5E4', // white hair
    heightScale: 0.94,
    widthScale: 1.0,
    bellyBulge: 0.2,
    hasClub: true, // walking stick
    headAccessory: 'gamcha_knot',
    goofyEyes: false,
    buckTeeth: false,
    battleCry: 'Uth ja beta, Mama Ji is here!',
    trait: 'healer',
  },
  bowler_bablu: {
    name: 'Bowler Bablu',
    subtitle: 'Fast Bowling Cousin',
    archetype: 'ranged',
    maxHp: 60,
    damage: 11,
    speed: 2.6,
    scoreValue: 340,
    skinTone: '#B57749',
    shirtColor: '#F8FAFC', // cricket whites
    pantsColor: '#F1F5F9',
    gamchaColor: '#1D4ED8',
    hairColor: '#171311',
    heightScale: 1.04,
    widthScale: 0.92,
    bellyBulge: 0.02,
    hasClub: false,
    headAccessory: 'bandana',
    goofyEyes: false,
    buckTeeth: false,
    battleCry: 'HOWZAAAT! Yorker incoming!',
    trait: 'bowler',
  },
  dhaal_dinesh: {
    name: 'Dhaal Dinesh',
    subtitle: 'Shield Wall Partner',
    archetype: 'thug',
    maxHp: 104,
    damage: 11,
    speed: 1.75,
    scoreValue: 380,
    skinTone: '#9A6A44',
    shirtColor: '#0F766E',
    pantsColor: '#FACC15',
    gamchaColor: '#F97316',
    hairColor: '#1C1917',
    heightScale: 1.0,
    widthScale: 1.08,
    bellyBulge: 0.16,
    hasClub: false,
    headAccessory: 'bowl_cut',
    goofyEyes: false,
    buckTeeth: false,
    battleCry: 'Thali bhai, SHIELD WALL!',
    trait: 'shield',
  },
  raju_bike: {
    name: 'Raju Splendor',
    subtitle: 'Motorbike Cousin',
    archetype: 'biker',
    maxHp: 88,
    damage: 13,
    speed: 3.8,
    scoreValue: 450,
    skinTone: '#B57749',
    shirtColor: '#0284C7', // Flashy denim jacket
    pantsColor: '#1E293B',
    gamchaColor: '#FACC15',
    hairColor: '#171311',
    heightScale: 0.98,
    widthScale: 0.96,
    bellyBulge: 0.04,
    hasClub: false,
    headAccessory: 'bandana',
    goofyEyes: false,
    buckTeeth: false,
    battleCry: 'VROOOM! Make way for my Hero bike!',
  },
  moti_pehelwan: {
    name: 'Moti Pehelwan',
    subtitle: 'Slow Powerhouse Mid-Boss',
    archetype: 'thug',
    maxHp: 146,
    damage: 15,
    speed: 1.78,
    scoreValue: 650,
    skinTone: '#AA6B3F',
    shirtColor: '#B91C1C', // Crimson akhara pehelwan vest
    pantsColor: '#FEF3C7', // Cream langot/dhoti
    gamchaColor: '#F59E0B',
    hairColor: '#14110F',
    heightScale: 1.14,
    widthScale: 1.3,
    bellyBulge: 0.25,
    hasClub: false,
    headAccessory: 'bandana',
    goofyEyes: false,
    buckTeeth: false,
    battleCry: 'Welcome to my Banyan Akhara, boys!',
  },
  bade_tau: {
    name: 'BADE TAU',
    subtitle: 'King of the Village Cousins',
    archetype: 'boss',
    maxHp: 220,
    damage: 17,
    speed: 1.92,
    scoreValue: 1200,
    skinTone: '#B27245',
    shirtColor: '#EA580C', // Loud saffron boss kurta
    pantsColor: '#F5EFE6', // Crisp village dhoti
    gamchaColor: '#DC2626',
    hairColor: '#292524',
    heightScale: 1.24,
    widthScale: 1.32,
    bellyBulge: 0.28,
    hasClub: true,
    headAccessory: 'boss_turban',
    goofyEyes: false,
    buckTeeth: false,
    battleCry: 'WHO TOUCHED MY LAND AND MY SHEEP?!',
    bossMoves: ['charge', 'stomp', 'summon', 'charge'],
    specialsAfterRage: true,
  },
};

function createThugShadowTex(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  g.addColorStop(0, 'rgba(15, 8, 4, 0.56)');
  g.addColorStop(0.65, 'rgba(15, 8, 4, 0.24)');
  g.addColorStop(1, 'rgba(15, 8, 4, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// where the joints sit on the cousin rig: hero proportions with the hips at 0.92
const JK = 0.92 / 0.95;
/** how each cousin carries himself (recorded walks, engine/mocap.ts) */
const WALKS: Record<string, string> = {
  bunty: 'walk_bounce', golu: 'walk_bounce', tinku: 'walk', chintu: 'walk_bounce', thali_tiwari: 'walk_slow', bullhorn_bhai: 'walk_posh', jeb_katra: 'walk_cool',
  chappal_chaudhary: 'walk_macho', dhol_daku: 'walk_macho', pappu: 'walk_slow', lathi_lala: 'walk_cool', kalu_goon: 'walk_macho', chappal_chacha: 'walk', mama_ji: 'walk_slow',
  bowler_bablu: 'walk_cool', dhaal_dinesh: 'walk', raju_bike: 'walk_cool', moti_pehelwan: 'walk_macho', bade_tau: 'walk_macho', chai_wallah: 'walk_posh',
};
/** and how he hits: slaps for the idiots, hooks and chops for the thugs, two-handed clubbing with a stick */
const HITS: Record<string, string[]> = {
  slap: ['slash_0', 'slash_1', 'slash_2', 'chop_0'],
  thug: ['hook_1', 'hook_2', 'cross_1', 'reverse_1', 'chop_1', 'upper_1'],
  club: ['chop_0', 'chop_1', 'chop_2'],
  boss: ['chop_0', 'hammer_0', 'hammer_1', 'hammer_2'],
};
// decode everybody's pictures once the title screen has settled
if (typeof window !== 'undefined') setTimeout(() => preloadSkins([ELITE_TURBAN, ...Object.values(COUSIN_SCULPTS).flatMap((c) => [c, c.head])]), 1500);

/**
 * Builds a village cousin: joints, his sculpted body and head (scripts/body/cast.py), and whatever he carries.
 */
export function createVillageThugRig(spec: VillageThugSpec): VillageThugRig {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];
  const hitFlashMaterials: THREE.MeshStandardMaterial[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };
  const key = spec.id.replace(/_(\d+|lab)$/, '');
  const sculpt = COUSIN_SCULPTS[key] ?? COUSIN_SCULPTS.bunty;
  const h = spec.heightScale;
  const goldMat = trackMat(new THREE.MeshStandardMaterial({ color: '#F59E0B', roughness: 0.22, metalness: 0.88 }));

  const root = new THREE.Group();
  root.name = `thug_${spec.id}`;

  // Contact shadow disc
  const shadowTex = createThugShadowTex();
  textures.push(shadowTex);
  const shadowDisc = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(1.42 * spec.widthScale, 1.05 * spec.widthScale)),
    trackMat(new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }))
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.018;
  root.add(shadowDisc);

  // ── JOINTS ──
  const joint = (parent: THREE.Object3D, x: number, y: number, z = 0) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  };
  const bodyScale = joint(root, 0, 0);
  bodyScale.scale.setScalar(h);
  const hips = joint(bodyScale, 0, 0.92);
  const torso = joint(hips, 0, 0.12 * JK);
  const headGroup = joint(torso, 0, 0.84 * JK, 0.015 * JK);
  const arm = (side: -1 | 1) => {
    const shoulder = joint(torso, side * sculpt.shoulderX, 0.492 * JK);
    return { shoulder, elbow: joint(shoulder, 0, -0.33 * JK) };
  };
  const leg = (side: -1 | 1) => {
    const hip = joint(hips, side * sculpt.hipX, -0.05 * JK);
    return { hip, knee: joint(hip, 0, -0.44 * JK) };
  };
  const leftArm = arm(-1);
  const rightArm = arm(1);
  const leftLeg = leg(-1);
  const rightLeg = leg(1);
  // heel and toe of each foot, for keeping them on the floor
  root.userData.solePoints = [leftLeg.knee, rightLeg.knee].flatMap((k) => [joint(k, 0, -0.468 * JK, -0.07), joint(k, 0, -0.468 * JK, 0.17)]);
  root.userData.girth = sculpt.girth;
  root.userData.moves = { idle: null, walk: WALKS[key] ?? 'walk', sets: { attack: HITS[spec.archetype === 'boss' ? 'boss' : spec.hasClub ? 'club' : spec.archetype === 'thug' ? 'thug' : 'slap'] } };

  // ── BODY AND HEAD ──
  const J = {
    hips, torso, headGroup, leftShoulder: leftArm.shoulder, leftElbow: leftArm.elbow, rightShoulder: rightArm.shoulder, rightElbow: rightArm.elbow,
    leftHip: leftLeg.hip, leftKnee: leftLeg.knee, rightHip: rightLeg.hip, rightKnee: rightLeg.knee,
  };
  const body = attachSculptedBody('cousin_' + key, root, J, new Set([headGroup]), 2, { ...sculpt, aPose: 0.87 })!;
  body.mats.forEach((m) => {
    trackMat(m);
    hitFlashMaterials.push(m);
  });
  const dizzyStarsGroup = new THREE.Group();
  const faceSkinMat = trackMat(attachSculptedHead('cousin_' + key, root, headGroup, dizzyStarsGroup, 2, sculpt.head)!);
  faceSkinMat.userData.baseColor = new THREE.Color('#FFFFFF'); // tinted red when hurt, see applyThugPose
  const hs = sculpt.headSize;
  if (spec.elite) {
    const crown = sculptedProp('elite_turban', ELITE_TURBAN);
    trackMat(crown.material as THREE.Material);
    crown.scale.setScalar(hs * 1.16); // big enough to swallow whatever he already wears
    crown.position.y = 0.016;
    headGroup.add(crown);
  }

  // ── THINGS HE CARRIES ──
  const handY = sculpt.handY;
  const props: THREE.Object3D[] = [];
  if (spec.name === 'Dhol Daku') {
    // A dhol drum slung in front of his belly
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 64;
    const g = c.getContext('2d')!;
    g.fillStyle = '#B91C1C';
    g.fillRect(0, 0, 128, 64);
    g.strokeStyle = '#FDE68A';
    g.lineWidth = 3;
    g.beginPath();
    for (let x = 0; x <= 128; x += 16) {
      g.moveTo(x, 4);
      g.lineTo(x + 8, 60);
      g.lineTo(x + 16, 4);
    }
    g.stroke();
    const drumTex = new THREE.CanvasTexture(c);
    drumTex.colorSpace = THREE.SRGBColorSpace;
    textures.push(drumTex);
    const drum = new THREE.Group();
    const pts = [0.13, 0.165, 0.18, 0.165, 0.13].map((r, i) => new THREE.Vector2(r, -0.21 + i * 0.105));
    const shell = new THREE.Mesh(trackGeo(new THREE.LatheGeometry(pts, 20)), trackMat(new THREE.MeshStandardMaterial({ map: drumTex, roughness: 0.6 })));
    shell.castShadow = true;
    const skinHead = trackMat(new THREE.MeshStandardMaterial({ color: '#F5E6C8', roughness: 0.8 }));
    const hoop = trackGeo(new THREE.TorusGeometry(0.132, 0.014, 6, 20));
    const capGeo = trackGeo(new THREE.CircleGeometry(0.13, 20));
    for (const s of [-1, 1]) {
      const cap = new THREE.Mesh(capGeo, skinHead);
      cap.position.y = s * 0.211;
      cap.rotation.x = (-s * Math.PI) / 2;
      const ring = new THREE.Mesh(hoop, goldMat);
      ring.position.y = s * 0.205;
      ring.rotation.x = Math.PI / 2;
      drum.add(cap, ring);
    }
    drum.add(shell);
    drum.rotation.z = Math.PI / 2 - 0.18;
    drum.position.set(0.05, 0.03, 0.44);
    torso.add(drum);
    props.push(drum);
  }

  // Heavy bamboo club / boss gada in right hand
  if (spec.hasClub) {
    const woodMat = trackMat(new THREE.MeshStandardMaterial({ color: '#784824', roughness: 0.72, metalness: 0.08 }));
    const isBoss = spec.archetype === 'boss';
    const clubGroup = new THREE.Group();
    clubGroup.position.set(0, handY, 0.02);
    clubGroup.rotation.x = Math.PI * 0.44;
    const shaft = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.026, 0.036, isBoss ? 1.1 : 0.88, 10)), woodMat);
    shaft.position.y = isBoss ? 0.45 : 0.35;
    shaft.castShadow = true;
    clubGroup.add(shaft);
    const bandMat = trackMat(new THREE.MeshStandardMaterial({ color: '#C4231F', roughness: 0.8 }));
    const bandGeo = trackGeo(new THREE.CylinderGeometry(0.034, 0.036, 0.05, 10));
    for (const y of isBoss ? [0.2, 0.7] : [0.6, 0.7]) {
      const b = new THREE.Mesh(bandGeo, bandMat);
      b.position.y = y;
      clubGroup.add(b);
    }
    if (isBoss) {
      // Brass gada: ribbed ball with a spike
      const ribs = Array.from({ length: 13 }, (_, i) => {
        const a = (i / 12) * Math.PI;
        return new THREE.Vector2(Math.max(0.001, Math.sin(a) * 0.15 * (1 + 0.06 * Math.cos(i * Math.PI))), -Math.cos(a) * 0.15);
      });
      const bulb = new THREE.Mesh(trackGeo(new THREE.LatheGeometry(ribs, 18)), goldMat);
      bulb.position.y = 0.98;
      bulb.castShadow = true;
      const spike = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.03, 0.12, 8)), goldMat);
      spike.position.y = 1.17;
      clubGroup.add(bulb, spike);
    }
    rightArm.elbow.add(clubGroup);
    props.push(clubGroup);
  }

  // Steel thali shield on the left forearm
  if (spec.trait === 'shield') {
    const steel = trackMat(new THREE.MeshStandardMaterial({ color: '#D1D5DB', roughness: 0.28, metalness: 0.85 }));
    const shield = new THREE.Group();
    shield.position.set(0, handY + 0.08, 0.13);
    shield.rotation.x = Math.PI / 2;
    const plate = new THREE.Mesh(
      trackGeo(new THREE.LatheGeometry([[0.001, 0.03], [0.07, 0.028], [0.085, 0.012], [0.27, 0.008], [0.3, 0.03], [0.345, 0.036], [0.35, 0.024], [0.31, 0.012], [0.28, -0.01], [0.001, -0.012]].reverse().map(([x, y]) => new THREE.Vector2(x, y)), 30)),
      steel
    );
    plate.castShadow = true;
    const boss = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.07, 12, 10)), goldMat);
    boss.position.y = 0.03;
    boss.scale.y = 0.6;
    shield.add(plate, boss);
    leftArm.elbow.add(shield);
    props.push(shield);
  }

  // Slipper (or cricket ball) ready to hurl
  if (spec.archetype === 'ranged') {
    const slipper = new THREE.Group();
    slipper.position.set(0, handY, 0.06);
    if (spec.trait === 'bowler') {
      const ball = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.055, 14, 10)), trackMat(new THREE.MeshStandardMaterial({ color: '#B91C1C', roughness: 0.4 })));
      const seam = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.055, 0.005, 5, 20)), trackMat(new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.7 })));
      seam.rotation.x = 0.5;
      slipper.add(ball, seam);
    } else {
      const sole = new THREE.Mesh(trackGeo(new RoundedBoxGeometry(0.11, 0.03, 0.28, 3, 0.014)), trackMat(new THREE.MeshStandardMaterial({ color: '#0284C7', roughness: 0.65, metalness: 0.05 })));
      const strap = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.05, 0.012, 6, 10, Math.PI)), trackMat(new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.7 })));
      strap.position.set(0, 0.02, 0.03);
      slipper.add(sole, strap);
    }
    rightArm.elbow.add(slipper);
    props.push(slipper);
  }
  // Bullhorn Bhai's loudspeaker
  if (spec.trait === 'screamer') {
    const horn = new THREE.Group();
    horn.position.set(0, handY, 0.06);
    horn.rotation.x = Math.PI * 0.62;
    const cone = new THREE.Mesh(trackGeo(new THREE.LatheGeometry([[0.03, -0.1], [0.036, 0.02], [0.06, 0.12], [0.12, 0.24], [0.13, 0.24], [0.066, 0.11], [0.001, 0.0]].map(([x, y]) => new THREE.Vector2(x, y)), 18)), trackMat(new THREE.MeshStandardMaterial({ color: '#F1EADB', roughness: 0.5 })));
    const back = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.05, 0.05, 0.08, 12)), trackMat(new THREE.MeshStandardMaterial({ color: '#C4231F', roughness: 0.6 })));
    back.position.y = -0.1;
    horn.add(cone, back);
    rightArm.elbow.add(horn);
    props.push(horn);
  }

  // Raju Splendor rides a glossy 3D Indian Village Motorbike (hidden once knocked off!)
  let bikeGroup: THREE.Group | undefined;
  let bikeWheels: THREE.Mesh[] | undefined;
  if (spec.archetype === 'biker') {
    const bike = buildRajuBike(trackGeo, trackMat, (t) => {
      textures.push(t);
      return t;
    });
    bikeGroup = bike.group;
    bikeWheels = bike.wheels;
    root.add(bikeGroup);
  }

  // Spinning 3D stars above head when enemy enters Dizzy FINISH! or KO state (zero GC!)
  dizzyStarsGroup.position.set(0, 0.5, 0);
  dizzyStarsGroup.visible = false;
  const starMat = trackMat(new THREE.MeshBasicMaterial({ color: '#FDE047' }));
  const starGeo = trackGeo(new THREE.OctahedronGeometry(0.085, 0));
  for (let s = 0; s < 4; s++) {
    const angle = (s / 4) * Math.PI * 2;
    const star = new THREE.Mesh(starGeo, starMat);
    star.position.set(Math.cos(angle) * 0.34, 0, Math.sin(angle) * 0.34);
    dizzyStarsGroup.add(star);
  }
  headGroup.add(dizzyStarsGroup);

  // Comic X / Spiral Dizzy Eyes mounted flush over the eyes during Dizzy / KO!
  const dizzyEyesGroup = new THREE.Group();
  dizzyEyesGroup.visible = false;
  const xBarGeo = trackGeo(new THREE.BoxGeometry(0.082, 0.018, 0.012));
  const xMat = trackMat(new THREE.MeshBasicMaterial({ color: '#141210' }));
  const swirlRingGeo = trackGeo(new THREE.TorusGeometry(0.044, 0.009, 6, 16));
  const swirlMat = trackMat(new THREE.MeshBasicMaterial({ color: '#FEF08A' }));
  [-0.064, 0.064].forEach((ex) => {
    const eyeSocket = new THREE.Group();
    eyeSocket.position.set(ex * hs, 0.012 * hs, 0.196 * hs);
    const ring = new THREE.Mesh(swirlRingGeo, swirlMat);
    const bar1 = new THREE.Mesh(xBarGeo, xMat);
    bar1.rotation.z = Math.PI / 4;
    bar1.position.z = 0.006;
    const bar2 = new THREE.Mesh(xBarGeo, xMat);
    bar2.rotation.z = -Math.PI / 4;
    bar2.position.z = 0.006;
    eyeSocket.add(ring, bar1, bar2);
    dizzyEyesGroup.add(eyeSocket);
  });
  headGroup.add(dizzyEyesGroup);

  // Fiery golden Moustache Rage aura for Boss Bade Tau Phase 2!
  let bossRageAura: THREE.Group | undefined;
  if (spec.archetype === 'boss') {
    bossRageAura = new THREE.Group();
    bossRageAura.visible = false;
    const auraMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: '#F59E0B',
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    const auraCoreMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: '#FEF08A',
        transparent: true,
        opacity: 0.38,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    const groundRing = new THREE.Mesh(trackGeo(new THREE.RingGeometry(0.68, 1.04, 28)), auraMat);
    groundRing.rotation.x = -Math.PI / 2;
    groundRing.position.y = 0.045;
    const flameShell = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.66, 0.88, 2.25, 16, 1, true)),
      auraCoreMat
    );
    flameShell.position.y = 1.15;
    bossRageAura.add(groundRing, flameShell);
    root.add(bossRageAura);
  }

  // Performance: each thing he carries becomes one mesh per material
  for (const g of props) mergeStatic(g, new Set<THREE.Object3D>(), (x) => void trackGeo(x), { bakeColor: true });
  stylizeCharacter(root);

  const dispose = () => {
    geometries.forEach((g) => g.dispose()); // the sculpts themselves are shared and stay loaded
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
  };

  return {
    root,
    bodyRoot: bodyScale,
    face: (headGroup.userData.face as FaceState | undefined) ?? null,
    hips,
    torso,
    headGroup,
    leftShoulder: leftArm.shoulder,
    leftElbow: leftArm.elbow,
    rightShoulder: rightArm.shoulder,
    rightElbow: rightArm.elbow,
    leftHip: leftLeg.hip,
    leftKnee: leftLeg.knee,
    rightHip: rightLeg.hip,
    rightKnee: rightLeg.knee,
    shadowDisc,
    hitFlashMaterials,
    faceSkinMat,
    dizzyStarsGroup,
    dizzyEyesGroup,
    hitKind: 0,
    bossRageAura,
    bikeGroup,
    bikeWheels,
    dispose,
  };
}

/**
 * Procedural animation for Village Idiots, Street Thugs, and Boss Bade Tau.
 */
export function applyThugPose(
  rig: VillageThugRig,
  action: ThugAction,
  phase: number,
  time: number,
  facing: 1 | -1,
  yHeight: number,
  hitFlash: number,
  isIdiot: boolean,
  phase2Rage = false,
  visualYaw?: number
) {
  // Smooth turning orientation along combat X axis
  rig.root.rotation.y =
    visualYaw !== undefined ? visualYaw : facing === 1 ? Math.PI * 0.48 : -Math.PI * 0.48;

  // Toggle & animate spinning overhead dizzy stars + dizzy X/spiral eyes on Dizzy / KO!
  const isDizzyOrKo = action === 'dizzy' || action === 'ko';
  rig.dizzyStarsGroup.visible = isDizzyOrKo;
  rig.dizzyEyesGroup.visible = isDizzyOrKo;
  if (isDizzyOrKo) {
    rig.dizzyStarsGroup.rotation.y = time * 6.8;
    rig.dizzyStarsGroup.position.y = 0.52 + Math.sin(time * 9) * 0.05;
    for (let c = 0; c < rig.dizzyEyesGroup.children.length; c++) {
      rig.dizzyEyesGroup.children[c].rotation.z = time * (c === 0 ? 7.5 : -7.5);
    }
  }

  // Toggle & pulse Bade Tau Phase 2 Moustache Rage golden aura
  if (rig.bossRageAura) {
    rig.bossRageAura.visible = phase2Rage && action !== 'ko';
    if (rig.bossRageAura.visible) {
      const pulse = 1 + Math.sin(time * 14) * 0.1;
      rig.bossRageAura.scale.set(pulse, 1 + Math.sin(time * 11) * 0.08, pulse);
      rig.bossRageAura.rotation.y = time * 2.8;
    }
  }

  // Crisp WHITE body hit-flash on impact + readable telegraph pulse during windup!
  const flash = Math.max(0, Math.min(1, hitFlash));
  const windupPulse =
    action === 'windup' || action === 'boss_shockwave'
      ? 0.55 + Math.abs(Math.sin(phase * Math.PI * 3.5)) * 0.65
      : action === 'dizzy'
        ? 0.25 + Math.abs(Math.sin(time * 8)) * 0.25
        : 0;
  for (let i = 0; i < rig.hitFlashMaterials.length; i++) {
    if (flash > 0.04) {
      // Crisp arcade white flash on landed hits!
      rig.hitFlashMaterials[i].emissive.setRGB(flash * 0.96, flash * 0.96, flash * 0.96);
    } else if (action === 'dizzy') {
      rig.hitFlashMaterials[i].emissive.setRGB(windupPulse * 0.4, windupPulse * 0.32, 0.03);
    } else if (windupPulse > 0) {
      rig.hitFlashMaterials[i].emissive.setRGB(windupPulse * 0.42, windupPulse * 0.15, 0.01); // the clothes stay readable under the glow
    } else if (phase2Rage && action !== 'ko') {
      const glow = 0.16 + Math.sin(time * 9) * 0.08;
      rig.hitFlashMaterials[i].emissive.setRGB(glow * 0.8, glow * 0.2, 0.01);
    } else {
      rig.hitFlashMaterials[i].emissive.setRGB(0, 0, 0);
    }
  }

  // Hurt face red tint + slight squash on impact/hitstun; dazed tint on dizzy/KO
  const isHurtFace = flash > 0.06 || action === 'hitstun';
  const baseSkin = rig.faceSkinMat.userData.baseColor as THREE.Color | undefined;
  if (isHurtFace) {
    rig.faceSkinMat.color.setRGB(1.0, 0.62, 0.56);
    rig.faceSkinMat.emissive.setRGB(0.26 * Math.max(0.4, flash), 0.02, 0.02);
    rig.headGroup.scale.set(1.06, 0.92, 1.03);
  } else if (isDizzyOrKo) {
    if (baseSkin) rig.faceSkinMat.color.copy(baseSkin).lerp(new THREE.Color('#E2E8C8'), 0.25);
    rig.faceSkinMat.emissive.setRGB(0.08, 0.08, 0.02);
    rig.headGroup.scale.set(1, 1, 1);
  } else {
    if (baseSkin) rig.faceSkinMat.color.copy(baseSkin);
    rig.faceSkinMat.emissive.setRGB(0, 0, 0);
    rig.headGroup.scale.set(1, 1, 1);
  }

  // Contact shadow shrinks softly during knockups
  const shScale = Math.max(0.4, 1 - yHeight * 0.24);
  rig.shadowDisc.scale.set(shScale, shScale, 1);
  rig.shadowDisc.position.y = 0.018 - yHeight;

  // Reset defaults
  rig.hips.position.set(0, 0.92, 0);
  rig.hips.rotation.set(0, 0, 0);
  rig.torso.rotation.set(0, 0, 0);
  rig.torso.scale.set(1, 1, 1);
  rig.headGroup.rotation.set(0, 0, 0);
  rig.leftShoulder.rotation.set(-0.35, 0, -0.18);
  rig.leftElbow.rotation.set(-0.65, 0, 0);
  rig.rightShoulder.rotation.set(-0.45, 0, 0.18);
  rig.rightElbow.rotation.set(-0.75, 0, 0);
  rig.leftHip.rotation.set(0, 0, 0);
  rig.leftKnee.rotation.set(0.12, 0, 0);
  rig.rightHip.rotation.set(0, 0, 0);
  rig.rightKnee.rotation.set(0.12, 0, 0);

  if (action === 'idle') {
    // Each cousin gets his own rhythm so a crowd never moves in sync
    const t = time + (rig.root.id % 11) * 0.53;
    const bob = Math.sin(t * (isIdiot ? 6.2 : 4.4));
    const sway = Math.sin(t * (isIdiot ? 3.1 : 2.2));
    rig.torso.scale.set(1, 1 + Math.sin(t * 2.6) * 0.018, 1);
    if (isIdiot) {
      // goofy weight shuffle, loose arms, head wobble
      rig.hips.position.set(sway * 0.05, 0.92 + Math.abs(bob) * 0.03, 0);
      rig.hips.rotation.z = sway * 0.06;
      rig.leftKnee.rotation.x = 0.12 + Math.max(0, sway) * 0.35;
      rig.rightKnee.rotation.x = 0.12 + Math.max(0, -sway) * 0.35;
      rig.torso.rotation.z = sway * 0.09;
      rig.headGroup.rotation.z = Math.sin(t * 5.2) * 0.16;
      rig.headGroup.rotation.y = Math.sin(t * 1.7) * 0.25;
      rig.leftShoulder.rotation.set(-0.5 + bob * 0.18, 0, -0.25 - sway * 0.1);
      rig.rightShoulder.rotation.set(-0.6 - bob * 0.18, 0, 0.25 - sway * 0.1);
      rig.leftElbow.rotation.x = -0.5 + bob * 0.1;
      rig.rightElbow.rotation.x = -0.6 - bob * 0.1;
    } else {
      // street-fighter guard: fists up, bouncing on the balls of the feet
      const hop = Math.abs(Math.sin(t * 4.4));
      rig.hips.position.set(sway * 0.025, 0.9 + hop * 0.035, 0);
      rig.hips.rotation.z = sway * 0.03;
      rig.leftKnee.rotation.x = 0.22 + hop * 0.1;
      rig.rightKnee.rotation.x = 0.22 + hop * 0.1;
      rig.torso.rotation.x = 0.06;
      rig.torso.rotation.z = -sway * 0.03;
      rig.headGroup.rotation.x = -0.05 + bob * 0.03;
      rig.headGroup.rotation.y = Math.sin(t * 1.3) * 0.12;
      rig.leftShoulder.rotation.set(-1.05 + bob * 0.06, 0, -0.2);
      rig.leftElbow.rotation.x = -1.75 + bob * 0.05;
      rig.rightShoulder.rotation.set(-0.95 - bob * 0.06, 0, 0.2);
      rig.rightElbow.rotation.x = -1.6 - bob * 0.05;
    }
  } else if (action === 'walk') {
    // Stride-locked walk: the cycle advances with distance actually covered (no skating), the
    // stance foot stays planted (hips drop as the legs spread), the swing knee lifts the foot.
    const ph = rig.gaitPhase ?? time * (isIdiot ? 11 : 8.4);
    const amp = rig.gaitAmp ?? 1;
    const s = Math.sin(ph);
    const c = Math.cos(ph);
    const hipSwing = (isIdiot ? 0.6 : 0.5) * amp;
    const legL = 0.82;
    rig.leftHip.rotation.x = s * hipSwing;
    rig.rightHip.rotation.x = -s * hipSwing;
    // swing leg (moving forward) bends its knee to clear the ground; stance leg stays nearly straight
    rig.leftKnee.rotation.x = 0.08 + Math.max(0, -c) * 0.85 * amp;
    rig.rightKnee.rotation.x = 0.08 + Math.max(0, c) * 0.85 * amp;
    // keep the planted foot on the ground: hips sink as the legs open, rise as they pass
    const drop = (legL * (1 - Math.cos(s * hipSwing))) * 0.72 + 0.008 * amp;
    rig.hips.position.y = 0.92 - drop + (isIdiot ? Math.abs(c) * 0.02 * amp : 0);
    rig.hips.rotation.y = s * 0.12 * amp;
    rig.hips.rotation.z = c * 0.035 * amp;
    rig.torso.rotation.x = (isIdiot ? 0.16 : 0.1) + 0.03 * amp;
    rig.torso.rotation.y = -s * 0.16 * amp;
    rig.torso.rotation.z = -c * (isIdiot ? 0.06 : 0.025) * amp;
    rig.headGroup.rotation.y = s * 0.1 * amp;
    rig.headGroup.rotation.z = c * (isIdiot ? 0.08 : 0.03) * amp;
    rig.headGroup.rotation.x = -0.08;
    // arms swing against the legs, elbows soft
    const armSwing = (isIdiot ? 0.7 : 0.5) * amp;
    rig.leftShoulder.rotation.x = (isIdiot ? -0.35 : -0.15) - s * armSwing;
    rig.rightShoulder.rotation.x = (isIdiot ? -0.35 : -0.15) + s * armSwing;
    rig.leftShoulder.rotation.z = -0.12;
    rig.rightShoulder.rotation.z = 0.12;
    rig.leftElbow.rotation.x = -0.35 - Math.max(0, -s) * 0.35 * amp;
    rig.rightElbow.rotation.x = -0.35 - Math.max(0, s) * 0.35 * amp;
  } else if (action === 'windup') {
    // Clear telegraphed arcade anticipation windup so player can read & dodge/parry!
    const t = Math.min(1, phase);
    const ease = t * t * (3 - 2 * t);
    rig.hips.position.z = -0.08 * ease;
    rig.torso.rotation.y = -0.62 * ease;
    rig.torso.rotation.x = -0.2 * ease;
    rig.rightShoulder.rotation.set(-2.3 * ease, 0, 0.58 * ease);
    rig.rightElbow.rotation.x = -0.35;
    rig.leftShoulder.rotation.set(-0.9, 0, -0.4);
    rig.headGroup.rotation.x = -0.14 * ease;
    rig.headGroup.rotation.y = 0.28 * ease;
  } else if (action === 'attack') {
    const p = Math.min(1, phase);
    // Fast eased snap strike -> slower return recovery
    const strike = p < 0.4 ? 1 - Math.pow(1 - p / 0.4, 3) : 1 - Math.pow((p - 0.4) / 0.6, 2);
    rig.hips.position.z = 0.12 * strike;
    rig.hips.rotation.y = 0.28 * strike;
    rig.torso.rotation.y = 0.68 * strike;
    rig.torso.rotation.x = 0.28 * strike;
    rig.headGroup.rotation.y = -0.25 * strike;
    rig.rightShoulder.rotation.set(-1.68 - 0.45 * (1 - strike), 0, -0.12 * strike);
    rig.rightElbow.rotation.x = -0.16;
    rig.leftShoulder.rotation.set(0.35 * strike, 0, -0.35);
    rig.rightHip.rotation.x = -0.3 * strike;
    rig.leftHip.rotation.x = 0.25 * strike;
  } else if (action === 'block') {
    // Forearms crossed in front of the face, chin tucked, braced stance
    rig.hips.position.y = 0.88;
    rig.hips.position.z = -0.04;
    rig.torso.rotation.x = 0.18;
    rig.headGroup.rotation.x = 0.22;
    rig.leftShoulder.rotation.set(-1.75, 0, 0.55);
    rig.rightShoulder.rotation.set(-1.75, 0, -0.55);
    rig.leftElbow.rotation.x = -1.55;
    rig.rightElbow.rotation.x = -1.55;
    rig.leftHip.rotation.x = 0.28;
    rig.rightHip.rotation.x = -0.18;
  } else if (action === 'taunt') {
    const wiggle = Math.sin(time * 14);
    rig.hips.position.y = 0.92 + Math.abs(wiggle) * 0.07;
    rig.leftShoulder.rotation.set(-2.3, 0, -0.5 + wiggle * 0.2);
    rig.rightShoulder.rotation.set(-2.3, 0, 0.5 - wiggle * 0.2);
    rig.headGroup.rotation.z = wiggle * 0.24;
  } else if (action === 'hitstun') {
    const p = Math.min(1, phase);
    // Snappy reaction then smooth recovery; shape depends on where the hit landed
    const pw = rig.hitPower ?? 1;
    const recoil = (p < 0.2 ? 1 - Math.pow(1 - p / 0.2, 3) : Math.cos(((p - 0.2) / 0.8) * Math.PI * 0.5)) * pw;
    // stagger: quick steps (back, or forward if hit from behind) while recovering; bigger hits stagger more
    const step = Math.sin(p * Math.PI * 2) * (1 - p) * (0.8 + 0.4 * pw) * (rig.hitBack ? -1 : 1);
    if (rig.hitBack) {
      // shoved from behind: lurches forward, arms fly back, head whips
      rig.hips.position.z = 0.1 * recoil;
      rig.hips.position.y = 0.92 - 0.05 * recoil;
      rig.torso.rotation.x = 0.6 * recoil;
      rig.headGroup.rotation.x = -0.35 * recoil;
      rig.leftShoulder.rotation.set(0.7 * recoil, 0, -0.5 * recoil);
      rig.rightShoulder.rotation.set(0.7 * recoil, 0, 0.5 * recoil);
      rig.leftHip.rotation.x = 0.35 * step;
      rig.rightHip.rotation.x = -0.35 * step;
      rig.leftKnee.rotation.x = 0.25 + Math.abs(step) * 0.4;
      rig.rightKnee.rotation.x = 0.25 + Math.abs(step) * 0.3;
    } else {
    rig.leftHip.rotation.x = 0.35 * step;
    rig.rightHip.rotation.x = -0.35 * step;
    rig.leftKnee.rotation.x = 0.25 + Math.max(0, step) * 0.4;
    rig.rightKnee.rotation.x = 0.25 + Math.max(0, -step) * 0.4;
    const k = rig.hitKind;
    if (k === 1) {
      // body shot: doubles over, arms clutch the stomach
      rig.hips.position.z = -0.08 * recoil;
      rig.hips.position.y = 0.92 - 0.08 * recoil;
      rig.torso.rotation.x = 0.55 * recoil;
      rig.headGroup.rotation.x = 0.3 * recoil;
      rig.leftShoulder.rotation.set(-0.55 * recoil, 0, -0.15);
      rig.rightShoulder.rotation.set(-0.55 * recoil, 0, 0.15);
      rig.leftElbow.rotation.x = -1.5;
      rig.rightElbow.rotation.x = -1.5;
    } else if (k === 2) {
      // leg kick: knee buckles, drops and hops on the other leg
      rig.hips.position.y = 0.92 - 0.16 * recoil;
      rig.hips.rotation.z = 0.22 * recoil;
      rig.leftKnee.rotation.x = 0.25 + 1.1 * recoil;
      rig.leftHip.rotation.x = -0.5 * recoil;
      rig.torso.rotation.x = 0.2 * recoil;
      rig.leftShoulder.rotation.set(-0.6, 0, -0.9 * recoil);
      rig.rightShoulder.rotation.set(-0.6, 0, 0.9 * recoil);
    } else {
      // head shot: head snaps back and to the side, upper body twists away
      const side = k === 3 ? 1 : -1;
      rig.hips.position.z = -0.1 * recoil;
      rig.torso.rotation.x = -0.38 * recoil;
      rig.torso.rotation.y = side * 0.45 * recoil;
      rig.headGroup.rotation.x = -0.45 * recoil;
      rig.headGroup.rotation.y = side * 0.6 * recoil;
      rig.headGroup.rotation.z = side * 0.25 * recoil;
      rig.leftShoulder.rotation.set(-0.75, 0, -0.78 * recoil);
      rig.rightShoulder.rotation.set(-0.75, 0, 0.78 * recoil);
    }
    }
  } else if (action === 'clinched') {
    // Hunched over in a headlock/collar grab, flailing helplessly!
    const flail = Math.sin(time * 22);
    rig.hips.position.y = 0.8;
    rig.hips.position.z = -0.08;
    rig.torso.rotation.x = 0.95;
    rig.headGroup.rotation.x = 0.25;
    rig.headGroup.rotation.z = flail * 0.12;
    // arms grabbing at the hero's waist
    rig.leftShoulder.rotation.set(-1.0 + flail * 0.3, 0, -0.35);
    rig.rightShoulder.rotation.set(-1.0 - flail * 0.3, 0, 0.35);
    rig.leftElbow.rotation.x = -0.7;
    rig.rightElbow.rotation.x = -0.7;
    rig.leftHip.rotation.x = -0.35;
    rig.rightHip.rotation.x = 0.05;
    rig.leftKnee.rotation.x = 0.35;
    rig.rightKnee.rotation.x = 0.25;
  } else if (action === 'slammed') {
    // Lifted and thrown: body stiff as a plank, arms and legs flapping in panic
    const flap = Math.sin(time * 26);
    rig.hips.position.y = 0.92;
    rig.torso.rotation.x = -0.1;
    rig.headGroup.rotation.x = -0.35;
    rig.leftShoulder.rotation.set(-2.6 + flap * 0.45, 0, -0.9);
    rig.rightShoulder.rotation.set(-2.6 - flap * 0.45, 0, 0.9);
    rig.leftElbow.rotation.x = -0.3;
    rig.rightElbow.rotation.x = -0.3;
    rig.leftHip.rotation.x = 0.25 + flap * 0.35;
    rig.rightHip.rotation.x = 0.25 - flap * 0.35;
    rig.leftKnee.rotation.x = 0.5;
    rig.rightKnee.rotation.x = 0.5;
  } else if (action === 'bowled') {
    // Hurled across the village street spinning like a human bowling ball!
    rig.hips.position.y = 0.92;
    rig.hips.rotation.x = -Math.PI * 0.45;
    rig.hips.rotation.z = time * 16;
    rig.leftShoulder.rotation.set(-2.2, 0, -0.75);
    rig.rightShoulder.rotation.set(-2.2, 0, 0.75);
    rig.leftHip.rotation.x = 0.35;
    rig.rightHip.rotation.x = -0.35;
  } else if (action === 'dizzy') {
    // Wobbly groggy stagger waiting for a FINISH! takedown
    const sway = Math.sin(time * 5.2);
    rig.hips.position.y = 0.84 + Math.abs(sway) * 0.03;
    rig.torso.rotation.z = sway * 0.22;
    rig.torso.rotation.x = 0.26;
    rig.headGroup.rotation.z = -sway * 0.34;
    rig.headGroup.rotation.x = 0.28;
    rig.leftShoulder.rotation.set(-0.22, 0, -0.36 + sway * 0.12);
    rig.rightShoulder.rotation.set(-0.22, 0, 0.36 + sway * 0.12);
    rig.leftElbow.rotation.x = -0.35;
    rig.rightElbow.rotation.x = -0.35;
    rig.leftKnee.rotation.x = 0.36;
    rig.rightKnee.rotation.x = 0.36;
  } else if (action === 'rear_grab') {
    // Locking the hero in a tight Double Dragon cooperative rear bear-hug!
    const strain = Math.sin(time * 18) * 0.06;
    rig.hips.position.y = 0.88;
    rig.torso.rotation.x = 0.18 + strain;
    rig.leftShoulder.rotation.set(-1.35, 0, -0.22);
    rig.rightShoulder.rotation.set(-1.35, 0, 0.22);
    rig.leftElbow.rotation.x = -1.45;
    rig.rightElbow.rotation.x = -1.45;
    rig.leftHip.rotation.x = -0.22;
    rig.rightHip.rotation.x = 0.22;
  } else if (action === 'boss_roar') {
    // Dramatic chest-out Moustache Rage roar!
    const tremor = Math.sin(time * 32) * 0.05;
    rig.hips.position.y = 0.9 + Math.abs(tremor);
    rig.torso.rotation.x = -0.28;
    rig.headGroup.rotation.x = -0.38;
    rig.leftShoulder.rotation.set(-1.9 + tremor, 0, -0.95);
    rig.rightShoulder.rotation.set(-1.9 - tremor, 0, 0.95);
    rig.leftElbow.rotation.x = -1.1;
    rig.rightElbow.rotation.x = -1.1;
    rig.leftKnee.rotation.x = 0.28;
    rig.rightKnee.rotation.x = 0.28;
  } else if (action === 'boss_shockwave') {
    // Telegraph raise-arms leap -> seismic ground-pound slam!
    const p = Math.min(1, phase);
    if (p < 0.58) {
      const t = p / 0.58;
      rig.hips.position.y = 0.92 + Math.sin(t * Math.PI) * 0.22;
      rig.torso.rotation.x = -0.24 * t;
      rig.leftShoulder.rotation.set(-2.55 * t, 0, -0.35);
      rig.rightShoulder.rotation.set(-2.55 * t, 0, 0.35);
      rig.leftElbow.rotation.x = -0.5;
      rig.rightElbow.rotation.x = -0.5;
    } else {
      const slam = Math.min(1, (p - 0.58) / 0.2);
      rig.hips.position.y = THREE.MathUtils.lerp(0.96, 0.62, slam);
      rig.torso.rotation.x = 0.48 * slam;
      rig.leftShoulder.rotation.set(-0.75 * slam, 0, -0.45);
      rig.rightShoulder.rotation.set(-0.75 * slam, 0, 0.45);
      rig.leftElbow.rotation.x = -0.25;
      rig.rightElbow.rotation.x = -0.25;
      rig.leftHip.rotation.x = -0.65 * slam;
      rig.rightHip.rotation.x = -0.65 * slam;
      rig.leftKnee.rotation.x = 1.05 * slam;
      rig.rightKnee.rotation.x = 1.05 * slam;
    }
  } else if (action === 'knockdown' || action === 'ko') {
    // Fall backward -> lie flat on ground briefly -> get back up (on knockdown)
    let fall: number;
    if (action === 'ko') {
      const t = Math.min(1, phase * 1.8);
      fall = 1 - Math.pow(1 - t, 2);
      rig.headGroup.rotation.z = Math.sin(time * 7) * 0.16 * fall;
    } else if (phase < 0.3) {
      const t = phase / 0.3;
      fall = 1 - Math.pow(1 - t, 2);
    } else if (phase < 0.72) {
      fall = 1;
    } else {
      const t = (phase - 0.72) / 0.28;
      const easeUp = t * t * (3 - 2 * t);
      fall = 1 - easeUp;
    }
    rig.hips.position.y = THREE.MathUtils.lerp(0.92, 0.22, fall);
    rig.hips.rotation.x = -Math.PI * 0.48 * fall;
    rig.torso.rotation.x = phase > 0.72 && action === 'knockdown' ? 0.28 * (1 - fall) : -0.14 * fall;
    rig.leftShoulder.rotation.set(-0.4, 0, -0.95 * fall - 0.12);
    rig.rightShoulder.rotation.set(-0.4, 0, 0.95 * fall + 0.12);
    rig.leftHip.rotation.x = 0.22 * fall;
    rig.rightHip.rotation.x = -0.15 * fall;
    if (action === 'knockdown' && phase > 0.72) {
      // Getting up: push off the ground with the hands, one knee up, then stand
      const up = 1 - fall;
      const mid = Math.sin(up * Math.PI);
      rig.torso.rotation.x = 0.55 * mid;
      rig.leftShoulder.rotation.set(0.35 * mid - 0.4 * (1 - mid), 0, -0.3);
      rig.rightShoulder.rotation.set(0.35 * mid - 0.4 * (1 - mid), 0, 0.3);
      rig.leftElbow.rotation.x = -0.25;
      rig.rightElbow.rotation.x = -0.25;
      rig.leftHip.rotation.x = -1.1 * mid;
      rig.leftKnee.rotation.x = 1.4 * mid + 0.1;
      rig.rightKnee.rotation.x = 0.6 * mid + 0.1;
    }
  }

  // Recorded movement for walking, being hit, falling, lying and getting up (leg kicks keep their own buckle)
  const legHit = action === 'hitstun' && rig.hitKind === 2 && !rig.hitBack;
  const recorded =
    (action === 'walk' || action === 'idle' || action === 'attack' || action === 'knockdown' || action === 'ko' || (action === 'hitstun' && !legHit)) &&
    applyMocap(rig as unknown as ArticulatedFighterRig, action, phase, time, rig.hitBack && action !== 'walk' ? 1 : 0);
  if (!recorded) rig.root.userData.bodyGround = false;
  if (rig.face) animateFace(rig.face, FACE_OF[action] ?? action, phase, hitFlash);
  if (recorded) {
    keepFeetDown(rig, action);
    return;
  }

  // Strict anatomical anti-clipping clamps for all enemy limbs
  rig.leftShoulder.rotation.z = THREE.MathUtils.clamp(rig.leftShoulder.rotation.z, -1.4, -0.06);
  rig.rightShoulder.rotation.z = THREE.MathUtils.clamp(rig.rightShoulder.rotation.z, 0.06, 1.4);
  rig.leftElbow.rotation.x = THREE.MathUtils.clamp(rig.leftElbow.rotation.x, -1.95, -0.1);
  rig.rightElbow.rotation.x = THREE.MathUtils.clamp(rig.rightElbow.rotation.x, -1.95, -0.1);
  rig.leftHip.rotation.z = -0.05;
  rig.rightHip.rotation.z = 0.05;
  rig.leftKnee.rotation.x = THREE.MathUtils.clamp(rig.leftKnee.rotation.x, 0.08, 1.95);
  rig.rightKnee.rotation.x = THREE.MathUtils.clamp(rig.rightKnee.rotation.x, 0.08, 1.95);
  keepFeetDown(rig, action);
}

/** which hero expression suits what he is doing (faceAnim.ts) */
const FACE_OF: Partial<Record<ThugAction, string>> = {
  windup: 'block', attack: 'combo_finisher', clinched: 'hitstun', slammed: 'thrown', bowled: 'thrown', dizzy: 'wakeup', taunt: 'victory',
  rear_grab: 'lp', boss_roar: 'roar', boss_shockwave: 'combo_finisher',
};
const AIRBORNE = new Set<ThugAction>(['slammed', 'bowled', 'boss_shockwave', 'knockdown', 'ko']);
const _sole = new THREE.Vector3();
/** Poses turn hips and knees freely: shift the body so the lowest sole (or whatever touches the floor when he is down) rests on it */
function keepFeetDown(rig: VillageThugRig, action: ThugAction) {
  if (rig.root.userData.bodyGround) {
    settleBody(rig as unknown as ArticulatedFighterRig);
    return;
  }
  rig.bodyRoot.position.y = 0;
  if (AIRBORNE.has(action)) return;
  rig.root.updateMatrixWorld(true);
  let low = Infinity;
  for (const s of rig.root.userData.solePoints as THREE.Object3D[]) low = Math.min(low, s.getWorldPosition(_sole).y);
  rig.bodyRoot.position.y = THREE.MathUtils.clamp(0.006 - (low - rig.root.matrixWorld.elements[13]), -0.35, 0.35);
}

/** Raju's red Splendor motorbike (front is +Z). Shared by Raju and the parked/rideable street bike. */
export function buildRajuBike(
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
  trackTex: <T extends THREE.Texture>(t: T) => T
): { group: THREE.Group; wheels: THREE.Mesh[] } {
  const bikeGroup = new THREE.Group();
  const bikeWheels: THREE.Mesh[] = [];
  const bikeRed = trackMat(
    new THREE.MeshStandardMaterial({ color: '#DC2626', roughness: 0.28, metalness: 0.55 })
  );
  const chrome = trackMat(
    new THREE.MeshStandardMaterial({ color: '#E2E8F0', roughness: 0.18, metalness: 0.9 })
  );
  const tireMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#18181B', roughness: 0.88, metalness: 0.05 })
  );
  const lightMat = trackMat(
    new THREE.MeshBasicMaterial({ color: '#FEF08A' })
  );

  const engineMat = trackMat(new THREE.MeshStandardMaterial({ color: '#3F3F46', roughness: 0.5, metalness: 0.6 }));
  // Wheels: tyre, chrome rim, hub and spokes (spin with the tyre)
  const tyreGeo = trackGeo(new THREE.TorusGeometry(0.29, 0.065, 10, 26));
  const rimGeo = trackGeo(new THREE.TorusGeometry(0.235, 0.014, 6, 24));
  const hubGeo = trackGeo(new THREE.CylinderGeometry(0.05, 0.05, 0.1, 12));
  const spokeGeo = trackGeo(new THREE.BoxGeometry(0.008, 0.46, 0.008));
  const makeWheel = (z: number) => {
    const tyre = new THREE.Mesh(tyreGeo, tireMat);
    tyre.position.set(0, 0.34, z);
    tyre.rotation.y = Math.PI / 2;
    tyre.castShadow = true;
    const rim = new THREE.Mesh(rimGeo, chrome);
    const hub = new THREE.Mesh(hubGeo, chrome);
    hub.rotation.x = Math.PI / 2;
    tyre.add(rim, hub);
    for (let k = 0; k < 6; k++) {
      const sp = new THREE.Mesh(spokeGeo, chrome);
      sp.rotation.z = (k * Math.PI) / 6;
      tyre.add(sp);
    }
    bikeWheels!.push(tyre);
    bikeGroup!.add(tyre);
    // mudguard arc over the top
    const guard = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.34, 0.03, 6, 16, Math.PI)), bikeRed);
    guard.position.set(0, 0.34, z);
    guard.rotation.y = Math.PI / 2;
    bikeGroup!.add(guard);
  };
  makeWheel(0.62);
  makeWheel(-0.58);

  // Frame tubes
  const tube = (pts: [number, number, number][], r: number, mat: THREE.Material) => {
    const m = new THREE.Mesh(trackGeo(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q))), 12, r, 8)), mat);
    m.castShadow = true;
    bikeGroup!.add(m);
  };
  tube([[0, 1.0, 0.46], [0, 0.66, 0.2], [0, 0.42, -0.05]], 0.032, bikeRed); // down tube
  tube([[0, 1.0, 0.46], [0, 0.88, 0.05], [0, 0.82, -0.32]], 0.028, bikeRed); // top tube
  tube([[0, 0.42, -0.05], [0, 0.38, -0.3], [0, 0.34, -0.58]], 0.026, bikeRed); // swing arm
  for (const x of [-0.06, 0.06]) tube([[x, 1.02, 0.46], [x, 0.7, 0.55], [x, 0.34, 0.62]], 0.022, chrome); // front forks
  tube([[0.14, 0.44, 0.12], [0.16, 0.4, -0.2], [0.15, 0.42, -0.72]], 0.03, chrome); // exhaust

  // Tank, seat, engine
  const tank = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.2, 16, 12)), bikeRed);
  tank.position.set(0, 0.92, 0.18);
  tank.scale.set(0.82, 0.62, 1.25);
  tank.castShadow = true;
  const seat = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.085, 0.36, 4, 10)), tireMat);
  seat.rotation.x = Math.PI / 2;
  seat.position.set(0, 0.88, -0.27);
  seat.scale.set(1.3, 1, 0.9);
  const engine = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.2, 0.22, 0.3)), engineMat);
  engine.position.set(0, 0.5, 0.06);
  engine.castShadow = true;

  // Handlebar, grips, mirrors, headlight
  const bar = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.018, 0.018, 0.66, 8)), chrome);
  bar.rotation.z = Math.PI / 2;
  bar.position.set(0, 1.08, 0.48);
  const gripGeo = trackGeo(new THREE.CylinderGeometry(0.026, 0.026, 0.12, 8));
  for (const x of [-0.3, 0.3]) {
    const grip = new THREE.Mesh(gripGeo, tireMat);
    grip.rotation.z = Math.PI / 2;
    grip.position.set(x, 1.08, 0.48);
    const mirror = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.04, 10)), chrome);
    mirror.position.set(x * 0.8, 1.26, 0.45);
    const stem = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.006, 0.006, 0.18, 4)), chrome);
    stem.position.set(x * 0.8, 1.17, 0.46);
    bikeGroup.add(grip, mirror, stem);
  }
  const lampBody = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.085, 0.075, 0.1, 14)), chrome);
  lampBody.rotation.x = Math.PI / 2;
  lampBody.position.set(0, 0.98, 0.6);
  const headlight = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.072, 14)), lightMat);
  headlight.position.set(0, 0.98, 0.652);

  // Number plate
  const plateCanvas = document.createElement('canvas');
  plateCanvas.width = 128;
  plateCanvas.height = 48;
  const pg = plateCanvas.getContext('2d')!;
  pg.fillStyle = '#FEF08A';
  pg.fillRect(0, 0, 128, 48);
  pg.fillStyle = '#111';
  pg.font = 'bold 30px sans-serif';
  pg.textAlign = 'center';
  pg.textBaseline = 'middle';
  pg.fillText('RAJU 1', 64, 26);
  const plateTex = new THREE.CanvasTexture(plateCanvas);
  plateTex.colorSpace = THREE.SRGBColorSpace;
  trackTex(plateTex);
  const plate = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.22, 0.08)), trackMat(new THREE.MeshBasicMaterial({ map: plateTex, side: THREE.DoubleSide })));
  plate.position.set(0, 0.62, -0.84);
  plate.rotation.y = Math.PI;

  bikeGroup.add(tank, seat, engine, bar, lampBody, headlight, plate);
  return { group: bikeGroup, wheels: bikeWheels };
}
