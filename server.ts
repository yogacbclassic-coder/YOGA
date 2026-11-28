import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import net from 'net';
import dns from 'dns/promises';
import { createServer as createViteServer } from 'vite';
import type {
  AutomationRule,
  AutomationSettings,
  Contact,
  CrmState,
  FollowUpLog,
  FollowUpStatus,
  GatewayEnvStatus,
  GatewayProvider,
  LeadStage,
  MessageTemplate,
} from './src/types.ts';

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'crm-store.json');

const ALLOWED_STAGES: ReadonlyArray<LeadStage> = [
  'Prospek Baru',
  'Penawaran',
  'Negosiasi',
  'Closing',
  'Tidak Aktif',
];

const ALLOWED_GATEWAYS: ReadonlyArray<GatewayProvider> = [
  'wa_link',
  'fonnte',
  'meta_cloud',
  'webhook',
];

interface PersistedData {
  contacts: Contact[];
  templates: MessageTemplate[];
  rules: AutomationRule[];
  logs: FollowUpLog[];
  settings: AutomationSettings;
}

export function normalizeWhatsAppNumber(raw: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) {
    return `62${digits.slice(1)}`;
  }
  if (digits.startsWith('8')) {
    return `62${digits}`;
  }
  return digits;
}

function isValidWhatsAppNumber(normalized: string): boolean {
  return /^[1-9]\d{8,14}$/.test(normalized);
}

function formatRupiah(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(Number.isFinite(amount) ? amount : 0);
}

function renderTemplateMessage(
  body: string,
  contact: Contact,
  defaultSalesName: string,
): string {
  const sales = contact.salesOwner?.trim() || defaultSalesName || 'Tim Sales';
  return body
    .replace(/\{nama\}/gi, contact.name)
    .replace(/\{perusahaan\}/gi, contact.company || 'perusahaan Bapak/Ibu')
    .replace(/\{produk\}/gi, contact.product || 'layanan kami')
    .replace(/\{nilai_deal\}/gi, formatRupiah(contact.dealValue))
    .replace(/\{sales\}/gi, sales);
}

function buildWaLink(phone: string, message: string): string {
  const cleanPhone = normalizeWhatsAppNumber(phone);
  if (!isValidWhatsAppNumber(cleanPhone)) return '';
  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;
}

function isPrivateOrBlockedIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 10) return true;
    if (a === 127) return true;
    if (a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    if (
      lower === '::1' ||
      lower === '::' ||
      lower.startsWith('fe80:') ||
      lower.startsWith('fc') ||
      lower.startsWith('fd')
    ) {
      return true;
    }
    if (lower.startsWith('::ffff:')) {
      const mapped = lower.slice(7);
      return isPrivateOrBlockedIp(mapped);
    }
    return false;
  }
  return true;
}

async function validateExternalWebhookUrl(rawUrl: string): Promise<string> {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Format URL webhook tidak valid.');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('URL webhook harus menggunakan protokol HTTPS.');
  }
  const hostname = parsed.hostname.toLowerCase();
  if (
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal')
  ) {
    throw new Error('Host internal atau localhost tidak diizinkan untuk webhook.');
  }
  if (net.isIP(hostname)) {
    if (isPrivateOrBlockedIp(hostname)) {
      throw new Error('Alamat IP privat atau loopback tidak diizinkan.');
    }
    return parsed.toString();
  }
  try {
    const records = await dns.lookup(hostname, { all: true });
    if (!records.length) {
      throw new Error('Domain webhook tidak dapat diresolusi.');
    }
    for (const rec of records) {
      if (isPrivateOrBlockedIp(rec.address)) {
        throw new Error('Domain webhook mengarah ke alamat IP privat yang diblokir.');
      }
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('diblokir')) {
      throw err;
    }
    throw new Error('Gagal memverifikasi domain webhook.');
  }
  return parsed.toString();
}

function getGatewayEnvStatus(): GatewayEnvStatus {
  return {
    fonnteConfigured: Boolean(process.env.WHATSAPP_GATEWAY_TOKEN?.trim()),
    metaCloudConfigured: Boolean(
      process.env.WHATSAPP_GATEWAY_TOKEN?.trim() &&
        process.env.WHATSAPP_CLOUD_PHONE_ID?.trim(),
    ),
    webhookEnvConfigured: Boolean(process.env.WHATSAPP_WEBHOOK_URL?.trim()),
  };
}

function createSeedData(): PersistedData {
  const now = Date.now();
  const hour = 60 * 60 * 1000;
  const day = 24 * hour;

  const templates: MessageTemplate[] = [
    {
      id: 'tpl-sambutan',
      name: 'Sambutan Prospek Baru (H+1)',
      stageTarget: 'Prospek Baru',
      body: 'Halo Kak {nama}, saya {sales} dari tim kami. Terima kasih sudah menghubungi terkait {produk} untuk {perusahaan}. Apakah ada waktu luang 10 menit hari ini untuk kami bantu hitungkan kebutuhannya?',
      updatedAt: new Date(now - 2 * day).toISOString(),
    },
    {
      id: 'tpl-penawaran',
      name: 'Follow-Up Penawaran Harga (H+3)',
      stageTarget: 'Penawaran',
      body: 'Selamat pagi Kak {nama}, menindaklanjuti proposal {produk} untuk {perusahaan} senilai {nilai_deal} yang sudah kami kirimkan. Apakah ada detail spesifikasi atau skema pembayaran yang perlu kami sesuaikan?',
      updatedAt: new Date(now - 2 * day).toISOString(),
    },
    {
      id: 'tpl-negosiasi',
      name: 'Konfirmasi Tahap Negosiasi',
      stageTarget: 'Negosiasi',
      body: 'Halo Kak {nama}, terkait diskusi {produk} untuk {perusahaan}, kami siap kunci jadwal implementasi minggu ini jika penawaran {nilai_deal} sudah sesuai. Kabari jika draft finalnya perlu saya kirim ulang ya.',
      updatedAt: new Date(now - 1 * day).toISOString(),
    },
    {
      id: 'tpl-reengage',
      name: 'Sapaan Ulang Prospek',
      stageTarget: 'Semua',
      body: 'Halo Kak {nama} dari {perusahaan}, semoga sehat selalu. Sekadar menyapa kembali apabila di bulan ini sudah ada rencana pengadaan {produk}, dengan senang hati {sales} bantu siapkan opsi terbaik.',
      updatedAt: new Date(now - 1 * day).toISOString(),
    },
  ];

  const rules: AutomationRule[] = [
    {
      id: 'rule-prospek',
      name: 'Auto Sapa Prospek Baru (H+1)',
      stage: 'Prospek Baru',
      delayDays: 1,
      delayHours: 0,
      templateId: 'tpl-sambutan',
      enabled: true,
      maxAttempts: 3,
    },
    {
      id: 'rule-penawaran',
      name: 'Reminder Proposal Penawaran (H+3)',
      stage: 'Penawaran',
      delayDays: 3,
      delayHours: 0,
      templateId: 'tpl-penawaran',
      enabled: true,
      maxAttempts: 3,
    },
    {
      id: 'rule-negosiasi',
      name: 'Konfirmasi Closing Negosiasi (H+2)',
      stage: 'Negosiasi',
      delayDays: 2,
      delayHours: 0,
      templateId: 'tpl-negosiasi',
      enabled: true,
      maxAttempts: 2,
    },
  ];

  const contacts: Contact[] = [
    {
      id: 'crm-101',
      name: 'Budi Santoso',
      whatsapp: '6281234567890',
      company: 'PT Sinar Logistik Nusantara',
      product: 'Paket Armada & GPS Fleet',
      dealValue: 48500000,
      stage: 'Penawaran',
      salesOwner: 'Yoga Pratama',
      notes: 'Sudah terima PDF penawaran, minta cek diskon termin 30 hari.',
      autoFollowUp: true,
      followUpStep: 1,
      nextFollowUpAt: new Date(now - 2 * hour).toISOString(),
      lastFollowUpAt: new Date(now - 3 * day).toISOString(),
      followUpStatus: 'Jatuh Tempo',
      templateId: 'tpl-penawaran',
      createdAt: new Date(now - 5 * day).toISOString(),
      updatedAt: new Date(now - 3 * day).toISOString(),
    },
    {
      id: 'crm-102',
      name: 'Ratna Wijaya',
      whatsapp: '6281398765432',
      company: 'Klinik Estetika Aura',
      product: 'Sistem Antrean & CRM Klinik',
      dealValue: 19200000,
      stage: 'Prospek Baru',
      salesOwner: 'Yoga Pratama',
      notes: 'Masuk dari form landing page kemarin sore, butuh demo singkat.',
      autoFollowUp: true,
      followUpStep: 1,
      nextFollowUpAt: new Date(now - 35 * 60 * 1000).toISOString(),
      lastFollowUpAt: null,
      followUpStatus: 'Jatuh Tempo',
      templateId: 'tpl-sambutan',
      createdAt: new Date(now - 1 * day).toISOString(),
      updatedAt: new Date(now - 1 * day).toISOString(),
    },
    {
      id: 'crm-103',
      name: 'Hendra Gunawan',
      whatsapp: '6281511223344',
      company: 'CV Kopi Roastery Mandiri',
      product: 'Mesin Packaging Otomatis',
      dealValue: 82000000,
      stage: 'Negosiasi',
      salesOwner: 'Rina Kartika',
      notes: 'Sedang finalisasi persetujuan owner untuk DP 40%.',
      autoFollowUp: true,
      followUpStep: 2,
      nextFollowUpAt: new Date(now + 4 * hour).toISOString(),
      lastFollowUpAt: new Date(now - 2 * day).toISOString(),
      followUpStatus: 'Terjadwal',
      templateId: 'tpl-negosiasi',
      createdAt: new Date(now - 7 * day).toISOString(),
      updatedAt: new Date(now - 2 * day).toISOString(),
    },
    {
      id: 'crm-104',
      name: 'Dewi Anggraini',
      whatsapp: '6281755667788',
      company: 'Boutique Hotel Merapi',
      product: 'Modul Booking & WhatsApp Blast',
      dealValue: 34000000,
      stage: 'Penawaran',
      salesOwner: 'Yoga Pratama',
      notes: 'Tertarik paket tahunan untuk 2 cabang hotel.',
      autoFollowUp: true,
      followUpStep: 1,
      nextFollowUpAt: new Date(now + 1 * day).toISOString(),
      lastFollowUpAt: new Date(now - 2 * day).toISOString(),
      followUpStatus: 'Terjadwal',
      templateId: null,
      createdAt: new Date(now - 4 * day).toISOString(),
      updatedAt: new Date(now - 2 * day).toISOString(),
    },
    {
      id: 'crm-105',
      name: 'Andi Kurniawan',
      whatsapp: '6282199887766',
      company: 'PT Karya Baja Konstruksi',
      product: 'Lisensi ERP Proyek (15 User)',
      dealValue: 125000000,
      stage: 'Closing',
      salesOwner: 'Rina Kartika',
      notes: 'PO sudah ditandatangani, onboarding minggu depan.',
      autoFollowUp: false,
      followUpStep: 3,
      nextFollowUpAt: null,
      lastFollowUpAt: new Date(now - 1 * day).toISOString(),
      followUpStatus: 'Terkirim',
      templateId: null,
      createdAt: new Date(now - 14 * day).toISOString(),
      updatedAt: new Date(now - 1 * day).toISOString(),
    },
    {
      id: 'crm-106',
      name: 'Siti Nurhaliza',
      whatsapp: '6285244332211',
      company: 'Apotek Sehat Sentosa',
      product: 'POS Farmasi Multi-Cabang',
      dealValue: 26500000,
      stage: 'Prospek Baru',
      salesOwner: 'Yoga Pratama',
      notes: 'Minta dikirimkan brosur dan daftar harga paket.',
      autoFollowUp: true,
      followUpStep: 1,
      nextFollowUpAt: new Date(now - 15 * 60 * 1000).toISOString(),
      lastFollowUpAt: null,
      followUpStatus: 'Jatuh Tempo',
      templateId: 'tpl-sambutan',
      createdAt: new Date(now - 26 * hour).toISOString(),
      updatedAt: new Date(now - 26 * hour).toISOString(),
    },
  ];

  const sampleMsg = renderTemplateMessage(
    templates[1].body,
    contacts[0],
    'Yoga Pratama',
  );

  const logs: FollowUpLog[] = [
    {
      id: 'log-1',
      contactId: 'crm-101',
      contactName: 'Budi Santoso',
      whatsapp: '6281234567890',
      templateName: 'Sambutan Prospek Baru (H+1)',
      message: renderTemplateMessage(templates[0].body, contacts[0], 'Yoga Pratama'),
      channel: 'wa_link',
      triggerType: 'Otomatis',
      status: 'Terkirim',
      waUrl: buildWaLink(contacts[0].whatsapp, sampleMsg),
      createdAt: new Date(now - 3 * day).toISOString(),
    },
    {
      id: 'log-2',
      contactId: 'crm-105',
      contactName: 'Andi Kurniawan',
      whatsapp: '6282199887766',
      templateName: 'Konfirmasi Tahap Negosiasi',
      message: renderTemplateMessage(templates[2].body, contacts[4], 'Rina Kartika'),
      channel: 'wa_link',
      triggerType: 'Manual',
      status: 'Terkirim',
      waUrl: buildWaLink(contacts[4].whatsapp, sampleMsg),
      createdAt: new Date(now - 1 * day).toISOString(),
    },
  ];

  const settings: AutomationSettings = {
    schedulerEnabled: true,
    preferredSendHourStart: 8,
    preferredSendHourEnd: 20,
    respectWorkingHours: false,
    defaultSalesName: 'Yoga Pratama',
    activeGateway: 'wa_link',
    webhookUrl: '',
    lastSchedulerRunAt: new Date(now - 5 * 60 * 1000).toISOString(),
  };

  return { contacts, templates, rules, logs, settings };
}

function ensureStoreLoaded(): PersistedData {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(STORE_PATH)) {
    const seed = createSeedData();
    fs.writeFileSync(STORE_PATH, JSON.stringify(seed, null, 2), 'utf8');
    return seed;
  }
  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as PersistedData;
    return {
      contacts: Array.isArray(parsed.contacts) ? parsed.contacts : [],
      templates: Array.isArray(parsed.templates) ? parsed.templates : [],
      rules: Array.isArray(parsed.rules) ? parsed.rules : [],
      logs: Array.isArray(parsed.logs) ? parsed.logs : [],
      settings: parsed.settings ?? createSeedData().settings,
    };
  } catch {
    const seed = createSeedData();
    fs.writeFileSync(STORE_PATH, JSON.stringify(seed, null, 2), 'utf8');
    return seed;
  }
}

function saveStore(data: PersistedData): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpPath = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpPath, STORE_PATH);
}

let store: PersistedData = ensureStoreLoaded();

function getPublicState(): CrmState {
  refreshDueStatuses();
  return {
    contacts: store.contacts,
    templates: store.templates,
    rules: store.rules,
    logs: store.logs,
    settings: store.settings,
    gatewayEnv: getGatewayEnvStatus(),
  };
}

function refreshDueStatuses(): void {
  const nowMs = Date.now();
  let changed = false;
  for (const c of store.contacts) {
    if (!c.autoFollowUp || c.stage === 'Closing' || c.stage === 'Tidak Aktif') {
      if (c.followUpStatus === 'Jatuh Tempo' || c.followUpStatus === 'Terjadwal') {
        c.followUpStatus = c.stage === 'Closing' ? 'Terkirim' : 'Nonaktif';
        changed = true;
      }
      continue;
    }
    if (c.followUpStatus === 'Siap Dikirim') continue;
    if (c.nextFollowUpAt) {
      const dueMs = new Date(c.nextFollowUpAt).getTime();
      if (!Number.isNaN(dueMs)) {
        const nextStatus: FollowUpStatus = dueMs <= nowMs ? 'Jatuh Tempo' : 'Terjadwal';
        if (c.followUpStatus !== nextStatus && c.followUpStatus !== 'Gagal') {
          c.followUpStatus = nextStatus;
          changed = true;
        }
      }
    }
  }
  if (changed) {
    saveStore(store);
  }
}

function resolveTemplateForContact(contact: Contact): MessageTemplate | undefined {
  if (contact.templateId) {
    const direct = store.templates.find((t) => t.id === contact.templateId);
    if (direct) return direct;
  }
  const rule = store.rules.find((r) => r.stage === contact.stage && r.enabled);
  if (rule) {
    const byRule = store.templates.find((t) => t.id === rule.templateId);
    if (byRule) return byRule;
  }
  const byStage = store.templates.find((t) => t.stageTarget === contact.stage);
  return byStage ?? store.templates[0];
}

function computeNextFollowUpIso(stage: LeadStage): string | null {
  if (stage === 'Closing' || stage === 'Tidak Aktif') return null;
  const rule = store.rules.find((r) => r.stage === stage && r.enabled);
  const days = rule ? rule.delayDays : 2;
  const hours = rule ? rule.delayHours : 0;
  const offsetMs = (days * 24 + hours) * 60 * 60 * 1000;
  const fallbackMs = offsetMs > 0 ? offsetMs : 24 * 60 * 60 * 1000;
  return new Date(Date.now() + fallbackMs).toISOString();
}

async function deliverViaConfiguredGateway(
  contact: Contact,
  message: string,
): Promise<{
  channel: GatewayProvider;
  status: 'Terkirim' | 'Siap Dikirim' | 'Gagal';
  errorDetail?: string;
}> {
  const provider = store.settings.activeGateway;
  const token = process.env.WHATSAPP_GATEWAY_TOKEN?.trim() || '';

  if (provider === 'fonnte') {
    if (!token) {
      return {
        channel: 'fonnte',
        status: 'Gagal',
        errorDetail: 'WHATSAPP_GATEWAY_TOKEN belum diatur di environment server.',
      };
    }
    try {
      const resp = await fetch('https://api.fonnte.com/send', {
        method: 'POST',
        headers: {
          Authorization: token,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          target: contact.whatsapp,
          message,
          countryCode: '62',
        }),
      });
      if (!resp.ok) {
        return {
          channel: 'fonnte',
          status: 'Gagal',
          errorDetail: `Fonnte API merespons HTTP ${resp.status}`,
        };
      }
      return { channel: 'fonnte', status: 'Terkirim' };
    } catch (err) {
      return {
        channel: 'fonnte',
        status: 'Gagal',
        errorDetail: err instanceof Error ? err.message : 'Koneksi Fonnte gagal',
      };
    }
  }

  if (provider === 'meta_cloud') {
    const phoneId = process.env.WHATSAPP_CLOUD_PHONE_ID?.trim() || '';
    if (!token || !phoneId) {
      return {
        channel: 'meta_cloud',
        status: 'Gagal',
        errorDetail:
          'WHATSAPP_GATEWAY_TOKEN atau WHATSAPP_CLOUD_PHONE_ID belum diatur di server.',
      };
    }
    try {
      const resp = await fetch(
        `https://graph.facebook.com/v20.0/${encodeURIComponent(phoneId)}/messages`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            to: contact.whatsapp,
            type: 'text',
            text: { body: message },
          }),
        },
      );
      if (!resp.ok) {
        return {
          channel: 'meta_cloud',
          status: 'Gagal',
          errorDetail: `Meta Cloud API merespons HTTP ${resp.status}`,
        };
      }
      return { channel: 'meta_cloud', status: 'Terkirim' };
    } catch (err) {
      return {
        channel: 'meta_cloud',
        status: 'Gagal',
        errorDetail: err instanceof Error ? err.message : 'Koneksi Meta Cloud gagal',
      };
    }
  }

  if (provider === 'webhook') {
    const targetUrl =
      store.settings.webhookUrl?.trim() ||
      process.env.WHATSAPP_WEBHOOK_URL?.trim() ||
      '';
    if (!targetUrl) {
      return {
        channel: 'webhook',
        status: 'Gagal',
        errorDetail: 'URL Webhook HTTPS belum diatur.',
      };
    }
    try {
      const validated = await validateExternalWebhookUrl(targetUrl);
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
      const resp = await fetch(validated, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          contactId: contact.id,
          name: contact.name,
          company: contact.company,
          whatsapp: contact.whatsapp,
          stage: contact.stage,
          message,
          sentAt: new Date().toISOString(),
        }),
      });
      if (!resp.ok) {
        return {
          channel: 'webhook',
          status: 'Gagal',
          errorDetail: `Webhook merespons HTTP ${resp.status}`,
        };
      }
      return { channel: 'webhook', status: 'Terkirim' };
    } catch (err) {
      return {
        channel: 'webhook',
        status: 'Gagal',
        errorDetail: err instanceof Error ? err.message : 'Pengiriman webhook gagal',
      };
    }
  }

  // Default wa_link mode: queue personalized link ready for 1-click WhatsApp Web dispatch
  return { channel: 'wa_link', status: 'Siap Dikirim' };
}

async function dispatchContactFollowUp(
  contact: Contact,
  triggerType: 'Otomatis' | 'Manual',
  customMessage?: string,
): Promise<FollowUpLog> {
  const tpl = resolveTemplateForContact(contact);
  const templateName = tpl ? tpl.name : 'Pesan Follow-Up';
  const rawBody =
    customMessage?.trim() ||
    tpl?.body ||
    'Halo Kak {nama}, menindaklanjuti kebutuhan {produk} untuk {perusahaan}.';
  const message = renderTemplateMessage(
    rawBody,
    contact,
    store.settings.defaultSalesName,
  );
  const waUrl = buildWaLink(contact.whatsapp, message);

  let result: {
    channel: GatewayProvider;
    status: 'Terkirim' | 'Siap Dikirim' | 'Gagal';
    errorDetail?: string;
  };

  if (triggerType === 'Manual' && store.settings.activeGateway === 'wa_link') {
    result = { channel: 'wa_link', status: 'Terkirim' };
  } else {
    result = await deliverViaConfiguredGateway(contact, message);
  }

  const nowIso = new Date().toISOString();
  const logEntry: FollowUpLog = {
    id: `log-${crypto.randomUUID().slice(0, 8)}`,
    contactId: contact.id,
    contactName: contact.name,
    whatsapp: contact.whatsapp,
    templateName,
    message,
    channel: result.channel,
    triggerType,
    status: result.status,
    waUrl,
    errorDetail: result.errorDetail,
    createdAt: nowIso,
  };

  store.logs.unshift(logEntry);
  if (store.logs.length > 250) {
    store.logs = store.logs.slice(0, 250);
  }

  if (result.status === 'Terkirim') {
    contact.lastFollowUpAt = nowIso;
    contact.followUpStep += 1;
    contact.nextFollowUpAt = computeNextFollowUpIso(contact.stage);
    contact.followUpStatus = contact.nextFollowUpAt ? 'Terjadwal' : 'Terkirim';
    contact.updatedAt = nowIso;
  } else if (result.status === 'Siap Dikirim') {
    contact.followUpStatus = 'Siap Dikirim';
    contact.updatedAt = nowIso;
  } else {
    contact.followUpStatus = 'Gagal';
    contact.updatedAt = nowIso;
  }

  saveStore(store);
  return logEntry;
}

async function runAutomationScheduler(force = false): Promise<{
  processed: number;
  createdLogs: FollowUpLog[];
  skippedReason?: string;
}> {
  const now = new Date();
  const nowMs = now.getTime();
  store.settings.lastSchedulerRunAt = now.toISOString();

  if (!force && !store.settings.schedulerEnabled) {
    saveStore(store);
    return { processed: 0, createdLogs: [], skippedReason: 'Scheduler nonaktif' };
  }

  if (!force && store.settings.respectWorkingHours) {
    const currentHour = now.getHours();
    if (
      currentHour < store.settings.preferredSendHourStart ||
      currentHour >= store.settings.preferredSendHourEnd
    ) {
      saveStore(store);
      return {
        processed: 0,
        createdLogs: [],
        skippedReason: 'Di luar jam kerja yang ditentukan',
      };
    }
  }

  const dueContacts = store.contacts.filter((c) => {
    if (!c.autoFollowUp) return false;
    if (c.stage === 'Closing' || c.stage === 'Tidak Aktif') return false;
    if (c.followUpStatus === 'Siap Dikirim') return false;
    if (!c.nextFollowUpAt) return false;
    const rule = store.rules.find((r) => r.stage === c.stage);
    if (rule && !rule.enabled) return false;
    if (rule && c.followUpStep > rule.maxAttempts) return false;
    return new Date(c.nextFollowUpAt).getTime() <= nowMs;
  });

  const createdLogs: FollowUpLog[] = [];
  for (const contact of dueContacts) {
    const log = await dispatchContactFollowUp(contact, 'Otomatis');
    createdLogs.push(log);
  }

  saveStore(store);
  return { processed: createdLogs.length, createdLogs };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/crm/state', (_req, res) => {
    res.json(getPublicState());
  });

  app.post('/api/contacts', (req, res) => {
    const body = req.body ?? {};
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const whatsapp = normalizeWhatsAppNumber(
      typeof body.whatsapp === 'string' ? body.whatsapp : '',
    );
    const company = typeof body.company === 'string' ? body.company.trim() : '';
    const product = typeof body.product === 'string' ? body.product.trim() : '';
    const dealValue = Math.max(0, Number(body.dealValue) || 0);
    const stage: LeadStage = ALLOWED_STAGES.includes(body.stage)
      ? body.stage
      : 'Prospek Baru';
    const salesOwner =
      typeof body.salesOwner === 'string' && body.salesOwner.trim()
        ? body.salesOwner.trim()
        : store.settings.defaultSalesName;
    const notes = typeof body.notes === 'string' ? body.notes.trim() : '';
    const autoFollowUp = body.autoFollowUp !== false;
    const templateId =
      typeof body.templateId === 'string' && body.templateId.trim()
        ? body.templateId.trim()
        : null;

    if (!name || name.length > 120) {
      res.status(400).json({ error: 'Nama prospek wajib diisi (maks 120 karakter).' });
      return;
    }
    if (!isValidWhatsAppNumber(whatsapp)) {
      res.status(400).json({ error: 'Nomor WhatsApp tidak valid (contoh: 08123456789).' });
      return;
    }

    const nowIso = new Date().toISOString();
    let nextFollowUpAt: string | null = null;
    if (autoFollowUp && stage !== 'Closing' && stage !== 'Tidak Aktif') {
      if (typeof body.nextFollowUpAt === 'string' && body.nextFollowUpAt) {
        const parsed = new Date(body.nextFollowUpAt);
        nextFollowUpAt = Number.isNaN(parsed.getTime())
          ? computeNextFollowUpIso(stage)
          : parsed.toISOString();
      } else {
        nextFollowUpAt = computeNextFollowUpIso(stage);
      }
    }

    const followUpStatus: FollowUpStatus = !autoFollowUp
      ? 'Nonaktif'
      : nextFollowUpAt && new Date(nextFollowUpAt).getTime() <= Date.now()
        ? 'Jatuh Tempo'
        : nextFollowUpAt
          ? 'Terjadwal'
          : 'Nonaktif';

    const contact: Contact = {
      id: `crm-${crypto.randomUUID().slice(0, 8)}`,
      name,
      whatsapp,
      company,
      product,
      dealValue,
      stage,
      salesOwner,
      notes,
      autoFollowUp,
      followUpStep: 1,
      nextFollowUpAt,
      lastFollowUpAt: null,
      followUpStatus,
      templateId,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    store.contacts.unshift(contact);
    saveStore(store);
    res.status(201).json({ contact, state: getPublicState() });
  });

  app.post('/api/contacts/import', (req, res) => {
    const rows = Array.isArray(req.body?.contacts) ? req.body.contacts : [];
    if (!rows.length || rows.length > 500) {
      res.status(400).json({ error: 'Kirim antara 1 hingga 500 baris kontak valid.' });
      return;
    }
    const nowIso = new Date().toISOString();
    const imported: Contact[] = [];
    for (const row of rows) {
      const name = typeof row?.name === 'string' ? row.name.trim() : '';
      const whatsapp = normalizeWhatsAppNumber(
        typeof row?.whatsapp === 'string' ? row.whatsapp : '',
      );
      if (!name || !isValidWhatsAppNumber(whatsapp)) continue;
      const stage: LeadStage = ALLOWED_STAGES.includes(row?.stage)
        ? row.stage
        : 'Prospek Baru';
      const autoFollowUp = row?.autoFollowUp !== false;
      const nextFollowUpAt =
        autoFollowUp && stage !== 'Closing' && stage !== 'Tidak Aktif'
          ? row?.immediateDue
            ? nowIso
            : computeNextFollowUpIso(stage)
          : null;

      imported.push({
        id: `crm-${crypto.randomUUID().slice(0, 8)}`,
        name: name.slice(0, 120),
        whatsapp,
        company: typeof row?.company === 'string' ? row.company.trim().slice(0, 120) : '',
        product: typeof row?.product === 'string' ? row.product.trim().slice(0, 120) : '',
        dealValue: Math.max(0, Number(row?.dealValue) || 0),
        stage,
        salesOwner: store.settings.defaultSalesName,
        notes: typeof row?.notes === 'string' ? row.notes.trim().slice(0, 400) : '',
        autoFollowUp,
        followUpStep: 1,
        nextFollowUpAt,
        lastFollowUpAt: null,
        followUpStatus: !autoFollowUp
          ? 'Nonaktif'
          : row?.immediateDue
            ? 'Jatuh Tempo'
            : 'Terjadwal',
        templateId: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    }

    if (!imported.length) {
      res.status(400).json({ error: 'Tidak ada baris dengan nama dan nomor WhatsApp valid.' });
      return;
    }

    store.contacts = [...imported, ...store.contacts];
    saveStore(store);
    res.status(201).json({ importedCount: imported.length, state: getPublicState() });
  });

  app.patch('/api/contacts/:id', (req, res) => {
    const contact = store.contacts.find((c) => c.id === req.params.id);
    if (!contact) {
      res.status(404).json({ error: 'Kontak CRM tidak ditemukan.' });
      return;
    }
    const body = req.body ?? {};
    if (typeof body.name === 'string' && body.name.trim()) {
      contact.name = body.name.trim().slice(0, 120);
    }
    if (typeof body.whatsapp === 'string') {
      const normalized = normalizeWhatsAppNumber(body.whatsapp);
      if (!isValidWhatsAppNumber(normalized)) {
        res.status(400).json({ error: 'Nomor WhatsApp tidak valid.' });
        return;
      }
      contact.whatsapp = normalized;
    }
    if (typeof body.company === 'string') contact.company = body.company.trim().slice(0, 120);
    if (typeof body.product === 'string') contact.product = body.product.trim().slice(0, 120);
    if (body.dealValue !== undefined) contact.dealValue = Math.max(0, Number(body.dealValue) || 0);
    if (ALLOWED_STAGES.includes(body.stage)) {
      contact.stage = body.stage;
      if (contact.stage === 'Closing' || contact.stage === 'Tidak Aktif') {
        contact.autoFollowUp = false;
        contact.followUpStatus = contact.stage === 'Closing' ? 'Terkirim' : 'Nonaktif';
      }
    }
    if (typeof body.salesOwner === 'string') {
      contact.salesOwner = body.salesOwner.trim().slice(0, 80);
    }
    if (typeof body.notes === 'string') contact.notes = body.notes.trim().slice(0, 600);
    if (typeof body.autoFollowUp === 'boolean') {
      contact.autoFollowUp = body.autoFollowUp;
      if (!contact.autoFollowUp) {
        contact.followUpStatus = 'Nonaktif';
      } else if (!contact.nextFollowUpAt) {
        contact.nextFollowUpAt = computeNextFollowUpIso(contact.stage);
        contact.followUpStatus = 'Terjadwal';
      } else {
        contact.followUpStatus =
          new Date(contact.nextFollowUpAt).getTime() <= Date.now()
            ? 'Jatuh Tempo'
            : 'Terjadwal';
      }
    }
    if (body.nextFollowUpAt !== undefined) {
      if (body.nextFollowUpAt === null || body.nextFollowUpAt === '') {
        contact.nextFollowUpAt = null;
      } else {
        const dt = new Date(body.nextFollowUpAt);
        if (!Number.isNaN(dt.getTime())) {
          contact.nextFollowUpAt = dt.toISOString();
          if (contact.autoFollowUp) {
            contact.followUpStatus =
              dt.getTime() <= Date.now() ? 'Jatuh Tempo' : 'Terjadwal';
          }
        }
      }
    }
    if (body.templateId !== undefined) {
      contact.templateId =
        typeof body.templateId === 'string' && body.templateId.trim()
          ? body.templateId.trim()
          : null;
    }

    contact.updatedAt = new Date().toISOString();
    saveStore(store);
    res.json({ contact, state: getPublicState() });
  });

  app.delete('/api/contacts/:id', (req, res) => {
    const idx = store.contacts.findIndex((c) => c.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Kontak tidak ditemukan.' });
      return;
    }
    store.contacts.splice(idx, 1);
    saveStore(store);
    res.json({ state: getPublicState() });
  });

  app.post('/api/contacts/bulk', async (req, res) => {
    const ids: string[] = Array.isArray(req.body?.ids) ? req.body.ids : [];
    const action = typeof req.body?.action === 'string' ? req.body.action : '';
    if (!ids.length) {
      res.status(400).json({ error: 'Pilih minimal satu kontak.' });
      return;
    }
    const idSet = new Set(ids);

    if (action === 'delete') {
      store.contacts = store.contacts.filter((c) => !idSet.has(c.id));
    } else if (action === 'enable_auto') {
      for (const c of store.contacts) {
        if (idSet.has(c.id)) {
          c.autoFollowUp = true;
          if (!c.nextFollowUpAt) c.nextFollowUpAt = computeNextFollowUpIso(c.stage);
          c.followUpStatus =
            c.nextFollowUpAt && new Date(c.nextFollowUpAt).getTime() <= Date.now()
              ? 'Jatuh Tempo'
              : 'Terjadwal';
          c.updatedAt = new Date().toISOString();
        }
      }
    } else if (action === 'disable_auto') {
      for (const c of store.contacts) {
        if (idSet.has(c.id)) {
          c.autoFollowUp = false;
          c.followUpStatus = 'Nonaktif';
          c.updatedAt = new Date().toISOString();
        }
      }
    } else if (action === 'change_stage' && ALLOWED_STAGES.includes(req.body?.stage)) {
      for (const c of store.contacts) {
        if (idSet.has(c.id)) {
          c.stage = req.body.stage;
          c.updatedAt = new Date().toISOString();
        }
      }
    } else if (action === 'dispatch_now') {
      const targets = store.contacts.filter((c) => idSet.has(c.id));
      for (const target of targets) {
        await dispatchContactFollowUp(target, 'Otomatis');
      }
    } else {
      res.status(400).json({ error: 'Aksi massal tidak dikenali.' });
      return;
    }

    saveStore(store);
    res.json({ state: getPublicState() });
  });

  app.post('/api/followup/send/:id', async (req, res) => {
    const contact = store.contacts.find((c) => c.id === req.params.id);
    if (!contact) {
      res.status(404).json({ error: 'Kontak tidak ditemukan.' });
      return;
    }
    const customMessage =
      typeof req.body?.customMessage === 'string' ? req.body.customMessage : undefined;
    const triggerType = req.body?.triggerType === 'Otomatis' ? 'Otomatis' : 'Manual';
    const log = await dispatchContactFollowUp(contact, triggerType, customMessage);
    res.json({ log, state: getPublicState() });
  });

  app.post('/api/followup/confirm-wa/:logId', (req, res) => {
    const log = store.logs.find((l) => l.id === req.params.logId);
    if (!log) {
      res.status(404).json({ error: 'Log antrian tidak ditemukan.' });
      return;
    }
    const nowIso = new Date().toISOString();
    log.status = 'Terkirim';
    const contact = store.contacts.find((c) => c.id === log.contactId);
    if (contact) {
      contact.lastFollowUpAt = nowIso;
      contact.followUpStep += 1;
      contact.nextFollowUpAt = computeNextFollowUpIso(contact.stage);
      contact.followUpStatus = contact.nextFollowUpAt ? 'Terjadwal' : 'Terkirim';
      contact.updatedAt = nowIso;
    }
    saveStore(store);
    res.json({ log, state: getPublicState() });
  });

  app.post('/api/followup/run-scheduler', async (_req, res) => {
    const result = await runAutomationScheduler(true);
    res.json({ ...result, state: getPublicState() });
  });

  app.post('/api/templates', (req, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const bodyText = typeof req.body?.body === 'string' ? req.body.body.trim() : '';
    const stageTarget =
      req.body?.stageTarget === 'Semua' || ALLOWED_STAGES.includes(req.body?.stageTarget)
        ? req.body.stageTarget
        : 'Semua';

    if (!name || !bodyText) {
      res.status(400).json({ error: 'Nama dan isi template wajib diisi.' });
      return;
    }
    const tpl: MessageTemplate = {
      id: `tpl-${crypto.randomUUID().slice(0, 8)}`,
      name: name.slice(0, 100),
      stageTarget,
      body: bodyText.slice(0, 1500),
      updatedAt: new Date().toISOString(),
    };
    store.templates.unshift(tpl);
    saveStore(store);
    res.status(201).json({ template: tpl, state: getPublicState() });
  });

  app.patch('/api/templates/:id', (req, res) => {
    const tpl = store.templates.find((t) => t.id === req.params.id);
    if (!tpl) {
      res.status(404).json({ error: 'Template tidak ditemukan.' });
      return;
    }
    if (typeof req.body?.name === 'string' && req.body.name.trim()) {
      tpl.name = req.body.name.trim().slice(0, 100);
    }
    if (typeof req.body?.body === 'string' && req.body.body.trim()) {
      tpl.body = req.body.body.trim().slice(0, 1500);
    }
    if (
      req.body?.stageTarget === 'Semua' ||
      ALLOWED_STAGES.includes(req.body?.stageTarget)
    ) {
      tpl.stageTarget = req.body.stageTarget;
    }
    tpl.updatedAt = new Date().toISOString();
    saveStore(store);
    res.json({ template: tpl, state: getPublicState() });
  });

  app.delete('/api/templates/:id', (req, res) => {
    if (store.templates.length <= 1) {
      res.status(400).json({ error: 'Minimal harus tersisa satu template pesan.' });
      return;
    }
    store.templates = store.templates.filter((t) => t.id !== req.params.id);
    saveStore(store);
    res.json({ state: getPublicState() });
  });

  app.post('/api/rules', (req, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const stage: LeadStage = ALLOWED_STAGES.includes(req.body?.stage)
      ? req.body.stage
      : 'Prospek Baru';
    const templateId =
      typeof req.body?.templateId === 'string' ? req.body.templateId : '';
    const delayDays = Math.max(0, Math.min(90, Number(req.body?.delayDays) || 0));
    const delayHours = Math.max(0, Math.min(23, Number(req.body?.delayHours) || 0));
    const maxAttempts = Math.max(1, Math.min(10, Number(req.body?.maxAttempts) || 3));

    if (!name || !store.templates.some((t) => t.id === templateId)) {
      res.status(400).json({ error: 'Nama aturan dan template yang valid wajib diisi.' });
      return;
    }

    const rule: AutomationRule = {
      id: `rule-${crypto.randomUUID().slice(0, 8)}`,
      name: name.slice(0, 100),
      stage,
      delayDays,
      delayHours,
      templateId,
      enabled: req.body?.enabled !== false,
      maxAttempts,
    };
    store.rules.push(rule);
    saveStore(store);
    res.status(201).json({ rule, state: getPublicState() });
  });

  app.patch('/api/rules/:id', (req, res) => {
    const rule = store.rules.find((r) => r.id === req.params.id);
    if (!rule) {
      res.status(404).json({ error: 'Aturan tidak ditemukan.' });
      return;
    }
    if (typeof req.body?.name === 'string' && req.body.name.trim()) {
      rule.name = req.body.name.trim().slice(0, 100);
    }
    if (ALLOWED_STAGES.includes(req.body?.stage)) rule.stage = req.body.stage;
    if (req.body?.delayDays !== undefined) {
      rule.delayDays = Math.max(0, Math.min(90, Number(req.body.delayDays) || 0));
    }
    if (req.body?.delayHours !== undefined) {
      rule.delayHours = Math.max(0, Math.min(23, Number(req.body.delayHours) || 0));
    }
    if (
      typeof req.body?.templateId === 'string' &&
      store.templates.some((t) => t.id === req.body.templateId)
    ) {
      rule.templateId = req.body.templateId;
    }
    if (typeof req.body?.enabled === 'boolean') rule.enabled = req.body.enabled;
    if (req.body?.maxAttempts !== undefined) {
      rule.maxAttempts = Math.max(1, Math.min(10, Number(req.body.maxAttempts) || 3));
    }

    saveStore(store);
    res.json({ rule, state: getPublicState() });
  });

  app.delete('/api/rules/:id', (req, res) => {
    store.rules = store.rules.filter((r) => r.id !== req.params.id);
    saveStore(store);
    res.json({ state: getPublicState() });
  });

  app.patch('/api/settings', async (req, res) => {
    const body = req.body ?? {};
    if (typeof body.schedulerEnabled === 'boolean') {
      store.settings.schedulerEnabled = body.schedulerEnabled;
    }
    if (typeof body.respectWorkingHours === 'boolean') {
      store.settings.respectWorkingHours = body.respectWorkingHours;
    }
    if (body.preferredSendHourStart !== undefined) {
      store.settings.preferredSendHourStart = Math.max(
        0,
        Math.min(23, Number(body.preferredSendHourStart) || 8),
      );
    }
    if (body.preferredSendHourEnd !== undefined) {
      store.settings.preferredSendHourEnd = Math.max(
        1,
        Math.min(24, Number(body.preferredSendHourEnd) || 20),
      );
    }
    if (typeof body.defaultSalesName === 'string' && body.defaultSalesName.trim()) {
      store.settings.defaultSalesName = body.defaultSalesName.trim().slice(0, 80);
    }
    if (ALLOWED_GATEWAYS.includes(body.activeGateway)) {
      store.settings.activeGateway = body.activeGateway;
    }
    if (typeof body.webhookUrl === 'string') {
      try {
        store.settings.webhookUrl = await validateExternalWebhookUrl(body.webhookUrl);
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'URL webhook tidak valid.',
        });
        return;
      }
    }
    saveStore(store);
    res.json({ state: getPublicState() });
  });

  app.post('/api/settings/test-gateway', async (_req, res) => {
    const provider = store.settings.activeGateway;
    const env = getGatewayEnvStatus();
    if (provider === 'wa_link') {
      res.json({
        ok: true,
        message: 'Mode WhatsApp Web (wa.me) siap digunakan langsung tanpa API key eksternal.',
      });
      return;
    }
    if (provider === 'fonnte') {
      res.json({
        ok: env.fonnteConfigured,
        message: env.fonnteConfigured
          ? 'Token Fonnte terdeteksi aman di environment server.'
          : 'Atur WHATSAPP_GATEWAY_TOKEN pada Secrets server untuk mengaktifkan Fonnte.',
      });
      return;
    }
    if (provider === 'meta_cloud') {
      res.json({
        ok: env.metaCloudConfigured,
        message: env.metaCloudConfigured
          ? 'Kredensial Meta WhatsApp Cloud API terdeteksi di server.'
          : 'Atur WHATSAPP_GATEWAY_TOKEN dan WHATSAPP_CLOUD_PHONE_ID pada Secrets server.',
      });
      return;
    }
    if (provider === 'webhook') {
      const url =
        store.settings.webhookUrl?.trim() ||
        process.env.WHATSAPP_WEBHOOK_URL?.trim() ||
        '';
      if (!url) {
        res.status(400).json({
          ok: false,
          message: 'URL Webhook HTTPS belum diatur.',
        });
        return;
      }
      try {
        await validateExternalWebhookUrl(url);
        res.json({
          ok: true,
          message: 'URL Webhook HTTPS valid dan siap menerima payload follow-up.',
        });
      } catch (err) {
        res.status(400).json({
          ok: false,
          message: err instanceof Error ? err.message : 'Webhook tidak valid.',
        });
      }
      return;
    }
  });

  app.post('/api/crm/reset-demo', (_req, res) => {
    store = createSeedData();
    saveStore(store);
    res.json({ state: getPublicState() });
  });

  // Automated background scheduler tick (every 30 seconds)
  setInterval(() => {
    if (store.settings.schedulerEnabled) {
      void runAutomationScheduler(false);
    }
  }, 30_000);

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SapaCRM server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
