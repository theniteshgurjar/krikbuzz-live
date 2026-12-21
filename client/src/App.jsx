import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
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
  const [railTab, setRailTab] = useState('predict'); // single-focus desktop rail switcher: predict | chat | ask
  const [user, setUser] = useState(() => getStoredUser());
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [simulating, setSimulating] = useState(false);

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
    manualReload,
    refreshMatchDetail,
  } = useMatchSocket('demo');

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
    <div className="min-h-screen bg-[#F3F5F8] pb-20 text-[#0F172A] md:pb-10">
      {/* Throttled polite ARIA live region */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>

      {/* Crisp sticky top header */}
      <header className="sticky top-0 z-30 border-b border-[#E2E8F0] bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#0E1F2E] text-[#10B981]">
              <Radio className="h-4 w-4" />
            </div>
            <div className="leading-tight">
              <span className="font-display text-lg font-extrabold tracking-tight text-[#0F172A]">
                Krikbuzz <span className="text-[#0D9488]">Live</span>
              </span>
              <span className="hidden text-[10px] font-medium text-[#64748B] sm:block">
                Simulated T20 Match Centre
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {user ? (
              <>
                <div className="hidden items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1 text-xs sm:inline-flex">
                  <UserCircle2 className="h-4 w-4 text-[#0D9488]" />
                  <span className="max-w-[120px] truncate font-semibold text-[#0F172A]">{user.name}</span>
                  {user.role === 'admin' && (
                    <span className="rounded bg-[#FEF3C7] px-1.5 py-0.5 text-[9px] font-bold text-[#92400E] uppercase">
                      Admin
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  aria-label="Sign out"
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-[#E2E8F0] bg-white px-2.5 text-xs font-medium text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Sign out</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="min-h-[36px] rounded-xl bg-[#0E1F2E] px-3.5 text-xs font-semibold text-white transition hover:bg-[#163046]"
              >
                Sign in
              </button>
            )}

            {/* Mobile hamburger button */}
            <button
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={menuOpen}
              aria-controls="mobile-nav-drawer"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#E2E8F0] bg-white text-[#0F172A] transition hover:bg-[#F8FAFC] md:hidden"
            >
              {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Desktop navigation bar (hidden on mobile — replaced by hamburger drawer) */}
        <nav
          aria-label="Match sections"
          className="mx-auto hidden max-w-6xl gap-1 border-t border-[#F1F5F9] px-4 py-1.5 md:flex"
        >
          {TABS.map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleSelectTab(id)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? 'bg-[#0E1F2E] text-white'
                    : 'text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Mobile slide-over hamburger menu drawer */}
      {menuOpen && (
        <div className="fixed inset-0 z-40 md:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <div
            className="fixed inset-0 bg-[#0F172A]/45 backdrop-blur-[1px]"
            onClick={() => setMenuOpen(false)}
          />
          <aside
            id="mobile-nav-drawer"
            className="fixed top-0 right-0 bottom-0 flex w-72 max-w-[82vw] flex-col bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-4 py-3">
              <span className="font-display text-base font-extrabold text-[#0F172A]">
                Krikbuzz <span className="text-[#0D9488]">Live</span>
              </span>
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                aria-label="Close navigation menu"
                className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-1 overflow-y-auto p-3">
              <p className="px-2 pb-1 text-[10px] font-semibold tracking-wider text-[#94A3B8] uppercase">
                Match centre
              </p>
              {TABS.map(({ id, label, Icon }) => {
                const active = activeTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleSelectTab(id)}
                    className={`flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 text-sm font-semibold transition ${
                      active
                        ? 'bg-[#0E1F2E] text-white'
                        : 'text-[#334155] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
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
                <div className="space-y-2">
                  <div className="flex items-center gap-2 px-1 text-xs">
                    <UserCircle2 className="h-5 w-5 text-[#0D9488]" />
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-[#0F172A]">{user.name}</p>
                      <p className="truncate text-[10px] text-[#64748B] uppercase">{user.role}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      handleLogout();
                      setMenuOpen(false);
                    }}
                    className="flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white text-xs font-semibold text-[#334155]"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Sign out
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    setAuthModalOpen(true);
                  }}
                  className="min-h-[42px] w-full rounded-xl bg-[#0E1F2E] text-xs font-semibold text-white"
                >
                  Sign in / Create account
                </button>
              )}
              <p className="mt-2.5 text-center text-[10px] text-[#94A3B8]">
                Simulated T20 fixtures & outcomes
              </p>
            </div>
          </aside>
        </div>
      )}

      {/* Main content */}
      <main className="mx-auto max-w-6xl space-y-4 px-3 pt-3 sm:px-4 sm:pt-4">
        {loading && (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-[#E2E8F0] bg-white py-16 text-center shadow-xs">
            <Loader2 className="h-7 w-7 animate-spin text-[#0D9488]" />
            <p className="mt-3 text-sm font-medium text-[#475569]">Connecting to live match…</p>
          </div>
        )}

        {!loading && error && !match && (
          <div
            role="alert"
            className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-12 text-center"
          >
            <AlertTriangle className="h-8 w-8 text-[#DC2626]" />
            <p className="text-sm font-semibold text-[#991B1B]">{error}</p>
            <button
              type="button"
              onClick={manualReload}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#0E1F2E] px-4 text-xs font-semibold text-white"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry
            </button>
          </div>
        )}

        {match && (
          <>
            {connStatus === 'offline' && (
              <div
                role="status"
                className="flex items-center justify-between gap-2 rounded-xl border border-[#FCD34D] bg-[#FFFBEB] px-3.5 py-2 text-xs text-[#92400E]"
              >
                <span>
                  <strong>Offline mode:</strong> Showing cached scorecard — scores may be stale until connectivity returns.
                </span>
                <button
                  type="button"
                  onClick={manualReload}
                  className="shrink-0 font-bold underline"
                >
                  Retry
                </button>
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

            {activeTab === 'live' && (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start">
                {/* Primary column: clean, unobstructed Ball-by-Ball Commentary */}
                <div className="space-y-3 lg:col-span-8">
                  {/* Slim 1-line prediction teaser on mobile/tablet only — opens dedicated Predict view */}
                  <button
                    type="button"
                    onClick={() => handleSelectTab('predict')}
                    className="flex w-full items-center justify-between gap-2 rounded-xl border border-[#99F6E4] bg-[#F0FDFA] px-3.5 py-2.5 text-left text-xs transition hover:bg-[#CCFBF1]/60 lg:hidden"
                  >
                    <span className="inline-flex items-center gap-2 font-semibold text-[#0F766E]">
                      <Target className="h-4 w-4 shrink-0" />
                      <span>
                        Predict Innings {match.currentInnings}, Over{' '}
                        {Math.min(
                          20,
                          match.currentOver +
                            (match.lockedOverKey >= match.currentInnings * 100 + match.currentOver ? 1 : 0),
                        )}{' '}
                        runs
                      </span>
                    </span>
                    <span className="shrink-0 font-bold text-[#0D9488]">Play →</span>
                  </button>

                  <CommentaryFeed balls={currentMatchBalls} summaries={summaries} limit={30} />
                </div>

                {/* Desktop-only single-focus engagement rail (switches cleanly — never stacks!) */}
                <aside
                  aria-label="Live interaction panel"
                  className="hidden lg:sticky lg:top-[104px] lg:col-span-4 lg:block"
                >
                  <div className="mb-2.5 grid grid-cols-3 rounded-xl border border-[#E2E8F0] bg-white p-1 shadow-xs">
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
                          className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition ${
                            active
                              ? 'bg-[#0E1F2E] text-white'
                              : 'text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
                          }`}
                        >
                          <Icon className="h-3.5 w-3.5" />
                          {label}
                        </button>
                      );
                    })}
                  </div>

                  {railTab === 'predict' && (
                    <PredictionsPanel
                      match={match}
                      user={user}
                      onRequireAuth={() => setAuthModalOpen(true)}
                      compact
                    />
                  )}
                  {railTab === 'chat' && (
                    <ChatPanel
                      matchId="demo"
                      messages={chatMessages}
                      setMessages={setChatMessages}
                      user={user}
                      onRequireAuth={() => setAuthModalOpen(true)}
                    />
                  )}
                  {railTab === 'ask' && <AskAiPanel matchId="demo" />}
                </aside>
              </div>
            )}

            {activeTab === 'scorecard' && <ScorecardView match={match} />}

            {activeTab === 'predict' && (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                <div className="lg:col-span-7">
                  <PredictionsPanel
                    match={match}
                    user={user}
                    onRequireAuth={() => setAuthModalOpen(true)}
                  />
                </div>
                <div className="lg:col-span-5">
                  <LeaderboardView leaderboard={leaderboard} user={user} />
                </div>
              </div>
            )}

            {activeTab === 'leaderboard' && (
              <LeaderboardView leaderboard={leaderboard} user={user} />
            )}

            {activeTab === 'chat' && (
              <div className="mx-auto max-w-2xl">
                <ChatPanel
                  matchId="demo"
                  messages={chatMessages}
                  setMessages={setChatMessages}
                  user={user}
                  onRequireAuth={() => setAuthModalOpen(true)}
                />
              </div>
            )}

            {activeTab === 'ask' && (
              <div className="mx-auto max-w-2xl">
                <AskAiPanel matchId="demo" />
              </div>
            )}

            {activeTab === 'analytics' && (
              <AnalyticsHistoryView match={match} balls={currentMatchBalls} history={history} />
            )}
          </>
        )}
      </main>

      {/* Clean mobile bottom tab bar */}
      <nav
        aria-label="Mobile navigation"
        className="fixed right-0 bottom-0 left-0 z-30 flex items-center justify-around border-t border-[#E2E8F0] bg-white/95 px-1 pt-1.5 pb-[max(0.45rem,env(safe-area-inset-bottom))] backdrop-blur-md md:hidden"
      >
        {BOTTOM_TABS.map(({ id, label, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`flex min-w-[56px] flex-col items-center gap-0.5 rounded-lg px-2 py-1 text-[10px] font-semibold transition ${
                active ? 'text-[#0D9488]' : 'text-[#64748B]'
              }`}
            >
              <Icon className="h-4 w-4" />
              {label}
            </button>
          );
        })}
      </nav>

      <footer className="mx-auto mt-10 hidden max-w-6xl px-4 text-center text-[11px] text-[#64748B] md:block">
        Krikbuzz Live · India AI Open 2026 Round 2 · Fixtures, squads, attributes, probabilities & outcomes are simulated.
      </footer>

      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={handleAuthSuccess}
      />
    </div>
  );
}
