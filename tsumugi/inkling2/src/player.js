// Player: ツムギ (traveler weaver) — mesh + physics + animation
import * as THREE from 'three';
import { makeGlowTexture, makeWhipRangeTexture } from './textures.js';
import { enableBloomLayer } from './bloom.js';

const INDIGO = 0x33506E;
const GOLD = 0xE8C25A;
const SKIN = 0xF2E8D8;
const BROWN = 0x6B4A2F;
const VIOLET = 0x453A5E;

export class Player {
  constructor(scene) {
    this.group = new THREE.Group();
    scene.add(this.group);

    // --- legs ---
    this.legL = this._makeLeg(-0.16);
    this.legR = this._makeLeg(0.16);
    this.group.add(this.legL, this.legR);

    // --- body ---
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.26, 0.4, 0.78, 12),
      new THREE.MeshStandardMaterial({ color: INDIGO, roughness: 0.85, metalness: 0.05 })
    );
    body.position.y = 0.86;
    body.castShadow = true;
    this.group.add(body);

    // belt
    const belt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.38, 0.4, 0.12, 12),
      new THREE.MeshStandardMaterial({ color: GOLD, roughness: 0.4, metalness: 0.6 })
    );
    belt.position.y = 0.58;
    this.group.add(belt);

    // --- torso (flips when facing left) ---
    this.torso = new THREE.Group();
    this.group.add(this.torso);

    // head
    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 16, 16),
      new THREE.MeshStandardMaterial({ color: SKIN, roughness: 0.6, metalness: 0.02 })
    );
    head.position.y = 1.42;
    head.castShadow = true;
    this.torso.add(head);

    // turban
    const turban = new THREE.Mesh(
      new THREE.CylinderGeometry(0.2, 0.28, 0.22, 12),
      new THREE.MeshStandardMaterial({ color: INDIGO, roughness: 0.8, metalness: 0.05 })
    );
    turban.position.y = 1.6;
    this.torso.add(turban);
    const knot = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 8, 8),
      new THREE.MeshStandardMaterial({ color: GOLD, roughness: 0.35, metalness: 0.7 })
    );
    knot.position.set(0.16, 1.72, 0.12);
    this.torso.add(knot);

    // arms
    this.armL = this._makeArm(-0.32);
    this.armR = this._makeArm(0.32);
    this.torso.add(this.armL, this.armR);

    // --- whip (attached to right arm) ---
    this.whipGroup = new THREE.Group();
    this.whipGroup.position.set(0.32, 1.15, 0.15);
    this.torso.add(this.whipGroup);

    const whipCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(1.1, 0.75, 0),
      new THREE.Vector3(2.35, 0.3, 0)
    );
    const whip = new THREE.Mesh(
      new THREE.TubeGeometry(whipCurve, 16, 0.035, 6, false),
      new THREE.MeshStandardMaterial({ color: SKIN, roughness: 0.5, metalness: 0.1 })
    );
    whip.castShadow = true;
    this.whipGroup.add(whip);
    this.whipTip = new THREE.Mesh(
      new THREE.SphereGeometry(0.09, 8, 8),
      new THREE.MeshBasicMaterial({ color: GOLD })
    );
    this.whipTip.position.set(2.35, 0.3, 0);
    enableBloomLayer(this.whipTip);
    this.whipGroup.add(this.whipTip);
    const tipGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(0.7, 0.7),
      new THREE.MeshBasicMaterial({
        map: makeGlowTexture(), color: GOLD, transparent: true, opacity: 0.85,
        blending: THREE.AdditiveBlending, depthWrite: false,
      })
    );
    tipGlow.position.set(2.35, 0.3, 0);
    enableBloomLayer(tipGlow);
    this.whipGroup.add(tipGlow);

    // --- kite cloth (back) ---
    this.kiteGroup = new THREE.Group();
    this.kiteGroup.position.set(0, 1.85, -0.22);
    this.group.add(this.kiteGroup);

    const kiteShape = new THREE.Shape();
    kiteShape.moveTo(-0.95, -0.12);
    kiteShape.quadraticCurveTo(0, 0.5, 0.95, -0.12);
    kiteShape.lineTo(0.78, -0.34);
    kiteShape.quadraticCurveTo(0, 0.02, -0.78, -0.34);
    kiteShape.closePath();
    const kiteGeo = new THREE.ShapeGeometry(kiteShape);

    const kiteBack = new THREE.Mesh(
      kiteGeo,
      new THREE.MeshStandardMaterial({ color: GOLD, roughness: 0.7, metalness: 0.2, side: THREE.DoubleSide })
    );
    kiteBack.scale.set(1.12, 1.18, 1);
    this.kiteGroup.add(kiteBack);
    const kiteFront = new THREE.Mesh(
      kiteGeo,
      new THREE.MeshStandardMaterial({ color: INDIGO, roughness: 0.75, metalness: 0.1, side: THREE.DoubleSide })
    );
    this.kiteGroup.add(kiteFront);
    // kite ribs
    for (const rx of [-0.4, 0, 0.4]) {
      const rib = new THREE.Mesh(
        new THREE.BoxGeometry(0.04, 0.5, 0.02),
        new THREE.MeshStandardMaterial({ color: GOLD, roughness: 0.4, metalness: 0.6 })
      );
      rib.position.set(rx, -0.05, 0.02);
      this.kiteGroup.add(rib);
    }
    this.kiteGroup.scale.set(0.45, 0.2, 1);
    this.kiteGroup.position.set(0, 1.55, -0.28);

    // --- whip range indicator (shows the hit range while whipping) ---
    this.rangeMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({
        map: makeWhipRangeTexture(), transparent: true, opacity: 0,
        depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      })
    );
    this.rangeMesh.visible = false;
    this.group.add(this.rangeMesh);

    // --- state ---
    this.reset();
  }

  _makeLeg(x) {
    const leg = new THREE.Group();
    const thigh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.08, 0.5, 8),
      new THREE.MeshStandardMaterial({ color: VIOLET, roughness: 0.85, metalness: 0.05 })
    );
    thigh.geometry.translate(0, -0.25, 0);
    thigh.castShadow = true;
    leg.add(thigh);
    const shoe = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 0.1, 0.3),
      new THREE.MeshStandardMaterial({ color: BROWN, roughness: 0.9, metalness: 0.02 })
    );
    shoe.position.set(0.03, -0.48, 0.05);
    shoe.castShadow = true;
    leg.add(shoe);
    leg.position.set(x, 0.5, 0);
    return leg;
  }

  _makeArm(x) {
    const arm = new THREE.Group();
    const sleeve = new THREE.Mesh(
      new THREE.CylinderGeometry(0.075, 0.065, 0.45, 8),
      new THREE.MeshStandardMaterial({ color: INDIGO, roughness: 0.8, metalness: 0.05 })
    );
    sleeve.geometry.translate(0, -0.225, 0);
    sleeve.castShadow = true;
    arm.add(sleeve);
    const hand = new THREE.Mesh(
      new THREE.SphereGeometry(0.075, 8, 8),
      new THREE.MeshStandardMaterial({ color: SKIN, roughness: 0.6 })
    );
    hand.position.set(0, -0.45, 0);
    arm.add(hand);
    arm.position.set(x, 1.18, 0.12);
    return arm;
  }

  reset() {
    this.pos = { x: 0, y: 0, z: 0 };
    this.vx = 0;
    this.vy = 0;
    this.grounded = false;
    this.jumps = 0;
    this.facing = 1;
    this.whipTimer = 0;
    this.whipCooldown = 0;
    this.invincible = 0;
    this.kiteOpen = false;
    this.runTime = 0;
    this.time = 0;
    this.hp = 5;
    this.falls = 0;
    this.hurtFlash = 0;
    this.jumpBuffer = 0;
    this.stretch = 0;
    this.squash = 0;
    this.sliding = false;
    this.slideTimer = 0;
    this.slideCooldown = 0;
    this.whipChain = 0;
    this.whipChainTimer = 0;
    this.whipStrong = false;
    this.group.position.set(this.pos.x, this.pos.y, this.pos.z);
    this.group.scale.set(1, 1, 1);
    this.group.visible = true;
  }

  // input: { left, right, jump, jumpReleased, whip } — jump/whip/jumpReleased are edge-triggered
  update(dt, input, platforms) {
    const events = { jumped: false, doubleJumped: false, whipped: false, landed: false, slid: false };
    const wasGrounded = this.grounded;

    // --- horizontal: smooth accel / decel (slide overrides) ---
    const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    if (this.sliding) {
      this.vx = this.facing * 13.5;
    } else {
      const target = dir * 6.5;
      const rate = dir !== 0 ? 11 : 7;
      this.vx += (target - this.vx) * Math.min(1, dt * rate);
      if (dir !== 0) this.facing = dir;
    }

    // --- slide (K): fast forward, 1s cooldown, dodges bullets ---
    this.slideCooldown = Math.max(0, this.slideCooldown - dt);
    if (input.slide && this.slideCooldown <= 0 && this.grounded && !this.sliding) {
      this.sliding = true;
      this.slideTimer = 0.42;
      this.facing = dir !== 0 ? dir : this.facing;
      this.vx = this.facing * 13.5;
      this.stretch = 0.18;
      events.slid = true;
    }
    if (this.sliding) {
      this.slideTimer -= dt;
      this.vx = this.facing * 13.5;
      if (this.slideTimer <= 0) {
        this.sliding = false;
        this.slideCooldown = 1.0;
      }
    }

    // --- vertical (kite slows the fall) ---
    const kiteSlow = this.kiteOpen && this.vy < 0;
    const gravity = kiteSlow ? 6.5 : 22;
    this.vy -= gravity * dt;
    if (kiteSlow) this.vy = Math.max(this.vy, -3.1);
    this.pos.x += this.vx * dt;
    this.pos.y += this.vy * dt;

    // --- ground check ---
    this.grounded = false;
    for (const p of platforms) {
      if (this.pos.x >= p.x - 0.2 && this.pos.x <= p.x + p.w + 0.2) {
        if (this.pos.y <= 0.01 && this.vy <= 0) {
          this.pos.y = 0;
          this.vy = 0;
          this.grounded = true;
          this.jumps = 0;
          this.kiteOpen = false;
        }
        break;
      }
    }

    // --- jump (edge-triggered + buffer) ---
    if (input.jump) {
      if (this.grounded) {
        this.jumpBuffer = 0.16;
      } else if (this.vy < 0 && this.pos.y < 0.5) {
        this.jumpBuffer = 0.16; // about to land — buffer the jump
      } else if (this.jumps < 2) {
        this.vy = 8.5;
        this.jumps = 2;
        this.kiteOpen = true;
        this.stretch = 0.22;
        this.jumpBuffer = 0;
        events.doubleJumped = true;
      } else {
        this.jumpBuffer = 0.16; // no double jumps left — buffer for landing
      }
    }
    this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);

    if (this.grounded && this.jumpBuffer > 0) {
      this.vy = 10.5;
      this.grounded = false;
      this.jumps = 1;
      this.kiteOpen = false;
      this.stretch = 0.22;
      this.jumpBuffer = 0;
      this.sliding = false;
      events.jumped = true;
    }

    // --- variable jump height: release early → shorter hop ---
    if (input.jumpReleased && this.vy > 4.2) this.vy = 4.2;

    // --- whip ---
    this.whipCooldown = Math.max(0, this.whipCooldown - dt);
    this.whipTimer = Math.max(0, this.whipTimer - dt);
    this.whipChainTimer = Math.max(0, this.whipChainTimer - dt);
    if (this.whipChainTimer <= 0) this.whipChain = 0;
    if (input.whip && this.whipCooldown <= 0) {
      this.whipChain += 1;
      this.whipChainTimer = 1.5;
      this.whipStrong = (this.whipChain % 3 === 0);
      this.whipTimer = 0.28;
      this.whipCooldown = 0.5;
      events.whipped = true;
    }

    // --- timers ---
    this.invincible = Math.max(0, this.invincible - dt);
    this.hurtFlash = Math.max(0, this.hurtFlash - dt);
    this.stretch = Math.max(0, this.stretch - dt);
    this.squash = Math.max(0, this.squash - dt);
    this.runTime += dt * (Math.abs(this.vx) / 6.5);
    this.time += dt;

    // --- landing detection ---
    if (!wasGrounded && this.grounded) {
      events.landed = true;
      this.squash = 0.18;
    }

    // --- animation ---
    this._animate(dt);

    // --- position ---
    this.group.position.set(this.pos.x, this.pos.y + (this._bob || 0), this.pos.z);

    return events;
  }

  _animate(dt) {
    const moving = Math.abs(this.vx) > 0.5;
    const run = this.runTime * 9;
    const sliding = this.sliding;

    // legs
    if (sliding && this.grounded) {
      this.legL.rotation.x = 0.55;
      this.legR.rotation.x = 0.75;
    } else if (this.grounded && moving) {
      this.legL.rotation.x = Math.sin(run) * 0.75;
      this.legR.rotation.x = Math.sin(run + Math.PI) * 0.75;
    } else if (!this.grounded) {
      this.legL.rotation.x = -0.55;
      this.legR.rotation.x = 0.35;
    } else {
      this.legL.rotation.x *= 0.85;
      this.legR.rotation.x *= 0.85;
    }

    // arms + whip extension (extends forward, then retracts)
    if (this.whipTimer > 0) {
      const t = 1 - this.whipTimer / 0.28; // 0..1
      this.armR.rotation.x = -0.5 + t * 2.6;
      this.whipGroup.rotation.z = -1.3 + t * 2.9;
      const ext = t < 0.45 ? t / 0.45 : Math.max(0, 1 - (t - 0.45) / 0.55);
      this.whipGroup.scale.x = 0.85 + ext * (this.whipStrong ? 1.02 : 0.43);
    } else {
      if (sliding && this.grounded) {
        this.armR.rotation.x = 0.9;
        this.whipGroup.rotation.z = -0.9;
        this.armL.rotation.x = -0.9;
      } else {
        this.armR.rotation.x = moving ? -Math.sin(run) * 0.55 : 0.15;
        this.whipGroup.rotation.z = -1.3;
        this.armL.rotation.x = moving ? Math.sin(run) * 0.55 : -0.15;
      }
      this.whipGroup.scale.x += (0.85 - this.whipGroup.scale.x) * Math.min(1, dt * 12);
    }

    // body bob
    this._bob = this.grounded && moving && !sliding ? Math.abs(Math.sin(run)) * 0.05 : 0;

    // torso flip + lean into the run
    this.torso.rotation.y = this.facing === 1 ? 0 : Math.PI;
    this.torso.rotation.z = sliding ? this.vx * 0.045 : this.vx * 0.018;

    // kite — opens on the second jump, flutters while open
    const open = this.kiteOpen;
    const flutter = open ? Math.sin(this.time * 7) * 0.07 : 0;
    const target = open
      ? { s: [1.6 + flutter, 0.95 + flutter * 0.5, 1], y: 1.95, z: -0.1 }
      : { s: [0.45, 0.2, 1], y: 1.55, z: -0.28 };
    const k = Math.min(1, dt * 10);
    this.kiteGroup.scale.x += (target.s[0] - this.kiteGroup.scale.x) * k;
    this.kiteGroup.scale.y += (target.s[1] - this.kiteGroup.scale.y) * k;
    this.kiteGroup.position.y += (target.y - this.kiteGroup.position.y) * k;
    this.kiteGroup.position.z += (target.z - this.kiteGroup.position.z) * k;
    this.kiteGroup.rotation.z = open ? flutter * 0.6 : 0;

    // squash & stretch (slide overrides)
    const squashK = this.squash > 0 ? this.squash / 0.18 : 0;
    const stretchK = this.stretch > 0 ? this.stretch / 0.22 : 0;
    let sy = 1, sx = 1;
    if (sliding) { sy = 0.72; sx = 1.22; }
    else if (squashK > 0) { sy = 1 - 0.22 * squashK; sx = 1 + 0.16 * squashK; }
    else if (stretchK > 0) { sy = 1 + 0.18 * stretchK; sx = 1 - 0.10 * stretchK; }
    this.group.scale.set(sx, sy, 1);

    // whip range indicator — shows the hit range while swinging
    if (this.whipTimer > 0) {
      const t = 1 - this.whipTimer / 0.28;
      const ext = t < 0.45 ? t / 0.45 : Math.max(0, 1 - (t - 0.45) / 0.55);
      const front = this.whipStrong ? 4.4 : 3.0;
      const height = this.whipStrong ? 2.7 : 2.2;
      this.rangeMesh.visible = true;
      this.rangeMesh.position.set(this.facing * front / 2, 1.2, 0.2);
      this.rangeMesh.scale.set(front, height, 1);
      this.rangeMesh.rotation.y = this.facing === 1 ? 0 : Math.PI;
      this.rangeMesh.material.opacity = (this.whipStrong ? 0.55 : 0.38) * (0.35 + ext * 0.65);
    } else {
      this.rangeMesh.visible = false;
    }

    // invincibility flash
    const flash = this.invincible > 0 && Math.floor(this.invincible * 12) % 2 === 0;
    this.group.visible = !flash;
  }

  whipHitbox() {
    if (this.whipTimer <= 0) return null;
    const dir = this.facing;
    const strong = this.whipStrong;
    const front = strong ? 4.4 : 3.0;
    const back = strong ? 2.6 : 2.0;
    const x0 = dir === 1 ? this.pos.x - back : this.pos.x - front;
    const x1 = dir === 1 ? this.pos.x + front : this.pos.x + back;
    return { x0, x1, y0: this.pos.y + 0.1, y1: this.pos.y + (strong ? 2.8 : 2.3) };
  }

  takeDamage() {
    if (this.invincible > 0) return false;
    this.hp -= 1;
    this.invincible = 1.0;
    this.hurtFlash = 0.3;
    this.vy = 5.5;
    this.vx = -this.facing * 4.5;
    this.grounded = false;
    this.kiteOpen = false;
    this.jumpBuffer = 0;
    this.whipChain = 0;
    this.whipChainTimer = 0;
    this.whipStrong = false;
    this.sliding = false;
    return true;
  }

  fall(respawnX = 0) {
    this.hp -= 1;
    this.falls += 1;
    this.invincible = 1.2;
    this.pos = { x: respawnX, y: 0, z: 0 };
    this.vx = 0; this.vy = 0;
    this.grounded = false;
    this.jumps = 0;
    this.kiteOpen = false;
    this.jumpBuffer = 0;
    this.stretch = 0;
    this.squash = 0;
    this.sliding = false;
    this.slideTimer = 0;
    this.slideCooldown = 0;
    this.whipChain = 0;
    this.whipChainTimer = 0;
    this.whipStrong = false;
    this.group.position.set(this.pos.x, this.pos.y, this.pos.z);
    this.group.scale.set(1, 1, 1);
  }
}
