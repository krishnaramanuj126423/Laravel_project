import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  CheckCircle2,
  ExternalLink,
  Eye,
  FileArchive,
  Film,
  LogOut,
  Monitor,
  PanelLeft,
  Plus,
  RefreshCw,
  Smartphone,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { deleteWebsite, streamWorkspaceGeminiAgent } from '../services/api';
import type {
  AiStreamEvent,
  ClientWebsite,
  UserAccount,
  WorkspaceAgentAction,
  WorkspaceAgentMessage,
} from '../types/cms';
import { exportWebsiteAsVideo, exportWebsiteAsZip } from '../utils/exportSite';
import { ClientSiteRenderer } from './ClientSiteRenderer';

interface AiWebsiteStudioProps {
  token: string;
  user: UserAccount;
  websites: ClientWebsite[];
  onWebsitesChanged: () => Promise<void>;
  onOpenStandalone: (slug: string) => void;
  onLogout: () => void;
}

type ViewMode = 'chat' | 'split' | 'preview';

const SUGGESTED_PROMPTS = [
  {
    title: 'SaaS Platform & ROI Engine',
    prompt:
      'Build a powerful light-white SaaS website for "PulseGrid" with a live ROI & seat pricing calculator, monthly/annual billing toggle, searchable feature matrix, workflow tabs, and instant demo booking. Publish live.',
  },
  {
    title: 'Architecture & Portfolio Studio',
    prompt:
      'Create a high-craft light-white architecture studio website for "Atelier Kora" with a searchable & filterable project gallery, detail modals, interactive project budget estimator, and consultation intake. Publish live.',
  },
  {
    title: 'Coffee Roastery & Subscription',
    prompt:
      'Design a bright crisp white specialty coffee roastery website for "Solstice Roasters" featuring an interactive grind & bag subscription calculator, filterable origin tasting cards with modals, and wholesale contact form. Publish live.',
  },
  {
    title: 'Advisory & Consulting Firm',
    prompt:
      'Build a clean white executive consulting website for "Meridian Advisory" with filterable case study metrics, interactive engagement scope configurator, 4-step methodology switcher, FAQ accordion, and booking form. Publish live.',
  },
];

const QUICK_ENHANCEMENTS = [
  'Add an interactive ROI calculator & pricing toggle',
  'Upgrade showcase with live search, category filters & detail modals',
  'Make hero & animations more dynamic with a 4-step workflow explorer',
  'Rebuild fresh with cleaner light-white editorial polish',
];

export const AiWebsiteStudio: React.FC<AiWebsiteStudioProps> = ({
  token,
  user,
  websites,
  onWebsitesChanged,
  onOpenStandalone,
  onLogout,
}) => {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [viewMode, setViewMode] = useState<ViewMode>('chat');
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [selectedSiteId, setSelectedSiteId] = useState<number | null>(
    websites[0]?.id ?? null
  );
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const [messages, setMessages] = useState<WorkspaceAgentMessage[]>([]);
  const [input, setInput] = useState('');
  const [running, setRunning] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [error, setError] = useState('');
  const [streamProgress, setStreamProgress] = useState<{
    stage: string;
    totalChars: number;
    snippet: string;
    actions: WorkspaceAgentAction[];
  } | null>(null);

  const [exportStatus, setExportStatus] = useState<{
    label: string;
    percent?: number;
  } | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!running) {
      setElapsedSec(0);
      return;
    }
    const id = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [running]);

  useEffect(() => {
    if (selectedSiteId === null && websites.length > 0) {
      setSelectedSiteId(websites[0].id);
    } else if (
      selectedSiteId !== null &&
      websites.length > 0 &&
      !websites.some((w) => w.id === selectedSiteId)
    ) {
      setSelectedSiteId(websites[0].id);
    } else if (websites.length === 0) {
      setSelectedSiteId(null);
      if (viewMode !== 'chat') setViewMode('chat');
    }
  }, [websites, selectedSiteId, viewMode]);

  const activeSite = useMemo(
    () => websites.find((w) => w.id === selectedSiteId) || null,
    [websites, selectedSiteId]
  );

  const findWebsite = (websiteId?: number, slug?: string) => {
    if (websiteId) {
      const byId = websites.find((w) => w.id === websiteId);
      if (byId) return byId;
    }
    if (slug) {
      return websites.find((w) => w.slug === slug);
    }
    return undefined;
  };

  const handleNewChat = () => {
    setError('');
    setMessages([]);
    setViewMode('chat');
    setTimeout(() => inputRef.current?.focus(), 40);
  };

  const handleSelectWebsite = (site: ClientWebsite) => {
    setSelectedSiteId(site.id);
    setConfirmDeleteId(null);
    if (viewMode === 'chat') {
      setViewMode('split');
    }
  };

  const handleDeleteWebsite = async (siteId: number) => {
    setError('');
    try {
      await deleteWebsite(token, siteId);
      setConfirmDeleteId(null);
      await onWebsitesChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete website.');
    }
  };

  const handleExportZip = async (site: ClientWebsite) => {
    setError('');
    try {
      setExportStatus({ label: `Preparing ${site.slug}-package.zip...` });
      await exportWebsiteAsZip(site);
      setExportStatus(null);
    } catch (err) {
      setExportStatus(null);
      setError(err instanceof Error ? err.message : 'ZIP export failed.');
    }
  };

  const handleExportVideo = async (site: ClientWebsite) => {
    setError('');
    try {
      setExportStatus({
        label: `Rendering video for ${site.content.companyName}...`,
        percent: 5,
      });
      await exportWebsiteAsVideo(site, (percent, label) => {
        setExportStatus({ label: `${site.content.companyName}: ${label}`, percent });
      });
      setTimeout(() => setExportStatus(null), 1500);
    } catch (err) {
      setExportStatus(null);
      setError(err instanceof Error ? err.message : 'Video export failed.');
    }
  };

  const sendPrompt = async (rawPrompt: string, bypassCache = false) => {
    const trimmed = rawPrompt.trim();
    if (!trimmed || running) return;

    setError('');
    const userMsg: WorkspaceAgentMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
      timestamp: new Date().toISOString(),
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setRunning(true);
    setStreamProgress({
      stage: 'Planning architecture & interactive modules...',
      totalChars: 0,
      snippet: '',
      actions: [],
    });

    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 40);

    try {
      const apiMessages = nextHistory.map((m) => ({
        role: m.role,
        text: m.text,
      }));

      // Provide selected website context if modifying an active site
      const contextualMessages =
        activeSite && !/\b(create|build a new|new website|new site)\b/i.test(trimmed)
          ? apiMessages.map((m, idx) =>
              idx === apiMessages.length - 1
                ? {
                    ...m,
                    text: `[Selected website context: "${activeSite.content.companyName}", slug "${activeSite.slug}", id ${activeSite.id}]\n${m.text}`,
                  }
                : m
            )
          : apiMessages;

      const handleStreamEvent = (ev: AiStreamEvent) => {
        setStreamProgress((prev) => {
          const base = prev || {
            stage: 'Building dynamic website...',
            totalChars: 0,
            snippet: '',
            actions: [],
          };
          if (ev.type === 'cache') {
            return {
              ...base,
              stage: ev.hit
                ? `Restoring verified build for ${ev.companyName || 'website'}...`
                : `Engineering dynamic layout & widgets for ${ev.companyName || 'website'}...`,
            };
          }
          if (ev.type === 'stage') {
            return {
              ...base,
              stage: ev.message || 'Generating dynamic interactive code...',
            };
          }
          if (ev.type === 'chunk') {
            return {
              ...base,
              totalChars: ev.totalChars,
              snippet: ev.snippet || base.snippet,
            };
          }
          if (ev.type === 'action') {
            return {
              ...base,
              actions: [...base.actions, ev.action],
            };
          }
          return base;
        });
      };

      const res = await streamWorkspaceGeminiAgent(
        token,
        contextualMessages,
        handleStreamEvent,
        bypassCache
      );

      if (res.refreshed) {
        await onWebsitesChanged();
      }

      const firstTouched = res.actionsPerformed.find((a) => a.websiteId);
      if (firstTouched?.websiteId) {
        setSelectedSiteId(firstTouched.websiteId);
        if (viewMode === 'chat') {
          setViewMode('split');
        }
      }

      const assistantMsg: WorkspaceAgentMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        text: res.reply,
        modelUsed: res.modelUsed,
        actions: res.actionsPerformed,
        timestamp: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, assistantMsg]);
      setTimeout(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Gemini AI encountered an issue generating that website.'
      );
    } finally {
      setRunning(false);
      setStreamProgress(null);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendPrompt(input);
  };

  const showChatPane = viewMode === 'chat' || viewMode === 'split';
  const showPreviewPane =
    activeSite !== null && (viewMode === 'preview' || viewMode === 'split');

  return (
    <div className="h-screen flex bg-white text-slate-900 overflow-hidden">
      {/* Left Sidebar (ChatGPT / Gemini Style) */}
      {sidebarOpen && (
        <aside className="w-64 shrink-0 border-r border-slate-200 bg-slate-50/75 flex flex-col">
          <div className="p-3 border-b border-slate-200 flex items-center justify-between gap-2">
            <span className="font-display text-sm font-semibold tracking-tight text-slate-900 px-1 truncate">
              Studio AI
            </span>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              aria-label="Collapse sidebar"
              className="rounded-md p-1.5 text-slate-500 hover:bg-white hover:text-slate-900 cursor-pointer"
            >
              <PanelLeft className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="p-3">
            <button
              type="button"
              onClick={handleNewChat}
              className="flex w-full items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100/70 transition-colors cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
              <span>New Website Chat</span>
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-3 pb-3 space-y-1">
            <p className="px-2 pt-1 pb-1.5 text-[11px] font-medium text-slate-500">
              Websites ({websites.length})
            </p>
            {websites.length === 0 ? (
              <p className="px-2 py-3 text-xs text-slate-400">
                No websites built yet. Start a prompt to generate one.
              </p>
            ) : (
              websites.map((site) => {
                const isSelected = activeSite?.id === site.id;
                return (
                  <div
                    key={site.id}
                    className={`group rounded-lg px-2.5 py-2 transition-colors ${
                      isSelected
                        ? 'bg-white border border-slate-200 shadow-2xs'
                        : 'hover:bg-white/80 border border-transparent'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectWebsite(site)}
                      className="w-full text-left cursor-pointer"
                    >
                      <p className="truncate text-xs font-medium text-slate-900">
                        {site.content.companyName}
                      </p>
                      <p className="truncate font-mono-tabular text-[11px] text-slate-400">
                        /{site.slug}
                      </p>
                    </button>

                    {isSelected && (
                      <div className="mt-2 flex items-center gap-1 border-t border-slate-100 pt-1.5">
                        <button
                          type="button"
                          onClick={() => onOpenStandalone(site.slug)}
                          title="Open live website"
                          className="rounded px-1.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer whitespace-nowrap"
                        >
                          Live
                        </button>
                        <button
                          type="button"
                          disabled={exportStatus !== null}
                          onClick={() => void handleExportZip(site)}
                          title="Download ZIP"
                          className="rounded px-1.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                        >
                          ZIP
                        </button>
                        <button
                          type="button"
                          disabled={exportStatus !== null}
                          onClick={() => void handleExportVideo(site)}
                          title="Download Video"
                          className="rounded px-1.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                        >
                          Video
                        </button>
                        <div className="ml-auto">
                          {confirmDeleteId === site.id ? (
                            <button
                              type="button"
                              onClick={() => void handleDeleteWebsite(site.id)}
                              className="rounded px-1.5 py-1 text-[11px] font-medium text-red-600 hover:bg-red-50 cursor-pointer whitespace-nowrap"
                            >
                              Confirm
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(site.id)}
                              title="Delete website"
                              className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-red-600 cursor-pointer"
                            >
                              <Trash2 className="h-3 w-3" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          <div className="border-t border-slate-200 p-3 flex items-center justify-between gap-2 bg-white">
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-slate-800">
                {user.username}
              </p>
              <p className="truncate text-[11px] text-slate-400">Admin</p>
            </div>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          </div>
        </aside>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 bg-white">
        {/* Strict 3-Zone Top Bar */}
        <header className="h-14 shrink-0 border-b border-slate-200 bg-white px-5 flex items-center justify-between gap-8">
          <div className="flex items-center gap-2.5 min-w-0">
            {!sidebarOpen && (
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                aria-label="Open sidebar"
                className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 cursor-pointer shrink-0"
              >
                <PanelLeft className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
            <span className="font-display text-sm font-semibold text-slate-900 truncate whitespace-nowrap">
              {activeSite ? activeSite.content.companyName : 'Gemini Website Assistant'}
            </span>
          </div>

          {/* Center View Switch */}
          <nav
            aria-label="Workspace view"
            className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1 shrink-0"
          >
            {(
              [
                { id: 'chat', label: 'AI Chat' },
                { id: 'split', label: 'Split View', disabled: !activeSite },
                { id: 'preview', label: 'Preview', disabled: !activeSite },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                disabled={'disabled' in item ? item.disabled : false}
                onClick={() => setViewMode(item.id)}
                className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                  viewMode === item.id
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Right Primary Action */}
          <div className="flex items-center gap-2 shrink-0">
            {activeSite ? (
              <button
                type="button"
                onClick={() => onOpenStandalone(activeSite.slug)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Open Live Site</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Sign Out</span>
              </button>
            )}
          </div>
        </header>

        {exportStatus && (
          <div className="border-b border-slate-200 bg-slate-50 px-5 py-2 text-xs flex items-center justify-between gap-4">
            <span className="font-medium text-slate-700">{exportStatus.label}</span>
            {typeof exportStatus.percent === 'number' && (
              <span className="font-mono-tabular text-slate-500">
                {exportStatus.percent}%
              </span>
            )}
          </div>
        )}

        {/* Chat + Live Preview Body */}
        <div className="flex-1 flex min-h-0 overflow-hidden">
          {showChatPane && (
            <section
              className={`flex flex-col min-w-0 bg-white ${
                showPreviewPane
                  ? 'w-full lg:w-[44%] border-r border-slate-200'
                  : 'w-full'
              }`}
            >
              {/* Messages Scroll Container */}
              <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6">
                <div className="mx-auto max-w-3xl space-y-6">
                  {messages.length === 0 ? (
                    <div className="py-10 sm:py-14 space-y-8">
                      <div className="text-center space-y-2.5">
                        <div className="mx-auto inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-blue-700">
                          <Sparkles className="h-5 w-5" aria-hidden="true" />
                        </div>
                        <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 [text-wrap:balance]">
                          What dynamic website would you like to build?
                        </h1>
                        <p className="mx-auto max-w-lg text-sm text-slate-500">
                          Describe your business and interactive tools. Gemini AI architects custom HTML5, CSS3, and dynamic JavaScript—live calculators, searchable showcases, pricing toggles, modals, and real inquiry forms.
                        </p>
                      </div>

                      <div className="grid gap-3 sm:grid-cols-2">
                        {SUGGESTED_PROMPTS.map((item) => (
                          <button
                            key={item.title}
                            type="button"
                            disabled={running}
                            onClick={() => void sendPrompt(item.prompt)}
                            className="rounded-xl border border-slate-200 bg-white p-4 text-left hover:border-slate-300 hover:bg-slate-50/70 transition-colors cursor-pointer disabled:opacity-50"
                          >
                            <p className="text-xs font-semibold text-slate-900">
                              {item.title}
                            </p>
                            <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-500">
                              {item.prompt}
                            </p>
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    messages.map((msg) => (
                      <div
                        key={msg.id}
                        className={`flex ${
                          msg.role === 'user' ? 'justify-end' : 'justify-start'
                        }`}
                      >
                        {msg.role === 'user' ? (
                          <div className="max-w-[85%] rounded-2xl bg-slate-100 px-4 py-3 text-sm leading-relaxed text-slate-900">
                            <p className="whitespace-pre-wrap">{msg.text}</p>
                          </div>
                        ) : (
                          <div className="flex w-full items-start gap-3">
                            <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-blue-700">
                              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                            </div>
                            <div className="min-w-0 flex-1 space-y-3 text-sm leading-relaxed text-slate-800">
                              <p className="whitespace-pre-wrap">{msg.text}</p>

                              {msg.actions && msg.actions.length > 0 && (
                                <div className="space-y-2 pt-1">
                                  {msg.actions.map((act, idx) => {
                                    const site = findWebsite(act.websiteId, act.slug);
                                    return (
                                      <div
                                        key={`${act.toolName}-${idx}`}
                                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-xs"
                                      >
                                        <div className="flex items-center gap-2 min-w-0">
                                          <CheckCircle2
                                            className="h-4 w-4 text-emerald-600 shrink-0"
                                            aria-hidden="true"
                                          />
                                          <span className="truncate font-medium text-slate-800">
                                            {act.summary}
                                          </span>
                                        </div>

                                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                          {site && (
                                            <>
                                              <button
                                                type="button"
                                                onClick={() => {
                                                  setSelectedSiteId(site.id);
                                                  setViewMode('split');
                                                }}
                                                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                                              >
                                                <Eye className="h-3 w-3" aria-hidden="true" />
                                                <span>Preview</span>
                                              </button>
                                              <button
                                                type="button"
                                                disabled={exportStatus !== null}
                                                onClick={() => void handleExportZip(site)}
                                                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                                              >
                                                <FileArchive className="h-3 w-3" aria-hidden="true" />
                                                <span>ZIP</span>
                                              </button>
                                              <button
                                                type="button"
                                                disabled={exportStatus !== null}
                                                onClick={() => void handleExportVideo(site)}
                                                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                                              >
                                                <Film className="h-3 w-3" aria-hidden="true" />
                                                <span>Video</span>
                                              </button>
                                            </>
                                          )}
                                          {act.slug && (
                                            <button
                                              type="button"
                                              onClick={() => onOpenStandalone(act.slug!)}
                                              className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                                            >
                                              <span>Open Live</span>
                                              <ExternalLink className="h-3 w-3" aria-hidden="true" />
                                            </button>
                                          )}
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    ))
                  )}

                  {running && (
                    <div className="flex items-start gap-3">
                      <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-blue-700">
                        <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                      </div>
                      <div className="flex-1 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-xs text-slate-700 space-y-2">
                        <div className="flex items-center justify-between gap-3">
                          <span className="font-medium text-slate-900">
                            {streamProgress?.stage || 'Gemini AI is building your website...'}
                          </span>
                          <span className="font-mono-tabular text-[11px] text-slate-500 shrink-0">
                            {streamProgress && streamProgress.totalChars > 0
                              ? `${(streamProgress.totalChars / 1024).toFixed(1)} KB streamed · ${elapsedSec}s`
                              : `${elapsedSec}s`}
                          </span>
                        </div>
                        {streamProgress?.snippet && (
                          <p className="truncate rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-mono-tabular text-[11px] text-slate-500">
                            {streamProgress.snippet}
                          </p>
                        )}
                      </div>
                    </div>
                  )}

                  <div ref={messagesEndRef} />
                </div>
              </div>

              {/* Quick Iterative Upgrade Chips + Composer */}
              <div className="shrink-0 bg-white px-4 sm:px-6 pb-5 pt-2">
                <div className="mx-auto max-w-3xl space-y-2.5">
                  {activeSite && !running && (
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                      {QUICK_ENHANCEMENTS.map((hint, idx) => (
                        <button
                          key={hint}
                          type="button"
                          onClick={() =>
                            void sendPrompt(
                              `Upgrade "${activeSite.content.companyName}" (/${activeSite.slug}): ${hint}. Keep crisp light-white styling and publish live.`,
                              idx === QUICK_ENHANCEMENTS.length - 1
                            )
                          }
                          className="rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {hint}
                        </button>
                      ))}
                    </div>
                  )}

                  {error && (
                    <p
                      role="alert"
                      className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-700"
                    >
                      {error}
                    </p>
                  )}

                  <form
                    onSubmit={handleSubmit}
                    className="flex items-end gap-2 rounded-2xl border border-slate-200 bg-white p-2.5 shadow-sm focus-within:border-slate-400 transition-colors"
                  >
                    <textarea
                      ref={inputRef}
                      rows={2}
                      value={input}
                      onChange={(e) => setInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          void sendPrompt(input);
                        }
                      }}
                      placeholder={
                        activeSite
                          ? `Ask Gemini to build a new site or upgrade "${activeSite.content.companyName}"...`
                          : 'Message Gemini AI to build a dynamic website...'
                      }
                      className="flex-1 resize-none bg-transparent px-2 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none"
                    />
                    <button
                      type="submit"
                      disabled={running || !input.trim()}
                      aria-label="Send message"
                      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white hover:bg-slate-800 disabled:bg-slate-200 disabled:text-slate-400 transition-colors cursor-pointer"
                    >
                      <ArrowUp className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </form>
                </div>
              </div>
            </section>
          )}

          {/* Live Interactive Preview Pane */}
          {showPreviewPane && activeSite && (
            <section className="flex-1 flex flex-col min-w-0 bg-slate-50/70">
              <div className="h-11 shrink-0 border-b border-slate-200 bg-white px-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0 text-xs text-slate-500">
                  <span className="truncate font-mono-tabular">
                    /{activeSite.slug}
                  </span>
                  {activeSite.content.interactiveFeatures &&
                    activeSite.content.interactiveFeatures.length > 0 && (
                      <>
                        <span aria-hidden="true" className="hidden xl:inline">·</span>
                        <span className="hidden xl:inline truncate text-[11px] text-slate-400">
                          {activeSite.content.interactiveFeatures.slice(0, 3).join(' · ')}
                        </span>
                      </>
                    )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={running}
                    onClick={() =>
                      void sendPrompt(
                        `Regenerate "${activeSite.content.companyName}" (/${activeSite.slug}) as an even richer, more dynamic light-white interactive website with live estimator, searchable showcase, and modal detail views.`,
                        true
                      )
                    }
                    title="Regenerate fresh dynamic build"
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                  >
                    <RefreshCw className="h-3 w-3" aria-hidden="true" />
                    <span>Upgrade AI Build</span>
                  </button>

                  <div className="flex items-center rounded-md border border-slate-200 bg-slate-50 p-0.5">
                    <button
                      type="button"
                      onClick={() => setPreviewDevice('desktop')}
                      aria-label="Desktop preview"
                      className={`rounded p-1 cursor-pointer ${
                        previewDevice === 'desktop'
                          ? 'bg-white text-slate-900 shadow-2xs'
                          : 'text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      <Monitor className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewDevice('mobile')}
                      aria-label="Mobile preview"
                      className={`rounded p-1 cursor-pointer ${
                        previewDevice === 'mobile'
                          ? 'bg-white text-slate-900 shadow-2xs'
                          : 'text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={exportStatus !== null}
                    onClick={() => void handleExportZip(activeSite)}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                  >
                    <FileArchive className="h-3 w-3" aria-hidden="true" />
                    <span>ZIP</span>
                  </button>

                  <button
                    type="button"
                    disabled={exportStatus !== null}
                    onClick={() => void handleExportVideo(activeSite)}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                  >
                    <Film className="h-3 w-3" aria-hidden="true" />
                    <span>Video</span>
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-auto p-4 flex justify-center">
                <div
                  className={`bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs h-full ${
                    previewDevice === 'mobile' ? 'w-[390px] max-w-full' : 'w-full'
                  }`}
                >
                  <ClientSiteRenderer
                    slug={activeSite.slug}
                    siteMode={activeSite.siteMode}
                    templateId={activeSite.templateId}
                    status={activeSite.status}
                    themeConfig={activeSite.themeConfig}
                    content={activeSite.content}
                    previewDevice={previewDevice}
                    standalone={false}
                    allowInquirySubmission={false}
                  />
                </div>
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
