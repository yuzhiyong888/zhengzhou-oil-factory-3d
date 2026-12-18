import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  CheckCircle2,
  DoorOpen,
  MessageSquareQuote,
  Navigation,
  ShoppingBag,
  Sparkles,
  Ticket,
} from 'lucide-react';
import { STORE_MAP, type StoreNode } from '../data/oilFactoryData';
import { createBurgerMascot } from '../scene/createBurgerMascot';
import { getVoucherPayable, type QueueSource, type QueueVoucher } from '../engine/queueVoucher';
import {
  createSignTexture,
  createSovietBrickPBR,
  createWoodPlanksPBR,
} from '../scene/textures';

interface ShopItem {
  name: string;
  price: number;
  tag: string;
}

interface ShopInteriorModalProps {
  store: StoreNode;
  voucher?: QueueVoucher;
  onCloseToStreet: () => void;
  onTakeQueueAndWalkToPartner: (hotStoreId: QueueSource) => void;
  onRedeem: (storeId: string, code: string, itemPrice: number) => void;
  onReturnToSource?: () => void;
}

function getStoreItems(store: StoreNode): {
  keeperTitle: string;
  keeperQuote: string;
  items: ShopItem[];
} {
  if (store.id === 'S02') {
    return {
      keeperTitle: '香皂记忆馆策展讲解员 · 宋馆长（模拟访谈角色）',
      keeperQuote:
        '这里完整保留了 1952 年老厂青绿铸铁香皂轧机与“中州牌 / 福乐尔”档案，可体验原厂香皂文化与联名伴手礼。',
      items: [
        { name: '「三块皂半部郑州史」官方联名礼盒（光阴/山茶/青穹）', price: 68, tag: '官方爆款' },
        { name: '中州牌猫形浮雕复古香皂 & 福乐尔复刻装', price: 52, tag: '1952原厂记忆' },
        { name: '油化厂老粮票档案 & 工业明信片套组', price: 28, tag: '馆藏纪念' },
      ],
    };
  }
  if (store.id === 'S06') {
    return {
      keeperTitle: '穹庐艺术中心策展顾问 · 苏老师（模拟访谈角色）',
      keeperQuote:
        '头顶就是前苏联设计师康斯坦宁设计的 18 米无柱红砖拱顶，正在展出《见郑 Painting Zhengzhou》蓝染与工业影像展。',
      items: [
        { name: '《见郑 Painting Zhengzhou》特展画册 + 蓝染书签', price: 56, tag: '穹庐特展' },
        { name: '18m无柱红砖拱顶“会呼吸的建筑史”托特包', price: 45, tag: '看展周边' },
        { name: '穹庐夜场小剧场 / 蓝染导览体验券', price: 68, tag: '夜场加开' },
      ],
    };
  }
  if (store.id === 'S10') {
    return {
      keeperTitle: '双子罐 · 布兰兔空间主理人 · 陆店长（模拟访谈角色）',
      keeperQuote:
        '这座 70 年历史的双子锈铁储皂罐现已活化为 1F 茶礼文创与 2F 工业风餐厅，欢迎打卡“天荒地老 / 你烧我燎”。',
      items: [
        { name: '布兰兔双子罐限定复古茶礼罐（天荒地老款）', price: 78, tag: '双子罐必带' },
        { name: '双子罐 2F 工业风 Brunch 早午餐双人餐', price: 118, tag: '网红打卡' },
        { name: '「天荒地老 / 你烧我燎」双子罐浮雕冰箱贴', price: 39, tag: '官方文创' },
      ],
    };
  }
  if (store.category === '文创手作') {
    return {
      keeperTitle: '油化厂创意工坊主理人 · 林店长（模拟访谈角色）',
      keeperQuote:
        '凭主街排队分流券可直接抵扣工坊手工制皂与板蓝根扎染体验，30 分钟刚好衔接热门餐馆叫号返场！',
      items: [
        { name: '「三块皂半部郑州史」手工压模制皂 DIY 体验', price: 68, tag: '工坊招牌DIY' },
        { name: '30分钟古法板蓝根扎染方巾体验', price: 72, tag: '等位消磨首选' },
        { name: '1952大烟囱 & 双子罐金属冰箱贴礼盒', price: 38, tag: '原创伴手礼' },
      ],
    };
  }
  if (store.category === '餐饮夜市') {
    return {
      keeperTitle: '夜市烤场店长 · 老陈（模拟访谈角色）',
      keeperQuote:
        '可以从这里取模拟排号，查看对应手作工坊的核销券和往返路线。',
      items: [
        { name: '烟囱炭火鲜切羊肉串双人餐', price: 88, tag: '必点招牌' },
        { name: '老郑州特色炒凉粉 + 冰镇果啤', price: 38, tag: '地道烟火' },
        { name: '秘制炭烤小黄鱼拼盘', price: 62, tag: '夜市爆款' },
      ],
    };
  }
  if (store.category === '酒饮演艺' || store.category === '咖啡轻食') {
    return {
      keeperTitle: '主理人咖啡/调酒师 · 阿泽（模拟访谈角色）',
      keeperQuote:
        '可以体验分时营业、夜间活动和店内商品，观察场景切换时的模拟客流。',
      items: [
        { name: '“1952油脂厂”桂花拿铁手冲特调', price: 36, tag: '园区限定' },
        { name: '双子罐精酿小麦鲜啤品鉴杯组', price: 68, tag: '微醺民谣' },
        { name: '荒荒岛手工巴斯克芝士蛋糕', price: 42, tag: '下午茶精选' },
      ],
    };
  }
  return {
    keeperTitle: '展馆策展/旅拍顾问 · 苏老师（模拟访谈角色）',
    keeperQuote:
      '展陈和旅拍点位串联了园区的工业遗存。可以先看路线，再选一个体验项目。',
    items: [
      { name: '“三块皂半部郑州史”文化纪念册+香皂', price: 48, tag: '馆藏精选' },
      { name: '旧铁轨复古胶片旅拍单人体验（6张精修）', price: 98, tag: '高客单人气' },
      { name: '“见郑1952”工业风帆布托特包', price: 45, tag: '看展周边' },
    ],
  };
}

export const ShopInteriorModal: React.FC<ShopInteriorModalProps> = ({
  store,
  voucher,
  onCloseToStreet,
  onTakeQueueAndWalkToPartner,
  onRedeem,
  onReturnToSource,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [actionToast, setActionToast] = useState<string | null>(null);

  const info = getStoreItems(store);
  const selectedItem = info.items[selectedIdx];
  const discountedPrice = voucher ? getVoucherPayable(voucher, selectedItem.price) : null;

  // ESC key exits shop back to street
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseToStreet();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCloseToStreet]);

  // Build dedicated interactive 3D Shop Interior Room + WASD Burger Mascot inside!
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const w = container.clientWidth || 820;
    const h = container.clientHeight || 560;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#181312');

    const camera = new THREE.PerspectiveCamera(45, w / h, 0.2, 60);
    camera.position.set(0, 4.6, 7.6);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.target.set(0, 1.5, -0.5);
    controls.minDistance = 3.5;
    controls.maxDistance = 12.5;
    controls.maxPolarAngle = Math.PI * 0.48;

    // Warm cozy interior lighting
    scene.add(new THREE.AmbientLight('#ffedd5', 0.72));
    const mainPendant = new THREE.PointLight('#ffb74d', 22, 18, 1.4);
    mainPendant.position.set(0, 4.4, 0);
    mainPendant.castShadow = true;
    scene.add(mainPendant);

    const counterSpot = new THREE.PointLight('#fde68a', 14, 14, 1.5);
    counterSpot.position.set(0, 3.8, -2.8);
    scene.add(counterSpot);

    // Room shell (11m wide x 5.2m tall x 10m deep exposed 1952 red-brick & timber plank floor)
    const woodPBR = createWoodPlanksPBR(4, 4);
    const brickPBR = createSovietBrickPBR({
      baseHex: '#9c4330',
      wainscot: true,
      ivy: false,
      repeatX: 3,
      repeatY: 1,
    });

    const floorMat = new THREE.MeshStandardMaterial({
      map: woodPBR.map,
      bumpMap: woodPBR.bumpMap,
      bumpScale: 0.1,
      roughness: 0.75,
    });
    const wallMat = new THREE.MeshStandardMaterial({
      map: brickPBR.map,
      bumpMap: brickPBR.bumpMap,
      bumpScale: 0.14,
      roughness: 0.86,
    });
    const darkWoodMat = new THREE.MeshStandardMaterial({ color: '#4a2e1d', roughness: 0.8 });
    const lightWoodMat = new THREE.MeshStandardMaterial({ color: '#a47148', roughness: 0.75 });
    const steelMat = new THREE.MeshStandardMaterial({
      color: '#22262e',
      metalness: 0.75,
      roughness: 0.4,
    });

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(11.5, 10.5), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(11.5, 5.4, 0.3), wallMat);
    backWall.position.set(0, 2.7, -4.8);
    backWall.receiveShadow = true;
    scene.add(backWall);

    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.3, 5.4, 10.5), wallMat);
    leftWall.position.set(-5.6, 2.7, 0.3);
    leftWall.receiveShadow = true;
    scene.add(leftWall);

    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.3, 5.4, 10.5), wallMat);
    rightWall.position.set(5.6, 2.7, 0.3);
    rightWall.receiveShadow = true;
    scene.add(rightWall);

    // Exposed industrial ceiling steel trusses & 3 warm glowing pendant lamps
    for (const tz of [-2.6, 0.2, 3.0]) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.22, 0.22), steelMat);
      beam.position.set(0, 5.1, tz);
      scene.add(beam);
    }
    for (const lx of [-2.8, 0, 2.8]) {
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.1, 6), steelMat);
      cord.position.set(lx, 4.6, -0.4);
      scene.add(cord);
      const shade = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.32, 16), steelMat);
      shade.position.set(lx, 4.05, -0.4);
      scene.add(shade);
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.14, 10, 10),
        new THREE.MeshBasicMaterial({ color: '#ffe8a3' })
      );
      bulb.position.set(lx, 3.9, -0.4);
      scene.add(bulb);
    }

    // Back-wall Glowing Store Name Signboard
    const signTex = createSignTexture(store.name, {
      width: 640,
      height: 128,
      bg: '#3b1d14',
      border: '#f59e0b',
      color: '#fef3c7',
      glow: '#f97316',
      fontSize: 40,
      subtext: `${store.category} · 1952油化厂实景空间`,
    });
    const signBoard = new THREE.Mesh(
      new THREE.BoxGeometry(5.6, 1.2, 0.14),
      new THREE.MeshStandardMaterial({
        map: signTex,
        emissiveMap: signTex,
        emissive: new THREE.Color('#f59e0b'),
        emissiveIntensity: 0.45,
      })
    );
    signBoard.position.set(0, 3.75, -4.55);
    scene.add(signBoard);

    // Main Service / Bar / Cashier Counter + Friendly Storekeeper NPC behind it!
    const counter = new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.12, 1.1), darkWoodMat);
    counter.position.set(0, 0.56, -2.9);
    counter.castShadow = true;
    counter.receiveShadow = true;
    scene.add(counter);
    const counterTop = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.1, 1.25), lightWoodMat);
    counterTop.position.set(0, 1.15, -2.9);
    scene.add(counterTop);

    // Storekeeper NPC behind counter
    const npcGroup = new THREE.Group();
    npcGroup.position.set(0, 0, -3.85);
    const npcTorso = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.28, 0.65, 8, 12),
      new THREE.MeshStandardMaterial({
        color: store.zone === 'cold' ? '#0f766e' : '#b91c1c',
        roughness: 0.75,
      })
    );
    npcTorso.position.y = 1.05;
    npcGroup.add(npcTorso);
    const npcApron = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.62, 0.12),
      new THREE.MeshStandardMaterial({ color: '#fef3c7', roughness: 0.85 })
    );
    npcApron.position.set(0, 0.98, 0.24);
    npcGroup.add(npcApron);
    const npcHead = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 16, 14),
      new THREE.MeshStandardMaterial({ color: '#fde2c4', roughness: 0.65 })
    );
    npcHead.position.y = 1.68;
    npcGroup.add(npcHead);
    scene.add(npcGroup);

    // ==================== LANDMARK-SPECIFIC 3D INTERIOR EXHIBITS & 1952 HERITAGE MACHINERY ====================
    const interiorBoxes: { cx: number; cz: number; hw: number; hd: number }[] = [
      // Main service counter
      { cx: 0, cz: -2.9, hw: 2.5, hd: 0.7 },
    ];

    if (store.id === 'S06') {
      // S06 穹庐艺术中心: 18m Clear-Span Exposed Red-Brick Barrel-Vault Ceiling + Orange Steel Tie-Rods + Indigo Tie-Dye《见郑》Exhibit!
      const vaultGeo = new THREE.CylinderGeometry(5.8, 5.8, 10.6, 28, 1, true, 0, Math.PI);
      vaultGeo.rotateZ(Math.PI / 2);
      vaultGeo.rotateX(Math.PI / 2);
      const vaultCeiling = new THREE.Mesh(
        vaultGeo,
        new THREE.MeshStandardMaterial({ map: brickPBR.map, side: THREE.BackSide, roughness: 0.86 })
      );
      vaultCeiling.position.set(0, 2.8, 0.2);
      scene.add(vaultCeiling);

      const orangeTieMat = new THREE.MeshStandardMaterial({ color: '#ea580c', metalness: 0.65, roughness: 0.35 });
      for (const tz of [-3.2, -0.8, 1.6, 3.6]) {
        const tieRod = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 11.2, 8), orangeTieMat);
        tieRod.rotation.z = Math.PI / 2;
        tieRod.position.set(0, 4.65, tz);
        scene.add(tieRod);
      }
      // Hanging indigo tie-dye cloths &《见郑》white exhibition banners
      const indigoMat = new THREE.MeshStandardMaterial({ color: '#1e40af', side: THREE.DoubleSide, roughness: 0.85 });
      const bannerTex = createSignTexture('见郑 · PAINTING ZHENGZHOU', {
        width: 512,
        height: 160,
        bg: '#f8fafc',
        border: '#1e3a8a',
        color: '#0f172a',
        fontSize: 34,
        subtext: '康斯坦宁 1952 无柱红砖拱顶艺术展',
      });
      const bannerMat = new THREE.MeshStandardMaterial({ map: bannerTex, side: THREE.DoubleSide, roughness: 0.75 });
      for (const ix of [-3.8, -1.9, 1.9, 3.8]) {
        const cloth = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 2.9), indigoMat);
        cloth.position.set(ix, 3.3, -1.6 + Math.abs(ix) * 0.45);
        scene.add(cloth);
      }
      const centerBanner = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 1.25), bannerMat);
      centerBanner.position.set(0, 3.8, -0.8);
      scene.add(centerBanner);
      // Wooden gallery viewing bench
      const bench = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.48, 0.75), lightWoodMat);
      bench.position.set(-2.4, 0.24, 1.2);
      bench.castShadow = true;
      scene.add(bench);
      interiorBoxes.push({ cx: -2.4, cz: 1.2, hw: 1.35, hd: 0.45 });
    } else if (store.id === 'S02') {
      // S02 香皂记忆馆: Authentic 1952 Teal-Green Cast-Iron Soap-Milling Roller Machine + Ochre Hopper + Cream Extruder + "三块皂" Vitrine!
      const ped = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.45, 2.0), darkWoodMat);
      ped.position.set(-2.8, 0.22, 0.2);
      ped.castShadow = true;
      scene.add(ped);
      interiorBoxes.push({ cx: -2.8, cz: 0.2, hw: 1.75, hd: 1.05 });

      const tealIronMat = new THREE.MeshStandardMaterial({ color: '#0f766e', metalness: 0.68, roughness: 0.42 });
      const ochreHopperMat = new THREE.MeshStandardMaterial({ color: '#b45309', metalness: 0.55, roughness: 0.52 });
      const creamExtruderMat = new THREE.MeshStandardMaterial({ color: '#e5d4a1', metalness: 0.42, roughness: 0.48 });

      // Cast-iron side A-frames + twin heavy steel milling rollers + gear flywheel
      for (const fx of [-3.65, -2.15]) {
        const frame = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.35, 1.25), tealIronMat);
        frame.position.set(fx, 1.12, 0.2);
        frame.castShadow = true;
        scene.add(frame);
      }
      for (const [ry, rz] of [[1.15, 0.0], [1.42, 0.45]]) {
        const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 1.45, 18), steelMat);
        roller.rotation.z = Math.PI / 2;
        roller.position.set(-2.9, ry, rz);
        roller.castShadow = true;
        scene.add(roller);
      }
      const gearWheel = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.07, 8, 20), tealIronMat);
      gearWheel.rotation.y = Math.PI / 2;
      gearWheel.position.set(-1.95, 1.18, 0.2);
      scene.add(gearWheel);
      // Weathered ochre funnel hopper mounted above milling rollers
      const hopper = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.34, 0.95, 4), ochreHopperMat);
      hopper.rotation.y = Math.PI / 4;
      hopper.position.set(-2.9, 2.25, 0.2);
      hopper.castShadow = true;
      scene.add(hopper);
      // Cream-yellow vintage soap bar extruder beside rollers
      const extruder = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 1.2, 14), creamExtruderMat);
      extruder.rotation.z = Math.PI / 2;
      extruder.position.set(-3.1, 0.92, 1.05);
      scene.add(extruder);

      // Right-side "三块皂半部郑州史" illuminated glass museum vitrine
      const vitBase = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.0, 3.6), darkWoodMat);
      vitBase.position.set(4.1, 0.5, 0.1);
      scene.add(vitBase);
      interiorBoxes.push({ cx: 4.1, cz: 0.1, hw: 0.65, hd: 1.9 });
      const soapSpecs: [string, number][] = [
        ['#d97706', -1.0], // 中州·光阴皂
        ['#dc2626', 0.1],  // 胡辣·山茶皂
        ['#059669', 1.2],  // 荆芥·青穹皂
      ];
      for (const [hex, sz] of soapSpecs) {
        const soapBar = new THREE.Mesh(
          new THREE.BoxGeometry(0.32, 0.18, 0.48),
          new THREE.MeshStandardMaterial({ color: hex, roughness: 0.42 })
        );
        soapBar.position.set(4.1, 1.12, sz);
        scene.add(soapBar);
      }
      const vitGlass = new THREE.Mesh(
        new THREE.BoxGeometry(1.06, 0.95, 3.55),
        new THREE.MeshStandardMaterial({ color: '#bae6fd', transparent: true, opacity: 0.24, roughness: 0.1 })
      );
      vitGlass.position.set(4.1, 1.48, 0.1);
      scene.add(vitGlass);
    } else if (store.id === 'S10') {
      // S10 双子锈铁储皂罐 · 布兰兔空间: Curved Rusted Drum Ribs + Golden Tea Tin Tower + Mini Blan Bunny Sculpture!
      const rustMat = new THREE.MeshStandardMaterial({ color: '#7c3f26', roughness: 0.58, metalness: 0.55 });
      const goldMat = new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.28, metalness: 0.85 });
      for (const rx of [-4.6, 4.6]) {
        const rib = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 5.2, 12), rustMat);
        rib.position.set(rx, 2.6, -2.0);
        scene.add(rib);
      }
      // Mini stylized orange-and-teal Blan Bunny centerpiece inside café
      const bunPed = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.75, 0.55, 16), darkWoodMat);
      bunPed.position.set(-2.8, 0.28, 0.5);
      scene.add(bunPed);
      interiorBoxes.push({ cx: -2.8, cz: 0.5, hw: 0.82, hd: 0.82 });
      const bunBody = new THREE.Mesh(
        new THREE.SphereGeometry(0.42, 14, 12),
        new THREE.MeshStandardMaterial({ color: '#0e7490', roughness: 0.35 })
      );
      bunBody.position.set(-2.8, 0.98, 0.5);
      scene.add(bunBody);
      const bunHead = new THREE.Mesh(
        new THREE.SphereGeometry(0.32, 14, 12),
        new THREE.MeshStandardMaterial({ color: '#ea580c', roughness: 0.35 })
      );
      bunHead.position.set(-2.8, 1.56, 0.5);
      scene.add(bunHead);
      for (const ex of [-0.14, 0.14]) {
        const ear = new THREE.Mesh(
          new THREE.CapsuleGeometry(0.07, 0.38, 6, 8),
          new THREE.MeshStandardMaterial({ color: '#ea580c', roughness: 0.35 })
        );
        ear.position.set(-2.8 + ex, 2.1, 0.5);
        scene.add(ear);
      }
      // Golden tea-tin display rack on right
      const teaRack = new THREE.Mesh(new THREE.BoxGeometry(0.85, 2.6, 3.2), darkWoodMat);
      teaRack.position.set(4.5, 1.3, 0.0);
      scene.add(teaRack);
      interiorBoxes.push({ cx: 4.5, cz: 0.0, hw: 0.55, hd: 1.7 });
      for (let t = 0; t < 3; t++) {
        for (let k = 0; k < 4; k++) {
          const tin = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.28, 12), goldMat);
          tin.position.set(4.2, 0.72 + t * 0.75, -1.1 + k * 0.72);
          scene.add(tin);
        }
      }
    } else if (store.category === '文创手作') {
      // 油化厂创意工坊: Soap-Molding Brass Press + "三块皂" Curing Racks + Indigo Tie-Dye Banners + DIY Workbench!
      for (const sx of [-4.7, 4.7]) {
        const shelfFrame = new THREE.Mesh(new THREE.BoxGeometry(0.9, 3.2, 4.6), darkWoodMat);
        shelfFrame.position.set(sx, 1.6, -0.4);
        shelfFrame.castShadow = true;
        scene.add(shelfFrame);
        interiorBoxes.push({ cx: sx, cz: -0.4, hw: 0.6, hd: 2.4 });

        const boxColors = ['#d97706', '#dc2626', '#059669', '#38bdf8', '#eab308'];
        for (let tier = 0; tier < 3; tier++) {
          for (let k = 0; k < 4; k++) {
            const gift = new THREE.Mesh(
              new THREE.BoxGeometry(0.42, 0.34, 0.52),
              new THREE.MeshStandardMaterial({
                color: boxColors[(tier + k) % boxColors.length],
                roughness: 0.52,
              })
            );
            gift.position.set(
              sx + (sx < 0 ? 0.28 : -0.28),
              0.75 + tier * 0.95,
              -1.9 + k * 1.05
            );
            scene.add(gift);
          }
        }
      }

      // Hanging indigo tie-dye fabric banners ("非遗扎染")
      for (const bx of [-3.4, 3.4]) {
        const cloth = new THREE.Mesh(
          new THREE.PlaneGeometry(1.3, 2.4),
          new THREE.MeshStandardMaterial({
            color: '#1d4ed8',
            side: THREE.DoubleSide,
            roughness: 0.85,
          })
        );
        cloth.position.set(bx, 3.2, -4.45);
        scene.add(cloth);
      }

      // Central DIY Soap-Molding Workbench + 3D Brass Vintage Soap-Stamping Press + Handmade Soap Bars!
      const diyTable = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.82, 1.6), lightWoodMat);
      diyTable.position.set(-2.2, 0.41, 0.6);
      diyTable.castShadow = true;
      scene.add(diyTable);
      interiorBoxes.push({ cx: -2.2, cz: 0.6, hw: 1.45, hd: 0.85 });

      const brassMat = new THREE.MeshStandardMaterial({ color: '#d4a017', metalness: 0.85, roughness: 0.26 });
      const pressBase = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.14, 0.55), steelMat);
      pressBase.position.set(-2.7, 0.89, 0.6);
      scene.add(pressBase);
      const pressArm = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.72, 10), brassMat);
      pressArm.position.set(-2.7, 1.28, 0.6);
      scene.add(pressArm);
      const pressWheel = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.035, 8, 16), brassMat);
      pressWheel.rotation.x = Math.PI / 2;
      pressWheel.position.set(-2.7, 1.62, 0.6);
      scene.add(pressWheel);
      // Freshly molded "光阴 / 山茶 / 青穹" handmade soap bars laid out on DIY tray
      const traySoaps = ['#d97706', '#dc2626', '#059669', '#f59e0b'];
      traySoaps.forEach((hex, idx) => {
        const sb = new THREE.Mesh(
          new THREE.BoxGeometry(0.22, 0.10, 0.30),
          new THREE.MeshStandardMaterial({ color: hex, roughness: 0.42 })
        );
        sb.position.set(-1.9 + (idx % 2) * 0.36, 0.88, 0.38 + Math.floor(idx / 2) * 0.42);
        scene.add(sb);
      });
    } else if (store.category === '餐饮夜市') {
      // Red lanterns + wooden dining tables + stools + glowing grill hood!
      const lanternMat = new THREE.MeshStandardMaterial({
        color: '#ef4444',
        emissive: new THREE.Color('#ff2e17'),
        emissiveIntensity: 0.9,
      });
      for (const lx of [-3.5, -1.2, 1.2, 3.5]) {
        const lan = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), lanternMat);
        lan.position.set(lx, 4.1, 0.8);
        scene.add(lan);
      }
      for (const [tx, tz] of [
        [-3.0, 0.5],
        [3.0, 0.5],
        [-3.0, 2.8],
        [3.0, 2.8],
      ]) {
        const tbl = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.78, 1.2), lightWoodMat);
        tbl.position.set(tx, 0.39, tz);
        tbl.castShadow = true;
        scene.add(tbl);
        interiorBoxes.push({ cx: tx, cz: tz + 0.25, hw: 0.95, hd: 0.92 });
        for (const ox of [-0.6, 0.6]) {
          const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.46, 10), darkWoodMat);
          stool.position.set(tx + ox, 0.23, tz + 0.85);
          scene.add(stool);
        }
      }
    } else if (store.category === '酒饮演艺' || store.category === '咖啡轻食') {
      // Craft beer / coffee barrels + round bistro tables + mini corner acoustic stage!
      const barrelMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.75 });
      for (const bx of [-3.6, -2.8, 2.8, 3.6]) {
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 1.05, 14), barrelMat);
        barrel.position.set(bx, 0.52, -3.7);
        barrel.castShadow = true;
        scene.add(barrel);
      }
      for (const [tx, tz] of [
        [-2.8, 0.8],
        [2.8, 0.8],
        [2.6, 2.8],
      ]) {
        const roundTbl = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.08, 18), lightWoodMat);
        roundTbl.position.set(tx, 0.78, tz);
        roundTbl.castShadow = true;
        scene.add(roundTbl);
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.18, 0.78, 8), steelMat);
        leg.position.set(tx, 0.39, tz);
        scene.add(leg);
        interiorBoxes.push({ cx: tx, cz: tz, hw: 0.82, hd: 0.82 });
      }
    } else {
      // Cultural / Museum Gallery: Vintage 1952 teal soap machine exhibit on pedestal + framed gallery art!
      const ped = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.6, 1.6), darkWoodMat);
      ped.position.set(-2.6, 0.3, 0.4);
      ped.castShadow = true;
      scene.add(ped);
      interiorBoxes.push({ cx: -2.6, cz: 0.4, hw: 1.15, hd: 0.85 });
      const machineMat = new THREE.MeshStandardMaterial({
        color: '#0d9488',
        metalness: 0.65,
        roughness: 0.4,
      });
      const roller1 = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 1.3, 16), machineMat);
      roller1.rotation.z = Math.PI / 2;
      roller1.position.set(-2.6, 1.15, 0.4);
      roller1.castShadow = true;
      scene.add(roller1);

      // Framed historical photos on side brick walls
      const artColors = ['#fde68a', '#fed7aa', '#bae6fd'];
      for (let i = 0; i < 3; i++) {
        const frame = new THREE.Mesh(
          new THREE.BoxGeometry(0.12, 1.4, 1.8),
          new THREE.MeshStandardMaterial({ color: artColors[i], roughness: 0.6 })
        );
        frame.position.set(5.38, 2.5, -2.2 + i * 2.3);
        scene.add(frame);
      }
    }

    // Glowing "Exit Door Mat" at front (+z = 4.2)
    const matCarpet = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 1.1),
      new THREE.MeshStandardMaterial({ color: '#7f1d1d', roughness: 0.9 })
    );
    matCarpet.rotation.x = -Math.PI / 2;
    matCarpet.position.set(0, 0.02, 4.1);
    scene.add(matCarpet);

    // ==================== SPAWN 4 ANIMATED FELLOW NPC SHOPPERS BROWSING INSIDE THE SHOP! ====================
    interface ShopNpc {
      root: THREE.Group;
      waypoints: [number, number, number, number][]; // [x, z, lookX, lookZ]
      wpIdx: number;
      pauseTimer: number;
      speed: number;
      seed: number;
    }
    const shopperCoatColors = ['#c86a42', '#3b647d', '#5d7a5e', '#b58d58'];
    const shopperSpecs: { pos: [number, number]; wps: [number, number, number, number][] }[] = [
      {
        pos: [-1.1, 2.2],
        wps: [
          [-1.0, 2.0, -2.6, 0.4],
          [-0.8, -0.4, -2.6, 0.2],
          [0.9, -1.2, 0.0, -3.2],
          [-0.6, 2.8, 0.0, 4.1],
        ],
      },
      {
        pos: [2.4, -0.6],
        wps: [
          [2.4, -0.6, 4.4, -0.4],
          [2.3, 1.4, 4.4, 1.2],
          [1.4, -1.2, 0.0, -3.2],
          [2.6, 2.6, 4.4, 2.0],
        ],
      },
      {
        pos: [-3.2, 2.6],
        wps: [
          [-3.2, 2.6, -4.6, 1.4],
          [-0.9, 1.6, -2.6, 0.4],
          [-1.5, -1.2, 0.0, -3.2],
        ],
      },
      {
        pos: [1.5, 3.2],
        wps: [
          [1.5, 3.2, 0.0, 0.0],
          [2.2, 0.4, 4.4, 0.2],
          [0.6, 2.1, -2.2, 0.6],
        ],
      },
    ];
    const shopNpcs: ShopNpc[] = shopperSpecs.map((sp, idx) => {
      const grp = new THREE.Group();
      const coatMat = new THREE.MeshStandardMaterial({ color: shopperCoatColors[idx % shopperCoatColors.length], roughness: 0.85 });
      const pantsMat = new THREE.MeshStandardMaterial({ color: '#272c36', roughness: 0.9 });
      const skinMat = new THREE.MeshStandardMaterial({ color: '#f3cfb3', roughness: 0.68 });
      for (const lx of [-0.11, 0.11]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.065, 0.72, 8), pantsMat);
        leg.position.set(lx, 0.36, 0);
        leg.castShadow = true;
        grp.add(leg);
      }
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.17, 0.68, 10), coatMat);
      body.position.y = 1.04;
      body.castShadow = true;
      grp.add(body);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), skinMat);
      head.position.y = 1.54;
      head.castShadow = true;
      grp.add(head);
      // Small paper shopping tote bag in hand on alternate shoppers!
      if (idx % 2 === 0) {
        const bag = new THREE.Mesh(
          new THREE.BoxGeometry(0.22, 0.26, 0.10),
          new THREE.MeshStandardMaterial({ color: '#e6c28b', roughness: 0.8 })
        );
        bag.position.set(0.26, 0.62, 0.06);
        grp.add(bag);
      }
      grp.position.set(sp.pos[0], 0, sp.pos[1]);
      scene.add(grp);
      return {
        root: grp,
        waypoints: sp.wps,
        wpIdx: idx % sp.wps.length,
        pauseTimer: 1.5 + idx * 1.2,
        speed: 1.15 + idx * 0.12,
        seed: idx * 2.1,
      };
    });

    // ==================== SPAWN CONTROLLABLE BURGER MASCOT INSIDE THE SHOP! ====================
    const mascot = createBurgerMascot();
    mascot.root.position.set(0, 0, 2.2);
    mascot.root.rotation.y = Math.PI; // Face toward storekeeper & counter!
    scene.add(mascot.root);

    const keys = new Set<string>();
    const onKeyDown = (e: KeyboardEvent) => keys.add(e.code);
    const onKeyUp = (e: KeyboardEvent) => keys.delete(e.code);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    const onResize = () => {
      if (!container) return;
      const nw = container.clientWidth || 820;
      const nh = container.clientHeight || 560;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    };
    window.addEventListener('resize', onResize);

    const clock = new THREE.Clock();
    let rafId = 0;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.elapsedTime;

      // WASD movement inside the room!
      let mx = 0;
      let mz = 0;
      if (keys.has('KeyW') || keys.has('ArrowUp')) mz -= 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) mz += 1;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) mx -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) mx += 1;

      const moving = mx !== 0 || mz !== 0;
      if (moving) {
        const len = Math.hypot(mx, mz);
        mx /= len;
        mz /= len;
        const speed = 3.4;
        let nx = THREE.MathUtils.clamp(mascot.root.position.x + mx * speed * dt, -4.5, 4.5);
        let nz = THREE.MathUtils.clamp(mascot.root.position.z + mz * speed * dt, -1.65, 4.25);
        const r = 0.66;
        for (const b of interiorBoxes) {
          const dx = nx - b.cx;
          const dz = nz - b.cz;
          const hw = b.hw + r;
          const hd = b.hd + r;
          if (Math.abs(dx) < hw && Math.abs(dz) < hd) {
            const ox = hw - Math.abs(dx);
            const oz = hd - Math.abs(dz);
            if (ox < oz) nx += dx >= 0 ? ox : -ox;
            else nz += dz >= 0 ? oz : -oz;
          }
        }
        nx = THREE.MathUtils.clamp(nx, -4.5, 4.5);
        nz = THREE.MathUtils.clamp(nz, -1.65, 4.25);
        mascot.root.position.set(nx, 0, nz);
        const targetYaw = Math.atan2(mx, mz);
        // Shortest-angle smooth turn
        let diff = targetYaw - mascot.root.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        mascot.root.rotation.y += diff * 0.22;
      }

      mascot.updateAnimation(elapsed, moving ? 1 : 0);

      // Gentle NPC storekeeper idle nod + collision-free fellow shoppers browsing exhibits & shelves!
      npcHead.position.y = 1.68 + Math.sin(elapsed * 2.2) * 0.02;
      const resolveNpcPos = (px: number, pz: number, r = 0.42): [number, number] => {
        let nx = THREE.MathUtils.clamp(px, -4.4, 4.4);
        let nz = THREE.MathUtils.clamp(pz, -1.6, 4.1);
        for (const b of interiorBoxes) {
          const dx = nx - b.cx;
          const dz = nz - b.cz;
          const hw = b.hw + r;
          const hd = b.hd + r;
          if (Math.abs(dx) < hw && Math.abs(dz) < hd) {
            const ox = hw - Math.abs(dx);
            const oz = hd - Math.abs(dz);
            if (ox < oz) nx += dx >= 0 ? ox : -ox;
            else nz += dz >= 0 ? oz : -oz;
          }
        }
        // Keep clear of player burger mascot too!
        const dmX = nx - mascot.root.position.x;
        const dmZ = nz - mascot.root.position.z;
        const dm = Math.hypot(dmX, dmZ);
        if (dm > 0.001 && dm < 0.85) {
          nx += (dmX / dm) * (0.85 - dm);
          nz += (dmZ / dm) * (0.85 - dm);
        }
        return [THREE.MathUtils.clamp(nx, -4.4, 4.4), THREE.MathUtils.clamp(nz, -1.6, 4.1)];
      };

      for (const npc of shopNpcs) {
        const [wx, wz, lx, lz] = npc.waypoints[npc.wpIdx];
        const dx = wx - npc.root.position.x;
        const dz = wz - npc.root.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.20) {
          const step = Math.min(dist, npc.speed * dt);
          const [nx, nz] = resolveNpcPos(
            npc.root.position.x + (dx / dist) * step,
            npc.root.position.z + (dz / dist) * step
          );
          npc.root.position.x = nx;
          npc.root.position.z = nz;
          npc.root.position.y = Math.abs(Math.sin(elapsed * 6.5 + npc.seed)) * 0.04;
          const wantYaw = Math.atan2(dx, dz);
          let diff = wantYaw - npc.root.rotation.y;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          npc.root.rotation.y += diff * Math.min(1, dt * 6);
        } else {
          npc.root.position.y = 0;
          const lookYaw = Math.atan2(lx - npc.root.position.x, lz - npc.root.position.z) + Math.sin(elapsed * 1.1 + npc.seed) * 0.35;
          let diff = lookYaw - npc.root.rotation.y;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          npc.root.rotation.y += diff * Math.min(1, dt * 3.5);
          npc.pauseTimer -= dt;
          if (npc.pauseTimer <= 0) {
            npc.wpIdx = (npc.wpIdx + 1) % npc.waypoints.length;
            npc.pauseTimer = 3.2 + (npc.seed % 3) * 1.4;
          }
        }
      }
      // Personal-space separation between indoor NPC shoppers
      for (let i = 0; i < shopNpcs.length; i++) {
        for (let j = i + 1; j < shopNpcs.length; j++) {
          const a = shopNpcs[i].root.position;
          const b = shopNpcs[j].root.position;
          const dx = a.x - b.x;
          const dz = a.z - b.z;
          const d = Math.hypot(dx, dz);
          if (d > 0.001 && d < 0.78) {
            const p = (0.78 - d) * 0.5;
            const [ax, az] = resolveNpcPos(a.x + (dx / d) * p, a.z + (dz / d) * p);
            const [bx, bz] = resolveNpcPos(b.x - (dx / d) * p, b.z - (dz / d) * p);
            a.x = ax; a.z = az;
            b.x = bx; b.z = bz;
          }
        }
      }

      controls.update();
      renderer.render(scene, camera);
    };

    animate();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', onResize);
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [store]);

  const partnerStore = store.diversionPartnerId ? STORE_MAP[store.diversionPartnerId] : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/82 p-3 backdrop-blur-md sm:p-5">
      <div className="flex h-[min(88vh,740px)] w-[min(1180px,96vw)] flex-col overflow-hidden rounded-2xl border border-amber-500/40 bg-slate-950 shadow-2xl md:flex-row">
        {/* Left: Live Interactive 3D Shop Interior Room */}
        <div className="relative min-h-[280px] min-w-0 flex-1 bg-stone-950 md:min-h-0">
          <div ref={mountRef} className="h-full w-full" />

          {/* Top-left interior HUD badge */}
          <div className="pointer-events-none absolute left-3 top-3 rounded-xl border border-amber-400/35 bg-slate-950/80 px-3 py-2 backdrop-blur-md">
            <div className="flex items-center gap-2">
              <span className="rounded bg-amber-500/25 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-300">
                {store.code} · 3D 室内实景漫游
              </span>
              <span className="text-xs font-bold text-white">{store.name}</span>
            </div>
            <div className="mt-0.5 text-[10px] text-slate-300">
              按 <kbd className="rounded bg-slate-800 px-1 text-amber-200">W A S D</kbd>{' '}
              控制汉堡萌宠在店内走动 · 鼠标拖动环视货架与吧台
            </div>
          </div>

          {/* Bottom-left Exit to Street Button */}
          <button
            type="button"
            onClick={onCloseToStreet}
            className="absolute bottom-3 left-3 flex items-center gap-1.5 rounded-xl border border-slate-600 bg-slate-900/90 px-3.5 py-2 text-xs font-bold text-white shadow-lg backdrop-blur-md transition hover:border-amber-400 hover:text-amber-200"
          >
            <DoorOpen className="h-4 w-4 text-amber-400" />
            推门回到油化厂街上 (ESC)
          </button>
        </div>

        {/* Right: Storekeeper Dialogue, Menu/Crafts & Closed-Loop Voucher Redemption */}
        <div className="flex min-h-0 w-full flex-col justify-between border-t border-slate-800 bg-slate-900/95 p-4 md:w-[356px] md:border-l md:border-t-0">
          <div className="space-y-3 overflow-y-auto pr-0.5">
            <div className="flex items-center justify-between">
              <span className="rounded-full border border-sky-500/30 bg-sky-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-sky-300">
                模拟经营闭环体验 · 无真实支付
              </span>
              <span className="text-[11px] text-amber-300">{store.tag}</span>
            </div>

            {/* Storekeeper NPC Dialogue */}
            <div className="rounded-xl border border-amber-500/30 bg-amber-950/25 p-3">
              <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
                <MessageSquareQuote className="h-4 w-4" />
                {info.keeperTitle}
              </div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-slate-200">
                {info.keeperQuote}
              </p>
            </div>

            {voucher && (
              <div className="rounded-xl border border-emerald-400/50 bg-emerald-950/45 p-2.5 text-[11px] text-emerald-200">
                <div className="flex items-center gap-1.5 font-bold text-emerald-300">
                  <Ticket className="h-4 w-4" />
                  {voucher.rule.label}（{voucher.code}）
                </div>
                <div className="mt-0.5 text-[10px]">
                  {voucher.redeemed
                    ? '模拟核销成功，可沿返场路线回到原店。'
                    : discountedPrice === null
                      ? '当前商品未达用券门槛，可更换符合条件的体验或商品。'
                      : '仅限本点位使用一次。'}
                </div>
              </div>
            )}

            {/* Store Menu / Craft Items */}
            <div>
              <div className="mb-1.5 text-xs font-bold text-slate-200">
                店内特色体验与商品（点击选择模拟体验）
              </div>
              <div className="space-y-1.5">
                {info.items.map((item, idx) => {
                  const active = selectedIdx === idx;
                  const finalP = (voucher && getVoucherPayable(voucher, item.price)) ?? item.price;
                  return (
                    <button
                      key={item.name}
                      type="button"
                      onClick={() => setSelectedIdx(idx)}
                      className={`flex w-full items-center justify-between rounded-xl border p-2.5 text-left transition ${
                        active
                          ? 'border-amber-400 bg-amber-500/15'
                          : 'border-slate-800 bg-slate-950/70 hover:border-slate-600'
                      }`}
                    >
                      <div>
                        <div className="text-xs font-semibold text-white">{item.name}</div>
                        <span className="mt-0.5 inline-block rounded bg-slate-800 px-1.5 py-0.2 text-[9px] text-amber-200">
                          {item.tag}
                        </span>
                      </div>
                      <div className="text-right font-mono">
                        {finalP < item.price && (
                          <div className="text-[10px] text-slate-500 line-through">
                            ¥{item.price}
                          </div>
                        )}
                        <div className="text-sm font-bold text-emerald-300">¥{finalP}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {actionToast && (
              <div className="flex items-start gap-2 rounded-xl border border-emerald-400/50 bg-emerald-950/60 p-2.5 text-[11px] leading-relaxed text-emerald-100">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                <span>{actionToast}</span>
              </div>
            )}
          </div>

          {/* Bottom Action CTA Buttons */}
          <div className="mt-3 space-y-2 border-t border-slate-800 pt-3">
            {onReturnToSource && (
              <button
                type="button"
                onClick={onReturnToSource}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-cyan-400/50 bg-cyan-500/15 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25"
              >
                <Navigation className="h-4 w-4" /> 沿路线返场
              </button>
            )}
            {store.queueSpilloverSource && partnerStore ? (
              <button
                type="button"
                onClick={() => onTakeQueueAndWalkToPartner(store.id as QueueSource)}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 py-2.5 text-xs font-extrabold text-slate-950 shadow-lg transition hover:brightness-110"
              >
                <Navigation className="h-4 w-4" />
                模拟排队取号 → 出门自动走去【{partnerStore.shortName}】
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => {
                if (voucher && discountedPrice !== null) {
                  setActionToast(null);
                  onRedeem(store.id, voucher.code, selectedItem.price);
                } else {
                  setActionToast(`模拟预约成功！「${selectedItem.name}」（模拟金额 ¥${selectedItem.price}，无真实支付）。`);
                }
              }}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 py-2.5 text-xs font-extrabold text-slate-950 shadow-lg transition hover:brightness-110"
            >
              {discountedPrice !== null ? (
                <>
                  <Sparkles className="h-4 w-4" />
                  模拟核销（¥{discountedPrice}）
                </>
              ) : (
                <>
                  <ShoppingBag className="h-4 w-4" />
                  模拟预约/体验「{selectedItem.name.slice(0, 9)}…」（¥{selectedItem.price}）
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
