import { useMemo, useState } from 'react';
import { Check, ExternalLink } from 'lucide-react';
import type { FollowUpLog } from '../types';
import { formatDateTime, formatWhatsAppDisplay } from '../utils/formatters';

interface LogsViewProps {
  logs: FollowUpLog[];
  onConfirmWaQueue: (logId: string) => Promise<void>;
}

export function LogsView({ logs, onConfirmWaQueue }: LogsViewProps) {
  const [statusFilter, setStatusFilter] = useState<
    'Semua' | 'Terkirim' | 'Siap Dikirim' | 'Gagal'
  >('Semua');

  const filtered = useMemo(() => {
    if (statusFilter === 'Semua') return logs;
    return logs.filter((l) => l.status === statusFilter);
  }, [logs, statusFilter]);

  return (
    <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
      <div className="px-5 py-3.5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Riwayat Pengiriman Follow-Up ({filtered.length})
          </h2>
          <p className="text-xs text-slate-500">
            Catatan pesan WhatsApp otomatis maupun manual
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md w-fit">
          {(['Semua', 'Terkirim', 'Siap Dikirim', 'Gagal'] as const).map(
            (st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === st
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {st}
              </button>
            ),
          )}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="p-10 text-center text-xs text-slate-500">
          Belum ada riwayat pengiriman pada filter ini.
        </div>
      ) : (
        <div className="divide-y divide-slate-200">
          {filtered.map((log) => (
            <div
              key={log.id}
              className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
            >
              <div className="space-y-1 max-w-3xl">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span className="font-semibold text-sm text-slate-900">
                    {log.contactName}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {formatWhatsAppDisplay(log.whatsapp)}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{log.triggerType}</span>
                  <span aria-hidden="true">·</span>
                  <span
                    className={`font-medium ${
                      log.status === 'Terkirim'
                        ? 'text-emerald-700'
                        : log.status === 'Siap Dikirim'
                          ? 'text-amber-700'
                          : 'text-red-700'
                    }`}
                  >
                    {log.status}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{formatDateTime(log.createdAt)}</span>
                </div>
                <p className="text-xs text-slate-700 leading-relaxed">
                  {log.message}
                </p>
                {log.errorDetail && (
                  <p className="text-xs text-red-700">{log.errorDetail}</p>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {log.status === 'Siap Dikirim' && log.waUrl && (
                  <>
                    <a
                      href={log.waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => void onConfirmWaQueue(log.id)}
                      className="h-8 px-3 text-xs font-medium bg-emerald-700 hover:bg-emerald-800 text-white rounded inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>Kirim WA</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => void onConfirmWaQueue(log.id)}
                      className="h-8 px-2.5 text-xs font-medium border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 rounded inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Check className="w-3 h-3" />
                      <span>Tandai Terkirim</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
