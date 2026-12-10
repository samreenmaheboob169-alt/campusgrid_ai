import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Clock, Power, Radio, Wifi, Zap } from 'lucide-react';
import { apiRequest } from '../api/client';

interface PublicRoomInfo {
  room_id: number;
  room_number: string;
  floor: number;
  room_type: string;
  building_name: string;
  has_mmwave: number;
  occupancy_state: string;
  confidence: number;
  wifi_count: number | null;
  qr_status: string;
  est_power_w: number;
  appliances_on: string[];
}

export const MobileCheckoutPage: React.FC = () => {
  const { roomId } = useParams<{ roomId: string }>();
  const [room, setRoom] = useState<PublicRoomInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [phase, setPhase] = useState<'ready' | 'countdown' | 'verified'>('ready');
  const [secondsLeft, setSecondsLeft] = useState(5);
  const [verifyResult, setVerifyResult] = useState<{
    power_dropped: boolean;
    still_running: boolean;
    alert_id?: number;
    est_kw: number;
    alert_message: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!roomId) return;
    apiRequest<PublicRoomInfo>(`/api/public/rooms/${roomId}`)
      .then(setRoom)
      .catch((err) => setError(err.message || 'Room not found'))
      .finally(() => setLoading(false));
  }, [roomId]);

  useEffect(() => {
    if (phase !== 'countdown' || !roomId) return;
    if (secondsLeft <= 0) {
      apiRequest<{
        power_dropped: boolean;
        still_running: boolean;
        alert_id?: number;
        est_kw: number;
        alert_message: string;
      }>(`/api/public/rooms/${roomId}/verify-nilm`, { method: 'POST' })
        .then((res) => {
          setVerifyResult(res);
          setPhase('verified');
        })
        .catch((err) => {
          setError(err.message || 'Verification failed');
          setPhase('ready');
        });
      return;
    }
    const timer = setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [phase, secondsLeft, roomId]);

  const handleCheckout = async () => {
    if (!roomId) return;
    setError(null);
    await apiRequest(`/api/public/rooms/${roomId}/checkout`, { method: 'POST' });
    setSecondsLeft(5);
    setPhase('countdown');
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F4F7FB] text-sm font-semibold text-[#2563EB]">
        Loading classroom telemetry...
      </div>
    );
  }

  if (error || !room) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#F4F7FB] p-6 text-center text-[#0F172A]">
        <p className="text-sm font-semibold text-[#EF4444]">{error || 'Classroom unavailable'}</p>
        <Link to="/classrooms" className="mt-4 text-xs font-bold text-[#2563EB] underline">
          Return to Classroom Monitoring
        </Link>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F4F7FB] px-4 py-8 text-[#0F172A]">
      <div className="w-full max-w-sm rounded-3xl border border-[#E2E8F0] bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#2563EB] text-white">
              <Zap className="h-5 w-5" />
            </div>
            <div>
              <div className="text-xs font-extrabold text-[#2563EB]">CampusGrid QR Check-Out</div>
              <div className="text-[11px] text-slate-500">{room.building_name}</div>
            </div>
          </div>
          <span className="rounded-full border border-[#E2E8F0] bg-[#F4F7FB] px-2.5 py-0.5 text-[11px] font-bold text-[#0F172A]">
            Fl {room.floor}
          </span>
        </div>

        <div className="mt-5 text-center">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-400">{room.room_type}</div>
          <h1 className="mt-1 text-3xl font-extrabold text-[#0F172A]">{room.room_number}</h1>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-2.5 rounded-2xl border border-[#E2E8F0] bg-[#F4F7FB] p-3.5 text-xs">
          <div>
            <div className="flex items-center gap-1 text-[10px] text-slate-500">
              <Wifi className="h-3 w-3" /> Wi-Fi Count
            </div>
            <div className="font-mono-num mt-0.5 font-bold text-[#0F172A]">{room.wifi_count ?? 0} devices</div>
          </div>
          <div>
            <div className="flex items-center gap-1 text-[10px] text-slate-500">
              <Radio className="h-3 w-3" /> NILM Load
            </div>
            <div className="font-mono-num mt-0.5 font-bold text-[#D97706]">
              {(room.est_power_w / 1000).toFixed(2)} kW
            </div>
          </div>
          <div className="col-span-2 border-t border-[#E2E8F0] pt-2">
            <div className="text-[10px] font-semibold text-slate-500">Active Appliances Detected</div>
            <div className="mt-1 flex flex-wrap gap-1">
              {room.appliances_on.length > 0 ? (
                room.appliances_on.map((a) => (
                  <span key={a} className="rounded border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-[#2563EB]">
                    {a}
                  </span>
                ))
              ) : (
                <span className="text-slate-500">2 Fans, 1 AC (estimated)</span>
              )}
            </div>
          </div>
        </div>

        {phase === 'ready' ? (
          <button
            type="button"
            onClick={handleCheckout}
            className="mt-6 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#10B981] px-4 py-4 text-sm font-extrabold text-white shadow-md transition hover:bg-emerald-600"
          >
            <Power className="h-4 w-4" />
            Class Ended — Check Out
          </button>
        ) : null}

        {phase === 'countdown' ? (
          <div className="mt-6 rounded-2xl border border-blue-200 bg-blue-50 p-4 text-center">
            <Clock className="mx-auto h-6 w-6 animate-spin text-[#2563EB]" />
            <div className="mt-2 text-sm font-bold text-[#0F172A]">
              Running Closed-Loop NILM Verification...
            </div>
            <div className="font-mono-num mt-1 text-2xl font-extrabold text-[#2563EB]">{secondsLeft}s</div>
            <p className="mt-1 text-[11px] text-slate-600">
              Checking if building smart meter load dropped after {room.room_number} checkout
            </p>
          </div>
        ) : null}

        {phase === 'verified' && verifyResult ? (
          <div
            className={`mt-6 rounded-2xl border p-4 ${
              verifyResult.still_running
                ? 'border-red-200 bg-red-50 text-[#0F172A]'
                : 'border-emerald-200 bg-emerald-50 text-[#0F172A]'
            }`}
          >
            <div className="flex items-start gap-2.5">
              {verifyResult.still_running ? (
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#EF4444]" />
              ) : (
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#10B981]" />
              )}
              <div>
                <div className="text-xs font-extrabold">{verifyResult.alert_message}</div>
                {verifyResult.still_running ? (
                  <div className="mt-2 space-y-2 text-[11px] text-slate-700">
                    <div>
                      Detected active draw: <b className="font-mono-num text-[#EF4444]">{verifyResult.est_kw} kW</b>. Notification dispatched to responsible staff.
                    </div>
                    {verifyResult.alert_id ? (
                      <Link
                        to={`/alerts/${verifyResult.alert_id}`}
                        className="inline-block rounded-lg bg-[#EF4444] px-3 py-1.5 font-bold text-white hover:bg-red-600"
                      >
                        Open Alert #{verifyResult.alert_id} →
                      </Link>
                    ) : null}
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        ) : null}

        <div className="mt-5 text-center">
          <Link to="/dashboard" className="text-[11px] font-bold text-slate-500 hover:text-[#2563EB]">
            ← Open CampusGrid Command Center
          </Link>
        </div>
      </div>
    </div>
  );
};
