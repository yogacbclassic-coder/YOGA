import { useState } from 'react';
import { Play, Plus, Trash2 } from 'lucide-react';
import type {
  AutomationRule,
  AutomationSettings,
  LeadStage,
  MessageTemplate,
} from '../types';
import { formatDateTime } from '../utils/formatters';

interface AutomationRulesViewProps {
  rules: AutomationRule[];
  templates: MessageTemplate[];
  settings: AutomationSettings;
  onUpdateSettings: (patch: Partial<AutomationSettings>) => Promise<void>;
  onCreateRule: (payload: Omit<AutomationRule, 'id'>) => Promise<void>;
  onToggleRule: (rule: AutomationRule) => Promise<void>;
  onDeleteRule: (id: string) => Promise<void>;
  onRunScheduler: () => Promise<void>;
}

const STAGES: LeadStage[] = ['Prospek Baru', 'Penawaran', 'Negosiasi'];

export function AutomationRulesView({
  rules,
  templates,
  settings,
  onUpdateSettings,
  onCreateRule,
  onToggleRule,
  onDeleteRule,
  onRunScheduler,
}: AutomationRulesViewProps) {
  const [name, setName] = useState('');
  const [stage, setStage] = useState<LeadStage>('Prospek Baru');
  const [delayDays, setDelayDays] = useState(1);
  const [delayHours, setDelayHours] = useState(0);
  const [templateId, setTemplateId] = useState(templates[0]?.id ?? '');
  const [maxAttempts, setMaxAttempts] = useState(3);
  const [submitting, setSubmitting] = useState(false);

  const handleAddRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !templateId) return;
    setSubmitting(true);
    try {
      await onCreateRule({
        name: name.trim(),
        stage,
        delayDays,
        delayHours,
        templateId,
        enabled: true,
        maxAttempts,
      });
      setName('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Scheduler Master Control */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-3">
            <h2 className="text-base font-semibold text-slate-900">
              Mesin Penjadwal Follow-Up Otomatis
            </h2>
            <span
              className={`text-xs font-medium ${
                settings.schedulerEnabled ? 'text-emerald-700' : 'text-slate-500'
              }`}
            >
              {settings.schedulerEnabled ? 'Aktif (Cek tiap 30 detik)' : 'Dijeda'}
            </span>
          </div>
          <p className="text-xs text-slate-500 tabular-nums">
            Pemeriksaan terakhir: {formatDateTime(settings.lastSchedulerRunAt)} · Sales Default: {settings.defaultSalesName}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.respectWorkingHours}
              onChange={(e) =>
                void onUpdateSettings({ respectWorkingHours: e.target.checked })
              }
              className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-700"
            />
            <span>Batasi jam kirim ({settings.preferredSendHourStart}:00 - {settings.preferredSendHourEnd}:00)</span>
          </label>

          <button
            type="button"
            onClick={() =>
              void onUpdateSettings({ schedulerEnabled: !settings.schedulerEnabled })
            }
            className={`h-9 px-3.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              settings.schedulerEnabled
                ? 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                : 'border-emerald-700 bg-emerald-700 text-white hover:bg-emerald-800'
            }`}
          >
            {settings.schedulerEnabled ? 'Jeda Scheduler' : 'Aktifkan Scheduler'}
          </button>

          <button
            type="button"
            onClick={() => void onRunScheduler()}
            className="h-9 px-3.5 text-xs font-medium bg-slate-900 hover:bg-slate-800 text-white rounded-md inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            <span>Jalankan Sekarang</span>
          </button>
        </div>
      </div>

      {/* Rules List + Add Rule Form */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900">
              Daftar Aturan Follow-Up Per Tahap ({rules.length})
            </h3>
          </div>
          {rules.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              Belum ada aturan otomatis. Buat aturan baru di panel samping.
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {rules.map((rule) => {
                const tpl = templates.find((t) => t.id === rule.templateId);
                return (
                  <div
                    key={rule.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="text-sm font-semibold text-slate-900">
                        {rule.name}
                      </div>
                      <div className="text-xs text-slate-500">
                        Tahap: <span className="text-slate-800 font-medium">{rule.stage}</span>
                        {' · '}
                        Jeda:{' '}
                        <span className="font-mono tabular-nums text-slate-800">
                          {rule.delayDays} hari {rule.delayHours} jam
                        </span>
                        {' · '}
                        Maks <span className="font-mono tabular-nums">{rule.maxAttempts}x</span>
                        {' · '}
                        Template: {tpl?.name ?? 'Default'}
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={rule.enabled}
                        onClick={() => void onToggleRule(rule)}
                        className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                          rule.enabled ? 'bg-emerald-700' : 'bg-slate-300'
                        }`}
                      >
                        <span
                          className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition ${
                            rule.enabled ? 'translate-x-4' : 'translate-x-0'
                          }`}
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeleteRule(rule.id)}
                        aria-label={`Hapus aturan ${rule.name}`}
                        className="p-1.5 text-slate-400 hover:text-red-700 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <form
          onSubmit={handleAddRule}
          className="lg:col-span-4 bg-white border border-slate-200 rounded-lg p-5 space-y-4"
        >
          <h3 className="text-sm font-semibold text-slate-900">
            Tambah Aturan Otomatis
          </h3>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Nama Aturan
            </label>
            <input
              type="text"
              required
              placeholder="Contoh: Follow-Up Penawaran H+2"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full h-9 px-3 text-sm border border-slate-200 rounded-md focus:outline-none focus:border-emerald-700"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Berlaku Pada Tahap
            </label>
            <select
              value={stage}
              onChange={(e) => setStage(e.target.value as LeadStage)}
              className="w-full h-9 px-3 text-sm border border-slate-200 rounded-md bg-white focus:outline-none focus:border-emerald-700"
            >
              {STAGES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Jeda (Hari)
              </label>
              <input
                type="number"
                min={0}
                max={90}
                value={delayDays}
                onChange={(e) => setDelayDays(Number(e.target.value))}
                className="w-full h-9 px-3 text-sm font-mono tabular-nums border border-slate-200 rounded-md focus:outline-none focus:border-emerald-700"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Jeda (Jam)
              </label>
              <input
                type="number"
                min={0}
                max={23}
                value={delayHours}
                onChange={(e) => setDelayHours(Number(e.target.value))}
                className="w-full h-9 px-3 text-sm font-mono tabular-nums border border-slate-200 rounded-md focus:outline-none focus:border-emerald-700"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Template Pesan
            </label>
            <select
              value={templateId}
              onChange={(e) => setTemplateId(e.target.value)}
              className="w-full h-9 px-3 text-sm border border-slate-200 rounded-md bg-white focus:outline-none focus:border-emerald-700"
            >
              {templates.map((tpl) => (
                <option key={tpl.id} value={tpl.id}>
                  {tpl.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Maksimal Percobaan Follow-Up
            </label>
            <input
              type="number"
              min={1}
              max={10}
              value={maxAttempts}
              onChange={(e) => setMaxAttempts(Number(e.target.value))}
              className="w-full h-9 px-3 text-sm font-mono tabular-nums border border-slate-200 rounded-md focus:outline-none focus:border-emerald-700"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full h-10 text-xs font-medium bg-emerald-700 hover:bg-emerald-800 text-white rounded-md inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            <span>{submitting ? 'Menyimpan...' : 'Simpan Aturan'}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
