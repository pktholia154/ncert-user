import React from 'react';
import { RichAcademicText } from '@/components/atoms/RichAcademicText';
import { compilePlotExpression, sampleCurveToSvgPath } from '@/lib/content/plot-evaluator';

const PLOT_COLORS = ['#4338CA', '#059669', '#D97706', '#DC2626', '#0284C7', '#7C3AED'];

export interface PlotBlockSvgProps {
  id: string;
  title: string;
  caption?: string;
  xDomain: [number, number];
  yDomain: [number, number];
  xLabel?: string;
  yLabel?: string;
  expressions: Array<{ fn: string; label?: string; color?: string }>;
}

function formatTick(value: number): string {
  if (Math.abs(value) < 1e-9) return '0';
  if (Math.abs(value) >= 100 || Number.isInteger(value)) return String(Math.round(value));
  return Number(value.toFixed(1)).toString();
}

function buildTicks(min: number, max: number, count = 5): number[] {
  const step = (max - min) / count;
  return Array.from({ length: count + 1 }, (_, i) => min + step * i);
}

/**
 * 100% SSR byte-1 algebraic function plotter with zero-eval expression parsing
 * and fixed aspect ratio (`aspect-[600/340]`) for CLS = 0.
 */
export function PlotBlockSvg({
  id,
  title,
  caption,
  xDomain,
  yDomain,
  xLabel = 'x',
  yLabel = 'y',
  expressions,
}: PlotBlockSvgProps) {
  const width = 600;
  const height = 340;
  const plotBox = { x: 54, y: 20, width: 516, height: 274 };

  const [xMin, xMax] = xDomain;
  const [yMin, yMax] = yDomain;
  const xSpan = xMax - xMin || 1;
  const ySpan = yMax - yMin || 1;

  const toPxX = (x: number) => plotBox.x + ((x - xMin) / xSpan) * plotBox.width;
  const toPxY = (y: number) => plotBox.y + plotBox.height - ((y - yMin) / ySpan) * plotBox.height;

  const xTicks = buildTicks(xMin, xMax, 6);
  const yTicks = buildTicks(yMin, yMax, 5);

  const zeroX = xMin <= 0 && xMax >= 0 ? toPxX(0) : null;
  const zeroY = yMin <= 0 && yMax >= 0 ? toPxY(0) : null;
  const clipId = `plot-clip-${id.replace(/[^a-zA-Z0-9_-]/g, '')}`;

  const curves = expressions.map((expr, idx) => {
    const compiled = compilePlotExpression(expr.fn);
    const sampled = compiled
      ? sampleCurveToSvgPath(compiled, xDomain, yDomain, plotBox, 320)
      : { pathD: '', validPoints: 0 };
    const safeColor =
      expr.color && /^#[0-9a-fA-F]{3,8}$/.test(expr.color)
        ? expr.color
        : PLOT_COLORS[idx % PLOT_COLORS.length];
    return {
      ...expr,
      color: safeColor,
      pathD: sampled.pathD,
      validPoints: sampled.validPoints,
    };
  });

  return (
    <figure
      id={id}
      className="scroll-mt-28 rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900/70"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        {title && (
          <p className="font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-white">
            <RichAcademicText text={title} />
          </p>
        )}
        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
          {curves.map((c, idx) => (
            <span key={idx} className="inline-flex items-center gap-1.5 font-mono-num">
              <span
                className="inline-block h-2.5 w-2.5 rounded-full shrink-0"
                style={{ backgroundColor: c.color }}
                aria-hidden="true"
              />
              <span>{c.label || `y = ${c.fn}`}</span>
            </span>
          ))}
        </div>
      </div>

      <div className="mt-3 w-full aspect-[600/340] overflow-hidden rounded-lg border border-slate-200/80 bg-slate-50/50 dark:border-slate-800 dark:bg-slate-950/50">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          width={width}
          height={height}
          className="h-full w-full text-slate-500 dark:text-slate-400"
          role="img"
          aria-label={title || 'Function plot'}
        >
          <defs>
            <clipPath id={clipId}>
              <rect
                x={plotBox.x}
                y={plotBox.y}
                width={plotBox.width}
                height={plotBox.height}
              />
            </clipPath>
          </defs>

          {/* Gridlines & Ticks */}
          {xTicks.map((val, idx) => {
            const px = toPxX(val);
            return (
              <g key={`x-${idx}`}>
                <line
                  x1={px}
                  y1={plotBox.y}
                  x2={px}
                  y2={plotBox.y + plotBox.height}
                  stroke="currentColor"
                  strokeOpacity="0.14"
                  strokeWidth="1"
                />
                <text
                  x={px}
                  y={plotBox.y + plotBox.height + 16}
                  textAnchor="middle"
                  className="fill-current text-[10px] font-mono"
                >
                  {formatTick(val)}
                </text>
              </g>
            );
          })}

          {yTicks.map((val, idx) => {
            const py = toPxY(val);
            return (
              <g key={`y-${idx}`}>
                <line
                  x1={plotBox.x}
                  y1={py}
                  x2={plotBox.x + plotBox.width}
                  y2={py}
                  stroke="currentColor"
                  strokeOpacity="0.14"
                  strokeWidth="1"
                />
                <text
                  x={plotBox.x - 8}
                  y={py + 3}
                  textAnchor="end"
                  className="fill-current text-[10px] font-mono"
                >
                  {formatTick(val)}
                </text>
              </g>
            );
          })}

          {/* Plot Border */}
          <rect
            x={plotBox.x}
            y={plotBox.y}
            width={plotBox.width}
            height={plotBox.height}
            fill="none"
            stroke="currentColor"
            strokeOpacity="0.3"
            strokeWidth="1"
          />

          {/* Coordinate Axes (x = 0 and y = 0) */}
          {zeroY !== null && (
            <line
              x1={plotBox.x}
              y1={zeroY}
              x2={plotBox.x + plotBox.width}
              y2={zeroY}
              stroke="currentColor"
              strokeOpacity="0.65"
              strokeWidth="1.4"
            />
          )}
          {zeroX !== null && (
            <line
              x1={zeroX}
              y1={plotBox.y}
              x2={zeroX}
              y2={plotBox.y + plotBox.height}
              stroke="currentColor"
              strokeOpacity="0.65"
              strokeWidth="1.4"
            />
          )}

          {/* Clipped Function Curves */}
          <g clipPath={`url(#${clipId})`}>
            {curves.map((c, idx) =>
              c.pathD ? (
                <path
                  key={idx}
                  d={c.pathD}
                  fill="none"
                  stroke={c.color}
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ) : null,
            )}
          </g>

          {/* Axis Labels */}
          <text
            x={plotBox.x + plotBox.width / 2}
            y={height - 6}
            textAnchor="middle"
            className="fill-current text-[11px] font-medium"
          >
            {xLabel}
          </text>
          <text
            x={16}
            y={plotBox.y + plotBox.height / 2}
            textAnchor="middle"
            transform={`rotate(-90 16 ${plotBox.y + plotBox.height / 2})`}
            className="fill-current text-[11px] font-medium"
          >
            {yLabel}
          </text>
        </svg>
      </div>

      {caption && (
        <figcaption className="mt-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
          <RichAcademicText text={caption} />
        </figcaption>
      )}
    </figure>
  );
}
