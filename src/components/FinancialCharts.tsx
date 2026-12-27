import React from 'react';

export interface DonutSlice {
  label: string;
  value: number;
  color: string;
}

export interface ComparisonBarItem {
  label: string;
  value: number;
  color?: string;
  secondaryLabel?: string;
  secondaryValue?: number;
  secondaryColor?: string;
}

export const CHART_PALETTE = [
  '#2563eb', // Blue
  '#059669', // Emerald
  '#d97706', // Amber
  '#e11d48', // Rose
  '#7c3aed', // Violet
  '#0891b2', // Cyan
];

function formatCompactChartVal(val: number): string {
  const n = Math.round(Number(val || 0));
  if (Math.abs(n) >= 1_000_000) {
    const m = n / 1_000_000;
    return `${Number.isInteger(m) ? m : m.toFixed(1)}M`;
  }
  return n.toLocaleString();
}

export const DonutBreakdownChart: React.FC<{
  title: string;
  slices: DonutSlice[];
  centerLabel: string;
  centerValue: string;
  currencySuffix?: string;
  emptyLabel?: string;
  printMode?: boolean;
}> = ({
  title,
  slices,
  centerLabel,
  centerValue,
  currencySuffix = '',
  emptyLabel = '—',
  printMode = false,
}) => {
  const positiveSlices = slices.filter((s) => s.value > 0);
  const total = positiveSlices.reduce((sum, s) => sum + s.value, 0);

  const radius = 42;
  const circumference = 2 * Math.PI * radius;

  let cumulativeOffset = 0;
  const arcs = positiveSlices.map((s) => {
    const fraction = total > 0 ? s.value / total : 0;
    const dashLen = fraction * circumference;
    const arc = {
      ...s,
      pct: Math.round(fraction * 1000) / 10,
      dashArray: `${dashLen} ${circumference}`,
      dashOffset: -cumulativeOffset,
    };
    cumulativeOffset += dashLen;
    return arc;
  });

  const surfaceCls = printMode
    ? 'border border-slate-300 bg-slate-50/70 text-slate-900 p-2.5'
    : 'border border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)] text-[var(--theme-text-main)] p-3.5';
  const mutedCls = printMode ? 'text-slate-600' : 'text-[var(--theme-text-muted)]';

  return (
    <div className={`rounded-xl ${surfaceCls}`}>
      <div className={`font-extrabold ${printMode ? 'text-[11px] mb-2' : 'text-xs mb-3'}`}>
        {title}
      </div>
      {total <= 0 ? (
        <div className={`py-6 text-center text-xs ${mutedCls}`}>{emptyLabel}</div>
      ) : (
        <div className="flex flex-col sm:flex-row items-center gap-4">
          <div
            className={`relative shrink-0 ${
              printMode ? 'w-[106px] h-[106px]' : 'w-[124px] h-[124px]'
            }`}
          >
            <svg viewBox="0 0 110 110" className="w-full h-full -rotate-90">
              <circle
                cx="55"
                cy="55"
                r={radius}
                fill="none"
                stroke={printMode ? '#e2e8f0' : 'rgba(148,163,184,0.22)'}
                strokeWidth="15"
              />
              {arcs.map((arc, i) => (
                <circle
                  key={`${arc.label}-${i}`}
                  cx="55"
                  cy="55"
                  r={radius}
                  fill="none"
                  stroke={arc.color}
                  strokeWidth="15"
                  strokeDasharray={arc.dashArray}
                  strokeDashoffset={arc.dashOffset}
                  strokeLinecap="butt"
                />
              ))}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-2">
              <span className={`text-[9px] font-bold leading-tight ${mutedCls}`}>
                {centerLabel}
              </span>
              <span className="text-[11px] font-extrabold tabular-nums leading-tight mt-0.5">
                {centerValue}
              </span>
            </div>
          </div>

          <div className="flex-1 w-full space-y-1.5 text-xs">
            {arcs.map((arc, i) => (
              <div key={`${arc.label}-leg-${i}`} className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-sm shrink-0"
                    style={{ backgroundColor: arc.color }}
                  />
                  <span className="font-bold truncate">{arc.label}</span>
                </div>
                <div className="font-extrabold tabular-nums shrink-0 text-[11px]">
                  {arc.value.toLocaleString()} {currencySuffix}{' '}
                  <span className={mutedCls}>({arc.pct.toFixed(1)}%)</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export const ComparisonBarChart: React.FC<{
  title: string;
  items: ComparisonBarItem[];
  currencySuffix?: string;
  emptyLabel?: string;
  primaryLegend?: string;
  secondaryLegend?: string;
  printMode?: boolean;
}> = ({
  title,
  items,
  currencySuffix = '',
  emptyLabel = '—',
  primaryLegend,
  secondaryLegend,
  printMode = false,
}) => {
  const maxVal = Math.max(
    1,
    ...items.map((it) => Math.max(it.value || 0, it.secondaryValue || 0))
  );

  const surfaceCls = printMode
    ? 'border border-slate-300 bg-slate-50/70 text-slate-900'
    : 'border border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)] text-[var(--theme-text-main)]';
  const mutedCls = printMode ? 'text-slate-600' : 'text-[var(--theme-text-muted)]';
  const trackCls = printMode ? 'bg-slate-200' : 'bg-slate-200 dark:bg-slate-700/80';

  return (
    <div className={`rounded-xl p-3.5 ${surfaceCls}`}>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="text-xs font-extrabold">{title}</div>
        {(primaryLegend || secondaryLegend) && (
          <div className={`flex items-center gap-3 text-[10px] font-bold ${mutedCls}`}>
            {primaryLegend && (
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-sm bg-blue-600" />
                <span>{primaryLegend}</span>
              </span>
            )}
            {secondaryLegend && (
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-sm bg-amber-500" />
                <span>{secondaryLegend}</span>
              </span>
            )}
          </div>
        )}
      </div>

      {items.length === 0 ? (
        <div className={`py-6 text-center text-xs ${mutedCls}`}>{emptyLabel}</div>
      ) : (
        <div className="space-y-2.5">
          {items.map((it, idx) => {
            const pct1 = Math.max(0, Math.min(100, (it.value / maxVal) * 100));
            const hasSec = it.secondaryValue !== undefined;
            const pct2 = hasSec
              ? Math.max(0, Math.min(100, ((it.secondaryValue || 0) / maxVal) * 100))
              : 0;
            const barColor1 = it.color || CHART_PALETTE[idx % CHART_PALETTE.length];
            const barColor2 = it.secondaryColor || '#f59e0b';

            return (
              <div key={`${it.label}-${idx}`} className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold truncate">{it.label}</span>
                  <span className="font-extrabold tabular-nums shrink-0 text-[11px]">
                    {it.value.toLocaleString()} {currencySuffix}
                    {hasSec && (
                      <span className={`ms-2 ${mutedCls}`}>
                        / {(it.secondaryValue || 0).toLocaleString()} {currencySuffix}
                      </span>
                    )}
                  </span>
                </div>
                <div className={`w-full h-2 rounded-full overflow-hidden ${trackCls}`}>
                  <div
                    style={{ width: `${pct1}%`, backgroundColor: barColor1 }}
                    className="h-full rounded-full"
                  />
                </div>
                {hasSec && (it.secondaryValue || 0) > 0 && (
                  <div className={`w-full h-1.5 rounded-full overflow-hidden ${trackCls}`}>
                    <div
                      style={{ width: `${pct2}%`, backgroundColor: barColor2 }}
                      className="h-full rounded-full"
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export const VerticalColumnChart: React.FC<{
  title: string;
  items: ComparisonBarItem[];
  currencySuffix?: string;
  emptyLabel?: string;
  primaryLegend?: string;
  secondaryLegend?: string;
  printMode?: boolean;
}> = ({
  title,
  items,
  currencySuffix = '',
  emptyLabel = '—',
  primaryLegend,
  secondaryLegend,
  printMode = false,
}) => {
  const maxVal = Math.max(
    1,
    ...items.map((it) => Math.max(it.value || 0, it.secondaryValue || 0))
  );
  const hasAnyPositive = items.some((it) => (it.value || 0) > 0 || (it.secondaryValue || 0) > 0);

  const surfaceCls = printMode
    ? 'border border-slate-300 bg-slate-50/70 text-slate-900 p-2'
    : 'border border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)] text-[var(--theme-text-main)] p-3.5';
  const mutedCls = printMode ? 'text-slate-600' : 'text-[var(--theme-text-muted)]';
  const gridStroke = printMode ? '#cbd5e1' : 'rgba(148,163,184,0.28)';
  const valueFill = printMode ? '#0f172a' : 'currentColor';

  const count = Math.max(1, items.length);
  const svgW = Math.max(460, count * 76);
  const svgH = printMode ? 124 : 158;
  const topPad = 24;
  const baseLineY = svgH - 10;
  const usableH = baseLineY - topPad;
  const padX = 16;
  const slotW = (svgW - padX * 2) / count;
  const hasPaired = items.some((it) => it.secondaryValue !== undefined);
  const singleBarW = Math.min(44, slotW * 0.54);
  const pairBarW = Math.min(22, slotW * 0.34);

  return (
    <div className={`rounded-xl ${surfaceCls}`}>
      <div className={`flex flex-wrap items-center justify-between gap-2 ${printMode ? 'mb-1' : 'mb-2'}`}>
        <div className={`font-extrabold ${printMode ? 'text-[11px]' : 'text-xs'}`}>{title}</div>
        {(primaryLegend || secondaryLegend) && (
          <div className={`flex items-center gap-3 text-[10px] font-bold ${mutedCls}`}>
            {primaryLegend && (
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-sm bg-blue-600" />
                <span>{primaryLegend}</span>
              </span>
            )}
            {secondaryLegend && (
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-sm bg-emerald-500" />
                <span>{secondaryLegend}</span>
              </span>
            )}
          </div>
        )}
      </div>

      {items.length === 0 || !hasAnyPositive ? (
        <div className={`${printMode ? 'py-4' : 'py-6'} text-center text-xs ${mutedCls}`}>
          {emptyLabel}
        </div>
      ) : (
        <div dir="ltr" className="w-full overflow-hidden">
          <svg
            viewBox={`0 0 ${svgW} ${svgH}`}
            className={`w-full block ${printMode ? 'h-[104px]' : 'h-44'}`}
          >
            {[0, 0.33, 0.66, 1].map((ratio) => {
              const yPos = Math.round(topPad + usableH * ratio);
              return (
                <line
                  key={ratio}
                  x1={padX}
                  y1={yPos}
                  x2={svgW - padX}
                  y2={yPos}
                  stroke={gridStroke}
                  strokeWidth="1"
                  strokeDasharray={ratio === 1 ? undefined : '3 3'}
                />
              );
            })}

            {items.map((it, idx) => {
              const cx = padX + idx * slotW + slotW / 2;
              const barColor1 = it.color || CHART_PALETTE[idx % CHART_PALETTE.length];
              const v1 = Math.max(0, Number(it.value || 0));
              const h1 = v1 > 0 ? Math.max(5, Math.round((v1 / maxVal) * usableH)) : 2;
              const y1 = baseLineY - h1;

              if (hasPaired) {
                const v2 = Math.max(0, Number(it.secondaryValue || 0));
                const h2 = v2 > 0 ? Math.max(4, Math.round((v2 / maxVal) * usableH)) : 2;
                const y2 = baseLineY - h2;
                const barColor2 = it.secondaryColor || '#10b981';
                const gap = 3;
                const x1 = cx - pairBarW - gap / 2;
                const x2 = cx + gap / 2;
                return (
                  <g key={`${it.label}-${idx}`}>
                    <rect x={x1} y={y1} width={pairBarW} height={h1} rx="4" fill={barColor1} />
                    <rect x={x2} y={y2} width={pairBarW} height={h2} rx="4" fill={barColor2} />
                    {v1 > 0 && (
                      <text
                        x={x1 + pairBarW / 2}
                        y={Math.max(12, y1 - 5)}
                        textAnchor="middle"
                        fontSize={printMode ? 9 : 10}
                        fontWeight="800"
                        fill={valueFill}
                      >
                        {formatCompactChartVal(v1)}
                      </text>
                    )}
                    {v2 > 0 && (
                      <text
                        x={x2 + pairBarW / 2}
                        y={Math.max(12, y2 - 5)}
                        textAnchor="middle"
                        fontSize={printMode ? 8 : 9}
                        fontWeight="700"
                        fill={barColor2}
                      >
                        {formatCompactChartVal(v2)}
                      </text>
                    )}
                  </g>
                );
              }

              const x = cx - singleBarW / 2;
              return (
                <g key={`${it.label}-${idx}`}>
                  <rect x={x} y={y1} width={singleBarW} height={h1} rx="5" fill={barColor1} />
                  {v1 > 0 && (
                    <text
                      x={cx}
                      y={Math.max(12, y1 - 5)}
                      textAnchor="middle"
                      fontSize={printMode ? 10 : 11}
                      fontWeight="800"
                      fill={valueFill}
                    >
                      {formatCompactChartVal(v1)}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>

          <div
            className={`grid gap-1 text-center ${printMode ? 'mt-1' : 'mt-1.5'}`}
            style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}
          >
            {items.map((it, idx) => {
              const barColor1 = it.color || CHART_PALETTE[idx % CHART_PALETTE.length];
              return (
                <div key={`${it.label}-cap-${idx}`} className="min-w-0 px-0.5">
                  <div
                    dir="auto"
                    className={`flex items-center justify-center gap-1 font-bold ${
                      printMode ? 'text-[9px]' : 'text-[10px]'
                    }`}
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-xs shrink-0"
                      style={{ backgroundColor: barColor1 }}
                    />
                    <span className="truncate">{it.label}</span>
                  </div>
                  <div
                    dir="auto"
                    className={`font-extrabold tabular-nums truncate ${
                      printMode ? 'text-[9px]' : 'text-[11px] mt-0.5'
                    }`}
                  >
                    {Number(it.value || 0).toLocaleString()} {currencySuffix}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export const ProfitBridgeChart: React.FC<{
  title: string;
  bars: Array<{ label: string; value: number; color: string }>;
  currencySuffix?: string;
  printMode?: boolean;
}> = ({ title, bars, currencySuffix = '', printMode = false }) => {
  const maxAbs = Math.max(1, ...bars.map((b) => Math.abs(b.value || 0)));
  const surfaceCls = printMode
    ? 'border border-slate-300 bg-slate-50/70 text-slate-900 p-2.5'
    : 'border border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)] text-[var(--theme-text-main)] p-3.5';
  const mutedCls = printMode ? 'text-slate-600' : 'text-[var(--theme-text-muted)]';
  const gridStroke = printMode ? '#cbd5e1' : 'rgba(148,163,184,0.28)';
  const valueFill = printMode ? '#0f172a' : 'currentColor';

  const svgW = 540;
  const svgH = printMode ? 124 : 154;
  const topPad = 24;
  const baseLineY = svgH - 8;
  const usableH = baseLineY - topPad;
  const padX = 18;
  const barSlotW = (svgW - padX * 2) / Math.max(1, bars.length);
  const barW = Math.min(48, barSlotW * 0.56);

  return (
    <div className={`rounded-xl ${surfaceCls}`}>
      <div className={`font-extrabold ${printMode ? 'text-[11px] mb-1' : 'text-xs mb-2.5'}`}>
        {title}
      </div>
      <div dir="ltr" className="w-full overflow-hidden">
        <svg
          viewBox={`0 0 ${svgW} ${svgH}`}
          className={`w-full block ${printMode ? 'h-[104px]' : 'h-40'}`}
        >
          {[0, 0.33, 0.66, 1].map((ratio) => {
            const yPos = Math.round(topPad + usableH * ratio);
            return (
              <line
                key={ratio}
                x1={padX}
                y1={yPos}
                x2={svgW - padX}
                y2={yPos}
                stroke={gridStroke}
                strokeWidth="1"
                strokeDasharray={ratio === 1 ? undefined : '3 3'}
              />
            );
          })}

          {bars.map((b, idx) => {
            const absVal = Math.abs(b.value || 0);
            const h = absVal > 0 ? Math.max(4, Math.round((absVal / maxAbs) * usableH)) : 2;
            const cx = padX + idx * barSlotW + barSlotW / 2;
            const x = cx - barW / 2;
            const y = baseLineY - h;
            return (
              <g key={`${b.label}-${idx}`}>
                <rect x={x} y={y} width={barW} height={h} rx="6" fill={b.color} />
                {b.value !== 0 && (
                  <text
                    x={cx}
                    y={Math.max(12, y - 5)}
                    textAnchor="middle"
                    fontSize={printMode ? 9.5 : 10.5}
                    fontWeight="800"
                    fill={valueFill}
                  >
                    {formatCompactChartVal(b.value)}
                  </text>
                )}
              </g>
            );
          })}
        </svg>

        <div
          className="grid gap-1.5 text-center mt-1"
          style={{ gridTemplateColumns: `repeat(${Math.max(1, bars.length)}, minmax(0, 1fr))` }}
        >
          {bars.map((b, idx) => (
            <div key={`${b.label}-cap-${idx}`} className="min-w-0">
              <div
                dir="auto"
                className={`flex items-center justify-center gap-1 font-bold ${
                  printMode ? 'text-[9px]' : 'text-[10px]'
                }`}
              >
                <span
                  className="w-2 h-2 rounded-xs shrink-0"
                  style={{ backgroundColor: b.color }}
                />
                <span className={`truncate ${mutedCls}`}>{b.label}</span>
              </div>
              <div
                dir="auto"
                className={`font-extrabold tabular-nums truncate ${
                  printMode ? 'text-[9.5px]' : 'text-[11px] mt-0.5'
                }`}
              >
                {b.value.toLocaleString()} {currencySuffix}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
