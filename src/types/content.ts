export type ContentStatus = 'active' | 'pending';
export type UserRole = 'admin' | 'user';

export interface ActivityDurationItem {
  activity: string;
  seconds: number;
}

export interface AuthUser {
  id: number;
  username: string;
  email: string;
  role: UserRole;
  loginCount: number;
  logoutCount: number;
  activeSeconds: number;
  activitySeconds?: Record<string, number>;
  lastLoginAt: string | null;
  lastLogoutAt: string | null;
  createdAt: string;
}

export interface ContentAttachment {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  uploadedAt: string;
  storageName: string;
  textPreview?: string;
}

export interface ContentRevision {
  version: number;
  title: string;
  category: string;
  status: ContentStatus;
  description: string | null;
  editedBy: string;
  timestamp: string;
}

export interface WebsiteContent {
  id: number;
  title: string;
  category: string;
  status: ContentStatus;
  description: string | null;
  ownerId?: number;
  ownerUsername?: string;
  ownerEmail?: string;
  attachments?: ContentAttachment[];
  revisions?: ContentRevision[];
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}

export interface ContentFormData {
  title: string;
  category: string;
  status: ContentStatus | '';
  description: string;
}

export interface ValidationErrors {
  title?: string;
  category?: string;
  status?: string;
  description?: string;
}

export type AuditAction =
  | 'register'
  | 'login'
  | 'logout'
  | 'created'
  | 'updated'
  | 'status_changed'
  | 'duplicated'
  | 'deleted'
  | 'restored'
  | 'purged'
  | 'rolled_back'
  | 'ai_assisted'
  | 'category_renamed'
  | 'bulk_updated'
  | 'bulk_deleted'
  | 'admin_credentials_updated'
  | 'credential_inspected';

export interface AuditEvent {
  id: string;
  action: AuditAction;
  userId?: number;
  recordId?: number;
  recordTitle: string;
  details: string;
  actor: string;
  actorUsername?: string;
  activityName?: string;
  durationSeconds?: number;
  timestamp: string;
}

export interface UserActivitySummary {
  userId: number;
  username: string;
  email: string;
  role: UserRole;
  loginCount: number;
  logoutCount: number;
  activeSeconds: number;
  lastLoginAt: string | null;
  lastLogoutAt: string | null;
  activityBreakdown: ActivityDurationItem[];
}

export interface AccessLogEntry {
  id: string;
  userId: number;
  username: string;
  email: string;
  role: UserRole;
  resource: string;
  action: string;
  outcome: 'allowed' | 'denied';
  details: string;
  timestamp: string;
}

export interface AdminUserFileItem extends ContentAttachment {
  recordId: number;
  recordTitle: string;
  recordCategory: string;
  ownerId: number;
  ownerUsername: string;
  ownerEmail: string;
}

export interface AdminUserSummary extends AuthUser {
  credentialSecurity: string;
  notesCount: number;
  activeNotesCount: number;
  pendingNotesCount: number;
  filesCount: number;
  actionsCount: number;
  accessCount: number;
  records: WebsiteContent[];
  files: AdminUserFileItem[];
  recentActivities: AuditEvent[];
  recentAccessLogs: AccessLogEntry[];
}

export interface AdminCredentialInspection {
  userId: number;
  username: string;
  email: string;
  role: UserRole;
  protectionScheme: string;
  decryptedPassword: string | null;
  hashDigestPreview: string;
  note: string;
}

export interface AiDraftResult {
  title: string;
  category: string;
  description: string;
  seoTitle: string;
  metaDescription: string;
  urlSlug: string;
  keywords: string[];
}

export interface AiPageAuditResult {
  readiness: 'Ready to Publish' | 'Needs Expansion' | 'Rewrite Recommended';
  summary: string;
  seoTitle: string;
  metaDescription: string;
  keywords: string[];
  checklist: string[];
  improvedDescription: string;
}

export interface AiCatalogAnalysisResult {
  executiveSummary: string;
  missingSections: {
    title: string;
    category: string;
    rationale: string;
    draftDescription: string;
  }[];
  thinRecords: {
    id: number;
    title: string;
    issue: string;
  }[];
  categoryRecommendations: string[];
}

export type ActiveView =
  | { type: 'index' }
  | { type: 'create' }
  | { type: 'edit'; id: number }
  | { type: 'show'; id: number }
  | { type: 'ai_studio' }
  | { type: 'categories' }
  | { type: 'insights' }
  | { type: 'trash' }
  | { type: 'activity' }
  | { type: 'public_site' }
  | { type: 'admin_users' }
  | { type: 'admin_settings' };

export const DEFAULT_CATEGORIES = [
  'General',
  'Pages',
  'News',
  'Documentation',
  'Blog',
  'Services',
  'Support',
  'Events',
  'Legal',
  'Policies',
  'Guides',
];
