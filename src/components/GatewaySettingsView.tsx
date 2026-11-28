import { useState } from 'react';
import { CheckCircle2, RotateCcw } from 'lucide-react';
import type {
  AutomationSettings,
  GatewayEnvStatus,
  GatewayProvider,
} from '../types';

interface GatewaySettingsViewProps {
  settings: AutomationSettings;
  gatewayEnv: GatewayEnvStatus;
  onUpdateSettings: (patch: Partial<AutomationSettings>) => Promise<void>;
  onTestGateway: () => Promise<{ ok: boolean; message: string }>;
  onResetDemo: () => Promise<void>;
}

const PROVIDERS: Array<{
  id: GatewayProvider;
  title: string;
  subtitle: string;
  detail: string;
}> = [
  {
    id: 'wa_link',
    title: 'WhatsApp Web / Aplikasi Desktop (wa.me 1-Klik)',
    subtitle: 'Langsung siap pakai tanpa API key berbayar',
    detail:
      'Scheduler menyiapkan antrian pesan personal otomatis sesuai jadwal H+1/H+3. Anda cukup klik Kirim WA untuk membuka chat dengan teks terisi otomatis.',
  },
  {
    id: 'fonnte',
    title: 'Fonnte WhatsApp Gateway API',
    subtitle: 'Pengiriman otomatis penuh di latar belakang',
    detail:
      'Mengirim pesan WhatsApp secara otomatis tanpa klik manual menggunakan endpoint api.fonnte.com. Token API disimpan aman di environment server (WHATSAPP_GATEWAY_TOKEN).',
  },
  {
    id: 'meta_cloud',
    title: 'Meta WhatsApp Business Cloud API',
    subtitle: 'API resmi WhatsApp Business Platform',
    detail:
      'Cocok untuk skala enterprise resmi. Memerlukan WHATSAPP_GATEWAY_TOKEN dan WHATSAPP_CLOUD_PHONE_ID pada konfigurasi Secrets server.',
  },
  {
    id: 'webhook',
    title: 'Webhook HTTPS Kustom (n8n / Make / Gateway Internal)',
    subtitle: 'Kirim JSON payload ke server otomasi Anda',
    detail:
      'Setiap follow-up yang jatuh tempo dikirim ke URL HTTPS eksternal pilihan Anda dengan payload nama, nomor WA, tahap, dan isi pesan.',
  },
];

export function GatewaySettingsView({
  settings,
  gatewayEnv,
  onUpdateSettings,
  onTestGateway,
  onResetDemo,
}: GatewaySettingsViewProps) {
  const [defaultSalesName, setDefaultSalesName] = useState(
    settings.defaultSalesName,
  );
  const [webhookUrl, setWebhookUrl] = useState(settings.webhookUrl);
  const [activeGateway, setActiveGateway] = useState<GatewayProvider>(
    settings.activeGateway,
  );
  const [saving, setSaving] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setTestResult(null);
    try {
      await onUpdateSettings({
        defaultSalesName: defaultSalesName.trim() || 'Tim Sales',
        activeGateway,
        webhookUrl: webhookUrl.trim(),
      });
      setTestResult({ ok: true, message: 'Pengaturan gateway berhasil disimpan.' });
    } catch (err) {
      setTestResult({
        ok: false,
        message: err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    const res = await onTestGateway();
    setTestResult(res);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <form
        onSubmit={handleSave}
        className="lg:col-span-8 bg-white border border-slate-200 rounded-lg p-6 space-y-6"
      >
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Integrasi Kanal Pengiriman WhatsApp
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Pilih metode pengiriman follow-up. Kredensial API hanya dibaca di sisi server dan tidak pernah dikirim ke browser.
          </p>
        </div>

        <div className="space-y-3">
          {PROVIDERS.map((p) => {
            const selected = activeGateway === p.id;
            const envReady =
              p.id === 'wa_link' ||
              (p.id === 'fonnte' && gatewayEnv.fonnteConfigured) ||
              (p.id === 'meta_cloud' && gatewayEnv.metaCloudConfigured) ||
              (p.id === 'webhook' &&
                (Boolean(webhookUrl.trim()) || gatewayEnv.webhookEnvConfigured));

            return (
              <label
                key={p.id}
                className={`block p-4 border rounded-lg cursor-pointer transition-colors ${
                  selected
                    ? 'border-emerald-700 bg-emerald-50/30'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-start gap-3">
                  <input
                    type="radio"
                    name="gatewayProvider"
                    checked={selected}
                    onChange={() => setActiveGateway(p.id)}
                    className="mt-1 text-emerald-700 focus:ring-emerald-700"
                  />
                  <div className="flex-1 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900">
                        {p.title}
                      </span>
                      <span
                        className={`text-xs font-medium ${
                          envReady ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {envReady ? 'Siap Terhubung' : 'Perlu Konfigurasi Server'}
                      </span>
                    </div>
                    <div className="text-xs font-medium text-slate-600">
                      {p.subtitle}
                    </div>
                    <p className="text-xs text-slate-500 leading-relaxed">
                      {p.detail}
                    </p>
                  </div>
                </div>
              </label>
            );
          })}
        </div>

        {activeGateway === 'webhook' && (
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              URL Webhook HTTPS Tujuan
            </label>
            <input
              type="url"
              placeholder="https://hook.domain-anda.com/whatsapp-followup"
              value={webhookUrl}
              onChange={(e) => setWebhookUrl(e.target.value)}
              className="w-full h-10 px-3 text-sm font-mono border border-slate-200 rounded-md focus:outline-none focus:border-emerald-700"
            />
            <p className="mt-1 text-xs text-slate-500">
              Hanya URL HTTPS publik yang diizinkan demi keamanan jaringan server.
            </p>
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Nama Sales Default (Variabel {'{sales}'})
          </label>
          <input
            type="text"
            value={defaultSalesName}
            onChange={(e) => setDefaultSalesName(e.target.value)}
            className="w-full sm:w-80 h-10 px-3 text-sm border border-slate-200 rounded-md focus:outline-none focus:border-emerald-700"
          />
        </div>

        {testResult && (
          <div
            className={`p-3 rounded-md border text-xs flex items-center gap-2 ${
              testResult.ok
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-red-50 border-red-200 text-red-900'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{testResult.message}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button
            type="submit"
            disabled={saving}
            className="h-10 px-4 text-xs font-medium bg-emerald-700 hover:bg-emerald-800 text-white rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            {saving ? 'Menyimpan...' : 'Simpan Konfigurasi'}
          </button>
          <button
            type="button"
            onClick={() => void handleTest()}
            className="h-10 px-4 text-xs font-medium border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Uji Kesiapan Gateway
          </button>
        </div>
      </form>

      <div className="lg:col-span-4 space-y-4">
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900">
            Status Environment Server
          </h3>
          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
              <span className="font-mono text-slate-600">WHATSAPP_GATEWAY_TOKEN</span>
              <span
                className={
                  gatewayEnv.fonnteConfigured
                    ? 'text-emerald-700 font-medium'
                    : 'text-slate-400'
                }
              >
                {gatewayEnv.fonnteConfigured ? 'Terpasang' : 'Belum diisi'}
              </span>
            </div>
            <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
              <span className="font-mono text-slate-600">WHATSAPP_CLOUD_PHONE_ID</span>
              <span
                className={
                  gatewayEnv.metaCloudConfigured
                    ? 'text-emerald-700 font-medium'
                    : 'text-slate-400'
                }
              >
                {gatewayEnv.metaCloudConfigured ? 'Terpasang' : 'Belum diisi'}
              </span>
            </div>
            <div className="flex items-center justify-between py-1.5">
              <span className="font-mono text-slate-600">WHATSAPP_WEBHOOK_URL</span>
              <span
                className={
                  gatewayEnv.webhookEnvConfigured
                    ? 'text-emerald-700 font-medium'
                    : 'text-slate-400'
                }
              >
                {gatewayEnv.webhookEnvConfigured ? 'Terpasang' : 'Belum diisi'}
              </span>
            </div>
          </div>
          <p className="text-xs text-slate-500 leading-relaxed">
            Untuk mengirim pesan di latar belakang via Fonnte atau Meta Cloud, tambahkan variabel tersebut pada panel Secrets lingkungan aplikasi.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900">
            Data Contoh Workspace
          </h3>
          <p className="text-xs text-slate-500">
            Kembalikan data prospek contoh, template, dan jadwal awal jika ingin menguji ulang dari kondisi awal.
          </p>
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="h-9 px-3.5 text-xs font-medium border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-md inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Data Contoh</span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setConfirmReset(false);
                  void onResetDemo();
                }}
                className="h-9 px-3 text-xs font-medium bg-red-700 hover:bg-red-800 text-white rounded-md cursor-pointer"
              >
                Ya, Reset Sekarang
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="h-9 px-3 text-xs font-medium border border-slate-200 bg-white text-slate-700 rounded-md cursor-pointer"
              >
                Batal
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
