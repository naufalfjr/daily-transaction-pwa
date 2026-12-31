import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { formatMonthLabel, shiftMonthKey } from '../utils/ledger';

interface CompactDatePickerProps {
  id?: string;
  value: string; // YYYY-MM-DD
  disabled?: boolean;
  onChange: (nextDate: string) => void;
}

const WEEKDAYS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

function formatDDMMYY(dateStr: string): string {
  const [y, m, d] = dateStr.split('-');
  if (!y || !m || !d) return 'dd/mm/yy';
  return `${d.padStart(2, '0')}/${m.padStart(2, '0')}/${y.slice(-2)}`;
}

function buildCalendarCells(monthKey: string): (string | null)[] {
  const [yStr, mStr] = monthKey.split('-');
  const year = Number(yStr);
  const monthIdx = Number(mStr) - 1;
  const firstDay = new Date(year, monthIdx, 1);
  // Minggu mulai dari Senin (0 = Sen, ..., 6 = Min)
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

  const cells = useMemo(() => buildCalendarCells(viewMonth), [viewMonth]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', handleEsc, true);
    return () => {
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
    <>
      <button
        id={id}
        type="button"
        disabled={disabled}
        onClick={handleToggle}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        className="w-full h-10 px-3.5 rounded-full border border-[#005C47]/15 bg-[#F7FAF9] text-[16px] sm:text-sm font-semibold text-[#142323] inline-flex items-center justify-between gap-2 whitespace-nowrap tabular-nums appearance-none hover:bg-white hover:border-[#005C47]/35 focus:outline-none focus:bg-white focus:border-[#005C47]/45 focus:ring-2 focus:ring-[#005C47]/15 transition-colors disabled:opacity-60"
      >
        <span className="whitespace-nowrap tabular-nums">{formatDDMMYY(value)}</span>
        <CalendarDays className="w-4 h-4 text-[#005C47] shrink-0" aria-hidden="true" />
      </button>

      {isOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-[#142323]/35 backdrop-blur-[1px]"
            role="dialog"
            aria-modal="true"
            aria-label="Pilih tanggal"
            onClick={() => setIsOpen(false)}
          >
            <div
              className="w-[min(340px,calc(100vw-2rem))] bg-white rounded-[24px] border border-[rgba(17,24,39,0.06)] shadow-[0_20px_50px_-12px_rgba(15,23,42,0.22)] p-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between mb-3">
                <button
                  type="button"
                  onClick={() => setViewMonth((m) => shiftMonthKey(m, -1))}
                  className="w-9 h-9 rounded-full inline-flex items-center justify-center text-[#005C47] hover:bg-[#ECFDF3] active:scale-95 transition-transform"
                  aria-label="Bulan sebelumnya"
                >
                  <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                </button>
                <span className="text-sm font-bold text-[#142323]">
                  {formatMonthLabel(viewMonth)}
                </span>
                <button
                  type="button"
                  onClick={() => setViewMonth((m) => shiftMonthKey(m, 1))}
                  className="w-9 h-9 rounded-full inline-flex items-center justify-center text-[#005C47] hover:bg-[#ECFDF3] active:scale-95 transition-transform"
                  aria-label="Bulan berikutnya"
                >
                  <ChevronRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              <div className="grid grid-cols-7 gap-1.5 text-center mb-1.5">
                {WEEKDAYS.map((wd) => (
                  <span
                    key={wd}
                    className="text-[11px] font-semibold text-[#4B5D5C] py-1 whitespace-nowrap"
                  >
                    {wd}
                  </span>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1.5">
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
                      className={`h-9 w-full rounded-full text-xs font-semibold tabular-nums transition-colors ${
                        isSelected
                          ? 'bg-[#005C47] text-white'
                          : 'text-[#142323] hover:bg-[#F4F7F6] active:bg-[#ECFDF3]'
                      }`}
                    >
                      {dayNum}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
