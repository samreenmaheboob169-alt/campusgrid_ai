import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Building2,
  CheckCircle2,
  Flame,
  Layers,
  MapPin,
  Radio,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Sun,
  Users,
  Wrench,
  Zap,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../api/AuthContext';
import { useLanguage } from '../i18n/LanguageContext';

export interface CampusMapBuilding {
  building_id: number;
  building_name: string;
  code: string;
  meter_id: string;
  floors: number;
  category: string;
  map_zone: {
    x: number;
    y: number;
    w: number;
    h: number;
    has_solar: boolean;
  };
  short_label: string;
  power_kw: number;
  estimated_kwh_today: number;
  expected_max_kw: number;
  voltage_v: number;
  power_factor: number;
  nilm_distribution: {
    ac_kw: number;
    lights_kw: number;
    lab_kw: number;
    pumps_kw: number;
  };
  occupancy_status: string;
  occupancy_detail: string;
  energy_status: 'Normal' | 'Possible Wastage' | 'Critical Fault';
  anomalies: string[];
  recommended_action: string;
  active_alert: {
    alert_id: number;
    status: string;
    priority: string;
    detected_appliances: string;
    est_waste_kw: number;
    created_at: string;
  } | null;
  last_updated: string;
}

interface CampusMapResponse {
  data_source: string;
  last_updated: string;
  summary: {
    total_campus_kw: number;
    normal_count: number;
    wastage_count: number;
    critical_count: number;
    total_buildings: number;
  };
  buildings: CampusMapBuilding[];
}

type StatusFilter = 'All' | 'Normal' | 'Possible Wastage' | 'Critical Fault';
type ViewMode = 'status' | 'heatmap';

function getHeatmapColors(powerKw: number, maxKw: number): { fill: string; stroke: string; badge: string } {
  const ratio = Math.min(1, Math.max(0, powerKw / Math.max(maxKw, 1)));
  if (ratio >= 0.78) {
    return { fill: '#FEE2E2', stroke: '#DC2626', badge: '#EF4444' };
  }
  if (ratio >= 0.55) {
    return { fill: '#FFEDD5', stroke: '#EA580C', badge: '#F97316' };
  }
  if (ratio >= 0.35) {
    return { fill: '#FEF3C7', stroke: '#D97706', badge: '#F59E0B' };
  }
  return { fill: '#E0F2FE', stroke: '#0284C7', badge: '#0EA5E9' };
}

function getStatusColors(status: CampusMapBuilding['energy_status']) {
  if (status === 'Critical Fault') {
    return {
      fill: '#FEF2F2',
      stroke: '#EF4444',
      dot: '#EF4444',
      badgeBg: 'bg-red-100 text-[#EF4444] border-red-200',
    };
  }
  if (status === 'Possible Wastage') {
    return {
      fill: '#FFFBEB',
      stroke: '#F59E0B',
      dot: '#F59E0B',
      badgeBg: 'bg-amber-100 text-[#D97706] border-amber-200',
    };
  }
  return {
    fill: '#ECFDF5',
    stroke: '#10B981',
    dot: '#10B981',
    badgeBg: 'bg-emerald-100 text-[#10B981] border-emerald-200',
  };
}

export const CampusEnergyMapPage: React.FC = () => {
  const { t } = useLanguage();
  const { hasPermission } = useAuth();
  const navigate = useNavigate();

  const [mapData, setMapData] = useState<CampusMapResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedBuildingId, setSelectedBuildingId] = useState<number | null>(null);
  const [hoveredId, setHoveredId] = useState<number | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('status');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('All');
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [busyAction, setBusyAction] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const loadMap = useCallback(() => {
    apiRequest<CampusMapResponse>('/api/campus-map')
      .then((res) => {
        setMapData(res);
        setSelectedBuildingId((prev) => {
          if (prev && res.buildings.some((b) => b.building_id === prev)) return prev;
          const firstAlerted =
            res.buildings.find((b) => b.energy_status === 'Critical Fault') ||
            res.buildings.find((b) => b.energy_status === 'Possible Wastage') ||
            res.buildings[0];
          return firstAlerted ? firstAlerted.building_id : null;
        });
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadMap();
  }, [loadMap]);

  // Automatic simulated monitoring tick every 8s when Auto-Refresh is enabled
  useEffect(() => {
    if (!autoRefresh) return;
    const timer = setInterval(() => {
      apiRequest<{ map: CampusMapResponse }>('/api/campus-map/tick', {
        method: 'POST',
        body: JSON.stringify({}),
      })
        .then((res) => setMapData(res.map))
        .catch(() => {
          // ignore transient tick errors
        });
    }, 8000);
    return () => clearInterval(timer);
  }, [autoRefresh]);

  const handleManualRefresh = async () => {
    setBusyAction(true);
    try {
      const res = await apiRequest<{ map: CampusMapResponse }>('/api/campus-map/tick', {
        method: 'POST',
        body: JSON.stringify({}),
      });
      setMapData(res.map);
      setToastMsg('Campus meter telemetry refreshed (simulated feed).');
      setTimeout(() => setToastMsg(null), 3000);
    } finally {
      setBusyAction(false);
    }
  };

  const handleSimulateAnomaly = async (anomalyType: 'wastage' | 'critical') => {
    if (!mapData) return;
    const target =
      mapData.buildings.find((b) => b.energy_status === 'Normal') ||
      mapData.buildings.find((b) => b.building_id === selectedBuildingId) ||
      mapData.buildings[0];
    if (!target) return;

    setBusyAction(true);
    try {
      const res = await apiRequest<{ generated_alerts: number[]; map: CampusMapResponse }>(
        '/api/campus-map/tick',
        {
          method: 'POST',
          body: JSON.stringify({ building_id: target.building_id, anomaly_type: anomalyType }),
        }
      );
      setMapData(res.map);
      setSelectedBuildingId(target.building_id);
      setStatusFilter('All');
      setToastMsg(
        anomalyType === 'critical'
          ? `Critical Fault simulated in ${target.building_name} — Alert #${res.generated_alerts[0] ?? ''} created.`
          : `Possible Wastage simulated in ${target.building_name} — Alert #${res.generated_alerts[0] ?? ''} created.`
      );
    } finally {
      setBusyAction(false);
    }
  };

  const handleAcknowledgeAlert = async (alertId: number) => {
    setBusyAction(true);
    try {
      await apiRequest(`/api/alerts/${alertId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'Acknowledged', reason: 'Acknowledged from Live Campus Energy Map' }),
      });
      setToastMsg(`Alert #${alertId} acknowledged by staff.`);
      loadMap();
    } finally {
      setBusyAction(false);
    }
  };

  const handleResolveBuilding = async (building: CampusMapBuilding) => {
    setBusyAction(true);
    try {
      const res = await apiRequest<{ map: CampusMapResponse }>(
        `/api/campus-map/buildings/${building.building_id}/resolve`,
        {
          method: 'POST',
          body: JSON.stringify({
            action_taken: `Verified and resolved ${building.energy_status.toLowerCase()} in ${building.building_name}`,
          }),
        }
      );
      setMapData(res.map);
      setToastMsg(`${building.building_name} verified and restored to Normal status.`);
    } finally {
      setBusyAction(false);
    }
  };

  const selectedBuilding = useMemo(
    () => mapData?.buildings.find((b) => b.building_id === selectedBuildingId) || null,
    [mapData, selectedBuildingId]
  );

  const maxBuildingKw = useMemo(() => {
    if (!mapData || mapData.buildings.length === 0) return 12;
    return Math.max(...mapData.buildings.map((b) => b.power_kw), 10);
  }, [mapData]);

  const activeAnomalyBuildings = useMemo(
    () => (mapData?.buildings || []).filter((b) => b.energy_status !== 'Normal'),
    [mapData]
  );

  if (loading || !mapData) {
    return (
      <div className="flex h-64 items-center justify-center text-sm font-semibold text-[#2563EB]">
        {t('common.loading')}
      </div>
    );
  }

  return (
    <div className="min-w-0 w-full space-y-6 text-[#0F172A]">
      {/* Page Header & Live/Simulated Telemetry Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
              <Radio className="h-3 w-3 animate-pulse text-[#F59E0B]" />
              SIMULATED TELEMETRY • AUTO-MONITORING
            </span>
            <span className="font-mono-num text-[11px] font-medium text-slate-500">
              Updated: {mapData.last_updated.replace('T', ' ')}
            </span>
          </div>
          <h1 className="mt-1.5 flex items-center gap-2 text-2xl font-extrabold tracking-tight text-[#0F172A]">
            <MapPin className="h-6 w-6 text-[#2563EB]" />
            {t('nav.campusMap')}
          </h1>
          <p className="text-xs text-slate-500">
            Interactive top-down 2D campus energy monitor — inspect normal loads, empty-room wastage, and critical equipment faults across all 10 buildings
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setAutoRefresh((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition ${
              autoRefresh
                ? 'border-emerald-200 bg-emerald-50 text-[#10B981]'
                : 'border-[#E2E8F0] bg-white text-slate-600'
            }`}
          >
            <span className={`h-2 w-2 rounded-full ${autoRefresh ? 'animate-pulse bg-[#10B981]' : 'bg-slate-400'}`} />
            {autoRefresh ? 'Live Sync ON (8s)' : 'Live Sync Paused'}
          </button>

          <button
            type="button"
            disabled={busyAction}
            onClick={handleManualRefresh}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-bold text-[#0F172A] shadow-2xs hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-[#2563EB] ${busyAction ? 'animate-spin' : ''}`} />
            Refresh
          </button>

          <button
            type="button"
            disabled={busyAction}
            onClick={() => handleSimulateAnomaly('wastage')}
            className="inline-flex items-center gap-1 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-800 hover:bg-amber-100 disabled:opacity-60"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Simulate Wastage
          </button>
          <button
            type="button"
            disabled={busyAction}
            onClick={() => handleSimulateAnomaly('critical')}
            className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-[#EF4444] hover:bg-red-100 disabled:opacity-60"
          >
            <Flame className="h-3.5 w-3.5" />
            Simulate Fault
          </button>
        </div>
      </div>

      {toastMsg ? (
        <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs font-semibold text-[#2563EB]">
          {toastMsg}
        </div>
      ) : null}

      {/* 4 Summary Cards Above the Map */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-[#E2E8F0] border-t-4 border-t-[#2563EB] bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>Total Campus Consumption</span>
            <Zap className="h-4 w-4 text-[#2563EB]" />
          </div>
          <div className="font-mono-num mt-1.5 text-2xl font-extrabold text-[#0F172A]">
            {mapData.summary.total_campus_kw.toFixed(2)} kW
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            Across {mapData.summary.total_buildings} metered campus buildings
          </div>
        </div>

        <div className="rounded-2xl border border-[#E2E8F0] border-t-4 border-t-[#10B981] bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>Operating Normally</span>
            <CheckCircle2 className="h-4 w-4 text-[#10B981]" />
          </div>
          <div className="font-mono-num mt-1.5 text-2xl font-extrabold text-[#10B981]">
            {mapData.summary.normal_count}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">Within expected baseline range</div>
        </div>

        <div className="rounded-2xl border border-[#E2E8F0] border-t-4 border-t-[#F59E0B] bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>Possible Wastage</span>
            <AlertTriangle className="h-4 w-4 text-[#F59E0B]" />
          </div>
          <div className="font-mono-num mt-1.5 text-2xl font-extrabold text-[#D97706]">
            {mapData.summary.wastage_count}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">Unoccupied load or HVAC mismatch</div>
        </div>

        <div className="rounded-2xl border border-[#E2E8F0] border-t-4 border-t-[#EF4444] bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>Critical Faults</span>
            <ShieldAlert className="h-4 w-4 text-[#EF4444]" />
          </div>
          <div className="font-mono-num mt-1.5 text-2xl font-extrabold text-[#EF4444]">
            {mapData.summary.critical_count}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">Immediate inspection recommended</div>
        </div>
      </div>

      {/* View Mode Switcher (Status View vs Energy Heatmap) + Status Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-3.5 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 mr-1">
            <Layers className="h-4 w-4 text-[#2563EB]" />
            Filter:
          </span>
          {(
            [
              { id: 'All', label: `All buildings (${mapData.summary.total_buildings})` },
              { id: 'Normal', label: `Normal (${mapData.summary.normal_count})` },
              { id: 'Possible Wastage', label: `Possible wastage (${mapData.summary.wastage_count})` },
              { id: 'Critical Fault', label: `Critical faults (${mapData.summary.critical_count})` },
            ] as Array<{ id: StatusFilter; label: string }>
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setStatusFilter(f.id)}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                statusFilter === f.id
                  ? 'bg-[#2563EB] text-white shadow-xs'
                  : 'border border-[#E2E8F0] bg-[#F4F7FB] text-slate-700 hover:bg-slate-100'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {/* Status View vs Energy Heatmap Toggle */}
        <div className="inline-flex rounded-xl border border-[#E2E8F0] bg-[#F4F7FB] p-1">
          <button
            type="button"
            onClick={() => setViewMode('status')}
            className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
              viewMode === 'status' ? 'bg-white text-[#0F172A] shadow-xs' : 'text-slate-600'
            }`}
          >
            Status View
          </button>
          <button
            type="button"
            onClick={() => setViewMode('heatmap')}
            className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
              viewMode === 'heatmap' ? 'bg-[#EF4444] text-white shadow-xs' : 'text-slate-600'
            }`}
          >
            <Flame className="h-3.5 w-3.5" />
            Energy Heatmap
          </button>
        </div>
      </div>

      {/* Main Split: Interactive Top-Down 2D Campus Map (Left) + Building Inspection Panel (Right) */}
      <div className="grid min-w-0 gap-6 lg:grid-cols-12">
        {/* Top-Down 2D Interactive SVG Campus Map */}
        <div className="min-w-0 rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-sm lg:col-span-8">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
              Top-Down 2D Campus Grid Blueprint • Click any building to inspect
            </div>

            {viewMode === 'status' ? (
              <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold">
                <span className="inline-flex items-center gap-1.5 text-[#10B981]">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#10B981]" /> Normal
                </span>
                <span className="inline-flex items-center gap-1.5 text-[#D97706]">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#F59E0B]" /> Possible Wastage
                </span>
                <span className="inline-flex items-center gap-1.5 text-[#EF4444]">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#EF4444]" /> Critical Fault
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-2 text-[11px] font-bold text-slate-600">
                <span>Low kW</span>
                <div className="h-2.5 w-28 rounded-full bg-gradient-to-r from-[#38BDF8] via-[#F59E0B] to-[#DC2626]" />
                <span>High kW ({maxBuildingKw.toFixed(1)} kW)</span>
              </div>
            )}
          </div>

          <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold text-slate-400 sm:hidden">
            <span>Swipe map horizontally to explore all blocks →</span>
          </div>
          <div className="w-full max-w-full overflow-x-auto rounded-2xl border border-[#E2E8F0] bg-[#F4F7FB] p-2">
            <svg viewBox="0 0 920 520" className="block h-auto w-full min-w-[620px] select-none sm:min-w-0">
              <defs>
                <pattern id="campusGrid" width="24" height="24" patternUnits="userSpaceOnUse">
                  <path d="M 24 0 L 0 0 0 24" fill="none" stroke="#E2E8F0" strokeWidth="0.8" />
                </pattern>
                <filter id="heatGlow" x="-20%" y="-20%" width="140%" height="140%">
                  <feGaussianBlur stdDeviation="5" result="blur" />
                  <feComposite in="SourceGraphic" in2="blur" operator="over" />
                </filter>
              </defs>

              {/* Campus Ground & Grid */}
              <rect x="0" y="0" width="920" height="520" rx="14" fill="#F8FAFC" />
              <rect x="0" y="0" width="920" height="520" rx="14" fill="url(#campusGrid)" />

              {/* Campus Roadways / Pathways */}
              <rect x="24" y="152" width="872" height="20" rx="6" fill="#E2E8F0" opacity="0.7" />
              <rect x="24" y="320" width="872" height="20" rx="6" fill="#E2E8F0" opacity="0.7" />
              <rect x="238" y="24" width="18" height="472" rx="6" fill="#E2E8F0" opacity="0.7" />
              <rect x="666" y="24" width="18" height="472" rx="6" fill="#E2E8F0" opacity="0.7" />

              {/* Central Campus Green Quad */}
              <rect
                x="278"
                y="186"
                width="368"
                height="120"
                rx="18"
                fill="#DCFCE7"
                stroke="#86EFAC"
                strokeWidth="1.5"
              />
              <circle cx="462" cy="246" r="32" fill="#BBF7D0" stroke="#4ADE80" strokeWidth="1.2" />
              <text x="462" y="243" textAnchor="middle" fill="#166534" fontSize="11" fontWeight="800">
                CENTRAL CAMPUS QUAD
              </text>
              <text x="462" y="259" textAnchor="middle" fill="#15803D" fontSize="9.5" fontWeight="600">
                Main Feeder Underground Ring
              </text>

              {/* North Compass */}
              <g transform="translate(880, 24)">
                <circle cx="0" cy="0" r="14" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.2" />
                <text x="0" y="4" textAnchor="middle" fill="#0F172A" fontSize="10" fontWeight="800">
                  N↑
                </text>
              </g>

              {/* Interactive Building Footprints */}
              {mapData.buildings.map((b) => {
                const { x, y, w, h, has_solar } = b.map_zone;
                const isSelected = selectedBuildingId === b.building_id;
                const isHovered = hoveredId === b.building_id;
                const matchesFilter = statusFilter === 'All' || b.energy_status === statusFilter;

                const statusSty = getStatusColors(b.energy_status);
                const heatSty = getHeatmapColors(b.power_kw, maxBuildingKw);

                const fill = viewMode === 'heatmap' ? heatSty.fill : statusSty.fill;
                const stroke = isSelected
                  ? '#2563EB'
                  : viewMode === 'heatmap'
                  ? heatSty.stroke
                  : statusSty.stroke;
                const dotColor = viewMode === 'heatmap' ? heatSty.badge : statusSty.dot;
                const isAlertPulse = viewMode === 'status' && b.energy_status !== 'Normal' && matchesFilter;

                return (
                  <g
                    key={b.building_id}
                    role="button"
                    tabIndex={0}
                    aria-label={`${b.building_name} - ${b.energy_status} - ${b.power_kw} kW`}
                    onClick={() => setSelectedBuildingId(b.building_id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedBuildingId(b.building_id);
                      }
                    }}
                    onMouseEnter={() => setHoveredId(b.building_id)}
                    onMouseLeave={() => setHoveredId(null)}
                    className="cursor-pointer transition-all duration-200 focus:outline-none"
                    style={{ opacity: matchesFilter ? 1 : 0.25 }}
                  >
                    {/* Subtle animated warning/critical halo */}
                    {isAlertPulse ? (
                      <rect
                        x={x - 4}
                        y={y - 4}
                        width={w + 8}
                        height={h + 8}
                        rx="16"
                        fill="none"
                        stroke={statusSty.stroke}
                        strokeWidth="2"
                        className="animate-pulse"
                        opacity="0.7"
                      />
                    ) : null}

                    {/* Building Body */}
                    <rect
                      x={x}
                      y={y}
                      width={w}
                      height={h}
                      rx="12"
                      fill={fill}
                      stroke={stroke}
                      strokeWidth={isSelected ? '3' : isHovered ? '2.4' : '1.6'}
                      filter={viewMode === 'heatmap' && b.power_kw / maxBuildingKw >= 0.7 ? 'url(#heatGlow)' : undefined}
                    />

                    {/* Rooftop Solar Array indicator */}
                    {has_solar ? (
                      <g transform={`translate(${x + w - 46}, ${y + 8})`}>
                        <rect width="36" height="14" rx="4" fill="#FEF3C7" stroke="#F59E0B" strokeWidth="1" />
                        <text x="18" y="10" textAnchor="middle" fill="#B45309" fontSize="8" fontWeight="800">
                          SOLAR
                        </text>
                      </g>
                    ) : null}

                    {/* Status indicator dot */}
                    <circle cx={x + 16} cy={y + 18} r="5.5" fill={dotColor} />

                    {/* Building Code */}
                    <text
                      x={x + 28}
                      y={y + 21}
                      fill="#475569"
                      fontSize="9.5"
                      fontWeight="700"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {b.code}
                    </text>

                    {/* Building Name */}
                    <text
                      x={x + 12}
                      y={y + 44}
                      fill="#0F172A"
                      fontSize="12.5"
                      fontWeight="800"
                    >
                      {b.building_name.length > 22 ? b.short_label : b.building_name}
                    </text>

                    {/* Live Power Pill */}
                    <rect
                      x={x + 12}
                      y={y + h - 36}
                      width={Math.min(w - 24, 128)}
                      height="24"
                      rx="7"
                      fill="#FFFFFF"
                      stroke="#E2E8F0"
                      strokeWidth="1"
                    />
                    <text
                      x={x + 20}
                      y={y + h - 20}
                      fill="#0F172A"
                      fontSize="11.5"
                      fontWeight="800"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {b.power_kw.toFixed(2)} kW
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Quick Clickable Building Pills (extra mobile-friendly selector) */}
          <div className="mt-3 flex flex-wrap gap-1.5">
            {mapData.buildings
              .filter((b) => statusFilter === 'All' || b.energy_status === statusFilter)
              .map((b) => {
                const st = getStatusColors(b.energy_status);
                const selected = b.building_id === selectedBuildingId;
                return (
                  <button
                    key={b.building_id}
                    type="button"
                    onClick={() => setSelectedBuildingId(b.building_id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                      selected
                        ? 'border-[#2563EB] bg-blue-50 text-[#2563EB]'
                        : 'border-[#E2E8F0] bg-[#F4F7FB] text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: st.dot }} />
                    {b.building_name}
                  </button>
                );
              })}
          </div>
        </div>

        {/* Building Inspection Panel */}
        <div className="min-w-0 rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-sm sm:p-5 lg:col-span-4">
          {selectedBuilding ? (
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    <Building2 className="h-3.5 w-3.5 text-[#2563EB]" />
                    {selectedBuilding.meter_id} • {selectedBuilding.floors} Floors
                  </div>
                  <h2 className="mt-0.5 text-lg font-extrabold text-[#0F172A]">
                    {selectedBuilding.building_name}
                  </h2>
                </div>
                <span
                  className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-1 text-[11px] font-bold ${
                    getStatusColors(selectedBuilding.energy_status).badgeBg
                  }`}
                >
                  {selectedBuilding.energy_status}
                </span>
              </div>

              {/* Power & Energy Consumption */}
              <div className="grid grid-cols-2 gap-3 rounded-xl border border-[#E2E8F0] bg-[#F4F7FB] p-3.5">
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-500">Current Power</div>
                  <div className="font-mono-num mt-0.5 text-xl font-extrabold text-[#2563EB]">
                    {selectedBuilding.power_kw.toFixed(2)} kW
                  </div>
                  <div className="text-[10px] text-slate-500">
                    Limit: {selectedBuilding.expected_max_kw} kW
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-500">Est. Energy Today</div>
                  <div className="font-mono-num mt-0.5 text-xl font-extrabold text-[#0F172A]">
                    {selectedBuilding.estimated_kwh_today.toFixed(1)} kWh
                  </div>
                  <div className="text-[10px] text-slate-500">
                    {selectedBuilding.voltage_v} V • PF {selectedBuilding.power_factor}
                  </div>
                </div>
              </div>

              {/* Occupancy Status */}
              <div className="rounded-xl border border-[#E2E8F0] bg-[#F4F7FB] p-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 font-bold text-slate-700">
                    <Users className="h-3.5 w-3.5 text-[#2563EB]" />
                    Occupancy Status
                  </span>
                  <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-[#0F172A] border border-[#E2E8F0]">
                    {selectedBuilding.occupancy_status}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-600">{selectedBuilding.occupancy_detail}</p>
              </div>

              {/* Appliance-Wise NILM Distribution */}
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#0F172A]">
                  <Activity className="h-3.5 w-3.5 text-[#2563EB]" />
                  Appliance-Wise Energy Distribution
                </div>
                {[
                  { label: 'Air Conditioners', kw: selectedBuilding.nilm_distribution.ac_kw, color: '#2563EB' },
                  { label: 'Lights & Fans', kw: selectedBuilding.nilm_distribution.lights_kw, color: '#F59E0B' },
                  { label: 'Lab Equipment', kw: selectedBuilding.nilm_distribution.lab_kw, color: '#6366F1' },
                  { label: 'Water Pumps', kw: selectedBuilding.nilm_distribution.pumps_kw, color: '#10B981' },
                ].map((item) => {
                  const pct = Math.round((item.kw / Math.max(selectedBuilding.power_kw, 0.1)) * 100);
                  return (
                    <div key={item.label} className="text-[11px]">
                      <div className="flex justify-between font-semibold text-slate-700">
                        <span>{item.label}</span>
                        <span className="font-mono-num">
                          {item.kw.toFixed(2)} kW ({pct}%)
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${Math.min(100, pct)}%`, backgroundColor: item.color }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Detected Anomalies & Recommended Corrective Action */}
              <div
                className={`rounded-xl border p-3.5 text-xs ${
                  selectedBuilding.energy_status === 'Critical Fault'
                    ? 'border-red-200 bg-red-50'
                    : selectedBuilding.energy_status === 'Possible Wastage'
                    ? 'border-amber-200 bg-amber-50'
                    : 'border-emerald-200 bg-emerald-50/70'
                }`}
              >
                <div className="font-extrabold text-[#0F172A]">
                  {selectedBuilding.anomalies.length > 0 ? 'Detected Anomaly' : 'Operating Status'}
                </div>
                <p className="mt-1 leading-relaxed text-slate-700">
                  {selectedBuilding.anomalies.length > 0
                    ? selectedBuilding.anomalies[0]
                    : 'Energy consumption is within the normal operational envelope.'}
                </p>
                <div className="mt-2.5 flex items-start gap-1.5 border-t border-black/10 pt-2 text-[11px] font-semibold text-[#0F172A]">
                  <Wrench className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2563EB]" />
                  <span>Recommended Action: {selectedBuilding.recommended_action}</span>
                </div>
              </div>

              <div className="font-mono-num text-[11px] text-slate-500">
                Last updated: {selectedBuilding.last_updated.replace('T', ' ')}
              </div>

              {/* Staff Alert Actions + Detailed Analytics Button */}
              <div className="space-y-2 border-t border-slate-100 pt-3">
                {selectedBuilding.energy_status !== 'Normal' && hasPermission('acknowledge_alert') ? (
                  <div className="grid grid-cols-2 gap-2">
                    {selectedBuilding.active_alert ? (
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() => handleAcknowledgeAlert(selectedBuilding.active_alert!.alert_id)}
                        className="rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-bold text-[#2563EB] hover:bg-blue-100 disabled:opacity-60"
                      >
                        Acknowledge Alert
                      </button>
                    ) : null}
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => handleResolveBuilding(selectedBuilding)}
                      className={`rounded-xl bg-[#10B981] px-3 py-2 text-xs font-bold text-white hover:bg-emerald-600 disabled:opacity-60 ${
                        selectedBuilding.active_alert ? '' : 'col-span-2'
                      }`}
                    >
                      Resolve &amp; Verify
                    </button>
                  </div>
                ) : null}

                <button
                  type="button"
                  onClick={() => navigate(`/energy?building_id=${selectedBuilding.building_id}`)}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-blue-700"
                >
                  <BarChart3 className="h-4 w-4" />
                  View Detailed Energy Analytics
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {/* Smart AI Alerts Feed for Flagged Buildings */}
      {activeAnomalyBuildings.length > 0 ? (
        <div className="min-w-0 rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-sm sm:p-5">
          <h2 className="mb-3 flex items-center gap-2 text-sm font-extrabold text-[#0F172A]">
            <Sun className="h-4 w-4 text-[#F59E0B]" />
            Smart AI Building Alerts ({activeAnomalyBuildings.length})
          </h2>
          <div className="grid min-w-0 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {activeAnomalyBuildings.map((b) => (
              <div
                key={b.building_id}
                onClick={() => setSelectedBuildingId(b.building_id)}
                className={`min-w-0 cursor-pointer rounded-xl border p-3.5 text-xs transition hover:shadow-sm ${
                  b.energy_status === 'Critical Fault'
                    ? 'border-red-200 bg-red-50/70'
                    : 'border-amber-200 bg-amber-50/70'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-extrabold text-[#0F172A]">{b.building_name}</span>
                  <span className="font-mono-num font-bold text-[#0F172A]">{b.power_kw.toFixed(2)} kW</span>
                </div>
                <p className="mt-1.5 text-slate-700">{b.anomalies[0]}</p>
                <div className="mt-2.5 flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-[#2563EB]">{b.recommended_action}</span>
                  {b.active_alert ? (
                    <Link
                      to={`/alerts/${b.active_alert.alert_id}`}
                      onClick={(e) => e.stopPropagation()}
                      className="shrink-0 rounded-lg bg-white px-2 py-1 text-[10px] font-bold text-[#0F172A] border border-[#E2E8F0] hover:bg-slate-50"
                    >
                      Alert #{b.active_alert.alert_id}
                    </Link>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
};
