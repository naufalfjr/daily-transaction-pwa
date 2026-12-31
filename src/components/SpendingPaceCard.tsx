import { useId, useMemo, useRef, useState } from 'react';
import type { Transaction } from '../types/finance';
import {
  formatIDR,
  formatMonthLabel,
  getCurrentMonthKey,
  shiftMonthKey,
} from '../utils/ledger';

function formatCompact(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1_000_000) {
    return `${sign}${(abs / 1_000_000).toFixed(1).replace('.', ',')}jt`;
  }
  if (abs >= 1_000) {
    return `${sign}${Math.round(abs / 1_000)}rb`;
  }
  return `${sign}${abs}`;
}

function getDaysInMonth(monthKey: string): number {
  const [yStr, mStr] = monthKey.split('-');
  return new Date(Number(yStr), Number(mStr), 0).getDate();
}

function buildCumulative(
  transactions: Transaction[],
  monthKey: string,
  daysCount: number
): number[] {
  const daily = new Array<number>(daysCount).fill(0);
  for (const tx of transactions) {
    if (tx.type !== 'expense' || tx.category === 'Slh' || tx.category === 'Tab') continue;
    if (!tx.date.startsWith(`${monthKey}-`)) continue;
    const day = Number(tx.date.slice(8, 10));
    if (day >= 1 && day <= daysCount) {
      daily[day - 1] += Math.abs(tx.amount);
    }
  }
  const cum: number[] = [];
  let running = 0;
  for (let i = 0; i < daysCount; i++) {
    running += daily[i];
    cum.push(running);
  }
  return cum;
}

const CHART_W = 320;
const CHART_H = 136;
const PAD_LEFT = 8;
const PAD_RIGHT = 8;
const PAD_TOP = 12;
const PAD_BOTTOM = 20;

interface SpendingPaceCardProps {
  transactions: Transaction[];
  focusMonth: string;
  focusLabel: string;
}

export function SpendingPaceCard({
  transactions,
  focusMonth,
  focusLabel,
}: SpendingPaceCardProps) {
  const gradientId = useId();
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [scrubDay, setScrubDay] = useState<number | null>(null);

  const prevMonth = useMemo(() => shiftMonthKey(focusMonth, -1), [focusMonth]);
  const prevFullLabel = useMemo(() => formatMonthLabel(prevMonth), [prevMonth]);
  const focusFullLabel = useMemo(() => formatMonthLabel(focusMonth), [focusMonth]);

  const pace = useMemo(() => {
    const daysInFocus = getDaysInMonth(focusMonth);
    const daysInPrev = getDaysInMonth(prevMonth);
    const totalDays = Math.max(daysInFocus, daysInPrev);
    const currentKey = getCurrentMonthKey();
    const isCurrentMonth = focusMonth === currentKey;
    const isFutureMonth = focusMonth > currentKey;

    const todayDate = new Date().getDate();
    const activeEndDay = isCurrentMonth
      ? Math.max(1, Math.min(todayDate, daysInFocus))
      : isFutureMonth
        ? 0
        : daysInFocus;

    const fullFocus = buildCumulative(transactions, focusMonth, daysInFocus);
    const focusCum = fullFocus.slice(0, activeEndDay);
    const prevCum = buildCumulative(transactions, prevMonth, daysInPrev);

    const hasFocusData = focusCum.length > 0 && focusCum[focusCum.length - 1] > 0;
    const hasPrevData = prevCum.length > 0 && prevCum[prevCum.length - 1] > 0;

    const maxVal = Math.max(
      1,
      ...focusCum,
      ...prevCum
    );

    return {
      daysInFocus,
      daysInPrev,
      totalDays,
      activeEndDay,
      isCurrentMonth,
      focusCum,
      prevCum,
      hasFocusData,
      hasPrevData,
      maxVal,
    };
  }, [transactions, focusMonth, prevMonth]);

  const plotW = CHART_W - PAD_LEFT - PAD_RIGHT;
  const plotH = CHART_H - PAD_TOP - PAD_BOTTOM;
  const baseY = PAD_TOP + plotH;

  const xForDay = (day: number) => {
    if (pace.totalDays <= 1) return PAD_LEFT;
    return PAD_LEFT + ((day - 1) / (pace.totalDays - 1)) * plotW;
  };

  const yForValue = (val: number) => {
    const ratio = Math.min(1, Math.max(0, val / pace.maxVal));
    return baseY - ratio * plotH;
  };

  const prevPath = useMemo(() => {
    if (pace.prevCum.length === 0) return '';
    return pace.prevCum
      .map((val, idx) => `${idx === 0 ? 'M' : 'L'} ${xForDay(idx + 1).toFixed(1)} ${yForValue(val).toFixed(1)}`)
      .join(' ');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pace.prevCum, pace.totalDays, pace.maxVal]);

  const focusPath = useMemo(() => {
    if (pace.focusCum.length === 0) return '';
    return pace.focusCum
      .map((val, idx) => `${idx === 0 ? 'M' : 'L'} ${xForDay(idx + 1).toFixed(1)} ${yForValue(val).toFixed(1)}`)
      .join(' ');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pace.focusCum, pace.totalDays, pace.maxVal]);

  const focusAreaPath = useMemo(() => {
    if (pace.focusCum.length === 0) return '';
    const lastX = xForDay(pace.focusCum.length).toFixed(1);
    const firstX = xForDay(1).toFixed(1);
    return `${focusPath} L ${lastX} ${baseY.toFixed(1)} L ${firstX} ${baseY.toFixed(1)} Z`;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusPath, pace.focusCum.length, pace.totalDays]);

  const displayDay =
    scrubDay !== null
      ? scrubDay
      : pace.activeEndDay > 0
        ? pace.activeEndDay
        : 1;

  const focusAtDay =
    pace.focusCum.length > 0
      ? pace.focusCum[Math.min(displayDay, pace.focusCum.length) - 1]
      : 0;
  const prevAtDay =
    pace.prevCum.length > 0
      ? pace.prevCum[Math.min(displayDay, pace.prevCum.length) - 1]
      : 0;
  const diff = focusAtDay - prevAtDay;
  const pctDiff =
    prevAtDay > 0 ? Math.round((Math.abs(diff) / prevAtDay) * 100) : null;

  const updateScrubFromPointer = (clientX: number) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0) return;
    const relX = ((clientX - rect.left) / rect.width) * CHART_W;
    const clampedX = Math.max(PAD_LEFT, Math.min(PAD_LEFT + plotW, relX));
    const ratio = (clampedX - PAD_LEFT) / plotW;
    const day = Math.round(ratio * (pace.totalDays - 1)) + 1;
    setScrubDay(Math.max(1, Math.min(pace.totalDays, day)));
  };

  const endFocusX = pace.focusCum.length > 0 ? xForDay(pace.focusCum.length) : 0;
  const endFocusY =
    pace.focusCum.length > 0
      ? yForValue(pace.focusCum[pace.focusCum.length - 1])
      : baseY;

  const scrubX = scrubDay !== null ? xForDay(scrubDay) : null;
  const showScrubFocusDot =
    scrubDay !== null && scrubDay <= pace.focusCum.length && pace.focusCum.length > 0;
  const showScrubPrevDot =
    scrubDay !== null && pace.hasPrevData && scrubDay <= pace.prevCum.length;

  return (
    <section
      aria-label={`Laju pengeluaran ${focusLabel}`}
      className="bg-[var(--surface-card)] rounded-[24px] border border-[rgba(17,24,39,0.06)] shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_-12px_rgba(15,23,42,0.06)] p-4 space-y-3"
    >
      {/* Header & Ringkasan Perbandingan */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-sm font-bold text-[var(--ink-primary)] truncate">
            Laju Pengeluaran
          </h2>
          <p className="text-[11px] text-[var(--ink-muted)] leading-snug tabular-nums">
            {scrubDay !== null
              ? `Kumulatif s.d. Tgl ${scrubDay} · vs ${prevFullLabel}`
              : pace.isCurrentMonth
                ? `Kumulatif s.d. Tgl ${pace.activeEndDay} · vs ${prevFullLabel}`
                : `Kumulatif bulan penuh · vs ${prevFullLabel}`}
          </p>
        </div>

        {!pace.hasPrevData ? (
          <span className="px-2.5 py-1 rounded-full bg-[#F4F7F6] text-[10px] font-semibold text-[#4B5D5C] whitespace-nowrap shrink-0">
            Data bln lalu kosong
          </span>
        ) : diff < 0 ? (
          <span className="px-2.5 py-1 rounded-full bg-[#ECFDF3] text-[10px] font-semibold text-[#005C47] whitespace-nowrap shrink-0 tabular-nums">
            Hemat {formatCompact(Math.abs(diff))}
            {pctDiff !== null ? ` (${pctDiff}%)` : ''}
          </span>
        ) : diff > 0 ? (
          <span className="px-2.5 py-1 rounded-full bg-[#FCEFEB] text-[10px] font-semibold text-[#A63B30] whitespace-nowrap shrink-0 tabular-nums">
            +{formatCompact(diff)}
            {pctDiff !== null ? ` (${pctDiff}%)` : ''}
          </span>
        ) : (
          <span className="px-2.5 py-1 rounded-full bg-[#F4F7F6] text-[10px] font-semibold text-[#4B5D5C] whitespace-nowrap shrink-0">
            Sama dgn bln lalu
          </span>
        )}
      </div>

      {/* Tooltip / Strip Nominal Kumulatif Aktif (Grouped Inset) */}
      <div className="grid grid-cols-2 gap-2 tabular-nums">
        <div className="rounded-2xl bg-[#F4F7F6] px-3 py-2 min-w-0">
          <p className="inline-flex items-center gap-1.5 text-[10px] font-semibold text-[#142323] truncate">
            <span className="w-2 h-2 rounded-full bg-[#005C47] shrink-0" aria-hidden="true" />
            <span className="truncate">{focusFullLabel}</span>
          </p>
          <p className="mt-0.5 text-[10px] text-[#4B5D5C] truncate">
            Kumulatif s.d. Tgl {Math.min(displayDay, pace.activeEndDay || pace.daysInFocus)}
          </p>
          <p className="mt-0.5 text-xs font-bold text-[#142323] truncate">
            {formatIDR(focusAtDay)}
          </p>
        </div>

        <div className="rounded-2xl bg-[#F4F7F6] px-3 py-2 min-w-0 text-right">
          <p className="inline-flex items-center justify-end gap-1.5 text-[10px] font-semibold text-[#4B5D5C] truncate">
            <span className="truncate">{prevFullLabel}</span>
            <span
              className="w-2.5 border-t-2 border-dashed border-[#94A3B8] shrink-0"
              aria-hidden="true"
            />
          </p>
          <p className="mt-0.5 text-[10px] text-[#4B5D5C] truncate">
            Kumulatif s.d. Tgl {Math.min(displayDay, pace.daysInPrev)}
          </p>
          <p className="mt-0.5 text-xs font-bold text-[#4B5D5C] truncate">
            {pace.hasPrevData ? formatIDR(prevAtDay) : '—'}
          </p>
        </div>
      </div>

      {/* Grafik Garis SVG Ringan & Interaktif */}
      <div className="relative">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${CHART_W} ${CHART_H}`}
          className="w-full h-auto block select-none cursor-crosshair"
          style={{ touchAction: 'pan-y' }}
          role="img"
          aria-label={`Grafik laju pengeluaran kumulatif ${focusFullLabel} dibandingkan ${prevFullLabel}`}
          onPointerDown={(e) => {
            updateScrubFromPointer(e.clientX);
          }}
          onPointerMove={(e) => {
            if (e.buttons === 1 || e.pointerType === 'touch') {
              updateScrubFromPointer(e.clientX);
            }
          }}
          onPointerUp={() => setScrubDay(null)}
          onPointerCancel={() => setScrubDay(null)}
          onPointerLeave={() => setScrubDay(null)}
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#005C47" stopOpacity="0.2" />
              <stop offset="100%" stopColor="#005C47" stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {/* Grid horizontal tipis */}
          {[0, 0.5, 1].map((level) => {
            const y = PAD_TOP + plotH * level;
            return (
              <line
                key={level}
                x1={PAD_LEFT}
                y1={y}
                x2={CHART_W - PAD_RIGHT}
                y2={y}
                stroke="#E6ECEA"
                strokeWidth="1"
              />
            );
          })}

          {/* Area gradient bulan fokus */}
          {focusAreaPath && <path d={focusAreaPath} fill={`url(#${gradientId})`} />}

          {/* Garis bulan sebelumnya (abu-abu putus-putus) */}
          {pace.hasPrevData && prevPath && (
            <path
              d={prevPath}
              fill="none"
              stroke="#94A3B8"
              strokeWidth="1.75"
              strokeDasharray="4 4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Garis bulan fokus (hijau mars solid) */}
          {focusPath && (
            <path
              d={focusPath}
              fill="none"
              stroke="#005C47"
              strokeWidth="2.25"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Garis vertikal scrub saat tap/geser */}
          {scrubX !== null && (
            <line
              x1={scrubX}
              y1={PAD_TOP}
              x2={scrubX}
              y2={baseY}
              stroke="#005C47"
              strokeOpacity="0.35"
              strokeWidth="1"
              strokeDasharray="2 2"
            />
          )}

          {/* Dot bulan sebelumnya saat scrub */}
          {showScrubPrevDot && scrubX !== null && (
            <circle
              cx={scrubX}
              cy={yForValue(pace.prevCum[scrubDay! - 1])}
              r="3.5"
              fill="#FFFFFF"
              stroke="#64748B"
              strokeWidth="1.75"
            />
          )}

          {/* Dot bulan fokus saat scrub */}
          {showScrubFocusDot && scrubX !== null && (
            <circle
              cx={scrubX}
              cy={yForValue(pace.focusCum[scrubDay! - 1])}
              r="4"
              fill="#005C47"
              stroke="#FFFFFF"
              strokeWidth="2"
            />
          )}

          {/* Titik penanda akhir garis focusMonth */}
          {scrubDay === null && pace.focusCum.length > 0 && (
            <circle
              cx={endFocusX}
              cy={endFocusY}
              r="4"
              fill="#005C47"
              stroke="#FFFFFF"
              strokeWidth="2"
            />
          )}

          {/* Label sumbu X ringkas */}
          {[1, 10, 20, pace.totalDays].map((d) => (
            <text
              key={d}
              x={xForDay(d)}
              y={CHART_H - 4}
              textAnchor={d === 1 ? 'start' : d === pace.totalDays ? 'end' : 'middle'}
              fontSize="9.5"
              fill="#6B7E7B"
              fontWeight="600"
            >
              {d}
            </text>
          ))}
        </svg>

        {pace.hasPrevData && diff !== 0 && (
          <p className="mt-1 text-[10px] text-[#6B7E7B] text-center leading-snug tabular-nums">
            {diff < 0
              ? `Akumulasi s.d. Tgl ${displayDay}: lebih hemat ${formatIDR(Math.abs(diff))} dibanding ${prevFullLabel}`
              : `Akumulasi s.d. Tgl ${displayDay}: lebih cepat ${formatIDR(diff)} dibanding ${prevFullLabel}`}
            {' · tap grafik untuk cek tanggal'}
          </p>
        )}
      </div>
    </section>
  );
}
