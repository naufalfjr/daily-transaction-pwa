import { CalendarDays, LineChart, PieChart, Plus } from 'lucide-react';

export type ActiveTab = 'daily' | 'insight' | 'recap';

interface BottomNavProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  onOpenAdd: () => void;
}

export function BottomNav({ activeTab, onSelectTab, onOpenAdd }: BottomNavProps) {
  return (
    <nav
      aria-label="Navigasi utama"
      className="fixed left-3 right-3 mx-auto max-w-[380px] bottom-[max(1.25rem,env(safe-area-inset-bottom))] z-40 rounded-full bg-white/95 backdrop-blur-xl ring-1 ring-[#005C47]/15 shadow-[0_12px_32px_rgba(12,34,32,0.16)] px-2.5 py-2 flex items-center justify-between gap-1"
    >
      <button
        type="button"
        onClick={() => onSelectTab('insight')}
        aria-current={activeTab === 'insight' ? 'page' : undefined}
        className={`flex items-center justify-center gap-1 min-h-[42px] px-3 rounded-full text-[11px] font-semibold whitespace-nowrap transition-colors ${
          activeTab === 'insight'
            ? 'bg-[#008C8D]/12 text-[#008C8D]'
            : 'text-[#4B5D5C] hover:text-[#142323]'
        }`}
      >
        <LineChart className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>Insight</span>
      </button>

      <button
        type="button"
        onClick={() => onSelectTab('daily')}
        aria-current={activeTab === 'daily' ? 'page' : undefined}
        className={`flex items-center justify-center gap-1 min-h-[42px] px-3 rounded-full text-[11px] font-semibold whitespace-nowrap transition-colors ${
          activeTab === 'daily'
            ? 'bg-[#008C8D]/12 text-[#008C8D]'
            : 'text-[#4B5D5C] hover:text-[#142323]'
        }`}
      >
        <CalendarDays className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>Harian</span>
      </button>

      <button
        type="button"
        onClick={onOpenAdd}
        aria-label="Tambah transaksi baru"
        className="w-12 h-12 rounded-full bg-[#008C8D] text-white ring-4 ring-white inline-flex items-center justify-center shrink-0 hover:brightness-95 active:scale-95 transition-transform"
      >
        <Plus className="w-6 h-6 stroke-[2.5]" aria-hidden="true" />
      </button>

      <button
        type="button"
        onClick={() => onSelectTab('recap')}
        aria-current={activeTab === 'recap' ? 'page' : undefined}
        className={`flex items-center justify-center gap-1 min-h-[42px] px-3 rounded-full text-[11px] font-semibold whitespace-nowrap transition-colors ${
          activeTab === 'recap'
            ? 'bg-[#008C8D]/12 text-[#008C8D]'
            : 'text-[#4B5D5C] hover:text-[#142323]'
        }`}
      >
        <PieChart className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>Rekap</span>
      </button>
    </nav>
  );
}
