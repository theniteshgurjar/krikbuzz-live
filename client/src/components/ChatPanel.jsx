import { useEffect, useRef, useState } from 'react';
import { Clock, MessageSquare, Send, ShieldAlert } from 'lucide-react';
import { api } from '../services/api.js';
import { formatTime } from '../utils/format.js';

export default function ChatPanel({ matchId = 'demo', messages, setMessages, user, onRequireAuth }) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);
  const [cooldownSec, setCooldownSec] = useState(0);
  const listEndRef = useRef(null);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages.length]);

  useEffect(() => {
    if (cooldownSec <= 0) return undefined;
    const t = setTimeout(() => setCooldownSec((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [cooldownSec]);

  const handleSend = async (e) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    const clean = text.trim();
    if (!clean) return;
    setSending(true);
    setError(null);
    try {
      const res = await api.postChat(matchId, clean);
      setText('');
      if (res.message) {
        setMessages((prev) =>
          prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message].slice(-100),
        );
      }
    } catch (err) {
      if (err.status === 422) {
        setError({
          kind: '422',
          text: `Blocked: ${err.data?.reason || 'Abusive language is not allowed.'}`,
        });
      } else if (err.status === 429) {
        const wait = Math.max(1, Number(err.retryAfter) || Math.ceil((err.data?.retryAfterMs || 2000) / 1000));
        setCooldownSec(wait);
        setError({ kind: '429', text: `Limit reached (5 / 10s). Wait ${wait}s.` });
      } else if (err.status === 503) {
        setError({ kind: '503', text: 'Moderation temporarily unavailable. Message not sent.' });
      } else {
        setError({ kind: 'err', text: err.message || 'Could not send message.' });
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-xs">
      {/* Pinned header */}
      <div className="flex shrink-0 items-center justify-between border-b border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5">
        <h3 className="inline-flex items-center gap-1.5 font-display text-sm font-bold text-[#0F172A]">
          <MessageSquare className="h-3.5 w-3.5 text-[#059669]" />
          Fan chat
        </h3>
        <span className="text-[10px] font-medium text-[#64748B]">Moderated · 5/10s</span>
      </div>

      {/* Scrollable messages */}
      <div className="app-scroll flex-1 min-h-0 space-y-2 overflow-y-auto bg-[#F8FAFC]/60 p-3" aria-live="polite" aria-relevant="additions">
        {messages.length === 0 ? (
          <div className="flex h-full items-center justify-center text-center text-xs text-[#94A3B8]">
            No messages yet. Say hi to fellow fans!
          </div>
        ) : (
          messages.map((m) => {
            const isMine = user && m.userId === user.id;
            return (
              <div
                key={m.id}
                className={`rounded-xl border px-3 py-2 text-xs ${
                  isMine
                    ? 'ml-6 border-[#A7F3D0] bg-[#ECFDF5]'
                    : 'mr-6 border-[#E2E8F0] bg-white'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[10px]">
                  <span className={`font-bold ${isMine ? 'text-[#047857]' : 'text-[#0F172A]'}`}>
                    {m.userName}
                  </span>
                  <span className="text-[#94A3B8] tabular-nums">{formatTime(m.createdAt)}</span>
                </div>
                <p className="mt-0.5 break-words leading-relaxed text-[#334155]">{m.text}</p>
              </div>
            );
          })
        )}
        <div ref={listEndRef} />
      </div>

      {/* Pinned error banner */}
      {error && (
        <div
          role="alert"
          className={`mx-2.5 mb-2 flex shrink-0 items-start gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] ${
            error.kind === '429'
              ? 'border-[#FCD34D] bg-[#FFFBEB] text-[#92400E]'
              : 'border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]'
          }`}
        >
          {error.kind === '429' ? (
            <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          ) : (
            <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          )}
          <span>{error.text}</span>
        </div>
      )}

      {/* Pinned composer — always visible without scrolling! */}
      <form onSubmit={handleSend} className="shrink-0 border-t border-[#E2E8F0] bg-white p-2.5">
        <div className="flex gap-2">
          <label htmlFor="chat-input" className="sr-only">
            Fan chat message
          </label>
          <input
            id="chat-input"
            type="text"
            maxLength={300}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={user ? 'Write a message…' : 'Sign in to chat…'}
            className="min-w-0 flex-1 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#059669] focus:bg-white focus:outline-none"
          />
          <button
            type="submit"
            disabled={sending || cooldownSec > 0 || (user && !text.trim())}
            className="inline-flex h-9 shrink-0 items-center gap-1 rounded-xl bg-[#0F172A] px-3.5 text-xs font-bold text-white transition hover:bg-[#1E293B] disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            {cooldownSec > 0 ? `${cooldownSec}s` : user ? 'Send' : 'Login'}
          </button>
        </div>
      </form>
    </div>
  );
}
