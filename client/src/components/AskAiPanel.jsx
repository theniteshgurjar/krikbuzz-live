import { useState } from 'react';
import { Bot, CheckCircle2, Loader2, Send, ShieldX, Sparkles } from 'lucide-react';
import { api } from '../services/api.js';

const SUGGESTED_QUESTIONS = [
  'Who is the top scorer?',
  'What is the current score?',
  'Who has taken the most wickets?',
  'What is the required run rate?',
  'What happened in the previous over?',
  'What is the current partnership?',
  'What was the last match result?',
];

export default function AskAiPanel({ matchId = 'demo' }) {
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState([]);
  const [error, setError] = useState('');

  const submitQuestion = async (rawQ) => {
    const q = rawQ.trim();
    if (!q || loading) return;
    setError('');
    setQuestion('');
    setLoading(true);
    setMessages((prev) => [...prev, { id: `u-${Date.now()}`, role: 'user', text: q }]);

    try {
      const res = await api.askMatch(matchId, q);
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: res.answer,
          refused: Boolean(res.refused),
          grounded: Boolean(res.grounded),
          toolsUsed: res.toolsUsed || [],
          asOfSeq: res.asOfSeq,
          matchCycle: res.matchCycle,
        },
      ]);
    } catch (err) {
      setError(err.message || 'Could not reach Ask the Match right now.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex h-[540px] flex-col overflow-hidden rounded-2xl border border-[#26334D] bg-[#121A2A]">
      <div className="flex items-center justify-between border-b border-[#26334D] bg-[#162135] px-4 py-3">
        <div>
          <h3 className="inline-flex items-center gap-2 font-display text-xl font-bold tracking-wide text-white uppercase">
            <Sparkles className="h-4 w-4 text-[#38BDF8]" />
            Ask the Match
          </h3>
          <p className="text-[10px] text-[#94A3B8]">
            DB-grounded answers via allowlisted tools · refuses unanswerable questions
          </p>
        </div>
      </div>

      {/* Conversation area */}
      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {messages.length === 0 && (
          <div className="space-y-3">
            <div className="flex items-start gap-2.5 rounded-xl border border-[#38BDF8]/25 bg-[#38BDF8]/5 p-3 text-xs text-[#CBD5E1]">
              <Bot className="mt-0.5 h-4 w-4 shrink-0 text-[#38BDF8]" />
              <p>
                Ask anything about the live simulated match — every number is pulled deterministically from MongoDB and pinned to the latest delivery sequence.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {SUGGESTED_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => submitQuestion(q)}
                  className="rounded-full border border-[#26334D] bg-[#0B101B] px-3 py-1.5 text-[11px] text-[#CBD5E1] transition hover:border-[#38BDF8]/50 hover:text-white"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m) =>
          m.role === 'user' ? (
            <div key={m.id} className="ml-8 rounded-xl bg-[#B8FF4F]/15 px-3.5 py-2.5 text-xs text-white">
              {m.text}
            </div>
          ) : (
            <div
              key={m.id}
              className={`mr-6 rounded-xl border px-3.5 py-2.5 text-xs ${
                m.refused
                  ? 'border-[#F59E0B]/35 bg-[#F59E0B]/10 text-[#FDE68A]'
                  : 'border-[#38BDF8]/30 bg-[#0B101B] text-[#E2E8F0]'
              }`}
            >
              <p className="leading-relaxed">{m.text}</p>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-[10px] tabular-nums">
                {m.refused ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#F59E0B]/20 px-2 py-0.5 font-semibold text-[#FCD34D]">
                    <ShieldX className="h-3 w-3" />
                    Refused (out of stored data)
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#22C55E]/15 px-2 py-0.5 font-semibold text-[#86EFAC]">
                    <CheckCircle2 className="h-3 w-3" />
                    Grounded
                  </span>
                )}
                {m.toolsUsed?.map((tool) => (
                  <span key={tool} className="rounded bg-[#1A253A] px-1.5 py-0.5 font-mono text-[#94A3B8]">
                    {tool}
                  </span>
                ))}
                {m.asOfSeq != null && (
                  <span className="text-[#64748B]">
                    as of seq #{m.asOfSeq} (C{m.matchCycle})
                  </span>
                )}
              </div>
            </div>
          ),
        )}

        {loading && (
          <div className="inline-flex items-center gap-2 rounded-xl border border-[#26334D] bg-[#0B101B] px-3 py-2 text-xs text-[#94A3B8]">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#38BDF8]" />
            Checking stored match data...
          </div>
        )}

        {error && (
          <div role="alert" className="rounded-xl border border-[#F43F5E]/40 bg-[#F43F5E]/10 px-3 py-2 text-xs text-[#FDA4AF]">
            {error}
          </div>
        )}
      </div>

      {/* Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submitQuestion(question);
        }}
        className="border-t border-[#26334D] bg-[#0F1726] p-3"
      >
        <div className="flex gap-2">
          <label htmlFor="ask-ai-input" className="sr-only">
            Ask a question about the match
          </label>
          <input
            id="ask-ai-input"
            type="text"
            maxLength={300}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask e.g. How many runs does Kohli have?"
            className="min-w-0 flex-1 rounded-xl border border-[#26334D] bg-[#0B101B] px-3 py-2 text-xs text-white placeholder:text-[#475569] focus:border-[#38BDF8] focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading || !question.trim()}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#38BDF8] px-3.5 py-2 text-xs font-bold text-[#061321] transition hover:brightness-110 disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            Ask
          </button>
        </div>
      </form>
    </div>
  );
}
