export type LeadStage =
  | 'Prospek Baru'
  | 'Penawaran'
  | 'Negosiasi'
  | 'Closing'
  | 'Tidak Aktif';

export type FollowUpStatus =
  | 'Terjadwal'
  | 'Jatuh Tempo'
  | 'Siap Dikirim'
  | 'Terkirim'
  | 'Gagal'
  | 'Nonaktif';

export type GatewayProvider = 'wa_link' | 'fonnte' | 'meta_cloud' | 'webhook';

export interface Contact {
  id: string;
  name: string;
  whatsapp: string;
  company: string;
  product: string;
  dealValue: number;
  stage: LeadStage;
  salesOwner: string;
  notes: string;
  autoFollowUp: boolean;
  followUpStep: number;
  nextFollowUpAt: string | null;
  lastFollowUpAt: string | null;
  followUpStatus: FollowUpStatus;
  templateId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MessageTemplate {
  id: string;
  name: string;
  stageTarget: LeadStage | 'Semua';
  body: string;
  updatedAt: string;
}

export interface AutomationRule {
  id: string;
  name: string;
  stage: LeadStage;
  delayDays: number;
  delayHours: number;
  templateId: string;
  enabled: boolean;
  maxAttempts: number;
}

export interface FollowUpLog {
  id: string;
  contactId: string;
  contactName: string;
  whatsapp: string;
  templateName: string;
  message: string;
  channel: GatewayProvider;
  triggerType: 'Otomatis' | 'Manual';
  status: 'Terkirim' | 'Siap Dikirim' | 'Gagal';
  waUrl: string;
  errorDetail?: string;
  createdAt: string;
}

export interface AutomationSettings {
  schedulerEnabled: boolean;
  preferredSendHourStart: number;
  preferredSendHourEnd: number;
  respectWorkingHours: boolean;
  defaultSalesName: string;
  activeGateway: GatewayProvider;
  webhookUrl: string;
  lastSchedulerRunAt: string | null;
}

export interface GatewayEnvStatus {
  fonnteConfigured: boolean;
  metaCloudConfigured: boolean;
  webhookEnvConfigured: boolean;
}

export interface CrmState {
  contacts: Contact[];
  templates: MessageTemplate[];
  rules: AutomationRule[];
  logs: FollowUpLog[];
  settings: AutomationSettings;
  gatewayEnv: GatewayEnvStatus;
}
