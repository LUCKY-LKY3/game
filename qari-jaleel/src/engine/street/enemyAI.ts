// Street brawl engine: enemyAI methods (bound onto StreetBrawlEngine).
import { jiggleHit, jiggleLand } from '../jiggle';
import { getSettings } from '../../utils/settings';
import * as THREE from 'three';
import { soundEngine } from '../sound';
import { HeroRuntime, EnemyRuntime } from './types';
import { HERO_MOVES, LANE_MIN_Z, LANE_MAX_Z, STREET_ZONES, triggerHaptic } from './data';
import type { StreetBrawlEngine } from '../streetBrawlEngine';

export function updateEnemies(this: StreetBrawlEngine, dt: number) {
  const active = this.getActiveHero();
  const partner = this.getPartnerHero();

  for (let i = 0; i < this.enemies.length; i++) {
    const e = this.enemies[i];
    if (e.removed) continue;

    e.hitFlash = Math.max(0, e.hitFlash - dt * 5);
    this.checkDisarm(e);
    // being lifted and thrown: grapple.ts owns his position until he lands
    if (e.slam && !e.slam.landed) continue;

    // Attack warning: a red "!" pops over any enemy who starts winding up a strike
    if (e.alive && e.action === 'windup') {
      if (!e.telegraphed) {
        e.telegraphed = true;
        this.spawnComicPopup(e.x, 2.35, e.z, getSettings().warnShape ? '⚠!' : '!', '#EF4444');
      }
    } else {
      e.telegraphed = false;
    }

    if (e.y > 0 || e.vy !== 0) {
      e.y += e.vy * dt;
      e.vy -= 14 * dt;
      if (e.y <= 0) {
        // Landing from a launch: dust puff, a little shake, and a roll along the ground for big falls
        const impact = -e.vy;
        e.y = 0;
        e.vy = 0;
        e.airHits = 0;
        if (impact > 3.5) {
          jiggleLand(e.rig, impact);
          this.spawnDust(e.x, e.z, impact);
          if (impact > 5.5) {
            this.shakeIntensity = Math.max(this.shakeIntensity, 0.12);
            if (e.action === 'knockdown' || e.action === 'ko') e.rollTimer = 0.42;
            soundEngine.playHit(false);
          }
        }
      }
    }
    if (e.rollTimer > 0) e.rollTimer = Math.max(0, e.rollTimer - dt);
    if (e.markTimer > 0) e.markTimer = Math.max(0, e.markTimer - dt);
    e.x += e.vx * dt;
    e.z += e.vz * dt;
    e.vx *= Math.exp((e.bowlingActive ? -2.2 : -6.5) * dt);
    e.vz *= Math.exp(-5.0 * dt);

    // Extra Mirchi Boon: spicy chilli burn damage over 3s!
    if (e.alive && e.burnTimer > 0) {
      e.burnTimer = Math.max(0, e.burnTimer - dt);
      e.burnTickTimer -= dt;
      if (e.burnTickTimer <= 0) {
        e.burnTickTimer = 0.6;
        e.hp = Math.max(0, e.hp - 7);
        e.hitFlash = 0.75;
        this.spawnParticles(e.x, 1.25, e.z, 5, 2.2);
        if (e.hp <= 0) {
          this.damageEnemy(e, this.heroes[e.burnOwnerIdx], 1, true, 0, 3.2, 'MIRCHI KO!');
        }
      }
    }

    // Domino: a cousin flying through the air knocks over any standing cousin he hits
    {
      const flying = e.alive && e.y > 0.25 && Math.hypot(e.vx, e.vz) > 3.2;
      const ex = e as EnemyRuntime & { dominoed?: Set<number> };
      if (!flying) {
        if (ex.dominoed && e.y <= 0.05) ex.dominoed = undefined;
      } else {
        for (const o of this.enemies) {
          if (o === e || !o.alive || o.removed || o.y > 0.3 || o.spec.archetype === 'boss' || o.onBike) continue;
          if (o.action === 'knockdown' || o.action === 'ko' || o.action === 'bowled' || o.bowlingActive) continue;
          if (ex.dominoed?.has(o.uid)) continue;
          if (Math.abs(o.x - e.x) <= 0.95 && Math.abs(o.z - e.z) <= 0.7) {
            (ex.dominoed ??= new Set()).add(o.uid);
            const dir = Math.sign(e.vx || 1);
            this.damageEnemy(o, active, 7, true, dir * 3.4, 3.4, 'DOMINO!');
            this.hitstopTimer = Math.max(this.hitstopTimer, 0.05);
            break;
          }
        }
      }
    }

    // Interactive Giant Golden Haystack Instant-KO Hazard!
    const isLaunchedOrBowled =
      e.alive && (e.bowlingActive || e.action === 'knockdown' || e.action === 'bowled') && Math.hypot(e.vx, e.vz) > 1.8;
    if (isLaunchedOrBowled) {
      for (let hi = 0; hi < this.stage.haystacks.length; hi++) {
        const hay = this.stage.haystacks[hi];
        if (!hay.intact) continue;
        if (Math.hypot(e.x - hay.x, e.z - hay.z) <= 1.35) {
          this.stage.triggerHaystackExplosion(hay);
          this.runStats.haystacks++;
          soundEngine.playHaystackBoom();
          this.spawnParticles(hay.x, 1.0, hay.z, 26, 5.4);
          this.shakeIntensity = Math.max(this.shakeIntensity, 0.34);
          this.hitstopTimer = Math.max(this.hitstopTimer, 0.068);
          const hayDmg = e.spec.archetype === 'boss' ? Math.round(e.maxHp * 0.35) : e.hp + 99;
          this.damageEnemy(e, active, hayDmg, true, 0, 5.6, 'HAYSTACK KO!');
          break;
        }
      }
    }

    // Wall & Prop Bounce Juggle Physics (Back village wall, zone walls, charpoys & clay pots!)
    if (isLaunchedOrBowled && !e.wallBounced && e.alive) {
      let bounced = false;
      let bounceVx = e.vx;
      let bounceVz = e.vz;

      // Back village wall bounce
      if (e.z <= LANE_MIN_Z + 0.12 && e.vz < -0.6) {
        bounced = true;
        bounceVz = 3.6;
        if (e.bowlingActive) sceneryBonus(this, e, 'SHUTTER SPLAT!');
      }
      // Zone X wall bounce (bowling throws & heavy launches)
      if ((e.x <= this.lockedMinX - 0.6 && e.vx < -2.4) || (e.x >= this.lockedMaxX + 0.6 && e.vx > 2.4)) {
        bounced = true;
        bounceVx = -Math.sign(e.vx) * 4.2;
        bounceVz = e.z < -0.5 ? 1.8 : -1.2;
        if (e.bowlingActive) sceneryBonus(this, e, 'WALL SPLAT!');
      }
      // Wooden Charpoys along back edge
      if (!bounced) {
        for (let ci = 0; ci < this.stage.charpoys.length; ci++) {
          const ch = this.stage.charpoys[ci];
          if (ch.broken) continue;
          if (Math.abs(e.x - ch.x) <= 1.15 && Math.abs(e.z - ch.z) <= 0.88) {
            this.stage.triggerCharpoyBounce(ch);
            if (e.bowlingActive) {
              const sp = this.stage.smashProps.find((p) => p.ref === ch);
              if (sp) this.smashPropFx(sp, 2, e.vx >= 0 ? 1 : -1);
              sceneryBonus(this, e, 'CHARPOY CRASH!');
            }
            bounced = true;
            bounceVx = -Math.sign(e.vx || 1) * 3.0;
            bounceVz = 3.8;
            break;
          }
        }
      }
      // Banyan Courtyard Carved Stone Pillars (Bounce thrown cousins back for juggle combos!)
      if (!bounced) {
        for (let spi = 0; spi < this.stage.stonePillars.length; spi++) {
          const pillar = this.stage.stonePillars[spi];
          if (pillar.broken) continue;
          if (Math.hypot(e.x - pillar.x, e.z - pillar.z) <= pillar.radius + 0.58) {
            this.stage.triggerPillarBounce(pillar);
            const sp = this.stage.smashProps.find((p) => p.ref === pillar);
            if (sp) this.smashPropFx(sp, 1, e.vx >= 0 ? 1 : -1);
            bounced = true;
            bounceVx = -Math.sign(e.vx || 1) * 4.2;
            bounceVz = Math.sign(e.z - pillar.z || 1) * 2.4;
            this.spawnComicPopup(pillar.x, 2.2, pillar.z, 'PILLAR BOUNCE!', '#FACC15');
            if (e.bowlingActive) sceneryBonus(this, e, '');
            break;
          }
        }
      }
      // Roadside Cast-Iron Water Hand-Pump (Bursts pressurized water soaking nearby cousins!)
      for (let wpi = 0; wpi < this.stage.waterPumps.length; wpi++) {
        const pump = this.stage.waterPumps[wpi];
        if (pump.broken) continue;
        if (pump.cooldown <= 0 && Math.hypot(e.x - pump.x, e.z - pump.z) <= 1.45) {
          this.stage.triggerWaterPumpBurst(pump);
          soundEngine.playWaterBurst();
          this.spawnComicPopup(pump.x, 1.95, pump.z, 'WATER BURST!', '#38BDF8');
          this.shakeIntensity = Math.max(this.shakeIntensity, 0.22);
          this.score += 140;
          for (let wi = 0; wi < this.enemies.length; wi++) {
            const we = this.enemies[wi];
            if (!we.alive) continue;
            if (Math.hypot(we.x - pump.x, we.z - pump.z) <= 3.8) {
              this.damageEnemy(we, active, 20, true, Math.sign(we.x - pump.x || 1) * 2.6, 3.2);
            }
          }
          break;
        }
      }
      // Stacked Clay Pots bounce & shatter!
      if (!bounced) {
        for (let pi = 0; pi < this.stage.pots.length; pi++) {
          const pot = this.stage.pots[pi];
          if (!pot.broken && Math.hypot(e.x - pot.x, e.z - pot.z) <= 1.05) {
            this.stage.smashPot(pot);
            this.runStats.pots++;
            soundEngine.playPotSmash();
            this.spawnParticles(pot.x, 0.6, pot.z, 14, 4.0);
            bounced = true;
            bounceVx = -Math.sign(e.vx || 1) * 3.2;
            bounceVz = 2.6;
            break;
          }
        }
      }

      if (bounced) {
        e.wallBounced = true;
        e.bowlingActive = false;
        e.vx = bounceVx;
        e.vz = bounceVz;
        e.vy = 5.4;
        e.y = Math.max(e.y, 0.35);
        e.action = 'knockdown';
        e.actionTime = 0;
        e.actionDuration = 0.88;
        soundEngine.playHit(true);
        this.spawnParticles(e.x, 1.1, e.z, 14, 4.0);
        this.spawnComicPopup(e.x, 2.0, e.z, 'JUGGLE!', '#FDE047');
        this.hitstopTimer = Math.max(this.hitstopTimer, 0.048);
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.22);
      }
    }

    // Bowling-Pin Throw collision: hurled cousin knocks down every cousin in their path!
    if (e.bowlingActive) {
      const owner = this.heroes[e.bowlingOwnerIdx];
      for (let j = 0; j < this.enemies.length; j++) {
        const other = this.enemies[j];
        if (!other.alive || e.bowlingHitUids.has(other.uid)) continue;
        if (Math.abs(other.x - e.x) < 1.1 && Math.abs(other.z - e.z) < 0.95) {
          e.bowlingHitUids.add(other.uid);
          soundEngine.playHit(true);
          this.damageEnemy(
            other,
            owner,
            30,
            true,
            Math.sign(e.vx || 1) * 3.2,
            4.2,
            'STRIKE!'
          );
          this.hitstopTimer = Math.max(this.hitstopTimer, 0.055);
          this.shakeIntensity = Math.max(this.shakeIntensity, 0.24);
        }
      }
      if (Math.abs(e.vx) < 2.2 || e.action !== 'bowled') {
        e.bowlingActive = false;
      }
    }

    if (!e.alive) {
      e.actionTime += dt;
      e.koFadeTimer -= dt;
      if (e.koFadeTimer <= 0) {
        this.scene.remove(e.rig.root);
        e.rig.dispose();
        e.removed = true;
      } else {
        e.rig.root.visible = Math.floor(e.koFadeTimer * 14) % 2 === 0;
      }
      continue;
    }

    e.x = THREE.MathUtils.clamp(e.x, this.lockedMinX - 1.5, this.lockedMaxX + 2.5);
    e.z = THREE.MathUtils.clamp(e.z, LANE_MIN_Z, LANE_MAX_Z);
    if (e.guardCooldown > 0) e.guardCooldown -= dt;
    if (e.lightStreakTimer > 0) {
      e.lightStreakTimer -= dt;
      if (e.lightStreakTimer <= 0) e.lightStreak = 0;
    }

    // Clinched or Rear-Grabbing cousin is locked with hero
    if (e.action === 'clinched' || e.action === 'rear_grab') {
      e.actionTime += dt;
      continue;
    }

    // Dizzy stagger countdown waiting for a signature FINISH! takedown
    if (e.action === 'dizzy') {
      e.dizzyTimer -= dt;
      e.actionTime += dt;
      if (e.dizzyTimer <= 0) {
        e.action = 'idle';
        e.actionTime = 0;
        e.actionDuration = 0;
      }
      continue;
    }

    if (e.actionDuration > 0) {
      e.actionTime += dt;

      if (e.action === 'boss_shockwave') {
        if (!e.hasHitThisSwing && e.actionTime >= e.actionDuration * 0.62) {
          e.hasHitThisSwing = true;
          this.shockwaveActive = true;
          this.shockwaveX = e.x;
          this.shockwaveZ = e.z;
          this.shockwaveRadius = 0.85;
          this.shockwaveHitHeroMask = 0;
          soundEngine.playShockwaveBoom();
          this.spawnParticles(e.x, 0.22, e.z, 26, 5.2);
          this.spawnComicPopup(e.x, 2.1, e.z, 'JUMP!', '#FACC15');
          this.shakeIntensity = Math.max(this.shakeIntensity, 0.36);
        }
        if (e.actionTime >= e.actionDuration) {
          e.action = 'idle';
          e.actionTime = 0;
          e.actionDuration = 0;
          e.aiCooldown = 0.9;
        }
        continue;
      }

      if (e.special && e.action === 'taunt') {
        if (!e.specialFired && e.actionTime >= e.actionDuration * 0.6) this.fireBossSpecial(e);
        if (e.actionTime >= e.actionDuration) {
          e.action = 'idle';
          e.actionTime = 0;
          e.actionDuration = 0;
          if (e.chargeTimer <= 0) e.special = null;
        }
        continue;
      }

      if (e.action === 'windup' && e.actionTime >= e.actionDuration) {
        e.action = 'attack';
        e.actionTime = 0;
        e.actionDuration = e.spec.archetype === 'boss' ? 0.42 : 0.34;
        e.hasHitThisSwing = false;
        if (e.spec.archetype === 'ranged') {
          this.spawnEnemyChappal(e, active.hp > 0 ? active : partner);
        } else {
          soundEngine.playWhoosh(0.9);
        }
      } else if (e.action === 'attack') {
        if (e.spec.archetype !== 'ranged' && !e.hasHitThisSwing && e.actionTime >= 0.08 && e.actionTime <= 0.22) {
          if (e.grabAttempt) this.tryEnemyGrab(e);
          else this.checkEnemyAttackHit(e);
        }
        if (e.actionTime >= e.actionDuration) {
          e.action = 'idle';
          e.actionTime = 0;
          e.actionDuration = 0;
          // After swinging, briefly retreat & circle so enemies fight like real martial artists
          e.aiState = 'retreat';
          e.stateTimer = e.spec.archetype === 'boss' ? 0.45 : 0.65 + Math.random() * 0.35;
          e.aiCooldown =
            (e.spec.archetype === 'boss'
              ? 0.78
              : e.spec.archetype === 'ranged'
                ? 1.9
                : e.spec.speed >= 3.0
                  ? 0.85 + Math.random() * 0.45
                  : 1.25 + Math.random() * 0.6) * [1.15, 0.75, 0.55][this.difficultyLevel];
        }
      } else if (e.actionTime >= e.actionDuration) {
        e.action = 'idle';
        e.actionTime = 0;
        e.actionDuration = 0;
        e.bowlingActive = false;
      }
      continue;
    }

    let targetHero = active;
    if (
      partner.hp > 0 &&
      (active.hp <= 0 ||
        Math.hypot(partner.x - e.x, partner.z - e.z) + 2.2 <
          Math.hypot(active.x - e.x, active.z - e.z))
    ) {
      targetHero = partner;
    }

    e.facing = targetHero.x >= e.x ? 1 : -1;
    e.aiCooldown -= dt;
    if (e.rearGrabCooldown > 0) e.rearGrabCooldown -= dt;
    if (this.stepEnemyGag(e, dt)) continue;

    // Bade Tau Phase 2 Ground-Pound Shockwave AI cadence!
    if (e.spec.archetype === 'boss' && e.phase2Rage) {
      this.bossShockwaveCooldown -= dt;
      if (this.bossShockwaveCooldown <= 0 && !this.shockwaveActive) {
        this.bossShockwaveCooldown = 6.2;
        e.action = 'boss_shockwave';
        e.actionTime = 0;
        e.actionDuration = 0.85;
        e.hasHitThisSwing = false;
        this.spawnComicPopup(e.x, 2.25, e.z, 'GROUND POUND!', '#F97316');
        continue;
      }
    }

    // Boss special attacks (volley / summon / charge / stomp): rotates through spec.bossMoves
    if (e.spec.archetype === 'boss' && this.updateBossSpecials(e, dt, targetHero)) continue;

    // Motorbike Cousin (Raju Splendor) zoom charge while still on bike!
    if (e.onBike) {
      e.x += e.facing * 5.2 * dt;
      e.z += Math.sign(targetHero.z - e.z) * Math.min(Math.abs(targetHero.z - e.z), 1.4 * dt);
      e.action = 'walk';
      if (e.rig.bikeWheels) {
        e.rig.bikeWheels.forEach((w) => {
          w.rotation.x += dt * 16;
        });
      }
      if (Math.abs(targetHero.x - e.x) < 1.35 && Math.abs(targetHero.z - e.z) < 0.85 && e.aiCooldown <= 0) {
        e.aiCooldown = 1.25;
        this.checkEnemyAttackHit(e);
      }
      continue;
    }

    // Mama Ji walks over to a fallen cousin and revives him (knock Mama Ji out first!)
    if (e.spec.trait === 'healer') {
      e.specialCooldown -= dt;
      const body = this.fallenCousins.find((f) => this.elapsed - f.t < 14);
      if (body && e.specialCooldown <= 0) {
        const dx = body.x - e.x;
        const dz = body.z - e.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.75) {
          e.x += (dx / d) * e.spec.speed * 1.25 * dt;
          e.z += (dz / d) * e.spec.speed * dt;
          e.facing = dx >= 0 ? 1 : -1;
          e.action = 'walk';
          continue;
        }
        e.action = 'taunt';
        e.actionTime = 0;
        e.actionDuration = 1.1;
        e.specialCooldown = [12, 9, 7][this.difficultyLevel];
        this.fallenCousins.splice(this.fallenCousins.indexOf(body), 1);
        this.reviveCousin(body, e);
        continue;
      }
    }

    // Chappal Chacha keeps distance (~4.8 units) and lobs flying slippers!
    if (e.spec.archetype === 'ranged') {
      const distX = Math.abs(targetHero.x - e.x);
      const dz = targetHero.z - e.z;
      if (distX < 3.4) {
        e.x -= e.facing * e.spec.speed * dt;
        e.action = 'walk';
      } else if (distX > 6.2 || Math.abs(dz) > 0.65) {
        if (distX > 6.2) e.x += e.facing * e.spec.speed * dt;
        e.z += Math.sign(dz) * Math.min(Math.abs(dz), 2.1 * dt);
        e.action = 'walk';
      } else if (e.aiCooldown <= 0) {
        e.action = 'windup';
        e.actionTime = 0;
        e.actionDuration = 0.35;
      } else {
        e.action = 'idle';
      }
      continue;
    }

    // Strict Max-2-Attackers Slot Manager: only 2 enemies may engage/attack at once; the rest circle & wait!
    // Easy: 2 at once. Normal: 3 from Zone 2 / Endless wave 4. Hard: 3 always, 4 from Zone 3 / Endless wave 10.
    const late = this.endlessMode ? this.endlessWave >= 4 : this.currentZoneIdx >= 1;
    const later = this.endlessMode ? this.endlessWave >= 10 : this.currentZoneIdx >= 2;
    const veryLate = this.endlessMode && this.endlessWave >= 16; // late Endless: one more attacker at once
    const MAX_ATTACKERS = (this.difficultyLevel === 0 ? 2 : this.difficultyLevel === 1 ? (late ? 3 : 2) : later ? 4 : 3) + (veryLate && this.difficultyLevel > 0 ? 1 : 0);

    // Readers: tougher cousins raise their guard when they see a swing coming
    const heroSwing = HERO_MOVES[targetHero.action];
    // ...and sidestep big, slow heavies they can see coming (so heavy-spam isn't a free guard break)
    if (
      heroSwing &&
      heroSwing.heavy &&
      targetHero.actionTime < 0.06 &&
      e.guardCooldown <= 0 &&
      e.spec.archetype !== 'boss' &&
      !e.onBike &&
      Math.abs(targetHero.x - e.x) < 2.4 &&
      Math.abs(targetHero.z - e.z) < 0.9 &&
      (e.x - targetHero.x) * targetHero.facing > 0 &&
      Math.random() < [0, 0.18, 0.3][this.difficultyLevel] * (e.spec.speed >= 3 ? 1.5 : 1)
    ) {
      const dirZ = e.z > targetHero.z ? 1 : e.z < targetHero.z ? -1 : Math.random() < 0.5 ? 1 : -1;
      e.z = THREE.MathUtils.clamp(e.z + dirZ * 1.0, LANE_MIN_Z, LANE_MAX_Z);
      e.guardCooldown = 1.8;
      e.action = 'idle';
      e.aiState = 'circle';
      this.spawnComicPopup(e.x, 2.1, e.z, 'DODGED!', '#93C5FD');
      continue;
    }
    if (
      heroSwing &&
      !heroSwing.heavy &&
      e.guardCooldown <= 0 &&
      (e.spec.archetype === 'thug' || e.spec.archetype === 'boss') &&
      e.aiState !== 'telegraph_pause' &&
      Math.abs(targetHero.x - e.x) < 2.4 &&
      Math.abs(targetHero.z - e.z) < 0.9 &&
      (e.x - targetHero.x) * targetHero.facing > 0 &&
      Math.random() < dt * [0.6, 1.6, 2.6][this.difficultyLevel]
    ) {
      e.action = 'block';
      e.actionTime = 0;
      e.actionDuration = 0.85;
      e.blockedHits = 0;
      e.guardCooldown = 1.6;
      continue;
    }
    let activeAttackers = 0;
    for (let k = 0; k < this.enemies.length; k++) {
      const o = this.enemies[k];
      if (!o.alive || o.uid === e.uid) continue;
      if (
        o.action === 'windup' ||
        o.action === 'attack' ||
        o.action === 'rear_grab' ||
        o.aiState === 'approach' ||
        o.aiState === 'telegraph_pause'
      ) {
        activeAttackers++;
      }
    }
    const hasAttackSlot = activeAttackers < MAX_ATTACKERS;

    // Cooperative Rear-Grab opportunity for agile village idiots flanking behind the active hero!
    const isBehindActive = (e.x - active.x) * active.facing < -0.35;
    if (
      hasAttackSlot &&
      e.spec.archetype === 'idiot' &&
      targetHero === active &&
      isBehindActive &&
      this.grabbedByEnemyUid === null &&
      this.grabGlobalCooldown <= 0 &&
      e.rearGrabCooldown <= 0 &&
      active.hp > 18 &&
      active.y <= 0.05 &&
      active.invulnTimer <= 0 &&
      active.ridingBikeTimer <= 0 &&
      active.clinchTargetUid === null &&
      Math.abs(e.x - active.x) <= 1.25 &&
      Math.abs(e.z - active.z) <= 0.72 &&
      this.enemies.filter((o) => o.alive).length >= 2
    ) {
      this.grabbedByEnemyUid = e.uid;
      this.grabEscapeProgress = 0;
      this.grabHoldTimer = 2.6;
      e.action = 'rear_grab';
      e.actionTime = 0;
      e.actionDuration = 2.6;
      active.isSprinting = false;
      active.action = 'grabbed_struggle';
      soundEngine.playWhoosh(0.8);
      this.spawnComicPopup(active.x, 2.0, active.z, 'HELD!', '#EF4444');
      continue;
    }

    // Dynamic martial-arts AI state machine: circle -> approach -> reaction pause -> attack -> retreat
    e.stateTimer -= dt;
    const isFastEnemy = e.spec.speed >= 3.0;
    const isHeavyEnemy = e.spec.speed <= 1.95 || e.spec.archetype === 'boss';
    const strikeReachX = (e.spec.hasClub ? 1.82 : isHeavyEnemy ? 1.52 : 1.38) + (this.difficultyLevel >= 1 ? 0.3 : 0);

    // Cowards: a badly hurt idiot runs off screaming once, then sneaks back in
    if (!e.fled && e.spec.archetype === 'idiot' && e.aiState !== 'telegraph_pause' && e.hp < e.maxHp * 0.25 && this.enemies.filter((o) => o.alive).length >= 2 && Math.random() < 0.6) {
      e.fled = true;
      e.aiState = 'retreat';
      e.stateTimer = 2.4;
      e.aiCooldown = Math.max(e.aiCooldown, 2.6);
      e.facing = e.x >= targetHero.x ? 1 : -1;
      const CRIES = ['MUMMYYY!', 'NOT THE FACE!', 'I FORGOT THE GAS!', 'BRB!', 'BACHAO!'];
      this.spawnComicPopup(e.x, 2.2, e.z, CRIES[Math.floor(Math.random() * CRIES.length)], '#FDE68A');
    } else if (!e.fled && e.spec.archetype === 'idiot' && e.hp < e.maxHp * 0.25) {
      e.fled = true;
    }
    // Badly hurt cousins sometimes back off for a breather
    if (e.aiState !== 'retreat' && e.aiState !== 'telegraph_pause' && e.spec.archetype !== 'boss' && e.hp < e.maxHp * 0.3 && Math.random() < dt * 0.5) {
      e.aiState = 'retreat';
      e.stateTimer = 1.3;
      e.aiCooldown = Math.max(e.aiCooldown, 1.4);
    }

    if (e.aiState === 'retreat') {
      const backX = targetHero.x - e.facing * (e.fled && e.stateTimer > 0.8 ? 6.5 : isFastEnemy ? 3.5 : 2.8);
      const backZ = THREE.MathUtils.clamp(
        targetHero.z + e.orbitDir * 1.35,
        LANE_MIN_Z + 0.35,
        LANE_MAX_Z - 0.35
      );
      const rdx = backX - e.x;
      const rdz = backZ - e.z;
      const rDist = Math.hypot(rdx, rdz);
      if (rDist > 0.32 && e.stateTimer > 0) {
        const sp = e.spec.speed * 0.84;
        e.x += (rdx / rDist) * sp * dt;
        e.z += (rdz / rDist) * (sp * 0.78) * dt;
        e.action = 'walk';
      } else {
        e.aiState = 'circle';
        e.stateTimer = 0.75 + Math.random() * 0.75;
        if (Math.random() < 0.45) e.orbitDir = e.orbitDir === 1 ? -1 : 1;
        e.action = 'idle';
      }
      continue;
    }

    if (e.aiState === 'telegraph_pause') {
      // Short readable reaction delay before swinging so players can read and dodge!
      e.reactionTimer -= dt;
      e.action = 'idle';
      if (e.reactionTimer <= 0) {
        const distNowX = Math.abs(targetHero.x - e.x);
        const distNowZ = Math.abs(targetHero.z - e.z);
        if (distNowX <= strikeReachX + 0.55 && distNowZ <= 0.85) {
          if (e.spec.trait === 'thief') {
            // Pickpocket: swipes some of the hero's power meter, then scarpers
            if (targetHero.rage > 5) {
              targetHero.rage = Math.max(0, targetHero.rage - 35);
              this.spawnComicPopup(targetHero.x, 2.2, targetHero.z, 'POWER STOLEN!', '#F87171');
              soundEngine.playWhoosh(0.8);
              if (this.speechTimer <= 0) {
                this.speechBubble = { side: 2, speaker: e.spec.name, text: 'Thanks for the power, bro!' };
                this.speechTimer = 2;
              }
            }
            e.action = 'taunt';
            e.actionTime = 0;
            e.actionDuration = 0.5;
            e.aiCooldown = 3.2;
            e.aiState = 'retreat';
            e.stateTimer = 2.2;
          } else if (e.spec.archetype === 'idiot' && Math.random() < 0.14) {
            e.action = 'taunt';
            e.actionTime = 0;
            e.actionDuration = 0.55;
            e.aiCooldown = 0.65;
            e.aiState = 'retreat';
            e.stateTimer = 0.55;
          } else {
            e.action = 'windup';
            e.actionTime = 0;
            // Quick step-in lunge so strikes feel sharp (light cousins only)
            e.vx += Math.sign(targetHero.x - e.x) * (isHeavyEnemy || e.spec.archetype === 'boss' ? 1.6 : 2.6) * (1 + this.difficultyLevel * 0.2);
            // Distinct windup timings per fighting style (fast skirmisher vs slow heavy powerhouse)
            e.actionDuration =
              (e.spec.archetype === 'boss'
                ? 0.52
                : isHeavyEnemy
                  ? 0.48
                  : isFastEnemy
                    ? 0.34
                    : 0.4) * [1.1, 0.85, 0.72][this.difficultyLevel];
            this.decideDirtyMove(e);
            e.aiState = 'circle';
          }
        } else {
          e.aiState = hasAttackSlot ? 'approach' : 'circle';
          e.stateTimer = 0.7;
        }
      }
      continue;
    }

    if (hasAttackSlot && e.aiCooldown <= 0 && (e.aiState === 'approach' || e.stateTimer <= 0)) {
      if (e.aiState !== 'approach') {
        // Pick a side: if a mate already attacks from this side and the other side is free, go round
        const mySide: 1 | -1 = e.x >= targetHero.x ? 1 : -1;
        const busy = (side: number) =>
          this.enemies.some(
            (o) =>
              o !== e &&
              o.alive &&
              (o.aiState === 'approach' || o.aiState === 'telegraph_pause' || o.action === 'windup' || o.action === 'attack') &&
              (o.flankSide ?? (o.x >= targetHero.x ? 1 : -1)) === side
          );
        e.flankSide = busy(mySide) && !busy(-mySide) && e.spec.archetype !== 'boss' ? (-mySide as 1 | -1) : mySide;
        if (e.flankSide !== mySide && Math.random() < 0.35) this.spawnComicPopup(e.x, 2.1, e.z, 'GET BEHIND HIM!', '#FCA5A5');
      }
      e.aiState = 'approach';
      const side = e.flankSide ?? (e.x >= targetHero.x ? 1 : -1);
      // walking round the hero: swing wide in depth until past him
      const crossing = (e.x - targetHero.x) * side < 0.6;
      const flankX = targetHero.x + side * strikeReachX;
      const flankZ = crossing
        ? THREE.MathUtils.clamp(targetHero.z + (e.z >= targetHero.z ? 1.3 : -1.3), LANE_MIN_Z + 0.3, LANE_MAX_Z - 0.3)
        : THREE.MathUtils.clamp(targetHero.z, LANE_MIN_Z + 0.3, LANE_MAX_Z - 0.3);
      const adx = flankX - e.x;
      const adz = flankZ - e.z;
      const aDist = Math.hypot(adx, adz);
      if (aDist > 0.34) {
        const sp = e.spec.speed * (isFastEnemy ? 1.04 : 0.96) * (e.spec.trait === 'rusher' && aDist > 2.6 ? 1.7 : 1);
        e.x += (adx / aDist) * sp * dt;
        e.z += (adz / aDist) * (sp * 0.78) * dt;
        e.action = 'walk';
      } else {
        // Reached strike range: enter brief readable reaction delay before windup
        e.aiState = 'telegraph_pause';
        e.reactionTimer =
          (isFastEnemy ? 0.18 : isHeavyEnemy ? 0.3 : 0.24) *
          (this.endlessMode ? Math.max(0.65, 1 - this.endlessWave * 0.035) : 1);
        e.action = 'idle';
      }
      continue;
    }

    // Unarmed cousins grab a lathi lying nearby
    if (this.seekWeapon(e, dt)) continue;

    // Default: smoothly circle & strafe around the player at comfortable range, never walking straight in a line
    e.aiState = 'circle';
    const orbitSpeed = (isFastEnemy ? 1.35 : 0.82) * e.orbitDir;
    e.orbitAngle += orbitSpeed * dt;
    if (e.stateTimer <= 0) {
      e.stateTimer = 1.1 + Math.random() * 1.1;
      if (Math.random() < 0.35) e.orbitDir = e.orbitDir === 1 ? -1 : 1;
    }
    {
      // spread the circling gang evenly round the hero instead of bunching on one side
      const circlers = this.enemies.filter((o) => o.alive && o.aiState === 'circle' && o.spec.archetype !== 'boss');
      const idx = circlers.indexOf(e);
      if (idx >= 0 && circlers.length > 1) {
        const want = (idx / circlers.length) * Math.PI * 2;
        let diff = want - (e.orbitAngle % (Math.PI * 2));
        diff = Math.atan2(Math.sin(diff), Math.cos(diff));
        e.orbitAngle += diff * Math.min(1, dt * 0.8);
      }
    }
    const orbitRx = 3.25 + (e.uid % 3) * 0.48;
    const orbitRz = 1.75 + (e.uid % 2) * 0.42;
    const goalX = targetHero.x + Math.cos(e.orbitAngle) * orbitRx;
    const goalZ = THREE.MathUtils.clamp(
      targetHero.z + Math.sin(e.orbitAngle) * orbitRz,
      LANE_MIN_Z + 0.35,
      LANE_MAX_Z - 0.35
    );
    const cdx = goalX - e.x;
    const cdz = goalZ - e.z;
    const cDist = Math.hypot(cdx, cdz);
    if (cDist > 0.28) {
      const sp = e.spec.speed * 0.78;
      e.x += (cdx / cDist) * sp * dt;
      e.z += (cdz / cDist) * (sp * 0.76) * dt;
      e.action = 'walk';
    } else {
      e.action = 'idle';
    }
  }

  // Bodies don't pass through each other: heroes and cousins push apart (the cousin gives way more)
  for (const h of this.heroes) {
    if (h.hp <= 0 || h.y > 0.3 || this.isPowerupAction(h.action) || h.clinchTargetUid !== null || h.ridingBikeTimer > 0) continue;
    if (h.action === 'grabbed_struggle' || h.action === 'finisher_slam' || h.action === 'high_five') continue;
    for (const o of this.enemies) {
      if (!o.alive || o.removed || o.y > 0.3 || o.action === 'clinched' || o.action === 'rear_grab' || o.onBike || o.bowlingActive) continue;
      const dx = o.x - h.x;
      const dz = (o.z - h.z) * 1.6;
      const d = Math.hypot(dx, dz);
      const min = o.spec.archetype === 'boss' ? 1.05 : 0.8;
      if (d < min) {
        const push = (min - d) * Math.min(1, dt * 12);
        const nx = d > 0.001 ? dx / d : h.facing;
        const nz = d > 0.001 ? dz / d : 0;
        const heroShare = o.spec.archetype === 'boss' ? 0.6 : 0.25;
        o.x += nx * push * (1 - heroShare);
        o.z = THREE.MathUtils.clamp(o.z + (nz * push * (1 - heroShare)) / 1.6, LANE_MIN_Z, LANE_MAX_Z);
        h.x -= nx * push * heroShare;
        h.z = THREE.MathUtils.clamp(h.z - (nz * push * heroShare) / 1.6, LANE_MIN_Z, LANE_MAX_Z);
      }
    }
  }

  // Soft separation so cousins never stack on top of each other (keeps the crowd readable)
  const live = this.enemies.filter((o) => o.alive && !o.removed && o.y <= 0.05 && Math.abs(o.vx) < 2 && o.action !== 'rear_grab');
  for (let a = 0; a < live.length; a++) {
    for (let b = a + 1; b < live.length; b++) {
      const p = live[a];
      const q = live[b];
      const dx = q.x - p.x;
      const dz = (q.z - p.z) * 1.6;
      const d = Math.hypot(dx, dz);
      const min = 0.95;
      if (d < min) {
        const push = ((min - d) * Math.min(1, dt * 9)) / 2;
        const nx = d > 0.001 ? dx / d : (p.uid % 2 ? 1 : -1);
        const nz = d > 0.001 ? dz / d : 0;
        p.x -= nx * push;
        q.x += nx * push;
        p.z = THREE.MathUtils.clamp(p.z - (nz * push) / 1.6, LANE_MIN_Z + 0.3, LANE_MAX_Z - 0.3);
        q.z = THREE.MathUtils.clamp(q.z + (nz * push) / 1.6, LANE_MIN_Z + 0.3, LANE_MAX_Z - 0.3);
      }
    }
  }
}

export function checkEnemyAttackHit(this: StreetBrawlEngine, e: EnemyRuntime) {
  const reachX = (e.spec.hasClub ? 2.15 : e.armed ? 2.05 : 1.68) + [0, 0.2, 0.3][this.difficultyLevel];
  const reachZ = 0.78;

  for (let h = 0; h < 2; h++) {
    const hero = this.heroes[h];
    if (hero.hp <= 0) continue;
    // PERFECT DODGE: sidestepping out of a swing that would have landed -> slow-mo + counter boost (only early in the step, no mashing)
    if (
      (hero.action === 'sidestep_in' || hero.action === 'sidestep_out') &&
      hero.actionTime <= 0.3 &&
      !e.hasHitThisSwing &&
      Math.abs(hero.x - e.x) <= (e.spec.hasClub ? 2.4 : 1.9) &&
      Math.abs(hero.z - e.z) <= 1.5
    ) {
      e.hasHitThisSwing = true;
      hero.counterTimer = 1.6;
      this.perfectDodges += 1;
      hero.rage = Math.min(100, hero.rage + 12);
      this.slowMoTimer = Math.max(this.slowMoTimer, 0.45);
      soundEngine.playParryClang();
      this.spawnComicPopup(hero.x, 2.05, hero.z, 'PERFECT DODGE!', '#38BDF8');
      this.spawnComicPopup(hero.x, 2.55, hero.z, 'HIT BACK NOW! x1.5', '#FDE047');
      if (hero.index === this.activeHeroIndex) this.addStyle('dodge');
      this.sayQuip('dodge', 0.45);
      break;
    }
    if (hero.invulnTimer > 0) continue;
    const dx = (hero.x - e.x) * e.facing;
    const dz = Math.abs(hero.z - e.z);
    if (dx >= -0.3 && dx <= reachX && dz <= reachZ) {
      e.hasHitThisSwing = true;
      const blocked = hero.action === 'block' && !e.unblockable;
      const isPerfectParry = blocked && this.elapsed - hero.blockStartElapsed <= 0.24;

      if (isPerfectParry) {
        // Timed Guard Parry: 0 damage, golden flash, hitstop, +22 Powerup, staggers attacker!
        hero.rage = Math.min(100, hero.rage + 22);
        hero.hitFlash = 0.65;
        hero.invulnTimer = 0.42;
        hero.action = 'parry';
        hero.actionTime = 0;
        hero.actionDuration = 0.24;
        hero.callout = 'PARRY!';
        if (hero.index === this.activeHeroIndex) this.addStyle('parry');
        hero.calloutSeq++;
        e.action = 'hitstun';
        e.actionTime = 0;
        e.actionDuration = 0.95;
        e.vx = -e.facing * 2.1;
        e.hitFlash = 0.95;
        soundEngine.playParryClang();
        this.spawnParticles(hero.x + hero.facing * 0.5, 1.25, hero.z, 12, 4.4);
        this.fx.star(hero.x + hero.facing * 0.5, 1.35, hero.z, 1.3);
        this.fx.speedLines(hero.x + hero.facing * 0.5, 1.35, hero.z, 1);
        this.spawnComicPopup(hero.x, 1.95, hero.z, 'PARRY!', '#FDE047');
        this.hitstopTimer = Math.max(this.hitstopTimer, 0.055);
        this.parrySlow = 0.28;
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.16);
        triggerHaptic(50);
        break;
      }

      const armored = hero.superArmorTimer > 0;
      const ironLungi = this.hasBoon('iron_lungi');
      const dirtyMul = (e.armed ? 1.4 : 1) * (e.unblockable ? 1.3 : 1);
      const baseDmg = Math.round((ironLungi && !blocked ? e.spec.damage * 0.85 : e.spec.damage) * dirtyMul);
      const dmg = blocked
        ? Math.max(2, Math.round(e.spec.damage * 0.25))
        : armored
          ? Math.round(baseDmg * 0.5)
          : baseDmg;
      hero.hp = Math.max(0, hero.hp - dmg);
      if (!blocked) {
        this.runStats.hitsTaken++;
        this.runStats.damageTaken += dmg;
      }
      hero.rage = Math.min(100, hero.rage + (blocked ? 5 : 10));
      hero.hitFlash = blocked ? 0.35 : 0.9;

      if (blocked) {
        soundEngine.playBlock();
        hero.vx = e.facing * 1.4;
      } else {
        // Taking an unblocked hit permanently loses recoverable Green Health!
        hero.recoverableHp = 0;
        if (!armored) {
          this.releaseClinch(hero);
          soundEngine.playHit(e.spec.archetype === 'boss');
          const resistKnockdown = ironLungi && Math.random() < 0.3;
          const knockDown = (e.spec.archetype === 'boss' || !!e.unblockable) && !resistKnockdown;
          hero.rig.hitKind = [0, 1, 3][Math.floor(Math.random() * 3)];
          jiggleHit(hero.rig, Math.sign(hero.x - e.x || e.facing), knockDown ? 1.5 : 0.8, hero.rig.hitKind);
          hero.action = knockDown ? 'knockdown' : 'hitstun';
          hero.actionTime = 0;
          hero.actionDuration = knockDown ? 0.92 : 0.3;
          hero.vx = e.facing * (knockDown ? 3.2 : 1.6);
          if (knockDown) {
            hero.vy = 3.2;
            if (hero.index === this.activeHeroIndex) {
              this.noKnockdownCombo = 0;
            }
          }
          this.spawnParticles(hero.x, 1.15, hero.z, 5, 2.8);
          this.fx.star(hero.x + Math.sign(e.x - hero.x || 1) * 0.3, hero.rig.hitKind === 1 ? 1.1 : 1.6, hero.z, knockDown ? 1.3 : 0.8);
          if (knockDown) this.fx.speedLines(hero.x, 1.3, hero.z, 1.1);
          this.hitstopTimer = Math.max(this.hitstopTimer, knockDown ? 0.082 : 0.062);
          this.shakeIntensity = Math.max(this.shakeIntensity, knockDown ? 0.34 : 0.14);
          triggerHaptic(knockDown ? [40, 20, 55] : 26);
        }
      }
      break;
    }
  }
}

export function spawnEnemyChappal(this: StreetBrawlEngine, e: EnemyRuntime, target: HeroRuntime, vzOffset = 0, speed = 8.2) {
  const slot = this.projectiles.find((p) => !p.active && p.kind === 'chappal');
  if (!slot) return;
  slot.active = true;
  slot.fromHero = false;
  slot.ownerEnemyUid = e.uid;
  slot.deflected = false;
  const bowl = e.spec.trait === 'bowler';
  slot.mesh.children.forEach((c, i) => (c.visible = bowl ? i === 2 : i < 2));
  if (bowl) speed = Math.max(speed, 11.5);
  slot.x = e.x + e.facing * 0.65;
  slot.y = bowl ? 0.95 : 1.2;
  slot.z = e.z;
  const dx = target.x - e.x;
  const dz = target.z - e.z;
  const len = Math.max(0.1, Math.hypot(dx, dz));
  slot.vx = (dx / len) * speed;
  slot.vy = 0;
  slot.vz = (dz / len) * 2.2 + vzOffset;
  slot.life = 1.9;
  slot.damage = e.spec.damage;
  slot.hitUids.clear();
  slot.mesh.position.set(slot.x, slot.y, slot.z);
  slot.mesh.visible = true;
  soundEngine.playWhoosh(1.4);
}

export function updateProjectiles(this: StreetBrawlEngine, dt: number) {
  for (let i = 0; i < this.projectiles.length; i++) {
    const pr = this.projectiles[i];
    if (!pr.active) continue;
    pr.life -= dt;
    pr.x += pr.vx * dt;
    pr.z += pr.vz * dt;
    if (pr.kind !== 'chappal') {
      pr.y = Math.max(0.22, pr.y + pr.vy * dt);
      pr.vy -= 5.8 * dt;
    }
    pr.mesh.position.set(pr.x, pr.y, pr.z);
    pr.mesh.rotation.y += dt * (pr.deflected ? 28 : 15);
    pr.mesh.rotation.z += dt * (pr.deflected ? 22 : 11);

    if (pr.fromHero) {
      const owner = this.heroes[pr.ownerHeroIdx];
      for (let j = 0; j < this.enemies.length; j++) {
        const e = this.enemies[j];
        if (!e.alive || pr.hitUids.has(e.uid)) continue;
        if (Math.abs(e.x - pr.x) < 1.15 && Math.abs(e.z - pr.z) < 1.05) {
          pr.hitUids.add(e.uid);
          soundEngine.playHit(true);
          const isDeflectedChappal = pr.kind === 'chappal' && pr.deflected;
          this.damageEnemy(
            e,
            owner,
            isDeflectedChappal ? 32 : pr.damage,
            true,
            Math.sign(pr.vx || 1) * 2.8,
            isDeflectedChappal ? 0 : 3.8,
            isDeflectedChappal
              ? pr.mesh.children[2]?.visible
                ? 'SIXER!'
                : 'RETURN TO SENDER!'
              : pr.kind === 'coconut'
                ? 'COCONUT BONK!'
                : 'STOOL SMASH!'
          );
          if (isDeflectedChappal && e.alive) {
            // Instant heavy stun on Chappal Chacha!
            e.action = 'hitstun';
            e.actionTime = 0;
            e.actionDuration = 1.9;
            pr.life = 0;
          }
          this.shakeIntensity = Math.max(this.shakeIntensity, 0.22);
        }
      }
    } else {
      // Chappal Chacha's flying slipper vs heroes (deflectable with JAB or timed GUARD!)
      for (let h = 0; h < 2; h++) {
        const hero = this.heroes[h];
        if (hero.hp <= 0 || hero.invulnTimer > 0) continue;

        const distX = Math.abs(hero.x - pr.x);
        const distZ = Math.abs(hero.z - pr.z);
        const isSwingingJab =
          (hero.action === 'lp' || hero.action === 'lp2' || hero.action === 'rp' || hero.action === 'kick') &&
          hero.actionTime <= 0.28;
        const isTimedGuard = hero.action === 'block' && this.elapsed - hero.blockStartElapsed <= 0.3;

        if ((isSwingingJab || isTimedGuard) && distX < 1.45 && distZ < 1.05) {
          // METALLIC PING! Deflect slipper straight back at Chappal Chacha at 2x speed!
          pr.fromHero = true;
          pr.deflected = true;
          pr.ownerHeroIdx = hero.index;
          pr.hitUids.clear();
          const thrower = this.enemies.find((e) => e.uid === pr.ownerEnemyUid && e.alive);
          if (thrower) {
            const dx = thrower.x - pr.x;
            const dz = thrower.z - pr.z;
            const len = Math.max(0.1, Math.hypot(dx, dz));
            pr.vx = (dx / len) * 16.8;
            pr.vz = (dz / len) * 12.0;
          } else {
            pr.vx = -pr.vx * 2.0;
            pr.vz = -pr.vz * 2.0;
          }
          pr.life = 1.5;
          soundEngine.playSlipperPing();
          this.spawnParticles(pr.x, pr.y, pr.z, 18, 4.6);
          this.spawnComicPopup(hero.x, 2.0, hero.z, 'RETURN TO SENDER!', '#38BDF8');
          this.hitstopTimer = Math.max(this.hitstopTimer, 0.055);
          this.shakeIntensity = Math.max(this.shakeIntensity, 0.18);
          hero.rage = Math.min(100, hero.rage + 16);
          triggerHaptic(45);
          break;
        }

        if (distX < 0.8 && distZ < 0.78) {
          pr.life = 0;
          const blocked = hero.action === 'block';
          const ironLungi = this.hasBoon('iron_lungi');
          const dmg = blocked ? 2 : ironLungi ? Math.round(pr.damage * 0.65) : pr.damage;
          hero.hp = Math.max(0, hero.hp - dmg);
          if (!blocked) hero.recoverableHp = 0;
          hero.hitFlash = blocked ? 0.3 : 0.85;
          if (blocked) {
            soundEngine.playBlock();
          } else {
            soundEngine.playSlap();
            if (hero.superArmorTimer <= 0 && !ironLungi) {
              hero.action = 'hitstun';
              hero.actionTime = 0;
              hero.actionDuration = 0.25;
            }
          }
          break;
        }
      }
    }

    if (pr.life <= 0) {
      pr.active = false;
      pr.mesh.visible = false;
    }
  }
}

export function updateAutoRickshaw(this: StreetBrawlEngine, dt: number) {
  const r = this.stage.rickshaw;
  if (r.active) {
    r.x += r.dir * 13.5 * dt;
    r.group.position.set(r.x, Math.abs(Math.sin(this.elapsed * 26)) * 0.04, r.z);
    r.group.rotation.y = r.dir === 1 ? 0 : Math.PI;
    for (let w = 0; w < r.wheels.length; w++) {
      r.wheels[w].rotation.z -= r.dir * dt * 24;
    }

    // Send any village cousins in the rickshaw's lane flying sky-high!
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (!e.alive || this.rickshawHitUids.has(e.uid)) continue;
      if (Math.abs(e.x - r.x) < 1.65 && Math.abs(e.z - r.z) < 1.05) {
        this.rickshawHitUids.add(e.uid);
        this.cousinsRickshawed += 1;
        soundEngine.playCarCrash();
        this.damageEnemy(e, null, 42, true, r.dir * 4.2, 5.8, "RICKSHAW'D!");
        this.score += 150;
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.28);
      }
    }

    // The rickshaw flattens any big prop in its lane too
    for (const sp of this.stage.smashProps) {
      if (!sp.broken && Math.abs(sp.x - r.x) < 1.7 && Math.abs(sp.z - r.z) < 1.1) this.smashPropFx(sp, 99, r.dir);
    }

    // Light bump to heroes if they stand right in the lane without dodging/blocking
    for (let h = 0; h < 2; h++) {
      const hero = this.heroes[h];
      if (hero.hp <= 0 || hero.invulnTimer > 0) continue;
      if (Math.abs(hero.x - r.x) < 1.35 && Math.abs(hero.z - r.z) < 0.85) {
        hero.invulnTimer = 0.9;
        if (hero.action !== 'block') {
          hero.hp = Math.max(1, hero.hp - 8);
          hero.vx = r.dir * 2.8;
          hero.hitFlash = 0.7;
          soundEngine.playHit(false);
          this.spawnComicPopup(hero.x, 1.85, hero.z, 'BEEP BEEP!', '#FACC15');
        } else {
          soundEngine.playBlock();
        }
      }
    }

    if ((r.dir === 1 && r.x > this.cameraX + 18) || (r.dir === -1 && r.x < this.cameraX - 18)) {
      r.active = false;
      r.group.visible = false;
      this.rickshawCooldown = this.endlessMode && this.endlessMod === 'rickshaw' ? 5 + Math.random() * 3 : 16 + Math.random() * 6;
    }
    return;
  }

  if (this.rickshawWarnTimer > 0) {
    this.rickshawWarnTimer -= dt;
    if (this.rickshawWarnTimer <= 0) {
      r.active = true;
      r.group.visible = true;
      r.dir = Math.random() < 0.5 ? 1 : -1;
      r.x = this.cameraX - r.dir * 16.5;
      r.z = Math.random() < 0.5 ? -1.45 : 0.75;
      r.group.position.set(r.x, 0, r.z);
      this.rickshawHitUids.clear();
      soundEngine.playRickshawHorn();
    }
    return;
  }

  if (this.enemies.some((e) => e.alive)) {
    this.rickshawCooldown -= dt;
    if (this.rickshawCooldown <= 0) {
      this.rickshawWarnTimer = 1.65;
      soundEngine.playRickshawHorn();
    }
  }
}

/** A swing that hit nothing leaves you open: a nearby cousin may punish it */
export function onHeroWhiff(this: StreetBrawlEngine, hero: HeroRuntime) {
  if (hero.index !== this.activeHeroIndex || hero.invulnTimer > 0) return;
  const chance = [0.15, 0.4, 0.7][this.difficultyLevel];
  if (Math.random() > chance) return;
  let best: EnemyRuntime | null = null;
  let bestD = 2.9;
  for (const e of this.enemies) {
    if (!e.alive || e.onBike || e.spec.archetype === 'ranged' || e.actionDuration > 0 || e.action === 'dizzy') continue;
    const d = Math.abs(e.x - hero.x);
    if (d < bestD && Math.abs(e.z - hero.z) < 0.95) {
      best = e;
      bestD = d;
    }
  }
  if (!best) return;
  best.facing = hero.x >= best.x ? 1 : -1;
  best.vx += best.facing * 2.4;
  best.action = 'windup';
  best.actionTime = 0;
  best.actionDuration = [0.34, 0.26, 0.2][this.difficultyLevel];
  best.hasHitThisSwing = false;
  best.aiState = 'circle';
  this.spawnComicPopup(best.x, 2.2, best.z, 'WHIFF! PUNISH!', '#F87171');
}

/** Mama Ji brings a knocked-out cousin back on his feet at half health */
export function reviveCousin(this: StreetBrawlEngine, body: { key: string; x: number; z: number }, healer: EnemyRuntime) {
  const before = this.enemies.length;
  this.spawnWave([body.key], STREET_ZONES[Math.min(this.currentZoneIdx, STREET_ZONES.length - 1)]);
  const r = this.enemies[before];
  if (!r) return;
  r.x = body.x;
  r.z = body.z;
  r.rig.root.position.set(r.x, 0, r.z);
  r.hp = Math.max(1, Math.round(r.maxHp * 0.5));
  r.action = 'taunt';
  r.actionTime = 0;
  r.actionDuration = 0.7;
  this.spawnParticles(body.x, 0.9, body.z, 16, 3.2);
  this.spawnComicPopup(body.x, 2.3, body.z, 'REVIVED!', '#4ADE80');
  if (this.speechTimer <= 0.5) {
    const lines = ['Uth ja beta, Mama Ji is here!', 'Drink this haldi doodh. Now FIGHT!', 'No sleeping on the job, beta!'];
    this.speechBubble = { side: 2, speaker: healer.spec.name, text: lines[Math.floor(Math.random() * lines.length)] };
    this.speechTimer = 2;
  }
}

/** Brown dust puff where a cousin hits the ground */
export function spawnDust(this: StreetBrawlEngine, x: number, z: number, impact: number) {
  this.spawnParticles(x, 0.15, z, Math.min(6, Math.round(impact * 0.6)), Math.min(4.2, impact * 0.5));
  this.fx.landing(x, z, impact);
}

/** Extra pain for a cousin thrown into the scenery */
function sceneryBonus(engine: StreetBrawlEngine, e: EnemyRuntime, label: string) {
  const owner = engine.heroes[e.bowlingOwnerIdx] ?? null;
  const vx = e.vx;
  engine.damageEnemy(e, owner, 14, true, vx * 0.2, 3.2, label || undefined);
  engine.score += 120;
  engine.shakeIntensity = Math.max(engine.shakeIntensity, 0.3);
  engine.hitstopTimer = Math.max(engine.hitstopTimer, 0.06);
  soundEngine.playWoodWhack();
}
