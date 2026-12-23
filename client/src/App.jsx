import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  BellOff,
  ClipboardList,
  Loader2,
  LogOut,
  Menu,
  MessageSquare,
  Radio,
  RefreshCw,
  Sparkles,
  Target,
  Trophy,
  UserCircle2,
  X,
} from 'lucide-react';
import AnalyticsHistoryView from './components/AnalyticsHistoryView.jsx';
import AskAiPanel from './components/AskAiPanel.jsx';
import AuthModal from './components/AuthModal.jsx';
import ChatPanel from './components/ChatPanel.jsx';
import CommentaryFeed from './components/CommentaryFeed.jsx';
import LeaderboardView from './components/LeaderboardView.jsx';
import PredictionsPanel from './components/PredictionsPanel.jsx';
import ScoreboardHero from './components/ScoreboardHero.jsx';
import ScorecardView from './components/ScorecardView.jsx';
import ToastStack from './components/ToastStack.jsx';
import { useMatchSocket } from './hooks/useMatchSocket.js';
import { api, clearAuth, getStoredUser, saveAuth } from './services/api.js';

const TABS = [
  { id: 'live', label: 'Live', Icon: Radio },
  { id: 'scorecard', label: 'Scorecard', Icon: ClipboardList },
  { id: 'predict', label: 'Predict', Icon: Target },
  { id: 'leaderboard', label: 'Ranks', Icon: Trophy },
  { id: 'chat', label: 'Chat', Icon: MessageSquare },
  { id: 'ask', label: 'Ask AI', Icon: Sparkles },
  { id: 'analytics', label: 'History', Icon: BarChart3 },
];

const BOTTOM_TABS = [
  { id: 'live', label: 'Live', Icon: Radio },
  { id: 'scorecard', label: 'Scorecard', Icon: ClipboardList },
  { id: 'predict', label: 'Predict', Icon: Target },
  { id: 'chat', label: 'Chat', Icon: MessageSquare },
  { id: 'ask', label: 'Ask AI', Icon: Sparkles },
];

export default function App() {
  const [activeTab, setActiveTab] = useState('live');
  const [railTab, setRailTab] = useState('predict');
  const [user, setUser] = useState(() => getStoredUser());
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [simulating, setSimulating] = useState(false);
  const [toasts, setToasts] = useState([]);
  const [wicketAlertsEnabled, setWicketAlertsEnabled] = useState(() => {
    try {
      return localStorage.getItem('krikbuzz_wicket_alerts') === 'true';
    } catch {
      return false;
    }
  });

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (toast) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [{ id, ...toast }, ...prev].slice(0, 3));
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, toast.kind === 'wicket' ? 4500 : 6000);

      // Bonus B3: fire native browser Notification when opted in!
      if (toast.push && wicketAlertsEnabled && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        try {
          if (navigator.serviceWorker?.controller) {
            navigator.serviceWorker.ready
              .then((reg) =>
                reg.showNotification(`Krikbuzz Live · ${toast.title}`, {
                  body: toast.message,
                  icon: '/icon.svg',
                  tag: `wicket-${id}`,
                }),
              )
              .catch(() => {});
          } else {
            new Notification(`Krikbuzz Live · ${toast.title}`, {
              body: toast.message,
              icon: '/icon.svg',
            });
          }
        } catch {
          // ignore notification error
        }
      }
    },
    [wicketAlertsEnabled],
  );

  const toggleWicketAlerts = async () => {
    if (wicketAlertsEnabled) {
      setWicketAlertsEnabled(false);
      try {
        localStorage.setItem('krikbuzz_wicket_alerts', 'false');
      } catch {
        // ignore
      }
      return;
    }
    if (typeof Notification === 'undefined') {
      pushToast({ kind: 'void', title: 'Alerts On (In-App)', message: 'Wicket banners will appear live inside the app.' });
      setWicketAlertsEnabled(true);
      return;
    }
    const perm = await Notification.requestPermission();
    const granted = perm === 'granted';
    setWicketAlertsEnabled(granted);
    try {
      localStorage.setItem('krikbuzz_wicket_alerts', String(granted));
    } catch {
      // ignore
    }
    pushToast({
      kind: granted ? 'win' : 'void',
      title: granted ? 'Wicket Push Alerts Enabled' : 'In-App Alerts Only',
      message: granted
        ? 'You will get browser alerts whenever a wicket falls!'
        : 'Browser notifications were blocked; in-app wicket banners stay active.',
    });
  };

  const {
    match,
    balls,
    chatMessages,
    setChatMessages,
    leaderboard,
    history,
    summaries,
    connStatus,
    loading,
    error,
    lastSeq,
    lastUpdatedAt,
    announcement,
    predictionVersion,
    manualReload,
    refreshMatchDetail,
  } = useMatchSocket('demo', { currentUserId: user?.id || null, onNotify: pushToast });

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [menuOpen]);

  const handleSelectTab = (tabId) => {
    setActiveTab(tabId);
    setMenuOpen(false);
  };

  const handleAuthSuccess = (token, loggedInUser) => {
    saveAuth(token, loggedInUser);
    setUser(loggedInUser);
  };

  const handleLogout = () => {
    clearAuth();
    setUser(null);
  };

  const handleSimulate = async (count = 1) => {
    if (!user || user.role !== 'admin') return;
    setSimulating(true);
    try {
      await api.simulate('demo', count);
      await refreshMatchDetail();
    } catch {
      // handled silently
    } finally {
      setSimulating(false);
    }
  };

  const currentMatchBalls = match
    ? balls.filter((b) => b.matchCycle === match.matchCycle)
    : balls;

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[#F4F6FA] text-[#0F172A]">
      {/* Throttled polite ARIA live region */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>

      {/* Compact single-row header */}
      <header className="shrink-0 border-b border-[#E2E8F0] bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-3.5 py-2 sm:px-4">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#0F172A] text-[#10B981]">
              <Radio className="h-4 w-4" />
            </div>
            <span className="font-display text-lg font-extrabold tracking-tight text-[#0F172A]">
              Krikbuzz <span className="text-[#059669]">Live</span>
            </span>
          </div>

          {/* Desktop inline navigation — single compact header row! */}
          <nav aria-label="Match sections" className="hidden items-center gap-0.5 md:flex">
            {TABS.map(({ id, label, Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleSelectTab(id)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                    active
                      ? 'bg-[#0F172A] text-white'
                      : 'text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={toggleWicketAlerts}
              aria-label={wicketAlertsEnabled ? 'Disable wicket push notifications' : 'Enable wicket push notifications'}
              title={wicketAlertsEnabled ? 'Wicket push alerts ON' : 'Enable wicket push alerts'}
              className={`inline-flex h-8 w-8 items-center justify-center rounded-xl border transition ${
                wicketAlertsEnabled
                  ? 'border-[#059669]/40 bg-[#ECFDF5] text-[#059669]'
                  : 'border-[#E2E8F0] bg-white text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              {wicketAlertsEnabled ? <Bell className="h-4 w-4" /> : <BellOff className="h-4 w-4" />}
            </button>
            {user ? (
              <>
                <div className="hidden items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-xs sm:inline-flex">
                  <UserCircle2 className="h-4 w-4 text-[#059669]" />
                  <span className="max-w-[96px] truncate font-semibold text-[#0F172A]">{user.name}</span>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  aria-label="Sign out"
                  className="inline-flex h-8 items-center gap-1 rounded-xl border border-[#E2E8F0] bg-white px-2.5 text-xs font-medium text-[#475569] hover:bg-[#F8FAFC]"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="h-8 rounded-xl bg-[#0F172A] px-3 text-xs font-semibold text-white transition hover:bg-[#1E293B]"
              >
                Sign in
              </button>
            )}

            <button
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={menuOpen}
              aria-controls="mobile-nav-drawer"
              className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[#E2E8F0] bg-white text-[#0F172A] md:hidden"
            >
              {menuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile slide-over hamburger drawer */}
      {menuOpen && (
        <div className="fixed inset-0 z-40 md:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <div className="fixed inset-0 bg-[#0F172A]/45 backdrop-blur-[1px]" onClick={() => setMenuOpen(false)} />
          <aside id="mobile-nav-drawer" className="fixed top-0 right-0 bottom-0 flex w-72 max-w-[82vw] flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-4 py-3">
              <span className="font-display text-base font-extrabold text-[#0F172A]">
                Krikbuzz <span className="text-[#059669]">Live</span>
              </span>
              <button type="button" onClick={() => setMenuOpen(false)} aria-label="Close navigation menu" className="rounded-lg p-1.5 text-[#64748B]">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 space-y-1 overflow-y-auto p-3">
              {TABS.map(({ id, label, Icon }) => {
                const active = activeTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleSelectTab(id)}
                    className={`flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 text-sm font-semibold ${
                      active ? 'bg-[#0F172A] text-white' : 'text-[#334155] hover:bg-[#F1F5F9]'
                    }`}
                  >
                    <Icon className={`h-4 w-4 ${active ? 'text-[#10B981]' : 'text-[#64748B]'}`} />
                    {label}
                  </button>
                );
              })}
            </div>
            <div className="border-t border-[#E2E8F0] bg-[#F8FAFC] p-3">
              {user ? (
                <button
                  type="button"
                  onClick={() => {
                    handleLogout();
                    setMenuOpen(false);
                  }}
                  className="flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white text-xs font-semibold text-[#334155]"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sign out ({user.name})
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    setAuthModalOpen(true);
                  }}
                  className="h-10 w-full rounded-xl bg-[#0F172A] text-xs font-semibold text-white"
                >
                  Sign in / Create account
                </button>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Main app-shell workspace: fills exact remaining height — zero page sprawl! */}
      <main className="mx-auto flex w-full max-w-6xl flex-1 min-h-0 flex-col gap-2.5 overflow-hidden px-3 py-2.5 sm:gap-3 sm:px-4 sm:py-3">
        {loading && (
          <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-[#E2E8F0] bg-white text-center shadow-xs">
            <Loader2 className="h-7 w-7 animate-spin text-[#059669]" />
            <p className="mt-3 text-sm font-medium text-[#475569]">Connecting to live match…</p>
          </div>
        )}

        {!loading && error && !match && (
          <div role="alert" className="flex flex-1 flex-col items-center justify-center gap-3 rounded-2xl border border-[#FECACA] bg-[#FEF2F2] px-4 text-center">
            <AlertTriangle className="h-8 w-8 text-[#DC2626]" />
            <p className="text-sm font-semibold text-[#991B1B]">{error}</p>
            <button type="button" onClick={manualReload} className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#0F172A] px-4 text-xs font-semibold text-white">
              <RefreshCw className="h-3.5 w-3.5" />
              Retry
            </button>
          </div>
        )}

        {match && (
          <>
            {connStatus === 'offline' && (
              <div role="status" className="flex shrink-0 items-center justify-between gap-2 rounded-xl border border-[#FCD34D] bg-[#FFFBEB] px-3 py-1.5 text-[11px] text-[#92400E]">
                <span><strong>Offline:</strong> Cached scorecard (may be stale).</span>
                <button type="button" onClick={manualReload} className="font-bold underline">Retry</button>
              </div>
            )}

            <ScoreboardHero
              match={match}
              balls={currentMatchBalls}
              connStatus={connStatus}
              lastSeq={lastSeq}
              lastUpdatedAt={lastUpdatedAt}
              isAdmin={user?.role === 'admin'}
              onSimulate={handleSimulate}
              simulating={simulating}
            />

            {/* Active panel fills exact remaining viewport height */}
            <div className="flex-1 min-h-0 overflow-hidden">
              {activeTab === 'live' && (
                <div className="grid h-full min-h-0 grid-cols-1 gap-3 lg:grid-cols-12">
                  {/* Scrollable commentary column */}
                  <div className="flex h-full min-h-0 flex-col lg:col-span-8">
                    <CommentaryFeed balls={currentMatchBalls} summaries={summaries} limit={60} />
                  </div>

                  {/* Desktop single-focus rail: switcher + full-height panel (zero scrolling needed!) */}
                  <aside aria-label="Live interaction panel" className="hidden h-full min-h-0 flex-col gap-2 lg:col-span-4 lg:flex">
                    <div className="grid shrink-0 grid-cols-3 rounded-xl border border-[#E2E8F0] bg-white p-1 shadow-xs">
                      {[
                        { id: 'predict', label: 'Predict', Icon: Target },
                        { id: 'chat', label: 'Chat', Icon: MessageSquare },
                        { id: 'ask', label: 'Ask AI', Icon: Sparkles },
                      ].map(({ id, label, Icon }) => {
                        const active = railTab === id;
                        return (
                          <button
                            key={id}
                            type="button"
                            onClick={() => setRailTab(id)}
                            className={`inline-flex items-center justify-center gap-1 rounded-lg py-1.5 text-xs font-semibold transition ${
                              active ? 'bg-[#0F172A] text-white' : 'text-[#475569] hover:bg-[#F1F5F9]'
                            }`}
                          >
                            <Icon className="h-3.5 w-3.5" />
                            {label}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex-1 min-h-0 overflow-hidden">
                      {railTab === 'predict' && (
                        <PredictionsPanel match={match} user={user} onRequireAuth={() => setAuthModalOpen(true)} refreshKey={predictionVersion} />
                      )}
                      {railTab === 'chat' && (
                        <ChatPanel matchId="demo" messages={chatMessages} setMessages={setChatMessages} user={user} onRequireAuth={() => setAuthModalOpen(true)} />
                      )}
                      {railTab === 'ask' && <AskAiPanel matchId="demo" />}
                    </div>
                  </aside>
                </div>
              )}

              {activeTab === 'scorecard' && <ScorecardView match={match} />}

              {activeTab === 'predict' && (
                <div className="grid h-full min-h-0 grid-cols-1 gap-3 lg:grid-cols-12">
                  <div className="h-full min-h-0 lg:col-span-7">
                    <PredictionsPanel match={match} user={user} onRequireAuth={() => setAuthModalOpen(true)} refreshKey={predictionVersion} />
                  </div>
                  <div className="hidden h-full min-h-0 lg:col-span-5 lg:block">
                    <LeaderboardView leaderboard={leaderboard} user={user} />
                  </div>
                </div>
              )}

              {activeTab === 'leaderboard' && <LeaderboardView leaderboard={leaderboard} user={user} />}

              {activeTab === 'chat' && (
                <div className="mx-auto h-full min-h-0 max-w-2xl">
                  <ChatPanel matchId="demo" messages={chatMessages} setMessages={setChatMessages} user={user} onRequireAuth={() => setAuthModalOpen(true)} />
                </div>
              )}

              {activeTab === 'ask' && (
                <div className="mx-auto h-full min-h-0 max-w-2xl">
                  <AskAiPanel matchId="demo" />
                </div>
              )}

              {activeTab === 'analytics' && <AnalyticsHistoryView match={match} balls={currentMatchBalls} history={history} />}
            </div>
          </>
        )}
      </main>

      {/* Pinned mobile bottom navigation bar */}
      <nav
        aria-label="Mobile navigation"
        className="flex shrink-0 items-center justify-around border-t border-[#E2E8F0] bg-white px-1 pt-1.5 pb-[max(0.4rem,env(safe-area-inset-bottom))] md:hidden"
      >
        {BOTTOM_TABS.map(({ id, label, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => handleSelectTab(id)}
              className={`flex min-w-[54px] flex-col items-center gap-0.5 rounded-lg px-2 py-1 text-[10px] font-semibold transition ${
                active ? 'text-[#059669]' : 'text-[#64748B]'
              }`}
            >
              <Icon className="h-4 w-4" />
              {label}
            </button>
          );
        })}
      </nav>

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
      <AuthModal open={authModalOpen} onClose={() => setAuthModalOpen(false)} onSuccess={handleAuthSuccess} />
    </div>
  );
}
