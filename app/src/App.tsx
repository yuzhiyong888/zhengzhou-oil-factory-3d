import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  ChevronLeft,
  ChevronRight,
  Compass,
  DoorOpen,
  Eye,
  Flame,
  Footprints,
  Info,
  Layers,
  MapPin,
  Navigation,
  Orbit,
  Pause,
  Play,
  RotateCcw,
  Search,
  Send,
  Settings2,
  Sliders,
  Sparkles,
  Store,
  Ticket,
  TrendingUp,
  Upload,
  X,
} from 'lucide-react';
import { STORE_MAP, type StoreZone } from './data/oilFactoryData';
import { POINT_OPERATIONS } from './data/pointOperations';
import {
  BASELINE_PARAMS,
  RECOMMENDED_PARAMS,
  findParkRoute,
  runSimulation,
  type PopupAnchorMode,
  type RouteResult,
  type SimParams,
} from './engine/simulation';
import {
  generateAIRecommendation,
  queryAIAdvisor,
  type ExternalLLMConfig,
  type OptimizationGoal,
} from './engine/aiAdvisor';
import {
  OilFactoryScene,
  type CameraPreset,
  type SceneLayers,
} from './components/OilFactoryScene';
import { ComparisonCharts } from './components/ComparisonCharts';
import { PointDiagnosisPanel } from './components/PointDiagnosisPanel';
import { ShopInteriorModal } from './components/ShopInteriorModal';
import { getVoucherPayable, issueQueueVoucher, type QueueSource, type QueueVoucher } from './engine/queueVoucher';

interface SimulatedTicket {
  voucher: QueueVoucher;
  sourceStoreId: QueueSource;
  sourceStoreName: string;
  waitMins: number;
  peakExample: boolean;
  partnerStoreId: string;
  partnerStoreName: string;
  distanceMeters: number;
  walkMinutes: number;
}

interface QueueSession {
  ticket: SimulatedTicket | null;
  sequence: number;
  redeemedCount: number;
}

export function App() {
  // Time & View Mode (Default 17:00 Golden Hour — ultra-realistic sunlit red brick, long chimney shadow & 5 silos!)
  const [displayHour, setDisplayHour] = useState<number>(17.0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [droneCruise, setDroneCruise] = useState<boolean>(false);
  const [viewMode, setViewMode] = useState<'baseline' | 'simulated'>('simulated');

  const hour = Math.round(displayHour);

  const formatTimeLabel = (h: number) => {
    const whole = Math.floor(h);
    const mins = Math.round((h - whole) * 60);
    return `${String(whole).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
  };

  const getTimeAtmosphereLabel = (h: number) => {
    if (h < 16) return '晴空暖阳';
    if (h < 18) return '黄金斜阳';
    if (h < 19.5) return '蓝调暮色';
    return '霓虹夜高峰';
  };

  // What-if Simulation Parameters (initialized to a clear demonstrated intervention state)
  const [params, setParams] = useState<SimParams>(RECOMMENDED_PARAMS);

  // Scene Layers & Camera Requests
  const [layers, setLayers] = useState<SceneLayers>({
    heatmap: true,
    crowd: true,
    labels: true,
    interventions: true,
  });
  const [pureAerial, setPureAerial] = useState<boolean>(false);
  const togglePureAerial = useCallback(() => {
    setPureAerial((prev) => {
      const next = !prev;
      if (next) {
        setLayers({ heatmap: false, crowd: true, labels: false, interventions: false });
        setLeftOpen(false);
        setRightOpen(false);
        setSelectedStoreId(null);
      } else {
        setLayers({ heatmap: true, crowd: true, labels: true, interventions: true });
        setLeftOpen(true);
        setRightOpen(true);
      }
      return next;
    });
  }, []);
  const [cameraPresetReq, setCameraPresetReq] = useState<{
    preset: CameraPreset;
    seq: number;
  } | null>(null);
  const [focusStoreReq, setFocusStoreReq] = useState<{
    storeId: string;
    seq: number;
  } | null>(null);

  // Selection, Search & 3D Route Navigation
  const [selectedStoreId, setSelectedStoreId] = useState<string | null>(null);
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const qaEndRef = useRef<HTMLDivElement>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [zoneFilter, setZoneFilter] = useState<'all' | StoreZone>('all');
  const [activeRoute, setActiveRoute] = useState<RouteResult | null>(null);
  const [queueSession, setQueueSession] = useState<QueueSession>({ ticket: null, sequence: 48, redeemedCount: 0 });
  const { ticket: simulatedTicket, redeemedCount: liveRedemptionCount } = queueSession;

  // Left & Right Panel Tabs
  const [leftTab, setLeftTab] = useState<'stores' | 'whatif'>('whatif');
  const [rightTab, setRightTab] = useState<'kpi' | 'ai'>('kpi');

  // AI Advisor State
  const [aiGoal, setAiGoal] = useState<OptimizationGoal>('balance_roi');
  const [aiAppliedBanner, setAiAppliedBanner] = useState<string | null>(null);
  const [qaInput, setQaInput] = useState('');
  const [qaLoading, setQaLoading] = useState(false);
  const [qaHistory, setQaHistory] = useState<
    { role: 'user' | 'ai'; text: string; source?: 'llm' | 'local' }[]
  >([
    {
      role: 'ai',
      source: 'local',
      text: '你好！我是郑州记忆·1952油化厂3D数智商圈 AI 经营顾问。你可以直接点击上方「一键寻优」，或问我关于晚高峰排队分流、背街冷区激活与改造 ROI 的任何问题。',
    },
  ]);
  const [showLLMConfig, setShowLLMConfig] = useState(false);
  const [llmConfig, setLlmConfig] = useState<ExternalLLMConfig>({
    endpoint: 'https://api.openai.com/v1/chat/completions',
    apiKey: '',
    model: 'gpt-4o-mini',
  });

  // Info / Methodology Modal & External .glb Photorealistic Model Import
  const [showMethodModal, setShowMethodModal] = useState(false);
  const [customGlbUrl, setCustomGlbUrl] = useState<string | null>(null);
  const [customGlbName, setCustomGlbName] = useState<string | null>(null);
  const glbInputRef = useRef<HTMLInputElement>(null);

  // Burger Mascot Street Roam & 3D Shop Interior State
  const [roamMode, setRoamMode] = useState(false);
  const [firstPerson, setFirstPerson] = useState(false);
  const [nearStoreId, setNearStoreId] = useState<string | null>(null);
  const [interiorStoreId, setInteriorStoreId] = useState<string | null>(null);
  const [autoWalkReq, setAutoWalkReq] = useState<{ seq: number } | null>(null);
  const [teleportStoreReq, setTeleportStoreReq] = useState<{
    storeId: string;
    seq: number;
  } | null>(null);
  const storeTicket = simulatedTicket?.partnerStoreId === interiorStoreId ? simulatedTicket : null;

  const toggleRoamMode = useCallback((nextRoam?: boolean) => {
    setRoamMode((prev) => {
      const target = nextRoam !== undefined ? nextRoam : !prev;
      if (target) {
        setDroneCruise(false);
        setLeftOpen(false);
        setRightOpen(false);
        setSelectedStoreId(null);
      } else {
        setLeftOpen(true);
        setRightOpen(true);
        setFirstPerson(false);
      }
      return target;
    });
  }, []);

  // Global keyboard shortcuts: [V] toggle 1st/3rd person in roam mode, [E] enter nearest/selected shop
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (interiorStoreId) return;
      if (e.code === 'KeyV' && roamMode) {
        setFirstPerson((fp) => !fp);
      } else if (e.code === 'KeyE') {
        const targetStore = nearStoreId ?? selectedStoreId;
        if (targetStore) {
          setInteriorStoreId(targetStore);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [roamMode, nearStoreId, selectedStoreId, interiorStoreId]);

  const handleGlbFile = useCallback((file: File | undefined) => {
    if (!file) return;
    setCustomGlbUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return URL.createObjectURL(file);
    });
    setCustomGlbName(file.name);
  }, []);

  // Run live deterministic simulation snapshot
  const snapshot = useMemo(() => runSimulation(hour, params), [hour, params]);
  const nearbyPoint = roamMode && !interiorStoreId ? snapshot.stores.find(({ store }) => store.id === nearStoreId) : undefined;

  // Compute AI optimization recommendation for selected goal & hour
  const aiRec = useMemo(() => generateAIRecommendation(hour, aiGoal), [hour, aiGoal]);

  // Time-of-day autoplay effect (smooth half-hour photographic progression 10:00 -> 23:00)
  useEffect(() => {
    if (!isPlaying) return;
    const timer = window.setInterval(() => {
      setDisplayHour((prev) => (prev >= 23 ? 10 : Number((prev + 0.5).toFixed(1))));
    }, 1150);
    return () => window.clearInterval(timer);
  }, [isPlaying]);

  // Auto-scroll AI Q&A to newest response
  useEffect(() => {
    qaEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [qaHistory, qaLoading]);

  const handleSelectStore = useCallback((id: string | null) => {
    setSelectedStoreId(id);
    if (id) {
      setDroneCruise(false);
      setFocusStoreReq((prev) => ({ storeId: id, seq: (prev?.seq ?? 0) + 1 }));
    }
  }, []);

  const triggerCameraPreset = (preset: CameraPreset) => {
    if (roamMode) setRoamMode(false);
    setDroneCruise(false);
    setCameraPresetReq((prev) => ({ preset, seq: (prev?.seq ?? 0) + 1 }));
  };

  const startMascotWalkAlongRoute = (fromId: string, toStoreId: string) => {
    const route = findParkRoute(fromId, toStoreId);
    if (!route) return;
    setActiveRoute(route);
    setDroneCruise(false);
    setRoamMode(true);
    setFirstPerson(false);
    setLeftOpen(false);
    setRightOpen(false);
    setSelectedStoreId(null);
    setInteriorStoreId(null);
    setAutoWalkReq((prev) => ({ seq: (prev?.seq ?? 0) + 1 }));
  };

  const handleCancelDroneCruise = useCallback(() => {
    setDroneCruise(false);
  }, []);

  const triggerRouteToStore = (fromId: string, toStoreId: string) => {
    const route = findParkRoute(fromId, toStoreId);
    if (route) {
      setActiveRoute(route);
      setSelectedStoreId(toStoreId);
    }
  };

  // Simulated Queue Take-Number -> Cold-Zone Voucher Diversion Closed Loop (No real payment!)
  const triggerSimulatedQueueDiversion = (hotStoreId: QueueSource) => {
    const comp = snapshot.stores.find((s) => s.store.id === hotStoreId);
    if (!comp || !comp.store.diversionPartnerId) return;
    const partner = STORE_MAP[comp.store.diversionPartnerId];
    const route = findParkRoute(hotStoreId, partner.id);
    if (!route) return;

    const currentWait = viewMode === 'baseline' ? comp.currentBaseline.waitMins : comp.currentSimulated.waitMins;
    const peakExample = currentWait < 20;
    const walkWait = peakExample
      ? runSimulation(20, BASELINE_PARAMS).stores.find(({ store }) => store.id === hotStoreId)?.currentBaseline.waitMins ?? currentWait
      : currentWait;

    // Ensure simulated mode & coupon visibility so user sees the 3D diversion immediately
    setViewMode('simulated');
    if (params.crossCoupon < 60) {
      setParams((p) => ({ ...p, crossCoupon: 75, neonWayfinding: Math.max(p.neonWayfinding, 70) }));
    }
    setActiveRoute(route);
    setSelectedStoreId(partner.id);
    setQueueSession((previous) => ({
      ...previous,
      sequence: previous.sequence + 1,
      ticket: {
        voucher: issueQueueVoucher(hotStoreId, previous.sequence + 1),
        sourceStoreId: hotStoreId,
        sourceStoreName: comp.store.shortName,
        waitMins: walkWait,
        peakExample,
        partnerStoreId: partner.id,
        partnerStoreName: partner.shortName,
        distanceMeters: route.distanceMeters,
        walkMinutes: route.walkMinutes,
      },
    }));
  };

  const redeemSimulatedVoucher = (storeId: string, code: string, itemPrice: number) => {
    setQueueSession((previous) => {
      const ticket = previous.ticket;
      if (!ticket || ticket.partnerStoreId !== storeId || ticket.voucher.code !== code || getVoucherPayable(ticket.voucher, itemPrice) === null) {
        return previous;
      }
      return {
        ...previous,
        redeemedCount: previous.redeemedCount + 1,
        ticket: { ...ticket, voucher: { ...ticket.voucher, redeemed: true } },
      };
    });
  };

  const applyAIRecommendation = () => {
    setParams(aiRec.recommendedParams);
    setViewMode('simulated');
    setLayers((l) => ({ ...l, interventions: true }));
    setAiAppliedBanner(`已应用【${aiRec.goalTitle}】最优参数至 3D 孪生场景`);
    window.setTimeout(() => setAiAppliedBanner(null), 4000);
  };

  const handleAskAI = async (customQ?: string) => {
    const q = (customQ ?? qaInput).trim();
    if (!q || qaLoading) return;
    setQaInput('');
    setQaHistory((prev) => [...prev, { role: 'user', text: q }]);
    setQaLoading(true);
    const res = await queryAIAdvisor(q, snapshot, llmConfig);
    setQaHistory((prev) => [...prev, { role: 'ai', text: res.answer, source: res.source }]);
    setQaLoading(false);
  };

  // Filtered store list
  const filteredStores = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return snapshot.stores.filter((sc) => {
      if (zoneFilter !== 'all' && sc.store.zone !== zoneFilter) return false;
      if (!q) return true;
      return (
        sc.store.name.toLowerCase().includes(q) ||
        sc.store.shortName.toLowerCase().includes(q) ||
        sc.store.category.toLowerCase().includes(q) ||
        sc.store.code.toLowerCase().includes(q) ||
        sc.store.tag.toLowerCase().includes(q)
      );
    });
  }, [snapshot.stores, searchQuery, zoneFilter]);

  const selectedStoreComp = useMemo(
    () => snapshot.stores.find((s) => s.store.id === selectedStoreId) ?? null,
    [snapshot.stores, selectedStoreId]
  );

  // KPI deltas
  const bKPI = snapshot.baselineKPIs;
  const sKPI = snapshot.simulatedKPIs;
  const coldRateDelta = Number((sKPI.coldEntryRate - bKPI.coldEntryRate).toFixed(1));
  const coldRatePctLift =
    bKPI.coldEntryRate > 0 ? Math.round((coldRateDelta / bKPI.coldEntryRate) * 100) : 0;
  const balanceDelta = sKPI.balanceIndex - bKPI.balanceIndex;
  const queueDropDelta = Number((bKPI.mainQueueDropRate - sKPI.mainQueueDropRate).toFixed(1));
  const revDelta = sKPI.coldAvgDailyRevenue - bKPI.coldAvgDailyRevenue;

  const isIntervened =
    params.neonWayfinding > 0 ||
    params.crossCoupon > 0 ||
    params.popupAnchor !== 'none' ||
    params.nightExtension;

  return (
    <div
      className="relative h-screen w-screen overflow-hidden bg-slate-950 text-slate-100"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const file = e.dataTransfer.files?.[0];
        if (file && (file.name.endsWith('.glb') || file.name.endsWith('.gltf'))) {
          handleGlbFile(file);
        }
      }}
    >
      <input
        ref={glbInputRef}
        type="file"
        accept=".glb,.gltf"
        className="hidden"
        onChange={(e) => handleGlbFile(e.target.files?.[0])}
      />
      {/* ==================== FULL-BLEED 3D VIEWPORT ==================== */}
      <div className="absolute inset-0">
        <OilFactoryScene
          snapshot={snapshot}
          displayHour={displayHour}
          viewMode={viewMode}
          selectedStoreId={selectedStoreId}
          onSelectStore={handleSelectStore}
          activeRoute={activeRoute}
          layers={layers}
          droneCruise={droneCruise}
          onCancelDroneCruise={handleCancelDroneCruise}
          cameraPresetRequest={cameraPresetReq}
          focusStoreRequest={focusStoreReq}
          customGlbUrl={customGlbUrl}
          roamMode={roamMode}
          firstPerson={firstPerson}
          pauseRoamInput={Boolean(interiorStoreId || showMethodModal)}
          autoWalkRequest={autoWalkReq}
          teleportStoreRequest={teleportStoreReq}
          onNearStoreChange={setNearStoreId}
          onAutoWalkArrived={(arrivedId) => {
            setNearStoreId(arrivedId);
          }}
        />
      </div>

      {/* ==================== TOP HEADER BAR ==================== */}
      <header className="pointer-events-none absolute inset-x-0 top-0 z-20 flex flex-wrap items-center justify-between gap-2 bg-gradient-to-b from-slate-950/95 via-slate-950/75 to-transparent px-4 py-2.5">
        {/* Title & Compliance Pill */}
        <div className="pointer-events-auto flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-orange-500/40 bg-gradient-to-br from-orange-600/80 to-red-700/80 shadow-lg shadow-orange-950/60">
            <Flame className="h-5 w-5 text-amber-100" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-sm font-bold tracking-wide text-white sm:text-base">
                烟囱之下·动线新生
              </h1>
              <span className="hidden rounded border border-amber-400/35 bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-200 md:inline">
                郑州记忆·1952油化厂 3D数智商圈
              </span>
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[10px] text-slate-400">
              <span>金水区 · 数智金水赛道一</span>
              <span className="rounded border border-sky-500/25 bg-slate-900/90 px-1.5 py-0.5 text-sky-300">
                模拟推演数据 · 非真实商业系统 · 无真实支付
              </span>
            </div>
          </div>
        </div>

        {/* Center Dramatic Before / After Mode Toggle + Burger Mascot Street Roam Button */}
        <div className="pointer-events-auto flex items-center gap-2">
          <div className="flex items-center gap-1 rounded-xl border border-slate-700/80 bg-slate-900/90 p-1 shadow-xl backdrop-blur-md">
            <button
              type="button"
              onClick={() => setViewMode('baseline')}
              className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-all ${
                viewMode === 'baseline'
                  ? 'bg-red-500/90 text-white shadow-md shadow-red-950/60'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              改造前 · 现状
            </button>
            <button
              type="button"
              onClick={() => setViewMode('simulated')}
              className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-all ${
                viewMode === 'simulated'
                  ? 'bg-gradient-to-r from-emerald-500 to-cyan-500 text-slate-950 shadow-md shadow-emerald-950/60'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              改造后 · 推演
            </button>
          </div>

          <button
            type="button"
            onClick={() => toggleRoamMode()}
            className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-extrabold shadow-xl transition-all ${
              roamMode
                ? 'border-amber-300 bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 ring-2 ring-amber-300/50'
                : 'border-amber-400/50 bg-slate-900/90 text-amber-200 hover:bg-amber-500/20'
            }`}
            title="切换汉堡萌宠第一/第三人称上街走动并推门进店体验"
          >
            <Footprints className="h-4 w-4" />
            {roamMode ? '退出逛街 · 回大屏' : '🍔 萌宠逛街进店'}
          </button>
        </div>

        {/* Right Camera Presets + Drone Cruise + Layer Controls + Pure Aerial + Info */}
        <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-1.5">
          <div className="flex items-center gap-0.5 rounded-lg border border-slate-700/70 bg-slate-900/85 p-1 backdrop-blur-md">
            {(
              [
                ['overview', '全景'],
                ['silos', '五谷筒仓'],
                ['tanks', '双子罐'],
                ['chimney', '烟囱主街'],
                ['west_alley', '赤陶西巷'],
              ] as [CameraPreset, string][]
            ).map(([preset, label]) => (
              <button
                key={preset}
                type="button"
                onClick={() => triggerCameraPreset(preset)}
                className="rounded px-1.5 py-1 text-[11px] text-slate-300 transition hover:bg-slate-700/80 hover:text-white"
              >
                {label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setDroneCruise((c) => !c)}
              className={`ml-0.5 flex items-center gap-1 rounded px-1.5 py-1 text-[11px] font-medium transition ${
                droneCruise
                  ? 'bg-amber-500 text-slate-950 shadow'
                  : 'text-amber-300 hover:bg-amber-500/20'
              }`}
              title="一键开启/关闭无人机360°环绕巡航（录屏神器）"
            >
              <Orbit className="h-3 w-3" />
              巡航
            </button>
          </div>

          <div className="flex items-center gap-1 rounded-lg border border-slate-700/70 bg-slate-900/85 p-1 backdrop-blur-md">
            {(
              [
                ['heatmap', '热力', '开关地面客流冷热分布图层'],
                ['crowd', '人流', '开关260个动态游客人流粒子'],
                ['labels', '标签', '开关12个店铺名称悬浮胶囊'],
                ['interventions', '改造层', '开关推演新增的铁艺导视灯牌、金色导流飞线与木舞台/非遗市集摊位'],
              ] as [keyof SceneLayers, string, string][]
            ).map(([key, label, tip]) => (
              <button
                key={key}
                type="button"
                title={tip}
                onClick={() => {
                  const nextVal = !layers[key];
                  setLayers((prev) => ({ ...prev, [key]: nextVal }));
                  if (key === 'interventions' && nextVal && viewMode === 'baseline') {
                    setViewMode('simulated');
                  }
                }}
                className={`flex items-center gap-1 rounded px-2 py-1 text-[11px] transition ${
                  layers[key]
                    ? 'bg-sky-500/25 text-sky-200 ring-1 ring-sky-400/40'
                    : 'text-slate-500 hover:text-slate-300'
                }`}
              >
                <Layers className="h-3 w-3" />
                {label}
              </button>
            ))}
            <button
              type="button"
              onClick={togglePureAerial}
              title="一键切换纯净实景航拍视角（隐藏热力、标签、飞线与侧栏，还原纯粹3D实景）"
              className={`ml-0.5 flex items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold transition ${
                pureAerial
                  ? 'bg-emerald-500 text-slate-950 shadow'
                  : 'text-emerald-300 hover:bg-emerald-500/20'
              }`}
            >
              <Eye className="h-3 w-3" />
              {pureAerial ? '退出纯净' : '纯净航拍'}
            </button>
          </div>

          {customGlbUrl ? (
            <button
              type="button"
              onClick={() => {
                URL.revokeObjectURL(customGlbUrl);
                setCustomGlbUrl(null);
                setCustomGlbName(null);
              }}
              className="flex items-center gap-1 rounded-lg border border-emerald-400/60 bg-emerald-950/85 px-2 py-1.5 text-[11px] text-emerald-200 backdrop-blur-md hover:bg-emerald-900"
              title={`已加载外部模型：${customGlbName ?? ''}（点击卸载）`}
            >
              <X className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">卸载GLB</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => glbInputRef.current?.click()}
              className="flex items-center gap-1 rounded-lg border border-slate-700/70 bg-slate-900/85 px-2 py-1.5 text-[11px] text-slate-200 backdrop-blur-md transition hover:border-cyan-400/50 hover:text-cyan-200"
              title="支持导入或直接拖入队友用实拍图生成的 .glb 实景三维模型（混元3D/Tripo/Blender/倾斜摄影）"
            >
              <Upload className="h-3.5 w-3.5 text-cyan-400" />
              <span className="hidden sm:inline">导入GLB</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowMethodModal(true)}
            className="flex items-center gap-1 rounded-lg border border-slate-700/70 bg-slate-900/85 px-2.5 py-1.5 text-[11px] text-slate-200 backdrop-blur-md transition hover:border-amber-400/50 hover:text-amber-200"
            title="痛点定义、模拟数据口径与合规说明"
          >
            <Info className="h-3.5 w-3.5 text-amber-400" />
            <span className="hidden sm:inline">痛点与口径</span>
          </button>
        </div>
      </header>

      {/* ==================== LEFT CONTROL & DIRECTORY PANEL ==================== */}
      {!leftOpen && (
        <button
          type="button"
          onClick={() => setLeftOpen(true)}
          className="pointer-events-auto absolute left-3 top-28 z-20 flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950/90 px-2.5 py-2 text-xs font-semibold text-orange-300 shadow-lg backdrop-blur-md hover:border-orange-400"
        >
          <ChevronRight className="h-4 w-4" />
          推演与检索
        </button>
      )}
      <aside
        className={`pointer-events-auto absolute bottom-20 left-3 top-16 z-20 flex w-[308px] flex-col overflow-hidden rounded-xl border border-slate-700/70 bg-slate-950/84 shadow-2xl backdrop-blur-md transition-transform duration-200 ${
          leftOpen ? 'translate-x-0' : '-translate-x-[330px]'
        }`}
      >
        {/* Panel Tabs */}
        <div className="flex items-center border-b border-slate-800 bg-slate-900/70 p-1">
          <div className="grid flex-1 grid-cols-2 gap-1">
            <button
              type="button"
              onClick={() => setLeftTab('whatif')}
              className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-semibold transition ${
                leftTab === 'whatif'
                  ? 'bg-orange-500/20 text-orange-300 ring-1 ring-orange-400/40'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Sliders className="h-3.5 w-3.5" />
              推演与排队闭环
            </button>
            <button
              type="button"
              onClick={() => setLeftTab('stores')}
              className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-semibold transition ${
                leftTab === 'stores'
                  ? 'bg-sky-500/20 text-sky-300 ring-1 ring-sky-400/40'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Store className="h-3.5 w-3.5" />
              店铺检索 ({snapshot.stores.length})
            </button>
          </div>
          <button
            type="button"
            onClick={() => setLeftOpen(false)}
            className="ml-1 rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
            title="收起左侧面板"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
        </div>

        {leftTab === 'whatif' ? (
          <div className="flex-1 space-y-3 overflow-y-auto p-3">
            {/* Quick Action Bar */}
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-300">
                四大动线与冷区改造杠杆
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setParams(BASELINE_PARAMS);
                    setViewMode('baseline');
                  }}
                  className="flex items-center gap-1 rounded border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10px] text-slate-400 hover:text-white"
                >
                  <RotateCcw className="h-2.5 w-2.5" />
                  重置现状
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setParams(RECOMMENDED_PARAMS);
                    setViewMode('simulated');
                  }}
                  className="rounded border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-300 hover:bg-emerald-500/25"
                >
                  推荐组合
                </button>
              </div>
            </div>

            {viewMode === 'baseline' && (
              <div className="flex items-center justify-between rounded-lg border border-red-500/40 bg-red-950/40 px-2.5 py-1.5 text-[11px] text-red-200">
                <span>当前 3D 处于「改造前现状」视角</span>
                <button
                  type="button"
                  onClick={() => setViewMode('simulated')}
                  className="rounded bg-emerald-500 px-1.5 py-0.5 text-[10px] font-semibold text-slate-950"
                >
                  切到推演
                </button>
              </div>
            )}

            {/* Lever 1: Neon Wayfinding */}
            <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-2.5">
              <div className="mb-1 flex items-center justify-between text-xs">
                <span className="font-medium text-cyan-200">1. 西巷霓虹导视与光影走廊</span>
                <span className="font-mono font-bold text-cyan-400">{params.neonWayfinding}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={params.neonWayfinding}
                onChange={(e) => {
                  setParams((p) => ({ ...p, neonWayfinding: Number(e.target.value) }));
                  setViewMode('simulated');
                }}
                className="w-full cursor-pointer"
              />
              <p className="mt-1 text-[10px] leading-relaxed text-slate-400">
                点亮老厂房巷道霓虹灯牌与地面光影引导线，打破院墙遮挡导致的冷区视觉盲区。
              </p>
            </div>

            {/* Lever 2: Cross-Zone Queue Voucher */}
            <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-2.5">
              <div className="mb-1 flex items-center justify-between text-xs">
                <span className="font-medium text-amber-200">2. 主街等位—冷区异业联名券</span>
                <span className="font-mono font-bold text-amber-400">{params.crossCoupon}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={params.crossCoupon}
                onChange={(e) => {
                  setParams((p) => ({ ...p, crossCoupon: Number(e.target.value) }));
                  setViewMode('simulated');
                }}
                className="w-full cursor-pointer"
              />
              <p className="mt-1 text-[10px] leading-relaxed text-slate-400">
                用主街长等位样例演示手作或旧物仓联动。券仅在对应点位核销一次，场景显示金色导流弧线。
              </p>
            </div>

            {/* Lever 3: Pop-up Micro-Stage Anchor */}
            <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-2.5">
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <span className="font-medium text-purple-200">3. 冷区快闪微演艺/市集锚点</span>
                <span className="text-[10px] text-purple-300">3D 实时落位</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    ['none', '关闭锚点'],
                    ['tanks', '双子罐民谣舞台'],
                    ['north', '西巷非遗微市集'],
                    ['both', '双节点联动'],
                  ] as [PopupAnchorMode, string][]
                ).map(([modeKey, label]) => (
                  <button
                    key={modeKey}
                    type="button"
                    onClick={() => {
                      setParams((p) => ({ ...p, popupAnchor: modeKey }));
                      setViewMode('simulated');
                    }}
                    className={`rounded-md border px-2 py-1.5 text-[11px] font-medium transition ${
                      params.popupAnchor === modeKey
                        ? 'border-purple-400 bg-purple-500/25 text-purple-100'
                        : 'border-slate-700/80 bg-slate-950/60 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Lever 4: Evening Extension */}
            <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/70 p-2.5">
              <div>
                <div className="text-xs font-medium text-emerald-200">
                  4. 冷区 19:00–22:30 协同延时营业
                </div>
                <p className="mt-0.5 text-[10px] text-slate-400">
                  消除“夜市正旺、背街早闭”潮汐错配（观察21:00灯光）
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setParams((p) => ({ ...p, nightExtension: !p.nightExtension }));
                  setViewMode('simulated');
                }}
                className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                  params.nightExtension ? 'bg-emerald-500' : 'bg-slate-700'
                }`}
              >
                <span
                  className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                    params.nightExtension ? 'left-5' : 'left-0.5'
                  }`}
                />
              </button>
            </div>

            {/* Simulated Queue & Order-Diversion Closed Loop Box */}
            <div className="rounded-xl border border-amber-500/40 bg-gradient-to-br from-amber-950/50 via-slate-900/90 to-slate-950 p-3">
              <div className="mb-1.5 flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
                  <Ticket className="h-4 w-4" />
                  模拟等位取号→冷区导流闭环
                </div>
                <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[9px] text-amber-200">
                  无真实支付
                </span>
              </div>
              <p className="mb-2 text-[10px] leading-relaxed text-slate-300">
                一键体验主街高峰排队取号后，系统自动派发附近冷区核销券并生成 3D 步行导航路径：
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => triggerSimulatedQueueDiversion('S03')}
                  className="whitespace-nowrap rounded-lg border border-orange-500/50 bg-orange-500/20 px-2 py-1.5 text-[11px] font-semibold text-orange-200 transition hover:bg-orange-500/35"
                >
                  朱雀烤场→手作
                </button>
                <button
                  type="button"
                  onClick={() => triggerSimulatedQueueDiversion('S04')}
                  className="whitespace-nowrap rounded-lg border border-rose-500/50 bg-rose-500/20 px-2 py-1.5 text-[11px] font-semibold text-rose-200 transition hover:bg-rose-500/35"
                >
                  白塔酒馆→旧物仓
                </button>
              </div>

              {simulatedTicket && (
                <div className="mt-2.5 rounded-lg border border-emerald-500/40 bg-slate-950/90 p-2 text-[10px]">
                  <div className="flex items-center justify-between text-emerald-300">
                    <span className="font-mono font-bold">模拟排号 {simulatedTicket.voucher.code}</span>
                    <span>{simulatedTicket.peakExample ? '20:00 基准样例 · ' : ''}预计等位 {simulatedTicket.waitMins} 分钟</span>
                  </div>
                  <div className="mt-1 text-slate-200">
                    {simulatedTicket.sourceStoreName} →{' '}
                    <span className="font-semibold text-cyan-300">
                      {simulatedTicket.partnerStoreName}
                    </span>{' '}
                    （步行 {simulatedTicket.distanceMeters}m / 约 {simulatedTicket.walkMinutes} 分钟）
                  </div>
                  <div className="mt-1 rounded bg-emerald-500/15 px-1.5 py-1 text-emerald-200">
                    {simulatedTicket.voucher.rule.label} · {simulatedTicket.voucher.redeemed ? '已核销' : '待核销'}
                  </div>
                  <button
                    type="button"
                    onClick={() => startMascotWalkAlongRoute(simulatedTicket.sourceStoreId, simulatedTicket.partnerStoreId)}
                    className="mt-1.5 flex w-full items-center justify-center gap-1 rounded-md bg-gradient-to-r from-amber-400 to-emerald-400 py-1.5 text-[11px] font-extrabold text-slate-950 shadow hover:brightness-110"
                  >
                    <Footprints className="h-3.5 w-3.5" />
                    派汉堡萌宠沿 3D 导航走过去进店！
                  </button>
                </div>
              )}
            </div>
          </div>
        ) : (
          /* Store Search & Directory Tab */
          <div className="flex flex-1 flex-col overflow-hidden p-2.5">
            <div className="relative mb-2">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="检索点位名称、业态或编号（如 S09 / 非遗）"
                className="w-full rounded-lg border border-slate-700/80 bg-slate-900/90 py-1.5 pl-8 pr-7 text-xs text-slate-100 placeholder-slate-500 focus:border-sky-400 focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-2 text-slate-400 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="mb-2 flex gap-1">
              {(
                [
                  ['all', '全部(12)'],
                  ['cold', '背街冷区(6)'],
                  ['hotspot', '热区(4)'],
                  ['warm', '温区(2)'],
                ] as ['all' | StoreZone, string][]
              ).map(([zk, label]) => (
                <button
                  key={zk}
                  type="button"
                  onClick={() => setZoneFilter(zk)}
                  className={`flex-1 rounded-md py-1 text-[10px] font-medium transition ${
                    zoneFilter === zk
                      ? 'bg-sky-500/25 text-sky-200 ring-1 ring-sky-400/50'
                      : 'bg-slate-900 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex-1 space-y-1.5 overflow-y-auto pr-0.5">
              {filteredStores.map((sc) => {
                const m = viewMode === 'baseline' ? sc.currentBaseline : sc.currentSimulated;
                const isSel = selectedStoreId === sc.store.id;
                const statusColor =
                  m.status === 'overloaded'
                    ? 'bg-red-500/20 text-red-300 border-red-500/40'
                    : m.status === 'busy'
                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                    : m.status === 'cold'
                    ? 'bg-sky-500/15 text-sky-300 border-sky-500/35'
                    : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40';

                return (
                  <div
                    key={sc.store.id}
                    onClick={() => handleSelectStore(sc.store.id)}
                    className={`cursor-pointer rounded-lg border p-2 transition ${
                      isSel
                        ? 'border-cyan-400/80 bg-cyan-950/40'
                        : 'border-slate-800 bg-slate-900/65 hover:border-slate-600'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <div className="flex items-center gap-1.5 truncate">
                        <span className="font-mono text-[10px] text-slate-400">{sc.store.code}</span>
                        <span className="truncate text-xs font-semibold text-slate-100">
                          {sc.store.name}
                        </span>
                      </div>
                      <span className={`shrink-0 rounded border px-1.5 py-0.5 text-[9px] ${statusColor}`}>
                        {!m.isOpen
                          ? '已打烊'
                          : m.status === 'overloaded'
                          ? `排队${m.waitMins}m`
                          : m.status === 'cold'
                          ? '冷区偏低'
                          : m.status === 'busy'
                          ? '较旺'
                          : '健康活跃'}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[10px] text-slate-400">
                      <span>{sc.store.category}</span>
                      <span>
                        转化{' '}
                        <strong className="text-slate-200">{sc.dailyBaselineEntryRate}%</strong>
                        {isIntervened && (
                          <>
                            <ArrowRight className="mx-0.5 inline h-2.5 w-2.5 text-emerald-400" />
                            <strong className="text-emerald-300">
                              {sc.dailySimulatedEntryRate}%
                            </strong>
                          </>
                        )}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </aside>

      {/* ==================== RIGHT KPI COMPARISON & AI ADVISOR PANEL ==================== */}
      {!rightOpen && (
        <button
          type="button"
          onClick={() => setRightOpen(true)}
          className="pointer-events-auto absolute right-3 top-28 z-20 flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950/90 px-2.5 py-2 text-xs font-semibold text-emerald-300 shadow-lg backdrop-blur-md hover:border-emerald-400"
        >
          <ChevronLeft className="h-4 w-4" />
          指标与AI
        </button>
      )}
      <aside
        className={`pointer-events-auto absolute bottom-20 right-3 top-16 z-20 flex w-[348px] flex-col overflow-hidden rounded-xl border border-slate-700/70 bg-slate-950/84 shadow-2xl backdrop-blur-md transition-transform duration-200 ${
          rightOpen ? 'translate-x-0' : 'translate-x-[370px]'
        }`}
      >
        {/* Tabs */}
        <div className="flex items-center border-b border-slate-800 bg-slate-900/70 p-1">
          <button
            type="button"
            onClick={() => setRightOpen(false)}
            className="mr-1 rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
            title="收起右侧面板"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
          <div className="grid flex-1 grid-cols-2 gap-1">
            <button
              type="button"
              onClick={() => setRightTab('kpi')}
              className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-semibold transition ${
                rightTab === 'kpi'
                  ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/40'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <TrendingUp className="h-3.5 w-3.5" />
              改造前后经营对比
            </button>
            <button
              type="button"
              onClick={() => setRightTab('ai')}
              className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-semibold transition ${
                rightTab === 'ai'
                  ? 'bg-purple-500/20 text-purple-300 ring-1 ring-purple-400/40'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Bot className="h-3.5 w-3.5" />
              AI 诊断与决策建议
            </button>
          </div>
        </div>

        {rightTab === 'kpi' ? (
          <div className="flex-1 space-y-3 overflow-y-auto p-3">
            {/* Headline Single Core Business KPI Card */}
            <div className="rounded-xl border border-emerald-500/45 bg-gradient-to-br from-emerald-950/70 via-slate-900/90 to-slate-950 p-3 shadow-lg">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-emerald-300">
                  核心经营指标 · 背街冷区有效进店转化率
                </span>
                <span className="rounded-full bg-emerald-500/25 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-200">
                  {coldRateDelta >= 0 ? `+${coldRateDelta}pp` : `${coldRateDelta}pp`} (
                  {coldRatePctLift >= 0 ? `+${coldRatePctLift}%` : `${coldRatePctLift}%`})
                </span>
              </div>
              <div className="mt-2 flex items-baseline justify-between">
                <div>
                  <div className="text-[10px] text-slate-400">改造前（现状基准）</div>
                  <div className="font-mono text-xl font-bold text-slate-400 line-through decoration-red-400/70">
                    {bKPI.coldEntryRate}%
                  </div>
                </div>
                <ArrowRight className="h-5 w-5 text-emerald-400" />
                <div className="text-right">
                  <div className="text-[10px] text-emerald-300">改造后（当前推演）</div>
                  <div className="font-mono text-3xl font-extrabold text-emerald-300">
                    {sKPI.coldEntryRate}%
                  </div>
                </div>
              </div>
            </div>

            {/* 3 Secondary Linked Business KPIs */}
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-lg border border-slate-800 bg-slate-900/75 p-2">
                <div className="text-[10px] text-slate-400">冷热均衡度</div>
                <div className="mt-1 flex items-baseline gap-1">
                  <span className="font-mono text-base font-bold text-sky-300">
                    {sKPI.balanceIndex}
                  </span>
                  <span className="text-[10px] text-slate-500">/100</span>
                </div>
                <div className="mt-0.5 text-[10px] text-emerald-400">
                  现状 {bKPI.balanceIndex} ({balanceDelta >= 0 ? `+${balanceDelta}` : balanceDelta})
                </div>
              </div>

              <div className="rounded-lg border border-slate-800 bg-slate-900/75 p-2">
                <div className="text-[10px] text-slate-400">高峰排队流失</div>
                <div className="mt-1 flex items-baseline gap-1">
                  <span className="font-mono text-base font-bold text-amber-300">
                    {sKPI.mainQueueDropRate}%
                  </span>
                </div>
                <div className="mt-0.5 text-[10px] text-emerald-400">
                  现状 {bKPI.mainQueueDropRate}% (↓{queueDropDelta}pp)
                </div>
              </div>

              <div className="rounded-lg border border-slate-800 bg-slate-900/75 p-2">
                <div className="text-[10px] text-slate-400">冷区店均日营收</div>
                <div className="mt-1 font-mono text-base font-bold text-emerald-300">
                  ¥{sKPI.coldAvgDailyRevenue.toLocaleString()}
                </div>
                <div className="mt-0.5 text-[10px] text-emerald-400">
                  {revDelta >= 0 ? `+¥${revDelta.toLocaleString()}` : `¥${revDelta}`}
                </div>
              </div>
            </div>

            {/* ROI & Payback Summary */}
            <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/75 px-3 py-2 text-[11px]">
              <div>
                <span className="text-slate-400">预估月投入 </span>
                <span className="font-mono font-semibold text-slate-200">
                  ¥{sKPI.monthlyCost.toLocaleString()}
                </span>
              </div>
              <div>
                <span className="text-slate-400">月增收 </span>
                <span className="font-mono font-semibold text-emerald-300">
                  +¥{sKPI.monthlyGain.toLocaleString()}
                </span>
              </div>
              <div>
                <span className="text-slate-400">回本 </span>
                <span className="font-mono font-bold text-amber-300">
                  {sKPI.paybackDays > 0 ? `${sKPI.paybackDays}天` : '--'}
                </span>
              </div>
            </div>

            {/* ECharts Dual Comparison Charts */}
            <ComparisonCharts snapshot={snapshot} />
          </div>
        ) : (
          /* AI Diagnosis & Decision Optimization Tab */
          <div className="flex flex-1 flex-col overflow-hidden p-3">
            <div className="flex-1 space-y-2.5 overflow-y-auto pr-0.5">
              {/* Explicit AI Role Transparency Box (15-point rubric alignment) */}
              <div className="rounded-lg border border-purple-500/35 bg-purple-950/35 p-2.5 text-[10px] leading-relaxed text-purple-100">
                <div className="mb-1 font-semibold text-purple-300">
                  AI 介入环节与替代的人工判断
                </div>
                {aiRec.replacedHumanJudgment}
              </div>

              {/* Optimization Goal Selector + One-Click Apply */}
              <div className="rounded-lg border border-slate-800 bg-slate-900/75 p-2.5">
                <div className="mb-1.5 text-[11px] font-semibold text-slate-200">
                  选择经营优化目标（多目标参数寻优）
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      ['balance_roi', 'ROI均衡'],
                      ['cold_growth', '冷区最大'],
                      ['decongestion', '高峰疏堵'],
                    ] as [OptimizationGoal, string][]
                  ).map(([g, label]) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setAiGoal(g)}
                      className={`rounded-md py-1.5 text-[11px] font-medium transition ${
                        aiGoal === g
                          ? 'bg-purple-500/30 text-purple-100 ring-1 ring-purple-400'
                          : 'bg-slate-950 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="mt-2 rounded bg-slate-950/80 px-2 py-1.5 text-[10px] text-slate-300">
                  AI 寻优结果：导视{' '}
                  <strong className="text-cyan-300">{aiRec.recommendedParams.neonWayfinding}%</strong>{' '}
                  · 联名券{' '}
                  <strong className="text-amber-300">{aiRec.recommendedParams.crossCoupon}%</strong>{' '}
                  · 锚点{' '}
                  <strong className="text-purple-300">
                    {aiRec.recommendedParams.popupAnchor === 'both'
                      ? '双节点'
                      : aiRec.recommendedParams.popupAnchor === 'tanks'
                      ? '四罐区'
                      : aiRec.recommendedParams.popupAnchor === 'north'
                      ? '北院'
                      : '无'}
                  </strong>{' '}
                  · 延时{' '}
                  <strong className="text-emerald-300">
                    {aiRec.recommendedParams.nightExtension ? '开' : '关'}
                  </strong>
                  <div className="mt-0.5 text-emerald-400">
                    预计冷区转化 {aiRec.kpiPreview.coldEntryRateBefore}% →{' '}
                    {aiRec.kpiPreview.coldEntryRateAfter}% · 约 {aiRec.kpiPreview.paybackDays} 天回本
                  </div>
                </div>

                <button
                  type="button"
                  onClick={applyAIRecommendation}
                  className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-purple-500 to-cyan-500 py-2 text-xs font-bold text-slate-950 shadow-lg transition hover:brightness-110"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  一键将 AI 最优方案应用到 3D 场景
                </button>

                {aiAppliedBanner && (
                  <div className="mt-1.5 rounded bg-emerald-500/20 px-2 py-1 text-center text-[10px] text-emerald-200">
                    {aiAppliedBanner}
                  </div>
                )}
              </div>

              {/* Automatic Spatial Diagnosis */}
              <div className="rounded-lg border border-slate-800 bg-slate-900/75 p-2.5">
                <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-amber-300">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  AI 自动空间痛点诊断（{hour}:00）
                </div>
                <ul className="space-y-1.5 text-[10px] leading-relaxed text-slate-300">
                  {aiRec.diagnosisPoints.map((pt, i) => (
                    <li key={i} className="rounded bg-slate-950/60 px-2 py-1.5">
                      {pt}
                    </li>
                  ))}
                </ul>
              </div>

              {/* Action Plan Cards */}
              <div className="rounded-lg border border-slate-800 bg-slate-900/75 p-2.5">
                <div className="mb-1.5 text-[11px] font-semibold text-emerald-300">
                  分点位落地策略清单
                </div>
                <div className="space-y-1.5">
                  {aiRec.actionPlan.map((item, idx) => (
                    <div
                      key={idx}
                      className="rounded border border-slate-800 bg-slate-950/70 p-2 text-[10px]"
                    >
                      <div className="font-semibold text-cyan-300">{item.target}</div>
                      <div className="mt-0.5 text-slate-300">{item.action}</div>
                      <div className="mt-0.5 text-emerald-400">预期：{item.expectedImpact}</div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Interactive AI Q&A */}
              <div className="rounded-lg border border-slate-800 bg-slate-900/75 p-2.5">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-slate-200">AI 经营决策问答</span>
                  <button
                    type="button"
                    onClick={() => setShowLLMConfig((v) => !v)}
                    className="flex items-center gap-1 text-[10px] text-slate-400 hover:text-cyan-300"
                  >
                    <Settings2 className="h-3 w-3" />
                    {llmConfig.apiKey ? '已配外部大模型' : '可选外部API'}
                  </button>
                </div>

                {showLLMConfig && (
                  <div className="mb-2 space-y-1.5 rounded border border-slate-700 bg-slate-950 p-2 text-[10px]">
                    <div className="text-slate-400">
                      默认离线引擎零依赖可用；如需答辩联网调用 OpenAI 兼容大模型可在此填入：
                    </div>
                    <input
                      type="text"
                      value={llmConfig.endpoint}
                      onChange={(e) => setLlmConfig((c) => ({ ...c, endpoint: e.target.value }))}
                      placeholder="API Endpoint"
                      className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-slate-200"
                    />
                    <div className="grid grid-cols-2 gap-1">
                      <input
                        type="password"
                        value={llmConfig.apiKey}
                        onChange={(e) => setLlmConfig((c) => ({ ...c, apiKey: e.target.value }))}
                        placeholder="API Key (可选)"
                        className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-slate-200"
                      />
                      <input
                        type="text"
                        value={llmConfig.model}
                        onChange={(e) => setLlmConfig((c) => ({ ...c, model: e.target.value }))}
                        placeholder="Model"
                        className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-slate-200"
                      />
                    </div>
                  </div>
                )}

                <div className="mb-2 flex flex-wrap gap-1">
                  {['晚高峰排队流失怎么降？', '预算有限先改哪项？', '为什么20点后背街冷清？'].map(
                    (presetQ) => (
                      <button
                        key={presetQ}
                        type="button"
                        onClick={() => handleAskAI(presetQ)}
                        className="rounded-full border border-slate-700 bg-slate-950 px-2 py-0.5 text-[10px] text-slate-300 hover:border-cyan-400 hover:text-cyan-200"
                      >
                        {presetQ}
                      </button>
                    )
                  )}
                </div>

                <div className="mb-2 max-h-36 space-y-1.5 overflow-y-auto">
                  {qaHistory.map((msg, i) => (
                    <div
                      key={i}
                      className={`rounded-lg px-2 py-1.5 text-[10px] leading-relaxed ${
                        msg.role === 'user'
                          ? 'ml-6 bg-sky-500/20 text-sky-100'
                          : 'mr-2 border border-slate-800 bg-slate-950/85 text-slate-200'
                      }`}
                    >
                      {msg.role === 'ai' && (
                        <span className="mr-1 rounded bg-purple-500/25 px-1 py-0.2 text-[9px] text-purple-200">
                          {msg.source === 'llm' ? 'LLM' : 'AI引擎'}
                        </span>
                      )}
                      {msg.text}
                    </div>
                  ))}
                  {qaLoading && (
                    <div className="text-[10px] text-slate-400">AI 正在分析当前孪生数据...</div>
                  )}
                  <div ref={qaEndRef} />
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleAskAI();
                  }}
                  className="flex gap-1"
                >
                  <input
                    type="text"
                    value={qaInput}
                    onChange={(e) => setQaInput(e.target.value)}
                    placeholder="输入经营优化问题..."
                    className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 placeholder-slate-500 focus:border-purple-400 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={qaLoading}
                    className="flex items-center justify-center rounded-lg bg-purple-500 px-2.5 text-white transition hover:bg-purple-400 disabled:opacity-50"
                  >
                    <Send className="h-3.5 w-3.5" />
                  </button>
                </form>
              </div>
            </div>
          </div>
        )}
      </aside>

      {/* ==================== SELECTED STORE FLOATING INSPECTOR & 3D ROUTE HUD ==================== */}
      {selectedStoreComp && (
        <div
          className={`pointer-events-auto absolute bottom-20 z-20 w-[292px] rounded-xl border border-cyan-500/40 bg-slate-950/90 p-3 shadow-2xl backdrop-blur-md transition-all ${
            leftOpen ? 'left-[330px]' : 'left-3'
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5">
                <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-cyan-300">
                  {selectedStoreComp.store.code}
                </span>
                <span className="text-[10px] text-amber-300">{selectedStoreComp.store.tag}</span>
              </div>
              <h3 className="mt-1 text-sm font-bold text-white">{selectedStoreComp.store.name}</h3>
            </div>
            <button
              type="button"
              onClick={() => setSelectedStoreId(null)}
              className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <p className="mt-1 text-[10px] leading-relaxed text-slate-300">
            痛点假设 · {POINT_OPERATIONS[selectedStoreComp.store.id]?.pain}
          </p>

          <div className="mt-2 grid grid-cols-3 gap-1.5 rounded-lg bg-slate-900/90 p-2 text-center text-[10px]">
            <div>
              <div className="text-slate-400">{hour}:00 进店</div>
              <div className="font-mono text-xs font-bold text-white">
                {selectedStoreComp.currentBaseline.entries} →{' '}
                <span className="text-emerald-300">
                  {selectedStoreComp.currentSimulated.entries}
                </span>
              </div>
            </div>
            <div>
              <div className="text-slate-400">全天转化率</div>
              <div className="font-mono text-xs font-bold text-white">
                {selectedStoreComp.dailyBaselineEntryRate}% →{' '}
                <span className="text-cyan-300">{selectedStoreComp.dailySimulatedEntryRate}%</span>
              </div>
            </div>
            <div>
              <div className="text-slate-400">日均预估营收</div>
              <div className="font-mono text-xs font-bold text-emerald-300">
                ¥{selectedStoreComp.dailySimulatedRevenue.toLocaleString()}
              </div>
            </div>
          </div>

          <div className="mt-2 grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setInteriorStoreId(selectedStoreComp.store.id)}
              className="col-span-2 flex items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-amber-400 to-orange-500 py-1.5 text-xs font-extrabold text-slate-950 shadow hover:brightness-110"
            >
              <DoorOpen className="h-3.5 w-3.5" />
              推门进 3D 店内体验 (快捷键 E)
            </button>
            <button
              type="button"
              onClick={() => startMascotWalkAlongRoute('GATE', selectedStoreComp.store.id)}
              className="flex items-center justify-center gap-1 rounded-lg border border-emerald-500/50 bg-emerald-500/20 py-1.5 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/30"
            >
              <Footprints className="h-3 w-3" />
              萌宠从南门走去
            </button>
            {selectedStoreComp.store.queueSpilloverSource ? (
              <button
                type="button"
                onClick={() =>
                  triggerSimulatedQueueDiversion(selectedStoreComp.store.id as 'S03' | 'S04')
                }
                className="flex items-center justify-center gap-1 rounded-lg border border-amber-500/50 bg-amber-500/20 py-1.5 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/30"
              >
                <Ticket className="h-3 w-3" />
                模拟等位分流
              </button>
            ) : (
              <button
                type="button"
                onClick={() => startMascotWalkAlongRoute('S03', selectedStoreComp.store.id)}
                className="flex items-center justify-center gap-1 rounded-lg border border-sky-500/50 bg-sky-500/20 py-1.5 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/30"
              >
                <Compass className="h-3 w-3" />
                萌宠从烤场导流
              </button>
            )}
          </div>

          {activeRoute && (
            <div className="mt-2 rounded-lg border border-emerald-500/35 bg-emerald-950/40 p-2 text-[10px]">
              <div className="flex items-center justify-between font-semibold text-emerald-300">
                <span className="flex items-center gap-1">
                  <MapPin className="h-3 w-3" />
                  3D 步行导航：{activeRoute.fromLabel} → {activeRoute.toLabel}
                </span>
                <button
                  type="button"
                  onClick={() => setActiveRoute(null)}
                  className="text-slate-400 hover:text-white"
                >
                  清除
                </button>
              </div>
              <div className="mt-0.5 text-slate-300">
                全程约 <strong>{activeRoute.distanceMeters} 米</strong> · 步行{' '}
                <strong>{activeRoute.walkMinutes} 分钟</strong>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================== ROAM HUD & DOORWAY ENTER PROMPT ==================== */}
      {roamMode && (
        <div className="pointer-events-auto absolute left-1/2 top-16 z-20 flex -translate-x-1/2 flex-wrap items-center justify-center gap-2 rounded-2xl border border-amber-400/45 bg-slate-950/88 px-3.5 py-2 text-[11px] shadow-2xl backdrop-blur-md">
          <span className="font-bold text-amber-300">
            🍔 {firstPerson ? '第一人称平视' : '第三人称汉堡萌宠'}逛街中
          </span>
          <span className="hidden text-slate-300 md:inline">
            <kbd className="rounded bg-slate-800 px-1 text-amber-200">WASD</kbd> 走动 ·{' '}
            <kbd className="rounded bg-slate-800 px-1 text-amber-200">Shift</kbd> 快跑 · 鼠标拖拽转视角 ·{' '}
            <kbd className="rounded bg-slate-800 px-1 text-amber-200">E</kbd> 进店
          </span>
          <button
            type="button"
            onClick={() => setFirstPerson((fp) => !fp)}
            className="rounded-lg border border-sky-400/40 bg-sky-500/20 px-2 py-0.5 text-[10px] font-semibold text-sky-200 hover:bg-sky-500/30"
          >
            切视角 [V]
          </button>
          {activeRoute && (
            <button
              type="button"
              onClick={() => setAutoWalkReq((prev) => ({ seq: (prev?.seq ?? 0) + 1 }))}
              className="rounded-lg border border-emerald-400/50 bg-emerald-500/25 px-2 py-0.5 text-[10px] font-semibold text-emerald-200 hover:bg-emerald-500/35"
            >
              自动跟导航走
            </button>
          )}
          {liveRedemptionCount > 0 && (
            <span className="rounded-full bg-emerald-500/25 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
              已模拟核销 {liveRedemptionCount} 次
            </span>
          )}
        </div>
      )}

      {nearbyPoint && (
        <PointDiagnosisPanel
          key={nearbyPoint.store.id}
          comparison={nearbyPoint}
          viewMode={viewMode}
          llmConfig={llmConfig}
          onEnter={() => setInteriorStoreId(nearbyPoint.store.id)}
        />
      )}

      {/* ==================== 3D INTERACTIVE SHOP INTERIOR MODAL ==================== */}
      {interiorStoreId && STORE_MAP[interiorStoreId] && (
        <ShopInteriorModal
          key={interiorStoreId}
          store={STORE_MAP[interiorStoreId]}
          voucher={storeTicket?.voucher}
          onCloseToStreet={() => {
            const exitedId = interiorStoreId;
            setInteriorStoreId(null);
            if (!roamMode) {
              toggleRoamMode(true);
              setTeleportStoreReq((prev) => ({
                storeId: exitedId,
                seq: (prev?.seq ?? 0) + 1,
              }));
            }
          }}
          onTakeQueueAndWalkToPartner={(hotId) => {
            triggerSimulatedQueueDiversion(hotId);
            const partnerId = STORE_MAP[hotId].diversionPartnerId;
            if (partnerId) {
              startMascotWalkAlongRoute(hotId, partnerId);
            }
          }}
          onRedeem={redeemSimulatedVoucher}
          onReturnToSource={storeTicket?.voucher.redeemed
            ? () => startMascotWalkAlongRoute(storeTicket.partnerStoreId, storeTicket.sourceStoreId)
            : undefined}
        />
      )}

      {/* ==================== BOTTOM DIURNAL TIMELINE BAR ==================== */}
      <footer className="pointer-events-auto absolute bottom-3 left-1/2 z-20 flex w-[min(740px,calc(100vw-24px))] -translate-x-1/2 items-center gap-3 rounded-xl border border-slate-700/80 bg-slate-950/88 px-4 py-2 shadow-2xl backdrop-blur-md">
        <button
          type="button"
          onClick={() => setIsPlaying((p) => !p)}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-orange-500 text-slate-950 shadow transition hover:bg-orange-400"
          title={isPlaying ? '暂停时段演化' : '播放全天 10:00-23:00 光影与客流演化'}
        >
          {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
        </button>

        <div className="w-16 shrink-0 text-center">
          <div className="font-mono text-sm font-bold text-amber-300">
            {formatTimeLabel(displayHour)}
          </div>
          <div className="text-[9px] text-slate-300">{getTimeAtmosphereLabel(displayHour)}</div>
        </div>

        <div className="flex-1">
          <input
            type="range"
            min={10}
            max={23}
            step={0.5}
            value={displayHour}
            onChange={(e) => {
              setIsPlaying(false);
              setDisplayHour(Number(e.target.value));
            }}
            className="w-full cursor-pointer"
          />
          <div className="flex justify-between font-mono text-[9px] text-slate-400">
            <span>10:00</span>
            <span>14:00 晴空</span>
            <span className="text-amber-300">17:00 斜阳</span>
            <span className="text-purple-300">18:30 蓝调</span>
            <span className="text-orange-400">20:30 夜市</span>
            <span>23:00</span>
          </div>
        </div>

        <div className="hidden items-center gap-1 sm:flex">
          {(
            [
              [14.0, '晴空'],
              [17.0, '斜阳'],
              [18.5, '蓝调'],
              [20.5, '夜景'],
            ] as [number, string][]
          ).map(([h, lb]) => (
            <button
              key={h}
              type="button"
              onClick={() => {
                setIsPlaying(false);
                setDisplayHour(h);
              }}
              className={`rounded px-2 py-1 text-[10px] font-medium transition ${
                Math.abs(displayHour - h) < 0.26
                  ? 'bg-amber-500/25 text-amber-200 ring-1 ring-amber-400/50'
                  : 'bg-slate-900 text-slate-400 hover:text-white'
              }`}
            >
              {lb}
            </button>
          ))}
        </div>
      </footer>

      {/* ==================== PAIN POINT & DATA COMPLIANCE MODAL ==================== */}
      {showMethodModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
          <div className="max-h-[86vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-700 bg-slate-900 p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h2 className="text-base font-bold text-white">
                  痛点定义、模拟数据口径与合规声明
                </h2>
                <p className="text-xs text-slate-400">
                  数智金水·青年黑客松 赛道一（3D数智商圈）· 郑州记忆·1952油化厂创意园
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowMethodModal(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs leading-relaxed text-slate-300">
              <div className="rounded-lg border border-orange-500/30 bg-orange-950/30 p-3">
                <div className="font-bold text-orange-300">一、真实商业痛点定义</div>
                <p className="mt-1">
                  <strong>痛点主体：</strong>郑州记忆·1952油化厂背街/深院中小文创、非遗手作、独立咖啡及旧物仓主理人商户（6家典型点位）与园区运营方。
                </p>
                <p className="mt-1">
                  <strong>发生环节：</strong>入园动线分流、夜间导视触达、主街高峰等位溢出转化环节。游客集中于南门“郑州”墙—烟囱烤场—精酿主街一线导致晚高峰严重排队流失，而一墙之隔的西巷与北院四罐区曝光极低、20:00即早早冷清。
                </p>
              </div>

              <div className="rounded-lg border border-emerald-500/30 bg-emerald-950/30 p-3">
                <div className="font-bold text-emerald-300">二、核心经营指标与推演公式</div>
                <p className="mt-1">
                  <strong>主指标（冷区有效进店转化率）</strong> = ∑冷区6店有效进店人次 / ∑冷区6店过店客流。指标来自分时仿真，手动模拟核销单独计数。改造杠杆分别作用于过店分流、进店转化、等位流失与营业窗口。
                </p>
              </div>

              <div className="rounded-lg border border-sky-500/30 bg-sky-950/30 p-3">
                <div className="font-bold text-sky-300">三、数据脱敏与赛事红线合规声明</div>
                <ul className="mt-1 list-disc space-y-1 pl-4">
                  <li>本系统展示的12个点位客流、排队、等位时长、核销券与营收均为基于园区公开空间肌理构建的<strong>模拟仿真数据</strong>，不包含任何未脱敏真实用户隐私数据。</li>
                  <li>本系统<strong>未接入也不宣称接入</strong>任何真实商业 POS、收银、票务系统，<strong>不涉及真实支付</strong>，<strong>不宣称与高德、美团等第三方平台存在合作关系</strong>。</li>
                  <li>AI 诊断与策略寻优引擎内置离线多目标优化算法，保证评审离线单文件 HTML 环境 100% 稳定可运行；同时预留可选 OpenAI 兼容 API 接口用于拓展自由问答。</li>
                </ul>
              </div>
            </div>

            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={() => setShowMethodModal(false)}
                className="flex items-center gap-1.5 rounded-lg bg-cyan-500 px-4 py-1.5 text-xs font-bold text-slate-950 hover:bg-cyan-400"
              >
                <Eye className="h-3.5 w-3.5" />
                返回 3D 孪生场景
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
