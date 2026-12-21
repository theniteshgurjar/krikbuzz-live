import { useEffect, useRef, useState } from 'react';
import { MessageSquare, Send, ShieldAlert, Clock } from 'lucide-react';
import { api } from '../services/api.js';
import { formatTime } from '../utils/format.js';

export default function ChatPanel({ matchId = 'demo', messages, setMessages, user, onRequireAuth }) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null); // { kind: '422' | '429' | '503' | 'err', text }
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
          text: `Blocked by moderation: ${err.data?.reason || 'Abusive or inappropriate language is not allowed.'}`,
        });
      } else if (err.status === 429) {
        const wait = Math.max(1, Number(err.retryAfter) || Math.ceil((err.data?.retryAfterMs || 2000) / 1000));
        setCooldownSec(wait);
        setError({
          kind: '429',
          text: `Slow down! Limit is 5 messages per 10 seconds. Try again in ${wait}s.`,
        });
      } else if (err.status === 503) {
        setError({
          kind: '503',
          text: 'Chat moderation is temporarily unavailable. Message was not posted.',
        });
      } else {
        setError({ kind: 'err', text: err.message || 'Could not send message.' });
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex h-[520px] flex-col overflow-hidden rounded-2xl border border-[#26334D] bg-[#121A2A]">
      <div className="flex items-center justify-between border-b border-[#26334D] bg-[#162135] px-4 py-3">
        <h3 className="inline-flex items-center gap-2 font-display text-xl font-bold tracking-wide text-white uppercase">
          <MessageSquare className="h-4 w-4 text-[#B8FF4F]" />
          Fan Chat
        </h3>
        <span className="text-[10px] font-medium text-[#94A3B8]">
          Moderated · 5 msgs / 10s
        </span>
      </div>

      {/* Messages list */}
      <div className="flex-1 space-y-2.5 overflow-y-auto p-4" aria-live="polite" aria-relevant="additions">
        {messages.length === 0 ? (
          <div className="flex h-full items-center justify-center text-center text-xs text-[#64748B]">
            No messages yet. Cheer your team safely!
          </div>
        ) : (
          messages.map((m) => {
            const isMine = user && m.userId === user.id;
            return (
              <div
                key={m.id}
                className={`rounded-xl border px-3 py-2 text-xs ${
                  isMine
                    ? 'ml-6 border-[#B8FF4F]/30 bg-[#B8FF4F]/10'
                    : 'mr-6 border-[#26334D] bg-[#0B101B]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[10px]">
                  <span className={`font-bold ${isMine ? 'text-[#B8FF4F]' : 'text-[#7DD3FC]'}`}>
                    {m.userName}
                  </span>
                  <span className="text-[#64748B] tabular-nums">{formatTime(m.createdAt)}</span>
                </div>
                <p className="mt-1 break-words leading-relaxed text-[#E2E8F0]">{m.text}</p>
              </div>
            );
          })
        )}
        <div ref={listEndRef} />
      </div>

      {/* Error feedback */}
      {error && (
        <div
          role="alert"
          className={`mx-3 mb-2 flex items-start gap-2 rounded-xl border px-3 py-2 text-[11px] ${
            error.kind === '429'
              ? 'border-[#F59E0B]/40 bg-[#F59E0B]/10 text-[#FCD34D]'
              : 'border-[#F43F5E]/40 bg-[#F43F5E]/10 text-[#FDA4AF]'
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

      {/* Composer */}
      <form onSubmit={handleSend} className="border-t border-[#26334D] bg-[#0F1726] p-3">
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
            placeholder={user ? 'Share your reaction...' : 'Sign in to join fan chat...'}
            className="min-w-0 flex-1 rounded-xl border border-[#26334D] bg-[#0B101B] px-3 py-2 text-xs text-white placeholder:text-[#475569] focus:border-[#B8FF4F] focus:outline-none"
          />
          <button
            type="submit"
            disabled={sending || cooldownSec > 0 || (user && !text.trim())}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#B8FF4F] px-3.5 py-2 text-xs font-bold text-[#0B101B] transition hover:brightness-110 disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            {cooldownSec > 0 ? `${cooldownSec}s` : user ? 'Send' : 'Login'}
          </button>
        </div>
      </form>
    </div>
  );
}
