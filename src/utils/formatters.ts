import type { Contact } from '../types';

export function formatRupiah(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(Number.isFinite(amount) ? amount : 0);
}

export function normalizeWhatsAppClient(raw: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('8')) return `62${digits}`;
  return digits;
}

export function formatWhatsAppDisplay(wa: string): string {
  const digits = normalizeWhatsAppClient(wa);
  if (!digits) return '-';
  if (digits.startsWith('62') && digits.length >= 10) {
    const rest = digits.slice(2);
    return `+62 ${rest.slice(0, 3)}-${rest.slice(3, 7)}-${rest.slice(7)}`;
  }
  return `+${digits}`;
}

export function renderTemplatePreview(
  body: string,
  contact: Partial<Contact>,
  defaultSalesName: string,
): string {
  const sales = contact.salesOwner?.trim() || defaultSalesName || 'Tim Sales';
  return body
    .replace(/\{nama\}/gi, contact.name || 'Bapak/Ibu')
    .replace(/\{perusahaan\}/gi, contact.company || 'Perusahaan')
    .replace(/\{produk\}/gi, contact.product || 'Layanan Kami')
    .replace(/\{nilai_deal\}/gi, formatRupiah(contact.dealValue ?? 0))
    .replace(/\{sales\}/gi, sales);
}

export function formatDateTime(iso: string | null): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function formatRelativeSchedule(iso: string | null): string {
  if (!iso) return 'Belum dijadwalkan';
  const target = new Date(iso).getTime();
  if (Number.isNaN(target)) return '-';
  const diffMin = Math.round((target - Date.now()) / 60000);
  if (diffMin <= -1440) {
    return `Terlambat ${Math.abs(Math.round(diffMin / 1440))} hari`;
  }
  if (diffMin <= -60) {
    return `Terlambat ${Math.abs(Math.round(diffMin / 60))} jam`;
  }
  if (diffMin <= 0) {
    return 'Jatuh tempo sekarang';
  }
  if (diffMin < 60) {
    return `${diffMin} menit lagi`;
  }
  if (diffMin < 1440) {
    return `${Math.round(diffMin / 60)} jam lagi`;
  }
  return `${Math.round(diffMin / 1440)} hari lagi`;
}

export interface ParsedImportRow {
  name: string;
  whatsapp: string;
  company: string;
  product: string;
  dealValue: number;
  stage: string;
  notes: string;
  valid: boolean;
}

export function parseCsvOrSpreadsheetText(rawText: string): ParsedImportRow[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (!lines.length) return [];

  const first = lines[0];
  const delimiter = first.includes('\t')
    ? '\t'
    : first.includes(';')
      ? ';'
      : ',';

  const splitLine = (line: string) =>
    line
      .split(delimiter)
      .map((cell) => cell.trim().replace(/^"(.*)"$/, '$1').trim());

  const headerCheck = splitLine(lines[0]).map((h) => h.toLowerCase());
  const looksLikeHeader = headerCheck.some(
    (h) =>
      h.includes('nama') ||
      h.includes('name') ||
      h.includes('whatsapp') ||
      h.includes('hp') ||
      h.includes('telepon'),
  );

  const dataLines = looksLikeHeader ? lines.slice(1) : lines;

  return dataLines.map((line) => {
    const cols = splitLine(line);
    const name = cols[0] || '';
    const whatsapp = normalizeWhatsAppClient(cols[1] || '');
    const company = cols[2] || '';
    const product = cols[3] || '';
    const numericDeal = Number(String(cols[4] || '0').replace(/[^\d]/g, '')) || 0;
    const stage = cols[5] || 'Prospek Baru';
    const notes = cols[6] || '';
    const valid = Boolean(name.length > 0 && /^[1-9]\d{8,14}$/.test(whatsapp));

    return {
      name,
      whatsapp,
      company,
      product,
      dealValue: numericDeal,
      stage,
      notes,
      valid,
    };
  });
}

function escapeCsvCell(val: string | number): string {
  const str = String(val ?? '');
  const formulaSafe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(formulaSafe)) {
    return `"${formulaSafe.replace(/"/g, '""')}"`;
  }
  return formulaSafe;
}

export function exportContactsToCsv(contacts: Contact[]): void {
  const headers = [
    'Nama',
    'No WhatsApp',
    'Perusahaan',
    'Produk',
    'Nilai Deal',
    'Tahap',
    'Auto Follow-Up',
    'Status Follow-Up',
    'Jadwal Berikutnya',
    'Catatan',
  ];
  const rows = contacts.map((c) =>
    [
      c.name,
      c.whatsapp,
      c.company,
      c.product,
      c.dealValue,
      c.stage,
      c.autoFollowUp ? 'Aktif' : 'Nonaktif',
      c.followUpStatus,
      c.nextFollowUpAt ?? '',
      c.notes,
    ]
      .map(escapeCsvCell)
      .join(','),
  );
  const csvContent = [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `data-crm-whatsapp-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
