/**
 * js/models.js — Modelos 3D esculpidos proceduralmente (0 descargas):
 *   - 6 carrocerías (GT3, Rally, Muscle, F1, Hyper, Proto) con reflejos PMREM, ruedas giratorias,
 *     frenos LED, escapes cromados con llamas tipo shock-diamonds (3d flighter.txt) y escudo.
 *   - Emblema y Trofeo 3D extruidos de BLACK CENTER® (técnica ExtrudeGeometry de 3D-Logo.scad.txt).
 *   - Arcos LED cinéticos y vallas de pista (técnica prueba1led.html).
 */

import * as THREE from 'three';

function createBodyProfile(style) {
  const s = new THREE.Shape();
  if (style === 'hyper' || style === 'proto') {
    s.moveTo(-2.50, 0.34);
    s.lineTo(2.60, 0.32);
    s.lineTo(2.48, 0.66);
    s.lineTo(1.25, 0.88);
    s.lineTo(0.45, 1.42);
    s.lineTo(-0.78, 1.40);
    s.lineTo(-2.30, 0.94);
    s.lineTo(-2.50, 0.34);
  } else if (style === 'f1') {
    s.moveTo(-2.45, 0.28);
    s.lineTo(2.70, 0.24);
    s.lineTo(2.55, 0.44);
    s.lineTo(1.05, 0.62);
    s.lineTo(0.25, 0.96);
    s.lineTo(-0.65, 1.24);
    s.lineTo(-2.15, 0.78);
    s.lineTo(-2.45, 0.28);
  } else if (style === 'rally') {
    s.moveTo(-2.10, 0.44);
    s.lineTo(2.15, 0.44);
    s.lineTo(2.08, 0.94);
    s.lineTo(1.05, 1.06);
    s.lineTo(0.32, 1.66);
    s.lineTo(-1.45, 1.64);
    s.lineTo(-2.05, 1.04);
    s.lineTo(-2.10, 0.44);
  } else if (style === 'muscle') {
    s.moveTo(-2.42, 0.40);
    s.lineTo(2.46, 0.38);
    s.lineTo(2.42, 0.86);
    s.lineTo(0.95, 1.04);
    s.lineTo(0.18, 1.50);
    s.lineTo(-0.98, 1.48);
    s.lineTo(-2.22, 1.00);
    s.lineTo(-2.42, 0.40);
  } else {
    // GT3
    s.moveTo(-2.30, 0.38);
    s.lineTo(2.38, 0.36);
    s.lineTo(2.32, 0.78);
    s.lineTo(1.20, 0.96);
    s.lineTo(0.42, 1.50);
    s.lineTo(-0.85, 1.48);
    s.lineTo(-1.95, 1.06);
    s.lineTo(-2.30, 0.92);
    s.lineTo(-2.30, 0.38);
  }
  return s;
}

/** Construye cualquiera de las 6 carrocerías con reflejos PMREM, ruedas giratorias y llamas shock-diamond */
export function createCarMesh(style, bodyHex, accentHex, { envMap = null, wheelTex = null, isHero = false, isGhost = false } = {}) {
  const grp = new THREE.Group();
  const tiltGrp = new THREE.Group();
  grp.add(tiltGrp);

  const isF1 = style === 'f1';
  const bodyWidth = isF1 ? 1.05 : style === 'proto' ? 2.18 : 2.02;

  const bodyMat = isGhost
    ? new THREE.MeshBasicMaterial({ color: 0x38BDF8, transparent: true, opacity: 0.34, wireframe: false, depthWrite: false })
    : new THREE.MeshStandardMaterial({
        color: bodyHex, roughness: style === 'proto' ? 0.16 : 0.22, metalness: 0.62,
        envMap, envMapIntensity: 1.15
      });

  const accentMat = isGhost
    ? bodyMat
    : new THREE.MeshStandardMaterial({
        color: accentHex, roughness: 0.22, metalness: 0.68,
        envMap, envMapIntensity: 1.25
      });

  const darkMat   = isGhost ? bodyMat : new THREE.MeshStandardMaterial({ color: 0x10131C, roughness: 0.68, metalness: 0.2 });
  const glassMat  = isGhost ? bodyMat : new THREE.MeshStandardMaterial({ color: 0x12263F, roughness: 0.08, metalness: 0.92, envMap, envMapIntensity: 1.45 });
  const chromeMat = isGhost ? bodyMat : new THREE.MeshStandardMaterial({ color: 0xE2E8F0, roughness: 0.18, metalness: 0.92 });
  const tireMat   = isGhost ? bodyMat : new THREE.MeshStandardMaterial({ color: 0x151820, roughness: 0.88 });
  const rimMat    = isGhost ? bodyMat : new THREE.MeshStandardMaterial({ map: wheelTex, color: 0xFFFFFF, roughness: 0.32, metalness: 0.72 });
  const ledRedMat = new THREE.MeshBasicMaterial({ color: isGhost ? 0x38BDF8 : 0xCC1118 });
  const ledWhtMat = new THREE.MeshBasicMaterial({ color: isGhost ? 0x7DD3FC : 0xFFFBEB });

  // Carrocería principal extruida
  const profile = createBodyProfile(style);
  const carGeo = new THREE.ExtrudeGeometry(profile, {
    depth: bodyWidth, bevelEnabled: true, bevelThickness: 0.15, bevelSize: 0.11, bevelSegments: 2
  });
  carGeo.translate(0, 0, -bodyWidth / 2);
  carGeo.rotateY(-Math.PI / 2);
  const bodyMesh = new THREE.Mesh(carGeo, bodyMat);
  bodyMesh.castShadow = !isGhost;
  bodyMesh.receiveShadow = !isGhost;
  tiltGrp.add(bodyMesh);

  // Faldón inferior / difusor
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(isF1 ? 1.8 : 2.52, 0.20, isF1 ? 3.2 : 4.45), darkMat);
  skirt.position.set(0, 0.38, 0);
  tiltGrp.add(skirt);

  // Franja racing central
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(isF1 ? 0.30 : 0.48, 0.12, isF1 ? 3.6 : 3.9), accentMat);
  stripe.position.set(0, isF1 ? 0.72 : 1.05, 0.08);
  tiltGrp.add(stripe);

  // Cabina / casco piloto (en F1)
  if (isF1) {
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), accentMat);
    helmet.position.set(0, 1.18, -0.15);
    tiltGrp.add(helmet);
    const frontWing = new THREE.Mesh(new THREE.BoxGeometry(2.72, 0.08, 0.62), accentMat);
    frontWing.position.set(0, 0.26, 2.48);
    tiltGrp.add(frontWing);
  } else {
    const glass = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.46, style === 'rally' ? 2.25 : 2.02), glassMat);
    glass.position.set(0, style === 'rally' ? 1.40 : 1.32, style === 'rally' ? -0.35 : -0.18);
    tiltGrp.add(glass);
  }

  // Detalles propios de cada modelo
  if (style === 'muscle') {
    const blower = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.24, 0.92), chromeMat);
    blower.position.set(0, 1.12, 1.15);
    tiltGrp.add(blower);
  }
  if (style === 'rally') {
    const lightBar = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.16, 0.24), ledWhtMat);
    lightBar.position.set(0, 1.72, 0.32);
    tiltGrp.add(lightBar);
  }
  if (style === 'hyper' || style === 'proto') {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.72, 1.62), accentMat);
    fin.position.set(0, 1.44, -1.52);
    tiltGrp.add(fin);
  }
  if (style === 'proto') {
    for (const side of [-1, 1]) {
      const pod = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 3.6), accentMat);
      pod.position.set(side * 1.34, 0.56, -0.2);
      tiltGrp.add(pod);
    }
  }

  // Alerón trasero
  const wingY = isF1 ? 1.38 : style === 'rally' ? 1.68 : 1.72;
  const wingW = style === 'proto' ? 2.95 : 2.74;
  const wingBlade = new THREE.Mesh(new THREE.BoxGeometry(wingW, 0.11, 0.64), darkMat);
  wingBlade.position.set(0, wingY, -2.18);
  const endL = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.44, 0.72), accentMat);
  endL.position.set(-wingW / 2, wingY - 0.10, -2.18);
  const endR = endL.clone(); endR.position.x = wingW / 2;
  const strL = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.60, 0.22), darkMat);
  strL.position.set(-0.62, wingY - 0.35, -2.02);
  const strR = strL.clone(); strR.position.x = 0.62;
  tiltGrp.add(wingBlade, endL, endR, strL, strR);

  // Luces delanteras y traseras LED
  const headZ = isF1 ? 1.95 : 2.42;
  const hL = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.15, 0.12), ledWhtMat);
  hL.position.set(-0.74, 0.66, headZ);
  const hR = hL.clone(); hR.position.x = 0.74;
  tiltGrp.add(hL, hR);

  const tailL = new THREE.Mesh(new THREE.BoxGeometry((style === 'hyper' || style === 'proto') ? 1.95 : 0.66, 0.17, 0.12), ledRedMat);
  tailL.position.set((style === 'hyper' || style === 'proto') ? 0 : -0.74, 0.86, -2.36);
  tiltGrp.add(tailL);
  if (style !== 'hyper' && style !== 'proto') {
    const tailR = tailL.clone(); tailR.position.x = 0.74;
    tiltGrp.add(tailR);
  }

  // Escapes cromados + Llamas en doble cono (efecto shock-diamond de 3d flighter.txt)
  const flames = [];
  const flameMat = new THREE.MeshBasicMaterial({ color: 0x38BDF8, transparent: true, opacity: 0.92, depthWrite: false });
  const coreMat  = new THREE.MeshBasicMaterial({ color: 0xFFFBEB, transparent: true, opacity: 0.95, depthWrite: false });
  const pipeXs = (style === 'hyper' || style === 'proto' || isF1) ? [-0.36, 0.36] : [-0.72, 0.72];

  if (!isGhost) {
    for (const px of pipeXs) {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, 0.45, 10), chromeMat);
      pipe.rotation.x = Math.PI / 2;
      pipe.position.set(px, 0.46, -2.44);
      tiltGrp.add(pipe);

      const outer = new THREE.Mesh(new THREE.ConeGeometry(0.26, 2.0, 8), flameMat);
      outer.rotation.x = -Math.PI / 2;
      outer.position.set(px, 0.46, -3.45);
      const inner = new THREE.Mesh(new THREE.ConeGeometry(0.13, 1.35, 8), coreMat);
      inner.position.set(0, -0.25, 0);
      outer.add(inner);
      outer.visible = false;
      tiltGrp.add(outer);
      flames.push(outer);
    }
  }

  // 4 ruedas con giro + pivot delantero
  const wheels = [];
  const tireR = style === 'rally' ? 0.62 : 0.56;
  const tireW = isF1 ? 0.58 : 0.48;
  const tireGeo = new THREE.CylinderGeometry(tireR, tireR, tireW, 16); tireGeo.rotateZ(Math.PI / 2);
  const rimGeo  = new THREE.CylinderGeometry(tireR * 0.74, tireR * 0.74, tireW + 0.02, 14); rimGeo.rotateZ(Math.PI / 2);
  const wTrack = isF1 ? 1.48 : 1.34;
  const wPos = [
    [-wTrack, tireR, 1.46], [wTrack, tireR, 1.46],
    [-wTrack - 0.04, tireR, -1.42], [wTrack + 0.04, tireR, -1.42]
  ];
  wPos.forEach((p, idx) => {
    const pivot = new THREE.Group();
    pivot.position.set(p[0], p[1], p[2]);
    const spinMesh = new THREE.Group();
    const tm = new THREE.Mesh(tireGeo, tireMat);
    const rm = new THREE.Mesh(rimGeo, rimMat);
    spinMesh.add(tm, rm);
    pivot.add(spinMesh);
    grp.add(pivot);
    wheels.push({ pivot, spinMesh, isFront: idx < 2 });
  });

  // Sombra suave debajo del vehículo
  if (!isGhost) {
    const sh = new THREE.Mesh(
      new THREE.PlaneGeometry(3.4, 5.5),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.42, depthWrite: false })
    );
    sh.rotation.x = -Math.PI / 2;
    sh.position.y = 0.05;
    grp.add(sh);
  }

  let shieldMesh = null;
  if (isHero && !isGhost) {
    shieldMesh = new THREE.Mesh(
      new THREE.SphereGeometry(2.95, 14, 10),
      new THREE.MeshBasicMaterial({ color: 0xFFC700, wireframe: true, transparent: true, opacity: 0.45 })
    );
    shieldMesh.position.y = 1.05;
    shieldMesh.visible = false;
    grp.add(shieldMesh);
  }

  return { root: grp, tiltGrp, wheels, flames, flameMat, ledRedMat, shieldMesh };
}

/**
 * Emblema 3D hexagonal extruido de BLACK CENTER® (equivalente Three.js de 3D-Logo.scad.txt)
 * 100% marca Black Center (sin logos externos).
 */
export function createBlackCenterEmblem3D(radius = 1.6, depth = 0.36, { envMap = null } = {}) {
  const grp = new THREE.Group();

  const hex = new THREE.Shape();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const x = Math.cos(a) * radius, y = Math.sin(a) * radius;
    if (i === 0) hex.moveTo(x, y); else hex.lineTo(x, y);
  }
  hex.closePath();

  const hole = new THREE.Path();
  for (let i = 5; i >= 0; i--) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const x = Math.cos(a) * (radius * 0.78), y = Math.sin(a) * (radius * 0.78);
    if (i === 5) hole.moveTo(x, y); else hole.lineTo(x, y);
  }
  hole.closePath();
  hex.holes.push(hole);

  const goldMat = new THREE.MeshStandardMaterial({ color: 0xFFC700, roughness: 0.22, metalness: 0.88, envMap, envMapIntensity: 1.35 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x10141E, roughness: 0.35, metalness: 0.65, envMap });

  const frameGeo = new THREE.ExtrudeGeometry(hex, { depth, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.07, bevelSegments: 2 });
  frameGeo.center();
  grp.add(new THREE.Mesh(frameGeo, goldMat));

  // Disco hexagonal interno + barras diagonales racing
  const inner = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.79, radius * 0.79, depth * 0.72, 6), darkMat);
  inner.rotation.x = Math.PI / 2;
  grp.add(inner);

  const barA = new THREE.Mesh(new THREE.BoxGeometry(radius * 0.26, radius * 0.85, depth * 1.1), goldMat);
  barA.position.set(-radius * 0.22, 0, 0);
  barA.rotation.z = -0.18;
  const barB = new THREE.Mesh(new THREE.BoxGeometry(radius * 0.24, radius * 0.85, depth * 1.1), new THREE.MeshStandardMaterial({ color: 0xE5383B, roughness: 0.25, metalness: 0.6 }));
  barB.position.set(radius * 0.20, 0, 0);
  barB.rotation.z = -0.18;
  grp.add(barA, barB);

  return grp;
}

/** Trofeo 3D de Podio con pedestal escalonado + emblema BC® giratorio */
export function createBlackCenterTrophy3D(envMap = null) {
  const grp = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x141822, roughness: 0.4, metalness: 0.5, envMap });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xFFC700, roughness: 0.18, metalness: 0.9, envMap });

  const step1 = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.7, 0.55, 8), baseMat);
  step1.position.y = 0.275;
  const step2 = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.25, 0.45, 8), goldMat);
  step2.position.y = 0.775;
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 1.4, 12), goldMat);
  stem.position.y = 1.65;
  const emblem = createBlackCenterEmblem3D(1.35, 0.30, { envMap });
  emblem.position.y = 3.55;
  grp.add(step1, step2, stem, emblem);
  grp.userData.emblem = emblem;
  return grp;
}

/** Arco de meta estructural con Carteles LED Cinéticos BLACK CENTER® */
export function createStartGantry3D(roadHalfW, ledMainTex, ledAltTex, isNeon = false) {
  const grp = new THREE.Group();
  const trussMat = new THREE.MeshStandardMaterial({ color: isNeon ? 0x1F2937 : 0x2A3242, metalness: 0.75, roughness: 0.35 });
  const accentMat = new THREE.MeshBasicMaterial({ color: isNeon ? 0x00E5FF : 0xFFC700 });

  for (const side of [-1, 1]) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(1.8, 12.6, 2.2), trussMat);
    col.position.set(side * (roadHalfW + 1.6), 6.2, 0);
    col.castShadow = true;
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.45, 12.0, 2.3), accentMat);
    strip.position.set(side * (roadHalfW + 1.6) - side * 0.8, 6.2, 0);
    grp.add(col, strip);
  }

  const beamW = roadHalfW * 2 + 5.2;
  const beam = new THREE.Mesh(new THREE.BoxGeometry(beamW, 3.6, 2.5), trussMat);
  beam.position.set(0, 11.4, 0);
  beam.castShadow = true;
  grp.add(beam);

  const screenGeo = new THREE.PlaneGeometry(roadHalfW * 1.9, 3.2);
  const frontMat = new THREE.MeshBasicMaterial({ map: ledMainTex });
  const backMat  = new THREE.MeshBasicMaterial({ map: ledAltTex });
  const front = new THREE.Mesh(screenGeo, frontMat);
  front.position.set(0, 11.4, 1.32);
  const back = new THREE.Mesh(screenGeo, backMat);
  back.position.set(0, 11.4, -1.32);
  back.rotation.y = Math.PI;
  grp.add(front, back);

  return grp;
}

/** Valla publicitaria LED al costado de la pista */
export function createSponsorBillboard3D(ledTex, width = 12, height = 3.2) {
  const grp = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.5, metalness: 0.6 });
  const panel = new THREE.Mesh(new THREE.BoxGeometry(width + 0.6, height + 0.6, 0.5), frameMat);
  panel.position.y = height * 0.5 + 1.8;
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: ledTex }));
  scr.position.set(0, height * 0.5 + 1.8, 0.28);
  const scrBack = scr.clone(); scrBack.position.z = -0.28; scrBack.rotation.y = Math.PI;
  const legL = new THREE.Mesh(new THREE.BoxGeometry(0.45, 2.2, 0.45), frameMat);
  legL.position.set(-width * 0.35, 1.1, 0);
  const legR = legL.clone(); legR.position.x = width * 0.35;
  grp.add(panel, scr, scrBack, legL, legR);
  return grp;
}