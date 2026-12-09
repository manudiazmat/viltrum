import { useState } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, G, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import { CATEGORY_LABEL, CATEGORY_ORDER } from '../domain/sports';
import type { SportCategory } from '../domain/types';
import { Row, T } from './primitives';
import { useTheme } from './theme/ThemeProvider';
import { font } from './theme/tokens';

/**
 * Charts drawn to the app rules: no gradients, at most 3 faint gridlines,
 * labels on the marks, one hue on the main data element, legends only when
 * there is more than one series.
 */

function useWidth() {
  const [w, setW] = useState(0);
  return { w, onLayout: (e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width) };
}

/** Minutes per day stacked by discipline (Home weekly summary). */
export function StackedDays({ data, labels, highlight, height = 150 }: { data: { byCategory: Partial<Record<SportCategory, number>>; total: number }[]; labels: string[]; highlight?: number; height?: number }) {
  const { c } = useTheme();
  const { w, onLayout } = useWidth();
  const max = Math.max(30, ...data.map((d) => d.total));
  const plotH = height - 26;
  const slot = w / Math.max(1, data.length);
  const barW = Math.min(26, slot * 0.46);
  const used = CATEGORY_ORDER.filter((k) => data.some((d) => (d.byCategory[k] ?? 0) > 0));
  const summary = data.map((d, i) => `${labels[i]} ${Math.round(d.total)} min`).join(', ');
  return (
    <View>
      <View onLayout={onLayout} style={{ height }} accessible accessibilityLabel={`Minutos por día: ${summary}`}>
        {w > 0 ? (
          <Svg width={w} height={height}>
            <Line x1={0} x2={w} y1={plotH} y2={plotH} stroke={c.rule} strokeWidth={1} />
            {data.map((d, i) => {
              const x = slot * i + (slot - barW) / 2;
              let y = plotH;
              const segs = CATEGORY_ORDER.filter((k) => (d.byCategory[k] ?? 0) > 0);
              if (segs.length === 0) {
                return <Rect key={i} x={x} y={plotH - 3} width={barW} height={3} rx={1.5} fill={c.alt} />;
              }
              return segs.map((k, j) => {
                const h = Math.max(3, ((d.byCategory[k] ?? 0) / max) * (plotH - 8));
                y -= h;
                const top = j === segs.length - 1;
                return <Rect key={`${i}-${k}`} x={x} y={y + (top ? 0 : 1)} width={barW} height={h - (top ? 0 : 1)} rx={top ? 6 : 2} fill={c.tone[k]} />;
              });
            })}
            {labels.map((l, i) => (
              <SvgText key={l + i} x={slot * i + slot / 2} y={height - 6} fontSize={11} fontFamily={font.uiMedium} fill={i === highlight ? c.ink : c.muted} textAnchor="middle">
                {l}
              </SvgText>
            ))}
          </Svg>
        ) : null}
      </View>
      {used.length > 1 ? (
        <Row gap={14} style={{ flexWrap: 'wrap', marginTop: 10 }}>
          {used.map((k) => (
            <Row key={k} gap={6}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.tone[k] }} />
              <T v="meta" tone="ink2">
                {CATEGORY_LABEL[k]}
              </T>
            </Row>
          ))}
        </Row>
      ) : null}
    </View>
  );
}

/** Simple bar chart (one series, one hue on the current bar). */
export function Bars({ values, labels, height = 140, unit = '', highlightLast = true, format = (n: number) => String(Math.round(n)) }: { values: number[]; labels: string[]; height?: number; unit?: string; highlightLast?: boolean; format?: (n: number) => string }) {
  const { c } = useTheme();
  const { w, onLayout } = useWidth();
  const max = Math.max(1, ...values);
  const plotH = height - 40;
  const slot = w / Math.max(1, values.length);
  const barW = Math.min(30, slot * 0.56);
  return (
    <View onLayout={onLayout} style={{ height }} accessible accessibilityLabel={values.map((v, i) => `${labels[i]}: ${format(v)} ${unit}`).join(', ')}>
      {w > 0 ? (
        <Svg width={w} height={height}>
          <Line x1={0} x2={w} y1={plotH + 16} y2={plotH + 16} stroke={c.rule} strokeWidth={1} />
          {values.map((v, i) => {
            const h = v > 0 ? Math.max(3, (v / max) * plotH) : 0;
            const x = slot * i + (slot - barW) / 2;
            const isHi = highlightLast && i === values.length - 1;
            return (
              <G key={i}>
                {v > 0 ? <Rect x={x} y={plotH + 16 - h} width={barW} height={h} rx={5} fill={isHi ? c.accent : c.alt} /> : <Rect x={x} y={plotH + 13} width={barW} height={3} rx={1.5} fill={c.raised} />}
                {v > 0 && (isHi || values.length <= 8) ? (
                  <SvgText x={x + barW / 2} y={plotH + 10 - h} fontSize={10.5} fontFamily={font.uiMedium} fill={isHi ? c.ink : c.muted} textAnchor="middle">
                    {format(v)}
                  </SvgText>
                ) : null}
                <SvgText x={x + barW / 2} y={height - 6} fontSize={11} fontFamily={font.uiMedium} fill={c.muted} textAnchor="middle">
                  {labels[i]}
                </SvgText>
              </G>
            );
          })}
        </Svg>
      ) : null}
    </View>
  );
}

/** Line chart for a single metric over time; optional faint raw points under a trend line. */
export function TrendLine({ points, trend, height = 160, format = (n: number) => String(n), invert = false, xLabels }: { points: number[]; trend?: number[]; height?: number; format?: (n: number) => string; invert?: boolean; xLabels?: [string, string] }) {
  const { c } = useTheme();
  const { w, onLayout } = useWidth();
  const all = [...points, ...(trend ?? [])].filter((n) => Number.isFinite(n));
  if (all.length === 0) return <View style={{ height }} />;
  const min = Math.min(...all);
  const max = Math.max(...all);
  const pad = (max - min) * 0.15 || 1;
  const lo = min - pad;
  const hi = max + pad;
  const plotH = height - 28;
  const left = 4;
  const right = 44;
  const xFor = (i: number, n: number) => left + (n <= 1 ? (w - left - right) / 2 : (i / (n - 1)) * (w - left - right));
  const yFor = (v: number) => {
    const t = (v - lo) / (hi - lo);
    return 8 + (invert ? t : 1 - t) * (plotH - 8);
  };
  const series = trend ?? points;
  const d = series.map((v, i) => `${i === 0 ? 'M' : 'L'}${xFor(i, series.length).toFixed(1)},${yFor(v).toFixed(1)}`).join(' ');
  const last = series[series.length - 1];
  return (
    <View onLayout={onLayout} style={{ height }} accessible accessibilityLabel={`Tendencia: de ${format(series[0])} a ${format(last)}`}>
      {w > 0 ? (
        <Svg width={w} height={height}>
          {[0.25, 0.75].map((t) => (
            <Line key={t} x1={left} x2={w - right} y1={8 + t * (plotH - 8)} y2={8 + t * (plotH - 8)} stroke={c.rule} strokeWidth={1} strokeDasharray="2 4" />
          ))}
          {trend
            ? points.map((v, i) => <Circle key={i} cx={xFor(i, points.length)} cy={yFor(v)} r={2.5} fill={c.muted} opacity={0.6} />)
            : null}
          <Path d={d} stroke={c.accent} strokeWidth={2.5} fill="none" strokeLinejoin="round" strokeLinecap="round" />
          <Circle cx={xFor(series.length - 1, series.length)} cy={yFor(last)} r={4.5} fill={c.accent} />
          <SvgText x={w - right + 8} y={yFor(last) + 4} fontSize={12} fontFamily={font.uiSemi} fill={c.ink}>
            {format(last)}
          </SvgText>
          {xLabels ? (
            <>
              <SvgText x={left} y={height - 6} fontSize={11} fontFamily={font.uiMedium} fill={c.muted}>
                {xLabels[0]}
              </SvgText>
              <SvgText x={w - right} y={height - 6} fontSize={11} fontFamily={font.uiMedium} fill={c.muted} textAnchor="end">
                {xLabels[1]}
              </SvgText>
            </>
          ) : null}
        </Svg>
      ) : null}
    </View>
  );
}

/** Pace per split: horizontal bars, faster = longer, the best split in the accent. */
export function SplitBars({ splits, formatPace }: { splits: { index: number; distanceM: number; paceSecPerKm: number }[]; formatPace: (s: number) => string }) {
  const { c } = useTheme();
  if (!splits.length) return null;
  const paces = splits.map((s) => s.paceSecPerKm);
  const fastest = Math.min(...paces);
  const slowest = Math.max(...paces);
  return (
    <View style={{ gap: 8 }}>
      {splits.map((s) => {
        const t = slowest === fastest ? 1 : 0.35 + 0.65 * ((slowest - s.paceSecPerKm) / (slowest - fastest));
        const best = s.paceSecPerKm === fastest && splits.length > 1;
        return (
          <View key={s.index} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }} accessible accessibilityLabel={`Kilómetro ${s.index}: ${formatPace(s.paceSecPerKm)} por kilómetro`}>
            <T v="label" tone="muted" style={{ width: 34 }} tabular>
              {s.distanceM < 999 ? `${(s.distanceM / 1000).toFixed(1).replace('.', ',')}` : s.index}
            </T>
            <View style={{ flex: 1, height: 20, justifyContent: 'center' }}>
              <View style={{ width: `${t * 100}%`, height: 20, borderRadius: 6, backgroundColor: best ? c.accent : c.alt }} />
            </View>
            <T v="label" style={{ width: 48, textAlign: 'right' }} tabular>
              {formatPace(s.paceSecPerKm)}
            </T>
          </View>
        );
      })}
    </View>
  );
}

/** Progress ring for timers only (not as decoration). */
export function Ring({ size, stroke = 10, ratio, color, track }: { size: number; stroke?: number; ratio: number; color: string; track: string }) {
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const off = circ * (1 - Math.max(0, Math.min(1, ratio)));
  return (
    <Svg width={size} height={size} style={{ transform: [{ rotate: '-90deg' }] }}>
      <Circle cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={stroke} fill="none" />
      <Circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={stroke} fill="none" strokeDasharray={`${circ} ${circ}`} strokeDashoffset={off} strokeLinecap="round" />
    </Svg>
  );
}
