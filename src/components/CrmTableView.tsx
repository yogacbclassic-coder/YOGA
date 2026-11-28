import { useMemo, useState } from 'react';
import {
  CheckSquare,
  Download,
  ExternalLink,
  Play,
  Search,
  Send,
  SlidersHorizontal,
  Square,
  Trash2,
} from 'lucide-react';
import type {
  AutomationSettings,
  Contact,
  FollowUpStatus,
  LeadStage,
  MessageTemplate,
} from '../types';
import {
  exportContactsToCsv,
  formatRelativeSchedule,
  formatRupiah,
  formatWhatsAppDisplay,
  renderTemplatePreview,
} from '../utils/formatters';

interface CrmTableViewProps {
  contacts: Contact[];
  templates: MessageTemplate[];
  settings: AutomationSettings;
  loading: boolean;
  onSelectContact: (contact: Contact) => void;
  onToggleAuto: (contact: Contact) => Promise<void>;
  onChangeStage: (contact: Contact, stage: LeadStage) => Promise<void>;
  onSendFollowUp: (contact: Contact) => Promise<void>;
  onBulkAction: (
    ids: string[],
    action: 'enable_auto' | 'disable_auto' | 'delete' | 'dispatch_now' | 'change_stage',
    stage?: LeadStage,
  ) => Promise<void>;
  onRunScheduler: () => Promise<void>;
  onOpenAddModal: () => void;
}

const STAGES: Array<LeadStage | 'Semua'> = [
  'Semua',
  'Prospek Baru',
  'Penawaran',
  'Negosiasi',
  'Closing',
  'Tidak Aktif',
];

function getStatusTextClass(status: FollowUpStatus): string {
  switch (status) {
    case 'Jatuh Tempo':
    case 'Siap Dikirim':
      return 'text-amber-700 font-medium';
    case 'Terkirim':
    case 'Terjadwal':
      return 'text-emerald-700 font-medium';
    case 'Gagal':
      return 'text-red-700 font-medium';
    default:
      return 'text-slate-500';
  }
}

export function CrmTableView({
  contacts,
  templates,
  settings,
  loading,
  onSelectContact,
  onToggleAuto,
  onChangeStage,
  onSendFollowUp,
  onBulkAction,
  onRunScheduler,
  onOpenAddModal,
}: CrmTableViewProps) {
  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState<LeadStage | 'Semua'>('Semua');
  const [dueOnly, setDueOnly] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [runningBatch, setRunningBatch] = useState(false);

  const filteredContacts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return contacts.filter((c) => {
      if (stageFilter !== 'Semua' && c.stage !== stageFilter) return false;
      if (
        dueOnly &&
        c.followUpStatus !== 'Jatuh Tempo' &&
        c.followUpStatus !== 'Siap Dikirim'
      ) {
        return false;
      }
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.whatsapp.includes(q) ||
        c.company.toLowerCase().includes(q) ||
        c.product.toLowerCase().includes(q)
      );
    });
  }, [contacts, search, stageFilter, dueOnly]);

  const metrics = useMemo(() => {
    const total = contacts.length;
    const dueCount = contacts.filter(
      (c) => c.followUpStatus === 'Jatuh Tempo' || c.followUpStatus === 'Siap Dikirim',
    ).length;
    const autoActive = contacts.filter((c) => c.autoFollowUp).length;
    const pipelineValue = contacts
      .filter((c) => c.stage !== 'Tidak Aktif')
      .reduce((sum, c) => sum + (c.dealValue || 0), 0);
    return { total, dueCount, autoActive, pipelineValue };
  }, [contacts]);

  const allFilteredSelected =
    filteredContacts.length > 0 &&
    filteredContacts.every((c) => selectedIds.includes(c.id));

  const toggleSelectAll = () => {
    if (allFilteredSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredContacts.map((c) => c.id));
    }
  };

  const toggleOne = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const getContactWaUrl = (contact: Contact) => {
    const tpl =
      templates.find((t) => t.id === contact.templateId) ??
      templates.find((t) => t.stageTarget === contact.stage) ??
      templates[0];
    const body =
      tpl?.body ??
      'Halo Kak {nama}, menindaklanjuti kebutuhan {produk} untuk {perusahaan}.';
    const msg = renderTemplatePreview(body, contact, settings.defaultSalesName);
    return `https://wa.me/${contact.whatsapp}?text=${encodeURIComponent(msg)}`;
  };

  const handleBulk = async (
    action: 'enable_auto' | 'disable_auto' | 'delete' | 'dispatch_now',
  ) => {
    if (!selectedIds.length) return;
    setRunningBatch(true);
    try {
      await onBulkAction(selectedIds, action);
      setSelectedIds([]);
    } finally {
      setRunningBatch(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI Strip: Flat surface with hairline dividers */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-lg divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Total Prospek CRM</div>
          <div className="mt-1.5 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {metrics.total}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {metrics.autoActive} kontak aktif follow-up otomatis
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Jatuh Tempo Hari Ini</div>
          <div className="mt-1.5 text-2xl font-semibold text-amber-700 font-mono tabular-nums">
            {metrics.dueCount}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Siap diproses ke WhatsApp
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Nilai Pipeline Aktif</div>
          <div className="mt-1.5 text-2xl font-semibold text-slate-900 font-mono tabular-nums truncate">
            {formatRupiah(metrics.pipelineValue)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Prospek Baru hingga Closing
          </div>
        </div>
        <div className="p-5 flex flex-col justify-between">
          <div>
            <div className="text-xs font-medium text-slate-500">Kanal Pengiriman</div>
            <div className="mt-1.5 text-base font-semibold text-emerald-800">
              {settings.activeGateway === 'wa_link'
                ? 'WhatsApp Web (wa.me)'
                : settings.activeGateway === 'fonnte'
                  ? 'Fonnte API Server'
                  : settings.activeGateway === 'meta_cloud'
                    ? 'Meta Cloud API'
                    : 'Webhook HTTPS'}
            </div>
          </div>
          <button
            type="button"
            onClick={() => void onRunScheduler()}
            className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 hover:text-emerald-900 transition-colors w-fit whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            <span>Jalankan Scheduler Sekarang</span>
          </button>
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="bg-white border border-slate-200 rounded-lg">
        <div className="p-4 border-b border-slate-200 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama, WA, perusahaan..."
                aria-label="Cari prospek CRM"
                className="w-full h-10 pl-9 pr-3 text-sm bg-slate-50 border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-emerald-700 focus:bg-white transition-colors"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md overflow-x-auto max-w-full">
              {STAGES.map((stage) => (
                <button
                  key={stage}
                  type="button"
                  onClick={() => setStageFilter(stage)}
                  className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    stageFilter === stage
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {stage}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setDueOnly((v) => !v)}
              className={`h-10 px-3 text-xs font-medium rounded-md border inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                dueOnly
                  ? 'bg-amber-50 border-amber-300 text-amber-800'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Jatuh Tempo Saja</span>
            </button>

            <button
              type="button"
              onClick={() => exportContactsToCsv(filteredContacts)}
              className="h-10 px-3.5 text-xs font-medium rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Ekspor CSV</span>
            </button>
          </div>
        </div>

        {/* Contextual Bulk Action Bar */}
        {selectedIds.length > 0 && (
          <div className="px-4 py-2.5 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="font-medium tabular-nums">
              {selectedIds.length} prospek dipilih
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={runningBatch}
                onClick={() => void handleBulk('dispatch_now')}
                className="px-3 py-1.5 rounded bg-emerald-700 hover:bg-emerald-600 text-white font-medium whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                Proses Follow-Up Sekarang
              </button>
              <button
                type="button"
                disabled={runningBatch}
                onClick={() => void handleBulk('enable_auto')}
                className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-100 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                Aktifkan Auto WA
              </button>
              <button
                type="button"
                disabled={runningBatch}
                onClick={() => void handleBulk('disable_auto')}
                className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-100 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                Nonaktifkan Auto WA
              </button>
              <button
                type="button"
                disabled={runningBatch}
                onClick={() => void handleBulk('delete')}
                className="px-3 py-1.5 rounded bg-red-700 hover:bg-red-600 text-white inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Hapus</span>
              </button>
            </div>
          </div>
        )}

        {/* High-Density Data Grid */}
        {loading ? (
          <div className="divide-y divide-slate-200">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-12 px-4 flex items-center gap-4">
                <div className="w-4 h-4 bg-slate-200 rounded animate-pulse" />
                <div className="h-3.5 w-44 bg-slate-200 rounded animate-pulse" />
                <div className="h-3.5 w-32 bg-slate-100 rounded animate-pulse" />
                <div className="h-3.5 w-24 bg-slate-100 rounded animate-pulse ml-auto" />
              </div>
            ))}
          </div>
        ) : filteredContacts.length === 0 ? (
          <div className="py-16 px-6 text-center">
            <p className="text-sm font-medium text-slate-900">
              Belum ada data prospek CRM yang cocok
            </p>
            <p className="mt-1 text-xs text-slate-500 max-w-md mx-auto">
              Tambahkan prospek baru atau impor langsung dari file CSV / spreadsheet untuk mulai menjadwalkan follow-up WhatsApp otomatis.
            </p>
            <button
              type="button"
              onClick={onOpenAddModal}
              className="mt-4 min-h-[44px] px-4 text-xs font-medium bg-emerald-700 hover:bg-emerald-800 text-white rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Tambah Prospek Pertama
            </button>
          </div>
        ) : (
          <>
            {/* Android Mobile Touch Card List (< 768px) */}
            <div className="md:hidden divide-y divide-slate-200">
              {filteredContacts.map((contact) => {
                const isBusy = busyId === contact.id;
                const waHref = getContactWaUrl(contact);

                return (
                  <div key={contact.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => onSelectContact(contact)}
                        className="text-left flex-1 min-w-0 min-h-[44px] cursor-pointer"
                      >
                        <div className="text-sm font-semibold text-slate-900 truncate">
                          {contact.name}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-500 truncate">
                          {contact.company || 'Perorangan'}
                          {contact.product ? ` · ${contact.product}` : ''}
                        </div>
                      </button>
                      <div className="text-right shrink-0">
                        <div className="text-xs font-mono font-semibold tabular-nums text-slate-900">
                          {formatRupiah(contact.dealValue)}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500">
                          {contact.stage}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono tabular-nums text-slate-700">
                        {formatWhatsAppDisplay(contact.whatsapp)}
                      </span>
                      <span className={getStatusTextClass(contact.followUpStatus)}>
                        {contact.followUpStatus} ·{' '}
                        {contact.autoFollowUp
                          ? formatRelativeSchedule(contact.nextFollowUpAt)
                          : 'Dijeda'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <div className="flex items-center gap-2">
                        {settings.activeGateway === 'wa_link' ? (
                          <a
                            href={waHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => {
                              setBusyId(contact.id);
                              void onSendFollowUp(contact).finally(() =>
                                setBusyId(null),
                              );
                            }}
                            className="min-h-[44px] px-4 text-xs font-medium bg-emerald-700 active:bg-emerald-800 text-white rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>Kirim WA</span>
                          </a>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setBusyId(contact.id);
                              void onSendFollowUp(contact).finally(() =>
                                setBusyId(null),
                              );
                            }}
                            className="min-h-[44px] px-4 text-xs font-medium bg-emerald-700 active:bg-emerald-800 text-white rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>{isBusy ? 'Mengirim...' : 'Kirim WA'}</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => onSelectContact(contact)}
                          className="min-h-[44px] px-3.5 text-xs font-medium border border-slate-200 bg-white text-slate-700 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Detail
                        </button>
                      </div>

                      <button
                        type="button"
                        role="switch"
                        aria-checked={contact.autoFollowUp}
                        aria-label={`Auto WA ${contact.name}`}
                        onClick={() => void onToggleAuto(contact)}
                        className="min-h-[44px] px-2 inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer"
                      >
                        <span>Auto</span>
                        <span
                          className={`relative inline-flex h-5 w-9 shrink-0 rounded-full border-2 border-transparent transition-colors duration-150 ${
                            contact.autoFollowUp ? 'bg-emerald-700' : 'bg-slate-300'
                          }`}
                        >
                          <span
                            className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition duration-150 ${
                              contact.autoFollowUp ? 'translate-x-4' : 'translate-x-0'
                            }`}
                          />
                        </span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop High-Density Data Grid (>= 768px) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-2.5 pl-4 pr-2 w-10">
                    <button
                      type="button"
                      onClick={toggleSelectAll}
                      aria-label="Pilih semua prospek"
                      className="text-slate-500 hover:text-slate-800 flex items-center cursor-pointer"
                    >
                      {allFilteredSelected ? (
                        <CheckSquare className="w-4 h-4 text-emerald-700" />
                      ) : (
                        <Square className="w-4 h-4" />
                      )}
                    </button>
                  </th>
                  <th className="py-2.5 px-3">Prospek & Perusahaan</th>
                  <th className="py-2.5 px-3">No. WhatsApp</th>
                  <th className="py-2.5 px-3">Tahap</th>
                  <th className="py-2.5 px-3 text-right">Nilai Deal</th>
                  <th className="py-2.5 px-3">Jadwal & Status</th>
                  <th className="py-2.5 px-3 text-center">Auto WA</th>
                  <th className="py-2.5 pl-3 pr-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filteredContacts.map((contact) => {
                  const isSelected = selectedIds.includes(contact.id);
                  const isBusy = busyId === contact.id;
                  const waHref = getContactWaUrl(contact);

                  return (
                    <tr
                      key={contact.id}
                      className={`hover:bg-slate-50/80 transition-colors ${
                        isSelected ? 'bg-emerald-50/40' : ''
                      }`}
                    >
                      <td className="py-2.5 pl-4 pr-2 align-middle">
                        <button
                          type="button"
                          onClick={() => toggleOne(contact.id)}
                          aria-label={`Pilih ${contact.name}`}
                          className="text-slate-400 hover:text-slate-700 flex items-center cursor-pointer"
                        >
                          {isSelected ? (
                            <CheckSquare className="w-4 h-4 text-emerald-700" />
                          ) : (
                            <Square className="w-4 h-4" />
                          )}
                        </button>
                      </td>
                      <td className="py-2.5 px-3 align-middle">
                        <button
                          type="button"
                          onClick={() => onSelectContact(contact)}
                          className="text-left group cursor-pointer"
                        >
                          <div className="font-medium text-slate-900 group-hover:text-emerald-800 transition-colors">
                            {contact.name}
                          </div>
                          <div className="text-xs text-slate-500">
                            {contact.company || 'Perorangan'}
                            {contact.product ? ` · ${contact.product}` : ''}
                          </div>
                        </button>
                      </td>
                      <td className="py-2.5 px-3 align-middle font-mono text-xs tabular-nums text-slate-700 whitespace-nowrap">
                        {formatWhatsAppDisplay(contact.whatsapp)}
                      </td>
                      <td className="py-2.5 px-3 align-middle">
                        <select
                          aria-label={`Ubah tahap ${contact.name}`}
                          value={contact.stage}
                          onChange={(e) =>
                            void onChangeStage(contact, e.target.value as LeadStage)
                          }
                          className="h-8 px-2 text-xs bg-white border border-slate-200 rounded text-slate-800 focus:outline-none focus:border-emerald-700 cursor-pointer"
                        >
                          {STAGES.filter((s) => s !== 'Semua').map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2.5 px-3 align-middle text-right font-mono text-xs tabular-nums text-slate-900 whitespace-nowrap">
                        {formatRupiah(contact.dealValue)}
                      </td>
                      <td className="py-2.5 px-3 align-middle">
                        <div className={`text-xs ${getStatusTextClass(contact.followUpStatus)}`}>
                          {contact.followUpStatus} · Langkah #{contact.followUpStep}
                        </div>
                        <div className="text-xs text-slate-500 tabular-nums">
                          {contact.autoFollowUp
                            ? formatRelativeSchedule(contact.nextFollowUpAt)
                            : 'Jadwal otomatis dijeda'}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 align-middle text-center">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={contact.autoFollowUp}
                          aria-label={`Toggle follow-up otomatis ${contact.name}`}
                          onClick={() => void onToggleAuto(contact)}
                          className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-emerald-700 ${
                            contact.autoFollowUp ? 'bg-emerald-700' : 'bg-slate-300'
                          }`}
                        >
                          <span
                            className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition duration-150 ${
                              contact.autoFollowUp ? 'translate-x-4' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </td>
                      <td className="py-2.5 pl-3 pr-4 align-middle text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {settings.activeGateway === 'wa_link' ? (
                            <a
                              href={waHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() => {
                                setBusyId(contact.id);
                                void onSendFollowUp(contact).finally(() =>
                                  setBusyId(null),
                                );
                              }}
                              className="h-8 px-2.5 text-xs font-medium bg-emerald-700 hover:bg-emerald-800 text-white rounded inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0"
                            >
                              <ExternalLink className="w-3 h-3" />
                              <span>Kirim WA</span>
                            </a>
                          ) : (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                setBusyId(contact.id);
                                void onSendFollowUp(contact).finally(() =>
                                  setBusyId(null),
                                );
                              }}
                              className="h-8 px-2.5 text-xs font-medium bg-emerald-700 hover:bg-emerald-800 text-white rounded inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                            >
                              <Send className="w-3 h-3" />
                              <span>{isBusy ? 'Mengirim...' : 'Kirim WA'}</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onSelectContact(contact)}
                            className="h-8 px-2.5 text-xs font-medium border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            Detail
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </>
        )}
      </div>
    </div>
  );
}
