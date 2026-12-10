import React, { useEffect, useState } from 'react';
import { BellRing, Gauge, Sun, Volume2, VolumeX, Zap } from 'lucide-react';

interface DigitalSmartMeterProps {
  liveKw: number;
  odometerKwh: number;
  gridVoltageV: number;
  frequencyHz: number;
  powerFactor: number;
  solarInputKw: number;
  solarCoveragePct: number;
  safeLimitKw: number;
}

export const DigitalSmartMeter: React.FC<DigitalSmartMeterProps> = ({
  liveKw,
  odometerKwh,
  gridVoltageV,
  frequencyHz,
  powerFactor,
  solarInputKw,
  solarCoveragePct,
  safeLimitKw,
}) => {
  const [liveOdometer, setLiveOdometer] = useState(odometerKwh);
  const [buzzerMuted, setBuzzerMuted] = useState(false);
  const [buzzerActive, setBuzzerActive] = useState(false);
  const [buzzerTestStatus, setBuzzerTestStatus] = useState<string | null>(null);

  useEffect(() => {
    setLiveOdometer(odometerKwh);
  }, [odometerKwh]);

  // Gently tick digital kWh odometer based on live building kW
  useEffect(() => {
    const interval = setInterval(() => {
      setLiveOdometer((prev) => Number((prev + liveKw / 3600).toFixed(2)));
    }, 2000);
    return () => clearInterval(interval);
  }, [liveKw]);

  const loadPct = Math.min(100, Math.round((liveKw / Math.max(safeLimitKw, 1)) * 100));
  const isOverload = liveKw >= safeLimitKw;

  // Radial gauge arc math
  const radius = 64;
  const circumference = 2 * Math.PI * radius;
  const arcSpan = circumference * 0.75; // 270 deg gauge
  const strokeDashoffset = arcSpan - (arcSpan * loadPct) / 100;
  const gaugeColor = isOverload ? '#EF4444' : loadPct > 80 ? '#F59E0B' : '#2563EB';

  const playBuzzerBeep = () => {
    if (buzzerMuted) return;
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      [0, 0.22, 0.44].forEach((delay) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(880, ctx.currentTime + delay);
        gain.gain.setValueAtTime(0.08, ctx.currentTime + delay);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + delay + 0.16);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + delay);
        osc.stop(ctx.currentTime + delay + 0.17);
      });
    } catch {
      // ignore if audio context restricted
    }
  };

  const handleTestBuzzer = () => {
    setBuzzerActive(true);
    setBuzzerTestStatus(
      buzzerMuted
        ? 'Buzzer muted — visual overload test triggered'
        : 'Overload buzzer chime sounded (880 Hz)'
    );
    playBuzzerBeep();
    setTimeout(() => {
      setBuzzerActive(false);
      setBuzzerTestStatus(null);
    }, 3200);
  };

  const formattedOdometer = liveOdometer.toFixed(1).padStart(8, '0');

  return (
    <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-sm">
      <div className="grid gap-6 lg:grid-cols-12 lg:items-center">
        {/* Left: Animated Radial Power Gauge + Live Digital Odometer */}
        <div className="flex flex-col items-center gap-5 sm:flex-row lg:col-span-5">
          <div className="relative flex h-44 w-44 shrink-0 items-center justify-center">
            <svg viewBox="0 0 160 160" className="h-44 w-44 -rotate-[225deg]">
              <circle
                cx="80"
                cy="80"
                r={radius}
                fill="none"
                stroke="#E2E8F0"
                strokeWidth="12"
                strokeDasharray={`${arcSpan} ${circumference}`}
                strokeLinecap="round"
              />
              <circle
                cx="80"
                cy="80"
                r={radius}
                fill="none"
                stroke={gaugeColor}
                strokeWidth="12"
                strokeDasharray={`${arcSpan} ${circumference}`}
                strokeDashoffset={strokeDashoffset}
                strokeLinecap="round"
                className="transition-all duration-700"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Building Load
              </span>
              <span className="font-mono-num text-3xl font-extrabold text-[#0F172A]">
                {liveKw.toFixed(1)}
              </span>
              <span className="text-xs font-bold text-[#2563EB]">kW • {loadPct}% Cap</span>
            </div>
          </div>

          <div className="flex-1 space-y-2.5 text-center sm:text-left">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-bold text-[#2563EB]">
              <Gauge className="h-3.5 w-3.5" />
              DIGITAL SMART BUILDING METER
            </div>
            <h2 className="text-base font-extrabold text-[#0F172A]">Main Feeder Telemetry</h2>

            {/* Digital kWh Odometer */}
            <div className="rounded-xl border border-slate-200 bg-[#F4F7FB] p-3">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Cumulative Meter Odometer
              </div>
              <div className="mt-1 flex items-baseline justify-center gap-1.5 sm:justify-start">
                <span className="font-mono-num rounded-lg bg-[#0F172A] px-2.5 py-1 text-lg font-extrabold tracking-widest text-[#10B981] shadow-inner">
                  {formattedOdometer}
                </span>
                <span className="text-xs font-bold text-slate-600">kWh</span>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Live Electrical Parameters + Rooftop Solar Input */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:col-span-7">
          <div className="rounded-xl border border-[#E2E8F0] bg-[#F4F7FB] p-3.5">
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
              <span>Grid Voltage</span>
              <Zap className="h-3.5 w-3.5 text-[#2563EB]" />
            </div>
            <div className="font-mono-num mt-1.5 text-xl font-extrabold text-[#0F172A]">
              {gridVoltageV.toFixed(1)} <span className="text-xs font-bold text-[#2563EB]">V</span>
            </div>
            <div className="mt-1 text-[11px] font-medium text-[#10B981]">Stable (±2% nominal)</div>
          </div>

          <div className="rounded-xl border border-[#E2E8F0] bg-[#F4F7FB] p-3.5">
            <div className="text-[11px] font-semibold text-slate-500">Line Frequency</div>
            <div className="font-mono-num mt-1.5 text-xl font-extrabold text-[#0F172A]">
              {frequencyHz.toFixed(1)} <span className="text-xs font-bold text-slate-500">Hz</span>
            </div>
            <div className="mt-1 text-[11px] font-medium text-slate-500">BESCOM Grid Sync</div>
          </div>

          <div className="rounded-xl border border-[#E2E8F0] bg-[#F4F7FB] p-3.5">
            <div className="text-[11px] font-semibold text-slate-500">Power Factor</div>
            <div className="font-mono-num mt-1.5 text-xl font-extrabold text-[#0F172A]">
              {powerFactor.toFixed(2)} <span className="text-xs font-bold text-[#10B981]">PF</span>
            </div>
            <div className="mt-1 text-[11px] font-medium text-[#10B981]">Optimal (&gt;0.90)</div>
          </div>

          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5">
            <div className="flex items-center justify-between text-[11px] font-bold text-amber-800">
              <span>Rooftop Solar</span>
              <Sun className="h-3.5 w-3.5 text-[#F59E0B]" />
            </div>
            <div className="font-mono-num mt-1.5 text-xl font-extrabold text-[#0F172A]">
              {solarInputKw.toFixed(1)} <span className="text-xs font-bold text-[#D97706]">kW</span>
            </div>
            <div className="mt-1 text-[11px] font-bold text-[#D97706]">
              Covering {solarCoveragePct.toFixed(0)}% of load
            </div>
          </div>
        </div>
      </div>

      {/* Real-Time Buzzer & Overload Threshold Bar */}
      <div
        className={`mt-5 rounded-xl border p-3.5 transition ${
          isOverload || buzzerActive
            ? 'border-red-300 bg-red-50'
            : 'border-[#E2E8F0] bg-[#F4F7FB]'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <BellRing
              className={`h-4 w-4 ${
                isOverload || buzzerActive ? 'animate-bounce text-[#EF4444]' : 'text-[#2563EB]'
              }`}
            />
            <span className="text-xs font-bold text-[#0F172A]">
              Overload &amp; Buzzer Threshold Monitor
            </span>
            <span className="font-mono-num rounded-md bg-white px-2 py-0.5 text-[11px] font-bold text-slate-700 border border-[#E2E8F0]">
              Safe Limit: {safeLimitKw.toFixed(0)} kW
            </span>
            {isOverload || buzzerActive ? (
              <span className="rounded-full bg-[#EF4444] px-2 py-0.5 text-[10px] font-bold text-white">
                BUZZER ALERT ACTIVE
              </span>
            ) : (
              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                SAFE MARGIN
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setBuzzerMuted((m) => !m)}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                buzzerMuted
                  ? 'border-amber-300 bg-amber-50 text-amber-900'
                  : 'border-[#E2E8F0] bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {buzzerMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5 text-[#2563EB]" />}
              {buzzerMuted ? 'Unmute Buzzer' : 'Mute Buzzer'}
            </button>
            <button
              type="button"
              onClick={handleTestBuzzer}
              className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1 text-xs font-semibold text-[#EF4444] hover:bg-red-50"
            >
              <BellRing className="h-3.5 w-3.5" />
              Test Buzzer
            </button>
          </div>
        </div>

        <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
          <div
            className="h-full rounded-full transition-all duration-500"
            style={{
              width: `${loadPct}%`,
              backgroundColor: gaugeColor,
            }}
          />
        </div>
        {buzzerTestStatus ? (
          <div className="mt-1.5 text-[11px] font-semibold text-[#EF4444]">{buzzerTestStatus}</div>
        ) : null}
      </div>
    </div>
  );
};
