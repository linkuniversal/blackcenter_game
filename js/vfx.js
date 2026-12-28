/**
 * js/vfx.js — Motor Zero-GC de Partículas y Marcas de Derrape
 * (Técnicas de Pelican Campus Quest + 3d flighter.txt):
 *   - Humo volumétrico FBM en derrapes, frenadas y explosiones
 *   - Chispas balísticas tipo aguja con gravedad y rebote contra el asfalto
 *   - Estelas aerodinámicas (slipstream ribbons) en Turbo / Blue Fire
 *   - Marcas de goma (skid marks) persistentes en ring-buffer
 */

import * as THREE from 'three';

const SMOKE_N = 140;
const SPARK_N = 120;
const RIBBON_N = 70;
const SKID_N = 200;

export class VfxSystem {
  constructor(scene, mats) {
    this.scene = scene;
    this._pos = new THREE.Vector3();
    this._quat = new THREE.Quaternion();
    this._scale = new THREE.Vector3();
    this._mat = new THREE.Matrix4();
    this._col = new THREE.Color();
    this._up = new THREE.Vector3(0, 1, 0);
    this._dir = new THREE.Vector3();
    this._toCam = new THREE.Vector3();
    this._side = new THREE.Vector3();
    this._norm = new THREE.Vector3();

    // 1. Humo volumétrico
    const smokeGeo = new THREE.PlaneGeometry(1, 1);
    const smokeMat = new THREE.MeshBasicMaterial({
      map: mats.smokePuff, transparent: true, opacity: 0.72, depthWrite: false, side: THREE.DoubleSide
    });
    this.smokeMesh = new THREE.InstancedMesh(smokeGeo, smokeMat, SMOKE_N);
    this.smokeMesh.frustumCulled = false;
    this.smoke = Array.from({ length: SMOKE_N }, () => ({ life: 0, max: 1, x: 0, y: -99, z: 0, vx: 0, vy: 0, vz: 0, s0: 1, s1: 3 }));
    this.smokeCur = 0;

    // 2. Chispas aguja balísticas
    const sparkGeo = new THREE.PlaneGeometry(1, 1);
    const sparkMat = new THREE.MeshBasicMaterial({
      map: mats.sparkNeedle, transparent: true, opacity: 1, depthWrite: false,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide
    });
    this.sparkMesh = new THREE.InstancedMesh(sparkGeo, sparkMat, SPARK_N);
    this.sparkMesh.frustumCulled = false;
    this.sparks = Array.from({ length: SPARK_N }, () => ({ life: 0, max: 1, x: 0, y: -99, z: 0, vx: 0, vy: 0, vz: 0, gy: 0, bounces: 1 }));
    this.sparkCur = 0;

    // 3. Estelas aerodinámicas (slipstream ribbons)
    const ribGeo = new THREE.PlaneGeometry(1, 1);
    const ribMat = new THREE.MeshBasicMaterial({
      map: mats.ribbon, transparent: true, opacity: 0.65, depthWrite: false,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide
    });
    this.ribMesh = new THREE.InstancedMesh(ribGeo, ribMat, RIBBON_N);
    this.ribMesh.frustumCulled = false;
    this.ribs = Array.from({ length: RIBBON_N }, () => ({ life: 0, max: 1, x: 0, y: -99, z: 0, vx: 0, vy: 0, vz: 0, len: 2 }));
    this.ribCur = 0;

    // 4. Marcas de goma en asfalto (ring buffer)
    const skidGeo = new THREE.PlaneGeometry(0.55, 1.55);
    skidGeo.rotateX(-Math.PI / 2);
    const skidMat = new THREE.MeshBasicMaterial({
      color: 0x0C0D12, transparent: true, opacity: 0.42, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
    });
    this.skidMesh = new THREE.InstancedMesh(skidGeo, skidMat, SKID_N);
    this.skidMesh.frustumCulled = false;
    this.skidCur = 0;

    this.clear();
    scene.add(this.smokeMesh, this.sparkMesh, this.ribMesh, this.skidMesh);
  }

  clear() {
    this._pos.set(0, -120, 0);
    this._quat.identity();
    this._scale.setScalar(0.001);
    this._mat.compose(this._pos, this._quat, this._scale);
    for (let i = 0; i < SMOKE_N; i++) { this.smoke[i].life = 0; this.smokeMesh.setMatrixAt(i, this._mat); }
    for (let i = 0; i < SPARK_N; i++) { this.sparks[i].life = 0; this.sparkMesh.setMatrixAt(i, this._mat); }
    for (let i = 0; i < RIBBON_N; i++) { this.ribs[i].life = 0; this.ribMesh.setMatrixAt(i, this._mat); }
    for (let i = 0; i < SKID_N; i++) { this.skidMesh.setMatrixAt(i, this._mat); }
    this.smokeMesh.instanceMatrix.needsUpdate = true;
    this.sparkMesh.instanceMatrix.needsUpdate = true;
    this.ribMesh.instanceMatrix.needsUpdate = true;
    this.skidMesh.instanceMatrix.needsUpdate = true;
  }

  spawnSmoke(x, y, z, vx = 0, vy = 1.6, vz = 0, s0 = 1.1, s1 = 3.8, life = 0.85, hex = 0xE2E8F0) {
    const i = this.smokeCur;
    this.smokeCur = (i + 1) % SMOKE_N;
    const p = this.smoke[i];
    p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz;
    p.s0 = s0; p.s1 = s1; p.life = life; p.max = life;
    this._col.setHex(hex);
    this.smokeMesh.setColorAt(i, this._col);
    if (this.smokeMesh.instanceColor) this.smokeMesh.instanceColor.needsUpdate = true;
  }

  spawnSpark(x, y, z, vx, vy, vz, gy, hex = 0xFFC700, life = 0.42) {
    const i = this.sparkCur;
    this.sparkCur = (i + 1) % SPARK_N;
    const p = this.sparks[i];
    p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz;
    p.gy = gy; p.life = life; p.max = life; p.bounces = 1;
    this._col.setHex(hex);
    this.sparkMesh.setColorAt(i, this._col);
    if (this.sparkMesh.instanceColor) this.sparkMesh.instanceColor.needsUpdate = true;
  }

  spawnRibbon(x, y, z, vx, vy, vz, len = 4.2, hex = 0x38BDF8, life = 0.22) {
    const i = this.ribCur;
    this.ribCur = (i + 1) % RIBBON_N;
    const p = this.ribs[i];
    p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz;
    p.len = len; p.life = life; p.max = life;
    this._col.setHex(hex);
    this.ribMesh.setColorAt(i, this._col);
    if (this.ribMesh.instanceColor) this.ribMesh.instanceColor.needsUpdate = true;
  }

  spawnSkidMark(x, y, z, yaw) {
    const i = this.skidCur;
    this.skidCur = (i + 1) % SKID_N;
    this._pos.set(x, y + 0.08, z);
    this._quat.setFromAxisAngle(this._up, yaw);
    this._scale.set(1, 1, 1);
    this._mat.compose(this._pos, this._quat, this._scale);
    this.skidMesh.setMatrixAt(i, this._mat);
    this.skidMesh.instanceMatrix.needsUpdate = true;
  }

  spawnExplosion(x, y, z, hex = 0xFF6B00) {
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * Math.PI * 2 + Math.random() * 0.4;
      const spd = 8 + Math.random() * 14;
      this.spawnSpark(x, y + 0.6, z, Math.cos(a) * spd, 6 + Math.random() * 11, Math.sin(a) * spd, y, k % 3 === 0 ? 0xFFFBEB : hex, 0.55);
    }
    for (let k = 0; k < 8; k++) {
      this.spawnSmoke(
        x + (Math.random() - 0.5) * 2.5, y + 0.8 + Math.random(), z + (Math.random() - 0.5) * 2.5,
        (Math.random() - 0.5) * 5, 3 + Math.random() * 4, (Math.random() - 0.5) * 5,
        1.6, 5.2, 0.95, k % 2 === 0 ? 0xFF9E00 : 0x555E6E
      );
    }
  }

  _alignMatrix(px, py, pz, vx, vy, vz, len, width, camPos) {
    const sq = vx * vx + vy * vy + vz * vz;
    if (sq > 1e-4) this._dir.set(vx, vy, vz).multiplyScalar(1 / Math.sqrt(sq));
    else this._dir.set(0, 1, 0);
    this._pos.set(px, py, pz);
    this._toCam.subVectors(camPos, this._pos).normalize();
    this._side.crossVectors(this._dir, this._toCam);
    if (this._side.lengthSq() < 1e-4) this._side.set(1, 0, 0);
    this._side.normalize();
    this._norm.crossVectors(this._dir, this._side).normalize();
    this._mat.makeBasis(this._dir, this._side, this._norm);
    const e = this._mat.elements;
    e[0] *= len; e[1] *= len; e[2] *= len;
    e[4] *= width; e[5] *= width; e[6] *= width;
    e[12] = px; e[13] = py; e[14] = pz;
  }

  update(dt, camera) {
    const camQ = camera.quaternion;
    const camP = camera.position;

    // 1. Smoke
    let sDirty = false;
    for (let i = 0; i < SMOKE_N; i++) {
      const p = this.smoke[i];
      if (p.life <= 0) continue;
      sDirty = true;
      p.life -= dt;
      if (p.life <= 0) {
        this._pos.set(0, -120, 0); this._scale.setScalar(0.001);
        this._mat.compose(this._pos, camQ, this._scale);
        this.smokeMesh.setMatrixAt(i, this._mat);
        continue;
      }
      const drag = Math.exp(-2.2 * dt);
      p.vx *= drag; p.vz *= drag; p.vy += 1.2 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const u = 1 - p.life / p.max;
      const sz = p.s0 + (p.s1 - p.s0) * u;
      this._pos.set(p.x, p.y, p.z);
      this._scale.setScalar(Math.max(0.05, sz * (p.life / p.max < 0.25 ? (p.life / p.max) * 4 : 1)));
      this._mat.compose(this._pos, camQ, this._scale);
      this.smokeMesh.setMatrixAt(i, this._mat);
    }
    if (sDirty) this.smokeMesh.instanceMatrix.needsUpdate = true;

    // 2. Sparks (con gravedad y rebote contra asfalto)
    let kDirty = false;
    for (let i = 0; i < SPARK_N; i++) {
      const p = this.sparks[i];
      if (p.life <= 0) continue;
      kDirty = true;
      p.life -= dt;
      if (p.life <= 0) {
        this._pos.set(0, -120, 0); this._scale.setScalar(0.001);
        this._mat.compose(this._pos, camQ, this._scale);
        this.sparkMesh.setMatrixAt(i, this._mat);
        continue;
      }
      p.vy -= 26 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < p.gy + 0.15 && p.vy < 0) {
        p.y = p.gy + 0.15;
        if (p.bounces > 0) { p.bounces--; p.vy = -p.vy * 0.45; p.vx *= 0.72; p.vz *= 0.72; }
        else p.vy = 0;
      }
      const spd = Math.hypot(p.vx, p.vy, p.vz);
      this._alignMatrix(p.x, p.y, p.z, p.vx, p.vy, p.vz, 0.55 + spd * 0.11, 0.22, camP);
      this.sparkMesh.setMatrixAt(i, this._mat);
    }
    if (kDirty) this.sparkMesh.instanceMatrix.needsUpdate = true;

    // 3. Slipstream Ribbons
    let rDirty = false;
    for (let i = 0; i < RIBBON_N; i++) {
      const p = this.ribs[i];
      if (p.life <= 0) continue;
      rDirty = true;
      p.life -= dt;
      if (p.life <= 0) {
        this._pos.set(0, -120, 0); this._scale.setScalar(0.001);
        this._mat.compose(this._pos, camQ, this._scale);
        this.ribMesh.setMatrixAt(i, this._mat);
        continue;
      }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const u = p.life / p.max;
      this._alignMatrix(p.x, p.y, p.z, p.vx, p.vy, p.vz, p.len * u, 0.24, camP);
      this.ribMesh.setMatrixAt(i, this._mat);
    }
    if (rDirty) this.ribMesh.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    for (const m of [this.smokeMesh, this.sparkMesh, this.ribMesh, this.skidMesh]) {
      m.geometry.dispose();
      m.material.dispose();
      this.scene.remove(m);
    }
  }
}