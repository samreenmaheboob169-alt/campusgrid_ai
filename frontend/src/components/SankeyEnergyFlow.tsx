import React, { useState } from 'react';
import { Activity, AlertTriangle } from 'lucide-react';

interface BreakdownRow {
  category: string;
  color: string;
  live_kw: number;
  share_pct: number;
  wasted_kw: number;
  waste_detail: string;
}

interface SankeyEnergyFlowProps {
  totalKw: number;
  solarKw: number;
  breakdown: BreakdownRow[];
}

export const SankeyEnergyFlow: React.FC<SankeyEnergyFlowProps> = ({
  totalKw,
  solarKw,
  breakdown,
}) => {
  const [hovered, setHovered] = useState<string | null>(null);

  const sourceHeight = 160;
  const sourceY = 50;
  const targetYs = [24, 92, 160, 228];

  let currentOffsetY = sourceY;

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-5 text-slate-100 shadow-lg">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-bold text-white">
            <Activity className="h-4 w-4 text-cyan-400" />
            Interactive NILM Sankey Energy Flow
          </h2>
          <p className="text-[11px] text-slate-400">
            1 Main Building Meter ({totalKw.toFixed(2)} kW) disaggregated across 4 load categories
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1 font-mono-num text-[11px] font-semibold text-cyan-300">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-cyan-400" />
          Solar Offset: {solarKw.toFixed(1)} kW
        </span>
      </div>

      <div className="relative overflow-x-auto">
        <svg viewBox="0 0 640 280" className="h-64 w-full min-w-[460px]">
          <defs>
            {breakdown.map((row, i) => (
              <linearGradient key={row.category} id={`sankeyGrad-${i}`} x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.65" />
                <stop offset="100%" stopColor={row.color} stopOpacity="0.88" />
              </linearGradient>
            ))}
          </defs>

          {/* Main Meter Source Block */}
          <rect
            x="16"
            y={sourceY}
            width="138"
            height={sourceHeight}
            rx="12"
            fill="#0f172a"
            stroke="#22d3ee"
            strokeWidth="1.5"
          />
          <text x="85" y={sourceY + 56} textAnchor="middle" fill="#94a3b8" fontSize="11" fontWeight="600">
            MAIN SMART METER
          </text>
          <text
            x="85"
            y={sourceY + 84}
            textAnchor="middle"
            fill="#ffffff"
            fontSize="20"
            fontWeight="800"
            fontFamily="JetBrains Mono, monospace"
          >
            {totalKw.toFixed(2)} kW
          </text>
          <text x="85" y={sourceY + 108} textAnchor="middle" fill="#34d399" fontSize="10" fontWeight="600">
            100% Real-Time Feed
          </text>

          {/* Sankey Ribbons & Target Nodes */}
          {breakdown.map((row, idx) => {
            const bandH = Math.max(12, (row.share_pct / 100) * sourceHeight);
            const yStartTop = currentOffsetY;
            const yStartBot = currentOffsetY + bandH;
            currentOffsetY += bandH;

            const targetY = targetYs[idx] ?? 24 + idx * 66;
            const targetH = 42;
            const targetMid = targetY + targetH / 2;
            const tTop = targetMid - Math.max(8, bandH * 0.45);
            const tBot = targetMid + Math.max(8, bandH * 0.45);

            const pathD = `
              M 154 ${yStartTop}
              C 290 ${yStartTop}, 310 ${tTop}, 442 ${tTop}
              L 442 ${tBot}
              C 310 ${tBot}, 290 ${yStartBot}, 154 ${yStartBot}
              Z
            `;

            const isHover = hovered === row.category;
            const hasWaste = row.wasted_kw > 0;

            return (
              <g
                key={row.category}
                onMouseEnter={() => setHovered(row.category)}
                onMouseLeave={() => setHovered(null)}
                className="cursor-pointer transition-opacity"
                style={{ opacity: hovered && !isHover ? 0.42 : 1 }}
              >
                <path d={pathD} fill={`url(#sankeyGrad-${idx})`} />
                <rect
                  x="442"
                  y={targetY}
                  width="184"
                  height={targetH}
                  rx="10"
                  fill="#0f172a"
                  stroke={hasWaste ? '#f43f5e' : row.color}
                  strokeWidth={isHover || hasWaste ? '1.8' : '1.2'}
                />
                <circle cx="458" cy={targetY + 21} r="5" fill={row.color} />
                <text x="470" y={targetY + 17} fill="#f8fafc" fontSize="11.5" fontWeight="700">
                  {row.category}
                </text>
                <text
                  x="470"
                  y={targetY + 32}
                  fill="#94a3b8"
                  fontSize="10.5"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {row.live_kw.toFixed(2)} kW ({row.share_pct.toFixed(1)}%)
                </text>
                {hasWaste ? (
                  <text x="616" y={targetY + 17} textAnchor="end" fill="#fb7185" fontSize="9.5" fontWeight="700">
                    WASTE
                  </text>
                ) : null}
              </g>
            );
          })}
        </svg>
      </div>

      {/* Hover / Active Waste Detail Strip */}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/70 px-3.5 py-2 text-xs">
        {hovered ? (
          (() => {
            const match = breakdown.find((b) => b.category === hovered);
            if (!match) return null;
            return (
              <div className="flex items-center gap-2 text-slate-200">
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: match.color }} />
                <b>{match.category}:</b>
                <span className="font-mono-num">
                  {match.live_kw.toFixed(2)} kW ({match.share_pct}%)
                </span>
                <span className={match.wasted_kw > 0 ? 'text-rose-400 font-semibold' : 'text-emerald-400'}>
                  — {match.waste_detail}
                </span>
              </div>
            );
          })()
        ) : (
          <div className="flex items-center gap-2 text-slate-400">
            <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
            Hover any load stream to inspect live kW share and detected room/pump waste.
          </div>
        )}
      </div>
    </div>
  );
};
