import React, { useMemo, useState } from 'react';
import { BarChart3, LineChart, PieChart, X, AreaChart, Trash2 } from 'lucide-react';
import type { SheetChartConfig, SheetTab } from '../../types/workspace';
import { type EvaluatedCell, getRangeMatrix } from '../../engines/formulaEngine';

interface ChartPanelProps {
  chart: SheetChartConfig;
  sheet: SheetTab;
  evaluated: Record<string, EvaluatedCell>;
  readOnly?: boolean;
  onUpdate: (updated: SheetChartConfig) => void;
  onDelete: () => void;
  onClose: () => void;
}

const PALETTE = ['#6366f1', '#06b6d4', '#10b981', '#f59e0b', '#ec4899', '#a855f7'];

export const ChartPanel: React.FC<ChartPanelProps> = ({
  chart,
  sheet,
  evaluated,
  readOnly,
  onUpdate,
  onDelete,
  onClose,
}) => {
  const [hoveredInfo, setHoveredInfo] = useState<string | null>(null);

  const parsed = useMemo(() => {
    const matrix = getRangeMatrix(chart.range);
    if (matrix.length < 2 || matrix[0].length < 2) {
      return { labels: [], series: [] };
    }
    // Row 0 headers: [labelHeader, series1, series2...]
    const headers = matrix[0].map((k, idx) => evaluated[k]?.display || `Series ${idx}`);
    const labels: string[] = [];
    const seriesCount = matrix[0].length - 1;
    const series: { name: string; color: string; values: number[] }[] = Array.from(
      { length: seriesCount },
      (_, idx) => ({
        name: headers[idx + 1] || `Series ${idx + 1}`,
        color: PALETTE[idx % PALETTE.length],
        values: [],
      }),
    );

    for (let r = 1; r < matrix.length; r++) {
      const rowKeys = matrix[r];
      const lbl = evaluated[rowKeys[0]]?.display || `Row ${r}`;
      labels.push(lbl);
      for (let c = 1; c < rowKeys.length; c++) {
        const val = evaluated[rowKeys[c]]?.value;
        series[c - 1].values.push(typeof val === 'number' && Number.isFinite(val) ? val : 0);
      }
    }
    return { labels, series };
  }, [chart.range, evaluated, sheet]);

  const maxValue = useMemo(() => {
    let m = 0;
    for (const s of parsed.series) {
      for (const v of s.values) {
        if (v > m) m = v;
      }
    }
    return m <= 0 ? 100 : m * 1.1;
  }, [parsed]);

  const svgW = 620;
  const svgH = 260;
  const padL = 56;
  const padR = 20;
  const padT = 20;
  const padB = 42;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const renderChart = () => {
    if (parsed.labels.length === 0 || parsed.series.length === 0) {
      return (
        <div className="h-56 flex items-center justify-center text-sm text-slate-400">
          Select a range with headers and at least 2 columns (e.g., <code className="mx-1 text-indigo-300">A1:D5</code>).
        </div>
      );
    }

    if (chart.type === 'pie') {
      const firstSeries = parsed.series[0];
      const total = firstSeries.values.reduce((acc, v) => acc + Math.max(0, v), 0) || 1;
      let startAngle = -Math.PI / 2;
      const cx = 180;
      const cy = 130;
      const rOuter = 96;
      const rInner = 46;

      return (
        <div className="flex flex-wrap items-center justify-center gap-6 py-2">
          <svg viewBox="0 0 360 260" className="w-72 h-52">
            {firstSeries.values.map((val, idx) => {
              const frac = Math.max(0, val) / total;
              const angle = frac * Math.PI * 2;
              const endAngle = startAngle + angle;
              const x1 = cx + rOuter * Math.cos(startAngle);
              const y1 = cy + rOuter * Math.sin(startAngle);
              const x2 = cx + rOuter * Math.cos(endAngle);
              const y2 = cy + rOuter * Math.sin(endAngle);
              const ix1 = cx + rInner * Math.cos(endAngle);
              const iy1 = cy + rInner * Math.sin(endAngle);
              const ix2 = cx + rInner * Math.cos(startAngle);
              const iy2 = cy + rInner * Math.sin(startAngle);
              const largeArc = angle > Math.PI ? 1 : 0;
              const d = [
                `M ${x1} ${y1}`,
                `A ${rOuter} ${rOuter} 0 ${largeArc} 1 ${x2} ${y2}`,
                `L ${ix1} ${iy1}`,
                `A ${rInner} ${rInner} 0 ${largeArc} 0 ${ix2} ${iy2}`,
                'Z',
              ].join(' ');
              startAngle = endAngle;
              return (
                <path
                  key={idx}
                  d={d}
                  fill={PALETTE[idx % PALETTE.length]}
                  stroke="#0f172a"
                  strokeWidth={2}
                  className="transition-opacity hover:opacity-85 cursor-pointer"
                  onMouseEnter={() =>
                    setHoveredInfo(`${parsed.labels[idx]}: ${val.toLocaleString()} (${(frac * 100).toFixed(1)}%)`)
                  }
                  onMouseLeave={() => setHoveredInfo(null)}
                />
              );
            })}
            <text x={cx} y={cy + 4} textAnchor="middle" fill="#e2e8f0" fontSize="13" fontWeight="600">
              {firstSeries.name}
            </text>
          </svg>
          <div className="space-y-1.5 text-xs">
            {parsed.labels.map((lbl, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <span
                  className="w-3 h-3 rounded-sm shrink-0"
                  style={{ backgroundColor: PALETTE[idx % PALETTE.length] }}
                />
                <span className="text-slate-200 font-medium">{lbl}:</span>
                <span className="text-slate-400">{firstSeries.values[idx]?.toLocaleString()}</span>
              </div>
            ))}
          </div>
        </div>
      );
    }

    const nGroups = parsed.labels.length;
    const groupW = plotW / nGroups;
    const ticks = [0, 0.25, 0.5, 0.75, 1];

    return (
      <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full h-60 select-none">
        {ticks.map((t, i) => {
          const y = padT + plotH * (1 - t);
          const val = Math.round(maxValue * t);
          return (
            <g key={i}>
              <line x1={padL} y1={y} x2={svgW - padR} y2={y} stroke="rgba(148,163,184,0.18)" strokeDasharray="3 3" />
              <text x={padL - 8} y={y + 4} textAnchor="end" fill="#94a3b8" fontSize="10">
                {val >= 1000 ? `${(val / 1000).toFixed(0)}k` : val}
              </text>
            </g>
          );
        })}

        {chart.type === 'bar' &&
          parsed.labels.map((lbl, gIdx) => {
            const innerW = groupW * 0.72;
            const barW = Math.max(6, innerW / parsed.series.length - 3);
            const gx = padL + gIdx * groupW + (groupW - innerW) / 2;
            return (
              <g key={gIdx}>
                {parsed.series.map((s, sIdx) => {
                  const val = Math.max(0, s.values[gIdx] ?? 0);
                  const h = (val / maxValue) * plotH;
                  const bx = gx + sIdx * (barW + 3);
                  const by = padT + plotH - h;
                  return (
                    <rect
                      key={sIdx}
                      x={bx}
                      y={by}
                      width={barW}
                      height={Math.max(1, h)}
                      rx={3}
                      fill={s.color}
                      className="transition-opacity hover:opacity-80 cursor-pointer"
                      onMouseEnter={() => setHoveredInfo(`${lbl} • ${s.name}: ${val.toLocaleString()}`)}
                      onMouseLeave={() => setHoveredInfo(null)}
                    />
                  );
                })}
                <text
                  x={padL + gIdx * groupW + groupW / 2}
                  y={svgH - 14}
                  textAnchor="middle"
                  fill="#cbd5e1"
                  fontSize="10"
                >
                  {lbl.slice(0, 14)}
                </text>
              </g>
            );
          })}

        {(chart.type === 'line' || chart.type === 'area') && (
          <>
            {parsed.labels.map((lbl, gIdx) => (
              <text
                key={gIdx}
                x={padL + (nGroups === 1 ? plotW / 2 : (gIdx / (nGroups - 1)) * plotW)}
                y={svgH - 14}
                textAnchor="middle"
                fill="#cbd5e1"
                fontSize="10"
              >
                {lbl.slice(0, 14)}
              </text>
            ))}
            {parsed.series.map((s, sIdx) => {
              const pts = s.values.map((val, gIdx) => {
                const x = padL + (nGroups === 1 ? plotW / 2 : (gIdx / (nGroups - 1)) * plotW);
                const y = padT + plotH - (Math.max(0, val) / maxValue) * plotH;
                return { x, y, val };
              });
              const linePath = pts.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
              const areaPath =
                pts.length > 0
                  ? `${linePath} L ${pts[pts.length - 1].x} ${padT + plotH} L ${pts[0].x} ${padT + plotH} Z`
                  : '';
              return (
                <g key={sIdx}>
                  {chart.type === 'area' && (
                    <path d={areaPath} fill={s.color} fillOpacity={0.2} />
                  )}
                  <path d={linePath} fill="none" stroke={s.color} strokeWidth={2.5} strokeLinejoin="round" />
                  {pts.map((p, idx) => (
                    <circle
                      key={idx}
                      cx={p.x}
                      cy={p.y}
                      r={4}
                      fill={s.color}
                      stroke="#0f172a"
                      strokeWidth={1.5}
                      className="cursor-pointer"
                      onMouseEnter={() =>
                        setHoveredInfo(`${parsed.labels[idx]} • ${s.name}: ${p.val.toLocaleString()}`)
                      }
                      onMouseLeave={() => setHoveredInfo(null)}
                    />
                  ))}
                </g>
              );
            })}
          </>
        )}
      </svg>
    );
  };

  return (
    <div className="bg-slate-900/95 border border-slate-700/80 rounded-xl shadow-2xl p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-1 min-w-[200px]">
          <input
            type="text"
            disabled={readOnly}
            value={chart.title}
            onChange={(e) => onUpdate({ ...chart, title: e.target.value })}
            className="bg-slate-800/70 border border-slate-700 rounded-lg px-2.5 py-1 text-sm font-semibold text-slate-100 focus:outline-none focus:border-indigo-500 w-56"
            placeholder="Chart Title"
          />
          <input
            type="text"
            disabled={readOnly}
            value={chart.range}
            onChange={(e) => onUpdate({ ...chart, range: e.target.value.toUpperCase() })}
            className="bg-slate-800/70 border border-slate-700 rounded-lg px-2.5 py-1 text-xs font-mono text-sky-300 focus:outline-none focus:border-indigo-500 w-24"
            placeholder="A1:D5"
            title="Data range"
          />
        </div>
        <div className="flex items-center gap-1">
          {(
            [
              ['bar', BarChart3, 'Bar'],
              ['line', LineChart, 'Line'],
              ['area', AreaChart, 'Area'],
              ['pie', PieChart, 'Pie'],
            ] as const
          ).map(([type, Icon, label]) => (
            <button
              key={type}
              type="button"
              disabled={readOnly}
              onClick={() => onUpdate({ ...chart, type })}
              className={`px-2 py-1 rounded-md text-xs flex items-center gap-1 border transition ${
                chart.type === type
                  ? 'bg-indigo-600 border-indigo-500 text-white'
                  : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
          {!readOnly && (
            <button
              type="button"
              onClick={onDelete}
              className="p-1.5 rounded-md text-rose-400 hover:bg-rose-500/15 ml-1"
              title="Remove chart"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-slate-400 hover:bg-slate-800"
            title="Close chart panel"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {renderChart()}

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 border-t border-slate-800 pt-2">
        <div className="flex flex-wrap items-center gap-3">
          {chart.type !== 'pie' &&
            parsed.series.map((s, idx) => (
              <span key={idx} className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: s.color }} />
                {s.name}
              </span>
            ))}
        </div>
        <span className="text-sky-300 font-medium min-h-[1rem]">
          {hoveredInfo ?? 'Hover data points for exact values'}
        </span>
      </div>
    </div>
  );
};
