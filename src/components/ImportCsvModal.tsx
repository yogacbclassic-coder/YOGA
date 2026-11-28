import { useMemo, useState } from 'react';
import { Upload, X } from 'lucide-react';
import {
  formatRupiah,
  formatWhatsAppDisplay,
  parseCsvOrSpreadsheetText,
} from '../utils/formatters';

interface ImportCsvModalProps {
  open: boolean;
  onClose: () => void;
  onImport: (
    rows: Array<{
      name: string;
      whatsapp: string;
      company: string;
      product: string;
      dealValue: number;
      stage: string;
      notes: string;
      autoFollowUp: boolean;
      immediateDue: boolean;
    }>,
  ) => Promise<void>;
}

const SAMPLE_PASTE = `Nama,No WhatsApp,Perusahaan,Produk,Nilai Deal,Tahap
Rizky Pratama,081288990011,PT Berkah Niaga,Paket Enterprise,45000000,Prospek Baru
Maya Sari,085677889900,Toko Bahan Kue Laris,POS Kasir Cloud,12000000,Penawaran`;

export function ImportCsvModal({
  open,
  onClose,
  onImport,
}: ImportCsvModalProps) {
  const [rawText, setRawText] = useState(SAMPLE_PASTE);
  const [autoFollowUp, setAutoFollowUp] = useState(true);
  const [immediateDue, setImmediateDue] = useState(true);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState('');

  const parsedRows = useMemo(() => parseCsvOrSpreadsheetText(rawText), [rawText]);
  const validRows = useMemo(() => parsedRows.filter((r) => r.valid), [parsedRows]);

  if (!open) return null;

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setRawText(reader.result);
      }
    };
    reader.readAsText(file);
  };

  const handleImport = async () => {
    if (!validRows.length) return;
    setError('');
    setImporting(true);
    try {
      await onImport(
        validRows.map((r) => ({
          ...r,
          autoFollowUp,
          immediateDue,
        })),
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengimpor data.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/40">
      <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-lg overflow-hidden flex flex-col max-h-[90vh]">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Impor Massal Data CRM (CSV / Excel Paste)
            </h2>
            <p className="text-xs text-slate-500">
              Nomor format 08... atau +62... otomatis dinormalisasi menjadi 628...
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal impor"
            className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4 overflow-y-auto">
          {error && (
            <div className="p-3 text-xs text-red-800 bg-red-50 border border-red-200 rounded">
              {error}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="h-9 px-3.5 text-xs font-medium border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 rounded-md inline-flex items-center gap-2 cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              <span>Pilih File .CSV</span>
              <input
                type="file"
                accept=".csv,.txt"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>
            <span className="text-xs text-slate-500">
              Urutan kolom: Nama, No WhatsApp, Perusahaan, Produk, Nilai Deal, Tahap
            </span>
          </div>

          <textarea
            rows={5}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            placeholder="Tempel baris dari Excel / Google Sheets atau CSV di sini..."
            className="w-full p-3 text-xs font-mono border border-slate-200 rounded-md focus:outline-none focus:border-emerald-700"
          />

          <div className="flex flex-wrap items-center gap-5 text-xs text-slate-700">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={autoFollowUp}
                onChange={(e) => setAutoFollowUp(e.target.checked)}
                className="rounded border-slate-300 text-emerald-700"
              />
              <span>Aktifkan Auto Follow-Up WA</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={immediateDue}
                onChange={(e) => setImmediateDue(e.target.checked)}
                className="rounded border-slate-300 text-emerald-700"
              />
              <span>Masukkan langsung ke antrian jatuh tempo hari ini</span>
            </label>
          </div>

          {/* Preview Parsed Rows */}
          <div className="border border-slate-200 rounded-md overflow-hidden">
            <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-700 flex items-center justify-between">
              <span>Pratinjau Data Terbaca</span>
              <span className="tabular-nums text-emerald-700">
                {validRows.length} dari {parsedRows.length} baris valid
              </span>
            </div>
            <div className="max-h-44 overflow-y-auto">
              <table className="w-full text-left text-xs border-collapse">
                <tbody className="divide-y divide-slate-200">
                  {parsedRows.slice(0, 20).map((row, idx) => (
                    <tr key={idx} className={row.valid ? '' : 'bg-red-50/50'}>
                      <td className="py-2 px-3 font-medium text-slate-900">
                        {row.name || '(Kosong)'}
                      </td>
                      <td className="py-2 px-3 font-mono tabular-nums text-slate-700">
                        {formatWhatsAppDisplay(row.whatsapp)}
                      </td>
                      <td className="py-2 px-3 text-slate-600">{row.company || '-'}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700">
                        {formatRupiah(row.dealValue)}
                      </td>
                      <td className="py-2 px-3 text-right">
                        <span
                          className={
                            row.valid
                              ? 'text-emerald-700 font-medium'
                              : 'text-red-700 font-medium'
                          }
                        >
                          {row.valid ? 'Valid' : 'Nomor/Nama Salah'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="px-6 py-4 border-t border-slate-200 flex items-center justify-end gap-2 bg-slate-50">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-4 text-xs font-medium border border-slate-200 bg-white text-slate-700 rounded-md cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={!validRows.length || importing}
            onClick={() => void handleImport()}
            className="h-9 px-4 text-xs font-medium bg-emerald-700 hover:bg-emerald-800 text-white rounded-md cursor-pointer disabled:opacity-50"
          >
            {importing ? 'Mengimpor...' : `Impor ${validRows.length} Prospek`}
          </button>
        </div>
      </div>
    </div>
  );
}
