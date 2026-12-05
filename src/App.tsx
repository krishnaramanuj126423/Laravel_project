import React, { useCallback, useEffect, useState } from 'react';
import { AiWebsiteStudio } from './components/AiWebsiteStudio';
import { ClientSiteRenderer } from './components/ClientSiteRenderer';
import { LoginView } from './components/LoginView';
import type { BootstrapStatus } from './services/api';
import {
  fetchCurrentUser,
  fetchPublicSite,
  fetchWebsites,
  getBootstrapStatus,
} from './services/api';
import type {
  ClientWebsite,
  UserAccount,
  WebsiteContent,
  WebsiteTemplateId,
  WebsiteThemeConfig,
} from './types/cms';

const TOKEN_STORAGE_KEY = 'cms_admin_session_token';

interface StandaloneSiteData {
  id: number;
  slug: string;
  siteMode?: 'basic' | 'dynamic';
  templateId: WebsiteTemplateId;
  status: 'live' | 'draft';
  themeConfig: WebsiteThemeConfig;
  content: WebsiteContent;
}

export function App() {
  const [token, setToken] = useState<string | null>(() =>
    localStorage.getItem(TOKEN_STORAGE_KEY)
  );
  const [user, setUser] = useState<UserAccount | null>(null);
  const [bootstrap, setBootstrap] = useState<BootstrapStatus>({
    adminConfigured: true,
    envAdminConfigured: false,
    liveSites: [],
  });

  const [websites, setWebsites] = useState<ClientWebsite[]>([]);
  const [initializing, setInitializing] = useState(true);

  // Public standalone live site view (?site=slug — zero login required)
  const [standaloneSlug, setStandaloneSlug] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('site');
  });
  const [standaloneSite, setStandaloneSite] =
    useState<StandaloneSiteData | null>(null);
  const [standaloneError, setStandaloneError] = useState('');

  useEffect(() => {
    document.documentElement.classList.remove('dark');
  }, []);

  const loadWorkspaceData = useCallback(async (activeToken: string) => {
    const sitesRes = await fetchWebsites(activeToken);
    setWebsites(sitesRes.websites);
  }, []);

  useEffect(() => {
    let active = true;
    async function boot() {
      try {
        const bs = await getBootstrapStatus();
        if (!active) return;
        setBootstrap(bs);

        if (token) {
          try {
            const me = await fetchCurrentUser(token);
            if (!active) return;
            if (me.user.role !== 'agency') {
              throw new Error('Admin access required');
            }
            setUser(me.user);
            await loadWorkspaceData(token);
          } catch {
            localStorage.removeItem(TOKEN_STORAGE_KEY);
            if (active) {
              setToken(null);
              setUser(null);
            }
          }
        }
      } finally {
        if (active) setInitializing(false);
      }
    }
    boot();
    return () => {
      active = false;
    };
  }, [token, loadWorkspaceData]);

  useEffect(() => {
    if (!standaloneSlug) {
      setStandaloneSite(null);
      setStandaloneError('');
      return;
    }
    let active = true;
    fetchPublicSite(standaloneSlug, token)
      .then((res) => {
        if (active) {
          setStandaloneSite(res.website);
          setStandaloneError('');
        }
      })
      .catch((err) => {
        if (active) {
          setStandaloneSite(null);
          setStandaloneError(
            err instanceof Error ? err.message : 'Website could not be loaded.'
          );
        }
      });
    return () => {
      active = false;
    };
  }, [standaloneSlug, token]);

  const openStandalone = (slug: string) => {
    const url = new URL(window.location.href);
    url.searchParams.set('site', slug);
    window.history.pushState({}, '', url.toString());
    setStandaloneSlug(slug);
  };

  const closeStandalone = () => {
    const url = new URL(window.location.href);
    url.searchParams.delete('site');
    window.history.pushState({}, '', url.toString());
    setStandaloneSlug(null);
  };

  const handleAuthenticated = async (
    nextToken: string,
    nextUser: UserAccount
  ) => {
    localStorage.setItem(TOKEN_STORAGE_KEY, nextToken);
    setToken(nextToken);
    setUser(nextUser);
    await loadWorkspaceData(nextToken);
  };

  const handleLogout = async () => {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    setToken(null);
    setUser(null);
    setWebsites([]);
    try {
      const bs = await getBootstrapStatus();
      setBootstrap(bs);
    } catch {
      // ignore
    }
  };

  const refreshAll = async () => {
    if (!token || !user) return;
    await loadWorkspaceData(token);
  };

  if (standaloneSlug) {
    if (standaloneSite) {
      return (
        <ClientSiteRenderer
          slug={standaloneSite.slug}
          siteMode={standaloneSite.siteMode}
          templateId={standaloneSite.templateId}
          status={standaloneSite.status}
          themeConfig={standaloneSite.themeConfig}
          content={standaloneSite.content}
          standalone={true}
          onExitStandalone={token && user ? closeStandalone : undefined}
          allowInquirySubmission={true}
        />
      );
    }

    return (
      <div className="min-h-screen flex items-center justify-center bg-white p-6 text-slate-900">
        <div className="max-w-md rounded-xl border border-slate-200 bg-white p-6 text-center space-y-4 shadow-xs">
          <p className="font-display text-lg font-semibold">
            {standaloneError || 'Loading website...'}
          </p>
          <button
            type="button"
            onClick={closeStandalone}
            className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 cursor-pointer"
          >
            Return to Studio
          </button>
        </div>
      </div>
    );
  }

  if (initializing) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white text-sm text-slate-500">
        Loading Studio...
      </div>
    );
  }

  if (!token || !user) {
    return (
      <LoginView
        bootstrap={bootstrap}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  return (
    <AiWebsiteStudio
      token={token}
      user={user}
      websites={websites}
      onWebsitesChanged={refreshAll}
      onOpenStandalone={openStandalone}
      onLogout={handleLogout}
    />
  );
}

export default App;
