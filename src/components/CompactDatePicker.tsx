import { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { formatMonthLabel, shiftMonthKey } from '../utils/ledger';

interface CompactDatePickerProps {
  id?: string;
  value: string; // YYYY-MM-DD
  disabled?: boolean;
  onChange: (nextDate: string) => void;
}

const WEEKDAYS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

function formatShortButtonDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(y, m - 1, d));
}

function buildCalendarCells(monthKey: string): (string | null)[] {
  const [yStr, mStr] = monthKey.split('-');
  const year = Number(yStr);
  const monthIdx = Number(mStr) - 1;
  const firstDay = new Date(year, monthIdx, 1);
  // Ubah minggu mulai dari Senin (0 = Sen, ..., 6 = Min)
  const startOffset = (firstDay.getDay() + 6) % 7;
  const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();

  const cells: (string | null)[] = Array(startOffset).fill(null);
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push(`${yStr}-${mStr}-${String(d).padStart(2, '0')}`);
  }
  return cells;
}

export function CompactDatePicker({
  id,
  value,
  disabled = false,
  onChange,
}: CompactDatePickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [viewMonth, setViewMonth] = useState<string>(() => value.slice(0, 7));
  const containerRef = useRef<HTMLDivElement>(null);

  const cells = useMemo(() => buildCalendarCells(viewMonth), [viewMonth]);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    window.addEventListener('keydown', handleEsc, true);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      window.removeEventListener('keydown', handleEsc, true);
    };
  }, [isOpen]);

  const handleToggle = () => {
    if (disabled) return;
    if (!isOpen) {
      setViewMonth(value.slice(0, 7));
    }
    setIsOpen((prev) => !prev);
  };

  const handleSelectDay = (iso: string) => {
    onChange(iso);
    setIsOpen(false);
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        id={id}
        type="button"
        disabled={disabled}
        onClick={handleToggle}
        aria-expanded={isOpen}
        className="w-full px-3 min-h-[40px] rounded-xl border border-[#DCE5E3] bg-[#F6FAF9] text-[16px] sm:text-sm font-medium text-[#142323] inline-flex items-center justify-between gap-2 tabular-nums hover:border-[#008C8D] disabled:opacity-60"
      >
        <span className="truncate">{formatShortButtonDate(value)}</span>
        <CalendarDays className="w-4 h-4 text-[#008C8D] shrink-0" aria-hidden="true" />
      </button>

      {isOpen && (
        <div
          role="dialog"
          aria-label="Pilih tanggal"
          className="absolute left-0 right-0 sm:right-auto sm:w-72 bottom-full mb-1.5 z-50 bg-white rounded-2xl border border-[#DCE5E3] shadow-[0_12px_32px_rgba(12,34,32,0.16)] p-3"
        >
          <div className="flex items-center justify-between mb-2">
            <button
              type="button"
              onClick={() => setViewMonth((m) => shiftMonthKey(m, -1))}
              className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[#142323] hover:bg-[#F1F6F5]"
              aria-label="Bulan sebelumnya"
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            </button>
            <span className="text-xs font-semibold text-[#142323]">
              {formatMonthLabel(viewMonth)}
            </span>
            <button
              type="button"
              onClick={() => setViewMonth((m) => shiftMonthKey(m, 1))}
              className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[#142323] hover:bg-[#F1F6F5]"
              aria-label="Bulan berikutnya"
            >
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-0.5 text-center mb-1">
            {WEEKDAYS.map((wd) => (
              <span key={wd} className="text-[10px] font-semibold text-[#4B5D5C] py-0.5">
                {wd}
              </span>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-0.5">
            {cells.map((iso, idx) => {
              if (!iso) {
                return <span key={`empty-${idx}`} aria-hidden="true" />;
              }
              const dayNum = Number(iso.slice(8, 10));
              const isSelected = iso === value;
              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => handleSelectDay(iso)}
                  aria-pressed={isSelected}
                  className={`h-8 w-full rounded-lg text-xs font-semibold tabular-nums transition-colors ${
                    isSelected
                      ? 'bg-[#008C8D] text-white'
                      : 'text-[#142323] hover:bg-[#F1F6F5] active:bg-[#008C8D]/20'
                  }`}
                >
                  {dayNum}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
