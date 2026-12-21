import { useEffect, useRef, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  Loader2,
  Mic,
  MicOff,
  Send,
  ShieldX,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { api } from '../services/api.js';

const SUGGESTED_QUESTIONS = [
  'Who is the top scorer?',
  'What is the current score?',
  'Who has taken the most wickets?',
  'What is the required run rate?',
  'What happened in the previous over?',
  'What is the current partnership?',
];

export default function AskAiPanel({ matchId = 'demo' }) {
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState([]);
  const [error, setError] = useState('');
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef(null);

  const speechSupported =
    typeof window !== 'undefined' &&
    Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
  const ttsSupported = typeof window !== 'undefined' && Boolean(window.speechSynthesis);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
    };
  }, []);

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
          toolsUsed: res.toolsUsed || [],
          asOfSeq: res.asOfSeq,
          matchCycle: res.matchCycle,
        },
      ]);
    } catch (err) {
      setError(err.message || 'Could not reach Ask the Match.');
    } finally {
      setLoading(false);
    }
  };

  const toggleVoiceInput = () => {
    if (!speechSupported) {
      setError('Voice input is not supported in this browser. Please type your question.');
      return;
    }

    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    const recognition = new SpeechRecognition();
    recognition.lang = 'en-IN';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      if (transcript.trim()) {
        submitQuestion(transcript);
      }
    };
    recognition.onerror = () => {
      setError('Could not capture voice input. Please try again or type your question.');
      setListening(false);
    };
    recognition.onend = () => {
      setListening(false);
    };

    setError('');
    recognitionRef.current = recognition;
    setListening(true);
    recognition.start();
  };

  const speakAnswer = (text) => {
    if (!ttsSupported) return;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'en-IN';
      window.speechSynthesis.speak(utterance);
    } catch {
      // ignore synthesis errors
    }
  };

  return (
    <div className="flex h-[calc(100dvh-290px)] min-h-[360px] max-h-[560px] flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-xs">
      <div className="flex items-center justify-between gap-2 border-b border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3">
        <div>
          <h3 className="inline-flex items-center gap-2 font-display text-sm font-bold text-[#0F172A]">
            <Sparkles className="h-4 w-4 text-[#2563EB]" />
            Ask the match
          </h3>
          <p className="text-[11px] text-[#64748B]">Grounded stats · text or voice input</p>
        </div>
        {speechSupported && (
          <span className="rounded-full bg-[#EFF6FF] px-2 py-0.5 text-[10px] font-semibold text-[#1D4ED8]">
            Voice ready
          </span>
        )}
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto bg-[#F8FAFC]/50 p-3">
        {messages.length === 0 && (
          <div className="space-y-3">
            <div className="flex items-start gap-2 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] p-3 text-xs text-[#1E40AF]">
              <Bot className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB]" />
              <p>Tap a question, type your own, or use the mic to ask about the live match.</p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {SUGGESTED_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => submitQuestion(q)}
                  className="rounded-full border border-[#CBD5E1] bg-white px-3 py-1.5 text-[11px] font-medium text-[#334155] transition hover:border-[#0D9488] hover:text-[#0F766E]"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m) =>
          m.role === 'user' ? (
            <div key={m.id} className="ml-8 rounded-xl bg-[#0E1F2E] px-3.5 py-2.5 text-xs text-white">
              {m.text}
            </div>
          ) : (
            <div
              key={m.id}
              className={`mr-4 rounded-xl border px-3.5 py-2.5 text-xs ${
                m.refused
                  ? 'border-[#FCD34D] bg-[#FFFBEB] text-[#92400E]'
                  : 'border-[#E2E8F0] bg-white text-[#1E293B]'
              }`}
            >
              <p className="leading-relaxed">{m.text}</p>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5 text-[10px] tabular-nums">
                <div className="flex flex-wrap items-center gap-1.5">
                  {m.refused ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF3C7] px-2 py-0.5 font-semibold text-[#92400E]">
                      <ShieldX className="h-3 w-3" />
                      Refused
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#CCFBF1] px-2 py-0.5 font-semibold text-[#0F766E]">
                      <CheckCircle2 className="h-3 w-3" />
                      Verified
                    </span>
                  )}
                  {m.toolsUsed?.map((tool) => (
                    <span key={tool} className="rounded bg-[#F1F5F9] px-1.5 py-0.5 font-mono text-[#475569]">
                      {tool}
                    </span>
                  ))}
                  {m.asOfSeq != null && (
                    <span className="text-[#94A3B8]">seq #{m.asOfSeq}</span>
                  )}
                </div>

                {ttsSupported && (
                  <button
                    type="button"
                    onClick={() => speakAnswer(m.text)}
                    aria-label="Read answer aloud"
                    className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
                  >
                    <Volume2 className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>
          ),
        )}

        {loading && (
          <div className="inline-flex items-center gap-2 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#64748B]">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#2563EB]" />
            Checking database…
          </div>
        )}

        {error && (
          <div role="alert" className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#B91C1C]">
            {error}
          </div>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          submitQuestion(question);
        }}
        className="border-t border-[#E2E8F0] bg-white p-2.5"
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
            placeholder={listening ? 'Listening…' : 'Ask e.g. Top scorer?'}
            className="min-w-0 flex-1 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2.5 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#2563EB] focus:bg-white focus:outline-none sm:text-xs"
          />
          {speechSupported && (
            <button
              type="button"
              onClick={toggleVoiceInput}
              aria-label={listening ? 'Stop voice input' : 'Ask by voice'}
              className={`inline-flex min-h-[42px] w-[42px] shrink-0 items-center justify-center rounded-xl border transition ${
                listening
                  ? 'border-[#DC2626] bg-[#FEF2F2] text-[#DC2626] animate-pulse'
                  : 'border-[#CBD5E1] bg-white text-[#475569] hover:border-[#2563EB] hover:text-[#2563EB]'
              }`}
            >
              {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>
          )}
          <button
            type="submit"
            disabled={loading || !question.trim()}
            className="inline-flex min-h-[42px] shrink-0 items-center gap-1 rounded-xl bg-[#2563EB] px-3.5 text-xs font-bold text-white transition hover:bg-[#1D4ED8] disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            Ask
          </button>
        </div>
      </form>
    </div>
  );
}
