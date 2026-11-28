import { useMemo, useState } from 'react';
import { Check, ExternalLink, Play, Send } from 'lucide-react';
import type {
  AutomationSettings,
  Contact,
  FollowUpLog,
  MessageTemplate,
} from '../types';
import {
  formatDateTime,
  formatRelativeSchedule,
  formatWhatsAppDisplay,
  renderTemplatePreview,
} from '../utils/formatters';

interface FollowUpQueueViewProps {
  contacts: Contact[];
  logs: FollowUpLog[];
  templates: MessageTemplate[];
  settings: AutomationSettings;
  onRunScheduler: () => Promise<void>;
  onConfirmWaQueue: (logId: string) => Promise<void>;
  onSendFollowUp: (contact: Contact) => Promise<void>;
  onSelectContact: (contact: Contact) => void;
}

export function FollowUpQueueView({
  contacts,
  logs,
  templates,
  settings,
  onRunScheduler,
  onConfirmWaQueue,
  onSendFollowUp,
  onSelectContact,
}: FollowUpQueueViewProps) {
  const [running, setRunning] = useState(false);

  const readyQueueLogs = useMemo(
    () => logs.filter((l) => l.status === 'Siap Dikirim'),
    [logs],
  );

  const dueContacts = useMemo(() => {
    const nowMs = Date.now();
    return contacts
      .filter((c) => {
        if (!c.autoFollowUp || c.stage === 'Closing' || c.stage === 'Tidak Aktif') {
          return false;
        }
        if (c.followUpStatus === 'Siap Dikirim') return false;
        if (c.followUpStatus === 'Jatuh Tempo') return true;
        return c.nextFollowUpAt ? new Date(c.nextFollowUpAt).getTime() <= nowMs : false;
      })
      .sort(
        (a, b) =>
          new Date(a.nextFollowUpAt || 0).getTime() -
          new Date(b.nextFollowUpAt || 0).getTime(),
      );
  }, [contacts]);

  const upcomingContacts = useMemo(() => {
    const nowMs = Date.now();
    return contacts
      .filter(
        (c) =>
          c.autoFollowUp &&
          c.stage !== 'Closing' &&
          c.stage !== 'Tidak Aktif' &&
          c.followUpStatus === 'Terjadwal' &&
          c.nextFollowUpAt &&
          new Date(c.nextFollowUpAt).getTime() > nowMs,
      )
      .sort(
        (a, b) =>
          new Date(a.nextFollowUpAt || 0).getTime() -
          new Date(b.nextFollowUpAt || 0).getTime(),
      );
  }, [contacts]);

  const handleRun = async () => {
    setRunning(true);
    try {
      await onRunScheduler();
    } finally {
      setRunning(false);
    }
  };

  const getPreview = (contact: Contact) => {
    const tpl =
      templates.find((t) => t.id === contact.templateId) ??
      templates.find((t) => t.stageTarget === contact.stage) ??
      templates[0];
    return renderTemplatePreview(
      tpl?.body ?? 'Halo Kak {nama}, menindaklanjuti kebutuhan {produk}.',
      contact,
      settings.defaultSalesName,
    );
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Antrian Follow-Up WhatsApp Otomatis
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            {readyQueueLogs.length} pesan siap dikirim · {dueContacts.length} prospek jatuh tempo · {upcomingContacts.length} terjadwal mendatang
          </p>
        </div>
        <button
          type="button"
          disabled={running}
          onClick={() => void handleRun()}
          className="h-10 px-4 text-xs font-medium bg-emerald-700 hover:bg-emerald-800 text-white rounded-md inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
        >
          <Play className="w-3.5 h-3.5" />
          <span>
            {running ? 'Memproses Jadwal...' : 'Proses Semua Yang Jatuh Tempo'}
          </span>
        </button>
      </div>

      {/* Section 1: Siap Dikirim (Auto-generated WA links waiting 1-click confirmation) */}
      <div className="bg-white border border-slate-200 rounded-lg">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">
            01. Siap Dikirim ke WhatsApp ({readyQueueLogs.length})
          </h3>
          <span className="text-xs text-slate-500">
            Pesan sudah dipersonalisasi otomatis oleh scheduler
          </span>
        </div>

        {readyQueueLogs.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            Tidak ada antrian tertunda saat ini. Klik &ldquo;Proses Semua Yang Jatuh Tempo&rdquo; jika ada prospek yang sudah waktunya dihubungi.
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {readyQueueLogs.map((item) => (
              <div
                key={item.id}
                className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-1 max-w-3xl">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="font-semibold text-sm text-slate-900">
                      {item.contactName}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {formatWhatsAppDisplay(item.whatsapp)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{item.templateName}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{formatDateTime(item.createdAt)}</span>
                  </div>
                  <p className="text-xs text-slate-700 leading-relaxed bg-slate-50 border border-slate-200 rounded p-3">
                    {item.message}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <a
                    href={item.waUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => void onConfirmWaQueue(item.id)}
                    className="h-9 px-3.5 text-xs font-medium bg-emerald-700 hover:bg-emerald-800 text-white rounded-md inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Buka WhatsApp &amp; Tandai Terkirim</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => void onConfirmWaQueue(item.id)}
                    className="h-9 px-3 text-xs font-medium border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 rounded-md inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Sudah Terkirim</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Section 2: Jatuh Tempo Sekarang */}
      <div className="bg-white border border-slate-200 rounded-lg">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">
            02. Prospek Jatuh Tempo Follow-Up ({dueContacts.length})
          </h3>
          <span className="text-xs text-slate-500">
            Akan diproses otomatis setiap siklus scheduler
          </span>
        </div>

        {dueContacts.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            Semua prospek jatuh tempo sudah diproses.
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {dueContacts.map((contact) => {
              const previewMsg = getPreview(contact);
              const waHref = `https://wa.me/${contact.whatsapp}?text=${encodeURIComponent(previewMsg)}`;
              return (
                <div
                  key={contact.id}
                  className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1 max-w-3xl">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <button
                        type="button"
                        onClick={() => onSelectContact(contact)}
                        className="font-semibold text-sm text-slate-900 hover:text-emerald-800 cursor-pointer"
                      >
                        {contact.name}
                      </button>
                      <span aria-hidden="true">·</span>
                      <span>{contact.company || 'Perorangan'}</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-amber-700 font-medium">
                        {formatRelativeSchedule(contact.nextFollowUpAt)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>Tahap {contact.stage}</span>
                    </div>
                    <p className="text-xs text-slate-600 line-clamp-2">{previewMsg}</p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {settings.activeGateway === 'wa_link' ? (
                      <a
                        href={waHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => void onSendFollowUp(contact)}
                        className="h-9 px-3.5 text-xs font-medium bg-emerald-700 hover:bg-emerald-800 text-white rounded-md inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Kirim Sekarang</span>
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void onSendFollowUp(contact)}
                        className="h-9 px-3.5 text-xs font-medium bg-emerald-700 hover:bg-emerald-800 text-white rounded-md inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Kirim via Gateway</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Section 3: Jadwal Mendatang */}
      <div className="bg-white border border-slate-200 rounded-lg">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">
            03. Jadwal Terdekat Berikutnya ({upcomingContacts.length})
          </h3>
        </div>
        {upcomingContacts.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            Belum ada jadwal mendatang yang aktif.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-500 font-medium">
                  <th className="py-2.5 px-4">Prospek</th>
                  <th className="py-2.5 px-4">Tahap</th>
                  <th className="py-2.5 px-4">Waktu Kirim Terjadwal</th>
                  <th className="py-2.5 px-4 text-right">Hitung Mundur</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {upcomingContacts.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4 font-medium text-slate-900">
                      <button
                        type="button"
                        onClick={() => onSelectContact(c)}
                        className="hover:text-emerald-800 cursor-pointer"
                      >
                        {c.name}
                      </button>{' '}
                      <span className="text-slate-400 font-normal">
                        · {c.company || 'Perorangan'}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-slate-700">{c.stage}</td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-slate-700">
                      {formatDateTime(c.nextFollowUpAt)}
                    </td>
                    <td className="py-2.5 px-4 text-right text-emerald-700 font-medium tabular-nums">
                      {formatRelativeSchedule(c.nextFollowUpAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
