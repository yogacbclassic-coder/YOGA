import { useRef, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type {
  AutomationSettings,
  Contact,
  LeadStage,
  MessageTemplate,
} from '../types';
import { renderTemplatePreview } from '../utils/formatters';

interface TemplatesViewProps {
  templates: MessageTemplate[];
  contacts: Contact[];
  settings: AutomationSettings;
  onCreateTemplate: (payload: {
    name: string;
    stageTarget: LeadStage | 'Semua';
    body: string;
  }) => Promise<void>;
  onUpdateTemplate: (
    id: string,
    payload: { name: string; stageTarget: LeadStage | 'Semua'; body: string },
  ) => Promise<void>;
  onDeleteTemplate: (id: string) => Promise<void>;
}

const VARIABLES = [
  { token: '{nama}', label: 'Nama Prospek' },
  { token: '{perusahaan}', label: 'Perusahaan' },
  { token: '{produk}', label: 'Produk / Paket' },
  { token: '{nilai_deal}', label: 'Nilai Deal' },
  { token: '{sales}', label: 'Nama Sales' },
];

const STAGE_OPTIONS: Array<LeadStage | 'Semua'> = [
  'Semua',
  'Prospek Baru',
  'Penawaran',
  'Negosiasi',
  'Closing',
  'Tidak Aktif',
];

export function TemplatesView({
  templates,
  contacts,
  settings,
  onCreateTemplate,
  onUpdateTemplate,
  onDeleteTemplate,
}: TemplatesViewProps) {
  const [selectedId, setSelectedId] = useState<string>(templates[0]?.id ?? '');
  const [isCreating, setIsCreating] = useState(false);

  const activeTemplate =
    templates.find((t) => t.id === selectedId) ?? templates[0];

  const [name, setName] = useState(activeTemplate?.name ?? '');
  const [stageTarget, setStageTarget] = useState<LeadStage | 'Semua'>(
    activeTemplate?.stageTarget ?? 'Semua',
  );
  const [body, setBody] = useState(activeTemplate?.body ?? '');
  const [previewContactId, setPreviewContactId] = useState(contacts[0]?.id ?? '');
  const [saving, setSaving] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const selectTemplate = (tpl: MessageTemplate) => {
    setIsCreating(false);
    setSelectedId(tpl.id);
    setName(tpl.name);
    setStageTarget(tpl.stageTarget);
    setBody(tpl.body);
  };

  const startNewTemplate = () => {
    setIsCreating(true);
    setName('Template Follow-Up Baru');
    setStageTarget('Prospek Baru');
    setBody(
      'Halo Kak {nama}, saya {sales}. Menindaklanjuti informasi {produk} untuk {perusahaan}, apakah ada hal yang bisa kami bantu?',
    );
  };

  const insertVariable = (token: string) => {
    const el = textareaRef.current;
    if (!el) {
      setBody((prev) => `${prev} ${token}`);
      return;
    }
    const start = el.selectionStart ?? body.length;
    const end = el.selectionEnd ?? body.length;
    const updated = `${body.slice(0, start)}${token}${body.slice(end)}`;
    setBody(updated);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + token.length, start + token.length);
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !body.trim()) return;
    setSaving(true);
    try {
      if (isCreating || !activeTemplate) {
        await onCreateTemplate({
          name: name.trim(),
          stageTarget,
          body: body.trim(),
        });
        setIsCreating(false);
      } else {
        await onUpdateTemplate(activeTemplate.id, {
          name: name.trim(),
          stageTarget,
          body: body.trim(),
        });
      }
    } finally {
      setSaving(false);
    }
  };

  const sampleContact =
    contacts.find((c) => c.id === previewContactId) ??
    contacts[0] ?? {
      name: 'Budi Santoso',
      company: 'PT Sinar Logistik',
      product: 'Paket Armada GPS',
      dealValue: 48500000,
      salesOwner: settings.defaultSalesName,
    };

  const renderedPreview = renderTemplatePreview(
    body,
    sampleContact,
    settings.defaultSalesName,
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left column: Template List & Editor */}
      <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">
            Template Pesan WhatsApp ({templates.length})
          </h2>
          <button
            type="button"
            onClick={startNewTemplate}
            className="h-9 px-3 text-xs font-medium bg-emerald-700 hover:bg-emerald-800 text-white rounded-md inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Buat Template</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 divide-y md:divide-y-0 md:divide-x divide-slate-200">
          <div className="md:col-span-5 divide-y divide-slate-200 max-h-[520px] overflow-y-auto">
            {templates.map((tpl) => {
              const active = !isCreating && activeTemplate?.id === tpl.id;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => selectTemplate(tpl)}
                  className={`w-full text-left p-3.5 transition-colors cursor-pointer ${
                    active ? 'bg-emerald-50/60' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="text-xs font-semibold text-slate-900 truncate">
                    {tpl.name}
                  </div>
                  <div className="mt-1 text-xs text-slate-500">
                    Target: {tpl.stageTarget}
                  </div>
                </button>
              );
            })}
          </div>

          <form onSubmit={handleSave} className="md:col-span-7 p-4 space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nama Template
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full h-9 px-3 text-sm border border-slate-200 rounded-md focus:outline-none focus:border-emerald-700"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Cocok Untuk Tahap Pipeline
              </label>
              <select
                value={stageTarget}
                onChange={(e) =>
                  setStageTarget(e.target.value as LeadStage | 'Semua')
                }
                className="w-full h-9 px-3 text-sm border border-slate-200 rounded-md bg-white focus:outline-none focus:border-emerald-700"
              >
                {STAGE_OPTIONS.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-medium text-slate-700">
                  Isi Pesan WhatsApp
                </label>
                <span className="text-xs text-slate-400 tabular-nums">
                  {body.length} karakter
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {VARIABLES.map((v) => (
                  <button
                    key={v.token}
                    type="button"
                    onClick={() => insertVariable(v.token)}
                    className="px-2 py-1 text-xs font-mono bg-slate-100 hover:bg-slate-200 text-slate-700 rounded transition-colors cursor-pointer"
                    title={v.label}
                  >
                    {v.token}
                  </button>
                ))}
              </div>
              <textarea
                ref={textareaRef}
                required
                rows={6}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                className="w-full p-3 text-sm border border-slate-200 rounded-md focus:outline-none focus:border-emerald-700 leading-relaxed"
              />
            </div>

            <div className="flex items-center justify-between pt-2">
              {!isCreating && activeTemplate && templates.length > 1 ? (
                <button
                  type="button"
                  onClick={() => void onDeleteTemplate(activeTemplate.id)}
                  className="h-9 px-3 text-xs font-medium text-red-700 hover:bg-red-50 rounded-md inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Hapus</span>
                </button>
              ) : (
                <span />
              )}

              <button
                type="submit"
                disabled={saving}
                className="h-9 px-4 text-xs font-medium bg-slate-900 hover:bg-slate-800 text-white rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                {saving
                  ? 'Menyimpan...'
                  : isCreating
                    ? 'Simpan Template Baru'
                    : 'Simpan Perubahan'}
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Right column: Live WhatsApp Preview */}
      <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-slate-900">
            Pratinjau Pesan Nyata
          </h3>
          {contacts.length > 0 && (
            <select
              aria-label="Pilih prospek untuk pratinjau"
              value={previewContactId}
              onChange={(e) => setPreviewContactId(e.target.value)}
              className="h-8 px-2 text-xs border border-slate-200 rounded bg-white text-slate-700 max-w-[180px]"
            >
              {contacts.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="p-5 bg-slate-100 min-h-[300px] flex flex-col justify-between">
          <div className="bg-emerald-50 border border-emerald-200/80 rounded-lg p-4 text-sm text-slate-900 leading-relaxed whitespace-pre-wrap">
            {renderedPreview}
            <div className="mt-2 text-right text-[11px] font-mono text-slate-400">
              Pratinjau · {sampleContact.name}
            </div>
          </div>

          <p className="mt-4 text-xs text-slate-500">
            Setiap variabel seperti <span className="font-mono">{'{nama}'}</span> dan{' '}
            <span className="font-mono">{'{nilai_deal}'}</span> otomatis diganti dengan data CRM masing-masing prospek saat pengiriman.
          </p>
        </div>
      </div>
    </div>
  );
}
