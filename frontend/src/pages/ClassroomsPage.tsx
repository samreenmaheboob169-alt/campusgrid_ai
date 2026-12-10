import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Printer,
  QrCode,
  Radio,
  ShieldCheck,
  Users,
  Wifi,
  X,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { apiRequest } from '../api/client';
import { useAuth } from '../api/AuthContext';
import { useLanguage } from '../i18n/LanguageContext';
import { OccupancyBadge, SafetyNoticeBox } from '../components/Badges';

interface ClassroomItem {
  room_id: number;
  building_id: number;
  building_name: string;
  room_number: string;
  floor: number;
  room_type: string;
  has_mmwave: number;
  has_controller: number;
  occupancy_state: string;
  confidence: number;
  timetable_active: number;
  sensor_status: string;
  wifi_count: number | null;
  qr_status: string;
  manual_override: string;
  appliances_on: string[];
  est_power_w: number;
  evidence: Record<string, any>;
  assigned_to_me: number;
  active_alert: { alert_id: number; status: string; priority: string } | null;
}

export const ClassroomsPage: React.FC = () => {
  const { t } = useLanguage();
  const { hasPermission } = useAuth();
  const [classrooms, setClassrooms] = useState<ClassroomItem[]>([]);
  const [buildings, setBuildings] = useState<Array<{ building_id: number; building_name: string }>>([]);
  const [selectedBuilding, setSelectedBuilding] = useState<string>('');
  const [qrModalRoom, setQrModalRoom] = useState<ClassroomItem | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [alertBanner, setAlertBanner] = useState<{ message: string; alertId?: number } | null>(null);
  const [verifyCountdown, setVerifyCountdown] = useState<{ roomId: number; roomNumber: string; sec: number } | null>(null);
  const qrWrapRef = useRef<HTMLDivElement | null>(null);

  const loadClassrooms = useCallback(() => {
    const q = selectedBuilding ? `?building_id=${selectedBuilding}` : '';
    apiRequest<{ classrooms: ClassroomItem[]; buildings: Array<{ building_id: number; building_name: string }> }>(
      `/api/classrooms${q}`
    ).then((res) => {
      setClassrooms(res.classrooms);
      setBuildings(res.buildings);
    });
  }, [selectedBuilding]);

  useEffect(() => {
    loadClassrooms();
  }, [loadClassrooms]);

  // 5-second closed-loop post-checkout NILM verification timer
  useEffect(() => {
    if (!verifyCountdown) return;
    if (verifyCountdown.sec <= 0) {
      const { roomId } = verifyCountdown;
      setVerifyCountdown(null);
      apiRequest<{
        still_running: boolean;
        alert_id?: number;
        alert_message: string;
      }>(`/api/public/rooms/${roomId}/verify-nilm`, { method: 'POST' }).then((res) => {
        if (res.still_running) {
          setAlertBanner({ message: res.alert_message, alertId: res.alert_id });
        } else {
          setFeedback(res.alert_message);
        }
        loadClassrooms();
      });
      return;
    }
    const timer = setTimeout(() => {
      setVerifyCountdown((prev) => (prev ? { ...prev, sec: prev.sec - 1 } : null));
    }, 1000);
    return () => clearTimeout(timer);
  }, [verifyCountdown, loadClassrooms]);

  const handleManualOverride = async (roomId: number, state: 'Occupied' | 'Empty') => {
    await apiRequest('/api/classrooms/manual-override', {
      method: 'POST',
      body: JSON.stringify({ room_id: roomId, occupancy_state: state }),
    });
    setAlertBanner(null);
    setFeedback(
      state === 'Occupied'
        ? 'Room confirmed Occupied — unsafe shutdown prevented and open waste alerts resolved as False alarm.'
        : 'Room manually verified as Empty.'
    );
    loadClassrooms();
  };

  const handleQrCheckout = async (room: ClassroomItem) => {
    await apiRequest(`/api/public/rooms/${room.room_id}/checkout`, { method: 'POST' });
    setQrModalRoom(null);
    setAlertBanner(null);
    setFeedback(
      `Class Ended checkout recorded for ${room.room_number}. Verifying building smart meter load in 5 seconds...`
    );
    setVerifyCountdown({ roomId: room.room_id, roomNumber: room.room_number, sec: 5 });
    loadClassrooms();
  };

  const handleDownloadQrPng = () => {
    if (!qrWrapRef.current || !qrModalRoom) return;
    const svg = qrWrapRef.current.querySelector('svg');
    if (!svg) return;
    const svgData = new XMLSerializer().serializeToString(svg);
    const canvas = document.createElement('canvas');
    canvas.width = 420;
    canvas.height = 500;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const img = new Image();
    const blob = new Blob([svgData], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    img.onload = () => {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 20px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`CampusGrid AI — ${qrModalRoom.room_number}`, 210, 42);
      ctx.font = '13px sans-serif';
      ctx.fillStyle = '#475569';
      ctx.fillText('Scan to Check Out After Class', 210, 66);
      ctx.drawImage(img, 60, 86, 300, 300);
      ctx.fillStyle = '#0f766e';
      ctx.font = 'bold 14px monospace';
      ctx.fillText(`/checkout/${qrModalRoom.room_id}`, 210, 425);
      ctx.fillStyle = '#64748b';
      ctx.font = '11px sans-serif';
      ctx.fillText(qrModalRoom.building_name, 210, 452);

      const pngUrl = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = pngUrl;
      a.download = `CampusGrid_QR_${qrModalRoom.room_number}.png`;
      a.click();
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">{t('classrooms.title')}</h1>
          <p className="text-xs text-slate-500">
            Printable classroom QR codes, mobile check-out flow, and 5-second closed-loop NILM load verification
          </p>
        </div>
        <select
          value={selectedBuilding}
          onChange={(e) => setSelectedBuilding(e.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
        >
          <option value="">All Buildings</option>
          {buildings.map((b) => (
            <option key={b.building_id} value={b.building_id}>
              {b.building_name}
            </option>
          ))}
        </select>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <SafetyNoticeBox text={t('classrooms.safetyBanner')} variant="amber" />
        <SafetyNoticeBox text={t('classrooms.privacyBanner')} variant="teal" />
      </div>

      {verifyCountdown ? (
        <div className="flex items-center gap-3 rounded-xl border border-cyan-300 bg-cyan-50 px-4 py-3 text-xs font-bold text-cyan-950">
          <Clock className="h-4 w-4 animate-spin text-cyan-700" />
          <span>
            Closed-Loop NILM Verification running for <b>{verifyCountdown.roomNumber}</b>: checking meter drop in{' '}
            <span className="font-mono-num text-sm">{verifyCountdown.sec}s</span>...
          </span>
        </div>
      ) : null}

      {alertBanner ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-900">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-rose-600" />
            <span>{alertBanner.message}</span>
          </div>
          {alertBanner.alertId ? (
            <Link
              to={`/alerts/${alertBanner.alertId}`}
              className="rounded-lg bg-rose-600 px-3 py-1.5 text-white hover:bg-rose-700"
            >
              Inspect Alert #{alertBanner.alertId} →
            </Link>
          ) : null}
        </div>
      ) : null}

      {feedback ? (
        <div className="rounded-xl border border-teal-200 bg-teal-50 px-4 py-2.5 text-xs font-medium text-teal-900">
          {feedback}
        </div>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {classrooms.map((r) => (
          <div
            key={r.room_id}
            className={`flex flex-col justify-between rounded-2xl border bg-white p-5 shadow-xs ${
              r.occupancy_state === 'Empty' && r.est_power_w > 250
                ? 'border-rose-300 ring-1 ring-rose-200'
                : 'border-slate-200'
            }`}
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-extrabold text-slate-900">{r.room_number}</h3>
                    {r.assigned_to_me ? (
                      <span className="rounded bg-teal-50 px-1.5 py-0.5 text-[10px] font-bold text-teal-700">
                        Assigned
                      </span>
                    ) : null}
                  </div>
                  <p className="text-xs text-slate-500">
                    {r.building_name} • Fl {r.floor} • {r.room_type}
                  </p>
                </div>
                <OccupancyBadge state={r.occupancy_state} />
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3 text-xs">
                <div>
                  <div className="text-[10px] font-semibold uppercase text-slate-500">Confidence</div>
                  <div className="font-mono-num font-bold text-slate-900">
                    {(r.confidence * 100).toFixed(0)}%
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-semibold uppercase text-slate-500">NILM Active Load</div>
                  <div className="font-mono-num font-bold text-slate-900">
                    {(r.est_power_w / 1000).toFixed(2)} kW
                  </div>
                </div>
              </div>

              <div className="mt-3 space-y-1.5 text-[11px] text-slate-600">
                <div className="font-semibold text-slate-800">{t('classrooms.signals')}:</div>
                <div className="flex items-center justify-between">
                  <span>Timetable</span>
                  <span className="font-medium text-slate-800">
                    {r.timetable_active ? 'Active Class' : 'No Active Class'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1">
                    <Radio className="h-3 w-3 text-slate-400" />
                    {r.has_mmwave ? 'mmWave Sensor' : 'Presence Sensor'}
                  </span>
                  <span className="font-medium text-slate-800">{r.sensor_status}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1">
                    <Wifi className="h-3 w-3 text-slate-400" /> Aggregate Wi-Fi
                  </span>
                  <span className="font-mono-num font-medium text-slate-800">
                    {r.wifi_count !== null ? `${r.wifi_count} devices` : 'Unavailable'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1">
                    <QrCode className="h-3 w-3 text-slate-400" /> QR Checkout
                  </span>
                  <span className="font-medium text-slate-800">{r.qr_status}</span>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap gap-1.5">
                {r.appliances_on.length > 0 ? (
                  r.appliances_on.map((app) => (
                    <span
                      key={app}
                      className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700"
                    >
                      {app}
                    </span>
                  ))
                ) : (
                  <span className="text-[11px] text-slate-400">No active appliance load detected</span>
                )}
              </div>

              {r.evidence?.rule ? (
                <p className="mt-2.5 text-[11px] italic text-slate-500">{r.evidence.rule}</p>
              ) : null}
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
              {hasPermission('qr_checkout') ? (
                <button
                  type="button"
                  onClick={() => setQrModalRoom(r)}
                  className="inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1.5 text-[11px] font-semibold text-teal-800 hover:bg-teal-100"
                >
                  <QrCode className="h-3.5 w-3.5" />
                  Room QR &amp; Checkout
                </button>
              ) : null}

              {hasPermission('manual_occupancy') ? (
                <button
                  type="button"
                  onClick={() => handleManualOverride(r.room_id, 'Occupied')}
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
                >
                  <Users className="h-3.5 w-3.5" />
                  {t('classrooms.markOccupied')}
                </button>
              ) : null}

              {r.active_alert ? (
                <Link
                  to={`/alerts/${r.active_alert.alert_id}`}
                  className="ml-auto inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-rose-700"
                >
                  Alert #{r.active_alert.alert_id}
                </Link>
              ) : null}
            </div>
          </div>
        ))}
      </div>

      {/* Printable Room QR + Mobile Check-Out Modal */}
      {qrModalRoom ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                Room QR Code — {qrModalRoom.room_number}
              </h3>
              <button type="button" onClick={() => setQrModalRoom(null)} className="text-slate-400 hover:text-slate-700">
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mt-1 text-xs text-slate-600">
              Print and mount this QR poster inside {qrModalRoom.room_number}. Scanning opens the mobile check-out view and runs 5-second NILM meter verification.
            </p>
            <div
              ref={qrWrapRef}
              className="my-4 flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 p-5"
            >
              <QRCodeSVG
                value={`${window.location.origin}/checkout/${qrModalRoom.room_id}`}
                size={168}
                bgColor="#f8fafc"
                fgColor="#0f172a"
              />
              <span className="mt-3 font-mono-num text-xs font-bold text-slate-800">
                ROOM-QR-{qrModalRoom.room_number}
              </span>
              <span className="text-[11px] text-slate-500">
                {window.location.origin}/checkout/{qrModalRoom.room_id}
              </span>
            </div>

            <div className="mb-3 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleDownloadQrPng}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5 text-teal-600" />
                Download Room QR
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
              >
                <Printer className="h-3.5 w-3.5 text-slate-600" />
                Print Room QR
              </button>
            </div>

            <div className="mb-4 flex items-center gap-2 rounded-xl bg-amber-50 p-2.5 text-[11px] text-amber-800">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span>5 seconds after check-out, NILM verifies if fans or ACs remain active and triggers an alert.</span>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => handleQrCheckout(qrModalRoom)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-teal-600 px-3 py-2.5 text-xs font-bold text-white hover:bg-teal-700"
              >
                <CheckCircle2 className="h-4 w-4" />
                Simulate Checkout (5s Verify)
              </button>
              <Link
                to={`/checkout/${qrModalRoom.room_id}`}
                target="_blank"
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Mobile View
              </Link>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};
