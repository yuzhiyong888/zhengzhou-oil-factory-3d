import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  STORES,
  STORE_MAP,
  STREET_EDGES,
  STREET_WAYPOINTS,
  type StoreNode,
} from '../data/oilFactoryData';
import type {
  RouteResult,
  SimParams,
  SimulationSnapshot,
  StoreHourlyMetrics,
} from '../engine/simulation';
import {
  buildOilFactoryWorld,
  type SolidBoxObstacle,
  type SolidCircleObstacle,
} from '../scene/buildOilFactoryWorld';
import { createBurgerMascot } from '../scene/createBurgerMascot';
import {
  createContactAOTexture,
  createSignTexture,
  createWoodPlanksPBR,
} from '../scene/textures';

export type CameraPreset = 'overview' | 'silos' | 'tanks' | 'chimney' | 'west_alley';

export interface SceneLayers {
  heatmap: boolean;
  crowd: boolean;
  labels: boolean;
  interventions: boolean;
}

interface OilFactorySceneProps {
  snapshot: SimulationSnapshot;
  /** Supports fractional hours like 17.0, 18.5 (18:30), 20.5 (20:30) for exact photographic lighting */
  displayHour: number;
  viewMode: 'baseline' | 'simulated';
  selectedStoreId: string | null;
  onSelectStore: (id: string | null) => void;
  activeRoute: RouteResult | null;
  layers: SceneLayers;
  droneCruise: boolean;
  onCancelDroneCruise: () => void;
  cameraPresetRequest: { preset: CameraPreset; seq: number } | null;
  focusStoreRequest: { storeId: string; seq: number } | null;
  customGlbUrl?: string | null;
  /** Street-level Burger Mascot roaming mode */
  roamMode?: boolean;
  firstPerson?: boolean;
  pauseRoamInput?: boolean;
  autoWalkRequest?: { seq: number } | null;
  teleportStoreRequest?: { storeId: string; seq: number } | null;
  onNearStoreChange?: (storeId: string | null) => void;
  onAutoWalkArrived?: (storeId: string) => void;
}

interface ProjectedLabel {
  id: string;
  code: string;
  shortName: string;
  x: number;
  y: number;
  visible: boolean;
  status: StoreHourlyMetrics['status'];
  zone: StoreNode['zone'];
  waitMins: number;
  entryRatePct: number;
  isOpen: boolean;
}

interface LightingKeyframe {
  hour: number;
  skyTop: THREE.Color;
  skyHorizon: THREE.Color;
  sunGlow: THREE.Color;
  fog: THREE.Color;
  fogDensity: number;
  sunPos: THREE.Vector3;
  sunColor: THREE.Color;
  sunInt: number;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiInt: number;
  nightFactor: number;
  bloomStrength: number;
  exposure: number;
}

const LIGHTING_KEYFRAMES: LightingKeyframe[] = [
  {
    hour: 10,
    skyTop: new THREE.Color('#3b82c4'),
    skyHorizon: new THREE.Color('#c8e2f5'),
    sunGlow: new THREE.Color('#fff5d6'),
    fog: new THREE.Color('#b8d4ea'),
    fogDensity: 0.0022,
    sunPos: new THREE.Vector3(62, 68, 42),
    sunColor: new THREE.Color('#fff9ed'),
    sunInt: 2.3,
    hemiSky: new THREE.Color('#dbeafe'),
    hemiGround: new THREE.Color('#7c6758'),
    hemiInt: 1.05,
    nightFactor: 0.0,
    bloomStrength: 0.08,
    exposure: 1.06,
  },
  {
    hour: 14,
    skyTop: new THREE.Color('#2d72b8'),
    skyHorizon: new THREE.Color('#bfdcf2'),
    sunGlow: new THREE.Color('#fff8e1'),
    fog: new THREE.Color('#b4cfe6'),
    fogDensity: 0.002,
    sunPos: new THREE.Vector3(24, 82, 48),
    sunColor: new THREE.Color('#fffaf0'),
    sunInt: 2.45,
    hemiSky: new THREE.Color('#e0f2fe'),
    hemiGround: new THREE.Color('#80695b'),
    hemiInt: 1.1,
    nightFactor: 0.0,
    bloomStrength: 0.08,
    exposure: 1.08,
  },
  {
    // 17:00 Golden Hour — crisp amber architectural sunlight casting long chimney, silo & roof-eave shadows!
    hour: 17,
    skyTop: new THREE.Color('#244a88'),
    skyHorizon: new THREE.Color('#f0a064'),
    sunGlow: new THREE.Color('#ffc775'),
    fog: new THREE.Color('#c99474'),
    fogDensity: 0.0016,
    sunPos: new THREE.Vector3(-82, 34, 52),
    sunColor: new THREE.Color('#ffbe6e'),
    sunInt: 2.75,
    hemiSky: new THREE.Color('#fde4c8'),
    hemiGround: new THREE.Color('#523a32'),
    hemiInt: 0.78,
    nightFactor: 0.25,
    bloomStrength: 0.16,
    exposure: 1.07,
  },
  {
    // 18:30 Blue Hour Dusk — pink-violet horizon, crisp red-brick detail + freshly lit neons!
    hour: 18.5,
    skyTop: new THREE.Color('#142047'),
    skyHorizon: new THREE.Color('#a45a7a'),
    sunGlow: new THREE.Color('#ff7b54'),
    fog: new THREE.Color('#34294a'),
    fogDensity: 0.0033,
    sunPos: new THREE.Vector3(-82, 12, 22),
    sunColor: new THREE.Color('#ff844b'),
    sunInt: 1.1,
    hemiSky: new THREE.Color('#93c5fd'),
    hemiGround: new THREE.Color('#4b3536'),
    hemiInt: 0.78,
    nightFactor: 0.78,
    bloomStrength: 0.38,
    exposure: 1.12,
  },
  {
    // 20:30 Night Peak — rich cobalt night sky (NOT dead black), warm chimney uplights & vibrant neons!
    hour: 20.5,
    skyTop: new THREE.Color('#091024'),
    skyHorizon: new THREE.Color('#1d2745'),
    sunGlow: new THREE.Color('#3b4c78'),
    fog: new THREE.Color('#111930'),
    fogDensity: 0.0036,
    sunPos: new THREE.Vector3(-35, 58, -32),
    sunColor: new THREE.Color('#93c5fd'),
    sunInt: 0.65,
    hemiSky: new THREE.Color('#7dd3fc'),
    hemiGround: new THREE.Color('#45302a'),
    hemiInt: 0.68,
    nightFactor: 1.0,
    bloomStrength: 0.44,
    exposure: 1.16,
  },
  {
    hour: 23,
    skyTop: new THREE.Color('#070c1c'),
    skyHorizon: new THREE.Color('#17203a'),
    sunGlow: new THREE.Color('#2c3a61'),
    fog: new THREE.Color('#0d1428'),
    fogDensity: 0.0038,
    sunPos: new THREE.Vector3(-25, 55, -36),
    sunColor: new THREE.Color('#93c5fd'),
    sunInt: 0.55,
    hemiSky: new THREE.Color('#60a5fa'),
    hemiGround: new THREE.Color('#3b2824'),
    hemiInt: 0.62,
    nightFactor: 1.0,
    bloomStrength: 0.46,
    exposure: 1.15,
  },
];

function sampleLighting(hour: number) {
  const kf = LIGHTING_KEYFRAMES;
  if (hour <= kf[0].hour) return kf[0];
  if (hour >= kf[kf.length - 1].hour) return kf[kf.length - 1];
  for (let i = 0; i < kf.length - 1; i++) {
    const a = kf[i];
    const b = kf[i + 1];
    if (hour >= a.hour && hour <= b.hour) {
      const t = (hour - a.hour) / (b.hour - a.hour);
      return {
        hour,
        skyTop: a.skyTop.clone().lerp(b.skyTop, t),
        skyHorizon: a.skyHorizon.clone().lerp(b.skyHorizon, t),
        sunGlow: a.sunGlow.clone().lerp(b.sunGlow, t),
        fog: a.fog.clone().lerp(b.fog, t),
        fogDensity: THREE.MathUtils.lerp(a.fogDensity, b.fogDensity, t),
        sunPos: a.sunPos.clone().lerp(b.sunPos, t),
        sunColor: a.sunColor.clone().lerp(b.sunColor, t),
        sunInt: THREE.MathUtils.lerp(a.sunInt, b.sunInt, t),
        hemiSky: a.hemiSky.clone().lerp(b.hemiSky, t),
        hemiGround: a.hemiGround.clone().lerp(b.hemiGround, t),
        hemiInt: THREE.MathUtils.lerp(a.hemiInt, b.hemiInt, t),
        nightFactor: THREE.MathUtils.lerp(a.nightFactor, b.nightFactor, t),
        bloomStrength: THREE.MathUtils.lerp(a.bloomStrength, b.bloomStrength, t),
        exposure: THREE.MathUtils.lerp(a.exposure, b.exposure, t),
      };
    }
  }
  return kf[2];
}

const CAMERA_PRESETS: Record<
  CameraPreset,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  // High cinematic 3/4 bird's-eye framing the entire 1:1 satellite footprint
  overview: { pos: [-14, 78, 108], target: [2, 3, 2] },
  // Street-level viral Douyin shot: frames ALL 5 "稷黍稻麦菽" silos + red lanterns + blue culvert pipes cleanly!
  silos: { pos: [-16, 9.5, 20], target: [26, 8.8, 14] },
  // Side-by-side framing of BOTH "天荒地老" & "你烧我燎" rusted tanks + golden crown + 47m Chimney behind!
  tanks: { pos: [-7, 10.5, 19], target: [3, 7.2, -3] },
  // Looking north-east framing the FULL Blender 47m Red-Brick Chimney (crown to base) + 1952 Sky-Blue Boiler Hall!
  chimney: { pos: [4.5, 16.5, 13.5], target: [26.0, 19.5, -36.5] },
  // Framing the 150m terracotta-end long hall + 荒荒岛 coffee alley + prayer flags
  west_alley: { pos: [-48, 22, 30], target: [-22, 4.5, 4] },
};

type AgentState = 'strolling' | 'browsing' | 'entering_shop' | 'inside_shop' | 'exiting_shop' | 'returning';

interface CrowdAgent {
  edgeIdx: number;
  t: number;
  speed: number;
  dir: 1 | -1;
  laneOffset: number;
  isColdStream: boolean;
  // Real shopping / browsing / shop-entry behavioral state
  state: AgentState;
  x: number;
  z: number;
  yaw: number;
  targetX: number;
  targetZ: number;
  lookX: number;
  lookZ: number;
  targetStoreId: string | null;
  stateTimer: number;
  cooldown: number;
  seed: number;
  heightScale: number;
}

export const OilFactoryScene: React.FC<OilFactorySceneProps> = ({
  snapshot,
  displayHour,
  viewMode,
  selectedStoreId,
  onSelectStore,
  activeRoute,
  layers,
  droneCruise,
  onCancelDroneCruise,
  cameraPresetRequest,
  focusStoreRequest,
  customGlbUrl,
  roamMode = false,
  firstPerson = false,
  pauseRoamInput = false,
  autoWalkRequest = null,
  teleportStoreRequest = null,
  onNearStoreChange,
  onAutoWalkArrived,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const customModelGroupRef = useRef<THREE.Group | null>(null);
  const [labels, setLabels] = useState<ProjectedLabel[]>([]);

  const snapshotRef = useRef(snapshot);
  const displayHourRef = useRef(displayHour);
  const viewModeRef = useRef(viewMode);
  const selectedIdRef = useRef(selectedStoreId);
  const layersRef = useRef(layers);
  const activeRouteRef = useRef(activeRoute);
  const droneCruiseRef = useRef(droneCruise);
  const onCancelCruiseRef = useRef(onCancelDroneCruise);
  const roamModeRef = useRef(roamMode);
  const firstPersonRef = useRef(firstPerson);
  const pauseRoamRef = useRef(pauseRoamInput);
  const onNearStoreRef = useRef(onNearStoreChange);
  const onAutoWalkArrivedRef = useRef(onAutoWalkArrived);

  snapshotRef.current = snapshot;
  displayHourRef.current = displayHour;
  viewModeRef.current = viewMode;
  selectedIdRef.current = selectedStoreId;
  layersRef.current = layers;
  activeRouteRef.current = activeRoute;
  droneCruiseRef.current = droneCruise;
  onCancelCruiseRef.current = onCancelDroneCruise;
  roamModeRef.current = roamMode;
  firstPersonRef.current = firstPerson;
  pauseRoamRef.current = pauseRoamInput;
  onNearStoreRef.current = onNearStoreChange;
  onAutoWalkArrivedRef.current = onAutoWalkArrived;

  // Player mascot persistent state across mode switches (spawns in center of East Main Boulevard)
  const playerStateRef = useRef({
    pos: new THREE.Vector3(13.5, 0.12, 41),
    yaw: 0, // 0 = looking North (-Z) up East Tree-Lined Avenue!
    pitch: 0.08,
    autoWalking: false,
    autoSegIdx: 0,
    autoSegT: 0,
    wasRoam: false,
  });

  const cameraGoalRef = useRef<{
    pos: THREE.Vector3;
    target: THREE.Vector3;
    active: boolean;
  }>({
    pos: new THREE.Vector3(...CAMERA_PRESETS.overview.pos),
    target: new THREE.Vector3(...CAMERA_PRESETS.overview.target),
    active: false,
  });

  useEffect(() => {
    if (!cameraPresetRequest) return;
    const p = CAMERA_PRESETS[cameraPresetRequest.preset];
    cameraGoalRef.current = {
      pos: new THREE.Vector3(...p.pos),
      target: new THREE.Vector3(...p.target),
      active: true,
    };
  }, [cameraPresetRequest]);

  useEffect(() => {
    if (!focusStoreRequest) return;
    const store = STORE_MAP[focusStoreRequest.storeId];
    if (!store) return;
    if (roamModeRef.current) {
      // In roam mode, teleport mascot right to that store's verified obstacle-free entrance spot!
      const [ex, , ez] = store.entrancePos;
      playerStateRef.current.pos.set(ex, 0.12, ez);
      playerStateRef.current.yaw = Math.atan2(ex - store.position[0], ez - store.position[2]);
      playerStateRef.current.autoWalking = false;
      return;
    }
    const [sx, , sz] = store.position;
    cameraGoalRef.current = {
      pos: new THREE.Vector3(sx + (sx >= 0 ? -22 : 22), 20, sz + 26),
      target: new THREE.Vector3(sx, 4.5, sz),
      active: true,
    };
  }, [focusStoreRequest]);

  useEffect(() => {
    if (!teleportStoreRequest) return;
    const store = STORE_MAP[teleportStoreRequest.storeId];
    if (!store) return;
    const [ex, , ez] = store.entrancePos;
    playerStateRef.current.pos.set(ex, 0.12, ez);
    playerStateRef.current.yaw = Math.atan2(ex - store.position[0], ez - store.position[2]);
    playerStateRef.current.autoWalking = false;
  }, [teleportStoreRequest]);

  useEffect(() => {
    if (!autoWalkRequest) return;
    const route = activeRouteRef.current;
    if (route && route.points.length >= 2) {
      playerStateRef.current.pos.set(route.points[0][0], 0.12, route.points[0][2]);
      playerStateRef.current.autoWalking = true;
      playerStateRef.current.autoSegIdx = 0;
      playerStateRef.current.autoSegT = 0;
    }
  }, [autoWalkRequest]);

  useEffect(() => {
    if (!activeRoute) return;
    const pts = activeRoute.points;
    if (pts.length >= 2) {
      const mid = pts[Math.floor(pts.length / 2)];
      cameraGoalRef.current = {
        pos: new THREE.Vector3(mid[0] - 20, 48, mid[2] + 48),
        target: new THREE.Vector3(mid[0], 2, mid[2]),
        active: true,
      };
    }
  }, [activeRoute]);

  // Load external photorealistic .glb / .gltf model if user/teammates import one
  useEffect(() => {
    const grp = customModelGroupRef.current;
    if (!grp) return;
    while (grp.children.length > 0) grp.remove(grp.children[0]);
    if (!customGlbUrl) return;

    const loader = new GLTFLoader();
    loader.load(
      customGlbUrl,
      (gltf) => {
        const root = gltf.scene;
        root.traverse((child) => {
          if ((child as THREE.Mesh).isMesh) {
            child.castShadow = true;
            child.receiveShadow = true;
          }
        });
        const box = new THREE.Box3().setFromObject(root);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);
        const maxHorizontal = Math.max(size.x, size.z, 0.001);
        // Normalize imported asset gracefully into courtyard/park scale if needed
        const targetSpan = maxHorizontal > 110 || maxHorizontal < 8 ? 36 / maxHorizontal : 1;
        root.scale.setScalar(targetSpan);
        const boxAfter = new THREE.Box3().setFromObject(root);
        const centerAfter = new THREE.Vector3();
        boxAfter.getCenter(centerAfter);
        root.position.set(-centerAfter.x, -boxAfter.min.y + 0.15, -centerAfter.z);
        grp.add(root);
      },
      undefined,
      () => {
        // Ignore broken file gracefully
      }
    );
  }, [customGlbUrl]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = container.clientWidth || 1280;
    const height = container.clientHeight || 760;

    // ==================== SCENE, RENDERER & PMREM IBL ====================
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2('#c98f6d', 0.0026);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.5, 520);
    camera.position.set(...CAMERA_PRESETS.overview.pos);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    container.appendChild(renderer.domElement);

    // Outdoor Sky-Dome PBR Environment Reflection (IBL) for realistic reflective glass, rusted tanks, copper & corrugated roofs!
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();
    const envDome = new THREE.Mesh(
      new THREE.SphereGeometry(50, 32, 20),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        vertexShader: `
          varying vec3 vDir;
          void main() {
            vDir = normalize(position);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          varying vec3 vDir;
          void main() {
            float y = vDir.y;
            vec3 sky = mix(vec3(0.95, 0.68, 0.48), vec3(0.24, 0.48, 0.82), pow(clamp(y, 0.0, 1.0), 0.52));
            vec3 ground = mix(vec3(0.32, 0.26, 0.23), vec3(0.14, 0.13, 0.14), clamp(-y * 2.0, 0.0, 1.0));
            vec3 col = y >= 0.0 ? sky : ground;
            vec3 sunDir = normalize(vec3(-0.75, 0.34, 0.48));
            float sd = max(dot(vDir, sunDir), 0.0);
            col += vec3(1.6, 1.1, 0.65) * pow(sd, 18.0);
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      })
    );
    envScene.add(envDome);
    const envRT = pmrem.fromScene(envScene, 0.02);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.72;
    envDome.geometry.dispose();
    (envDome.material as THREE.Material).dispose();

    // Cinematic Post-Processing (RenderPass + Real-Time GTAO Ambient Occlusion + High-Threshold Bloom + ACES OutputPass)
    const composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));

    const gtaoPass = new GTAOPass(scene, camera, width, height);
    gtaoPass.output = GTAOPass.OUTPUT.Default;
    gtaoPass.blendIntensity = 0.58;
    gtaoPass.updateGtaoMaterial({
      radius: 2.1,
      distanceExponent: 1.55,
      thickness: 2.4,
      scale: 1.0,
      samples: 12,
      distanceFallOff: 1.0,
    });
    gtaoPass.updatePdMaterial({
      lumaPhi: 10,
      depthPhi: 2,
      normalPhi: 3,
      radius: 6,
      rings: 2,
      samples: 12,
    });
    composer.addPass(gtaoPass);

    const bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.16, 0.48, 0.94);
    composer.addPass(bloomPass);
    composer.addPass(new OutputPass());
    const smaaPass = new SMAAPass(
      Math.round(width * renderer.getPixelRatio()),
      Math.round(height * renderer.getPixelRatio())
    );
    composer.addPass(smaaPass);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.065;
    controls.maxPolarAngle = Math.PI * 0.485;
    controls.minDistance = 12;
    controls.maxDistance = 195;
    controls.target.set(...CAMERA_PRESETS.overview.target);

    const cancelAutoMotion = () => {
      cameraGoalRef.current.active = false;
      if (droneCruiseRef.current) onCancelCruiseRef.current();
    };
    controls.addEventListener('start', cancelAutoMotion);

    // ==================== PHYSICAL ATMOSPHERIC GRADIENT SKY DOME ====================
    const skyUniforms = {
      uTopColor: { value: new THREE.Color('#2b528c') },
      uHorizonColor: { value: new THREE.Color('#f0a268') },
      uSunColor: { value: new THREE.Color('#ffbe6b') },
      uSunDir: { value: new THREE.Vector3(-0.7, 0.25, 0.45).normalize() },
    };
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: skyUniforms,
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uTopColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uSunColor;
        uniform vec3 uSunDir;
        varying vec3 vWorldPos;
        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }
        float vnoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
            mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
            f.y
          );
        }
        float fbm(vec2 p) {
          float v = 0.0;
          float a = 0.5;
          for (int i = 0; i < 4; i++) {
            v += a * vnoise(p);
            p = p * 2.04 + vec2(1.7, 9.2);
            a *= 0.5;
          }
          return v;
        }
        void main() {
          vec3 dir = normalize(vWorldPos);
          float h = clamp(dir.y, 0.0, 1.0);
          vec3 col = mix(uHorizonColor, uTopColor, pow(h, 0.54));
          float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
          col += uSunColor * pow(sunDot, 22.0) * 0.42;
          col += uSunColor * pow(sunDot, 220.0) * 0.72;
          // Soft aerial cirrus/cumulus cloud strata with warm sun-rim scattering
          if (dir.y > 0.03) {
            vec2 uv = dir.xz / (dir.y + 0.24) * 1.45;
            float n = fbm(uv + vec2(0.8, -0.4));
            float cloud = smoothstep(0.47, 0.78, n) * smoothstep(0.03, 0.22, dir.y) * (1.0 - smoothstep(0.75, 0.98, dir.y));
            vec3 cloudCol = mix(uHorizonColor * 1.12, uSunColor * 1.18, pow(sunDot, 3.0) * 0.75 + 0.15);
            col = mix(col, cloudCol, cloud * 0.46);
          }
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(260, 32, 20), skyMat);
    scene.add(skyDome);

    // ==================== PRIMARY SUN & HEMISPHERE LIGHTING ====================
    const hemiLight = new THREE.HemisphereLight('#fed7aa', '#6b483b', 0.92);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight('#ffba66', 2.55);
    sunLight.position.set(-82, 34, 52);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(4096, 4096);
    sunLight.shadow.camera.near = 15;
    sunLight.shadow.camera.far = 240;
    sunLight.shadow.camera.left = -68;
    sunLight.shadow.camera.right = 68;
    sunLight.shadow.camera.top = 68;
    sunLight.shadow.camera.bottom = -68;
    sunLight.shadow.bias = -0.00025;
    sunLight.shadow.normalBias = 0.022;
    scene.add(sunLight);

    // Subtle cool rim fill light so shadowed red-brick walls always show rich detail
    const fillLight = new THREE.DirectionalLight('#93c5fd', 0.35);
    fillLight.position.set(60, 40, -55);
    scene.add(fillLight);

    // ==================== BUILD 2.0 1:1 OIL FACTORY WORLD ====================
    const world = buildOilFactoryWorld(scene);

    // ==================== 3D GROUND HEATMAP LAYER ====================
    const heatCanvas = document.createElement('canvas');
    heatCanvas.width = 256;
    heatCanvas.height = 256;
    const heatCtx = heatCanvas.getContext('2d')!;
    const heatTex = new THREE.CanvasTexture(heatCanvas);
    const heatPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(102, 108),
      new THREE.MeshBasicMaterial({
        map: heatTex,
        transparent: true,
        opacity: 0.56,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    heatPlane.rotation.x = -Math.PI / 2;
    heatPlane.position.set(0, 0.2, 2);
    scene.add(heatPlane);

    function redrawHeatmap(snap: SimulationSnapshot, mode: 'baseline' | 'simulated') {
      heatCtx.clearRect(0, 0, 256, 256);
      for (const sc of snap.stores) {
        const m = mode === 'baseline' ? sc.currentBaseline : sc.currentSimulated;
        if (m.passersby <= 5) continue;
        const u = ((sc.store.position[0] + 51) / 102) * 256;
        const v = ((sc.store.position[2] + 52) / 108) * 256;
        const intensity = Math.min(1, m.entries / 70 + m.loadRatio * 0.28);
        const radius = 24 + intensity * 25;

        const grad = heatCtx.createRadialGradient(u, v, 2, u, v, radius);
        if (m.status === 'overloaded') {
          grad.addColorStop(0, `rgba(255, 50, 40, ${0.72 * intensity + 0.18})`);
          grad.addColorStop(0.5, `rgba(255, 130, 30, ${0.42 * intensity})`);
          grad.addColorStop(1, 'rgba(255, 130, 30, 0)');
        } else if (m.status === 'busy') {
          grad.addColorStop(0, `rgba(251, 146, 60, ${0.58 * intensity + 0.14})`);
          grad.addColorStop(0.5, `rgba(250, 204, 21, ${0.3 * intensity})`);
          grad.addColorStop(1, 'rgba(250, 204, 21, 0)');
        } else if (m.status === 'healthy') {
          grad.addColorStop(0, `rgba(16, 185, 129, ${0.52 * intensity + 0.16})`);
          grad.addColorStop(0.5, `rgba(56, 189, 248, ${0.26 * intensity})`);
          grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
        } else {
          grad.addColorStop(0, 'rgba(56, 189, 248, 0.24)');
          grad.addColorStop(0.6, 'rgba(30, 64, 175, 0.12)');
          grad.addColorStop(1, 'rgba(30, 64, 175, 0)');
        }
        heatCtx.fillStyle = grad;
        heatCtx.beginPath();
        heatCtx.arc(u, v, radius, 0, Math.PI * 2);
        heatCtx.fill();
      }
      heatTex.needsUpdate = true;
    }

    // ==================== WHAT-IF INTERVENTION 3D PROPS ====================
    const interventionsGroup = new THREE.Group();
    scene.add(interventionsGroup);

    // 1) Realistic Industrial Wayfinding Guide Strips & Vintage Iron Signposts
    const neonCorridorGroup = new THREE.Group();
    const wpMap = Object.fromEntries(STREET_WAYPOINTS.map((w) => [w.id, w]));
    const neonStripMat = new THREE.MeshBasicMaterial({
      color: '#fbbf24',
      transparent: true,
      opacity: 0.82,
    });
    const signpostPoleMat = new THREE.MeshStandardMaterial({
      color: '#27272a',
      roughness: 0.5,
      metalness: 0.75,
    });
    const signpostPlaqueTex = createSignTexture('← 文创冷巷 · 导视', {
      width: 256,
      height: 80,
      bg: '#451a03',
      border: '#f59e0b',
      color: '#fef3c7',
      glow: '#f97316',
      fontSize: 28,
    });
    const signpostPlaqueMat = new THREE.MeshStandardMaterial({
      map: signpostPlaqueTex,
      emissiveMap: signpostPlaqueTex,
      emissive: new THREE.Color('#f59e0b'),
      emissiveIntensity: 0.85,
      roughness: 0.45,
    });

    const signpostCircles: SolidCircleObstacle[] = [];
    for (const edge of STREET_EDGES) {
      if (!edge.isColdCorridor) continue;
      const a = wpMap[edge.from].pos;
      const b = wpMap[edge.to].pos;
      const va = new THREE.Vector3(a[0], 0.24, a[2]);
      const vb = new THREE.Vector3(b[0], 0.24, b[2]);
      const len = va.distanceTo(vb);
      const mid = va.clone().add(vb).multiplyScalar(0.5);

      // Warm recessed brass/amber ground light strip flush on pavement
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.05, len * 0.92), neonStripMat);
      strip.position.copy(mid);
      strip.lookAt(vb);
      neonCorridorGroup.add(strip);

      // Place vintage iron wayfinding signpost strictly on perpendicular sidewalk shoulder (never on road!)
      const isEastWest = Math.abs(vb.x - va.x) >= Math.abs(vb.z - va.z);
      const signX = isEastWest ? mid.x : mid.x + 2.5;
      const signZ = isEastWest ? mid.z + (mid.z >= 0 ? 2.6 : -2.6) : mid.z;
      signpostCircles.push({ cx: signX, cz: signZ, r: 0.42 });

      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 3.4, 8), signpostPoleMat);
      pole.position.set(signX, 1.7, signZ);
      pole.castShadow = true;
      neonCorridorGroup.add(pole);

      const plaque = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.55, 0.1), signpostPlaqueMat);
      plaque.position.set(signX, 2.95, signZ);
      if (!isEastWest) plaque.rotation.y = Math.PI / 2;
      neonCorridorGroup.add(plaque);

      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.18, 8, 8),
        new THREE.MeshBasicMaterial({ color: '#fde68a' })
      );
      bulb.position.set(signX, 3.48, signZ);
      neonCorridorGroup.add(bulb);
    }
    interventionsGroup.add(neonCorridorGroup);

    const coldAlleyLight = new THREE.PointLight('#fbbf24', 0, 44, 1.4);
    coldAlleyLight.position.set(-24, 9, 2);
    scene.add(coldAlleyLight);

    // 2) Cross-Coupon Parabolic OD Diversion Arcs (Hotspots -> Cold Gems)
    const odArcGroup = new THREE.Group();
    const odPairs: [string, string][] = [
      ['S03', 'S09'], // 烟囱朱雀夜市 -> 非遗手作工坊
      ['S04', 'S11'], // 白塔民谣酒馆 -> 北区旧物仓
      ['S05', 'S10'], // 五谷筒仓市集 -> 天荒地老双子罐
      ['S05', 'S08'], // 五谷筒仓市集 -> 长厂房文创仓
      ['S01', 'S12'], // 郑州打卡墙 -> 旧铁轨旅拍馆
    ];
    const odCurves: THREE.QuadraticBezierCurve3[] = [];
    const odBeads: THREE.Mesh[] = [];
    const odArcMat = new THREE.MeshBasicMaterial({
      color: '#fbbf24',
      transparent: true,
      opacity: 0.72,
    });
    const odBeadMat = new THREE.MeshBasicMaterial({ color: '#fffbeb' });

    for (const [fromId, toId] of odPairs) {
      const a = STORE_MAP[fromId].position;
      const b = STORE_MAP[toId].position;
      const start = new THREE.Vector3(a[0], 5.5, a[2]);
      const end = new THREE.Vector3(b[0], 5.5, b[2]);
      const ctrl = start.clone().add(end).multiplyScalar(0.5);
      ctrl.y = 22;
      const curve = new THREE.QuadraticBezierCurve3(start, ctrl, end);
      odCurves.push(curve);

      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 32, 0.16, 6, false), odArcMat);
      odArcGroup.add(tube);

      const bead = new THREE.Mesh(new THREE.SphereGeometry(0.62, 10, 10), odBeadMat);
      odArcGroup.add(bead);
      odBeads.push(bead);
    }
    interventionsGroup.add(odArcGroup);

    // 3) Realistic Vintage Timber Folk Stage (双子罐) & Canvas Craft Stalls (西巷非遗微市集)
    const stagePlanks = createWoodPlanksPBR(2, 2);
    const stageAOTex = createContactAOTexture();
    const stageAOMat = new THREE.MeshBasicMaterial({
      map: stageAOTex,
      transparent: true,
      opacity: 0.7,
      depthWrite: false,
    });
    const stageWoodMat = new THREE.MeshStandardMaterial({
      map: stagePlanks.map,
      bumpMap: stagePlanks.bumpMap,
      bumpScale: 0.14,
      roughness: 0.84,
    });
    const stageTrimMat = new THREE.MeshStandardMaterial({ color: '#27272a', roughness: 0.45, metalness: 0.75 });
    const warmBulbMat = new THREE.MeshBasicMaterial({ color: '#fde68a' });

    function createRealisticFolkStage(labelText: string): THREE.Group {
      const g = new THREE.Group();
      const ao = new THREE.Mesh(new THREE.PlaneGeometry(10.5, 8.5), stageAOMat);
      ao.rotation.x = -Math.PI / 2;
      ao.position.y = 0.14;
      g.add(ao);

      // Raised weathered wooden deck + front steps
      const deck = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.65, 5.4), stageWoodMat);
      deck.position.y = 0.33;
      deck.castShadow = true;
      deck.receiveShadow = true;
      g.add(deck);

      const step = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.32, 0.8), stageWoodMat);
      step.position.set(0, 0.16, 3.0);
      g.add(step);

      // Industrial black steel lighting gantry truss
      for (const px of [-3.3, 3.3]) {
        for (const pz of [-2.3, 2.3]) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 4.2, 8), stageTrimMat);
          post.position.set(px, 2.4, pz);
          post.castShadow = true;
          g.add(post);
        }
      }
      const topFront = new THREE.Mesh(new THREE.BoxGeometry(7.0, 0.18, 0.18), stageTrimMat);
      topFront.position.set(0, 4.45, 2.3);
      g.add(topFront);
      const topBack = topFront.clone();
      topBack.position.set(0, 4.45, -2.3);
      g.add(topBack);

      // Warm Edison festoon string bulbs across gantry
      for (let bx = -2.8; bx <= 2.8; bx += 0.8) {
        const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 6), warmBulbMat);
        b1.position.set(bx, 4.28, 2.3);
        g.add(b1);
        const b2 = b1.clone();
        b2.position.set(bx, 4.28, -2.3);
        g.add(b2);
      }

      // Vintage PA speaker stacks + wooden backdrop + mic stand
      const backdrop = new THREE.Mesh(
        new THREE.BoxGeometry(5.6, 2.4, 0.22),
        new THREE.MeshStandardMaterial({ color: '#7c2d12', roughness: 0.82 })
      );
      backdrop.position.set(0, 1.85, -2.1);
      backdrop.castShadow = true;
      g.add(backdrop);

      for (const sx of [-2.7, 2.7]) {
        const spk = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.35, 0.65), stageTrimMat);
        spk.position.set(sx, 1.32, 1.4);
        spk.castShadow = true;
        g.add(spk);
      }

      const bTex = createSignTexture(labelText, {
        width: 384,
        height: 96,
        bg: '#451a03',
        border: '#f59e0b',
        color: '#fef3c7',
        glow: '#f97316',
        fontSize: 32,
      });
      const signMat = new THREE.MeshStandardMaterial({
        map: bTex,
        emissiveMap: bTex,
        emissive: new THREE.Color('#f59e0b'),
        emissiveIntensity: 0.75,
      });
      const badge = new THREE.Mesh(new THREE.BoxGeometry(5.4, 1.15, 0.16), signMat);
      badge.position.set(0, 4.95, 2.3);
      g.add(badge);

      const stageLight = new THREE.PointLight('#fbbf24', 18, 16, 1.6);
      stageLight.position.set(0, 4.0, 0.5);
      g.add(stageLight);
      return g;
    }

    function createRealisticCraftMarket(labelText: string): THREE.Group {
      const g = new THREE.Group();
      const canvasMat = new THREE.MeshStandardMaterial({ color: '#f5ebd6', roughness: 0.85 });
      const tableGlowMat = new THREE.MeshStandardMaterial({
        color: '#fde68a',
        emissive: new THREE.Color('#f59e0b'),
        emissiveIntensity: 0.55,
      });

      const baseDeck = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.25, 4.6), stageWoodMat);
      baseDeck.position.y = 0.13;
      baseDeck.receiveShadow = true;
      g.add(baseDeck);

      // 3 cozy timber-and-cream-canvas artisan stalls with red lanterns
      for (const ox of [-3.1, 0, 3.1]) {
        const stall = new THREE.Group();
        stall.position.set(ox, 0.25, 0);
        for (const px of [-1.15, 1.15]) {
          for (const pz of [-1.1, 1.1]) {
            const p = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.4, 0.1), stageWoodMat);
            p.position.set(px, 1.2, pz);
            stall.add(p);
          }
        }
        const canopy = new THREE.Mesh(new THREE.ConeGeometry(1.85, 0.85, 4), canvasMat);
        canopy.rotation.y = Math.PI / 4;
        canopy.position.y = 2.75;
        canopy.castShadow = true;
        stall.add(canopy);

        const counter = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.9, 0.95), stageWoodMat);
        counter.position.set(0, 0.45, 0.2);
        stall.add(counter);

        const displayTop = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.12, 0.75), tableGlowMat);
        displayTop.position.set(0, 0.94, 0.2);
        stall.add(displayTop);

        const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), world.redLanternMat);
        lantern.position.set(0, 2.15, 1.12);
        stall.add(lantern);

        g.add(stall);
      }

      const bTex = createSignTexture(labelText, {
        width: 384,
        height: 96,
        bg: '#7c2d12',
        border: '#fbbf24',
        color: '#fffbeb',
        glow: '#f59e0b',
        fontSize: 32,
      });
      const badge = new THREE.Mesh(
        new THREE.BoxGeometry(5.4, 1.1, 0.16),
        new THREE.MeshStandardMaterial({
          map: bTex,
          emissiveMap: bTex,
          emissive: new THREE.Color('#f59e0b'),
          emissiveIntensity: 0.7,
        })
      );
      badge.position.set(0, 3.85, 1.2);
      g.add(badge);

      const marketLight = new THREE.PointLight('#fbbf24', 16, 15, 1.6);
      marketLight.position.set(0, 3.5, 0.8);
      g.add(marketLight);
      return g;
    }

    // Placed in dedicated open courtyard bays completely clear of every walking street & doorway!
    const tanksPopup = createRealisticFolkStage('双子罐 · 民谣木舞台');
    tanksPopup.position.set(1.5, 0, 18.5);
    interventionsGroup.add(tanksPopup);
    const tanksPopupBox: SolidBoxObstacle = { cx: 1.5, cz: 18.8, hw: 3.9, hd: 3.3 };

    const northPopup = createRealisticCraftMarket('西巷 · 非遗手作市集');
    northPopup.position.set(-16.5, 0, -25.0);
    interventionsGroup.add(northPopup);
    const northPopupBox: SolidBoxObstacle = { cx: -16.5, cz: -25.0, hw: 5.0, hd: 2.5 };

    // ==================== 3D NAVIGATION ROUTE OVERLAY ====================
    const routeGroup = new THREE.Group();
    scene.add(routeGroup);
    let routeCurve: THREE.CatmullRomCurve3 | null = null;
    let routeBeacon: THREE.Mesh | null = null;
    let lastRouteKey = '';

    function syncRouteGeometry(route: RouteResult | null) {
      const key = route ? `${route.fromId}->${route.toId}` : '';
      if (key === lastRouteKey) return;
      lastRouteKey = key;

      while (routeGroup.children.length > 0) routeGroup.remove(routeGroup.children[0]);
      routeCurve = null;
      routeBeacon = null;

      if (!route || route.points.length < 2) return;
      // Crisp piecewise-linear corner rounding so 3D route ribbon NEVER bows out into corners/walls!
      const vecs: THREE.Vector3[] = [];
      for (let i = 0; i < route.points.length; i++) {
        const cur = new THREE.Vector3(route.points[i][0], 0.42, route.points[i][2]);
        if (i > 0 && i < route.points.length - 1) {
          const prev = new THREE.Vector3(route.points[i - 1][0], 0.42, route.points[i - 1][2]);
          const next = new THREE.Vector3(route.points[i + 1][0], 0.42, route.points[i + 1][2]);
          const dPrev = cur.distanceTo(prev);
          const dNext = cur.distanceTo(next);
          if (dPrev > 1.8 && dNext > 1.8) {
            vecs.push(cur.clone().lerp(prev, Math.min(0.25, 1.1 / dPrev)));
            vecs.push(cur);
            vecs.push(cur.clone().lerp(next, Math.min(0.25, 1.1 / dNext)));
            continue;
          }
        }
        vecs.push(cur);
      }
      routeCurve = new THREE.CatmullRomCurve3(vecs, false, 'centripetal', 0.15);
      routeGroup.add(
        new THREE.Mesh(
          new THREE.TubeGeometry(routeCurve, 72, 0.28, 10, false),
          new THREE.MeshBasicMaterial({ color: '#34d399' })
        )
      );
      routeGroup.add(
        new THREE.Mesh(
          new THREE.TubeGeometry(routeCurve, 72, 0.56, 10, false),
          new THREE.MeshBasicMaterial({
            color: '#10b981',
            transparent: true,
            opacity: 0.25,
            depthWrite: false,
          })
        )
      );
      routeBeacon = new THREE.Mesh(
        new THREE.SphereGeometry(0.68, 14, 14),
        new THREE.MeshBasicMaterial({ color: '#ecfdf5' })
      );
      routeGroup.add(routeBeacon);
    }

    // ==================== OPTIONAL EXTERNAL .GLB MODEL MOUNT GROUP ====================
    const customModelGroup = new THREE.Group();
    scene.add(customModelGroup);
    customModelGroupRef.current = customModelGroup;

    // ==================== PLAYER 3D BURGER MASCOT (STREET ROAM HERO) ====================
    const playerMascot = createBurgerMascot();
    playerMascot.root.position.copy(playerStateRef.current.pos);
    playerMascot.root.rotation.y = Math.PI; // Facing North (-Z)
    playerMascot.root.visible = false;
    scene.add(playerMascot.root);

    // Keyboard & mouse-look handlers for Street Roam mode
    const roamKeys = new Set<string>();
    const isTypingElement = (el: EventTarget | null) => {
      const tag = (el as HTMLElement | null)?.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
    };
    const onRoamKeyDown = (e: KeyboardEvent) => {
      if (isTypingElement(e.target)) return;
      roamKeys.add(e.code);
    };
    const onRoamKeyUp = (e: KeyboardEvent) => {
      roamKeys.delete(e.code);
    };
    window.addEventListener('keydown', onRoamKeyDown);
    window.addEventListener('keyup', onRoamKeyUp);

    let isLookDragging = false;
    let lastLookX = 0;
    let lastLookY = 0;
    const onRoamPointerMove = (e: PointerEvent) => {
      if (!roamModeRef.current || !isLookDragging || pauseRoamRef.current) return;
      const dx = e.clientX - lastLookX;
      const dy = e.clientY - lastLookY;
      lastLookX = e.clientX;
      lastLookY = e.clientY;
      playerStateRef.current.yaw -= dx * 0.0055;
      playerStateRef.current.pitch = THREE.MathUtils.clamp(
        playerStateRef.current.pitch + dy * 0.004,
        -0.32,
        0.48
      );
    };

    const resolveStreetCollision = (nx: number, nz: number, radius = 0.82): [number, number] => {
      let cx = THREE.MathUtils.clamp(nx, -42.2, 41.5);
      let cz = THREE.MathUtils.clamp(nz, -42.5, 47.5);

      const pushOutOfBox = (b: SolidBoxObstacle) => {
        const halfW = b.hw + radius;
        const halfD = b.hd + radius;
        const dx = cx - b.cx;
        const dz = cz - b.cz;
        if (Math.abs(dx) < halfW && Math.abs(dz) < halfD) {
          const overlapX = halfW - Math.abs(dx);
          const overlapZ = halfD - Math.abs(dz);
          if (overlapX < overlapZ) {
            cx += dx >= 0 ? overlapX : -overlapX;
          } else {
            cz += dz >= 0 ? overlapZ : -overlapZ;
          }
        }
      };

      const pushOutOfCircle = (c: SolidCircleObstacle) => {
        const minR = c.r + radius;
        const dx = cx - c.cx;
        const dz = cz - c.cz;
        const dist = Math.hypot(dx, dz);
        if (dist < minR) {
          if (dist < 0.001) {
            cx += minR;
          } else {
            const push = minR - dist;
            cx += (dx / dist) * push;
            cz += (dz / dist) * push;
          }
        }
      };

      // Two relaxation passes guarantee clean corner sliding without penetration
      for (let pass = 0; pass < 2; pass++) {
        for (const b of world.obstacleBoxes) pushOutOfBox(b);
        if (interventionsGroup.visible && tanksPopup.visible) pushOutOfBox(tanksPopupBox);
        if (interventionsGroup.visible && northPopup.visible) pushOutOfBox(northPopupBox);
        for (const c of world.obstacleCircles) pushOutOfCircle(c);
        if (interventionsGroup.visible && neonCorridorGroup.visible) {
          for (const sc of signpostCircles) pushOutOfCircle(sc);
        }
        cx = THREE.MathUtils.clamp(cx, -42.2, 41.5);
        cz = THREE.MathUtils.clamp(cz, -42.5, 47.5);
      }
      return [cx, cz];
    };

    // ==================== ANIMATED 3D PEDESTRIAN FIGURES (260 REALISTIC ARCHITECTURAL-SCALE VISITORS) ====================
    const CROWD_COUNT = 260;
    const legLGeo = new THREE.CylinderGeometry(0.065, 0.055, 0.68, 6);
    legLGeo.translate(-0.085, 0.34, 0);
    const legRGeo = new THREE.CylinderGeometry(0.065, 0.055, 0.68, 6);
    legRGeo.translate(0.085, 0.34, 0);
    const torsoGeo = new THREE.CylinderGeometry(0.18, 0.15, 0.64, 8);
    torsoGeo.translate(0, 0.96, 0);
    const headGeo = new THREE.SphereGeometry(0.125, 8, 8);
    headGeo.translate(0, 1.42, 0);
    const crowdGeo = mergeGeometries([legLGeo, legRGeo, torsoGeo, headGeo]) ?? torsoGeo;
    const crowdMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.90,
      metalness: 0.02,
      emissive: new THREE.Color('#141414'),
      emissiveIntensity: 0.05,
    });
    const crowdMesh = new THREE.InstancedMesh(crowdGeo, crowdMat, CROWD_COUNT);
    crowdMesh.castShadow = true;
    crowdMesh.receiveShadow = true;
    scene.add(crowdMesh);

    const hotEdgeIndices: number[] = [];
    const coldEdgeIndices: number[] = [];
    STREET_EDGES.forEach((e, idx) => {
      if (e.isColdCorridor) coldEdgeIndices.push(idx);
      else hotEdgeIndices.push(idx);
    });

    // Collision-checked line-of-sight helper so visitors NEVER cut diagonally through buildings, tanks, stalls, or walls!
    const isPointBlocked = (px: number, pz: number, r = 0.42): boolean => {
      for (const b of world.obstacleBoxes) {
        if (Math.abs(px - b.cx) < b.hw + r && Math.abs(pz - b.cz) < b.hd + r) return true;
      }
      if (interventionsGroup.visible && tanksPopup.visible) {
        if (Math.abs(px - tanksPopupBox.cx) < tanksPopupBox.hw + r && Math.abs(pz - tanksPopupBox.cz) < tanksPopupBox.hd + r) {
          return true;
        }
      }
      if (interventionsGroup.visible && northPopup.visible) {
        if (Math.abs(px - northPopupBox.cx) < northPopupBox.hw + r && Math.abs(pz - northPopupBox.cz) < northPopupBox.hd + r) {
          return true;
        }
      }
      for (const c of world.obstacleCircles) {
        if (Math.hypot(px - c.cx, pz - c.cz) < c.r + r) return true;
      }
      return false;
    };

    const hasClearPath = (x0: number, z0: number, x1: number, z1: number): boolean => {
      const steps = 6;
      for (let s = 1; s < steps; s++) {
        const u = s / steps;
        if (isPointBlocked(x0 + (x1 - x0) * u, z0 + (z1 - z0) * u, 0.36)) return false;
      }
      return true;
    };

    // 100% Collision-Verified Doorway Aprons (doorFront = strictly OUTSIDE building face; inside = straight 1.1m across doorway!)
    // Open-air destinations stand strictly in verified obstacle-free aprons (NEVER inside walls, tanks, or raised decks!)
    const SHOP_DOORWAYS: Record<
      string,
      { doorFront: [number, number]; inside: [number, number]; openAir?: boolean; spreadX?: number; spreadZ?: number }
    > = {
      S01: { doorFront: [-2.0, 36.2], inside: [-2.0, 36.6], openAir: true, spreadX: 3.2, spreadZ: 0.5 }, // 郑州打卡墙前坪
      S02: { doorFront: [18.5, 30.0], inside: [19.8, 30.0] },                                            // 香皂记忆馆西门外→入内
      S03: { doorFront: [8.8, -34.0], inside: [8.4, -34.0], openAir: true, spreadX: 0.6, spreadZ: 2.2 }, // 朱雀夜市东口逛吃
      S04: { doorFront: [-3.0, -19.8], inside: [-3.0, -21.2] },                                          // 白塔民谣酒馆南门
      S05: { doorFront: [17.8, 14.0], inside: [18.1, 14.0], openAir: true, spreadX: 0.4, spreadZ: 4.2 }, // 五谷筒仓栈道台阶前
      S06: { doorFront: [17.8, -9.0], inside: [19.2, -9.0] },                                            // 穹庐艺术中心西拱门
      S07: { doorFront: [-27.6, 13.0], inside: [-29.0, 13.0] },                                          // 荒荒岛咖啡巷东门
      S08: { doorFront: [-21.8, 11.0], inside: [-20.5, 11.0] },                                          // 长厂房文创仓西门
      S09: { doorFront: [-29.2, -13.2], inside: [-30.6, -13.2] },                                        // 非遗手作工坊东门
      S10: { doorFront: [2.8, 6.2], inside: [2.8, 5.8], openAir: true, spreadX: 2.6, spreadZ: 0.6 },     // 双子罐布兰兔前坪
      S11: { doorFront: [-19.2, -28.8], inside: [-19.2, -30.2] },                                        // 北区旧物仓(大白鹅)南门
      S12: { doorFront: [-28.2, 33.5], inside: [-29.6, 33.5] },                                          // 旧铁轨旅拍馆东门
    };

    // Street-level market carts, viral storefronts & photo-spot browsing magnets (100% obstacle-free standing spots!)
    const BROWSE_SPOTS: { x: number; z: number; lookX: number; lookZ: number }[] = [
      { x: -6.4, z: 15.8, lookX: -8.35, lookZ: 16.0 },  // Candy star 潮玩社门前
      { x: -6.8, z: 5.8, lookX: -8.6, lookZ: 5.8 },     // 欢竹间门前
      { x: -26.8, z: 12.0, lookX: -28.6, lookZ: 12.0 }, // 晃晃咖啡门前
      { x: -22.8, z: 15.0, lookX: -21.2, lookZ: 15.0 }, // 岁可 / 玖月花店门前
      { x: 2.8, z: 5.6, lookX: 2.75, lookZ: 2.05 },     // 布兰兔雕塑打卡
      { x: -2.0, z: 6.2, lookX: -2.1, lookZ: 2.4 },     // 我在郑州很想你红心
      { x: -4.4, z: 24.5, lookX: -6.4, lookZ: 24.5 },   // 中庭条纹市集推车
      { x: -4.2, z: 20.2, lookX: -6.2, lookZ: 20.2 },   // 中庭条纹市集推车2
      { x: 3.9, z: 24.8, lookX: 5.8, lookZ: 24.8 },     // 东侧市集推车
      { x: 9.8, z: 28.0, lookX: 7.4, lookZ: 28.0 },     // 巨型彩绘留声机打卡
      { x: -10.2, z: 38.6, lookX: -10.2, lookZ: 41.0 }, // 网红诗墙柱打卡
    ];

    const agents: CrowdAgent[] = Array.from({ length: CROWD_COUNT }, (_, i) => {
      const isColdStream = i >= 165;
      const pool = isColdStream ? coldEdgeIndices : hotEdgeIndices;
      const edgeIdx = pool[i % pool.length];
      const edge = STREET_EDGES[edgeIdx];
      const a = wpMap[edge.from].pos;
      const b = wpMap[edge.to].pos;
      const t = (i * 0.137) % 1;
      const sideSign = i % 2 === 0 ? 1 : -1;
      const laneMag = 0.75 + ((i * 17) % 5) * 0.22;
      const segDx = b[0] - a[0];
      const segDz = b[2] - a[2];
      const segLen = Math.max(0.01, Math.hypot(segDx, segDz));
      const [sx, sz] = resolveStreetCollision(
        THREE.MathUtils.lerp(a[0], b[0], t) + (-segDz / segLen) * sideSign * laneMag,
        THREE.MathUtils.lerp(a[2], b[2], t) + (segDx / segLen) * sideSign * laneMag,
        0.38
      );

      // Pre-seed ~35% of crowd browsing stalls or mingling in verified obstacle-free shop aprons on Frame 0!
      let state: AgentState = 'strolling';
      let x = sx;
      let z = sz;
      let targetX = sx;
      let targetZ = sz;
      let lookX = sx;
      let lookZ = sz;
      let targetStoreId: string | null = null;
      let stateTimer = 0;

      if (i % 5 === 1) {
        const spot = BROWSE_SPOTS[i % BROWSE_SPOTS.length];
        const [bx, bz] = resolveStreetCollision(
          spot.x + Math.sin(i * 3.7) * 0.65,
          spot.z + Math.cos(i * 5.1) * 0.65,
          0.38
        );
        state = 'browsing';
        x = bx;
        z = bz;
        targetX = bx;
        targetZ = bz;
        lookX = spot.lookX;
        lookZ = spot.lookZ;
        stateTimer = 2.0 + (i % 6) * 1.1;
      } else if (i % 5 === 2) {
        const storeIds = Object.keys(SHOP_DOORWAYS);
        const sid = storeIds[i % storeIds.length];
        const dw = SHOP_DOORWAYS[sid];
        targetStoreId = sid;
        if (dw.openAir) {
          const [ox, oz] = resolveStreetCollision(
            dw.inside[0] + Math.sin(i * 2.3) * (dw.spreadX ?? 1.0),
            dw.inside[1] + Math.cos(i * 4.1) * (dw.spreadZ ?? 1.0),
            0.38
          );
          state = 'inside_shop';
          x = ox;
          z = oz;
          targetX = ox;
          targetZ = oz;
          lookX = STORE_MAP[sid].position[0];
          lookZ = STORE_MAP[sid].position[2];
          stateTimer = 3.0 + (i % 7) * 1.4;
        } else {
          // Spawn right outside the real shop doorway stepping in!
          state = 'entering_shop';
          x = dw.doorFront[0];
          z = dw.doorFront[1];
          targetX = dw.inside[0];
          targetZ = dw.inside[1];
          lookX = dw.inside[0];
          lookZ = dw.inside[1];
        }
      }

      return {
        edgeIdx,
        t,
        speed: 0.085 + ((i * 19) % 10) * 0.011,
        dir: i % 2 === 0 ? 1 : -1,
        laneOffset: sideSign * laneMag,
        isColdStream,
        state,
        x,
        z,
        yaw: Math.atan2(lookX - x || segDx, lookZ - z || segDz),
        targetX,
        targetZ,
        lookX,
        lookZ,
        targetStoreId,
        stateTimer,
        cooldown: 2.0 + (i % 9) * 1.2,
        seed: i * 1.618,
        heightScale: 0.92 + ((i * 13) % 7) * 0.026,
      };
    });

    const dummy = new THREE.Object3D();
    // Grounded real-world visitor coat tones (subtle warm terracotta/camel on hot spine vs slate-denim/sage on diverted alleys)
    const colorHot = new THREE.Color('#c86a42');
    const colorWarm = new THREE.Color('#c9a87c');
    const colorColdFlow = new THREE.Color('#5a7a94');
    const colorDiverted = new THREE.Color('#548774');

    // ==================== RAYCASTING CLICK SELECTION ====================
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;

    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
      if (roamModeRef.current) {
        isLookDragging = true;
        lastLookX = e.clientX;
        lastLookY = e.clientY;
      }
    };
    const onPointerUp = (e: PointerEvent) => {
      isLookDragging = false;
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(world.clickableMeshes, false);
      if (hits.length > 0) {
        const sid = hits[0].object.userData?.storeId as string | undefined;
        if (sid) onSelectStore(sid);
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointermove', onRoamPointerMove);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 1280;
      const h = container.clientHeight || 760;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      composer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    // ==================== MAIN ANIMATION LOOP ====================
    let rafId = 0;
    const clock = new THREE.Clock();
    let labelTick = 0;
    let lastHeatSig = '';
    let droneAngle = 0.25;
    let lastNearStoreId: string | null = null;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.elapsedTime;

      const snap = snapshotRef.current;
      const curHour = displayHourRef.current;
      const mode = viewModeRef.current;
      const activeParams: SimParams =
        mode === 'baseline'
          ? { neonWayfinding: 0, crossCoupon: 0, popupAnchor: 'none', nightExtension: false }
          : snap.params;
      const curLayers = layersRef.current;
      const isRoam = roamModeRef.current;
      const ps = playerStateRef.current;

      // 1) Street Roam Mode (Burger Mascot WASD / Auto-Walk) vs Bird's-Eye Camera
      if (isRoam) {
        controls.enabled = false;
        ps.wasRoam = true;
        playerMascot.root.visible = !firstPersonRef.current;

        let moveX = 0;
        let moveZ = 0;
        let speedRatio = 0;

        if (!pauseRoamRef.current) {
          // Manual WASD input cancels auto-walk immediately so player always has full control
          const forwardIn =
            (roamKeys.has('KeyW') || roamKeys.has('ArrowUp') ? 1 : 0) -
            (roamKeys.has('KeyS') || roamKeys.has('ArrowDown') ? 1 : 0);
          const rightIn =
            (roamKeys.has('KeyD') || roamKeys.has('ArrowRight') ? 1 : 0) -
            (roamKeys.has('KeyA') || roamKeys.has('ArrowLeft') ? 1 : 0);

          if (forwardIn !== 0 || rightIn !== 0) {
            ps.autoWalking = false;
            const fx = -Math.sin(ps.yaw);
            const fz = -Math.cos(ps.yaw);
            const rx = Math.cos(ps.yaw);
            const rz = -Math.sin(ps.yaw);
            moveX = fx * forwardIn + rx * rightIn;
            moveZ = fz * forwardIn + rz * rightIn;
            const len = Math.hypot(moveX, moveZ);
            if (len > 0.001) {
              moveX /= len;
              moveZ /= len;
            }
            const sprint = roamKeys.has('ShiftLeft') || roamKeys.has('ShiftRight');
            const walkSpeed = sprint ? 15.5 : 9.8;
            const [cx, cz] = resolveStreetCollision(
              ps.pos.x + moveX * walkSpeed * dt,
              ps.pos.z + moveZ * walkSpeed * dt
            );
            ps.pos.set(cx, 0.12, cz);
            speedRatio = sprint ? 1.35 : 1.0;

            const targetRot = Math.atan2(moveX, moveZ);
            let diff = targetRot - playerMascot.root.rotation.y;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            playerMascot.root.rotation.y += diff * 0.22;
          } else if (ps.autoWalking && activeRouteRef.current) {
            const pts = activeRouteRef.current.points;
            if (ps.autoSegIdx < pts.length - 1) {
              const a = pts[ps.autoSegIdx];
              const b = pts[ps.autoSegIdx + 1];
              const segDist = Math.max(0.1, Math.hypot(b[0] - a[0], b[2] - a[2]));
              const autoSpeed = 11.2;
              ps.autoSegT += (autoSpeed * dt) / segDist;
              if (ps.autoSegT >= 1) {
                ps.autoSegIdx++;
                ps.autoSegT = 0;
              }
              const curIdx = Math.min(ps.autoSegIdx, pts.length - 1);
              const nextIdx = Math.min(curIdx + 1, pts.length - 1);
              const rawPx = THREE.MathUtils.lerp(pts[curIdx][0], pts[nextIdx][0], ps.autoSegT);
              const rawPz = THREE.MathUtils.lerp(pts[curIdx][2], pts[nextIdx][2], ps.autoSegT);
              const [px, pz] = resolveStreetCollision(rawPx, rawPz, 0.82);
              ps.pos.set(px, 0.12, pz);
              speedRatio = 1.1;

              const dirX = b[0] - a[0];
              const dirZ = b[2] - a[2];
              if (Math.hypot(dirX, dirZ) > 0.05) {
                const targetRot = Math.atan2(dirX, dirZ);
                let diff = targetRot - playerMascot.root.rotation.y;
                while (diff > Math.PI) diff -= Math.PI * 2;
                while (diff < -Math.PI) diff += Math.PI * 2;
                playerMascot.root.rotation.y += diff * 0.2;

                // Smoothly align chase camera behind direction of travel
                const desiredYaw = Math.atan2(-dirX, -dirZ);
                let yawDiff = desiredYaw - ps.yaw;
                while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
                while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
                ps.yaw += yawDiff * 0.06;
              }
            } else {
              ps.autoWalking = false;
              onAutoWalkArrivedRef.current?.(activeRouteRef.current.toId);
            }
          }
        }

        playerMascot.root.position.copy(ps.pos);
        playerMascot.updateAnimation(elapsed, speedRatio);

        // Position 3rd-person over-shoulder or 1st-person street-level camera
        if (firstPersonRef.current) {
          const eyePos = new THREE.Vector3(ps.pos.x, 1.75, ps.pos.z);
          camera.position.lerp(eyePos, 0.35);
          const lookAtPt = new THREE.Vector3(
            ps.pos.x - Math.sin(ps.yaw) * 12,
            1.75 - Math.sin(ps.pitch) * 7,
            ps.pos.z - Math.cos(ps.yaw) * 12
          );
          camera.lookAt(lookAtPt);
        } else {
          let camDist = 6.2;
          const camH = Math.max(1.35, 2.75 + Math.sin(ps.pitch) * 3.2);
          // Pull chase camera closer if a building wall sits behind the mascot
          for (let sample = 0.25; sample <= 1.0; sample += 0.15) {
            const sx = ps.pos.x + Math.sin(ps.yaw) * (6.2 * sample);
            const sz = ps.pos.z + Math.cos(ps.yaw) * (6.2 * sample);
            const hitBuilding = world.obstacleBoxes.some(
              (b) => Math.abs(sx - b.cx) < b.hw + 0.45 && Math.abs(sz - b.cz) < b.hd + 0.45
            );
            if (hitBuilding) {
              camDist = Math.max(2.2, 6.2 * (sample - 0.15));
              break;
            }
          }
          const desiredCam = new THREE.Vector3(
            ps.pos.x + Math.sin(ps.yaw) * camDist,
            camH,
            ps.pos.z + Math.cos(ps.yaw) * camDist
          );
          camera.position.lerp(desiredCam, 0.24);
          camera.lookAt(ps.pos.x, 1.58 - Math.sin(ps.pitch) * 1.3, ps.pos.z);
        }

        // Detect nearest store doorway within 8.2m for "Press E to Enter Shop"
        let nearestId: string | null = null;
        let nearestDist = 8.2;
        for (const st of STORES) {
          const d = Math.hypot(ps.pos.x - st.entrancePos[0], ps.pos.z - st.entrancePos[2]);
          if (d < nearestDist) {
            nearestDist = d;
            nearestId = st.id;
          }
        }
        if (nearestId !== lastNearStoreId) {
          lastNearStoreId = nearestId;
          onNearStoreRef.current?.(nearestId);
        }
      } else {
        controls.enabled = true;
        playerMascot.root.visible = false;
        if (ps.wasRoam) {
          ps.wasRoam = false;
          if (lastNearStoreId !== null) {
            lastNearStoreId = null;
            onNearStoreRef.current?.(null);
          }
          cameraGoalRef.current = {
            pos: new THREE.Vector3(...CAMERA_PRESETS.overview.pos),
            target: new THREE.Vector3(...CAMERA_PRESETS.overview.target),
            active: true,
          };
        }

        if (droneCruiseRef.current) {
          droneAngle += dt * 0.16;
          const radius = 84;
          camera.position.set(
            Math.sin(droneAngle) * radius,
            44 + Math.sin(droneAngle * 2) * 8,
            Math.cos(droneAngle) * radius
          );
          controls.target.lerp(new THREE.Vector3(2, 6, 0), 0.05);
        } else if (cameraGoalRef.current.active) {
          camera.position.lerp(cameraGoalRef.current.pos, 0.16);
          controls.target.lerp(cameraGoalRef.current.target, 0.16);
          if (
            camera.position.distanceTo(cameraGoalRef.current.pos) < 0.25 &&
            controls.target.distanceTo(cameraGoalRef.current.target) < 0.25
          ) {
            camera.position.copy(cameraGoalRef.current.pos);
            controls.target.copy(cameraGoalRef.current.target);
            cameraGoalRef.current.active = false;
          }
        }
        controls.update();
      }

      // 2) Continuous Physical Sky, Sun, IBL & Bloom Lighting Interpolation
      const lit = sampleLighting(curHour);
      skyUniforms.uTopColor.value.lerp(lit.skyTop, 0.08);
      skyUniforms.uHorizonColor.value.lerp(lit.skyHorizon, 0.08);
      skyUniforms.uSunColor.value.lerp(lit.sunGlow, 0.08);
      skyUniforms.uSunDir.value.lerp(lit.sunPos.clone().normalize(), 0.08);

      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.lerp(lit.fog, 0.08);
        scene.fog.density = THREE.MathUtils.lerp(scene.fog.density, lit.fogDensity, 0.08);
      }

      sunLight.position.lerp(lit.sunPos, 0.08);
      sunLight.color.lerp(lit.sunColor, 0.08);
      sunLight.intensity = THREE.MathUtils.lerp(sunLight.intensity, lit.sunInt, 0.08);

      hemiLight.color.lerp(lit.hemiSky, 0.08);
      hemiLight.groundColor.lerp(lit.hemiGround, 0.08);
      hemiLight.intensity = THREE.MathUtils.lerp(hemiLight.intensity, lit.hemiInt, 0.08);

      scene.environmentIntensity = THREE.MathUtils.lerp(
        scene.environmentIntensity,
        0.84 - lit.nightFactor * 0.46,
        0.08
      );
      renderer.toneMappingExposure = THREE.MathUtils.lerp(
        renderer.toneMappingExposure,
        lit.exposure,
        0.08
      );
      bloomPass.strength = THREE.MathUtils.lerp(bloomPass.strength, lit.bloomStrength, 0.08);

      // Night fixtures, red lanterns, chimney warm uplight wash & neon intensity (restrained in daytime!)
      const nf = lit.nightFactor;
      const duskRamp = Math.max(0, (nf - 0.24) / 0.76);
      world.nightGlowGroup.visible = nf > 0.30;
      world.redLanternMat.emissiveIntensity = 0.15 + duskRamp * 1.45;
      world.chimneyBeaconMat.color.setHex(Math.sin(elapsed * 4.5) > 0 ? 0xff3b30 : 0x7f1d1d);
      world.chimneyUplights.forEach((l) => {
        l.intensity = duskRamp * 46;
      });
      world.chimneyWashMats.forEach((m) => {
        m.opacity = duskRamp * 0.24;
      });
      world.streetLampLights.forEach((l) => {
        l.intensity = duskRamp * 28;
      });
      world.neonSignMats.forEach((m) => {
        m.emissiveIntensity = 0.08 + Math.pow(nf, 1.45) * 1.18;
      });

      // 3) What-If 3D Intervention Props
      const showInt = curLayers.interventions && mode === 'simulated';
      interventionsGroup.visible = showInt;

      const neonPower = showInt ? activeParams.neonWayfinding / 100 : 0;
      neonCorridorGroup.visible = neonPower > 0.02;
      neonStripMat.opacity = 0.28 + neonPower * 0.65 + Math.sin(elapsed * 3) * 0.08;
      coldAlleyLight.intensity = neonPower * (12 + nf * 28);

      const couponPower = showInt ? activeParams.crossCoupon / 100 : 0;
      odArcGroup.visible = couponPower > 0.02;
      odArcMat.opacity = 0.22 + couponPower * 0.62;
      if (odArcGroup.visible) {
        odCurves.forEach((curve, idx) => {
          const u = (elapsed * 0.36 + idx * 0.2) % 1;
          odBeads[idx].position.copy(curve.getPointAt(u));
          odBeads[idx].scale.setScalar(0.65 + couponPower * 0.55);
        });
      }

      const showTanksPopup =
        showInt && (activeParams.popupAnchor === 'tanks' || activeParams.popupAnchor === 'both');
      const showNorthPopup =
        showInt && (activeParams.popupAnchor === 'north' || activeParams.popupAnchor === 'both');
      tanksPopup.visible = showTanksPopup;
      northPopup.visible = showNorthPopup;

      // 4) Per-Store Window Glow (dark reflective architectural glass in daytime -> warm tungsten glow at dusk/night!)
      const winNightRamp = Math.pow(nf, 1.55);
      for (const sc of snap.stores) {
        const m = mode === 'baseline' ? sc.currentBaseline : sc.currentSimulated;
        const winMat = world.storeWindowMats[sc.store.id];
        if (winMat) {
          if (!m.isOpen) {
            winMat.emissiveIntensity = 0.02;
          } else if (sc.store.zone === 'cold') {
            winMat.emissiveIntensity = (mode === 'simulated' ? 0.08 + winNightRamp * 1.25 : 0.04 + winNightRamp * 0.55);
          } else {
            winMat.emissiveIntensity = 0.08 + winNightRamp * 1.32;
          }
        }

        const selRing = world.storeHighlightRings[sc.store.id];
        if (selRing) {
          const isSel = selectedIdRef.current === sc.store.id;
          (selRing.material as THREE.MeshBasicMaterial).opacity = isSel
            ? 0.78 + Math.sin(elapsed * 5) * 0.2
            : 0;
        }

        const congRing = world.storeCongestionRings[sc.store.id];
        const qBar = world.storeQueueBars[sc.store.id];
        if (congRing && qBar) {
          if (!isRoam && (curLayers.heatmap || curLayers.labels) && m.queueCount >= 8) {
            const cMat = congRing.material as THREE.MeshBasicMaterial;
            cMat.color.setHex(m.status === 'overloaded' ? 0xef4444 : 0xf59e0b);
            const pulse = (elapsed * 1.4) % 1;
            congRing.scale.setScalar(0.85 + pulse * 0.9);
            cMat.opacity = (1 - pulse) * 0.85;

            const barH = Math.max(1.2, Math.min(9.5, m.queueCount * 0.14));
            qBar.visible = true;
            qBar.scale.set(1, barH, 1);
            qBar.position.y = barH / 2 + 0.3;
            (qBar.material as THREE.MeshBasicMaterial).color.setHex(
              m.status === 'overloaded' ? 0xef4444 : 0xf59e0b
            );
          } else {
            (congRing.material as THREE.MeshBasicMaterial).opacity = 0;
            qBar.visible = false;
          }
        }
      }

      // 5) Heatmap (subtle in crisp daytime so brick/asphalt stays photographic, glowing at night)
      heatPlane.visible = curLayers.heatmap;
      (heatPlane.material as THREE.MeshBasicMaterial).opacity = 0.16 + nf * 0.26;
      const heatSig = `${snap.hour}-${mode}-${activeParams.neonWayfinding}-${activeParams.crossCoupon}-${activeParams.popupAnchor}-${activeParams.nightExtension}`;
      if (heatSig !== lastHeatSig) {
        lastHeatSig = heatSig;
        redrawHeatmap(snap, mode);
      }

      // 6) 3D Navigation Route
      syncRouteGeometry(activeRouteRef.current);
      if (routeCurve && routeBeacon) {
        routeBeacon.position.copy(routeCurve.getPointAt((elapsed * 0.34) % 1));
      }

      // Live flowing traffic on elevated 京广快速路 viaduct
      world.updateTraffic(dt);

      // 7) Realistic Shopping / Browsing / Shop-Entering Crowd AI (260 Visitors)
      crowdMesh.visible = curLayers.crowd;
      if (curLayers.crowd) {
        const coldActivation =
          mode === 'baseline'
            ? 0.22
            : Math.min(
                0.96,
                0.24 +
                  (activeParams.neonWayfinding / 100) * 0.32 +
                  (activeParams.crossCoupon / 100) * 0.25 +
                  (activeParams.popupAnchor === 'both'
                    ? 0.22
                    : activeParams.popupAnchor !== 'none'
                    ? 0.12
                    : 0)
              );
        const activeColdAgents = Math.round(95 * coldActivation);
        const hourVolumeScale =
          snap.hour <= 12 ? 0.48 : snap.hour <= 16 ? 0.74 : snap.hour <= 21 ? 1.0 : 0.68;
        const activeTotal = Math.round(CROWD_COUNT * hourVolumeScale);

        // Quick lookup of live store open status & entry rate so crowd genuinely flows into open / activated shops!
        const liveMetricsById: Record<string, StoreHourlyMetrics> = {};
        for (const sc of snap.stores) {
          liveMetricsById[sc.store.id] = mode === 'baseline' ? sc.currentBaseline : sc.currentSimulated;
        }

        const steerToward = (ag: CrowdAgent, tx: number, tz: number, moveSpeed: number, collide = true) => {
          const dx = tx - ag.x;
          const dz = tz - ag.z;
          const dist = Math.hypot(dx, dz);
          if (dist < 0.05) return 0;
          const step = Math.min(dist, moveSpeed * dt);
          let nx = ag.x + (dx / dist) * step;
          let nz = ag.z + (dz / dist) * step;
          if (collide) {
            [nx, nz] = resolveStreetCollision(nx, nz, 0.36);
          }
          ag.x = nx;
          ag.z = nz;
          const wantYaw = Math.atan2(dx, dz);
          let diff = wantYaw - ag.yaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          ag.yaw += diff * Math.min(1, dt * 8.0);
          return Math.hypot(tx - ag.x, tz - ag.z);
        };

        // Pass 1: Update each visitor's shopping / browsing / doorway state with strict obstacle collision!
        const agentScales = new Float32Array(CROWD_COUNT);
        const agentWalking = new Uint8Array(CROWD_COUNT);
        const agentColors: THREE.Color[] = new Array(CROWD_COUNT);

        for (let i = 0; i < CROWD_COUNT; i++) {
          const ag = agents[i];
          if (i >= activeTotal) {
            agentScales[i] = 0;
            continue;
          }

          let edgeIndex = ag.edgeIdx;
          let particleColor = colorHot;
          if (ag.isColdStream) {
            const coldIdx = i - 165;
            if (coldIdx < activeColdAgents) {
              edgeIndex = coldEdgeIndices[coldIdx % coldEdgeIndices.length];
              particleColor = mode === 'simulated' ? colorDiverted : colorColdFlow;
            } else {
              edgeIndex = hotEdgeIndices[coldIdx % hotEdgeIndices.length];
              particleColor = colorWarm;
            }
          } else {
            edgeIndex = hotEdgeIndices[i % hotEdgeIndices.length];
            particleColor = snap.hour >= 18 ? colorHot : colorWarm;
          }
          agentColors[i] = particleColor;

          const edge = STREET_EDGES[edgeIndex];
          const a = wpMap[edge.from].pos;
          const b = wpMap[edge.to].pos;
          const segDx = b[0] - a[0];
          const segDz = b[2] - a[2];
          const segLen = Math.max(0.01, Math.hypot(segDx, segDz));
          const perpX = -segDz / segLen;
          const perpZ = segDx / segLen;

          ag.cooldown = Math.max(0, ag.cooldown - dt);
          let visScale = ag.heightScale;
          let isWalking = true;

          if (ag.state === 'strolling') {
            ag.t += dt * ag.speed * ag.dir;
            if (ag.t > 1) {
              ag.t = 1;
              ag.dir = -1;
            } else if (ag.t < 0) {
              ag.t = 0;
              ag.dir = 1;
            }
            const sway = Math.sin(elapsed * 0.75 + ag.seed) * 0.36;
            const laneX = THREE.MathUtils.lerp(a[0], b[0], ag.t) + perpX * (ag.laneOffset + sway);
            const laneZ = THREE.MathUtils.lerp(a[2], b[2], ag.t) + perpZ * (ag.laneOffset + sway);
            // Only snap smoothly along unobstructed road; if somehow separated by a building, re-anchor cleanly on edge!
            if (Math.hypot(laneX - ag.x, laneZ - ag.z) > 12) {
              const [rx, rz] = resolveStreetCollision(laneX, laneZ, 0.38);
              ag.x = rx;
              ag.z = rz;
            } else {
              steerToward(ag, laneX, laneZ, 3.4, true);
            }

            // Decide to visit an OPEN store OR browse a stall — ONLY when line-of-sight is 100% obstacle-free!
            if (ag.cooldown <= 0) {
              let decided = false;
              for (const st of STORES) {
                const m = liveMetricsById[st.id];
                const dw = SHOP_DOORWAYS[st.id];
                if (!m || !m.isOpen || !dw) continue;
                const dEnt = Math.hypot(ag.x - dw.doorFront[0], ag.z - dw.doorFront[1]);
                if (dEnt < 7.2 && hasClearPath(ag.x, ag.z, dw.doorFront[0], dw.doorFront[1])) {
                  const r = Math.abs(Math.sin(elapsed * 1.9 + ag.seed * 13.7));
                  const enterChance = Math.min(0.68, 0.18 + m.entryRate * 1.6);
                  if (r < enterChance) {
                    ag.state = 'entering_shop';
                    ag.targetStoreId = st.id;
                    if (dw.openAir) {
                      const [ox, oz] = resolveStreetCollision(
                        dw.inside[0] + Math.sin(ag.seed * 7.1) * (dw.spreadX ?? 0.8),
                        dw.inside[1] + Math.cos(ag.seed * 5.3) * (dw.spreadZ ?? 0.8),
                        0.38
                      );
                      ag.targetX = ox;
                      ag.targetZ = oz;
                    } else {
                      // Walk cleanly to doorFront OUTSIDE the building first!
                      ag.targetX = dw.doorFront[0];
                      ag.targetZ = dw.doorFront[1];
                    }
                    ag.lookX = st.position[0];
                    ag.lookZ = st.position[2];
                    ag.stateTimer = 0; // stage 0 = walking to doorFront, stage 1 = stepping across doorway!
                    decided = true;
                    break;
                  }
                }
              }
              if (!decided) {
                for (let bi = 0; bi < BROWSE_SPOTS.length; bi++) {
                  const sp = BROWSE_SPOTS[bi];
                  if (Math.hypot(ag.x - sp.x, ag.z - sp.z) < 6.0 && hasClearPath(ag.x, ag.z, sp.x, sp.z)) {
                    const r = Math.abs(Math.sin(elapsed * 1.3 + ag.seed * 9.3 + bi));
                    if (r < 0.42) {
                      const [bx, bz] = resolveStreetCollision(
                        sp.x + Math.sin(ag.seed * 4.7) * 0.65,
                        sp.z + Math.cos(ag.seed * 6.1) * 0.65,
                        0.38
                      );
                      ag.state = 'browsing';
                      ag.targetX = bx;
                      ag.targetZ = bz;
                      ag.lookX = sp.lookX;
                      ag.lookZ = sp.lookZ;
                      ag.stateTimer = 3.5 + ((i * 7) % 5) * 1.1;
                      decided = true;
                      break;
                    }
                  }
                }
              }
              if (!decided) ag.cooldown = 2.8 + (i % 4) * 0.7;
            }
          } else if (ag.state === 'browsing') {
            const rem = steerToward(ag, ag.targetX, ag.targetZ, 2.25, true);
            if (rem < 0.35) {
              isWalking = false;
              const lookYaw = Math.atan2(ag.lookX - ag.x, ag.lookZ - ag.z) + Math.sin(elapsed * 1.1 + ag.seed) * 0.35;
              let diff = lookYaw - ag.yaw;
              while (diff > Math.PI) diff -= Math.PI * 2;
              while (diff < -Math.PI) diff += Math.PI * 2;
              ag.yaw += diff * Math.min(1, dt * 4.5);

              ag.stateTimer -= dt;
              if (ag.stateTimer <= 0) {
                ag.state = 'returning';
                ag.cooldown = 7.5 + (i % 6) * 1.5;
              }
            }
          } else if (ag.state === 'entering_shop') {
            const dw = ag.targetStoreId ? SHOP_DOORWAYS[ag.targetStoreId] : null;
            if (!dw) {
              ag.state = 'returning';
            } else if (dw.openAir) {
              const rem = steerToward(ag, ag.targetX, ag.targetZ, 2.35, true);
              if (rem < 0.35) {
                ag.state = 'inside_shop';
                ag.stateTimer = 5.5 + (i % 6) * 1.4;
              }
            } else if (ag.stateTimer < 0.5) {
              // Stage 0: Walk cleanly OUTSIDE the building to doorFront with full collision!
              const rem = steerToward(ag, dw.doorFront[0], dw.doorFront[1], 2.4, true);
              if (rem < 0.38) {
                ag.stateTimer = 1.0; // Ready to step straight through the doorway!
              }
            } else {
              // Stage 1: Step straight 1.2m across the doorway threshold and fade cleanly inside!
              const rem = steerToward(ag, dw.inside[0], dw.inside[1], 2.0, false);
              const totalStep = Math.max(0.5, Math.hypot(dw.inside[0] - dw.doorFront[0], dw.inside[1] - dw.doorFront[1]));
              visScale = ag.heightScale * THREE.MathUtils.clamp(rem / totalStep, 0, 1);
              if (rem < 0.15) {
                ag.state = 'inside_shop';
                ag.stateTimer = 6.0 + (i % 8) * 1.5;
                visScale = 0;
              }
            }
          } else if (ag.state === 'inside_shop') {
            const dw = ag.targetStoreId ? SHOP_DOORWAYS[ag.targetStoreId] : null;
            isWalking = false;
            if (dw && dw.openAir) {
              const lookYaw = Math.atan2(ag.lookX - ag.x, ag.lookZ - ag.z) + Math.sin(elapsed * 0.9 + ag.seed) * 0.5;
              let diff = lookYaw - ag.yaw;
              while (diff > Math.PI) diff -= Math.PI * 2;
              while (diff < -Math.PI) diff += Math.PI * 2;
              ag.yaw += diff * Math.min(1, dt * 3.5);
            } else {
              visScale = 0;
            }
            ag.stateTimer -= dt;
            if (ag.stateTimer <= 0) {
              ag.state = 'exiting_shop';
              if (dw) {
                ag.targetX = dw.doorFront[0];
                ag.targetZ = dw.doorFront[1];
              }
            }
          } else if (ag.state === 'exiting_shop') {
            const dw = ag.targetStoreId ? SHOP_DOORWAYS[ag.targetStoreId] : null;
            if (!dw) {
              ag.state = 'returning';
            } else {
              const rem = steerToward(ag, dw.doorFront[0], dw.doorFront[1], 2.1, !!dw.openAir);
              if (!dw.openAir) {
                const totalStep = Math.max(0.5, Math.hypot(dw.inside[0] - dw.doorFront[0], dw.inside[1] - dw.doorFront[1]));
                visScale = ag.heightScale * THREE.MathUtils.clamp(1.0 - rem / totalStep, 0, 1);
              }
              if (rem < 0.25) {
                ag.state = 'returning';
                ag.targetStoreId = null;
                ag.cooldown = 9.0 + (i % 7) * 1.6;
              }
            }
          } else {
            // 'returning': rejoin street segment strictly with full collision (never walk through a building corner!)
            const laneX = THREE.MathUtils.lerp(a[0], b[0], ag.t) + perpX * ag.laneOffset;
            const laneZ = THREE.MathUtils.lerp(a[2], b[2], ag.t) + perpZ * ag.laneOffset;
            if (!hasClearPath(ag.x, ag.z, laneX, laneZ)) {
              // Snap ag.t to nearest clear point on current road segment!
              const proj = THREE.MathUtils.clamp(((ag.x - a[0]) * segDx + (ag.z - a[2]) * segDz) / (segLen * segLen), 0, 1);
              ag.t = proj;
              const rx = THREE.MathUtils.lerp(a[0], b[0], proj) + perpX * ag.laneOffset;
              const rz = THREE.MathUtils.lerp(a[2], b[2], proj) + perpZ * ag.laneOffset;
              const rem = steerToward(ag, rx, rz, 2.5, true);
              if (rem < 0.7) ag.state = 'strolling';
            } else {
              const rem = steerToward(ag, laneX, laneZ, 2.6, true);
              if (rem < 0.5) ag.state = 'strolling';
            }
          }

          // Dynamic pedestrian yielding around Burger Mascot in street roam mode
          if (isRoam && visScale > 0.1) {
            const dxP = ag.x - ps.pos.x;
            const dzP = ag.z - ps.pos.z;
            const distP = Math.hypot(dxP, dzP);
            const avoidRadius = 2.45;
            if (distP < avoidRadius && distP > 0.001) {
              const push = avoidRadius - distP;
              const [rx, rz] = resolveStreetCollision(ag.x + (dxP / distP) * push, ag.z + (dzP / distP) * push, 0.36);
              ag.x = rx;
              ag.z = rz;
            }
          }

          agentScales[i] = visScale;
          agentWalking[i] = isWalking ? 1 : 0;
        }

        // Pass 2: Fast personal-space separation between visible pedestrians so people NEVER overlap/merge into each other!
        const MIN_SEP = 0.68;
        for (let i = 0; i < activeTotal; i++) {
          if (agentScales[i] < 0.35) continue;
          const ai = agents[i];
          if (ai.state === 'entering_shop' && ai.stateTimer >= 0.5) continue;
          for (let j = i + 1; j < activeTotal; j++) {
            if (agentScales[j] < 0.35) continue;
            const aj = agents[j];
            const dx = ai.x - aj.x;
            const dz = ai.z - aj.z;
            const d2 = dx * dx + dz * dz;
            if (d2 > 0.0001 && d2 < MIN_SEP * MIN_SEP) {
              const d = Math.sqrt(d2);
              const push = (MIN_SEP - d) * 0.38;
              const nx = (dx / d) * push;
              const nz = (dz / d) * push;
              const [ix, iz] = resolveStreetCollision(ai.x + nx, ai.z + nz, 0.34);
              const [jx, jz] = resolveStreetCollision(aj.x - nx, aj.z - nz, 0.34);
              ai.x = ix;
              ai.z = iz;
              aj.x = jx;
              aj.z = jz;
            }
          }
        }

        // Pass 3: Write final collision-free matrices to InstancedMesh
        for (let i = 0; i < CROWD_COUNT; i++) {
          const sc = agentScales[i];
          if (sc <= 0.02) {
            dummy.scale.set(0, 0, 0);
            dummy.updateMatrix();
            crowdMesh.setMatrixAt(i, dummy.matrix);
            continue;
          }
          const ag = agents[i];
          const strideBob = agentWalking[i] ? Math.abs(Math.sin(elapsed * 6.8 + ag.seed)) * 0.06 : 0;
          dummy.position.set(ag.x, 0.14 + strideBob, ag.z);
          dummy.rotation.y = ag.yaw;
          dummy.scale.set(sc, sc, sc);
          dummy.updateMatrix();
          crowdMesh.setMatrixAt(i, dummy.matrix);
          crowdMesh.setColorAt(i, agentColors[i] ?? colorWarm);
        }
        crowdMesh.instanceMatrix.needsUpdate = true;
        if (crowdMesh.instanceColor) crowdMesh.instanceColor.needsUpdate = true;
      }

      // Render through Cinematic Composer (Bloom + ACES Output)
      composer.render();

      // 8) Project Sleek Restrained Store Labels (~15fps)
      labelTick++;
      if (labelTick % 4 === 0) {
        const w = renderer.domElement.clientWidth;
        const h = renderer.domElement.clientHeight;
        const nextLabels: ProjectedLabel[] = [];
        for (const sc of snap.stores) {
          const anchor = world.storeLabelAnchors[sc.store.id].clone();
          anchor.project(camera);
          const visible = anchor.z > -1 && anchor.z < 1 && curLayers.labels;
          const m = mode === 'baseline' ? sc.currentBaseline : sc.currentSimulated;
          nextLabels.push({
            id: sc.store.id,
            code: sc.store.code,
            shortName: sc.store.shortName,
            x: (anchor.x * 0.5 + 0.5) * w,
            y: (-anchor.y * 0.5 + 0.5) * h,
            visible,
            status: m.status,
            zone: sc.store.zone,
            waitMins: m.waitMins,
            entryRatePct: Number((m.entryRate * 100).toFixed(1)),
            isOpen: m.isOpen,
          });
        }
        setLabels(nextLabels);
      }
    };

    animate();

    return () => {
      cancelAnimationFrame(rafId);
      gtaoPass.dispose();
      smaaPass.dispose();
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onRoamKeyDown);
      window.removeEventListener('keyup', onRoamKeyUp);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointermove', onRoamPointerMove);
      controls.removeEventListener('start', cancelAutoMotion);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      controls.dispose();
      envRT.dispose();
      pmrem.dispose();
      composer.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [onSelectStore]);

  return (
    <div ref={containerRef} className="relative h-full w-full overflow-hidden">
      {/* Sleek Restrained Store Badges (keep 3D architecture center-stage!) */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {labels.map((lb) => {
          if (!lb.visible) return null;
          const isSelected = selectedStoreId === lb.id;
          const dotColor =
            lb.status === 'overloaded'
              ? 'bg-red-500 shadow-red-500/80'
              : lb.status === 'busy'
              ? 'bg-amber-400 shadow-amber-400/80'
              : lb.status === 'cold'
              ? 'bg-sky-400 shadow-sky-400/80'
              : 'bg-emerald-400 shadow-emerald-400/80';

          return (
            <button
              key={lb.id}
              type="button"
              onClick={() => onSelectStore(lb.id)}
              style={{
                transform: `translate(${lb.x}px, ${lb.y}px) translate(-50%, -100%)`,
              }}
              className={`group pointer-events-auto absolute left-0 top-0 flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium shadow-md backdrop-blur-md transition-all hover:z-30 hover:scale-105 hover:border-white/70 ${
                isSelected
                  ? 'z-30 scale-105 border-cyan-300 bg-slate-950/92 text-white ring-2 ring-cyan-400/50'
                  : 'z-10 border-white/20 bg-slate-950/72 text-slate-100'
              }`}
            >
              <span className={`h-1.5 w-1.5 rounded-full shadow-sm ${dotColor}`} />
              <span className="whitespace-nowrap">{lb.shortName}</span>
              {!lb.isOpen ? (
                <span className="text-[9px] text-slate-400">闭</span>
              ) : lb.waitMins >= 18 ? (
                <span className="rounded bg-red-500/35 px-1 text-[9px] text-red-200">
                  等{lb.waitMins}m
                </span>
              ) : (
                <span className="hidden font-mono text-[9px] text-emerald-300 group-hover:inline">
                  {lb.entryRatePct}%
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};
