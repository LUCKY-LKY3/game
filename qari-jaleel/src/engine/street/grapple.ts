/**
 * Grapples and weapon tosses (v1.0.137).
 *
 * Grab -> the cousin is folded over in front of the hero (clinch). From there:
 *  - HEAVY / GRAB            -> BODY SLAM: hoist him up overhead, drive him flat into the floor in front
 *  - back + HEAVY / GRAB     -> SUPLEX: wrap the waist, arch back and throw him over the shoulder behind
 *  - 3rd clinch knee         -> body slam automatically
 *  - KICK                    -> the old bowling hurl (sends him rolling into his mates)
 * The cousin's position, height and tilt are scripted from the hero's timeline (`e.slam`), so hands
 * and body stay together; the impact does damage, a shockwave to anyone close, dust and shake.
 *
 * Holding a lathi or chair, GRAB throws it spinning at the nearest cousin in front.
 */
import * as THREE from 'three';
import { soundEngine } from '../sound';
import type { StreetBrawlEngine } from '../streetBrawlEngine';
import type { EnemyRuntime, HeroRuntime } from './types';
import { LANE_MAX_Z, LANE_MIN_Z, triggerHaptic } from './data';

export const SLAM_DUR = 0.78;
export const SUPLEX_DUR = 0.86;

const ease = (t: number) => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

/** Start a body slam (back = false) or suplex (back = true) on a cousin held in front */
export function startSlam(this: StreetBrawlEngine, hero: HeroRuntime, target: EnemyRuntime, back: boolean) {
  hero.clinchTargetUid = null;
  hero.clinchTimer = 0;
  hero.clinchKnees = 0;
  hero.isSprinting = false;
  hero.vx = 0;
  hero.vz = 0;
  hero.facing = target.x >= hero.x ? 1 : -1;
  const dur = back ? SUPLEX_DUR : SLAM_DUR;
  hero.action = back ? 'throw_suplex' : 'throw_slam';
  hero.actionTime = 0;
  hero.actionDuration = dur;
  hero.invulnTimer = Math.max(hero.invulnTimer, dur);
  hero.hitIdsThisSwing.clear();
  hero.callout = back ? 'SUPLEX!' : 'BODY SLAM!';
  hero.calloutSeq++;
  if (hero.index === this.activeHeroIndex) this.addStyle('throw', back ? 'suplex' : 'slam');

  target.slam = { hero: hero.index, t: 0, dur, dir: hero.facing, back, landed: false, cx: target.x, cy: 0.9 };
  target.action = 'slammed';
  target.actionTime = 0;
  target.actionDuration = dur + 1.2;
  target.vx = 0;
  target.vy = 0;
  target.vz = 0;
  target.bowlingActive = false;
  soundEngine.playWhoosh(0.7);
  triggerHaptic(30);
}

/** Drives every cousin who is mid-slam along the hero's lift and throw */
export function stepSlams(this: StreetBrawlEngine, dt: number) {
  for (const e of this.enemies) {
    const s = e.slam;
    if (!s) continue;
    const hero = this.heroes[s.hero];
    s.t += dt;
    const p = s.t / s.dur;
    if (!s.landed) {
      if (!e.alive || hero.hp <= 0 || (hero.action !== 'throw_slam' && hero.action !== 'throw_suplex')) {
        // interrupted: just drop him
        e.slam = undefined;
        e.action = 'knockdown';
        e.actionTime = 0;
        e.actionDuration = 0.7;
        e.vy = Math.min(e.vy, 0);
        e.rig.root.rotation.z = 0;
        continue;
      }
      const d = s.dir;
      // x / y here are the cousin's BODY CENTRE relative to the hero's feet (view.ts pivots the
      // tilted rig around that centre so he stays in the hero's hands)
      let x: number, y: number, tilt: number;
      if (!s.back) {
        // BODY SLAM: hoist to the chest (0-.3), press overhead (.3-.58), drive down flat in front (.58-.7)
        if (p < 0.3) {
          const k = ease(p / 0.3);
          x = 0.68 - 0.08 * k;
          y = 0.9 + 0.45 * k;
          tilt = (Math.PI / 2) * k;
        } else if (p < 0.58) {
          const k = ease((p - 0.3) / 0.28);
          x = 0.6 - 0.3 * k;
          y = 1.35 + 0.75 * k;
          tilt = Math.PI / 2;
        } else {
          const k = Math.min(1, (p - 0.58) / 0.12);
          x = 0.3 + 0.9 * k;
          y = 2.1 - 1.82 * k * k;
          tilt = Math.PI / 2 + 0.08 * k;
        }
        e.rig.root.rotation.z = -d * tilt;
      } else {
        // SUPLEX: wrap and lift (0-.25), arc over the hero's shoulder (.25-.68), land on his back behind
        if (p < 0.25) {
          const k = ease(p / 0.25);
          x = 0.66 - 0.12 * k;
          y = 0.9 + 0.2 * k;
          tilt = 0.3 * k;
        } else {
          const k = Math.min(1, (p - 0.25) / 0.43);
          const th = k * Math.PI;
          x = 0.54 * Math.cos(th) - 0.55 * k;
          y = 1.1 + Math.sin(th) * 1.05 - 0.82 * k;
          tilt = 0.3 + 2.1 * ease(k);
        }
        e.rig.root.rotation.z = d * tilt;
      }
      s.cx = hero.x + d * x;
      s.cy = y;
      e.x = s.cx;
      const landAt = s.back ? 0.68 : 0.7;
      if (p >= landAt) landSlam.call(this, e, hero, s.back);
    } else if (p >= 1.6) {
      e.slam = undefined;
    }
  }
}

function landSlam(this: StreetBrawlEngine, e: EnemyRuntime, hero: HeroRuntime, back: boolean) {
  const s = e.slam!;
  s.landed = true;
  e.y = 0;
  e.x = THREE.MathUtils.clamp(e.x, this.lockedMinX - 0.5, this.lockedMaxX + 0.5);
  e.z = THREE.MathUtils.clamp(e.z, LANE_MIN_Z + 0.2, LANE_MAX_Z - 0.2);
  // the impact
  this.damageEnemy(e, hero, s.team ? 46 : back ? 32 : 30, true, s.dir * (back ? -0.6 : 0.6), 1.6, s.team ? 'DOUBLE TEAM SLAM!' : back ? 'SUPLEX!' : 'BODY SLAM!');
  if (e.alive) {
    e.action = 'knockdown';
    e.actionTime = 0;
    e.actionDuration = 1.15;
  }
  e.rollTimer = 0;
  this.spawnDust(e.x, e.z, 9);
  this.spawnParticles(e.x, 0.15, e.z, 18, 4.2);
  this.shakeIntensity = Math.max(this.shakeIntensity, 0.42);
  this.hitstopTimer = Math.max(this.hitstopTimer, 0.09);
  soundEngine.playCarCrash();
  soundEngine.playHit(true, 1);
  triggerHaptic(90);
  this.score += 150;
  // slammed into the scenery: the prop breaks and he takes extra
  for (const sp of this.stage.smashProps) {
    if (sp.broken || Math.hypot(sp.x - e.x, (sp.z - e.z) * 1.2) > 1.7) continue;
    this.smashPropFx(sp, 3, s.dir);
    const label = sp.kind === 'pillar' ? 'PILLAR SLAM!' : sp.kind === 'charpoy' ? 'THROUGH THE CHARPOY!' : sp.kind === 'pump' ? 'PUMP SLAM!' : 'STALL SLAM!';
    if (e.alive) this.damageEnemy(e, hero, 14, true, 0, 1.2, label);
    if (e.alive) {
      e.action = 'knockdown';
      e.actionTime = 0;
      e.actionDuration = 1.3;
    }
    this.score += 200;
    break;
  }
  // into the path of the passing auto-rickshaw
  const r = this.stage.rickshaw;
  if (r.active && Math.abs(r.x - e.x) < 2.2 && Math.abs(r.z - e.z) < 1.2 && e.alive) {
    this.damageEnemy(e, hero, 30, true, r.dir * 4.5, 5.5, 'RICKSHAW SPECIAL!');
    this.score += 300;
  }
  // shockwave knocks over anyone standing close
  for (const o of this.enemies) {
    if (o === e || !o.alive || o.slam) continue;
    const dd = Math.hypot(o.x - e.x, (o.z - e.z) * 1.4);
    if (dd < 1.6) {
      const dir = o.x >= e.x ? 1 : -1;
      this.damageEnemy(o, hero, 10, true, dir * 3.2, 3.4, 'SHOCKWAVE!');
    }
  }
}

/** Throw the held lathi or chair, spinning, at the nearest cousin in front */
export function tossHeldWeapon(this: StreetBrawlEngine, hero: HeroRuntime) {
  const w = hero.heldWeapon;
  if (!w || (w.kind !== 'lathi' && w.kind !== 'chair')) return;
  const src = hero.weaponMeshes[w.kind];
  const mesh = src.clone();
  mesh.visible = true;
  mesh.position.set(hero.x + hero.facing * 0.6, 1.35, hero.z);
  mesh.rotation.set(0, 0, 0);
  mesh.scale.setScalar(w.kind === 'chair' ? 1.15 : 1.25);
  this.scene.add(mesh);
  // aim: curve toward the nearest cousin in front
  let vz = 0;
  let best = 10;
  for (const e of this.enemies) {
    if (!e.alive) continue;
    const fx = (e.x - hero.x) * hero.facing;
    if (fx > 0.4 && fx < best && Math.abs(e.z - hero.z) < 2.4) {
      best = fx;
      vz = ((e.z - hero.z) / fx) * 11.5;
    }
  }
  this.thrownWeapons.push({
    mesh,
    kind: w.kind,
    owner: hero.index,
    x: mesh.position.x,
    y: 1.35,
    z: hero.z,
    vx: hero.facing * 11.5,
    vy: 2.2,
    vz,
    spin: hero.facing * (w.kind === 'lathi' ? 18 : 11),
    life: 1.6,
    hit: false,
  });
  hero.heldWeapon = null;
  this.syncHeroWeaponVisuals(hero);
  hero.action = 'throw_weapon';
  hero.actionTime = 0;
  hero.actionDuration = 0.4;
  hero.callout = w.kind === 'lathi' ? 'LATHI TOSS!' : 'CHAIR TOSS!';
  hero.calloutSeq++;
  soundEngine.playWhoosh(0.65);
  triggerHaptic(25);
}

export function stepThrownWeapons(this: StreetBrawlEngine, dt: number) {
  for (let i = this.thrownWeapons.length - 1; i >= 0; i--) {
    const t = this.thrownWeapons[i];
    t.life -= dt;
    t.x += t.vx * dt;
    t.y += t.vy * dt;
    t.z += t.vz * dt;
    t.vy -= (t.hit ? 14 : 3.2) * dt;
    if (t.y < 0.12) {
      t.y = 0.12;
      t.vy = Math.abs(t.vy) * 0.3;
      t.vx *= 0.5;
      t.vz *= 0.5;
      t.spin *= 0.6;
    }
    t.mesh.position.set(t.x, t.y, t.z);
    t.mesh.rotation.z += t.spin * dt;
    t.mesh.rotation.y += t.spin * 0.3 * dt;
    if (!t.hit) {
      const hero = this.heroes[t.owner];
      for (const e of this.enemies) {
        if (!e.alive || e.slam) continue;
        if (Math.abs(e.x - t.x) < 0.75 && Math.abs(e.z - t.z) < 0.7 && t.y < 2.2) {
          t.hit = true;
          const dir = t.vx >= 0 ? 1 : -1;
          const dmg = t.kind === 'chair' ? 34 : 28;
          this.damageEnemy(e, hero, dmg, true, dir * 3.6, 4.2, t.kind === 'chair' ? 'CHAIR TO THE FACE!' : 'LATHI BONK!');
          soundEngine.playWoodWhack();
          this.spawnParticles(t.x, t.y, t.z, 12, 3.4);
          this.shakeIntensity = Math.max(this.shakeIntensity, 0.24);
          this.hitstopTimer = Math.max(this.hitstopTimer, 0.06);
          t.vx = -t.vx * 0.25;
          t.vy = 3.5;
          t.life = Math.min(t.life, 0.9);
          break;
        }
      }
    }
    if (t.life <= 0) {
      this.scene.remove(t.mesh);
      this.thrownWeapons.splice(i, 1);
    }
  }
}

export function clearThrownWeapons(this: StreetBrawlEngine) {
  for (const t of this.thrownWeapons) this.scene.remove(t.mesh);
  this.thrownWeapons.length = 0;
}

/** SWAP while holding a cousin: the partner runs in, works him over from the other side, then a slam */
export function startTeamUp(this: StreetBrawlEngine, hero: HeroRuntime, partner: HeroRuntime) {
  const target = this.enemies.find((e) => e.uid === hero.clinchTargetUid && e.alive);
  if (!target || partner.hp <= 0 || this.teamUp) return false;
  this.teamUp = { hero: hero.index, partner: partner.index, uid: target.uid, t: 0, step: 0 };
  hero.clinchTimer = 3;
  partner.invulnTimer = Math.max(partner.invulnTimer, 1.8);
  partner.isSprinting = false;
  hero.invulnTimer = Math.max(hero.invulnTimer, 1.8);
  this.spawnComicPopup(hero.x, 2.5, hero.z, 'DOUBLE TEAM!', '#38BDF8');
  soundEngine.playWhoosh(1.1);
  return true;
}

export function stepTeamUp(this: StreetBrawlEngine, dt: number) {
  const tu = this.teamUp;
  if (!tu) return;
  const hero = this.heroes[tu.hero];
  const partner = this.heroes[tu.partner];
  const target = this.enemies.find((e) => e.uid === tu.uid);
  if (!target || !target.alive || hero.clinchTargetUid !== tu.uid || partner.hp <= 0 || hero.hp <= 0) {
    this.teamUp = null;
    return;
  }
  tu.t += dt;
  // partner dashes round to the far side of the held cousin
  const px = target.x + hero.facing * 0.72;
  const k = Math.min(1, dt * 14);
  partner.x = THREE.MathUtils.lerp(partner.x, px, k);
  partner.z = THREE.MathUtils.lerp(partner.z, target.z, k);
  partner.y = 0;
  partner.vx = partner.vz = 0;
  partner.facing = hero.facing === 1 ? -1 : 1;
  if (partner.actionDuration > 0) {
    partner.actionTime += dt;
    if (partner.actionTime >= partner.actionDuration) {
      partner.action = 'idle';
      partner.actionTime = 0;
      partner.actionDuration = 0;
    }
  } else if (tu.t < 0.2) {
    partner.action = 'sprint';
  }
  const beats: [number, 'lp' | 'lp2' | 'combo_finisher', number][] = [
    [0.22, 'lp', 9],
    [0.48, 'lp2', 9],
    [0.8, 'combo_finisher', 13],
  ];
  if (tu.step < beats.length && tu.t >= beats[tu.step][0]) {
    const [, move, dmg] = beats[tu.step];
    partner.action = move;
    partner.actionTime = 0;
    partner.actionDuration = move === 'combo_finisher' ? 0.36 : 0.24;
    soundEngine.playHit(move === 'combo_finisher', 0);
    this.damageEnemy(target, partner, dmg, false, 0, 0, move === 'combo_finisher' ? 'DHISHUM!' : undefined);
    if (target.alive) {
      target.action = 'clinched';
      target.vx = target.vy = 0;
      target.y = 0;
    }
    this.hitstopTimer = Math.max(this.hitstopTimer, 0.05);
    this.shakeIntensity = Math.max(this.shakeIntensity, 0.14);
    tu.step++;
  }
  if (tu.t >= 1.12) {
    this.teamUp = null;
    if (target.alive) {
      this.startSlam(hero, target, false);
      if (target.slam) target.slam.team = true;
      partner.action = 'victory';
      partner.actionTime = 0;
      partner.actionDuration = 0.8;
      if (hero.index === this.activeHeroIndex) this.addStyle('throw', 'teamslam');
    } else {
      this.releaseClinch(hero);
    }
  }
}
