import { useState } from 'react';
import {
  BarChart3,
  ClipboardList,
  LogOut,
  MessageSquare,
  Radio,
  Sparkles,
  Target,
  Trophy,
  UserCircle2,
  AlertTriangle,
  Loader2,
  RefreshCw,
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

export default function App() {
  const [activeTab, setActiveTab] = useState('live');
  const [user, setUser] = useState(() => getStoredUser());
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [simulating, setSimulating] = useState(false);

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
      // handled silently in header status
    } finally {
      setSimulating(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0B101B] pb-20 text-[#F1F5F9] md:pb-8">
      {/* Throttled polite ARIA live region for screen readers (wickets / innings / fixture changes only) */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>

      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-[#26334D]/80 bg-[#0B101B]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#B8FF4F] text-[#0B101B] shadow-lg shadow-[#B8FF4F]/20">
              <Radio className="h-5 w-5" />
            </div>
            <div>
              <span className="font-display text-2xl font-extrabold tracking-wide text-white uppercase leading-none">
                Krikbuzz <span className="text-[#B8FF4F]">Live</span>
              </span>
              <p className="text-[10px] font-medium tracking-wider text-[#94A3B8] uppercase">
                AI-Powered Simulated Match Centre
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {user ? (
              <div className="flex items-center gap-2">
                <div className="hidden items-center gap-1.5 rounded-full border border-[#26334D] bg-[#121A2A] px-3 py-1.5 text-xs sm:inline-flex">
                  <UserCircle2 className="h-4 w-4 text-[#B8FF4F]" />
                  <span className="max-w-[120px] truncate font-semibold text-white">{user.name}</span>
                  {user.role === 'admin' && (
                    <span className="rounded bg-[#F59E0B]/20 px-1.5 py-0.5 text-[9px] font-bold text-[#FCD34D] uppercase">
                      Admin
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  aria-label="Sign out"
                  className="inline-flex items-center gap-1 rounded-xl border border-[#26334D] bg-[#121A2A] px-3 py-1.5 text-xs font-medium text-[#CBD5E1] hover:bg-[#1A253A] hover:text-white"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Sign Out</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="rounded-xl bg-[#B8FF4F] px-3.5 py-1.5 text-xs font-bold text-[#0B101B] transition hover:brightness-110"
              >
                Sign In
              </button>
            )}
          </div>
        </div>

        {/* Desktop navigation tabs */}
        <nav aria-label="Match sections" className="mx-auto hidden max-w-7xl gap-1 px-4 pb-2 md:flex">
          {TABS.map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? 'bg-[#B8FF4F]/15 text-[#B8FF4F] ring-1 ring-[#B8FF4F]/40'
                    : 'text-[#94A3B8] hover:bg-[#121A2A] hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl space-y-5 px-4 pt-4">
        {loading && (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-[#26334D] bg-[#121A2A] py-20 text-center">
            <Loader2 className="h-8 w-8 animate-spin text-[#B8FF4F]" />
            <p className="mt-3 text-sm font-medium text-[#CBD5E1]">Connecting to live match feed...</p>
          </div>
        )}

        {!loading && error && !match && (
          <div
            role="alert"
            className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-[#F43F5E]/40 bg-[#F43F5E]/10 px-4 py-12 text-center"
          >
            <AlertTriangle className="h-8 w-8 text-[#FDA4AF]" />
            <p className="text-sm font-semibold text-white">{error}</p>
            <button
              type="button"
              onClick={manualReload}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#B8FF4F] px-4 py-2 text-xs font-bold text-[#0B101B]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry Connection
            </button>
          </div>
        )}

        {match && (
          <>
            <ScoreboardHero
              match={match}
              balls={balls}
              connStatus={connStatus}
              lastSeq={lastSeq}
              lastUpdatedAt={lastUpdatedAt}
              isAdmin={user?.role === 'admin'}
              onSimulate={handleSimulate}
              simulating={simulating}
            />

            {activeTab === 'live' && (
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                <div className="space-y-5 lg:col-span-7">
                  <CommentaryFeed balls={balls} summaries={summaries} limit={30} />
                </div>
                <div className="space-y-5 lg:col-span-5">
                  <PredictionsPanel
                    match={match}
                    user={user}
                    onRequireAuth={() => setAuthModalOpen(true)}
                    compact
                  />
                  <ChatPanel
                    matchId="demo"
                    messages={chatMessages}
                    setMessages={setChatMessages}
                    user={user}
                    onRequireAuth={() => setAuthModalOpen(true)}
                  />
                </div>
              </div>
            )}

            {activeTab === 'scorecard' && <ScorecardView match={match} />}

            {activeTab === 'predict' && (
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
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
              <AnalyticsHistoryView match={match} balls={balls} history={history} />
            )}
          </>
        )}
      </main>

      {/* Mobile bottom navigation */}
      <nav
        aria-label="Mobile navigation"
        className="fixed right-0 bottom-0 left-0 z-30 flex items-center justify-around border-t border-[#26334D] bg-[#0B101B]/95 px-1 py-2 backdrop-blur-md md:hidden"
      >
        {TABS.slice(0, 5).map(({ id, label, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`flex flex-col items-center gap-0.5 rounded-lg px-2 py-1 text-[10px] font-semibold ${
                active ? 'text-[#B8FF4F]' : 'text-[#94A3B8]'
              }`}
            >
              <Icon className="h-4 w-4" />
              {label}
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setActiveTab('ask')}
          className={`flex flex-col items-center gap-0.5 rounded-lg px-2 py-1 text-[10px] font-semibold ${
            activeTab === 'ask' ? 'text-[#38BDF8]' : 'text-[#94A3B8]'
          }`}
        >
          <Sparkles className="h-4 w-4" />
          Ask
        </button>
      </nav>

      {/* Footer disclosure */}
      <footer className="mx-auto mt-10 hidden max-w-7xl px-4 text-center text-[11px] text-[#64748B] md:block">
        Krikbuzz Live · India AI Open 2026 Round 2 · All fixtures, squads, attributes, probabilities, and match outcomes are simulated.
      </footer>

      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={handleAuthSuccess}
      />
    </div>
  );
}
