import { useState } from 'react';
import { Check, Copy, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export function PWAInstallButton({ compact = false }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copied, setCopied] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failures in restricted frames
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        className={
          compact
            ? 'h-10 w-full px-3 text-xs font-medium bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 rounded-md inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer'
            : 'h-9 px-3 text-xs font-medium border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 rounded-md inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer'
        }
      >
        <Smartphone className="w-3.5 h-3.5 shrink-0" />
        <span>Pasang di Android</span>
      </button>

      {showGuide && (
        <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-slate-950/50 p-0 md:p-4">
          <div className="w-full md:max-w-md bg-white rounded-t-2xl md:rounded-lg border border-slate-200 overflow-hidden">
            <div className="md:hidden w-10 h-1 bg-slate-300 rounded-full mx-auto mt-2.5" />
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">
                {isIOS ? 'Pasang di iPhone / iPad' : 'Pasang SapaCRM di Android'}
              </h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Tutup panduan instalasi"
                className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-sm text-slate-700">
              {isIOS ? (
                <ol className="space-y-2.5 list-decimal pl-5 text-xs leading-relaxed">
                  <li>Buka tautan aplikasi ini melalui browser Safari.</li>
                  <li>
                    Ketuk tombol <strong>Bagikan (Share)</strong> pada bilah
                    bawah Safari.
                  </li>
                  <li>
                    Pilih <strong>Tambahkan ke Layar Utama (Add to Home Screen)</strong>.
                  </li>
                </ol>
              ) : (
                <ol className="space-y-2.5 list-decimal pl-5 text-xs leading-relaxed">
                  <li>
                    Buka tautan SapaCRM di browser <strong>Google Chrome Android</strong> (bukan di dalam frame pratinjau).
                  </li>
                  <li>
                    Ketuk ikon menu <strong>⋮ (tiga titik)</strong> di pojok kanan atas Chrome.
                  </li>
                  <li>
                    Pilih <strong>Instal aplikasi</strong> atau{' '}
                    <strong>Tambahkan ke layar utama</strong> agar SapaCRM berjalan layar penuh layaknya aplikasi Android.
                  </li>
                </ol>
              )}

              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => void handleCopyLink()}
                  className="w-full min-h-[44px] px-4 text-xs font-medium border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 rounded-md inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  {copied ? (
                    <>
                      <Check className="w-4 h-4 text-emerald-700" />
                      <span>Tautan Aplikasi Disalin</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4" />
                      <span>Salin Tautan untuk Dibuka di HP Android</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex justify-end">
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="min-h-[44px] px-5 text-xs font-medium bg-slate-900 text-white rounded-md cursor-pointer"
              >
                Mengerti
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
