/**
 * js/environment.js — Generador 3D de Circuitos (técnicas de Pelican Campus Quest):
 *   - Curva cerrada CatmullRomCurve3 (soporte Mirror/Inverso)
 *   - Asfalto PBR (seco/húmedo) + cordones de granito biselados
 *   - Puentes con arcos/pilares, Túnel LED, Agua Fresnel animada, Montañas con niebla
 *   - Pasto 3D instanciado con ondas de viento y exclusión matemática de pista
 *   - Árboles / Torres Neón, Tribunas, Arco LED BLACK CENTER®, Vallas, Cajas, Monedas, Pads y Rampas
 */

import * as THREE from 'three';
import { createSeededRNG, clamp } from './config.js';
import { createSkyDome, createWaterMaterial, createGrassMaterial } from './materials.js';
import { createStartGantry3D, createSponsorBillboard3D, createBlackCenterEmblem3D } from './models.js';

function createCurvedBladeGeo() {
  const pos = [
    -0.28, 0.0, 0.0,   0.28, 0.0, 0.0,
    -0.20, 0.65, 0.08, 0.20, 0.65, 0.08,
    -0.10, 1.25, 0.24, 0.10, 1.25, 0.24,
     0.0,  1.85, 0.45
  ];
  const uvs = [0, 0, 1, 0, 0, 0.35, 1, 0.35, 0, 0.70, 1, 0.70, 0.5, 1];
  const idx = [0, 2, 1, 1, 2, 3, 2, 4, 3, 3, 4, 5, 4, 6, 5];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export function buildTrackEnvironment(trackDef, mirror, mats, envMap, onProgress) {
  const group = new THREE.Group();
  const rng = createSeededRNG(0xbc2026 + (mirror ? 777 : 0) + trackDef.id.length * 91);
  const roadHalfW = trackDef.roadHalfW || 14.2;
  const isNeon = Boolean(trackDef.isNeon);
  const isDark = trackDef.timeOfDay === 'night' || trackDef.timeOfDay === 'neon';

  // Invertir puntos para modo Mirror (Copa Espejo)
  const rawPts = mirror ? [trackDef.pts[0], ...trackDef.pts.slice(1).reverse()] : trackDef.pts;
  const vecPts = rawPts.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
  const curve = new THREE.CatmullRomCurve3(vecPts, true, 'catmullrom', 0.45);
  const trackLen = curve.getLength();

  // Pre-muestreo de alta precisión (0 GC durante la carrera)
  const SAMPLE_N = 900;
  const samples = new Array(SAMPLE_N);
  const upVec = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < SAMPLE_N; i++) {
    const u = i / SAMPLE_N;
    const p = curve.getPointAt(u);
    const t = curve.getTangentAt(u).normalize();
    const r = new THREE.Vector3().crossVectors(t, upVec).normalize();
    samples[i] = { p, t, r, u };
  }

  function getSample(s) {
    let f = ((s % trackLen) + trackLen) % trackLen;
    const idxF = (f / trackLen) * SAMPLE_N;
    const i0 = Math.floor(idxF) % SAMPLE_N;
    const i1 = (i0 + 1) % SAMPLE_N;
    const a = idxF - Math.floor(idxF);
    const A = samples[i0], B = samples[i1];
    return {
      p: new THREE.Vector3().lerpVectors(A.p, B.p, a),
      t: new THREE.Vector3().lerpVectors(A.t, B.t, a).normalize(),
      r: new THREE.Vector3().lerpVectors(A.r, B.r, a).normalize(),
      u: f / trackLen
    };
  }

  // Comprueba distancia mínima al centro de pista para excluir pasto/árboles
  const distToRoadSq = (x, z) => {
    let best = Infinity;
    for (let i = 0; i < SAMPLE_N; i += 6) {
      const sp = samples[i].p;
      const dx = x - sp.x, dz = z - sp.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < best) best = d2;
    }
    return best;
  };

  if (onProgress) onProgress(32, 'Construyendo asfalto PBR y cordones...');

  // 1. SkyDome y Suelo Base
  const skyDome = createSkyDome(trackDef.timeOfDay);
  group.add(skyDome);

  const groundMat = new THREE.MeshStandardMaterial({
    color: trackDef.groundColor, roughness: 0.94, metalness: 0.0
  });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(3600, 3600), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(420, -2.5, -160);
  ground.receiveShadow = true;
  group.add(ground);

  // 2. Agua Fresnel Animada
  const waterMat = createWaterMaterial(mats.waterNormal, trackDef.timeOfDay);
  const water = new THREE.Mesh(new THREE.PlaneGeometry(920, 920), waterMat);
  water.rotation.x = -Math.PI / 2;
  water.position.set(trackDef.waterPos[0], trackDef.waterPos[1], trackDef.waterPos[2]);
  group.add(water);

  // 3. Cinta de Asfalto PBR + Cordones de Granito Biselados
  const SEG = 480;
  const rPos = [], rUvs = [], rIdx = [];
  const cLPos = [], cLUvs = [], cLIdx = [];
  const cRPos = [], cRUvs = [], cRIdx = [];
  const curbW = 1.65, curbH = 0.72;

  for (let i = 0; i <= SEG; i++) {
    const f = i / SEG;
    const sp = getSample(f * trackLen);
    const vCoord = f * (trackLen / 28);

    const pL = sp.p.clone().addScaledVector(sp.r, -roadHalfW);
    const pR = sp.p.clone().addScaledVector(sp.r, roadHalfW);
    rPos.push(pL.x, pL.y, pL.z, pR.x, pR.y, pR.z);
    rUvs.push(0, vCoord, 1, vCoord);

    // Cordones izquierdo y derecho
    const pLO = sp.p.clone().addScaledVector(sp.r, -(roadHalfW + curbW));
    const pRO = sp.p.clone().addScaledVector(sp.r, roadHalfW + curbW);
    cLPos.push(pLO.x, pLO.y + curbH, pLO.z, pL.x, pL.y + 0.05, pL.z);
    cLUvs.push(0, f, 1, f);
    cRPos.push(pR.x, pR.y + 0.05, pR.z, pRO.x, pRO.y + curbH, pRO.z);
    cRUvs.push(0, f, 1, f);

    if (i < SEG) {
      const b = i * 2;
      rIdx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      cLIdx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      cRIdx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    }
  }

  const roadGeo = new THREE.BufferGeometry();
  roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(rPos, 3));
  roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(rUvs, 2));
  roadGeo.setIndex(rIdx);
  roadGeo.computeVertexNormals();

  const asphaltSuite = trackDef.wet ? mats.asphaltWet : mats.asphaltDry;
  const roadMat = new THREE.MeshStandardMaterial({
    map: asphaltSuite.map,
    normalMap: asphaltSuite.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: asphaltSuite.roughnessMap,
    roughness: trackDef.wet ? 0.65 : 0.96,
    metalness: trackDef.wet ? 0.22 : 0.04,
    envMap: trackDef.wet ? envMap : null,
    envMapIntensity: trackDef.wet ? 1.15 : 0.25,
    side: THREE.DoubleSide
  });
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.receiveShadow = true;
  group.add(roadMesh);

  const curbMat = new THREE.MeshStandardMaterial({
    map: mats.curb.map,
    normalMap: mats.curb.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughness: 0.82,
    metalness: 0.04,
    side: THREE.DoubleSide
  });
  for (const [arr, uvArr, idxArr] of [[cLPos, cLUvs, cLIdx], [cRPos, cRUvs, cRIdx]]) {
    const cg = new THREE.BufferGeometry();
    cg.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
    cg.setAttribute('uv', new THREE.Float32BufferAttribute(uvArr, 2));
    cg.setIndex(idxArr);
    cg.computeVertexNormals();
    const cm = new THREE.Mesh(cg, curbMat);
    cm.receiveShadow = true;
    cm.castShadow = true;
    group.add(cm);
  }

  // 4. Línea de largada/meta + Arco LED Cinético BLACK CENTER®
  const startSp = getSample(0);
  const startMat = new THREE.MeshBasicMaterial({ color: 0xFFC700 });
  const checker = new THREE.Mesh(new THREE.PlaneGeometry(roadHalfW * 2 - 2, 3.6), new THREE.MeshBasicMaterial({ color: 0xFFFFFF }));
  checker.rotation.x = -Math.PI / 2;
  checker.position.copy(startSp.p).add(new THREE.Vector3(0, 0.08, 0));
  checker.rotation.z = -Math.atan2(startSp.t.x, startSp.t.z);
  group.add(checker);

  const gantry = createStartGantry3D(roadHalfW, mats.ledMain, mats.ledAlt, isNeon);
  gantry.position.copy(startSp.p);
  gantry.lookAt(startSp.p.clone().add(startSp.t));
  group.add(gantry);

  // Vallas LED cinéticas a lo largo del circuito
  const ledBoards = [];
  for (let i = 0; i < 6; i++) {
    const s = ((i + 0.5) / 6) * trackLen;
    const sp = getSample(s);
    const side = i % 2 === 0 ? 1 : -1;
    const board = createSponsorBillboard3D(i % 2 === 0 ? mats.ledMain : mats.ledAlt, 14, 3.6);
    board.position.copy(sp.p).addScaledVector(sp.r, side * (roadHalfW + 6.5));
    board.lookAt(sp.p.clone().add(new THREE.Vector3(0, 2, 0)));
    group.add(board);
    ledBoards.push(board);
  }

  // Emblema 3D extruido BLACK CENTER® girando junto a la meta (estilo 3D-Logo.scad.txt)
  const podiumEmblem = createBlackCenterEmblem3D(4.6, 0.9, { envMap });
  podiumEmblem.position.copy(startSp.p).addScaledVector(startSp.r, roadHalfW + 14).add(new THREE.Vector3(0, 8.5, 0));
  group.add(podiumEmblem);
  const trophies = [podiumEmblem];

  // 5. Puente con Pilares y Barandas + Túnel con Luces LED
  const bridgeMat = new THREE.MeshStandardMaterial({ color: isNeon ? 0x22284A : 0x6E4730, roughness: 0.72, metalness: 0.35 });
  if (trackDef.bridgeRange) {
    const [b0, b1] = trackDef.bridgeRange;
    for (let u = b0; u <= b1; u += 0.032) {
      const sp = getSample(u * trackLen);
      const h = Math.max(4, sp.p.y + 4);
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.4, h, 8), bridgeMat);
      pillar.position.set(sp.p.x, sp.p.y - h / 2, sp.p.z);
      group.add(pillar);
      const arch = new THREE.Mesh(new THREE.TorusGeometry(roadHalfW + 1.2, 0.48, 6, 20, Math.PI), startMat);
      arch.material = new THREE.MeshBasicMaterial({ color: isNeon ? 0x00E5FF : 0xFFC700 });
      arch.position.copy(sp.p);
      arch.lookAt(sp.p.clone().add(sp.t));
      group.add(arch);
    }
  }

  if (trackDef.tunnelRange) {
    const [t0, t1] = trackDef.tunnelRange;
    const tunMat = new THREE.MeshStandardMaterial({ color: 0x1E2534, roughness: 0.85, side: THREE.DoubleSide });
    const ledMat = new THREE.MeshBasicMaterial({ color: isNeon ? 0x38BDF8 : 0xFBBF24 });
    for (let u = t0; u <= t1; u += 0.015) {
      const sp = getSample(u * trackLen);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(roadHalfW + 1.9, 1.1, 6, 18, Math.PI), tunMat);
      ring.position.copy(sp.p);
      ring.lookAt(sp.p.clone().add(sp.t));
      group.add(ring);
      if (Math.round(u * 1000) % 2 === 0) {
        const lightStrip = new THREE.Mesh(new THREE.BoxGeometry(roadHalfW * 0.85, 0.35, 0.9), ledMat);
        lightStrip.position.copy(sp.p).add(new THREE.Vector3(0, roadHalfW + 0.5, 0));
        lightStrip.lookAt(sp.p.clone().add(sp.t).add(new THREE.Vector3(0, roadHalfW + 0.5, 0)));
        group.add(lightStrip);
      }
    }
  }

  if (onProgress) onProgress(56, 'Sembrando pasto 3D, árboles y montañas...');

  // 6. Anillo de Montañas / Horizonte
  const mtnMat = new THREE.MeshLambertMaterial({ color: trackDef.mtnColor });
  const mtnGeo = new THREE.ConeGeometry(1, 1, 7);
  const mtnCount = 34;
  const mtnInst = new THREE.InstancedMesh(mtnGeo, mtnMat, mtnCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < mtnCount; i++) {
    const a = (i / mtnCount) * Math.PI * 2;
    const rad = 980 + rng() * 190;
    const h = 110 + rng() * 165;
    const w = 135 + rng() * 120;
    dummy.position.set(420 + Math.cos(a) * rad, h * 0.42 - 6, -160 + Math.sin(a) * rad);
    dummy.rotation.set(0, rng() * Math.PI, 0);
    dummy.scale.set(w, h, w);
    dummy.updateMatrix();
    mtnInst.setMatrixAt(i, dummy.matrix);
  }
  mtnInst.instanceMatrix.needsUpdate = true;
  group.add(mtnInst);

  // 7. Pasto 3D Instanciado con viento (excluido de la pista)
  const grass = createGrassMaterial();
  let grassUniforms = grass.uniforms;
  if (!isNeon && !isDark) {
    const bladeGeo = createCurvedBladeGeo();
    const GRASS_COUNT = 2600;
    const grassInst = new THREE.InstancedMesh(bladeGeo, grass.material, GRASS_COUNT);
    grassInst.receiveShadow = true;
    const minR2 = Math.pow(roadHalfW + 3.4, 2);
    let placed = 0, guard = 0;
    while (placed < GRASS_COUNT && guard < 18000) {
      guard++;
      const s = rng() * trackLen;
      const sp = getSample(s);
      const side = rng() > 0.5 ? 1 : -1;
      const dist = roadHalfW + 3.8 + rng() * 38;
      const gx = sp.p.x + sp.r.x * side * dist;
      const gz = sp.p.z + sp.r.z * side * dist;
      if (distToRoadSq(gx, gz) < minR2) continue;
      dummy.position.set(gx, -2.5, gz);
      dummy.rotation.set(0, rng() * Math.PI * 2, 0);
      const sc = 0.8 + rng() * 0.9;
      dummy.scale.set(sc, sc * (0.7 + rng() * 0.7), sc);
      dummy.updateMatrix();
      grassInst.setMatrixAt(placed++, dummy.matrix);
    }
    grassInst.count = placed;
    grassInst.instanceMatrix.needsUpdate = true;
    group.add(grassInst);
  }

  // 8. Árboles (Día/Atardecer) o Torres Cyberpunk Neón (Noche/Neón)
  const minTreeR2 = Math.pow(roadHalfW + 7.5, 2);
  if (isNeon || isDark) {
    const towerGeo = new THREE.BoxGeometry(1, 1, 1);
    const towerMat = new THREE.MeshStandardMaterial({ color: 0x101428, roughness: 0.4, metalness: 0.7 });
    const glowMatA = new THREE.MeshBasicMaterial({ color: 0x00E5FF });
    const glowMatB = new THREE.MeshBasicMaterial({ color: 0xFF00AA });
    const tCount = 72;
    const tInst = new THREE.InstancedMesh(towerGeo, towerMat, tCount);
    let placed = 0, guard = 0;
    while (placed < tCount && guard < 800) {
      guard++;
      const sp = getSample(rng() * trackLen);
      const side = rng() > 0.5 ? 1 : -1;
      const dist = roadHalfW + 16 + rng() * 75;
      const tx = sp.p.x + sp.r.x * side * dist;
      const tz = sp.p.z + sp.r.z * side * dist;
      if (distToRoadSq(tx, tz) < minTreeR2) continue;
      const w = 14 + rng() * 20, h = 42 + rng() * 115;
      dummy.position.set(tx, h * 0.5 - 2.5, tz);
      dummy.rotation.set(0, rng() * 0.4, 0);
      dummy.scale.set(w, h, w);
      dummy.updateMatrix();
      tInst.setMatrixAt(placed++, dummy.matrix);
      if (placed % 2 === 0) {
        const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 1.4, w + 0.6), placed % 4 === 0 ? glowMatA : glowMatB);
        cap.position.set(tx, h - 4, tz);
        group.add(cap);
      }
    }
    tInst.count = placed;
    tInst.instanceMatrix.needsUpdate = true;
    group.add(tInst);
  } else {
    const trunkGeo = new THREE.CylinderGeometry(0.45, 0.75, 5.5, 6);
    const crownGeo = new THREE.ConeGeometry(3.4, 10.5, 7);
    const trunkMat = new THREE.MeshLambertMaterial({ color: 0x5C3D28 });
    const crownMat = new THREE.MeshLambertMaterial({ color: trackDef.timeOfDay === 'sunset' ? 0x3D542E : 0x2F6E31 });
    const treeMax = 150;
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeMax);
    const crowns = new THREE.InstancedMesh(crownGeo, crownMat, treeMax);
    crowns.castShadow = true;
    let placed = 0, guard = 0;
    while (placed < treeMax && guard < 1800) {
      guard++;
      const sp = getSample(rng() * trackLen);
      const side = rng() > 0.5 ? 1 : -1;
      const dist = roadHalfW + 10 + rng() * 68;
      const tx = sp.p.x + sp.r.x * side * dist;
      const tz = sp.p.z + sp.r.z * side * dist;
      if (distToRoadSq(tx, tz) < minTreeR2) continue;
      const sc = 0.78 + rng() * 0.75;
      dummy.position.set(tx, 2.75 * sc - 2.5, tz);
      dummy.rotation.set(0, rng() * Math.PI, 0);
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      trunks.setMatrixAt(placed, dummy.matrix);
      dummy.position.set(tx, 8.8 * sc - 2.5, tz);
      dummy.updateMatrix();
      crowns.setMatrixAt(placed, dummy.matrix);
      placed++;
    }
    trunks.count = placed; crowns.count = placed;
    trunks.instanceMatrix.needsUpdate = true;
    crowns.instanceMatrix.needsUpdate = true;
    group.add(trunks, crowns);
  }

  // Faroles a lo largo de la pista (iluminación estética nocturna/atardecer)
  const poleGeo = new THREE.CylinderGeometry(0.18, 0.24, 9.5, 6);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.4 });
  const lampMat = new THREE.MeshBasicMaterial({ color: isNeon ? 0x00E5FF : 0xFFE8A3 });
  const lampCount = 26;
  const poles = new THREE.InstancedMesh(poleGeo, poleMat, lampCount);
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.55, 8, 6), lampMat, lampCount);
  for (let i = 0; i < lampCount; i++) {
    const sp = getSample((i / lampCount) * trackLen);
    const side = i % 2 === 0 ? -1 : 1;
    const lx = sp.p.x + sp.r.x * side * (roadHalfW + 3.2);
    const lz = sp.p.z + sp.r.z * side * (roadHalfW + 3.2);
    dummy.position.set(lx, sp.p.y + 4.7, lz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    poles.setMatrixAt(i, dummy.matrix);
    dummy.position.set(lx, sp.p.y + 9.6, lz);
    dummy.updateMatrix();
    bulbs.setMatrixAt(i, dummy.matrix);
  }
  poles.instanceMatrix.needsUpdate = true;
  bulbs.instanceMatrix.needsUpdate = true;
  group.add(poles, bulbs);

  if (onProgress) onProgress(76, 'Ubicando cajas, monedas, rampas y turbos...');

  // 9. Props de jugabilidad: Cajas, Monedas, Turbo Pads, Rampas, Conos y Aceite
  const crates = [], coins = [], pads = [], ramps = [], cones = [], oils = [];
  const boxGeo = new THREE.BoxGeometry(2.3, 2.3, 2.3);
  const qMat = new THREE.MeshStandardMaterial({ map: mats.crateQ, roughness: 0.35, metalness: 0.2 });
  const tntMat = new THREE.MeshStandardMaterial({ map: mats.crateTNT, roughness: 0.45 });
  const nitMat = new THREE.MeshStandardMaterial({ map: mats.crateNitro, roughness: 0.35 });

  for (let i = 0; i < 8; i++) {
    const s = ((i + 0.35) / 8) * trackLen;
    const sp = getSample(s);
    const lanes = [-roadHalfW * 0.55, 0, roadHalfW * 0.55];
    lanes.forEach((ln, li) => {
      const kind = (i + li) % 5 === 0 ? 'tnt' : (i + li) % 4 === 0 ? 'nitro' : 'item';
      const mesh = new THREE.Mesh(boxGeo, kind === 'tnt' ? tntMat : kind === 'nitro' ? nitMat : qMat);
      mesh.position.copy(sp.p).addScaledVector(sp.r, ln).add(new THREE.Vector3(0, 1.5, 0));
      mesh.castShadow = true;
      group.add(mesh);
      crates.push({ mesh, s, lane: ln, kind, active: true, respawn: 0 });
    });
  }

  // Monedas doradas 3D
  const coinGeo = new THREE.CylinderGeometry(1.15, 1.15, 0.28, 12);
  coinGeo.rotateZ(Math.PI / 2);
  const coinMat = new THREE.MeshStandardMaterial({ color: 0xFFC700, emissive: 0x7A4F00, emissiveIntensity: 0.45, roughness: 0.2, metalness: 0.9, envMap });
  for (let i = 0; i < 18; i++) {
    const s = ((i + 0.15) / 18) * trackLen;
    const lane = Math.sin(i * 1.9) * roadHalfW * 0.52;
    const sp = getSample(s);
    const mesh = new THREE.Mesh(coinGeo, coinMat);
    mesh.position.copy(sp.p).addScaledVector(sp.r, lane).add(new THREE.Vector3(0, 1.45, 0));
    group.add(mesh);
    coins.push({ mesh, s, lane, active: true, respawn: 0 });
  }

  // Turbo Pads luminosos
  const padGeo = new THREE.PlaneGeometry(5.8, 10.5);
  const padMat = new THREE.MeshBasicMaterial({ map: mats.ramp, color: 0x38BDF8, transparent: true, opacity: 0.92, side: THREE.DoubleSide });
  for (let i = 0; i < 7; i++) {
    const s = ((i + 0.62) / 7) * trackLen;
    const lane = (i % 2 === 0 ? -1 : 1) * roadHalfW * 0.42;
    const sp = getSample(s);
    const mesh = new THREE.Mesh(padGeo, padMat);
    mesh.position.copy(sp.p).addScaledVector(sp.r, lane).add(new THREE.Vector3(0, 0.12, 0));
    mesh.lookAt(mesh.position.clone().add(sp.t));
    mesh.rotateX(-Math.PI / 2);
    group.add(mesh);
    pads.push({ mesh, s, lane });
  }

  // Rampas de salto
  const rampGeo = new THREE.BoxGeometry(6.8, 0.45, 11.5);
  const rampMat = new THREE.MeshStandardMaterial({ map: mats.ramp, roughness: 0.4 });
  for (let i = 0; i < 3; i++) {
    const s = ((i + 0.48) / 3) * trackLen;
    const lane = (i % 2 === 0 ? 1 : -1) * roadHalfW * 0.34;
    const sp = getSample(s);
    const mesh = new THREE.Mesh(rampGeo, rampMat);
    mesh.position.copy(sp.p).addScaledVector(sp.r, lane).add(new THREE.Vector3(0, 0.95, 0));
    mesh.lookAt(sp.p.clone().add(sp.t).add(new THREE.Vector3(0, 0.95, 0)));
    mesh.rotateX(-0.22);
    group.add(mesh);
    ramps.push({ mesh, s, lane });
  }

  // Conos & Aceite (obstáculos)
  const coneGeo = new THREE.ConeGeometry(0.65, 1.55, 8);
  const coneMat = new THREE.MeshStandardMaterial({ color: 0xFF5A00, roughness: 0.5 });
  const oilGeo = new THREE.CircleGeometry(3.2, 16);
  const oilMat = new THREE.MeshStandardMaterial({ color: 0x0A0C12, roughness: 0.08, metalness: 0.85, side: THREE.DoubleSide });
  for (let i = 0; i < 6; i++) {
    const s = ((i + 0.8) / 6) * trackLen;
    const lane = (rng() - 0.5) * roadHalfW * 1.1;
    const sp = getSample(s);
    const m = new THREE.Mesh(coneGeo, coneMat);
    m.position.copy(sp.p).addScaledVector(sp.r, lane).add(new THREE.Vector3(0, 0.78, 0));
    group.add(m);
    cones.push({ mesh: m, s, lane, hitTimer: 0 });
  }
  for (let i = 0; i < 4; i++) {
    const s = ((i + 0.25) / 4) * trackLen;
    const lane = (rng() - 0.5) * roadHalfW * 0.95;
    const sp = getSample(s);
    const m = new THREE.Mesh(oilGeo, oilMat);
    m.rotation.x = -Math.PI / 2;
    m.position.copy(sp.p).addScaledVector(sp.r, lane).add(new THREE.Vector3(0, 0.10, 0));
    group.add(m);
    oils.push({ mesh: m, s, lane });
  }

  // Precomputar contorno normalizado para minimapa radar
  const minimapPts = [];
  for (let i = 0; i < 120; i++) {
    const sp = getSample((i / 120) * trackLen);
    minimapPts.push({ x: sp.p.x, z: sp.p.z });
  }

  return {
    group,
    curve,
    trackLen,
    roadHalfW,
    samples,
    getSample,
    minimapPts,
    waterMat,
    grassUniforms,
    crates,
    coins,
    pads,
    ramps,
    cones,
    oils,
    ledBoards,
    trophies,
    dispose() {
      group.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) {
          const arr = Array.isArray(o.material) ? o.material : [o.material];
          arr.forEach((m) => { if (m && m !== waterMat && m !== grassUniforms) m.dispose?.(); });
        }
      });
    }
  };
}