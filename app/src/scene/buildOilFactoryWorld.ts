import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { STORES } from '../data/oilFactoryData';
import oilFactoryFullGlbUrl from '../assets/oil-factory-full-blender.glb?url';
import {
  createCityGridContextPBR,
  createClockFaceTexture,
  createContactAOTexture,
  createCorrugatedRoofPBR,
  createCourtyardStonePBR,
  createExpresswayDeckPBR,
  createFoliageCanopyTexture,
  createGrainSiloPBR,
  createIndustrialWindowTexture,
  createPhotorealAsphaltPBR,
  createRustTankPBR,
  createSignTexture,
  createSovietBrickPBR,
  createUrbanGroundPBR,
  createWeatheredConcretePBR,
  createWoodPlanksPBR,
  createZhengzhouIvyWallTexture,
} from './textures';

export interface SolidBoxObstacle {
  cx: number;
  cz: number;
  hw: number;
  hd: number;
}

export interface SolidCircleObstacle {
  cx: number;
  cz: number;
  r: number;
}

export interface BuiltWorldHandles {
  clickableMeshes: THREE.Object3D[];
  storeWindowMats: Record<string, THREE.MeshStandardMaterial>;
  storeHighlightRings: Record<string, THREE.Mesh>;
  storeQueueBars: Record<string, THREE.Mesh>;
  storeCongestionRings: Record<string, THREE.Mesh>;
  storeLabelAnchors: Record<string, THREE.Vector3>;
  nightGlowGroup: THREE.Group;
  chimneyBeaconMat: THREE.MeshBasicMaterial;
  chimneyUplights: THREE.PointLight[];
  chimneyWashMats: THREE.MeshBasicMaterial[];
  streetLampLights: THREE.PointLight[];
  redLanternMat: THREE.MeshStandardMaterial;
  neonSignMats: THREE.MeshStandardMaterial[];
  obstacleBoxes: SolidBoxObstacle[];
  obstacleCircles: SolidCircleObstacle[];
  updateTraffic: (dt: number) => void;
}

/** Helper to attach a black zig-zag exterior industrial steel staircase onto a building face */
function createExteriorStaircase(height: number, steelMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const flights = Math.max(2, Math.round(height / 3.2));
  const stepH = height / flights;
  for (let i = 0; i < flights; i++) {
    const y0 = i * stepH;
    const landing = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.14, 1.8), steelMat);
    landing.position.set(0, y0 + stepH, i % 2 === 0 ? 1.5 : -1.5);
    g.add(landing);

    const rail = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.85, 0.08), steelMat);
    rail.position.set(0, y0 + stepH + 0.45, i % 2 === 0 ? 2.35 : -2.35);
    g.add(rail);

    const runLen = Math.hypot(3.0, stepH);
    const ramp = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.14, runLen), steelMat);
    ramp.position.set(0, y0 + stepH * 0.5, 0);
    ramp.rotation.x = (i % 2 === 0 ? -1 : 1) * Math.atan2(stepH, 3.0);
    g.add(ramp);
  }
  // Vertical support posts
  for (const z of [-2.3, 2.3]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, height + 0.8, 0.14), steelMat);
    post.position.set(0.65, height / 2 + 0.3, z);
    g.add(post);
  }
  return g;
}

/**
 * Lush volumetric mature sycamore / plane tree (法桐老树) combining sculpted multi-lobe
 * leafy inner crown mass (eliminating flat cross-card edges from aerial views!) with
 * 18 intersecting alpha-cutout outer lacy leaf boughs and forked woody limbs.
 */
function createSycamoreTree(
  scale: number,
  seed: number,
  trunkMat: THREE.Material,
  curbMat: THREE.Material,
  leafBoughMat: THREE.Material,
  coreColorHex = '#2a4a27'
): THREE.Group {
  const g = new THREE.Group();

  // Square stone tree-pit curb + dark soil grate at base
  const curb = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.22, 1.5), curbMat);
  curb.position.y = 0.11;
  curb.receiveShadow = true;
  g.add(curb);
  const soil = new THREE.Mesh(
    new THREE.BoxGeometry(1.18, 0.24, 1.18),
    new THREE.MeshStandardMaterial({ color: '#292018', roughness: 0.98 })
  );
  soil.position.y = 0.12;
  g.add(soil);

  // Tapered slightly organic leaning main trunk
  const trunkH = 3.25 * scale;
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.19 * scale, 0.36 * scale, trunkH, 8),
    trunkMat
  );
  trunk.position.y = trunkH / 2;
  trunk.rotation.z = Math.sin(seed * 2.1) * 0.05;
  trunk.rotation.x = Math.cos(seed * 1.7) * 0.04;
  trunk.castShadow = true;
  g.add(trunk);

  // 5 forked main limbs reaching up into broad canopy
  for (let b = 0; b < 5; b++) {
    const a = (b / 5) * Math.PI * 2 + seed * 0.7;
    const limb = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08 * scale, 0.15 * scale, 2.0 * scale, 6),
      trunkMat
    );
    limb.position.set(Math.cos(a) * 0.55 * scale, trunkH + 0.62 * scale, Math.sin(a) * 0.55 * scale);
    limb.rotation.z = -Math.cos(a) * 0.58;
    limb.rotation.x = Math.sin(a) * 0.58;
    limb.castShadow = true;
    g.add(limb);
  }

  // Sculpted volumetric inner leafy shadow core tucked cleanly INSIDE outer lacy leaf clusters (zero smooth sphere peeking!)
  const coreMat = new THREE.MeshStandardMaterial({
    color: coreColorHex,
    roughness: 0.96,
    metalness: 0.0,
    flatShading: true,
  });
  const lobeGeo = new THREE.DodecahedronGeometry(0.68, 0);
  const lobes: [number, number, number, number, number, number][] = [
    [0, trunkH + 1.95 * scale, 0, 1.35, 1.0, 1.35],
    [0.82 * scale, trunkH + 1.55 * scale, 0.45 * scale, 0.95, 0.78, 0.95],
    [-0.82 * scale, trunkH + 1.6 * scale, 0.35 * scale, 0.96, 0.80, 0.92],
    [0.35 * scale, trunkH + 1.65 * scale, -0.82 * scale, 0.92, 0.76, 0.96],
    [-0.45 * scale, trunkH + 1.6 * scale, -0.75 * scale, 0.90, 0.74, 0.92],
  ];
  lobes.forEach(([lx, ly, lz, sx, sy, sz], idx) => {
    const lobe = new THREE.Mesh(lobeGeo, coreMat);
    const jitter = 0.92 + ((seed * 7 + idx * 13) % 10) * 0.018;
    lobe.position.set(lx, ly, lz);
    lobe.scale.set(sx * scale * jitter, sy * scale * jitter, sz * scale * jitter);
    lobe.rotation.set(seed + idx, seed * 0.7 + idx * 1.1, idx * 0.5);
    lobe.castShadow = true;
    lobe.receiveShadow = true;
    g.add(lobe);
  });

  // 16 outer alpha-cutout lacy leaf-cluster bough cards softening the crown silhouette
  const boughGeo = new THREE.PlaneGeometry(3.4 * scale, 3.0 * scale);
  const boughOffsets: [number, number, number, number, number, number][] = [
    [0, trunkH + 2.2 * scale, 0, 0.35, 0.2, 0.1],
    [0, trunkH + 2.2 * scale, 0, -0.35, 1.25, -0.1],
    [0, trunkH + 2.55 * scale, 0, 1.32, 0.6, 0.2],
    [1.15 * scale, trunkH + 1.55 * scale, 0.65 * scale, 0.48, 0.8, -0.25],
    [1.15 * scale, trunkH + 1.55 * scale, 0.65 * scale, -0.42, 2.1, 0.2],
    [-1.15 * scale, trunkH + 1.6 * scale, 0.6 * scale, 0.5, -0.7, 0.22],
    [-1.15 * scale, trunkH + 1.6 * scale, 0.6 * scale, -0.45, 0.9, -0.2],
    [0.6 * scale, trunkH + 1.65 * scale, -1.15 * scale, -0.52, 1.5, 0.18],
    [0.6 * scale, trunkH + 1.65 * scale, -1.15 * scale, 0.42, 2.8, -0.2],
    [-0.75 * scale, trunkH + 1.7 * scale, -0.95 * scale, 0.46, 0.3, -0.28],
    [-0.75 * scale, trunkH + 1.7 * scale, -0.95 * scale, -0.38, 1.9, 0.25],
    [0.35 * scale, trunkH + 2.8 * scale, 0.25 * scale, 1.35, 1.4, 0],
    [-0.35 * scale, trunkH + 2.7 * scale, -0.25 * scale, 1.28, 2.7, 0],
    [0, trunkH + 1.25 * scale, 0, 1.42, 0.4, 0],
    [1.35 * scale, trunkH + 2.1 * scale, -0.2 * scale, 0.85, 0.4, 0.2],
    [-1.35 * scale, trunkH + 2.1 * scale, 0.2 * scale, 0.85, 2.2, -0.2],
  ];

  boughOffsets.forEach(([px, py, pz, rx, ry, rz], idx) => {
    const card = new THREE.Mesh(boughGeo, leafBoughMat);
    card.position.set(px, py, pz);
    card.rotation.set(rx, ry + seed * 0.6 + idx * 0.15, rz);
    card.castShadow = true;
    card.receiveShadow = true;
    g.add(card);
  });

  return g;
}

/** Helper for outdoor café umbrella + table */
function createPatioUmbrella(colorHex: string, woodMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.3, 6), woodMat);
  pole.position.y = 1.15;
  g.add(pole);
  const table = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.08, 10), woodMat);
  table.position.y = 0.75;
  g.add(table);
  const canopy = new THREE.Mesh(
    new THREE.ConeGeometry(1.35, 0.55, 8),
    new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.85 })
  );
  canopy.position.y = 2.25;
  canopy.castShadow = true;
  g.add(canopy);
  return g;
}

/** Helper for a pitched gable roof prism spanning along Z */
function createGableRoof(
  width: number,
  ridgeHeight: number,
  length: number,
  mat: THREE.Material
): THREE.Mesh {
  const shape = new THREE.Shape();
  shape.moveTo(-width / 2, 0);
  shape.lineTo(0, ridgeHeight);
  shape.lineTo(width / 2, 0);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: length,
    bevelEnabled: false,
  });
  geo.translate(0, 0, -length / 2);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function buildOilFactoryWorld(scene: THREE.Scene): BuiltWorldHandles {
  const clickableMeshes: THREE.Object3D[] = [];
  const storeWindowMats: Record<string, THREE.MeshStandardMaterial> = {};
  const storeHighlightRings: Record<string, THREE.Mesh> = {};
  const storeQueueBars: Record<string, THREE.Mesh> = {};
  const storeCongestionRings: Record<string, THREE.Mesh> = {};
  const storeLabelAnchors: Record<string, THREE.Vector3> = {};
  const nightGlowGroup = new THREE.Group();
  const chimneyUplights: THREE.PointLight[] = [];
  const chimneyWashMats: THREE.MeshBasicMaterial[] = [];
  const streetLampLights: THREE.PointLight[] = [];
  const neonSignMats: THREE.MeshStandardMaterial[] = [];
  const obstacleBoxes: SolidBoxObstacle[] = [];
  const obstacleCircles: SolidCircleObstacle[] = [];

  scene.add(nightGlowGroup);

  // ==================== SHARED PBR MATERIALS ====================
  const groundPBR = createUrbanGroundPBR();
  const brickClassic = createSovietBrickPBR({ baseHex: '#9d4330', wainscot: true, ivy: false, repeatX: 2, repeatY: 1 });
  const brickIvy = createSovietBrickPBR({ baseHex: '#96402e', wainscot: true, ivy: true, repeatX: 2, repeatY: 1 });
  const brickTall = createSovietBrickPBR({ baseHex: '#8d3a2c', wainscot: true, ivy: true, repeatX: 2, repeatY: 2 });
  const brickChimney = createSovietBrickPBR({ baseHex: '#9e4431', wainscot: false, ivy: false, stuccoPatches: false, repeatX: 3, repeatY: 5 });

  const roofGreyPBR = createCorrugatedRoofPBR('#4c5563', '#2e3540', 6, 8);
  const roofTerraPBR = createCorrugatedRoofPBR('#c75233', '#8c311c', 4, 4);
  const roofSkyBluePBR = createCorrugatedRoofPBR('#7fb7df', '#4d87b3', 6, 5);

  const winRectTex = createIndustrialWindowTexture(false, '#ffd479');
  const winArchTex = createIndustrialWindowTexture(true, '#ffc864');
  const woodPlanksPBR = createWoodPlanksPBR(3, 3);
  const concreteGreyPBR = createWeatheredConcretePBR('#9aa1aa', 2, 2);
  const concreteWhitePBR = createWeatheredConcretePBR('#dfe3e8', 2, 2);
  const foliageDeepTex = createFoliageCanopyTexture('deep');
  const foliageOliveTex = createFoliageCanopyTexture('olive');
  const foliageGoldenTex = createFoliageCanopyTexture('golden');
  const asphaltPBR = createPhotorealAsphaltPBR(2, 16);
  const courtyardPBR = createCourtyardStonePBR(16, 18);
  const contactAOTex = createContactAOTexture();

  const matContactAO = new THREE.MeshBasicMaterial({
    map: contactAOTex,
    transparent: true,
    opacity: 0.68,
    depthWrite: false,
  });
  const makeLeafMat = (tex: THREE.CanvasTexture) =>
    new THREE.MeshStandardMaterial({
      map: tex,
      alphaTest: 0.36,
      side: THREE.DoubleSide,
      roughness: 0.84,
      metalness: 0.02,
    });
  const matLeafBough = makeLeafMat(foliageOliveTex);
  const matLeafVariants = [
    makeLeafMat(foliageDeepTex),
    matLeafBough,
    makeLeafMat(foliageGoldenTex),
  ];

  const cityGridPBR = createCityGridContextPBR();
  const matGround = new THREE.MeshStandardMaterial({
    map: cityGridPBR.map,
    bumpMap: cityGridPBR.bumpMap,
    bumpScale: 0.14,
    roughness: 0.90,
    metalness: 0.04,
  });
  const matAsphaltRoad = new THREE.MeshStandardMaterial({
    map: asphaltPBR.map,
    bumpMap: asphaltPBR.bumpMap,
    bumpScale: 0.16,
    roughnessMap: asphaltPBR.roughnessMap,
    roughness: 0.86,
    metalness: 0.06,
    envMapIntensity: 0.85,
  });
  const matBrickWalk = new THREE.MeshStandardMaterial({
    map: brickClassic.map,
    color: '#c98e7b',
    bumpMap: brickClassic.bumpMap,
    bumpScale: 0.08,
    roughness: 0.86,
  });
  const matTimberDeck = new THREE.MeshStandardMaterial({
    map: woodPlanksPBR.map,
    bumpMap: woodPlanksPBR.bumpMap,
    bumpScale: 0.14,
    roughness: 0.85,
    metalness: 0.04,
  });
  const matBrickClassic = new THREE.MeshStandardMaterial({
    map: brickClassic.map,
    bumpMap: brickClassic.bumpMap,
    bumpScale: 0.16,
    roughness: 0.86,
    metalness: 0.04,
  });
  const matBrickIvy = new THREE.MeshStandardMaterial({
    map: brickIvy.map,
    bumpMap: brickIvy.bumpMap,
    bumpScale: 0.18,
    roughness: 0.85,
    metalness: 0.04,
  });
  const matBrickTall = new THREE.MeshStandardMaterial({
    map: brickTall.map,
    bumpMap: brickTall.bumpMap,
    bumpScale: 0.16,
    roughness: 0.85,
  });
  const matBrickChimney = new THREE.MeshStandardMaterial({
    map: brickChimney.map,
    bumpMap: brickChimney.bumpMap,
    bumpScale: 0.18,
    roughness: 0.84,
  });
  const matWhiteStucco = new THREE.MeshStandardMaterial({
    map: concreteWhitePBR.map,
    bumpMap: concreteWhitePBR.bumpMap,
    bumpScale: 0.1,
    roughness: 0.8,
  });
  const matRawConcrete = new THREE.MeshStandardMaterial({
    map: concreteGreyPBR.map,
    bumpMap: concreteGreyPBR.bumpMap,
    bumpScale: 0.14,
    roughness: 0.86,
  });
  const matRoofGrey = new THREE.MeshStandardMaterial({
    map: roofGreyPBR.map,
    bumpMap: roofGreyPBR.bumpMap,
    bumpScale: 0.15,
    roughness: 0.62,
    metalness: 0.35,
  });
  const matRoofTerra = new THREE.MeshStandardMaterial({
    map: roofTerraPBR.map,
    bumpMap: roofTerraPBR.bumpMap,
    bumpScale: 0.18,
    roughness: 0.68,
    metalness: 0.12,
  });
  const matRoofSkyBlue = new THREE.MeshStandardMaterial({
    map: roofSkyBluePBR.map,
    bumpMap: roofSkyBluePBR.bumpMap,
    bumpScale: 0.2,
    roughness: 0.34,
    metalness: 0.62,
  });
  const matBlackSteel = new THREE.MeshStandardMaterial({
    color: '#1f242c',
    roughness: 0.42,
    metalness: 0.78,
  });
  const matRustSteel = new THREE.MeshStandardMaterial({
    color: '#7c3f26',
    bumpMap: groundPBR.bumpMap,
    bumpScale: 0.12,
    roughness: 0.62,
    metalness: 0.58,
  });
  const matOrangeSteel = new THREE.MeshStandardMaterial({
    color: '#ea580c',
    roughness: 0.4,
    metalness: 0.55,
  });
  const matGoldCrown = new THREE.MeshStandardMaterial({
    color: '#eab308',
    roughness: 0.28,
    metalness: 0.85,
  });
  const matRedTent = new THREE.MeshStandardMaterial({
    color: '#c81e1e',
    roughness: 0.75,
    metalness: 0.05,
  });
  const matTrunk = new THREE.MeshStandardMaterial({ color: '#4c382a', roughness: 0.94 });
  const matFoliageA = new THREE.MeshStandardMaterial({ color: '#396b3d', roughness: 0.88 });
  const matFoliageB = new THREE.MeshStandardMaterial({ color: '#4d7f46', roughness: 0.86 });

  const redLanternMat = new THREE.MeshStandardMaterial({
    color: '#ef4444',
    emissive: new THREE.Color('#ff2e17'),
    emissiveIntensity: 0.8,
    roughness: 0.4,
  });

  // ==================== GROUND, ROADS, GRANITE CURBS & 1:1 URBAN CONTEXT ====================
  // High-anisotropy realistic textures for roads & plazas
  for (const t of [groundPBR.map, groundPBR.bumpMap, brickClassic.map, brickClassic.bumpMap]) {
    if (t) t.anisotropy = 16;
  }

  const worldGround = new THREE.Mesh(new THREE.PlaneGeometry(420, 420), matGround);
  worldGround.rotation.x = -Math.PI / 2;
  worldGround.receiveShadow = true;
  scene.add(worldGround);

  // Main Park Paved Compound Base (92m x 102m) — weathered bluestone & concrete courtyard pavers with roughnessMap
  const parkPad = new THREE.Mesh(
    new THREE.BoxGeometry(92, 0.16, 102),
    new THREE.MeshStandardMaterial({
      map: courtyardPBR.map,
      bumpMap: courtyardPBR.bumpMap,
      bumpScale: 0.15,
      roughnessMap: courtyardPBR.roughnessMap,
      roughness: 0.88,
      metalness: 0.05,
    })
  );
  parkPad.position.set(0, 0.01, 2);
  parkPad.receiveShadow = true;
  scene.add(parkPad);

  // Subtle cast-iron municipal manhole covers & storm grates along East Main Boulevard
  const matManhole = new THREE.MeshStandardMaterial({ color: '#2b2f36', roughness: 0.55, metalness: 0.72 });
  for (const mz of [-24, -6, 10, 26, 39]) {
    const mh = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.03, 14), matManhole);
    mh.position.set(11.4, 0.12, mz);
    mh.receiveShadow = true;
    scene.add(mh);
  }

  // Primary East Main Tree-Lined Avenue (NNW-SSE spine from South Gate past Silos & Dome to Chimney)
  const eastAve = new THREE.Mesh(new THREE.PlaneGeometry(9.5, 100), matAsphaltRoad);
  eastAve.rotation.x = -Math.PI / 2;
  eastAve.position.set(13.5, 0.11, 2);
  eastAve.receiveShadow = true;
  scene.add(eastAve);

  // Terracotta brick pedestrian promenades flanking the East Main Avenue & Central Plaza
  for (const px of [8.2, 18.8]) {
    const walk = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 92), matBrickWalk);
    walk.rotation.x = -Math.PI / 2;
    walk.position.set(px, 0.12, 2);
    walk.receiveShadow = true;
    scene.add(walk);
  }

  // 3D Raised Granite Sidewalk Curbs along Main Boulevard & West Alley
  const matGraniteCurb = new THREE.MeshStandardMaterial({ color: '#9ca3af', roughness: 0.82, metalness: 0.05 });
  for (const cx of [8.95, 18.05]) {
    const curb = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 92), matGraniteCurb);
    curb.position.set(cx, 0.14, 2);
    curb.receiveShadow = true;
    curb.castShadow = true;
    scene.add(curb);
  }
  for (const cx of [-28.55, -21.45]) {
    const curb = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.15, 66), matGraniteCurb);
    curb.position.set(cx, 0.13, 4);
    curb.receiveShadow = true;
    scene.add(curb);
  }

  // Subtle Weathered Pedestrian Crosswalk Stripes & Road Markings
  const matRoadPaint = new THREE.MeshStandardMaterial({ color: '#d6d3cd', roughness: 0.85, metalness: 0.02 });
  for (const cz of [43.5, 14.5, -15.0]) {
    for (let sx = 9.8; sx <= 17.2; sx += 1.05) {
      const stripe = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 2.5), matRoadPaint);
      stripe.rotation.x = -Math.PI / 2;
      stripe.position.set(sx, 0.128, cz);
      stripe.receiveShadow = true;
      scene.add(stripe);
    }
  }
  // Dashed lane divider along East Main Boulevard
  for (let dz = -34; dz <= 40; dz += 5.5) {
    const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 2.2), matRoadPaint);
    dash.rotation.x = -Math.PI / 2;
    dash.position.set(13.5, 0.126, dz);
    scene.add(dash);
  }

  // Weathered Red-Brick East Park Compound Perimeter Wall separating park from residential apartments
  const eastBoundaryWall = new THREE.Mesh(new THREE.BoxGeometry(0.45, 2.6, 96), matBrickClassic);
  eastBoundaryWall.position.set(44.2, 1.3, 2);
  eastBoundaryWall.castShadow = true;
  eastBoundaryWall.receiveShadow = true;
  scene.add(eastBoundaryWall);
  const eastBoundaryCap = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.18, 96.4), matGraniteCurb);
  eastBoundaryCap.position.set(44.2, 2.68, 2);
  scene.add(eastBoundaryCap);

  // Internal E-W Cross Lane (z = -15), South Promenade (z = 34) & Western Alleys (x = -25)
  const roadRects: [number, number, number, number][] = [
    [-6, -15, 48, 6.4], // Clean E-W Cross Lane
    [-25, 4, 6.8, 66], // Clean Western Coffee & Long Hall Alley
    [-6, 34, 46, 7.2], // Clean South Gate & ZZ Wall Promenade
    [4, 6, 22, 14], // Central Soap Tanks Plaza
    [5, -34, 28, 12], // North Chimney & Zhuque Night Market Plaza
  ];
  for (const [rx, rz, rw, rd] of roadRects) {
    const r = new THREE.Mesh(new THREE.PlaneGeometry(rw, rd), matAsphaltRoad);
    r.rotation.x = -Math.PI / 2;
    r.position.set(rx, 0.105, rz);
    r.receiveShadow = true;
    scene.add(r);
  }

  // ---------- West Boundary: Diagonal Jingguang Railway (京广铁路) + Sleepers + Curved Spur ----------
  const railMat = new THREE.MeshStandardMaterial({ color: '#9aa4b2', metalness: 0.86, roughness: 0.34 });
  const ballastMat = new THREE.MeshStandardMaterial({
    map: groundPBR.map,
    color: '#635c55',
    bumpMap: groundPBR.bumpMap,
    bumpScale: 0.22,
    roughness: 0.96,
  });
  const sleeperMat = new THREE.MeshStandardMaterial({ color: '#3b261b', roughness: 0.94 });

  const jingguangGroup = new THREE.Group();
  jingguangGroup.position.set(-54, 0, 0);
  jingguangGroup.rotation.y = 0.16; // Authentic NNW–SSE railway angle!
  const ballast = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.28, 220), ballastMat);
  ballast.position.y = 0.14;
  ballast.receiveShadow = true;
  jingguangGroup.add(ballast);
  // Concrete drainage border curbs along railway corridor
  for (const bx of [-5.8, 5.8]) {
    const rb = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.45, 220), matRawConcrete);
    rb.position.set(bx, 0.22, 0);
    jingguangGroup.add(rb);
  }
  for (const trackX of [-3.4, -1.2, 1.2, 3.4]) {
    for (const off of [-0.45, 0.45]) {
      const r = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, 220), railMat);
      r.position.set(trackX + off, 0.34, 0);
      jingguangGroup.add(r);
    }
  }
  // Instanced weathered timber railway sleepers across all 4 main Jingguang tracks
  const sleeperGeo = new THREE.BoxGeometry(1.65, 0.08, 0.24);
  const sleepersPerTrack = 110;
  const mainSleepers = new THREE.InstancedMesh(sleeperGeo, sleeperMat, 4 * sleepersPerTrack);
  const sDummy = new THREE.Object3D();
  let sIdx = 0;
  for (const trackX of [-3.4, -1.2, 1.2, 3.4]) {
    for (let i = 0; i < sleepersPerTrack; i++) {
      sDummy.position.set(trackX, 0.28, -108 + i * 2.0);
      sDummy.updateMatrix();
      mainSleepers.setMatrixAt(sIdx++, sDummy.matrix);
    }
  }
  mainSleepers.receiveShadow = true;
  jingguangGroup.add(mainSleepers);
  // Realistic 6-Lane Elevated Jingguang Expressway Viaduct (京广快速路) with Jersey barriers, noise wall, cobra lamps & LIVE FLOWING TRAFFIC!
  const expresswayPBR = createExpresswayDeckPBR();
  const viaductBoxMat = new THREE.MeshStandardMaterial({ color: '#6b727d', roughness: 0.86, metalness: 0.05 });
  const viaductRoadMat = new THREE.MeshStandardMaterial({
    map: expresswayPBR.map,
    bumpMap: expresswayPBR.bumpMap,
    bumpScale: 0.14,
    roughness: 0.82,
    metalness: 0.08,
  });
  // Underside concrete box girder
  const viaductGirder = new THREE.Mesh(new THREE.BoxGeometry(15.2, 1.35, 250), viaductBoxMat);
  viaductGirder.position.set(-16, 11.4, 0);
  viaductGirder.castShadow = true;
  viaductGirder.receiveShadow = true;
  jingguangGroup.add(viaductGirder);
  // 6-lane marked asphalt highway surface sitting flush on top of deck
  const viaductSurface = new THREE.Mesh(new THREE.PlaneGeometry(14.8, 250), viaductRoadMat);
  viaductSurface.rotation.x = -Math.PI / 2;
  viaductSurface.position.set(-16, 12.10, 0);
  viaductSurface.receiveShadow = true;
  jingguangGroup.add(viaductSurface);
  // Concrete Jersey crash barriers along both edges + center median
  for (const bx of [-23.4, -8.6]) {
    const barrier = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.92, 250), matRawConcrete);
    barrier.position.set(bx, 12.54, 0);
    barrier.castShadow = true;
    jingguangGroup.add(barrier);
  }
  const medianBarrier = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.72, 250), matRawConcrete);
  medianBarrier.position.set(-16, 12.44, 0);
  jingguangGroup.add(medianBarrier);
  // Park-facing East translucent green-tinted acoustic highway noise barrier + vertical steel posts!
  const noisePanelMat = new THREE.MeshStandardMaterial({
    color: '#6e9a8d',
    roughness: 0.25,
    metalness: 0.18,
    transparent: true,
    opacity: 0.42,
  });
  const noiseWall = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.2, 246), noisePanelMat);
  noiseWall.position.set(-8.55, 14.05, 0);
  jingguangGroup.add(noiseWall);
  for (let nz = -120; nz <= 120; nz += 6) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.35, 0.14), matBlackSteel);
    post.position.set(-8.55, 14.08, nz);
    jingguangGroup.add(post);
  }
  // Tapered architectural concrete Y-cap bridge piers + dual-arm cobra-head highway streetlamps
  const hwyLampMat = new THREE.MeshBasicMaterial({ color: '#ffdf9e' });
  for (let z = -108; z <= 108; z += 24) {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(2.2, 10.6, 2.0), matRawConcrete);
    pier.position.set(-16, 5.3, z);
    pier.castShadow = true;
    jingguangGroup.add(pier);
    const capBeam = new THREE.Mesh(new THREE.BoxGeometry(10.8, 1.0, 2.2), viaductBoxMat);
    capBeam.position.set(-16, 10.6, z);
    jingguangGroup.add(capBeam);

    // Dual-arm highway streetlight rising from median
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.13, 6.2, 6), matBlackSteel);
    pole.position.set(-16, 15.6, z);
    jingguangGroup.add(pole);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.10, 0.10), matBlackSteel);
    arm.position.set(-16, 18.6, z);
    jingguangGroup.add(arm);
    for (const lx of [-18.0, -14.0]) {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.12, 0.25), hwyLampMat);
      lamp.position.set(lx, 18.5, z);
      jingguangGroup.add(lamp);
    }
  }

  // Animated Flowing Expressway Traffic (28 vehicles gliding along 6 lanes with white headlights & red taillights!)
  const HWY_CAR_COUNT = 28;
  const hwyBodyGeo = new THREE.BoxGeometry(1.85, 1.15, 4.35);
  const hwyBodyMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.30, metalness: 0.45 });
  const hwyBodies = new THREE.InstancedMesh(hwyBodyGeo, hwyBodyMat, HWY_CAR_COUNT);
  hwyBodies.castShadow = true;
  jingguangGroup.add(hwyBodies);

  const hwyHeadMat = new THREE.MeshBasicMaterial({ color: '#fff7d6' });
  const hwyTailMat = new THREE.MeshBasicMaterial({ color: '#ff3026' });
  const hwyLightGeo = new THREE.BoxGeometry(1.52, 0.22, 0.14);
  const hwyHeads = new THREE.InstancedMesh(hwyLightGeo, hwyHeadMat, HWY_CAR_COUNT);
  const hwyTails = new THREE.InstancedMesh(hwyLightGeo, hwyTailMat, HWY_CAR_COUNT);
  jingguangGroup.add(hwyHeads);
  jingguangGroup.add(hwyTails);

  const hwyPalette = ['#d8dde3', '#2d333b', '#8d96a0', '#414c5c', '#c8b8a4', '#9e3b2e', '#262b33'];
  const hwyLanes = [-21.4, -19.2, -17.3, -14.7, -12.8, -10.6];
  const hwyCars = Array.from({ length: HWY_CAR_COUNT }, (_, i) => {
    const laneIdx = i % 6;
    const dir = laneIdx < 3 ? 1 : -1;
    const speed = 17 + (i % 5) * 3.2;
    const z = -115 + ((i * 39) % 230);
    hwyBodies.setColorAt(i, new THREE.Color(hwyPalette[i % hwyPalette.length]));
    return { x: hwyLanes[laneIdx], z, dir, speed };
  });
  if (hwyBodies.instanceColor) hwyBodies.instanceColor.needsUpdate = true;

  const hwyDummy = new THREE.Object3D();
  const updateTraffic = (dt: number) => {
    for (let i = 0; i < HWY_CAR_COUNT; i++) {
      const car = hwyCars[i];
      car.z += car.dir * car.speed * dt;
      if (car.z > 120) car.z = -120;
      if (car.z < -120) car.z = 120;

      hwyDummy.position.set(car.x, 12.75, car.z);
      hwyDummy.rotation.set(0, 0, 0);
      hwyDummy.updateMatrix();
      hwyBodies.setMatrixAt(i, hwyDummy.matrix);

      hwyDummy.position.set(car.x, 12.62, car.z + car.dir * 2.20);
      hwyDummy.updateMatrix();
      hwyHeads.setMatrixAt(i, hwyDummy.matrix);

      hwyDummy.position.set(car.x, 12.62, car.z - car.dir * 2.20);
      hwyDummy.updateMatrix();
      hwyTails.setMatrixAt(i, hwyDummy.matrix);
    }
    hwyBodies.instanceMatrix.needsUpdate = true;
    hwyHeads.instanceMatrix.needsUpdate = true;
    hwyTails.instanceMatrix.needsUpdate = true;
  };
  updateTraffic(0);
  scene.add(jingguangGroup);

  // Curved Former Rail Spur branching cleanly off West Jingguang Railway, skirting SOUTH of S12 & S01,
  // and ending cleanly at a red-and-white steel railway buffer stop well west of the South Gate!
  const spurCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-49.2, 0.16, 34.5),
    new THREE.Vector3(-42.5, 0.16, 41.2),
    new THREE.Vector3(-31.0, 0.16, 45.2),
    new THREE.Vector3(-16.0, 0.16, 47.2),
    new THREE.Vector3(-2.5, 0.16, 48.0),
  ]);
  for (const side of [-0.65, 0.65]) {
    const pts = spurCurve.getPoints(40).map((p, i, arr) => {
      const next = arr[Math.min(i + 1, arr.length - 1)];
      const tang = next.clone().sub(p).normalize();
      const perp = new THREE.Vector3(-tang.z, 0, tang.x);
      return p.clone().addScaledVector(perp, side);
    });
    const railTube = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 44, 0.08, 6, false),
      railMat
    );
    scene.add(railTube);
  }
  for (let i = 0; i <= 44; i++) {
    const u = i / 44;
    const pt = spurCurve.getPointAt(u);
    const tang = spurCurve.getTangentAt(u);
    const sl = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.08, 0.3), sleeperMat);
    sl.position.set(pt.x, 0.12, pt.z);
    sl.rotation.y = Math.atan2(tang.x, tang.z);
    scene.add(sl);
  }
  // Vintage red-and-white industrial steel railway buffer stop (车挡) terminating the spur cleanly before South Gate!
  const bufferGrp = new THREE.Group();
  bufferGrp.position.set(-2.4, 0.16, 48.0);
  bufferGrp.rotation.y = -0.06;
  const bufBeam = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.34, 1.85),
    new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.55, metalness: 0.35 })
  );
  bufBeam.position.set(0, 0.92, 0);
  bufBeam.castShadow = true;
  bufferGrp.add(bufBeam);
  for (const bz of [-0.65, 0.65]) {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.14, 0.14), matBlackSteel);
    strut.position.set(-0.35, 0.48, bz);
    strut.rotation.z = 0.78;
    bufferGrp.add(strut);
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.0, 0.14), matBlackSteel);
    post.position.set(0.05, 0.5, bz);
    bufferGrp.add(post);
  }
  scene.add(bufferGrp);

  // ---------- Surrounding Realistic 1980s-90s Zhengzhou Residential Dormitories (East) & City Skyline ----------
  const createApartmentFacadeTex = (wallHex: string, accentHex: string, seed: number) => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext('2d')!;
    const e = document.createElement('canvas');
    e.width = 512;
    e.height = 512;
    const ectx = e.getContext('2d')!;
    ectx.fillStyle = '#000000';
    ectx.fillRect(0, 0, 512, 512);

    ctx.fillStyle = wallHex;
    ctx.fillRect(0, 0, 512, 512);
    // Subtle plaster weathering & vertical rain streaks
    let rng = seed * 9301 + 49297;
    const rand = () => {
      rng = (rng * 16807) % 2147483647;
      return rng / 2147483647;
    };
    for (let i = 0; i < 240; i++) {
      const rx = rand() * 512;
      const ry = rand() * 512;
      ctx.fillStyle = rand() > 0.5 ? 'rgba(0,0,0,0.045)' : 'rgba(255,250,242,0.04)';
      ctx.fillRect(rx, ry, 8 + rand() * 34, 4 + rand() * 28);
    }
    // Horizontal floor slab ledge bands + 5 floors x 6 apartment bays
    const floors = 5;
    const bays = 6;
    const fh = 512 / floors;
    const bw = 512 / bays;
    for (let f = 0; f < floors; f++) {
      const fy = f * fh;
      ctx.fillStyle = accentHex;
      ctx.fillRect(0, fy, 512, 7);
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(0, fy + 7, 512, 4);
      for (let b = 0; b < bays; b++) {
        const bx = b * bw + 12;
        const by = fy + 22;
        const ww = bw - 24;
        const wh = fh - 34;
        // Recessed balcony/window frame shadow
        ctx.fillStyle = '#252d38';
        ctx.fillRect(bx - 3, by - 3, ww + 6, wh + 6);
        // Dark reflective apartment glass
        const lit = rand() > 0.56;
        ctx.fillStyle = lit ? '#2d3b4c' : '#1b2430';
        ctx.fillRect(bx, by, ww, wh);
        // Window mullion bars + balcony rail on alternate bays
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 2;
        ctx.strokeRect(bx, by, ww, wh);
        ctx.beginPath();
        ctx.moveTo(bx + ww * 0.5, by);
        ctx.lineTo(bx + ww * 0.5, by + wh);
        ctx.stroke();
        if (b % 2 === 1) {
          ctx.fillStyle = accentHex;
          ctx.fillRect(bx - 3, by + wh * 0.58, ww + 6, wh * 0.42);
        }
        // Small AC outdoor unit box tucked beside window
        if (rand() > 0.35) {
          ctx.fillStyle = '#cfd6de';
          ctx.fillRect(bx + ww + 2, by + wh * 0.45, 9, 12);
        }
        // Warm interior apartment light at dusk/night!
        if (lit) {
          ectx.fillStyle = rand() > 0.4 ? '#ffbe66' : '#ffe2a8';
          ectx.fillRect(bx + 2, by + 2, ww - 4, (b % 2 === 1 ? wh * 0.54 : wh - 4));
        }
      }
    }
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.ClampToEdgeWrapping;
    map.anisotropy = 16;
    const emissiveMap = new THREE.CanvasTexture(e);
    emissiveMap.colorSpace = THREE.SRGBColorSpace;
    emissiveMap.wrapS = THREE.RepeatWrapping;
    emissiveMap.wrapT = THREE.ClampToEdgeWrapping;
    emissiveMap.anisotropy = 16;
    return { map, emissiveMap };
  };

  const aptTexA = createApartmentFacadeTex('#98948c', '#747068', 11);
  const aptTexB = createApartmentFacadeTex('#9c7d6e', '#72584c', 23);
  const aptTexC = createApartmentFacadeTex('#b2a38a', '#867862', 37);
  const aptTexD = createApartmentFacadeTex('#845044', '#633930', 53);
  const makeAptMat = (tex: { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture }) => {
    const m = new THREE.MeshStandardMaterial({
      map: tex.map,
      emissiveMap: tex.emissiveMap,
      emissive: new THREE.Color('#ffaa44'),
      emissiveIntensity: 0.08,
      roughness: 0.85,
      metalness: 0.05,
    });
    neonSignMats.push(m);
    return m;
  };
  const aptMats = [makeAptMat(aptTexA), makeAptMat(aptTexB), makeAptMat(aptTexC), makeAptMat(aptTexD)];

  const contextRoofDark = new THREE.MeshStandardMaterial({ color: '#3b414a', roughness: 0.90, metalness: 0.05 });
  const contextParapetMat = new THREE.MeshStandardMaterial({ color: '#8a867e', roughness: 0.88 });
  const contextGalvMat = new THREE.MeshStandardMaterial({ color: '#9ca3af', roughness: 0.38, metalness: 0.72 });
  const hedgeMat = new THREE.MeshStandardMaterial({ color: '#274525', roughness: 0.92 });

  // Asphalt residential service street + painted white parking bays outside the East park brick wall
  const eastServiceLane = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 108), matAsphaltRoad);
  eastServiceLane.rotation.x = -Math.PI / 2;
  eastServiceLane.position.set(48.2, 0.09, 2);
  eastServiceLane.receiveShadow = true;
  scene.add(eastServiceLane);
  for (let pz = -36; pz <= 38; pz += 5.4) {
    const bay = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 0.14), matRoadPaint);
    bay.rotation.x = -Math.PI / 2;
    bay.position.set(49.2, 0.105, pz);
    scene.add(bay);
  }

  // Diverse organic Zhengzhou 老家属院 East residential neighborhood (varied heights, widths, staggers & pitched/flat roofs!)
  const eastBlocks: [number, number, number, number, number, number, boolean][] = [
    // [x, z, width, depth, height, matIdx, pitchedTerracottaRoof]
    [61.5, -37.5, 18.5, 9.2, 13.0, 3, true],
    [86.5, -35.0, 21.0, 9.8, 17.5, 0, false],
    [60.0, -20.5, 19.2, 9.5, 15.8, 2, false],
    [85.0, -18.0, 17.8, 9.0, 12.6, 3, true],
    [62.2, -3.5, 21.2, 10.2, 18.6, 0, false],
    [87.2, -1.2, 19.0, 9.4, 15.0, 1, false],
    [60.5, 13.8, 18.0, 9.0, 12.8, 3, true],
    [85.8, 16.0, 20.6, 9.6, 16.8, 2, false],
    [61.8, 31.0, 19.8, 9.8, 16.2, 1, false],
    [87.0, 33.2, 21.5, 10.0, 19.2, 0, false],
    [60.2, 47.5, 17.6, 8.8, 13.2, 2, true],
    [85.2, 49.0, 20.0, 9.4, 15.6, 1, false],
  ];
  eastBlocks.forEach(([bx, bz, bw, bd, bh, mIdx, pitched], idx) => {
    const block = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), aptMats[mIdx]);
    block.position.set(bx, bh / 2, bz);
    block.castShadow = true;
    block.receiveShadow = true;
    scene.add(block);

    if (pitched) {
      // Classic 1980s Zhengzhou pitched terracotta-tile dormitory roof!
      const gable = createGableRoof(bd + 0.6, 2.35, bw + 0.6, matRoofTerra);
      gable.rotation.y = Math.PI / 2;
      gable.position.set(bx, bh, bz);
      scene.add(gable);
    } else {
      const roofDeck = new THREE.Mesh(new THREE.BoxGeometry(bw - 0.4, 0.25, bd - 0.4), contextRoofDark);
      roofDeck.position.set(bx, bh + 0.12, bz);
      roofDeck.receiveShadow = true;
      scene.add(roofDeck);
      for (const pz of [-bd * 0.49, bd * 0.49]) {
        const para = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.2, 0.82, 0.32), contextParapetMat);
        para.position.set(bx, bh + 0.41, bz + pz);
        scene.add(para);
      }
      for (const px of [-bw * 0.49, bw * 0.49]) {
        const para = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.82, bd + 0.1), contextParapetMat);
        para.position.set(bx + px, bh + 0.41, bz);
        scene.add(para);
      }
      const penthouse = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.2, 2.8), contextParapetMat);
      penthouse.position.set(bx - bw * 0.22 + (idx % 2) * bw * 0.42, bh + 1.1, bz);
      penthouse.castShadow = true;
      scene.add(penthouse);
      const solarTank = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 1.9, 10), contextGalvMat);
      solarTank.rotation.z = Math.PI / 2;
      solarTank.position.set(bx + bw * 0.18 - (idx % 2) * bw * 0.35, bh + 1.2, bz + 1.4);
      scene.add(solarTank);
    }
    // Low manicured evergreen hedge border along courtyard side
    const hedge = new THREE.Mesh(new THREE.BoxGeometry(bw * 0.72, 0.78, 0.75), hedgeMat);
    hedge.position.set(bx, 0.39, bz + bd * 0.5 + 1.1);
    hedge.castShadow = true;
    scene.add(hedge);
  });

  // Distant multi-tier stepped Zhengzhou modern skyline high-rises (pushed back cleanly for airy aerial horizon!)
  const skylineTex = createApartmentFacadeTex('#2c3648', '#202838', 47);
  const skylineMat = new THREE.MeshStandardMaterial({
    map: skylineTex.map,
    emissiveMap: skylineTex.emissiveMap,
    emissive: new THREE.Color('#ffd38a'),
    emissiveIntensity: 0.06,
    roughness: 0.36,
    metalness: 0.52,
    envMapIntensity: 1.25,
  });
  neonSignMats.push(skylineMat);
  const skylineBeaconMat = new THREE.MeshBasicMaterial({ color: '#ff3b30' });
  const skylineCoords: [number, number, number, number, number][] = [
    [-112, -118, 22, 54, 18], [-72, -128, 20, 74, 20], [-28, -135, 28, 48, 20],
    [16, -132, 24, 86, 22], [62, -124, 26, 62, 20], [116, -98, 24, 68, 22],
    [130, -45, 22, 60, 24], [134, 8, 26, 52, 24], [130, 64, 26, 72, 22],
    [-124, -46, 22, 58, 22], [-126, 18, 24, 46, 24], [-114, 96, 26, 56, 20],
    [15, 128, 32, 46, 18], [76, 120, 24, 66, 22],
  ];
  skylineCoords.forEach(([sx, sz, sw, sh, sd], idx) => {
    // Stepped podium + main curtain-wall tower + upper setback crown + aviation spire
    const podium = new THREE.Mesh(new THREE.BoxGeometry(sw * 1.18, sh * 0.22, sd * 1.18), contextParapetMat);
    podium.position.set(sx, sh * 0.11, sz);
    scene.add(podium);
    const tower = new THREE.Mesh(new THREE.BoxGeometry(sw, sh, sd), skylineMat);
    tower.position.set(sx, sh / 2, sz);
    scene.add(tower);
    const crown = new THREE.Mesh(new THREE.BoxGeometry(sw * 0.68, sh * 0.14, sd * 0.68), contextRoofDark);
    crown.position.set(sx, sh + sh * 0.07, sz);
    scene.add(crown);
    if (idx % 2 === 0) {
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.35, 9, 6), matBlackSteel);
      spire.position.set(sx, sh + sh * 0.14 + 4.5, sz);
      scene.add(spire);
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.45, 6, 6), skylineBeaconMat);
      beacon.position.set(sx, sh + sh * 0.14 + 9.2, sz);
      nightGlowGroup.add(beacon);
    }
  });

  // ==================== SOUTH GATE & OVERHEAD "华夏" PIPE GANTRY ====================
  const proceduralFallbackGroups: THREE.Group[] = [];
  // South Gate Archway centered cleanly over East Main Boulevard (13.5, 0, 49)
  const gateGroup = new THREE.Group();
  proceduralFallbackGroups.push(gateGroup);
  gateGroup.position.set(13.5, 0, 49);
  for (const gx of [-6.8, 6.8]) {
    const pil = new THREE.Mesh(new THREE.BoxGeometry(2.0, 6.8, 2.0), matBrickClassic);
    pil.position.set(gx, 3.4, 0);
    pil.castShadow = true;
    gateGroup.add(pil);
    obstacleBoxes.push({ cx: 13.5 + gx, cz: 49, hw: 1.2, hd: 1.2 });
  }
  const gateTruss = new THREE.Mesh(new THREE.BoxGeometry(16, 1.8, 1.3), matBlackSteel);
  gateTruss.position.set(0, 6.6, 0);
  gateTruss.castShadow = true;
  gateGroup.add(gateTruss);
  const gateTex = createSignTexture('郑州记忆 · 1952油化厂', {
    width: 640,
    height: 128,
    bg: '#1c1412',
    color: '#fef08a',
    glow: '#f97316',
    fontSize: 44,
  });
  const gateSignMat = new THREE.MeshStandardMaterial({
    map: gateTex,
    emissiveMap: gateTex,
    emissive: new THREE.Color('#ff9d3b'),
    emissiveIntensity: 0.55,
    roughness: 0.4,
  });
  neonSignMats.push(gateSignMat);
  const gateFront = new THREE.Mesh(new THREE.PlaneGeometry(13.8, 1.5), gateSignMat);
  gateFront.position.set(0, 6.6, 0.68);
  gateGroup.add(gateFront);
  const gateBack = gateFront.clone();
  gateBack.rotation.y = Math.PI;
  gateBack.position.z = -0.68;
  gateGroup.add(gateBack);
  scene.add(gateGroup);

  // Overhead Pipe Bridge & Retro "华夏" Gantry Sign across East Main Avenue (z = -18.5, columns clear of roads)
  const pipeGantry = new THREE.Group();
  proceduralFallbackGroups.push(pipeGantry);
  for (const py of [6.8, 7.6]) {
    const span = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 46, 12), matRustSteel);
    span.rotation.z = Math.PI / 2;
    span.position.set(-2, py, -18.5);
    span.castShadow = true;
    pipeGantry.add(span);
  }
  for (const tx of [-20, -9.5, 9.2, 18.5]) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.42, 7.8, 0.42), matBlackSteel);
    col.position.set(tx, 3.9, -18.5);
    col.castShadow = true;
    pipeGantry.add(col);
    obstacleCircles.push({ cx: tx, cz: -18.5, r: 0.5 });
  }
  const hxTex = createSignTexture('华 夏', {
    width: 256,
    height: 128,
    bg: '#991b1b',
    border: '#fbbf24',
    color: '#fef3c7',
    glow: '#f59e0b',
    fontSize: 78,
  });
  const hxMat = new THREE.MeshStandardMaterial({
    map: hxTex,
    emissiveMap: hxTex,
    emissive: new THREE.Color('#ff8c2b'),
    emissiveIntensity: 0.6,
  });
  neonSignMats.push(hxMat);
  const hxBoard = new THREE.Mesh(new THREE.BoxGeometry(4.8, 2.2, 0.35), hxMat);
  hxBoard.position.set(13.5, 8.8, -18.5);
  pipeGantry.add(hxBoard);
  scene.add(pipeGantry);

  // ==================== HERO LANDMARK: BLENDER 4.5 FULL-PARK 14-LANDMARK PBR MODEL ====================
  const chimneyComplex = new THREE.Group();
  const chimneyFallback = new THREE.Group();
  chimneyComplex.add(chimneyFallback);
  proceduralFallbackGroups.push(chimneyFallback);

  // Exact collision footprints matching the Blender 47m Chimney + Riveted Flue Duct + 1952 Boiler Hall
  const CH_X = 22.67;
  const CH_Z = -35.25;
  obstacleCircles.push({ cx: CH_X, cz: CH_Z, r: 4.35 });
  obstacleBoxes.push({ cx: 32.64, cz: -39.04, hw: 7.4, hd: 5.2 });
  obstacleBoxes.push({ cx: 26.2, cz: -36.5, hw: 2.8, hd: 1.6 });

  // Lightweight instant procedural fallback shown only for the <100ms while GLB parses
  const fallbackBoiler = new THREE.Mesh(new THREE.BoxGeometry(13.4, 8.6, 9.6), matBrickClassic);
  fallbackBoiler.position.set(32.64, 4.3, -39.04);
  chimneyFallback.add(fallbackBoiler);
  const fallbackShaft = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 3.0, 36, 16), matBrickChimney);
  fallbackShaft.position.set(CH_X, 18, CH_Z);
  chimneyFallback.add(fallbackShaft);

  // Real warm architectural floodlights illuminating the Blender PBR red-brick chimney (no fake plastic cone!)
  const chimneyLightsAnchor = new THREE.Group();
  chimneyLightsAnchor.position.set(CH_X, 0, CH_Z);

  const chLight1 = new THREE.PointLight('#ff6b2b', 0, 56, 1.35);
  chLight1.position.set(0, 12, 6.2);
  chimneyLightsAnchor.add(chLight1);
  chimneyUplights.push(chLight1);

  const chLight2 = new THREE.PointLight('#ff8438', 0, 56, 1.35);
  chLight2.position.set(-6.2, 20, 0);
  chimneyLightsAnchor.add(chLight2);
  chimneyUplights.push(chLight2);

  const chLightBase = new THREE.PointLight('#ff5a22', 0, 32, 1.4);
  chLightBase.position.set(2.5, 4.5, 5.2);
  chimneyLightsAnchor.add(chLightBase);
  chimneyUplights.push(chLightBase);

  const chimneyBeaconMat = new THREE.MeshBasicMaterial({ color: '#ff3b30' });
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.36, 12, 12), chimneyBeaconMat);
  beacon.position.set(0, 37.65, 1.32);
  chimneyLightsAnchor.add(beacon);

  chimneyComplex.add(chimneyLightsAnchor);
  scene.add(chimneyComplex);

  // ==================== BUILD ALL 12 INTERACTIVE LANDMARK STORES ====================
  for (const store of STORES) {
    const [sx, , sz] = store.position;
    const [sw, sh, sd] = store.size;
    const group = new THREE.Group();
    group.position.set(sx, 0, sz);
    proceduralFallbackGroups.push(group);

    const winTex = store.style === 'dome_vault' || store.style === 'craft_workshop' || store.style === 'redbrick_tower'
      ? winArchTex
      : winRectTex;

    const winMat = new THREE.MeshStandardMaterial({
      map: winTex.map,
      emissiveMap: winTex.emissiveMap,
      emissive: new THREE.Color('#ffbd59'),
      emissiveIntensity: 0.45,
      roughness: 0.22,
      metalness: 0.35,
    });
    storeWindowMats[store.id] = winMat;

    const registerClick = (obj: THREE.Object3D) => {
      obj.userData = { storeId: store.id };
      clickableMeshes.push(obj);
    };

    if (store.style === 'zz_wall') {
      // S01: Iconic 2-story ivy-covered red-brick "郑 州" wall + Rusted Corten "方圆百里我最大"
      const wallBody = new THREE.Mesh(new THREE.BoxGeometry(sw, sh, 1.6), matBrickIvy);
      wallBody.position.set(0, sh / 2, 0.5);
      wallBody.castShadow = true;
      wallBody.receiveShadow = true;
      registerClick(wallBody);
      group.add(wallBody);

      const zzTex = createZhengzhouIvyWallTexture();
      const zzFace = new THREE.Mesh(
        new THREE.PlaneGeometry(sw * 0.96, sh * 0.94),
        new THREE.MeshStandardMaterial({ map: zzTex, roughness: 0.85 })
      );
      zzFace.position.set(0, sh / 2, 1.33);
      registerClick(zzFace);
      group.add(zzFace);

      // Rusted Corten steel standee beside the wall ("郑州 · 方圆百里我最大")
      const cortenTex = createSignTexture('郑 州', {
        width: 256,
        height: 256,
        bg: '#7c361d',
        border: '#451a03',
        color: '#fef3c7',
        glow: '#ea580c',
        fontSize: 76,
        subtext: '方圆百里我最大',
      });
      const cortenPanel = new THREE.Mesh(
        new THREE.BoxGeometry(3.4, 3.2, 0.28),
        new THREE.MeshStandardMaterial({ map: cortenTex, roughness: 0.72, metalness: 0.45 })
      );
      cortenPanel.position.set(sw / 2 + 2.6, 1.6, 1.2);
      cortenPanel.rotation.y = -0.22;
      cortenPanel.castShadow = true;
      registerClick(cortenPanel);
      group.add(cortenPanel);

      // Warm boutique kiosk behind the wall
      const kiosk = new THREE.Mesh(new THREE.BoxGeometry(6.8, 3.6, 3.8), matBrickClassic);
      kiosk.position.set(-1.5, 1.8, -2.0);
      kiosk.castShadow = true;
      registerClick(kiosk);
      group.add(kiosk);
      const kWin = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 1.9), winMat);
      kWin.position.set(-1.5, 1.8, -3.93);
      kWin.rotation.y = Math.PI;
      group.add(kWin);
    } else if (store.style === 'silos_culvert') {
      // S05: ICONIC 5-Cylinder Concrete Grain Silos ("稷 黍 稻 麦 菽") + Red Lanterns + Blue-Rimmed Culvert Pipes + Wooden Deck + Orange Catwalk!
      const grainSpecs: [string, string, string, string][] = [
        ['稷', 'foxtail millet', '#2563eb', '#ca8a04'],
        ['黍', 'millet', '#1e3a5f', '#15803d'],
        ['稻', 'rice', '#b91c1c', '#65a30d'],
        ['麦', 'wheat', '#d97706', '#eab308'],
        ['菽', 'soybean', '#1d4ed8', '#16a34a'],
      ];
      const siloRadius = 2.05;
      const siloH = 16.5;
      const spacing = 3.85;

      // Raised top parapet cornice housing the silos
      const cornice = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.6, spacing * 5 + 0.6), matRawConcrete);
      cornice.position.set(3.2, siloH + 0.6, 0);
      cornice.castShadow = true;
      group.add(cornice);

      // Continuous row of glowing RED LANTERNS along top cornice!
      for (let i = 0; i < 18; i++) {
        const lz = -spacing * 2.3 + (i / 17) * spacing * 4.6;
        const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 10), redLanternMat);
        lantern.scale.set(1, 0.82, 1);
        lantern.position.set(0.9, siloH + 0.15, lz);
        group.add(lantern);
      }

      grainSpecs.forEach(([char, eng, cCol, pCol], idx) => {
        const tz = -spacing * 2 + idx * spacing;
        const siloPBR = createGrainSiloPBR(char, eng, cCol, pCol);
        const siloMat = new THREE.MeshStandardMaterial({
          map: siloPBR.map,
          bumpMap: siloPBR.bumpMap,
          bumpScale: 0.12,
          roughness: 0.84,
        });
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(siloRadius, siloRadius, siloH, 24), siloMat);
        barrel.position.set(3.2, siloH / 2, tz);
        barrel.rotation.y = Math.PI; // Face mural cleanly toward West plaza!
        barrel.castShadow = true;
        barrel.receiveShadow = true;
        registerClick(barrel);
        group.add(barrel);

        const cap = new THREE.Mesh(
          new THREE.CylinderGeometry(siloRadius + 0.12, siloRadius + 0.12, 0.35, 20),
          matRawConcrete
        );
        cap.position.set(3.2, siloH + 0.1, tz);
        group.add(cap);
      });

      // Bright ORANGE 2F steel catwalk & curved exterior stair on north flank (seen in Douyin slide 7!)
      const catwalk = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.25, 16), matOrangeSteel);
      catwalk.position.set(0.1, 4.4, 0);
      catwalk.castShadow = true;
      group.add(catwalk);
      const catRail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.0, 16), matOrangeSteel);
      catRail.position.set(-0.95, 5.0, 0);
      group.add(catRail);

      // Raised dark weathered timber deck in front of silos
      const deck = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.65, 18.5), matTimberDeck);
      deck.position.set(-3.4, 0.32, 0);
      deck.receiveShadow = true;
      registerClick(deck);
      group.add(deck);

      // DOUBLE-TIER BLUE-RIMMED HORIZONTAL CONCRETE CULVERT PIPES (十八拍音乐市集!)
      const pipeOuterMat = new THREE.MeshStandardMaterial({ color: '#d1d5db', roughness: 0.86 });
      const pipeRimBlueMat = new THREE.MeshStandardMaterial({
        color: '#2563eb',
        emissive: new THREE.Color('#0ea5e9'),
        emissiveIntensity: 0.25,
        roughness: 0.45,
      });
      const pipeInnerWarmMat = new THREE.MeshStandardMaterial({
        color: '#fef3c7',
        emissive: new THREE.Color('#f59e0b'),
        emissiveIntensity: 0.55,
        side: THREE.BackSide,
      });

      const addCulvertPipe = (px: number, py: number, pz: number) => {
        const pg = new THREE.Group();
        pg.position.set(px, py, pz);
        const outer = new THREE.Mesh(
          new THREE.CylinderGeometry(1.45, 1.45, 2.8, 22, 1, true),
          pipeOuterMat
        );
        outer.rotation.z = Math.PI / 2;
        outer.castShadow = true;
        registerClick(outer);
        pg.add(outer);

        const inner = new THREE.Mesh(
          new THREE.CylinderGeometry(1.24, 1.24, 2.75, 20, 1, true),
          pipeInnerWarmMat
        );
        inner.rotation.z = Math.PI / 2;
        pg.add(inner);

        // Signature bright sky-blue painted concrete rim ring!
        const rim = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.16, 10, 24), pipeRimBlueMat);
        rim.rotation.y = Math.PI / 2;
        rim.position.x = -1.42;
        pg.add(rim);
        group.add(pg);
      };

      // Bottom tier (5 pipes) + Upper tier (4 stacked pipes)
      for (let i = 0; i < 5; i++) addCulvertPipe(-1.3, 2.05, -6.2 + i * 3.1);
      for (let i = 0; i < 4; i++) addCulvertPipe(-1.3, 4.55, -4.65 + i * 3.1);

      // Conical thatched / straw umbrellas on wooden deck
      for (const uz of [-5.2, 0, 5.2]) {
        const umb = createPatioUmbrella('#b48a54', matTimberDeck);
        umb.position.set(-5.2, 0.65, uz);
        group.add(umb);
      }
    } else if (store.style === 'dome_vault') {
      // S06: ICONIC 18m-Span Sky-Blue Corrugated Barrel-Vault "穹庐艺术中心"
      const wallH = 4.0;
      const base = new THREE.Mesh(new THREE.BoxGeometry(sw, wallH, sd), matBrickClassic);
      base.position.y = wallH / 2;
      base.castShadow = true;
      base.receiveShadow = true;
      registerClick(base);
      group.add(base);

      // True semi-cylindrical vaulted roof running N-S along Z!
      const vaultRadius = sw * 0.51;
      const vaultGeo = new THREE.CylinderGeometry(
        vaultRadius,
        vaultRadius,
        sd + 0.8,
        28,
        1,
        false,
        0,
        Math.PI
      );
      vaultGeo.rotateZ(Math.PI / 2);
      vaultGeo.rotateY(Math.PI / 2);
      const vault = new THREE.Mesh(vaultGeo, matRoofSkyBlue);
      vault.position.y = wallH;
      vault.scale.set(1, 0.72, 1);
      vault.castShadow = true;
      vault.receiveShadow = true;
      registerClick(vault);
      group.add(vault);

      // Structural arched roof ribs along vault length
      for (let rz = -sd * 0.45; rz <= sd * 0.45; rz += 3.8) {
        const rib = new THREE.Mesh(
          new THREE.TorusGeometry(vaultRadius + 0.08, 0.14, 8, 28, Math.PI),
          matBlackSteel
        );
        rib.position.set(0, wallH, rz);
        rib.scale.set(1, 0.72, 1);
        group.add(rib);
      }

      // Arched multi-pane windows along West entrance facade + "展厅入口" plaque
      for (const wz of [-6.5, 0, 6.5]) {
        const win = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.8), winMat);
        win.rotation.y = -Math.PI / 2;
        win.position.set(-sw / 2 - 0.06, 2.0, wz);
        group.add(win);
      }
      const domeSignTex = createSignTexture('穹庐艺术中心 · 展厅入口', {
        width: 512,
        height: 112,
        bg: '#2b1f1a',
        border: '#d97706',
        color: '#fef3c7',
        glow: '#f59e0b',
        fontSize: 38,
      });
      const domeSign = new THREE.Mesh(
        new THREE.PlaneGeometry(5.6, 1.25),
        new THREE.MeshStandardMaterial({ map: domeSignTex, roughness: 0.6 })
      );
      domeSign.rotation.y = -Math.PI / 2;
      domeSign.position.set(-sw / 2 - 0.12, 4.1, 0);
      group.add(domeSign);
    } else if (store.style === 'twin_tanks') {
      // S10: ICONIC Twin 70-Year Rusted Soap Tanks ("天荒地老" & "你烧我燎") + Golden Crown + Surrounding Tank Array!
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(sw + 1, 0.45, sd + 1), matRawConcrete);
      plinth.position.y = 0.22;
      plinth.receiveShadow = true;
      registerClick(plinth);
      group.add(plinth);

      const t1PBR = createRustTankPBR('天荒地老');
      const t2PBR = createRustTankPBR('你烧我燎');
      const t1Mat = new THREE.MeshStandardMaterial({
        map: t1PBR.map,
        bumpMap: t1PBR.bumpMap,
        bumpScale: 0.14,
        roughness: 0.56,
        metalness: 0.58,
      });
      const t2Mat = new THREE.MeshStandardMaterial({
        map: t2PBR.map,
        bumpMap: t2PBR.bumpMap,
        bumpScale: 0.14,
        roughness: 0.56,
        metalness: 0.58,
      });

      const twinSpecs: [number, number, number, THREE.Material][] = [
        [-3.2, 11.2, 1.8, t1Mat],
        [3.0, 11.8, -1.6, t2Mat],
      ];
      twinSpecs.forEach(([tx, th, tz, mat]) => {
        const tank = new THREE.Mesh(new THREE.CylinderGeometry(3.0, 3.0, th, 28), mat);
        tank.position.set(tx, th / 2 + 0.4, tz);
        tank.rotation.y = Math.PI * 0.25;
        tank.castShadow = true;
        tank.receiveShadow = true;
        registerClick(tank);
        group.add(tank);

        // Conical weathered roof cap
        const cap = new THREE.Mesh(new THREE.ConeGeometry(3.15, 1.5, 24), matRustSteel);
        cap.position.set(tx, th + 1.1, tz);
        cap.castShadow = true;
        group.add(cap);

        // Golden openwork mesh crown collar (布兰兔 twin tank signature!)
        const crown = new THREE.Mesh(
          new THREE.CylinderGeometry(3.22, 3.12, 1.35, 16, 1, true),
          new THREE.MeshStandardMaterial({
            color: '#facc15',
            metalness: 0.85,
            roughness: 0.25,
            wireframe: true,
          })
        );
        crown.position.set(tx, th + 0.3, tz);
        group.add(crown);

        // Ground-floor warm illuminated glass display vitrine wrap
        const glassWrap = new THREE.Mesh(
          new THREE.CylinderGeometry(3.25, 3.25, 2.6, 20, 1, true),
          winMat
        );
        glassWrap.position.set(tx, 1.7, tz);
        group.add(glassWrap);
      });

      // Connecting overhead pipe bridge between twin tanks
      const linkPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 7.6, 10), matGoldCrown);
      linkPipe.position.set(0, 9.6, 0.1);
      linkPipe.rotation.z = Math.PI / 2;
      linkPipe.rotation.y = -0.45;
      group.add(linkPipe);

      // Authentic smaller industrial soap tank grid immediately west/south (seen on Google Satellite!)
      const smallTankMat = new THREE.MeshStandardMaterial({
        color: '#6b7280',
        roughness: 0.48,
        metalness: 0.65,
      });
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 4; c++) {
          const st = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 4.4, 14), smallTankMat);
          st.position.set(-5.8 + c * 2.2, 2.5, -5.8 - r * 2.2);
          st.castShadow = true;
          group.add(st);
        }
      }
    } else if (store.style === 'white_towers') {
      // S04: Twin White Cylindrical Silo Clock Towers ("难得民谣 / 大橙堡")
      const clockTex = createClockFaceTexture();
      const clockMat = new THREE.MeshStandardMaterial({ map: clockTex, roughness: 0.35 });
      const orangeGlowMat = new THREE.MeshStandardMaterial({
        color: '#fb923c',
        emissive: new THREE.Color('#f97316'),
        emissiveIntensity: 0.85,
      });
      neonSignMats.push(orangeGlowMat);

      for (const [tx, th] of [
        [-2.8, 12.6],
        [2.8, 11.4],
      ]) {
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.5, th, 24), matWhiteStucco);
        cyl.position.set(tx, th / 2, 0);
        cyl.castShadow = true;
        cyl.receiveShadow = true;
        registerClick(cyl);
        group.add(cyl);

        const roof = new THREE.Mesh(new THREE.CylinderGeometry(2.65, 2.65, 0.45, 24), matBlackSteel);
        roof.position.set(tx, th + 0.2, 0);
        group.add(roof);

        // Round porthole windows
        for (const wy of [3.5, 6.8]) {
          const port = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 0.22, 16), winMat);
          port.rotation.x = Math.PI / 2;
          port.position.set(tx, wy, 2.48);
          group.add(port);
        }
      }

      // Giant analog clock face on left white tower!
      const clockFace = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.45, 0.2, 24), clockMat);
      clockFace.rotation.x = Math.PI / 2;
      clockFace.position.set(-2.8, 10.2, 2.52);
      group.add(clockFace);

      // Glowing vertical orange circle lightboxes
      for (let i = 0; i < 3; i++) {
        const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.22, 16), orangeGlowMat);
        disc.rotation.x = Math.PI / 2;
        disc.position.set(2.8, 8.8 - i * 1.15, 2.54);
        group.add(disc);
      }

      // Connecting skybridge & exterior black steel stair
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.35, 1.8), matBlackSteel);
      bridge.position.set(0, 6.2, 0);
      group.add(bridge);
      const stair = createExteriorStaircase(10.5, matBlackSteel);
      stair.position.set(-5.8, 0, 0);
      group.add(stair);
    } else if (store.style === 'long_terracotta') {
      // S08: ICONIC 150m Soviet Pitched-Roof Long Factory Hall (Grey Tile North + Bright Terracotta Red South Roof!)
      const wallH = 4.6;
      const body = new THREE.Mesh(new THREE.BoxGeometry(sw, wallH, sd), matBrickIvy);
      body.position.y = wallH / 2;
      body.castShadow = true;
      body.receiveShadow = true;
      registerClick(body);
      group.add(body);

      // North 2/3 dark-grey corrugated pitched roof
      const greyLen = sd * 0.68;
      const greyRoof = createGableRoof(sw + 0.9, 3.0, greyLen, matRoofGrey);
      greyRoof.position.set(0, wallH, -(sd - greyLen) / 2);
      registerClick(greyRoof);
      group.add(greyRoof);

      // South 1/3 iconic bright TERRACOTTA / ORANGE-RED pitched roof (unmistakable on satellite!)
      const terraLen = sd * 0.33;
      const terraRoof = createGableRoof(sw + 0.95, 3.05, terraLen, matRoofTerra);
      terraRoof.position.set(0, wallH, (sd - terraLen) / 2);
      registerClick(terraRoof);
      group.add(terraRoof);

      // Ridge ventilation monitor along roof peak
      const ridgeVent = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.85, sd * 0.82), matBlackSteel);
      ridgeVent.position.set(0, wallH + 3.05, 0);
      group.add(ridgeVent);

      // Row of warm industrial storefront windows & awnings along both West & East sides
      for (let wz = -sd * 0.4; wz <= sd * 0.4; wz += 4.6) {
        for (const side of [-1, 1]) {
          const w = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 2.2), winMat);
          w.rotation.y = side === 1 ? Math.PI / 2 : -Math.PI / 2;
          w.position.set(side * (sw / 2 + 0.06), 2.1, wz);
          group.add(w);

          const awning = new THREE.Mesh(
            new THREE.BoxGeometry(1.1, 0.14, 3.4),
            side === -1 ? matRedTent : matBlackSteel
          );
          awning.position.set(side * (sw / 2 + 0.55), 3.35, wz);
          awning.rotation.z = side * -0.25;
          group.add(awning);
        }
      }
    } else if (store.style === 'zhuque_market') {
      // S03: 朱雀红篷夜市广场 (Rows of red-canopy food tents + warm glowing counters + string bulbs)
      const deck = new THREE.Mesh(new THREE.BoxGeometry(sw, 0.3, sd), matTimberDeck);
      deck.position.y = 0.15;
      deck.receiveShadow = true;
      registerClick(deck);
      group.add(deck);

      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 4; c++) {
          const tx = -sw * 0.36 + c * (sw * 0.24);
          const tz = -sd * 0.25 + r * (sd * 0.5);
          const tent = new THREE.Group();
          tent.position.set(tx, 0.3, tz);

          for (const px of [-1.3, 1.3]) {
            for (const pz of [-1.2, 1.2]) {
              const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.5, 6), matBlackSteel);
              pole.position.set(px, 1.25, pz);
              tent.add(pole);
            }
          }
          const roof = new THREE.Mesh(new THREE.ConeGeometry(2.1, 1.0, 4), matRedTent);
          roof.rotation.y = Math.PI / 4;
          roof.position.y = 2.95;
          roof.castShadow = true;
          registerClick(roof);
          tent.add(roof);

          const counter = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.05, 0.9), winMat);
          counter.position.set(0, 0.55, 0);
          registerClick(counter);
          tent.add(counter);

          group.add(tent);
        }
      }

      // Glowing night market neon sign
      const nmTex = createSignTexture('朱雀市集 · 烟囱烤场', {
        width: 512,
        height: 112,
        bg: '#7f1d1d',
        border: '#fbbf24',
        color: '#fef08a',
        glow: '#f97316',
        fontSize: 42,
      });
      const nmMat = new THREE.MeshStandardMaterial({
        map: nmTex,
        emissiveMap: nmTex,
        emissive: new THREE.Color('#ff7a1a'),
        emissiveIntensity: 0.75,
      });
      neonSignMats.push(nmMat);
      const nmBoard = new THREE.Mesh(new THREE.BoxGeometry(6.2, 1.35, 0.25), nmMat);
      nmBoard.position.set(0, 4.6, sd / 2 - 0.5);
      group.add(nmBoard);
    } else if (store.style === 'redbrick_tower') {
      // S02: 4-Story Red-Brick Soviet Building + Adjacent 4-Tier Open Raw-Concrete Process Tower ("山7/山8")!
      const mainH = sh;
      const body = new THREE.Mesh(new THREE.BoxGeometry(sw * 0.72, mainH, sd), matBrickTall);
      body.position.set(sw * 0.14, mainH / 2, 0);
      body.castShadow = true;
      body.receiveShadow = true;
      registerClick(body);
      group.add(body);

      const roofCap = new THREE.Mesh(new THREE.BoxGeometry(sw * 0.76, 0.55, sd + 0.5), matBlackSteel);
      roofCap.position.set(sw * 0.14, mainH + 0.25, 0);
      group.add(roofCap);

      // Multi-story arched windows
      for (const wy of [2.5, 6.5]) {
        for (const wz of [-3.2, 0, 3.2]) {
          const w = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.6), winMat);
          w.rotation.y = -Math.PI / 2;
          w.position.set(-sw * 0.22 - 0.06, wy, wz);
          group.add(w);
        }
      }

      // Adjacent 4-tier open raw-concrete process tower on west side!
      const towerX = -sw * 0.36;
      for (let tier = 0; tier < 4; tier++) {
        const slab = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.28, 5.2), matRawConcrete);
        slab.position.set(towerX, tier * 2.4 + 2.4, 0);
        slab.castShadow = true;
        registerClick(slab);
        group.add(slab);
      }
      for (const cx of [-1.7, 1.7]) {
        for (const cz of [-2.4, 2.4]) {
          const col = new THREE.Mesh(new THREE.BoxGeometry(0.32, mainH + 0.6, 0.32), matRawConcrete);
          col.position.set(towerX + cx, mainH / 2 + 0.2, cz);
          group.add(col);
        }
      }
      const stair = createExteriorStaircase(mainH - 0.8, matBlackSteel);
      stair.position.set(sw * 0.55, 0, 0);
      group.add(stair);
    } else if (store.style === 'coffee_alley') {
      // S07: 荒荒岛咖啡红砖小店排 + 彩色门头 + "酒馆/茶/禅"木质挂牌 + 外摆伞桌!
      const body = new THREE.Mesh(new THREE.BoxGeometry(sw, sh * 0.72, sd), matBrickIvy);
      body.position.y = (sh * 0.72) / 2;
      body.castShadow = true;
      body.receiveShadow = true;
      registerClick(body);
      group.add(body);

      const roof = createGableRoof(sw + 0.8, sh * 0.42, sd + 0.6, matRoofTerra);
      roof.position.y = sh * 0.72;
      group.add(roof);

      // Colorful pop-in boutique facades along East alley-facing front
      const shopPalette = ['#0f766e', '#b45309', '#be123c'];
      const plaques = ['咖 啡', '茶', '酒 馆'];
      for (let i = 0; i < 3; i++) {
        const pz = -sd * 0.32 + i * (sd * 0.32);
        const frame = new THREE.Mesh(
          new THREE.BoxGeometry(0.35, 3.1, 3.8),
          new THREE.MeshStandardMaterial({ color: shopPalette[i], roughness: 0.65 })
        );
        frame.position.set(sw / 2 + 0.12, 1.65, pz);
        group.add(frame);

        const win = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 2.1), winMat);
        win.rotation.y = Math.PI / 2;
        win.position.set(sw / 2 + 0.32, 1.65, pz);
        group.add(win);

        // Wooden hanging sign plaque
        const pTex = createSignTexture(plaques[i], {
          width: 192,
          height: 96,
          bg: '#451a03',
          border: '#d97706',
          color: '#fef3c7',
          glow: '#f59e0b',
          fontSize: 48,
        });
        const sign = new THREE.Mesh(
          new THREE.BoxGeometry(0.14, 0.72, 1.35),
          new THREE.MeshStandardMaterial({ map: pTex, roughness: 0.65 })
        );
        sign.position.set(sw / 2 + 0.85, 3.3, pz);
        group.add(sign);

        // Patio umbrella & table outside shopfront (kept cozy against facade, clear of alley!)
        const umb = createPatioUmbrella(i === 1 ? '#dc2626' : '#d97706', matTimberDeck);
        umb.position.set(sw / 2 + 1.65, 0, pz);
        group.add(umb);
        obstacleCircles.push({ cx: sx + sw / 2 + 1.65, cz: sz + pz, r: 0.72 });
      }
    } else if (store.style === 'craft_workshop') {
      // S09: Soviet Sawtooth Red-Brick Craft Workshop with Arched Windows + Black Steel Exterior Stair!
      const wallH = sh * 0.74;
      const body = new THREE.Mesh(new THREE.BoxGeometry(sw, wallH, sd), matBrickIvy);
      body.position.y = wallH / 2;
      body.castShadow = true;
      body.receiveShadow = true;
      registerClick(body);
      group.add(body);

      // 3 parallel Soviet sawtooth roof ridges
      const toothLen = sd / 3;
      for (let i = 0; i < 3; i++) {
        const gRoof = createGableRoof(toothLen, sh * 0.36, sw + 0.5, matRoofGrey);
        gRoof.rotation.y = Math.PI / 2;
        gRoof.position.set(0, wallH, -sd / 2 + toothLen * (i + 0.5));
        registerClick(gRoof);
        group.add(gRoof);
      }

      for (const wz of [-4.4, 0, 4.4]) {
        const w = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 2.8), winMat);
        w.rotation.y = Math.PI / 2;
        w.position.set(sw / 2 + 0.06, 2.4, wz);
        group.add(w);
      }

      const stair = createExteriorStaircase(wallH, matBlackSteel);
      stair.position.set(0, 0, sd / 2 + 1.1);
      stair.rotation.y = Math.PI / 2;
      group.add(stair);
    } else if (store.style === 'chimney_hall') {
      // S11: 4-Story White-Painted Concrete Industrial Building ("大白鹅" style) with Black Exterior Switchback Stairs!
      const body = new THREE.Mesh(new THREE.BoxGeometry(sw, sh, sd), matWhiteStucco);
      body.position.y = sh / 2;
      body.castShadow = true;
      body.receiveShadow = true;
      registerClick(body);
      group.add(body);

      const roofTrim = new THREE.Mesh(new THREE.BoxGeometry(sw + 0.4, 0.5, sd + 0.4), matBlackSteel);
      roofTrim.position.y = sh + 0.25;
      group.add(roofTrim);

      // Blue-framed ground-floor arched windows & upper bays
      for (const wx of [-4.5, 0, 4.5]) {
        for (const wy of [2.1, 5.2]) {
          const w = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 2.1), winMat);
          w.position.set(wx, wy, sd / 2 + 0.06);
          group.add(w);
        }
      }
      const stair = createExteriorStaircase(sh - 0.5, matBlackSteel);
      stair.position.set(sw / 2 + 0.85, 0, 0);
      group.add(stair);
    } else {
      // S12: Rail-side Soviet Red-Brick Photo & Heritage Studio
      const wallH = sh * 0.72;
      const body = new THREE.Mesh(new THREE.BoxGeometry(sw, wallH, sd), matBrickClassic);
      body.position.y = wallH / 2;
      body.castShadow = true;
      body.receiveShadow = true;
      registerClick(body);
      group.add(body);

      const roof = createGableRoof(sw + 0.7, sh * 0.42, sd + 0.6, matRoofTerra);
      roof.position.y = wallH;
      group.add(roof);

      const wFront = new THREE.Mesh(new THREE.PlaneGeometry(sw * 0.68, 2.2), winMat);
      wFront.position.set(0, 1.9, sd / 2 + 0.06);
      group.add(wFront);
      const wEast = new THREE.Mesh(new THREE.PlaneGeometry(sd * 0.6, 2.2), winMat);
      wEast.rotation.y = Math.PI / 2;
      wEast.position.set(sw / 2 + 0.06, 1.9, 0);
      group.add(wEast);
    }

    // ---------- Per-Store Interactive Selection, Congestion Ring, Queue Bar & AO (ALWAYS VISIBLE!) ----------
    const overlayGroup = new THREE.Group();
    overlayGroup.position.set(sx, 0, sz);

    const selRing = new THREE.Mesh(
      new THREE.RingGeometry(Math.max(sw, sd) * 0.52, Math.max(sw, sd) * 0.6, 36),
      new THREE.MeshBasicMaterial({
        color: '#38bdf8',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
      })
    );
    selRing.rotation.x = -Math.PI / 2;
    selRing.position.y = 0.24;
    overlayGroup.add(selRing);
    storeHighlightRings[store.id] = selRing;

    const congRing = new THREE.Mesh(
      new THREE.RingGeometry(2.1, 3.1, 28),
      new THREE.MeshBasicMaterial({
        color: '#ef4444',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
      })
    );
    congRing.rotation.x = -Math.PI / 2;
    congRing.position.set(store.entrancePos[0] - sx, 0.28, store.entrancePos[2] - sz);
    overlayGroup.add(congRing);
    storeCongestionRings[store.id] = congRing;

    const qBar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.48, 0.48, 1, 12),
      new THREE.MeshBasicMaterial({ color: '#f97316', transparent: true, opacity: 0.88 })
    );
    qBar.position.set(store.entrancePos[0] - sx, 0.5, store.entrancePos[2] - sz);
    qBar.visible = false;
    overlayGroup.add(qBar);
    storeQueueBars[store.id] = qBar;

    // Soft Ambient Occlusion (AO) contact shadow apron beneath building footprint
    const aoShadow = new THREE.Mesh(new THREE.PlaneGeometry(sw + 4.5, sd + 4.5), matContactAO);
    aoShadow.rotation.x = -Math.PI / 2;
    aoShadow.position.y = 0.13;
    overlayGroup.add(aoShadow);
    scene.add(overlayGroup);

    // Register exact solid building, deck, tent, staircase & tank-array collision boxes
    if (store.style === 'zz_wall') {
      obstacleBoxes.push({ cx: sx - 0.8, cz: sz - 0.9, hw: 7.4, hd: 3.1 });
    } else if (store.style === 'silos_culvert') {
      obstacleBoxes.push({ cx: sx - 0.9, cz: sz, hw: 6.2, hd: 9.6 });
    } else if (store.style === 'redbrick_tower') {
      obstacleBoxes.push({ cx: sx + 0.8, cz: sz, hw: 7.8, hd: 5.6 });
    } else if (store.style === 'white_towers') {
      obstacleBoxes.push({ cx: sx - 0.6, cz: sz, hw: 6.1, hd: 3.2 });
    } else if (store.style === 'long_terracotta') {
      obstacleBoxes.push({ cx: sx, cz: sz, hw: sw * 0.5 + 0.6, hd: sd * 0.5 + 0.2 });
    } else if (store.style === 'craft_workshop') {
      obstacleBoxes.push({ cx: sx, cz: sz, hw: sw * 0.5 + 0.1, hd: sd * 0.5 + 0.1 });
      obstacleBoxes.push({ cx: sx, cz: sz + sd * 0.5 + 1.1, hw: 2.5, hd: 1.1 });
    } else if (store.style === 'twin_tanks') {
      obstacleBoxes.push({ cx: sx, cz: sz, hw: sw * 0.5 + 0.5, hd: sd * 0.5 + 0.5 });
      obstacleBoxes.push({ cx: sx - 2.5, cz: sz - 6.9, hw: 4.3, hd: 2.0 });
    } else if (store.style === 'chimney_hall') {
      obstacleBoxes.push({ cx: sx, cz: sz, hw: sw * 0.5 + 0.1, hd: sd * 0.5 + 0.1 });
      obstacleBoxes.push({ cx: sx + sw * 0.5 + 0.85, cz: sz, hw: 1.0, hd: 2.5 });
    } else {
      obstacleBoxes.push({ cx: sx, cz: sz, hw: sw * 0.5 + 0.1, hd: sd * 0.5 + 0.1 });
    }

    scene.add(group);
    const [ox, oy, oz] = store.labelOffset ?? [0, 0, 0];
    storeLabelAnchors[store.id] = new THREE.Vector3(sx + ox, sh + 2.2 + oy, sz + oz);
  }

  // ==================== MOUNT FULL-PARK BLENDER 4.5 + POLY HAVEN PBR MODEL (ALL 14 LANDMARKS!) ====================
  const fullParkLoader = new GLTFLoader();
  fullParkLoader.load(
    oilFactoryFullGlbUrl,
    (gltf) => {
      const fullParkRoot = gltf.scene;
      fullParkRoot.position.set(0, 0.08, 0);
      clickableMeshes.length = 0;

      const storeGlassMatClones: Record<string, THREE.MeshStandardMaterial> = {};

      fullParkRoot.traverse((child) => {
        const mesh = child as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.castShadow = true;
        mesh.receiveShadow = true;

        // Wire click selection for every Blender landmark store (S01..S12)
        const storeMatch = mesh.name.match(/^(S\d\d)_/);
        const sid = storeMatch ? storeMatch[1] : null;
        if (sid) {
          mesh.userData = { storeId: sid };
          clickableMeshes.push(mesh);
        }

        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        const nextMats = mats.map((m) => {
          const std = m as THREE.MeshStandardMaterial;
          if (!std || !std.isMeshStandardMaterial) return m;

          if (std.name.includes('Mat_AviationBeacon')) {
            mesh.visible = false;
            return std;
          }

          // Maximize texture sharpness at oblique angles (16x Anisotropic Filtering) + crisp normal-map relief!
          for (const tex of [std.map, std.normalMap, std.roughnessMap, std.metalnessMap, std.emissiveMap]) {
            if (tex) {
              tex.anisotropy = 16;
              tex.needsUpdate = true;
            }
          }
          if (std.normalMap) {
            std.normalScale.set(1.35, 1.35);
          }

          // Enhance realistic sky/sunset PBR reflections on glass, steel, copper & corrugated roofs
          if (
            std.name.includes('Mat_WarmFactoryGlass') ||
            std.name.includes('Mat_GalvanizedSteel') ||
            std.name.includes('Mat_CopperPatina') ||
            std.name.includes('Mat_GoldCrown') ||
            std.name.includes('Mat_BlueCorrugatedRoof') ||
            std.name.includes('Mat_Tank_')
          ) {
            std.envMapIntensity = 1.45;
          } else {
            std.envMapIntensity = 0.92;
          }

          // Clone per-store glowing window material so open/closed & night-extension toggle controls each store independently!
          if (sid && std.name.includes('Mat_WarmFactoryGlass')) {
            if (!storeGlassMatClones[sid]) {
              const cloned = std.clone();
              cloned.color.set('#14202e');
              cloned.roughness = 0.08;
              cloned.metalness = 0.28;
              cloned.emissive.set('#ffaa42');
              cloned.emissiveIntensity = 0.10;
              cloned.envMapIntensity = 1.65;
              storeGlassMatClones[sid] = cloned;
              storeWindowMats[sid] = cloned;
            }
            return storeGlassMatClones[sid];
          }

          // Boiler hall non-store factory glass -> dark reflective daytime glass + warm night glow!
          if (!sid && std.name.includes('Mat_WarmFactoryGlass')) {
            std.color.set('#14202e');
            std.roughness = 0.08;
            std.metalness = 0.28;
            std.emissive.set('#ffaa42');
            std.emissiveIntensity = 0.12;
            std.envMapIntensity = 1.65;
            if (!neonSignMats.includes(std)) neonSignMats.push(std);
            return std;
          }

          // Semi-transparent architectural glass for S10 curved vitrines & S02 octagonal sky-lounge!
          if (std.name.includes('Mat_VitrineClearGlass') || std.name.includes('Mat_SkyLoungeBlueGlass')) {
            const isBlueLounge = std.name.includes('Mat_SkyLoungeBlueGlass');
            std.transparent = true;
            std.opacity = isBlueLounge ? 0.56 : 0.42;
            std.depthWrite = false;
            std.color.set(isBlueLounge ? '#22699c' : '#142434');
            std.roughness = 0.07;
            std.metalness = 0.25;
            std.envMapIntensity = 1.85;
            if (sid) {
              if (!storeGlassMatClones[sid]) {
                const cloned = std.clone();
                storeGlassMatClones[sid] = cloned;
                storeWindowMats[sid] = cloned;
              }
              return storeGlassMatClones[sid];
            }
            return std;
          }

          // Sync Blender signs, blade signs, Edison bulbs & lanterns with 10:00–23:00 day/night lighting!
          if (
            std.name.includes('Mat_Sign_') ||
            std.name.includes('Mat_CoffeeSign_') ||
            std.name.includes('Mat_OrangeLightbox') ||
            std.name.includes('Mat_RedLantern') ||
            std.name.includes('Mat_EdisonPendant')
          ) {
            if (!neonSignMats.includes(std)) neonSignMats.push(std);
          }

          return std;
        });

        mesh.material = Array.isArray(mesh.material) ? nextMats : nextMats[0];
      });

      scene.add(fullParkRoot);
      for (const fg of proceduralFallbackGroups) {
        fg.visible = false;
      }
    },
    undefined,
    () => {
      // Keep procedural fallback groups visible gracefully if GLB ever fails
    }
  );

  // ==================== LUSH MULTI-TONE MATURE SYCAMORE TREES (法桐), PARKED NEIGHBORHOOD CARS & STREETLAMPS ====================
  const treeCoords: [number, number, number, boolean][] = [
    // East Main Boulevard sidewalk curb (x = 9.0 & 18.2 -> clear of S10_Plinth & road center!)
    [9.0, 41, 1.24, true], [18.2, 40, 1.18, true], [9.0, 26, 1.22, true], [9.0, 18, 1.26, true],
    [9.0, 6.2, 1.18, true], [9.0, -13.5, 1.15, true], [18.2, -23, 1.20, true], [9.0, -25, 1.16, true],
    // West Alley sidewalk curb (x = -28.8 -> 3.8m clear of x = -25.0 center & clear of all doorways!)
    [-28.8, 23, 1.22, true], [-28.8, 3, 1.18, true], [-28.8, -4, 1.20, true], [-28.8, -23, 1.18, true],
    // Railway Tree Buffer & Park Outer Perimeter
    [-43, 24, 1.35, true], [-43.5, 12, 1.32, true], [-44, 0, 1.38, true], [-44.5, -14, 1.30, true], [-45, -28, 1.35, true],
    [-16, 39.2, 1.20, true], [24, 41, 1.25, true], [36, 24, 1.20, true], [36, -22, 1.22, true], [-10, -43, 1.25, true],
    // East Compound Wall & Zhengzhou Residential Courtyard Trees (lush aerial greenbelt!)
    [42.2, 36, 1.28, false], [42.2, 16, 1.32, false], [42.2, -4, 1.25, false], [42.2, -26, 1.30, false],
    [46.5, -27, 1.18, false], [46.5, -10, 1.22, false], [46.5, 8, 1.20, false], [46.5, 25, 1.16, false], [46.5, 42, 1.22, false],
    [70.0, -27, 1.24, false], [70.0, -10, 1.18, false], [70.0, 8, 1.26, false], [70.0, 25, 1.20, false], [70.0, 42, 1.24, false],
    [-2, -45, 1.26, false], [12, -46, 1.20, false], [-32, -44, 1.28, false],
  ];
  const leafCoreColors = ['#1e3b20', '#2b4a26', '#565f2a'];
  treeCoords.forEach(([tx, tz, sc, registerObstacle], idx) => {
    const vIdx = idx % matLeafVariants.length;
    const leafMat = matLeafVariants[vIdx];
    const tree = createSycamoreTree(sc * 1.08, idx, matTrunk, matRawConcrete, leafMat, leafCoreColors[vIdx]);
    tree.position.set(tx, 0, tz);
    scene.add(tree);
    if (registerObstacle) obstacleCircles.push({ cx: tx, cz: tz, r: 0.95 });
  });
  // Lush low evergreen shrub borders along the East brick compound wall & West railway greenbelt
  for (let hz = -36; hz <= 40; hz += 12) {
    const hE = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.85, 8.2), hedgeMat);
    hE.position.set(43.2, 0.42, hz);
    hE.castShadow = true;
    scene.add(hE);
    const hW = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.92, 9.0), hedgeMat);
    hW.position.set(-44.0, 0.46, hz);
    hW.castShadow = true;
    scene.add(hW);
  }

  // Realistic Scale-Accurate Parked Neighborhood Sedans & Delivery Vans (outside park wall & south roadside!)
  const carColors = ['#d8dde3', '#2d333b', '#8d96a0', '#414c5c', '#5e564d', '#b8bec6', '#242930'];
  const carGlassMat = new THREE.MeshStandardMaterial({
    color: '#121b26',
    roughness: 0.08,
    metalness: 0.35,
    envMapIntensity: 1.5,
  });
  const carWheelMat = new THREE.MeshStandardMaterial({ color: '#181a1e', roughness: 0.85 });
  const carSpots: [number, number, number, boolean][] = [
    // East residential service street (x = 49.5, facing N/S neatly parked!)
    [49.2, -31, 0, false], [49.2, -21, Math.PI, false], [49.2, -13, 0, true], [49.2, -2, Math.PI, false],
    [49.2, 6, 0, false], [49.2, 16, Math.PI, false], [49.2, 23, 0, true], [49.2, 34, Math.PI, false],
    // Outer south entrance avenue roadside (z = 54.5, facing E/W!)
    [-18, 54.6, Math.PI / 2, false], [-9, 54.6, Math.PI / 2, false], [26, 54.6, -Math.PI / 2, false],
    [35, 54.6, -Math.PI / 2, true], [44, 54.6, -Math.PI / 2, false], [60, 54.6, Math.PI / 2, false],
  ];
  carSpots.forEach(([cx, cz, ry, isVan], idx) => {
    const cg = new THREE.Group();
    cg.position.set(cx, 0.14, cz);
    cg.rotation.y = ry;
    const bodyMat = new THREE.MeshStandardMaterial({
      color: carColors[idx % carColors.length],
      roughness: 0.28,
      metalness: 0.45,
      envMapIntensity: 1.25,
    });
    const len = isVan ? 4.7 : 4.35;
    const bodyH = isVan ? 1.35 : 0.72;
    const lower = new THREE.Mesh(new THREE.BoxGeometry(1.82, bodyH, len), bodyMat);
    lower.position.y = 0.34 + bodyH / 2;
    lower.castShadow = true;
    lower.receiveShadow = true;
    cg.add(lower);

    if (!isVan) {
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.58, 2.25), carGlassMat);
      cabin.position.set(0, 1.32, -0.15);
      cabin.castShadow = true;
      cg.add(cabin);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.08, 1.85), bodyMat);
      roof.position.set(0, 1.62, -0.15);
      cg.add(roof);
    } else {
      const win = new THREE.Mesh(new THREE.BoxGeometry(1.84, 0.48, 1.35), carGlassMat);
      win.position.set(0, 1.38, 1.15);
      cg.add(win);
    }
    for (const wx of [-0.88, 0.88]) {
      for (const wz of [-1.32, 1.32]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.22, 10), carWheelMat);
        w.rotation.z = Math.PI / 2;
        w.position.set(wx, 0.32, wz);
        cg.add(w);
      }
    }
    scene.add(cg);
  });

  // Register solid collision bounds for ALL Blender street-level props (market carts, Candy star, Blan Bunny, Red Heart, railcar, low walls, benches!)
  // Remember: Three.js Z = -Blender Y
  const streetPropBoxes: SolidBoxObstacle[] = [
    // 9 striped artisan market carts (synced 1:1 with clean non-overlapping Blender positions!)
    { cx: -6.4, cz: 24.5, hw: 0.9, hd: 1.35 },
    { cx: -6.2, cz: 20.2, hw: 0.9, hd: 1.35 },
    { cx: -6.6, cz: 9.5, hw: 0.9, hd: 1.35 },
    { cx: -6.6, cz: 3.5, hw: 0.9, hd: 1.35 },
    { cx: 5.8, cz: 24.8, hw: 0.9, hd: 1.35 },
    { cx: 6.6, cz: 20.5, hw: 0.9, hd: 1.35 },
    { cx: 19.6, cz: -22.8, hw: 0.9, hd: 1.35 },
    { cx: -22.8, cz: -12.0, hw: 0.9, hd: 1.35 },
    { cx: -22.8, cz: 28.8, hw: 0.9, hd: 1.35 },
    // Candy star kiosk bay, Red Heart, Poetry Pillar, Metro Totem, 1952 Railcar & Courtyard low walls
    { cx: -8.35, cz: 16.0, hw: 0.95, hd: 2.15 },
    { cx: -2.1, cz: 2.4, hw: 1.05, hd: 0.65 },
    { cx: -10.2, cz: 41.0, hw: 1.05, hd: 0.7 },
    { cx: 22.8, cz: 51.4, hw: 1.05, hd: 0.45 },
    { cx: -31.0, cz: 45.2, hw: 5.0, hd: 1.75 }, // 1952 Railcar parked cleanly on unobstructed south rail spur!
    { cx: -2.4, cz: 48.0, hw: 0.85, hd: 1.1 },  // Railway buffer stop
    { cx: -4.5, cz: 4.5, hw: 2.7, hd: 0.45 },
    { cx: 10.5, cz: 4.5, hw: 2.4, hd: 0.45 },
    { cx: -11.8, cz: 42.5, hw: 0.45, hd: 2.6 },
    { cx: 5.5, cz: 36.5, hw: 2.6, hd: 0.45 },
    // Designated outer-gate non-motorized shared bike bay (OUTSIDE South Gate beside Metro totem!)
    { cx: 29.0, cz: 51.4, hw: 3.8, hd: 0.9 },
    // S05 timber deck (exact X=[18.8, 32.0], Z=[4.0, 24.0] so street walkers never clip waist-deep into the raised deck!)
    { cx: 25.4, cz: 14.0, hw: 6.7, hd: 10.2 },
    // Boiler Hall & 47m Chimney pedestal
    { cx: 33.1, cz: -38.5, hw: 8.2, hd: 6.2 },
    { cx: 22.67, cz: -35.25, hw: 4.8, hd: 4.8 },
  ];
  // Designated outer-gate non-motorized shared bike parking bay painted border (OUTSIDE South Gate beside Metro totem!)
  const bikeBayLines: [number, number, number, number][] = [
    [29.0, 50.6, 7.6, 0.14],
    [29.0, 52.2, 7.6, 0.14],
    [25.2, 51.4, 0.14, 1.74],
    [32.8, 51.4, 0.14, 1.74],
  ];
  for (const [bx, bz, bw, bd] of bikeBayLines) {
    const ln = new THREE.Mesh(new THREE.PlaneGeometry(bw, bd), matRoadPaint);
    ln.rotation.x = -Math.PI / 2;
    ln.position.set(bx, 0.11, bz);
    scene.add(ln);
  }
  for (const sb of streetPropBoxes) obstacleBoxes.push(sb);
  obstacleCircles.push(
    { cx: 2.75, cz: 2.05, r: 1.15 }, // Blan Bunny sculpture pedestal
    { cx: 7.4, cz: 28.0, r: 0.85 },  // Giant Gramophone sculpture
    { cx: -0.2, cz: -1.2, r: 3.65 }, // S10 TianHuang Tank
    { cx: 6.0, cz: -4.6, r: 3.65 }   // S10 NiShao Tank
  );

  // Colorful Tibetan-style Prayer Flags / Bunting Strings across alleys (seen in Douyin slide 12!)
  const flagColors = ['#ef4444', '#f59e0b', '#3b82f6', '#10b981', '#f8fafc'];
  const flagSpans: [[number, number, number], [number, number, number]][] = [
    [[-29, 5.2, 18], [-21, 5.2, 12]],
    [[-29, 5.2, 10], [-21, 5.2, 4]],
    [[-29, 5.2, 2], [-21, 5.2, -4]],
    [[8, 5.8, 22], [19, 5.8, 18]],
    [[8, 5.8, 8], [19, 5.8, 4]],
  ];
  for (const [p1, p2] of flagSpans) {
    const v1 = new THREE.Vector3(...p1);
    const v2 = new THREE.Vector3(...p2);
    for (let i = 1; i <= 11; i++) {
      const t = i / 12;
      const pos = v1.clone().lerp(v2, t);
      pos.y -= Math.sin(t * Math.PI) * 0.65; // Natural catenary sag
      const flag = new THREE.Mesh(
        new THREE.PlaneGeometry(0.45, 0.52),
        new THREE.MeshStandardMaterial({
          color: flagColors[i % flagColors.length],
          side: THREE.DoubleSide,
          roughness: 0.75,
        })
      );
      flag.position.copy(pos);
      flag.rotation.y = Math.atan2(v2.x - v1.x, v2.z - v1.z);
      scene.add(flag);
    }
  }

  // Warm Festoon Fairy-Light Garlands & Vintage Streetlamps (active at dusk & night)
  const fairyBulbMat = new THREE.MeshBasicMaterial({ color: '#ffdf85' });
  for (let z = -34; z <= 42; z += 5.5) {
    for (let x = 9.5; x <= 17.5; x += 2.0) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.14, 6, 6), fairyBulbMat);
      b.position.set(x, 5.5 - Math.abs(x - 13.5) * 0.08, z);
      nightGlowGroup.add(b);
    }
  }
  // Vintage warm glowing streetlamp globes strictly on open sidewalk curbs (zero canopy/planter/pergola collisions!)
  const lampPositions: [number, number][] = [
    [9.4, 30], [18.0, 20], [9.4, 4.2], [17.9, -21.2], [9.4, -29], [-12, -18.2], [-28.2, 21.5], [-28.2, -3.5],
  ];
  const lampHeadMat = new THREE.MeshBasicMaterial({ color: '#ffe49e' });
  for (const [lx, lz] of lampPositions) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 5.4, 8), matBlackSteel);
    pole.position.set(lx, 2.7, lz);
    scene.add(pole);
    obstacleCircles.push({ cx: lx, cz: lz, r: 0.35 });
    const globe = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 10), lampHeadMat);
    globe.position.set(lx, 5.55, lz);
    nightGlowGroup.add(globe);
  }
  // 4 strategic warm area point lights along key plazas for soft evening pools (GPU friendly!)
  const poolCoords: [number, number, number][] = [
    [14, 8, 16], // Five Silos & Culvert Plaza
    [2, 8, -32], // Zhuque Night Market
    [2, 9, -4],  // Twin Soap Tanks
    [-25, 7, 6], // Coffee Alley
  ];
  for (const [px, py, pz] of poolCoords) {
    const pl = new THREE.PointLight('#ffaa4c', 0, 36, 1.5);
    pl.position.set(px, py, pz);
    scene.add(pl);
    streetLampLights.push(pl);
  }

  return {
    clickableMeshes,
    storeWindowMats,
    storeHighlightRings,
    storeQueueBars,
    storeCongestionRings,
    storeLabelAnchors,
    nightGlowGroup,
    chimneyBeaconMat,
    chimneyUplights,
    chimneyWashMats,
    streetLampLights,
    redLanternMat,
    neonSignMats,
    obstacleBoxes,
    obstacleCircles,
    updateTraffic,
  };
}
