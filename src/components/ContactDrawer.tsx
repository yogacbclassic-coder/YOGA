import { useEffect, useState } from 'react';
import { ExternalLink, Phone, Send, Trash2, X } from 'lucide-react';
import type {
  AutomationSettings,
  Contact,
  FollowUpLog,
  LeadStage,
  MessageTemplate,
} from '../types';
import {
  formatDateTime,
  formatWhatsAppDisplay,
  renderTemplatePreview,
} from '../utils/formatters';

interface ContactDrawerProps {
  contact: Contact | null;
  templates: MessageTemplate[];
  logs: FollowUpLog[];
  settings: AutomationSettings;
  onClose: () => void;
  onSaveContact: (id: string, patch: Partial<Contact>) => Promise<void>;
  onDeleteContact: (id: string) => Promise<void>;
  onSendFollowUp: (contact: Contact, customMessage?: string) => Promise<void>;
}

const STAGES: LeadStage[] = [
  'Prospek Baru',
  'Penawaran',
  'Negosiasi',
  'Closing',
  'Tidak Aktif',
];

function toDatetimeLocalValue(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours(),
  )}:${pad(d.getMinutes())}`;
}

export function ContactDrawer({
  contact,
  templates,
  logs,
  settings,
  onClose,
  onSaveContact,
  onDeleteContact,
  onSendFollowUp,
}: ContactDrawerProps) {
  const [name, setName] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [company, setCompany] = useState('');
  const [product, setProduct] = useState('');
  const [dealValue, setDealValue] = useState(0);
  const [stage, setStage] = useState<LeadStage>('Prospek Baru');
  const [salesOwner, setSalesOwner] = useState('');
  const [notes, setNotes] = useState('');
  const [autoFollowUp, setAutoFollowUp] = useState(true);
  const [templateId, setTemplateId] = useState<string>('');
  const [nextFollowUpLocal, setNextFollowUpLocal] = useState('');
  const [customMessage, setCustomMessage] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!contact) return;
    setName(contact.name);
    setWhatsapp(contact.whatsapp);
    setCompany(contact.company);
    setProduct(contact.product);
    setDealValue(contact.dealValue);
    setStage(contact.stage);
    setSalesOwner(contact.salesOwner);
    setNotes(contact.notes);
    setAutoFollowUp(contact.autoFollowUp);
    setTemplateId(contact.templateId ?? '');
    setNextFollowUpLocal(toDatetimeLocalValue(contact.nextFollowUpAt));

    const tpl =
      templates.find((t) => t.id === contact.templateId) ??
      templates.find((t) => t.stageTarget === contact.stage) ??
      templates[0];
    setCustomMessage(
      renderTemplatePreview(
        tpl?.body ?? 'Halo Kak {nama}, menindaklanjuti {produk}.',
        contact,
        settings.defaultSalesName,
      ),
    );
  }, [contact, templates, settings.defaultSalesName]);

  if (!contact) return null;

  const contactLogs = logs.filter((l) => l.contactId === contact.id);
  const waHref = `https://wa.me/${contact.whatsapp}?text=${encodeURIComponent(
    customMessage,
  )}`;
  const telHref = `tel:+${contact.whatsapp}`;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSaveContact(contact.id, {
        name,
        whatsapp,
        company,
        product,
        dealValue,
        stage,
        salesOwner,
        notes,
        autoFollowUp,
        templateId: templateId || null,
        nextFollowUpAt: nextFollowUpLocal
          ? new Date(nextFollowUpLocal).toISOString()
          : null,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleTemplateSwitch = (newTplId: string) => {
    setTemplateId(newTplId);
    const tpl =
      templates.find((t) => t.id === newTplId) ??
      templates.find((t) => t.stageTarget === stage) ??
      templates[0];
    if (tpl) {
      setCustomMessage(
        renderTemplatePreview(
          tpl.body,
          { name, company, product, dealValue, salesOwner },
          settings.defaultSalesName,
        ),
      );
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-stretch justify-end bg-slate-950/40">
      <div className="w-full md:max-w-xl bg-white max-h-[92vh] md:max-h-full md:h-full rounded-t-2xl md:rounded-none border-t md:border-t-0 md:border-l border-slate-200 flex flex-col overflow-hidden">
        <div className="md:hidden w-10 h-1 bg-slate-300 rounded-full mx-auto mt-2.5 shrink-0" />
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {contact.name}
            </h2>
            <p className="text-xs text-slate-500 font-mono tabular-nums">
              {formatWhatsAppDisplay(contact.whatsapp)} · Langkah #{contact.followUpStep}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panel detail"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center text-slate-400 hover:text-slate-700 rounded cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Quick WhatsApp Composer */}
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-900">
                Pesan Follow-Up WhatsApp
              </span>
              <span className="text-xs text-slate-500">
                Status: {contact.followUpStatus}
              </span>
            </div>
            <textarea
              rows={4}
              value={customMessage}
              onChange={(e) => setCustomMessage(e.target.value)}
              className="w-full p-2.5 text-xs bg-white border border-slate-200 rounded-md leading-relaxed focus:outline-none focus:border-emerald-700"
            />
            <div className="flex flex-wrap items-center gap-2">
              {settings.activeGateway === 'wa_link' ? (
                <a
                  href={waHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => void onSendFollowUp(contact, customMessage)}
                  className="min-h-[44px] md:min-h-[36px] px-4 text-xs font-medium bg-emerald-700 hover:bg-emerald-800 text-white rounded-md inline-flex items-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Kirim via WhatsApp</span>
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() => void onSendFollowUp(contact, customMessage)}
                  className="min-h-[44px] md:min-h-[36px] px-4 text-xs font-medium bg-emerald-700 hover:bg-emerald-800 text-white rounded-md inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Kirim Sekarang via Gateway</span>
                </button>
              )}
              <a
                href={telHref}
                className="min-h-[44px] md:min-h-[36px] px-3.5 text-xs font-medium border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 rounded-md inline-flex items-center gap-1.5"
              >
                <Phone className="w-3.5 h-3.5" />
                <span>Telepon</span>
              </a>
            </div>
          </div>

          {/* Edit Contact Form */}
          <form id="drawer-edit-form" onSubmit={handleSave} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nama Prospek
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full h-9 px-3 text-sm border border-slate-200 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nomor WhatsApp
                </label>
                <input
                  type="text"
                  required
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value)}
                  className="w-full h-9 px-3 text-sm font-mono border border-slate-200 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Perusahaan
                </label>
                <input
                  type="text"
                  value={company}
                  onChange={(e) => setCompany(e.target.value)}
                  className="w-full h-9 px-3 text-sm border border-slate-200 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Produk / Layanan
                </label>
                <input
                  type="text"
                  value={product}
                  onChange={(e) => setProduct(e.target.value)}
                  className="w-full h-9 px-3 text-sm border border-slate-200 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nilai Deal (IDR)
                </label>
                <input
                  type="number"
                  min={0}
                  value={dealValue}
                  onChange={(e) => setDealValue(Number(e.target.value))}
                  className="w-full h-9 px-3 text-sm font-mono tabular-nums border border-slate-200 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Tahap Pipeline
                </label>
                <select
                  value={stage}
                  onChange={(e) => setStage(e.target.value as LeadStage)}
                  className="w-full h-9 px-3 text-sm border border-slate-200 rounded-md bg-white"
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
                  Template Khusus Prospek
                </label>
                <select
                  value={templateId}
                  onChange={(e) => handleTemplateSwitch(e.target.value)}
                  className="w-full h-9 px-3 text-sm border border-slate-200 rounded-md bg-white"
                >
                  <option value="">Ikuti aturan tahap otomatis</option>
                  {templates.map((tpl) => (
                    <option key={tpl.id} value={tpl.id}>
                      {tpl.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Jadwal Follow-Up Berikutnya
                </label>
                <input
                  type="datetime-local"
                  value={nextFollowUpLocal}
                  onChange={(e) => setNextFollowUpLocal(e.target.value)}
                  className="w-full h-9 px-3 text-xs font-mono border border-slate-200 rounded-md"
                />
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={autoFollowUp}
                onChange={(e) => setAutoFollowUp(e.target.checked)}
                className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-700"
              />
              <span>Aktifkan follow-up otomatis untuk prospek ini</span>
            </label>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Catatan CRM
              </label>
              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full p-2.5 text-sm border border-slate-200 rounded-md"
              />
            </div>
          </form>

          {/* Contact History */}
          <div className="space-y-2 pt-2 border-t border-slate-200">
            <h3 className="text-xs font-semibold text-slate-900">
              Riwayat Follow-Up Kontak Ini ({contactLogs.length})
            </h3>
            {contactLogs.length === 0 ? (
              <p className="text-xs text-slate-500">
                Belum ada riwayat pesan terkirim ke kontak ini.
              </p>
            ) : (
              <div className="space-y-2">
                {contactLogs.map((l) => (
                  <div
                    key={l.id}
                    className="p-3 bg-slate-50 border border-slate-200 rounded text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between text-slate-500">
                      <span className="font-medium text-slate-800">
                        {l.triggerType} · {l.status}
                      </span>
                      <span className="tabular-nums">{formatDateTime(l.createdAt)}</span>
                    </div>
                    <p className="text-slate-700">{l.message}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="px-6 py-4 border-t border-slate-200 flex items-center justify-between bg-slate-50">
          <button
            type="button"
            onClick={() => {
              void onDeleteContact(contact.id);
              onClose();
            }}
            className="h-9 px-3 text-xs font-medium text-red-700 hover:bg-red-50 rounded-md inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Hapus Prospek</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-4 text-xs font-medium border border-slate-200 bg-white text-slate-700 rounded-md cursor-pointer"
            >
              Tutup
            </button>
            <button
              type="submit"
              form="drawer-edit-form"
              disabled={saving}
              className="h-9 px-4 text-xs font-medium bg-slate-900 hover:bg-slate-800 text-white rounded-md cursor-pointer disabled:opacity-50"
            >
              {saving ? 'Menyimpan...' : 'Simpan Perubahan'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
