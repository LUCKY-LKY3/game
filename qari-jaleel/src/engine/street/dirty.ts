/**
 * Cousins fight dirty (v1.0.138):
 *  - some swings are UNBLOCKABLE (red warning, longer wind-up): guard does nothing, dodge them
 *  - big cousins (thugs / bosses) sometimes lunge for a GRAB: it beats guard; if it lands the hero is
 *    held (mash ATTACK to break free, or SWAP for the partner's rescue) and slammed when time runs out
 *  - cousins pick up lathis lying in the street and swing them (+40% damage, longer reach); they drop
 *    them when knocked down
 */
import * as THREE from 'three';
import { soundEngine } from '../sound';
import type { StreetBrawlEngine } from '../streetBrawlEngine';
import type { EnemyRuntime, HeroRuntime } from './types';
import { LANE_MAX_Z, LANE_MIN_Z, triggerHaptic } from './data';

/** Called when a cousin starts a wind-up: maybe make it an unblockable or a grab */
export function decideDirtyMove(this: StreetBrawlEngine, e: EnemyRuntime) {
  e.unblockable = false;
  e.grabAttempt = false;
  if (this.practiceMode || e.spec.archetype === 'ranged') return;
  const big = e.spec.archetype === 'thug' || e.spec.archetype === 'boss';
  const lvl = this.difficultyLevel;
  if (big && this.grabbedByEnemyUid === null && this.grabGlobalCooldown <= 0 && Math.random() < [0.08, 0.13, 0.18][lvl]) {
    e.grabAttempt = true;
    e.actionDuration += 0.2;
    this.spawnComicPopup(e.x, 2.4, e.z, 'GRAB! DODGE IT', '#C084FC');
    return;
  }
  if ((big || e.armed) && Math.random() < [0.1, 0.16, 0.22][lvl]) {
    e.unblockable = true;
    e.actionDuration += 0.18;
    this.spawnComicPopup(e.x, 2.4, e.z, 'UNBLOCKABLE!', '#EF4444');
  }
}

/** The swing of a grab attempt: grabs the hero in front even through his guard */
export function tryEnemyGrab(this: StreetBrawlEngine, e: EnemyRuntime) {
  const hero = this.getActiveHero();
  if (hero.hp <= 0 || hero.y > 0.1 || hero.invulnTimer > 0 || hero.ridingBikeTimer > 0 || hero.clinchTargetUid !== null) return;
  if (this.grabbedByEnemyUid !== null) return;
  const dx = (hero.x - e.x) * e.facing;
  if (dx < -0.3 || dx > 1.75 || Math.abs(hero.z - e.z) > 0.8) return;
  e.hasHitThisSwing = true;
  this.grabbedByEnemyUid = e.uid;
  this.grabEscapeProgress = 0;
  this.grabHoldTimer = 2.1;
  this.grabSlamMode = true;
  e.action = 'rear_grab';
  e.actionTime = 0;
  e.actionDuration = 2.1;
  hero.isSprinting = false;
  hero.facing = e.x >= hero.x ? 1 : -1;
  hero.action = 'grabbed_struggle';
  hero.actionTime = 0;
  this.releaseClinch(hero);
  soundEngine.playWhoosh(0.7);
  triggerHaptic(40);
  this.spawnComicPopup(hero.x, 2.2, hero.z, 'GRABBED! MASH ATTACK!', '#C084FC');
}

/** Time ran out in a front grab: the cousin slams the hero */
export function enemySlamsHero(this: StreetBrawlEngine, hero: HeroRuntime, grabber: EnemyRuntime) {
  const dmg = Math.round(grabber.spec.damage * 1.6);
  hero.hp = Math.max(0, hero.hp - dmg);
  hero.recoverableHp = 0;
  hero.action = 'knockdown';
  hero.actionTime = 0;
  hero.actionDuration = 1.0;
  hero.vy = 4.2;
  hero.vx = -hero.facing * 2.2;
  hero.hitFlash = 0.9;
  hero.invulnTimer = 1.1;
  this.runStats.hitsTaken++;
  this.runStats.damageTaken += dmg;
  this.spawnComicPopup(hero.x, 2.2, hero.z, 'SLAMMED!', '#EF4444');
  this.spawnDust(hero.x, hero.z, 8);
  this.shakeIntensity = Math.max(this.shakeIntensity, 0.4);
  this.hitstopTimer = Math.max(this.hitstopTimer, 0.08);
  soundEngine.playHit(true, 1);
  triggerHaptic([50, 30, 70]);
  grabber.action = 'taunt';
  grabber.actionTime = 0;
  grabber.actionDuration = 0.8;
  grabber.aiCooldown = 1.5;
}

const lathiGeo = new THREE.CylinderGeometry(0.026, 0.03, 1.15, 8);
const lathiMat = new THREE.MeshStandardMaterial({ color: '#8B5A2B', roughness: 0.7 });
const bandMat = new THREE.MeshStandardMaterial({ color: '#C9A227', roughness: 0.4, metalness: 0.6 });
const bandGeo = new THREE.CylinderGeometry(0.034, 0.034, 0.05, 8);

/** Unarmed cousins walk over to a lathi lying in the street and pick it up. Returns true while heading for one. */
export function seekWeapon(this: StreetBrawlEngine, e: EnemyRuntime, dt: number): boolean {
  if (e.armed || e.spec.hasClub || e.spec.archetype === 'boss' || e.spec.archetype === 'ranged' || this.practiceMode) return false;
  let best: (typeof this.stage.pickups)[number] | null = null;
  let bd = 4.2;
  for (const p of this.stage.pickups) {
    if (!p.active || (p.arcTimer && p.arcTimer > 0) || p.kind !== 'lathi') continue;
    const d = Math.hypot(p.x - e.x, p.z - e.z);
    if (d < bd) {
      bd = d;
      best = p;
    }
  }
  if (!best) return false;
  if (bd < 0.6) {
    this.stage.consumePickup(best);
    armCousin(e);
    this.spawnComicPopup(e.x, 2.3, e.z, 'ARMED!', '#F97316');
    soundEngine.playPickup(false);
    return false;
  }
  const sp = e.spec.speed * 1.05;
  e.x += ((best.x - e.x) / bd) * sp * dt;
  e.z += ((best.z - e.z) / bd) * sp * 0.8 * dt;
  e.facing = best.x >= e.x ? 1 : -1;
  e.action = 'walk';
  return true;
}

function armCousin(e: EnemyRuntime) {
  const g = new THREE.Group();
  const stick = new THREE.Mesh(lathiGeo, lathiMat);
  stick.castShadow = true;
  const band = new THREE.Mesh(bandGeo, bandMat);
  band.position.y = 0.5;
  g.add(stick, band);
  g.position.set(0, -0.345, 0.03);
  g.rotation.x = Math.PI / 2.2;
  e.rig.rightElbow.add(g);
  e.armed = { kind: 'lathi', mesh: g };
}

/** Knocked down or out: he drops the lathi back on the street */
export function checkDisarm(this: StreetBrawlEngine, e: EnemyRuntime) {
  if (!e.armed) return;
  if (e.alive && e.action !== 'knockdown' && e.action !== 'slammed' && e.action !== 'bowled') return;
  e.armed.mesh.parent?.remove(e.armed.mesh);
  e.armed = undefined;
  const tz = THREE.MathUtils.clamp(e.z + 0.6, LANE_MIN_Z + 0.4, LANE_MAX_Z - 0.4);
  this.stage.spawnCrowdDrop('lathi', e.x, e.z, e.x + (Math.random() - 0.5), tz);
}
