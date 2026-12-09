'use client';

import React, { useSyncExternalStore } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

const CHART_COLORS = ['#4338CA', '#059669', '#D97706', '#0284C7', '#DC2626', '#7C3AED'];
const noopSubscribe = () => () => {};

export interface ChartBlockClientProps {
  chartType: 'bar' | 'line' | 'area' | 'scatter';
  xAxisKey: string;
  xLabel?: string;
  yLabel?: string;
  series: Array<{ key: string; label: string }>;
  data: Array<Record<string, string | number>>;
}

/**
 * Interactive Recharts renderer for quantitative data blocks (`bar`, `line`, `area`, `scatter`).
 * Uses a fixed-height container (`h-[280px] sm:h-[320px]`) to guarantee CLS = 0.
 * Semantic tabular data is emitted by the parent Server Component for zero-JS crawlability.
 */
export function ChartBlockClient({
  chartType,
  xAxisKey,
  xLabel,
  yLabel,
  series,
  data,
}: ChartBlockClientProps) {
  const mounted = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );

  const margin = {
    top: 12,
    right: 18,
    left: yLabel ? 14 : 4,
    bottom: xLabel ? 24 : 8,
  };

  return (
    <div className="mt-3 h-[280px] sm:h-[320px] w-full min-w-0">
      {!mounted ? (
        <div
          aria-hidden="true"
          className="flex h-full w-full items-center justify-center rounded-lg border border-slate-200/70 bg-slate-50/70 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-950/40 dark:text-slate-400"
        >
          Rendering interactive chart...
        </div>
      ) : (
        <ResponsiveContainer width="100%" height="100%">
          {chartType === 'bar' ? (
            <BarChart data={data} margin={margin}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.28)" />
              <XAxis
                dataKey={xAxisKey}
                tick={{ fontSize: 11, fill: 'currentColor' }}
                label={
                  xLabel
                    ? { value: xLabel, position: 'insideBottom', offset: -14, fontSize: 11 }
                    : undefined
                }
              />
              <YAxis
                tick={{ fontSize: 11, fill: 'currentColor' }}
                label={
                  yLabel
                    ? {
                        value: yLabel,
                        angle: -90,
                        position: 'insideLeft',
                        offset: 2,
                        style: { textAnchor: 'middle', fontSize: 11 },
                      }
                    : undefined
                }
              />
              <Tooltip
                contentStyle={{
                  borderRadius: '0.5rem',
                  fontSize: '12px',
                  borderColor: 'var(--border-hairline)',
                  backgroundColor: 'var(--surface-elevated)',
                  color: 'var(--ink-primary)',
                }}
              />
              <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '6px' }} />
              {series.map((s, idx) => (
                <Bar
                  key={s.key}
                  dataKey={s.key}
                  name={s.label}
                  fill={CHART_COLORS[idx % CHART_COLORS.length]}
                  radius={[4, 4, 0, 0]}
                />
              ))}
            </BarChart>
          ) : chartType === 'area' ? (
            <AreaChart data={data} margin={margin}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.28)" />
              <XAxis
                dataKey={xAxisKey}
                tick={{ fontSize: 11, fill: 'currentColor' }}
                label={
                  xLabel
                    ? { value: xLabel, position: 'insideBottom', offset: -14, fontSize: 11 }
                    : undefined
                }
              />
              <YAxis
                tick={{ fontSize: 11, fill: 'currentColor' }}
                label={
                  yLabel
                    ? {
                        value: yLabel,
                        angle: -90,
                        position: 'insideLeft',
                        offset: 2,
                        style: { textAnchor: 'middle', fontSize: 11 },
                      }
                    : undefined
                }
              />
              <Tooltip
                contentStyle={{
                  borderRadius: '0.5rem',
                  fontSize: '12px',
                  borderColor: 'var(--border-hairline)',
                  backgroundColor: 'var(--surface-elevated)',
                  color: 'var(--ink-primary)',
                }}
              />
              <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '6px' }} />
              {series.map((s, idx) => {
                const color = CHART_COLORS[idx % CHART_COLORS.length];
                return (
                  <Area
                    key={s.key}
                    type="monotone"
                    dataKey={s.key}
                    name={s.label}
                    stroke={color}
                    fill={color}
                    fillOpacity={0.18}
                    strokeWidth={2.2}
                  />
                );
              })}
            </AreaChart>
          ) : chartType === 'scatter' ? (
            <ScatterChart margin={margin}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.28)" />
              <XAxis
                type="number"
                dataKey="x"
                name={xLabel || xAxisKey}
                tick={{ fontSize: 11, fill: 'currentColor' }}
                label={
                  xLabel
                    ? { value: xLabel, position: 'insideBottom', offset: -14, fontSize: 11 }
                    : undefined
                }
              />
              <YAxis
                type="number"
                dataKey="y"
                name={yLabel || series[0]?.label || 'y'}
                tick={{ fontSize: 11, fill: 'currentColor' }}
                label={
                  yLabel
                    ? {
                        value: yLabel,
                        angle: -90,
                        position: 'insideLeft',
                        offset: 2,
                        style: { textAnchor: 'middle', fontSize: 11 },
                      }
                    : undefined
                }
              />
              <Tooltip
                cursor={{ strokeDasharray: '3 3' }}
                contentStyle={{
                  borderRadius: '0.5rem',
                  fontSize: '12px',
                  borderColor: 'var(--border-hairline)',
                  backgroundColor: 'var(--surface-elevated)',
                  color: 'var(--ink-primary)',
                }}
              />
              <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '6px' }} />
              {series.map((s, idx) => {
                const points = data
                  .map((row) => ({
                    x: Number(row[xAxisKey]),
                    y: Number(row[s.key]),
                  }))
                  .filter((pt) => Number.isFinite(pt.x) && Number.isFinite(pt.y));
                return (
                  <Scatter
                    key={s.key}
                    name={s.label}
                    data={points}
                    fill={CHART_COLORS[idx % CHART_COLORS.length]}
                  />
                );
              })}
            </ScatterChart>
          ) : (
            <LineChart data={data} margin={margin}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.28)" />
              <XAxis
                dataKey={xAxisKey}
                tick={{ fontSize: 11, fill: 'currentColor' }}
                label={
                  xLabel
                    ? { value: xLabel, position: 'insideBottom', offset: -14, fontSize: 11 }
                    : undefined
                }
              />
              <YAxis
                tick={{ fontSize: 11, fill: 'currentColor' }}
                label={
                  yLabel
                    ? {
                        value: yLabel,
                        angle: -90,
                        position: 'insideLeft',
                        offset: 2,
                        style: { textAnchor: 'middle', fontSize: 11 },
                      }
                    : undefined
                }
              />
              <Tooltip
                contentStyle={{
                  borderRadius: '0.5rem',
                  fontSize: '12px',
                  borderColor: 'var(--border-hairline)',
                  backgroundColor: 'var(--surface-elevated)',
                  color: 'var(--ink-primary)',
                }}
              />
              <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '6px' }} />
              {series.map((s, idx) => (
                <Line
                  key={s.key}
                  type="monotone"
                  dataKey={s.key}
                  name={s.label}
                  stroke={CHART_COLORS[idx % CHART_COLORS.length]}
                  strokeWidth={2.4}
                  dot={{ r: 3.5 }}
                  activeDot={{ r: 5 }}
                />
              ))}
            </LineChart>
          )}
        </ResponsiveContainer>
      )}
    </div>
  );
}
