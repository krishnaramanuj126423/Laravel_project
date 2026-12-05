import type {
  AgentStepTrace,
  AiAgentAuditFinding,
  AiAgentTaskKind,
  AiCacheStats,
  AiStreamEvent,
  AuditEvent,
  ClientWebsite,
  HeroLayoutStyle,
  LayoutFormat,
  PremiumGenerationSpec,
  ReferenceSiteInspection,
  SiteMode,
  UserAccount,
  WebsiteContent,
  WebsiteInquiry,
  WebsiteTemplateId,
  WebsiteThemeConfig,
  WorkspaceAgentAction,
} from '../types/cms';

export interface BootstrapStatus {
  adminConfigured: boolean;
  envAdminConfigured: boolean;
  liveSites: Array<{
    slug: string;
    companyName: string;
    templateId: WebsiteTemplateId;
    siteMode?: SiteMode;
  }>;
}

export interface AiCopySuggestion {
  tagline?: string;
  heroHeadline?: string;
  heroSubheadline?: string;
  aboutHeading?: string;
  aboutBody?: string;
}

export interface AiGeneratedWebsiteBlueprint {
  siteMode: SiteMode;
  templateId: WebsiteTemplateId;
  creativeConcept: string;
  themeConfig: WebsiteThemeConfig;
  content: WebsiteContent;
  agentTrace?: AgentStepTrace[];
  strategySummary?: {
    targetAudience: string;
    conversionGoal: string;
    brandVoice: string;
    designArchetype: string;
    designStyle?: string;
    colorPalette?: string;
    structuralLayout?: LayoutFormat;
    heroLayout?: HeroLayoutStyle;
    interactiveFeatures: string[];
    seoKeywords: string[];
  };
}

export interface AiAgentTaskResult {
  taskKind: AiAgentTaskKind;
  summary: string;
  executedTasks: string[];
  agentTrace: AgentStepTrace[];
  auditScore?: number;
  auditFindings?: AiAgentAuditFinding[];
  cacheHit?: boolean;
  updatedFields: {
    siteMode?: SiteMode;
    creativeConcept?: string;
    themeConfig?: WebsiteThemeConfig;
    content?: WebsiteContent;
  };
}

async function apiFetch<T>(
  url: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const timeoutMs = url.startsWith('/api/ai/') ? 130_000 : 20_000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let res: Response;
  try {
    res = await fetch(url, {
      ...options,
      headers,
      signal: options.signal || controller.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error(
        url.startsWith('/api/ai/')
          ? 'AI generation took longer than expected. Please retry.'
          : 'Request timed out. Please try again.'
      );
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }

  const text = await res.text();
  let data: Record<string, unknown> = {};
  try {
    data = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    data = {};
  }

  if (!res.ok) {
    const msg =
      typeof data.error === 'string' && data.error
        ? data.error
        : `Request failed (${res.status})`;
    throw new Error(msg);
  }

  return data as T;
}

export function getBootstrapStatus(): Promise<BootstrapStatus> {
  return apiFetch<BootstrapStatus>('/api/auth/bootstrap-status');
}

export function setupAdminAccount(payload: {
  username: string;
  email: string;
  companyName: string;
  password: string;
}): Promise<{ token: string; user: UserAccount }> {
  return apiFetch('/api/auth/setup-agency', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function loginAdminAccount(payload: {
  identifier: string;
  password: string;
}): Promise<{ token: string; user: UserAccount }> {
  return apiFetch('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function fetchCurrentUser(
  token: string
): Promise<{ user: UserAccount }> {
  return apiFetch('/api/auth/me', {}, token);
}

export function fetchPublicSite(
  slug: string,
  token?: string | null
): Promise<{
  website: Pick<
    ClientWebsite,
    | 'id'
    | 'slug'
    | 'siteMode'
    | 'templateId'
    | 'creativeConcept'
    | 'status'
    | 'themeConfig'
    | 'content'
    | 'updatedAt'
  >;
}> {
  return apiFetch(
    `/api/public/sites/${encodeURIComponent(slug)}`,
    {},
    token || undefined
  );
}

export function submitPublicInquiry(
  slug: string,
  payload: { senderName: string; senderEmail: string; message: string }
): Promise<{ inquiry: WebsiteInquiry }> {
  return apiFetch(`/api/public/sites/${encodeURIComponent(slug)}/inquiries`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function fetchWebsites(
  token: string
): Promise<{ websites: ClientWebsite[] }> {
  return apiFetch('/api/websites', {}, token);
}

export function createClientWebsite(
  token: string,
  payload: {
    companyName: string;
    siteMode: SiteMode;
    templateId: WebsiteTemplateId;
    status: 'live' | 'draft';
    slug?: string;
    creativeConcept?: string;
    themeConfig?: WebsiteThemeConfig;
    content?: WebsiteContent;
  }
): Promise<{ website: ClientWebsite }> {
  return apiFetch(
    '/api/websites',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    token
  );
}

export function updateWebsiteAsAdmin(
  token: string,
  websiteId: number,
  payload: {
    slug?: string;
    siteMode?: SiteMode;
    templateId?: WebsiteTemplateId;
    creativeConcept?: string;
    status?: 'live' | 'draft';
    themeConfig?: WebsiteThemeConfig;
    content?: WebsiteContent;
    revisionNote?: string;
  }
): Promise<{ website: ClientWebsite }> {
  return apiFetch(
    `/api/websites/${websiteId}/agency`,
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    },
    token
  );
}

export function rollbackWebsiteRevision(
  token: string,
  websiteId: number,
  revisionId: string
): Promise<{ website: ClientWebsite }> {
  return apiFetch(
    `/api/websites/${websiteId}/rollback`,
    {
      method: 'POST',
      body: JSON.stringify({ revisionId }),
    },
    token
  );
}

export function toggleInquiryStatus(
  token: string,
  websiteId: number,
  inquiryId: string
): Promise<{ website: ClientWebsite }> {
  return apiFetch(
    `/api/websites/${websiteId}/inquiries/${encodeURIComponent(inquiryId)}`,
    {
      method: 'PATCH',
    },
    token
  );
}

export function deleteWebsite(
  token: string,
  websiteId: number
): Promise<{ deletedId: number }> {
  return apiFetch(
    `/api/websites/${websiteId}`,
    {
      method: 'DELETE',
    },
    token
  );
}

export function updateAdminProfile(
  token: string,
  payload: {
    currentPassword: string;
    username?: string;
    email?: string;
    companyName?: string;
    newPassword?: string;
  }
): Promise<{ user: UserAccount }> {
  return apiFetch(
    '/api/agency/profile',
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    },
    token
  );
}

export function fetchAuditLogs(
  token: string
): Promise<{ auditLogs: AuditEvent[] }> {
  return apiFetch('/api/audit-logs', {}, token);
}

class StreamPrematureEndError extends Error {
  constructor(message = 'AI stream ended before returning a completed build.') {
    super(message);
    this.name = 'StreamPrematureEndError';
  }
}

async function streamAiSse<T>(
  url: string,
  body: unknown,
  token: string,
  onEvent?: (event: AiStreamEvent) => void
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 180_000);

  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } catch (err) {
    clearTimeout(timer);
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('AI streaming took longer than expected. Please retry.');
    }
    throw err;
  }

  if (!res.ok) {
    clearTimeout(timer);
    const errText = await res.text();
    let msg = `Request failed (${res.status})`;
    try {
      const parsed = JSON.parse(errText) as Record<string, unknown>;
      if (typeof parsed.error === 'string' && parsed.error) msg = parsed.error;
    } catch {
      // ignore non-json
    }
    throw new Error(msg);
  }

  if (!res.body) {
    clearTimeout(timer);
    throw new StreamPrematureEndError('Streaming response body unavailable.');
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let finalResult: T | undefined;
  let streamError: string | null = null;

  const processFrames = (chunkStr: string) => {
    buffer += chunkStr.replace(/\r\n/g, '\n');
    let sepIdx = buffer.indexOf('\n\n');
    while (sepIdx !== -1) {
      const frame = buffer.slice(0, sepIdx);
      buffer = buffer.slice(sepIdx + 2);
      const dataLines = frame
        .split('\n')
        .filter((l) => l.startsWith('data:'))
        .map((l) => l.slice(5).trimStart());
      if (dataLines.length > 0) {
        try {
          const ev = JSON.parse(dataLines.join('\n')) as AiStreamEvent;
          onEvent?.(ev);
          if (ev.type === 'result') {
            finalResult = ev.payload as T;
          } else if (ev.type === 'error') {
            streamError = ev.error || 'AI streaming failed.';
          }
        } catch {
          // ignore partial/malformed heartbeat frame
        }
      }
      sepIdx = buffer.indexOf('\n\n');
    }
  };

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value) {
        processFrames(decoder.decode(value, { stream: true }));
      }
    }
    processFrames(decoder.decode());
    if (buffer.trim()) {
      processFrames('\n\n');
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('AI streaming took longer than expected. Please retry.');
    }
    if (finalResult === undefined && !streamError) {
      throw new StreamPrematureEndError(
        err instanceof Error ? err.message : 'AI stream interrupted.'
      );
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }

  if (streamError) {
    throw new Error(streamError);
  }
  if (finalResult === undefined) {
    throw new StreamPrematureEndError();
  }
  return finalResult;
}

export function suggestWebsiteCopy(
  token: string,
  payload: { companyName: string; industry: string; notes: string }
): Promise<{ suggestion: AiCopySuggestion; cacheHit?: boolean }> {
  return apiFetch(
    '/api/ai/suggest-copy',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    token
  );
}

export function buildWebsiteWithAiAgent(
  token: string,
  payload: {
    companyName: string;
    siteMode: SiteMode;
    businessBrief: string;
    preferredStyle?: string;
    premiumSpec?: PremiumGenerationSpec;
    bypassCache?: boolean;
  }
): Promise<{
  blueprint: AiGeneratedWebsiteBlueprint;
  agentTrace?: AgentStepTrace[];
  strategySummary?: AiGeneratedWebsiteBlueprint['strategySummary'];
  cacheHit?: boolean;
}> {
  return apiFetch(
    '/api/ai/build-website',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    token
  );
}

export async function streamBuildWebsiteWithAiAgent(
  token: string,
  payload: {
    companyName: string;
    siteMode: SiteMode;
    businessBrief: string;
    preferredStyle?: string;
    premiumSpec?: PremiumGenerationSpec;
    bypassCache?: boolean;
  },
  onEvent?: (event: AiStreamEvent) => void
): Promise<{
  blueprint: AiGeneratedWebsiteBlueprint;
  agentTrace?: AgentStepTrace[];
  strategySummary?: AiGeneratedWebsiteBlueprint['strategySummary'];
  cacheHit?: boolean;
}> {
  try {
    return await streamAiSse('/api/ai/build-website/stream', payload, token, onEvent);
  } catch (err) {
    if (err instanceof StreamPrematureEndError) {
      onEvent?.({
        type: 'stage',
        stepNumber: 3,
        agentName: 'Gemini AI Recovery',
        status: 'running',
        message: 'Completing build via direct response channel...',
      });
      return await buildWebsiteWithAiAgent(token, payload);
    }
    throw err;
  }
}

export function executeAiAgentTask(
  token: string,
  payload: {
    websiteId: number;
    taskKind: AiAgentTaskKind;
    instruction?: string;
    targetAudience?: string;
    toneHint?: string;
    premiumSpec?: PremiumGenerationSpec;
    currentSiteMode: SiteMode;
    currentThemeConfig: WebsiteThemeConfig;
    currentContent: WebsiteContent;
    bypassCache?: boolean;
  }
): Promise<AiAgentTaskResult> {
  return apiFetch(
    '/api/ai/agent-task',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    token
  );
}

export async function streamExecuteAiAgentTask(
  token: string,
  payload: {
    websiteId: number;
    taskKind: AiAgentTaskKind;
    instruction?: string;
    targetAudience?: string;
    toneHint?: string;
    premiumSpec?: PremiumGenerationSpec;
    currentSiteMode: SiteMode;
    currentThemeConfig: WebsiteThemeConfig;
    currentContent: WebsiteContent;
    bypassCache?: boolean;
  },
  onEvent?: (event: AiStreamEvent) => void
): Promise<AiAgentTaskResult> {
  try {
    return await streamAiSse('/api/ai/agent-task/stream', payload, token, onEvent);
  } catch (err) {
    if (err instanceof StreamPrematureEndError) {
      onEvent?.({
        type: 'stage',
        stepNumber: 3,
        agentName: 'Gemini AI Recovery',
        status: 'running',
        message: 'Completing website upgrade via direct channel...',
      });
      return await executeAiAgentTask(token, payload);
    }
    throw err;
  }
}

export function runWorkspaceGeminiAgent(
  token: string,
  messages: Array<{ role: 'user' | 'assistant'; text: string }>,
  bypassCache = false,
  premiumSpec?: PremiumGenerationSpec
): Promise<{
  reply: string;
  actionsPerformed: WorkspaceAgentAction[];
  modelUsed: string;
  refreshed: boolean;
}> {
  return apiFetch(
    '/api/ai/workspace-agent',
    {
      method: 'POST',
      body: JSON.stringify({ messages, bypassCache, premiumSpec }),
    },
    token
  );
}

export async function streamWorkspaceGeminiAgent(
  token: string,
  messages: Array<{ role: 'user' | 'assistant'; text: string }>,
  onEvent?: (event: AiStreamEvent) => void,
  bypassCache = false,
  premiumSpec?: PremiumGenerationSpec
): Promise<{
  reply: string;
  actionsPerformed: WorkspaceAgentAction[];
  modelUsed: string;
  refreshed: boolean;
}> {
  const capturedActions: WorkspaceAgentAction[] = [];
  const wrappedOnEvent = (ev: AiStreamEvent) => {
    if (ev.type === 'action') {
      capturedActions.push(ev.action);
    }
    onEvent?.(ev);
  };

  try {
    return await streamAiSse(
      '/api/ai/workspace-agent/stream',
      { messages, bypassCache, premiumSpec },
      token,
      wrappedOnEvent
    );
  } catch (err) {
    if (err instanceof StreamPrematureEndError) {
      if (capturedActions.length > 0) {
        return {
          reply: `Completed ${capturedActions.length} website action${capturedActions.length === 1 ? '' : 's'} with Gemini AI Assistant.`,
          actionsPerformed: capturedActions,
          modelUsed: 'gemini-4-hydrogen',
          refreshed: true,
        };
      }
      onEvent?.({
        type: 'stage',
        stepNumber: 1,
        agentName: 'Gemini AI Assistant',
        status: 'running',
        message: 'Switching to direct Gemini channel to finish your build...',
      });
      return await runWorkspaceGeminiAgent(
        token,
        messages,
        bypassCache,
        premiumSpec
      );
    }
    throw err;
  }
}

export function inspectReferenceWebsite(
  token: string,
  url: string
): Promise<{ inspection: ReferenceSiteInspection }> {
  return apiFetch(
    '/api/ai/inspect-reference',
    {
      method: 'POST',
      body: JSON.stringify({ url }),
    },
    token
  );
}

export function fetchAiCacheStats(
  token: string
): Promise<{ stats: AiCacheStats }> {
  return apiFetch('/api/ai/cache-stats', {}, token);
}

export function clearAiCache(
  token: string
): Promise<{ cleared: boolean; stats: AiCacheStats }> {
  return apiFetch('/api/ai/cache', { method: 'DELETE' }, token);
}
