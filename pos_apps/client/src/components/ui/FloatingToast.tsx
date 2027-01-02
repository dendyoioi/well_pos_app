import React, { useEffect, useRef } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

export interface FloatingToastData {
  message: string;
  type?: 'success' | 'error' | 'info';
}

export interface FloatingToastProps {
  toast: FloatingToastData | string | null | undefined;
  onClose: () => void;
  durationMs?: number;
  defaultType?: 'success' | 'error' | 'info';
}

const STYLE_MAP: Record<'success' | 'error' | 'info', string> = {
  success: 'bg-emerald-950/95 text-emerald-50 border-emerald-700/80',
  error: 'bg-rose-950/95 text-rose-50 border-rose-700/80',
  info: 'bg-slate-900/95 text-white border-slate-700',
};

/**
 * Komponen Toast Notifikasi Floating Standar Well POS
 * - Posisi aman di tengah atas layar (tidak menutupi bottom cart bar / tombol aksi utama)
 * - Auto-dismiss terpusat via useEffect + clearTimeout
 * - Tombol close manual (X) ramah sentuhan mobile
 * - Otomatis menghapus emoji status duplikat di awal teks
 */
export const FloatingToast: React.FC<FloatingToastProps> = ({
  toast,
  onClose,
  durationMs = 3500,
  defaultType = 'success',
}) => {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => {
      onCloseRef.current();
    }, durationMs);
    return () => clearTimeout(timer);
  }, [toast, durationMs]);

  if (!toast) return null;

  const rawMessage = typeof toast === 'string' ? toast : toast.message;
  if (!rawMessage) return null;

  const type: 'success' | 'error' | 'info' =
    typeof toast === 'string' ? defaultType : toast.type || defaultType;

  // Hindari ikon + emoji status ganda di awal pesan
  const cleanMessage = rawMessage.replace(/^(?:✅|⚠️|❌|ℹ️)\s*/u, '');

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed top-4 left-1/2 -translate-x-1/2 z-[9999] w-max max-w-[calc(100vw-1.5rem)] px-4 py-2.5 rounded-2xl shadow-2xl border backdrop-blur-md flex items-center gap-2.5 text-xs font-bold animate-fadeIn transition-all ${STYLE_MAP[type]}`}
    >
      {type === 'success' ? (
        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
      ) : type === 'error' ? (
        <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
      ) : (
        <Info className="w-4 h-4 text-blue-400 shrink-0" />
      )}
      <span className="leading-snug break-words min-w-0">{cleanMessage}</span>
      <button
        type="button"
        onClick={onClose}
        aria-label="Tutup notifikasi"
        className="ml-0.5 p-1.5 -mr-1 min-w-[32px] min-h-[32px] flex items-center justify-center rounded-xl text-current/75 hover:text-current hover:bg-white/15 active:scale-95 transition-all cursor-pointer shrink-0"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
};
