import { useState } from 'react';
import { X } from 'lucide-react';
import type { LeadStage, MessageTemplate } from '../types';

interface AddContactModalProps {
  open: boolean;
  templates: MessageTemplate[];
  defaultSalesName: string;
  onClose: () => void;
  onCreate: (payload: {
    name: string;
    whatsapp: string;
    company: string;
    product: string;
    dealValue: number;
    stage: LeadStage;
    salesOwner: string;
    notes: string;
    autoFollowUp: boolean;
    templateId: string | null;
    nextFollowUpAt: string | null;
  }) => Promise<void>;
}

const STAGES: LeadStage[] = [
  'Prospek Baru',
  'Penawaran',
  'Negosiasi',
  'Closing',
  'Tidak Aktif',
];

export function AddContactModal({
  open,
  templates,
  defaultSalesName,
  onClose,
  onCreate,
}: AddContactModalProps) {
  const [name, setName] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [company, setCompany] = useState('');
  const [product, setProduct] = useState('');
  const [dealValue, setDealValue] = useState('');
  const [stage, setStage] = useState<LeadStage>('Prospek Baru');
  const [salesOwner, setSalesOwner] = useState(defaultSalesName);
  const [notes, setNotes] = useState('');
  const [autoFollowUp, setAutoFollowUp] = useState(true);
  const [templateId, setTemplateId] = useState('');
  const [dueOption, setDueOption] = useState<'rule' | 'now'>('now');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await onCreate({
        name: name.trim(),
        whatsapp: whatsapp.trim(),
        company: company.trim(),
        product: product.trim(),
        dealValue: Number(dealValue) || 0,
        stage,
        salesOwner: salesOwner.trim() || defaultSalesName,
        notes: notes.trim(),
        autoFollowUp,
        templateId: templateId || null,
        nextFollowUpAt: dueOption === 'now' ? new Date().toISOString() : null,
      });
      setName('');
      setWhatsapp('');
      setCompany('');
      setProduct('');
      setDealValue('');
      setNotes('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menambah prospek.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/40">
      <div className="w-full max-w-lg bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">
            Tambah Prospek CRM Baru
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal"
            className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="p-3 text-xs text-red-800 bg-red-50 border border-red-200 rounded">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nama Lengkap *
              </label>
              <input
                type="text"
                required
                placeholder="Contoh: Dian Permata"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full h-9 px-3 text-sm border border-slate-200 rounded-md focus:outline-none focus:border-emerald-700"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nomor WhatsApp *
              </label>
              <input
                type="text"
                required
                placeholder="081234567890"
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                className="w-full h-9 px-3 text-sm font-mono border border-slate-200 rounded-md focus:outline-none focus:border-emerald-700"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Perusahaan / Usaha
              </label>
              <input
                type="text"
                placeholder="PT Maju Bersama"
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                className="w-full h-9 px-3 text-sm border border-slate-200 rounded-md focus:outline-none focus:border-emerald-700"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Produk / Paket Diminati
              </label>
              <input
                type="text"
                placeholder="Paket Pro Tahunan"
                value={product}
                onChange={(e) => setProduct(e.target.value)}
                className="w-full h-9 px-3 text-sm border border-slate-200 rounded-md focus:outline-none focus:border-emerald-700"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Estimasi Nilai Deal (Rp)
              </label>
              <input
                type="number"
                min={0}
                placeholder="15000000"
                value={dealValue}
                onChange={(e) => setDealValue(e.target.value)}
                className="w-full h-9 px-3 text-sm font-mono tabular-nums border border-slate-200 rounded-md focus:outline-none focus:border-emerald-700"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Tahap Awal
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

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Jadwal Follow-Up Pertama
              </label>
              <select
                value={dueOption}
                onChange={(e) => setDueOption(e.target.value as 'rule' | 'now')}
                className="w-full h-9 px-3 text-sm border border-slate-200 rounded-md bg-white focus:outline-none focus:border-emerald-700"
              >
                <option value="now">Jatuh tempo sekarang (siap kirim)</option>
                <option value="rule">Ikuti jeda aturan otomatis (H+1/H+3)</option>
              </select>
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
                <option value="">Otomatis sesuai tahap</option>
                {templates.map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>
                    {tpl.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Catatan Tambahan
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Kebutuhan khusus atau sumber prospek..."
              className="w-full p-2.5 text-sm border border-slate-200 rounded-md focus:outline-none focus:border-emerald-700"
            />
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={autoFollowUp}
              onChange={(e) => setAutoFollowUp(e.target.checked)}
              className="rounded border-slate-300 text-emerald-700"
            />
            <span>Aktifkan follow-up WhatsApp otomatis untuk prospek ini</span>
          </label>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-4 text-xs font-medium border border-slate-200 bg-white text-slate-700 rounded-md cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-9 px-4 text-xs font-medium bg-emerald-700 hover:bg-emerald-800 text-white rounded-md cursor-pointer disabled:opacity-50"
            >
              {saving ? 'Menyimpan...' : 'Simpan Prospek'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
