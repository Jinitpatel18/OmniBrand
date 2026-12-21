"use client";

/**
 * OmniBot — professional chat widget (v7, 2026-12-21).
 *
 * Behaviour (owner-chosen: "wave once, then button only"):
 * - ~1.2s after page load a robot mascot bounces in at the
 *   bottom-right, waves its hand and shows a "Hello!" bubble.
 * - After the greeting (~7s) it tucks away leaving only the round
 *   gradient button. (Close button dismisses it instantly.)
 * - Hovering the button brings a mini robot back for a quick wave.
 * - Clicking the robot/button opens the larger chat panel.
 * - `prefers-reduced-motion`: no intro teaser, no waving/bobbing.
 *
 * Answers come from the project knowledge base in
 * src/lib/landing/project-data.ts (client first, /api/ai/chat
 * fallback).
 */

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Send, X, Sparkles } from "lucide-react";
import {
  CONTACT_EMAIL,
  FALLBACK_ANSWER,
  answerFromKnowledgeBase,
  trackEvent,
} from "@/lib/landing/project-data";

interface ChatMsg { role: "user" | "bot"; text: string; intent?: string }

const QUICK_QUESTIONS = [
  "What is OmniBrand?",
  "Which modules does it have?",
  "How does publishing work?",
  "What does it cost?",
  "Do I need technical skills?",
  "Contact email?",
  "Is it multi-tenant & secure?",
];

const WELCOME: ChatMsg = {
  role: "bot",
  text: "Hello! I'm OmniBot, your friendly guide to OmniBrand. Ask me about features, publishing, pricing — or anything else. No technical skills needed to use the product!",
};

/** Cute SVG robot. `waving` animates the right arm; eyes blink via CSS. */
function RobotMascot({ waving = false, className = "" }: { waving?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 170 180" className={className} role="img" aria-label="OmniBot robot mascot">
      <defs>
        <linearGradient id="robotShell" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#8b5cf6" /><stop offset="55%" stopColor="#ff2d95" /><stop offset="100%" stopColor="#ffb84d" />
        </linearGradient>
        <linearGradient id="robotFace" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#120826" /><stop offset="100%" stopColor="#07060f" />
        </linearGradient>
      </defs>
      <line x1="85" y1="34" x2="85" y2="16" stroke="#8b5cf6" strokeWidth="5" strokeLinecap="round" />
      <circle cx="85" cy="12" r="8" fill="#c8ff3d" stroke="#fff" strokeWidth="2.5" />
      <rect x="18" y="66" width="12" height="26" rx="6" fill="#c8ff3d" />
      <rect x="140" y="66" width="12" height="26" rx="6" fill="#c8ff3d" />
      <path d="M38 118 q-16 10 -13 26" fill="none" stroke="#8b5cf6" strokeWidth="11" strokeLinecap="round" />
      <circle cx="25" cy="147" r="9" fill="#fde68a" stroke="#fff" strokeWidth="2" />
      <g className={`robot-arm ${waving ? "robot-waving" : ""}`}>
        <path d="M132 112 q20 -14 22 -32" fill="none" stroke="#ff2d95" strokeWidth="11" strokeLinecap="round" />
        <circle cx="156" cy="76" r="10" fill="#fde68a" stroke="#fff" strokeWidth="2" />
        <path d="M150 68 l-3 -7 M158 66 l1 -8 M165 70 l5 -6" stroke="#ffb84d" strokeWidth="3" strokeLinecap="round" />
      </g>
      <rect x="52" y="112" width="66" height="52" rx="18" fill="url(#robotShell)" />
      <circle cx="85" cy="136" r="11" fill="#fff" opacity="0.95" />
      <path d="M85 142 c-5 -4 -8 -6.5 -8 -9.5 c0 -2.6 2 -4.5 4.5 -4.5 c1.6 0 2.9 0.9 3.5 2 c0.6 -1.1 1.9 -2 3.5 -2 c2.5 0 4.5 1.9 4.5 4.5 c0 3 -3 5.5 -8 9.5 z" fill="#F43F5E" />
      <rect x="30" y="32" width="110" height="84" rx="30" fill="url(#robotShell)" />
      <rect x="42" y="44" width="86" height="62" rx="22" fill="url(#robotFace)" />
      <g className="robot-eyes">
        <circle cx="68" cy="72" r="7.5" fill="#67E8F9" />
        <circle cx="102" cy="72" r="7.5" fill="#67E8F9" />
        <circle cx="70.5" cy="69.5" r="2.4" fill="#fff" />
        <circle cx="104.5" cy="69.5" r="2.4" fill="#fff" />
      </g>
      <path d="M72 90 q13 9 26 0" fill="none" stroke="#67E8F9" strokeWidth="4" strokeLinecap="round" />
      <circle cx="54" cy="88" r="5" fill="#F9A8D4" opacity="0.85" />
      <circle cx="116" cy="88" r="5" fill="#F9A8D4" opacity="0.85" />
      <rect x="76" y="108" width="18" height="8" rx="3" fill="#334155" />
      <ellipse cx="70" cy="170" rx="12" ry="5" fill="#475569" />
      <ellipse cx="100" cy="170" rx="12" ry="5" fill="#475569" />
      <style jsx>{`
        .robot-arm { transform-box: fill-box; transform-origin: 12% 88%; }
        .robot-waving { animation: robot-wave 0.85s ease-in-out infinite alternate; }
        @keyframes robot-wave { from { transform: rotate(6deg); } to { transform: rotate(-32deg); } }
        .robot-eyes { animation: robot-blink 4.2s infinite; transform-box: fill-box; transform-origin: center; }
        @keyframes robot-blink { 0%, 92%, 100% { transform: scaleY(1); } 95% { transform: scaleY(0.12); } }
        @media (prefers-reduced-motion: reduce) {
          .robot-waving, .robot-eyes { animation: none; }
        }
      `}</style>
    </svg>
  );
}

export const ChatBot = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<ChatMsg[]>([WELCOME]);
  const [typing, setTyping] = useState(false);
  const [intro, setIntro] = useState(false);
  const [hoverWave, setHoverWave] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const dismissedRef = useRef(false);

  useEffect(() => {
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const show = window.setTimeout(() => { if (!dismissedRef.current) setIntro(true); }, 1200);
    const hide = window.setTimeout(() => setIntro(false), 8200);
    return () => { window.clearTimeout(show); window.clearTimeout(hide); };
  }, []);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, typing, isOpen]);

  useEffect(() => { if (isOpen) inputRef.current?.focus(); }, [isOpen]);

  const openChat = () => {
    dismissedRef.current = true;
    setIntro(false);
    setHoverWave(false);
    setIsOpen(true);
    trackEvent("chat_open", {});
  };

  const ask = async (raw: string) => {
    const q = raw.trim();
    if (!q || typing) return;
    setMessages((m) => [...m, { role: "user", text: q }]);
    setInput("");
    trackEvent("chat_question", { length: q.length });
    const local = answerFromKnowledgeBase(q);
    setTyping(true);
    const started = Date.now();
    try {
      let answer: string;
      if (local) answer = local.answer;
      else {
        const res = await fetch("/api/ai/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message: q }),
        });
        if (!res.ok) throw new Error(`chat api ${res.status}`);
        const data = (await res.json()) as { response?: string };
        answer = data.response || FALLBACK_ANSWER;
      }
      const wait = Math.max(0, 420 - (Date.now() - started));
      if (wait) await new Promise((r) => setTimeout(r, wait));
      setMessages((m) => [...m, { role: "bot", text: answer }]);
    } catch {
      setMessages((m) => [...m, { role: "bot", text: FALLBACK_ANSWER }]);
    } finally {
      setTyping(false);
    }
  };

  return (
    <div className="omnibot-widget fixed bottom-4 right-4 z-50 flex flex-col items-end gap-2 sm:bottom-6 sm:right-6">
      {/* Big robot intro teaser */}
      <AnimatePresence>
        {intro && !isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 40, scale: 0.7 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.8 }}
            transition={{ type: "spring", stiffness: 260, damping: 18 }}
            className="flex items-end gap-3"
          >
            <div className="relative mb-16 w-60 rounded-3xl rounded-br-md border border-[rgba(255,255,255,0.1)] bg-[#0b0a1f]/95 p-4 shadow-2xl shadow-violet-900/40 backdrop-blur-xl">
              <button
                onClick={() => { dismissedRef.current = true; setIntro(false); }}
                aria-label="Dismiss greeting"
                className="absolute -right-2 -top-2 rounded-full bg-[rgba(255,255,255,0.1)] p-1 text-[rgba(255,255,255,0.8)] shadow transition hover:bg-[rgba(255,255,255,0.2)] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-violet-300/40"
              >
                <X size={12} />
              </button>
              <p className="flex items-center gap-2 text-sm font-extrabold text-[#ffffff]">
                <Sparkles className="h-4 w-4 text-[#c8ff3d]" /> Hello! I&apos;m OmniBot
              </p>
              <p className="mt-1 text-[13px] leading-snug text-[#b9b6d4]">Need help exploring OmniBrand? Tap me and ask anything.</p>
              <button onClick={openChat} className="mt-3 w-full rounded-full bg-[linear-gradient(100deg,#8b5cf6,#ff2d95_55%,#ffb84d)] py-2 text-sm font-bold text-[#ffffff] shadow-md shadow-pink-600/30 transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-violet-300/40">
                Chat with me
              </button>
            </div>
            <button onClick={openChat} aria-label="Open chat with OmniBot" className="group relative rounded-full focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-violet-300/40">
              <motion.span className="block" animate={{ y: [0, -7, 0] }} transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}>
                <RobotMascot waving className="h-36 w-36 drop-shadow-2xl transition-transform group-hover:scale-105 sm:h-44 sm:w-44" />
              </motion.span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Chat panel */}
      <AnimatePresence>
        {isOpen && (
          <motion.section
            initial={{ opacity: 0, scale: 0.92, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.92, y: 20 }}
            transition={{ type: "spring", stiffness: 320, damping: 26 }}
            aria-label="OmniBot project assistant"
            className="flex h-[min(620px,82vh)] w-[min(420px,calc(100vw-2rem))] flex-col overflow-hidden rounded-[1.75rem] border border-[rgba(255,255,255,0.1)] bg-[#0b0a1f]/95 text-[#e9e6ff] shadow-2xl shadow-violet-900/40 backdrop-blur-xl"
          >
            <header className="flex items-center justify-between border-b border-[rgba(255,255,255,0.1)] bg-[linear-gradient(100deg,#8b5cf6,#ff2d95_55%,#ffb84d)] px-5 py-3.5 text-[#ffffff]">
              <div className="flex items-center gap-3">
                <RobotMascot className="h-12 w-12 shrink-0" />
                <div>
                  <p className="flex items-center gap-2 font-extrabold leading-tight">
                    OmniBot
                    <span className="rounded-full bg-[rgba(255,255,255,0.2)] px-2 py-0.5 font-mono text-[10px] font-bold">ONLINE</span>
                  </p>
                  <p className="text-xs text-[rgba(255,255,255,0.8)]">Ask me anything about OmniBrand</p>
                </div>
              </div>
              <button onClick={() => setIsOpen(false)} aria-label="Close chat" className="rounded-full p-1.5 text-[rgba(255,255,255,0.8)] transition hover:bg-[rgba(255,255,255,0.15)] hover:text-[#ffffff] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[rgba(255,255,255,0.4)]">
                <X size={18} />
              </button>
            </header>

            <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto bg-[linear-gradient(180deg,rgba(139,92,246,0.08),transparent)] px-4 py-4" aria-live="polite">
              {messages.map((msg, i) => (
                <div key={i} className={msg.role === "user" ? "flex justify-end" : "flex items-end gap-2"}>
                  {msg.role === "bot" && <RobotMascot className="h-8 w-8 shrink-0" />}
                  <div
                    className={`max-w-[85%] whitespace-pre-line rounded-3xl px-4 py-3 text-sm leading-relaxed shadow-sm ${
                      msg.role === "user"
                        ? "rounded-br-md bg-[linear-gradient(100deg,#8b5cf6,#ff2d95)] text-[#ffffff]"
                        : "rounded-bl-md border border-[rgba(255,255,255,0.1)] bg-[rgba(255,255,255,0.05)] text-[#e9e6ff]"
                    }`}
                  >
                    {msg.text}
                  </div>
                </div>
              ))}
              {typing && (
                <div className="flex items-end gap-2" aria-label="OmniBot is typing">
                  <RobotMascot waving className="h-8 w-8 shrink-0" />
                  <div className="flex gap-1.5 rounded-3xl rounded-bl-md border border-[rgba(255,255,255,0.1)] bg-[rgba(255,255,255,0.05)] px-4 py-3 shadow-sm">
                    {[0, 1, 2].map((d) => (
                      <span key={d} className="h-2 w-2 animate-bounce rounded-full bg-[#c8ff3d]" style={{ animationDelay: `${d * 140}ms` }} />
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="border-t border-[rgba(255,255,255,0.1)] bg-[#0b0a1f]/80 px-4 pb-2 pt-3">
              <div className="flex flex-wrap gap-1.5">
                {QUICK_QUESTIONS.map((q) => (
                  <button key={q} onClick={() => void ask(q)}
                    className="rounded-full border border-[rgba(255,255,255,0.1)] bg-[rgba(255,255,255,0.05)] px-2.5 py-1 text-[11px] font-semibold text-[#c4b5fd] shadow-sm transition hover:bg-[linear-gradient(100deg,#8b5cf6,#ff2d95)] hover:text-[#ffffff] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-violet-300/40">
                    {q}
                  </button>
                ))}
              </div>
              <form className="mt-3 flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); void ask(input); }}>
                <input
                  ref={inputRef} value={input} onChange={(e) => setInput(e.target.value)}
                  placeholder="Ask me anything…" aria-label="Ask OmniBot a question"
                  className="min-w-0 flex-1 rounded-full border border-[rgba(255,255,255,0.1)] bg-[rgba(255,255,255,0.05)] px-4 py-2.5 text-sm text-[#e9e6ff] placeholder:text-[#7c7996] focus:border-violet-400 focus:outline-none focus:ring-4 focus:ring-violet-400/20"
                />
                <button type="submit" disabled={!input.trim() || typing} aria-label="Send question"
                  className="rounded-full bg-[linear-gradient(100deg,#8b5cf6,#ff2d95)] p-2.5 text-[#ffffff] shadow-md shadow-pink-600/30 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-violet-300/40">
                  <Send size={17} />
                </button>
              </form>
              <p className="pb-2 pt-2 text-center font-mono text-[10px] text-[#7c7996]">
                OmniBot knows this project · {CONTACT_EMAIL}
              </p>
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      {/* FAB */}
      {!isOpen && (
        <div className="relative" onMouseEnter={() => { if (!intro) setHoverWave(true); }} onMouseLeave={() => setHoverWave(false)}>
          <AnimatePresence>
            {hoverWave && !intro && (
              <motion.div
                initial={{ opacity: 0, y: 10, scale: 0.8 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.85 }}
                transition={{ type: "spring", stiffness: 320, damping: 20 }}
                className="pointer-events-none absolute -top-24 right-0 rounded-2xl rounded-br-md border border-[rgba(255,255,255,0.1)] bg-[#0b0a1f]/95 px-3 py-1.5 text-xs font-bold text-[#e9e6ff] shadow-xl backdrop-blur-xl"
              >
                Hi there! Tap to chat
              </motion.div>
            )}
          </AnimatePresence>
          <button
            onClick={openChat}
            aria-expanded={isOpen}
            aria-label="Open OmniBot chat"
            className="relative flex h-16 w-16 items-center justify-center rounded-full bg-[linear-gradient(100deg,#8b5cf6,#ff2d95_55%,#ffb84d)] text-[#ffffff] shadow-2xl shadow-pink-600/45 transition hover:scale-105 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-violet-300/40"
          >
            <span className="absolute -right-0.5 -top-0.5 flex h-4 w-4">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#c8ff3d] opacity-75" />
              <span className="relative inline-flex h-4 w-4 rounded-full border-2 border-[#ffffff] bg-[#c8ff3d]" />
            </span>
            <span className={`block transition-transform ${hoverWave || intro ? "scale-110" : ""}`}>
              <RobotMascot waving={hoverWave || intro} className="h-11 w-11" />
            </span>
          </button>
        </div>
      )}
      {isOpen && (
        <button onClick={() => setIsOpen(false)} aria-expanded={isOpen} aria-label="Close OmniBot chat"
          className="flex h-14 w-14 items-center justify-center rounded-full bg-[linear-gradient(100deg,#8b5cf6,#ff2d95)] text-[#ffffff] shadow-2xl shadow-pink-600/40 transition hover:scale-105 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-violet-300/40">
          <X size={24} />
        </button>
      )}
    </div>
  );
};