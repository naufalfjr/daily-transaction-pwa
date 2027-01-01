import { useEffect, useRef, useState } from 'react';
import { Copy, Trash2 } from 'lucide-react';

const ACTION_WIDTH = 136; // 2 tombol × 68px
const SWIPE_THRESHOLD = 24;
const OPEN_SNAP_THRESHOLD = 52;

interface SwipeableTxRowProps {
  id: string;
  isOpen: boolean;
  onOpen: (id: string) => void;
  onClose: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  rowClassName?: string;
  children: React.ReactNode;
}

export function SwipeableTxRow({
  id,
  isOpen,
  onOpen,
  onClose,
  onDuplicate,
  onDelete,
  rowClassName = '',
  children,
}: SwipeableTxRowProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const startRef = useRef<{
    x: number;
    y: number;
    baseOffset: number;
    lockedAxis: 'none' | 'h' | 'v';
    active: boolean;
    didSwipe: boolean;
  }>({
    x: 0,
    y: 0,
    baseOffset: 0,
    lockedAxis: 'none',
    active: false,
    didSwipe: false,
  });

  const [dragOffset, setDragOffset] = useState<number | null>(null);
  const effectiveOffset = dragOffset !== null ? dragOffset : isOpen ? -ACTION_WIDTH : 0;
  const showActions = Math.abs(effectiveOffset) > 2;

  // Tutup saat user tap di luar baris yang sedang terbuka
  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [isOpen, onClose]);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const touch = e.touches[0];
    if (!touch) return;
    startRef.current = {
      x: touch.clientX,
      y: touch.clientY,
      baseOffset: isOpen ? -ACTION_WIDTH : 0,
      lockedAxis: 'none',
      active: true,
      didSwipe: false,
    };
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const st = startRef.current;
    if (!st.active) return;
    const touch = e.touches[0];
    if (!touch) return;

    const dx = touch.clientX - st.x;
    const dy = touch.clientY - st.y;

    if (st.lockedAxis === 'none') {
      if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) {
        st.lockedAxis = 'v';
        return;
      }
      // Hanya tangkap swipe horizontal melewati ambang >24px
      if (Math.abs(dx) > SWIPE_THRESHOLD && Math.abs(dx) > Math.abs(dy) * 1.2) {
        st.lockedAxis = 'h';
        st.didSwipe = true;
      } else {
        return;
      }
    }

    if (st.lockedAxis === 'h') {
      // Hanya izinkan geser ke kiri (atau kembali ke 0 saat sudah terbuka)
      const next = Math.max(-ACTION_WIDTH, Math.min(0, st.baseOffset + dx));
      setDragOffset(next);
    }
  };

  const handleTouchEnd = () => {
    const st = startRef.current;
    if (!st.active) return;
    st.active = false;

    if (st.lockedAxis === 'h' && dragOffset !== null) {
      if (dragOffset <= -OPEN_SNAP_THRESHOLD) {
        onOpen(id);
      } else {
        onClose();
      }
    }
    setDragOffset(null);
  };

  const handleContentClickCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    if (startRef.current.didSwipe) {
      startRef.current.didSwipe = false;
      e.stopPropagation();
      e.preventDefault();
      return;
    }
    if (isOpen) {
      e.stopPropagation();
      e.preventDefault();
      onClose();
    }
  };

  return (
    <div
      ref={containerRef}
      className="relative overflow-hidden select-none"
      style={{ touchAction: 'pan-y' }}
    >
      {/* Tombol aksi di sisi kanan (tersembunyi penuh saat offsetX === 0 agar tidak ada color bleed) */}
      <div
        className={`absolute inset-y-0 right-0 flex items-stretch overflow-hidden ${
          showActions ? 'opacity-100 visible' : 'opacity-0 invisible pointer-events-none'
        }`}
        style={{ width: ACTION_WIDTH }}
        aria-hidden={!isOpen}
      >
        <button
          type="button"
          tabIndex={isOpen ? 0 : -1}
          onClick={() => {
            onClose();
            onDuplicate();
          }}
          className="w-[68px] bg-[#ECFDF3] text-[#005C47] flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold active:brightness-95"
          aria-label="Duplikat transaksi"
        >
          <Copy className="w-4 h-4" aria-hidden="true" />
          <span>Duplikat</span>
        </button>
        <button
          type="button"
          tabIndex={isOpen ? 0 : -1}
          onClick={() => {
            onClose();
            onDelete();
          }}
          className="w-[68px] bg-[#C45246] text-white flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold active:brightness-95"
          aria-label="Hapus transaksi"
        >
          <Trash2 className="w-4 h-4" aria-hidden="true" />
          <span>Hapus</span>
        </button>
      </div>

      {/* Konten baris utama yang bergeser */}
      <div
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
        onClickCapture={handleContentClickCapture}
        className={`relative z-10 ${rowClassName} ${
          dragOffset === null ? 'transition-transform duration-200 ease-out' : ''
        }`}
        style={{
          transform: `translateX(${effectiveOffset}px)`,
          touchAction: 'pan-y',
        }}
      >
        {children}
      </div>
    </div>
  );
}
