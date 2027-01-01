/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Loader2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { AdminDashboard } from './components/AdminDashboard';
import { LoginPage } from './components/LoginPage';
import { StudentDashboard } from './components/StudentDashboard';
import type { ThemeMode } from './components/ThemeToggle';
import { ToastBanner, type ToastMessage } from './components/ToastBanner';
import { api, getAuthToken, setAuthToken } from './lib/api';
import type { AuthUser, SystemBootstrapStatus } from './types/skpi';

export default function App() {
  const [bootstrap, setBootstrap] = useState<SystemBootstrapStatus | null>(null);
  const [bootError, setBootError] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      return window.localStorage.getItem('skpi_theme') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      window.localStorage.setItem('skpi_theme', theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const notify = useCallback((type: 'success' | 'error', text: string) => {
    const id = Date.now();
    setToast({ id, type, text });
    window.setTimeout(() => {
      setToast((cur) => (cur?.id === id ? null : cur));
    }, 4500);
  }, []);

  const loadBootstrap = useCallback(async () => {
    try {
      setBootError(null);
      const status = await api.getBootstrap();
      setBootstrap(status);
    } catch (err) {
      setBootError(err instanceof Error ? err.message : 'Gagal menghubungi server SKPI.');
    }
  }, []);

  useEffect(() => {
    void loadBootstrap();
  }, [loadBootstrap]);

  useEffect(() => {
    const href = bootstrap?.faviconUrl || '/favicon.svg';
    let link = document.querySelector<HTMLLinkElement>("link[rel='icon']");
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      document.head.appendChild(link);
    }
    link.href = href;
    if (href.endsWith('.svg')) {
      link.type = 'image/svg+xml';
    } else {
      link.removeAttribute('type');
    }
  }, [bootstrap?.faviconUrl]);

  const refreshProfile = useCallback(async () => {
    try {
      const res = await api.me();
      setUser(res.user);
    } catch {
      setAuthToken(null);
      setUser(null);
    }
  }, []);

  const currentProfileId = user?.profileId ?? null;

  useEffect(() => {
    if (!currentProfileId) return;
    const controller = new AbortController();
    let reconnectTimer: number | null = null;

    async function connectStream() {
      const token = getAuthToken();
      if (!token || controller.signal.aborted) return;
      try {
        const res = await fetch('/api/profile/stream', {
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal,
        });
        if (!res.ok || res.status === 204 || !res.body) return;

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (!controller.signal.aborted) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split('\n\n');
          buffer = frames.pop() ?? '';

          for (const frame of frames) {
            const dataLine = frame
              .split('\n')
              .find((l) => l.startsWith('data:'));
            if (!dataLine) continue;
            try {
              const parsed = JSON.parse(dataLine.slice(5).trim()) as { user?: AuthUser };
              if (parsed.user) {
                setUser(parsed.user);
              }
            } catch {
              // ignore malformed SSE frame
            }
          }
        }
      } catch {
        // reconnect if not aborted
      }

      if (!controller.signal.aborted) {
        reconnectTimer = window.setTimeout(() => {
          void connectStream();
        }, 5000);
      }
    }

    void connectStream();

    return () => {
      controller.abort();
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
    };
  }, [currentProfileId]);

  function handleLogout() {
    setAuthToken(null);
    setUser(null);
    if (window.location.pathname !== '/') {
      window.history.replaceState(null, '', '/');
    }
    notify('success', 'Anda telah keluar dari portal SKPI UMM.');
  }

  if (!bootstrap && !bootError) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
        <div className="flex items-center gap-2.5 text-slate-600 dark:text-slate-400 text-sm">
          <Loader2 className="w-5 h-5 animate-spin text-blue-700 dark:text-blue-400" />
          <span>Memuat Sistem Informasi SKPI UMM...</span>
        </div>
      </div>
    );
  }

  if (bootError || !bootstrap) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
        <div className="bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900/60 rounded-xl p-6 max-w-md text-center space-y-3">
          <h1 className="text-base font-bold text-slate-900 dark:text-slate-100">Koneksi Server Bermasalah</h1>
          <p className="text-sm text-red-700 dark:text-red-400">{bootError || 'Server tidak merespons.'}</p>
          <button
            type="button"
            onClick={() => void loadBootstrap()}
            className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg"
          >
            Muat Ulang
          </button>
        </div>
      </div>
    );
  }

  return (
    <>
      {!user ? (
        <LoginPage
          bootstrap={bootstrap}
          theme={theme}
          onToggleTheme={toggleTheme}
          onAuthenticated={(authUser) => {
            setUser(authUser);
            notify('success', `Selamat datang, ${authUser.fullName}.`);
          }}
          onBootstrapComplete={loadBootstrap}
        />
      ) : user.role === 'admin' ? (
        <AdminDashboard
          user={user}
          institutionName={bootstrap.institutionName}
          faviconUrl={bootstrap.faviconUrl}
          theme={theme}
          onToggleTheme={toggleTheme}
          onProfileUpdated={setUser}
          onBootstrapRefresh={loadBootstrap}
          onLogout={handleLogout}
          onNotify={notify}
        />
      ) : (
        <StudentDashboard
          user={user}
          institutionName={bootstrap.institutionName}
          minPointsTarget={bootstrap.minPointsTarget}
          faviconUrl={bootstrap.faviconUrl}
          theme={theme}
          onToggleTheme={toggleTheme}
          onProfileUpdated={setUser}
          onRefreshProfile={refreshProfile}
          onLogout={handleLogout}
          onNotify={notify}
        />
      )}

      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />
    </>
  );
}
