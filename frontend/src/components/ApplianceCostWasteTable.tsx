import React from 'react';
import { Link } from 'react-router-dom';
import { AlertOctagon, Flame, IndianRupee, Settings, TrendingDown } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CommandCenterPayload } from '../utils/pdfAudit';

interface ApplianceCostWasteTableProps {
  data: CommandCenterPayload;
}

export const ApplianceCostWasteTable: React.FC<ApplianceCostWasteTableProps> = ({ data }) => {
  const { tariff_engine, appliance_breakdown, totals, loss_projection } = data;

  return (
    <div className="space-y-4">
      {/* Monthly & Annual Loss Projection Banner */}
      <div className="rounded-2xl border border-rose-500/30 bg-gradient-to-r from-rose-950/70 via-slate-900 to-amber-950/60 p-4 text-slate-100 shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-500/20 text-rose-400">
              <AlertOctagon className="h-5 w-5" />
            </div>
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-rose-300">
                Detected Waste &amp; Financial Loss Projection
              </div>
              <p className="mt-0.5 text-xs text-slate-300">
                Today&apos;s idle classrooms &amp; pump faults:{' '}
                <span className="font-mono-num font-bold text-white">
                  {loss_projection.daily_waste_kwh.toFixed(1)} kWh (₹{loss_projection.daily_waste_inr.toFixed(2)})
                </span>{' '}
                • <span className="font-mono-num text-amber-300">{loss_projection.co2_wasted_today_kg.toFixed(1)} kg CO₂ wasted</span>
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 text-right">
            <div className="rounded-xl border border-slate-700/80 bg-slate-950/60 px-3.5 py-2">
              <div className="text-[10px] font-semibold uppercase text-slate-400">Projected Monthly Waste</div>
              <div className="font-mono-num text-base font-extrabold text-rose-400">
                ₹{loss_projection.projected_monthly_waste_inr.toLocaleString('en-IN')}
              </div>
            </div>
            <div className="rounded-xl border border-slate-700/80 bg-slate-950/60 px-3.5 py-2">
              <div className="text-[10px] font-semibold uppercase text-slate-400">Projected Annual Waste</div>
              <div className="font-mono-num text-base font-extrabold text-amber-300">
                ₹{loss_projection.projected_annual_waste_inr.toLocaleString('en-IN')}
              </div>
            </div>
            <div className="rounded-xl border border-slate-700/80 bg-slate-950/60 px-3.5 py-2">
              <div className="text-[10px] font-semibold uppercase text-slate-400">Annual CO₂ Waste</div>
              <div className="font-mono-num text-base font-extrabold text-rose-300">
                {loss_projection.projected_annual_co2_wasted_kg.toLocaleString('en-IN')} kg
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Appliance-Wise Consumption & Cost Breakdown Table + Bar Chart */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-5 text-slate-100 shadow-lg">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-white">
              <IndianRupee className="h-4 w-4 text-emerald-400" />
              Appliance-Wise Power Consumption &amp; Electricity Cost Waste Estimator
            </h2>
            <p className="text-xs text-slate-400">
              Karnataka Institutional ToU Tariff: Standard ₹{tariff_engine.standard_rate_inr.toFixed(2)}/kWh • Peak Evening (6–10 PM) ₹
              {tariff_engine.peak_evening_rate_inr.toFixed(2)}/kWh • Rooftop Solar ₹{tariff_engine.solar_offset_rate_inr.toFixed(2)}/kWh
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1 font-mono-num text-[11px] font-semibold text-cyan-300">
              Active Slab: {tariff_engine.tariff_period} (₹{tariff_engine.active_grid_rate_inr.toFixed(2)}/kWh)
            </span>
            <Link
              to="/settings"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:bg-slate-700"
            >
              <Settings className="h-3 w-3" /> Edit Tariff
            </Link>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Table */}
          <div className="overflow-x-auto lg:col-span-8">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
                  <th className="pb-2.5 font-semibold">Appliance Category</th>
                  <th className="pb-2.5 font-semibold">Live Power (%)</th>
                  <th className="pb-2.5 font-semibold">Today (kWh)</th>
                  <th className="pb-2.5 font-semibold">Burn Rate</th>
                  <th className="pb-2.5 font-semibold">Cost Today</th>
                  <th className="pb-2.5 font-semibold">Wasted Energy &amp; Money</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {appliance_breakdown.map((row) => {
                  const hasWaste = row.wasted_kwh_today > 0;
                  return (
                    <tr
                      key={row.category}
                      className={hasWaste ? 'bg-rose-950/35 hover:bg-rose-950/50' : 'hover:bg-slate-800/40'}
                    >
                      <td className="py-3 pr-3">
                        <div className="flex items-center gap-2 font-bold text-white">
                          <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: row.color }} />
                          {row.category}
                        </div>
                        <div
                          className={`mt-0.5 text-[11px] ${
                            hasWaste ? 'font-medium text-rose-300' : 'text-slate-400'
                          }`}
                        >
                          {row.waste_detail}
                        </div>
                      </td>
                      <td className="py-3 pr-3 font-mono-num">
                        <span className="font-bold text-white">{row.live_kw.toFixed(2)} kW</span>
                        <span className="ml-1 text-slate-400">({row.share_pct}%)</span>
                      </td>
                      <td className="py-3 pr-3 font-mono-num text-slate-200">
                        {row.cumulative_kwh_today.toFixed(1)} kWh
                      </td>
                      <td className="py-3 pr-3 font-mono-num text-amber-300">
                        ₹{row.burn_rate_inr_hr.toFixed(2)}/hr
                      </td>
                      <td className="py-3 pr-3 font-mono-num font-semibold text-white">
                        ₹{row.total_cost_today_inr.toFixed(2)}
                      </td>
                      <td className="py-3 font-mono-num">
                        {hasWaste ? (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-rose-500/20 px-2 py-1 font-bold text-rose-300 ring-1 ring-rose-500/40">
                            <Flame className="h-3.5 w-3.5 text-rose-400" />
                            {row.wasted_kwh_today.toFixed(1)} kWh • ₹{row.wasted_inr_today.toFixed(2)}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-emerald-400">
                            <TrendingDown className="h-3.5 w-3.5" /> 0.0 kWh • ₹0.00
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t border-slate-700 bg-slate-950/60 font-mono-num text-xs font-bold text-white">
                  <td className="py-2.5 pl-2">Total Campus</td>
                  <td className="py-2.5">{totals.live_kw.toFixed(2)} kW</td>
                  <td className="py-2.5">{totals.kwh_today.toFixed(1)} kWh</td>
                  <td className="py-2.5 text-amber-300">-</td>
                  <td className="py-2.5">₹{totals.cost_today_inr.toFixed(2)}</td>
                  <td className="py-2.5 text-rose-400">
                    {totals.wasted_kwh_today.toFixed(1)} kWh • ₹{totals.wasted_inr_today.toFixed(2)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          {/* Cost vs Waste Bar Chart */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 lg:col-span-4">
            <div className="mb-2 text-xs font-bold text-slate-300">Daily Cost vs. Detected Waste (₹)</div>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={appliance_breakdown} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis
                    dataKey="category"
                    tick={{ fontSize: 10, fill: '#94a3b8' }}
                    tickFormatter={(v: string) => v.split(' ')[0]}
                  />
                  <YAxis tick={{ fontSize: 10, fill: '#94a3b8' }} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', color: '#f8fafc', fontSize: 12 }}
                  />
                  <Bar dataKey="total_cost_today_inr" name="Cost Today (₹)" radius={[4, 4, 0, 0]}>
                    {appliance_breakdown.map((entry) => (
                      <Cell key={entry.category} fill={entry.color} />
                    ))}
                  </Bar>
                  <Bar dataKey="wasted_inr_today" name="Wasted (₹)" fill="#f43f5e" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
