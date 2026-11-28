/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Clock,
  FileText,
  History,
  Menu,
  MessageSquare,
  Plus,
  Settings,
  Upload,
  Users,
  WifiOff,
  Workflow,
  X,
} from 'lucide-react';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { PWAInstallButton } from './components/PWAInstallButton';
import type {
  AutomationRule,
  AutomationSettings,
  Contact,
  CrmState,
  LeadStage,
} from './types';
import { CrmTableView } from './components/CrmTableView';
import { FollowUpQueueView } from './components/FollowUpQueueView';
import { TemplatesView } from './components/TemplatesView';
import { AutomationRulesView } from './components/AutomationRulesView';
import { LogsView } from './components/LogsView';
import { GatewaySettingsView } from './components/GatewaySettingsView';
import { ContactDrawer } from './components/ContactDrawer';
import { AddContactModal } from './components/AddContactModal';
import { ImportCsvModal } from './components/ImportCsvModal';

type NavTab =
  | 'crm'
  | 'queue'
  | 'rules'
  | 'templates'
  | 'logs'
  | 'gateway';

const NAV_ITEMS: Array<{
  id: NavTab;
  label: string;
  breadcrumb: string;
  icon: typeof Users;
}> = [
  { id: 'crm', label: 'Data CRM', breadcrumb: 'Data CRM', icon: Users },
  {
    id: 'queue',
    label: 'Antrian Follow-Up',
    breadcrumb: 'Antrian Follow-Up',
    icon: Clock,
  },
  {
    id: 'rules',
    label: 'Aturan Otomatis',
    breadcrumb: 'Aturan Otomatis',
    icon: Workflow,
  },
  {
    id: 'templates',
    label: 'Template Pesan',
    breadcrumb: 'Template Pesan',
    icon: FileText,
  },
  {
    id: 'logs',
    label: 'Riwayat Pengiriman',
    breadcrumb: 'Riwayat Pengiriman',
    icon: History,
  },
  {
    id: 'gateway',
    label: 'Integrasi WhatsApp',
    breadcrumb: 'Integrasi WhatsApp',
    icon: Settings,
  },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('crm');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [crmState, setCrmState] = useState<CrmState | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [toast, setToast] = useState<{
    text: string;
    tone: 'ok' | 'err';
  } | null>(null);

  const [selectedContactId, setSelectedContactId] = useState<string | null>(null);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);

  const isOnline = useOnlineStatus();

  const notify = useCallback((text: string, tone: 'ok' | 'err' = 'ok') => {
    setToast({ text, tone });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  const fetchState = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const resp = await fetch('/api/crm/state');
      if (!resp.ok) throw new Error('Gagal memuat data CRM.');
      const data = (await resp.json()) as CrmState;
      setCrmState(data);
      setErrorMessage(null);
      try {
        localStorage.setItem('sapacrm_offline_cache', JSON.stringify(data));
      } catch {
        // Ignore storage quota errors
      }
    } catch (err) {
      try {
        const cached = localStorage.getItem('sapacrm_offline_cache');
        if (cached) {
          setCrmState(JSON.parse(cached) as CrmState);
          setErrorMessage(null);
          return;
        }
      } catch {
        // Ignore parse error
      }
      setErrorMessage(
        err instanceof Error ? err.message : 'Terjadi kesalahan memuat data.',
      );
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchState(false);
    const interval = setInterval(() => {
      void fetchState(true);
    }, 25_000);
    return () => clearInterval(interval);
  }, [fetchState]);

  const apiCall = async <T,>(
    url: string,
    options?: RequestInit,
  ): Promise<T> => {
    const resp = await fetch(url, {
      headers: { 'Content-Type': 'application/json' },
      ...options,
    });
    const data = await resp.json();
    if (!resp.ok) {
      throw new Error(data?.error || 'Permintaan gagal diproses.');
    }
    if (data?.state) {
      setCrmState(data.state as CrmState);
    }
    return data as T;
  };

  const selectedContact = useMemo(() => {
    if (!crmState || !selectedContactId) return null;
    return crmState.contacts.find((c) => c.id === selectedContactId) ?? null;
  }, [crmState, selectedContactId]);

  const queueBadgeCount = useMemo(() => {
    if (!crmState) return 0;
    const readyLogs = crmState.logs.filter(
      (l) => l.status === 'Siap Dikirim',
    ).length;
    const dueContacts = crmState.contacts.filter(
      (c) => c.followUpStatus === 'Jatuh Tempo',
    ).length;
    return readyLogs + dueContacts;
  }, [crmState]);

  const handleToggleAuto = async (contact: Contact) => {
    try {
      await apiCall(`/api/contacts/${contact.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ autoFollowUp: !contact.autoFollowUp }),
      });
      notify(
        !contact.autoFollowUp
          ? `Follow-up otomatis diaktifkan untuk ${contact.name}.`
          : `Follow-up otomatis dijeda untuk ${contact.name}.`,
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal memperbarui.', 'err');
    }
  };

  const handleChangeStage = async (contact: Contact, stage: LeadStage) => {
    try {
      await apiCall(`/api/contacts/${contact.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ stage }),
      });
      notify(`Tahap ${contact.name} diubah ke ${stage}.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal mengubah tahap.', 'err');
    }
  };

  const handleSendFollowUp = async (
    contact: Contact,
    customMessage?: string,
  ) => {
    try {
      const res = await apiCall<{ log: { status: string; errorDetail?: string } }>(
        `/api/followup/send/${contact.id}`,
        {
          method: 'POST',
          body: JSON.stringify({
            triggerType: 'Manual',
            customMessage,
          }),
        },
      );
      if (res.log.status === 'Gagal') {
        notify(res.log.errorDetail || 'Pengiriman gagal.', 'err');
      } else {
        notify(`Follow-up untuk ${contact.name} berhasil dicatat.`);
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal mengirim follow-up.', 'err');
    }
  };

  const handleConfirmWaQueue = async (logId: string) => {
    try {
      await apiCall(`/api/followup/confirm-wa/${logId}`, { method: 'POST' });
      notify('Follow-up ditandai terkirim dan jadwal berikutnya diperbarui.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal memperbarui antrian.', 'err');
    }
  };

  const handleRunScheduler = async () => {
    try {
      const res = await apiCall<{ processed: number }>(
        '/api/followup/run-scheduler',
        { method: 'POST' },
      );
      notify(
        res.processed > 0
          ? `${res.processed} prospek jatuh tempo diproses ke WhatsApp.`
          : 'Tidak ada prospek yang jatuh tempo saat ini.',
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal menjalankan scheduler.', 'err');
    }
  };

  const handleBulkAction = async (
    ids: string[],
    action: 'enable_auto' | 'disable_auto' | 'delete' | 'dispatch_now' | 'change_stage',
    stage?: LeadStage,
  ) => {
    try {
      await apiCall('/api/contacts/bulk', {
        method: 'POST',
        body: JSON.stringify({ ids, action, stage }),
      });
      notify(`Aksi massal diterapkan pada ${ids.length} prospek.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Aksi massal gagal.', 'err');
    }
  };

  const handleSaveContact = async (id: string, patch: Partial<Contact>) => {
    await apiCall(`/api/contacts/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    notify('Data prospek berhasil diperbarui.');
  };

  const handleDeleteContact = async (id: string) => {
    await apiCall(`/api/contacts/${id}`, { method: 'DELETE' });
    notify('Prospek dihapus dari CRM.');
  };

  const handleCreateContact = async (payload: {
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
  }) => {
    await apiCall('/api/contacts', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    notify(`Prospek ${payload.name} ditambahkan ke CRM.`);
  };

  const handleImportCsv = async (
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
  ) => {
    const res = await apiCall<{ importedCount: number }>(
      '/api/contacts/import',
      {
        method: 'POST',
        body: JSON.stringify({ contacts: rows }),
      },
    );
    notify(`${res.importedCount} prospek berhasil diimpor ke CRM.`);
  };

  const handleCreateTemplate = async (payload: {
    name: string;
    stageTarget: LeadStage | 'Semua';
    body: string;
  }) => {
    await apiCall('/api/templates', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    notify('Template pesan baru disimpan.');
  };

  const handleUpdateTemplate = async (
    id: string,
    payload: { name: string; stageTarget: LeadStage | 'Semua'; body: string },
  ) => {
    await apiCall(`/api/templates/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    notify('Template pesan diperbarui.');
  };

  const handleDeleteTemplate = async (id: string) => {
    try {
      await apiCall(`/api/templates/${id}`, { method: 'DELETE' });
      notify('Template pesan dihapus.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal menghapus template.', 'err');
    }
  };

  const handleUpdateSettings = async (patch: Partial<AutomationSettings>) => {
    await apiCall('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    notify('Pengaturan otomasi diperbarui.');
  };

  const handleCreateRule = async (payload: Omit<AutomationRule, 'id'>) => {
    await apiCall('/api/rules', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    notify('Aturan follow-up otomatis ditambahkan.');
  };

  const handleToggleRule = async (rule: AutomationRule) => {
    await apiCall(`/api/rules/${rule.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ enabled: !rule.enabled }),
    });
    notify(
      !rule.enabled
        ? `Aturan "${rule.name}" diaktifkan.`
        : `Aturan "${rule.name}" dinonaktifkan.`,
    );
  };

  const handleDeleteRule = async (id: string) => {
    await apiCall(`/api/rules/${id}`, { method: 'DELETE' });
    notify('Aturan otomatis dihapus.');
  };

  const handleTestGateway = async () => {
    try {
      return await apiCall<{ ok: boolean; message: string }>(
        '/api/settings/test-gateway',
        { method: 'POST' },
      );
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : 'Pengujian gagal.',
      };
    }
  };

  const handleResetDemo = async () => {
    await apiCall('/api/crm/reset-demo', { method: 'POST' });
    notify('Data contoh CRM berhasil dipulihkan.');
  };

  const activeNavItem = NAV_ITEMS.find((n) => n.id === activeTab) ?? NAV_ITEMS[0];

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full">
      <div className="h-16 px-6 border-b border-slate-200 flex items-center justify-between">
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            setActiveTab('crm');
          }}
          className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
        >
          SapaCRM
        </a>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-1.5 text-slate-500 hover:text-slate-800 cursor-pointer"
          aria-label="Tutup menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveTab(item.id);
                setMobileMenuOpen(false);
              }}
              className={`w-full h-10 px-3 rounded-md text-sm font-medium flex items-center justify-between transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                isActive
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-200/60 hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </span>
              {item.id === 'queue' && queueBadgeCount > 0 && (
                <span
                  className={`font-mono text-xs tabular-nums ${
                    isActive ? 'text-emerald-300' : 'text-amber-700 font-semibold'
                  }`}
                >
                  {queueBadgeCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {crmState && (
        <div className="p-4 border-t border-slate-200 space-y-3 text-xs">
          <PWAInstallButton compact />
          <div className="flex items-center justify-between text-slate-700 font-medium">
            <span className="flex items-center gap-1.5">
              <MessageSquare className="w-3.5 h-3.5 text-emerald-700" />
              <span>Scheduler WA</span>
            </span>
            <span
              className={
                crmState.settings.schedulerEnabled
                  ? 'text-emerald-700'
                  : 'text-slate-500'
              }
            >
              {crmState.settings.schedulerEnabled ? 'Aktif' : 'Dijeda'}
            </span>
          </div>
          <div className="text-slate-500 truncate">
            Sales: {crmState.settings.defaultSalesName}
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-64 shrink-0 bg-slate-100 border-r border-slate-200 flex-col sticky top-0 h-screen">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-64 max-w-[80vw] bg-slate-100 border-r border-slate-200 h-full z-10">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar Contract: Breadcrumb on left, max 2 single-line actions on right */}
        <header className="h-14 lg:h-16 px-4 sm:px-8 bg-white border-b border-slate-200 flex items-center justify-between gap-3 sticky top-0 z-30">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka navigasi"
              className="lg:hidden min-h-[44px] min-w-[44px] -ml-2 flex items-center justify-center text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm text-slate-500 truncate">
              <span className="hidden sm:inline">Ruang Kerja</span>
              <span className="hidden sm:inline mx-2 text-slate-300" aria-hidden="true">
                /
              </span>
              <span className="font-semibold text-slate-900">
                {activeNavItem.breadcrumb}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden sm:block">
              <PWAInstallButton />
            </div>
            <button
              type="button"
              onClick={() => setImportModalOpen(true)}
              className="h-9 px-3 text-xs font-medium border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 rounded-md inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Impor CSV</span>
            </button>
            <button
              type="button"
              onClick={() => setAddModalOpen(true)}
              className="h-9 px-3.5 text-xs font-medium bg-emerald-700 hover:bg-emerald-800 text-white rounded-md inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah</span>
            </button>
          </div>
        </header>

        {/* Offline Connectivity Notice */}
        {!isOnline && (
          <div className="px-4 sm:px-8 pt-3">
            <div className="px-4 py-2 rounded-md border border-amber-300 bg-amber-50 text-amber-900 text-xs font-medium flex items-center gap-2">
              <WifiOff className="w-3.5 h-3.5 shrink-0" />
              <span>Mode Offline — Menampilkan data CRM terakhir yang tersimpan di perangkat.</span>
            </div>
          </div>
        )}

        {/* Inline Toast Banner */}
        {toast && (
          <div className="px-4 sm:px-8 pt-4">
            <div
              role="status"
              className={`px-4 py-2.5 rounded-md border text-xs font-medium flex items-center justify-between ${
                toast.tone === 'ok'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-red-50 border-red-200 text-red-900'
              }`}
            >
              <span>{toast.text}</span>
              <button
                type="button"
                onClick={() => setToast(null)}
                className="ml-4 text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        )}

        {/* Viewport Content */}
        <main className="flex-1 p-4 pb-20 lg:p-8 max-w-[1400px] w-full mx-auto">
          {errorMessage && !crmState ? (
            <div className="bg-white border border-red-200 rounded-lg p-6 text-center space-y-3">
              <p className="text-sm font-medium text-red-800">{errorMessage}</p>
              <button
                type="button"
                onClick={() => void fetchState(false)}
                className="h-9 px-4 text-xs font-medium bg-slate-900 text-white rounded-md cursor-pointer"
              >
                Muat Ulang Data
              </button>
            </div>
          ) : activeTab === 'crm' ? (
            <CrmTableView
              contacts={crmState?.contacts ?? []}
              templates={crmState?.templates ?? []}
              settings={
                crmState?.settings ?? {
                  schedulerEnabled: true,
                  preferredSendHourStart: 8,
                  preferredSendHourEnd: 20,
                  respectWorkingHours: false,
                  defaultSalesName: 'Tim Sales',
                  activeGateway: 'wa_link',
                  webhookUrl: '',
                  lastSchedulerRunAt: null,
                }
              }
              loading={loading}
              onSelectContact={(c) => setSelectedContactId(c.id)}
              onToggleAuto={handleToggleAuto}
              onChangeStage={handleChangeStage}
              onSendFollowUp={(c) => handleSendFollowUp(c)}
              onBulkAction={handleBulkAction}
              onRunScheduler={handleRunScheduler}
              onOpenAddModal={() => setAddModalOpen(true)}
            />
          ) : activeTab === 'queue' && crmState ? (
            <FollowUpQueueView
              contacts={crmState.contacts}
              logs={crmState.logs}
              templates={crmState.templates}
              settings={crmState.settings}
              onRunScheduler={handleRunScheduler}
              onConfirmWaQueue={handleConfirmWaQueue}
              onSendFollowUp={(c) => handleSendFollowUp(c)}
              onSelectContact={(c) => setSelectedContactId(c.id)}
            />
          ) : activeTab === 'rules' && crmState ? (
            <AutomationRulesView
              rules={crmState.rules}
              templates={crmState.templates}
              settings={crmState.settings}
              onUpdateSettings={handleUpdateSettings}
              onCreateRule={handleCreateRule}
              onToggleRule={handleToggleRule}
              onDeleteRule={handleDeleteRule}
              onRunScheduler={handleRunScheduler}
            />
          ) : activeTab === 'templates' && crmState ? (
            <TemplatesView
              templates={crmState.templates}
              contacts={crmState.contacts}
              settings={crmState.settings}
              onCreateTemplate={handleCreateTemplate}
              onUpdateTemplate={handleUpdateTemplate}
              onDeleteTemplate={handleDeleteTemplate}
            />
          ) : activeTab === 'logs' && crmState ? (
            <LogsView
              logs={crmState.logs}
              onConfirmWaQueue={handleConfirmWaQueue}
            />
          ) : activeTab === 'gateway' && crmState ? (
            <GatewaySettingsView
              settings={crmState.settings}
              gatewayEnv={crmState.gatewayEnv}
              onUpdateSettings={handleUpdateSettings}
              onTestGateway={handleTestGateway}
              onResetDemo={handleResetDemo}
            />
          ) : null}
        </main>
      </div>

      {/* Drawers & Modals */}
      <ContactDrawer
        contact={selectedContact}
        templates={crmState?.templates ?? []}
        logs={crmState?.logs ?? []}
        settings={
          crmState?.settings ?? {
            schedulerEnabled: true,
            preferredSendHourStart: 8,
            preferredSendHourEnd: 20,
            respectWorkingHours: false,
            defaultSalesName: 'Tim Sales',
            activeGateway: 'wa_link',
            webhookUrl: '',
            lastSchedulerRunAt: null,
          }
        }
        onClose={() => setSelectedContactId(null)}
        onSaveContact={handleSaveContact}
        onDeleteContact={handleDeleteContact}
        onSendFollowUp={handleSendFollowUp}
      />

      <AddContactModal
        open={addModalOpen}
        templates={crmState?.templates ?? []}
        defaultSalesName={crmState?.settings.defaultSalesName ?? 'Tim Sales'}
        onClose={() => setAddModalOpen(false)}
        onCreate={handleCreateContact}
      />

      <ImportCsvModal
        open={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        onImport={handleImportCsv}
      />

      {/* Android Fixed Bottom Tab Bar (< 1024px) */}
      <nav
        aria-label="Navigasi Android"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-4 h-14 pb-[env(safe-area-inset-bottom)]"
      >
        <button
          type="button"
          onClick={() => setActiveTab('crm')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium cursor-pointer ${
            activeTab === 'crm' ? 'text-emerald-800' : 'text-slate-500'
          }`}
        >
          <Users className="w-5 h-5" />
          <span>CRM</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('queue')}
          className={`relative flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium cursor-pointer ${
            activeTab === 'queue' ? 'text-emerald-800' : 'text-slate-500'
          }`}
        >
          <Clock className="w-5 h-5" />
          <span>
            Antrian{queueBadgeCount > 0 ? ` (${queueBadgeCount})` : ''}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('rules')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium cursor-pointer ${
            activeTab === 'rules' ? 'text-emerald-800' : 'text-slate-500'
          }`}
        >
          <Workflow className="w-5 h-5" />
          <span>Otomatis</span>
        </button>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium cursor-pointer ${
            activeTab === 'templates' ||
            activeTab === 'logs' ||
            activeTab === 'gateway'
              ? 'text-emerald-800'
              : 'text-slate-500'
          }`}
        >
          <Menu className="w-5 h-5" />
          <span>Menu</span>
        </button>
      </nav>
    </div>
  );
}
