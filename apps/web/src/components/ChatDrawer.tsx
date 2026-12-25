import { useState, useRef, useEffect } from "react";
import { Send, MessageSquare, X } from "lucide-react";
import type { ChatMessage } from "@flight404/game-types";
import { QUICK_CHAT_PROMPTS, QUICK_REACTIONS } from "@flight404/shared";
import { socketClient } from "../multiplayer/socketClient";

interface ChatDrawerProps {
  roomId: string;
  messages: ChatMessage[];
  open: boolean;
  onClose: () => void;
}

export function ChatDrawer({ roomId, messages, open, onClose }: ChatDrawerProps) {
  const [text, setText] = useState("");
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, open]);

  if (!open) return null;

  const submit = async (msg?: string, reactionId?: string) => {
    try {
      await socketClient.sendChat(roomId, msg, reactionId);
      if (msg !== undefined) setText("");
    } catch {
      // ignore rate limit errors cleanly
    }
  };

  return (
    <aside className="fixed right-3 bottom-16 md:bottom-4 z-40 w-[calc(100vw-24px)] max-w-xs h-[420px] hud-panel rounded-2xl flex flex-col overflow-hidden shadow-2xl">
      <div className="px-3.5 py-2.5 border-b border-white/10 flex items-center justify-between">
        <div className="flex items-center gap-2 text-xs font-display font-bold uppercase tracking-wider text-[#38BDF8]">
          <MessageSquare className="w-3.5 h-3.5" />
          Cabin Comms
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close chat"
          className="text-slate-400 hover:text-white p-1"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2 text-xs">
        {messages.map((m) => (
          <div
            key={m.id}
            className={
              m.isSystem
                ? "text-center text-[11px] text-[#38BDF8]/90 bg-[#38BDF8]/10 border border-[#38BDF8]/20 rounded-lg px-2 py-1"
                : "bg-white/5 rounded-lg px-2.5 py-1.5 border border-white/5"
            }
          >
            {!m.isSystem && (
              <span className="font-semibold text-slate-200 mr-1.5">{m.senderName}:</span>
            )}
            <span className={m.isSystem ? "" : "text-slate-300"}>{m.message}</span>
          </div>
        ))}
        <div ref={endRef} />
      </div>

      {/* Quick Reactions */}
      <div className="px-2.5 py-1.5 border-t border-white/10 flex gap-1 overflow-x-auto">
        {QUICK_REACTIONS.map((r) => (
          <button
            key={r.id}
            type="button"
            onClick={() => void submit(undefined, r.id)}
            title={r.label}
            className="shrink-0 px-2 py-1 rounded bg-white/5 hover:bg-white/15 border border-white/10 text-xs transition"
          >
            {r.emoji}
          </button>
        ))}
      </div>

      {/* Quick Prompts */}
      <div className="px-2.5 pb-1.5 flex gap-1 overflow-x-auto">
        {QUICK_CHAT_PROMPTS.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => void submit(p)}
            className="shrink-0 px-2 py-0.5 rounded-full bg-[#38BDF8]/10 hover:bg-[#38BDF8]/20 text-[10px] text-[#38BDF8] border border-[#38BDF8]/20"
          >
            {p.slice(0, 22)}…
          </button>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim()) void submit(text.trim());
        }}
        className="p-2.5 border-t border-white/10 flex gap-2"
      >
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Message passengers..."
          maxLength={180}
          className="flex-1 bg-[#080F1E] border border-white/15 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#38BDF8]"
        />
        <button
          type="submit"
          aria-label="Send message"
          className="px-2.5 py-1.5 rounded-lg bg-[#38BDF8] text-[#04101f] hover:brightness-110 transition"
        >
          <Send className="w-3.5 h-3.5" />
        </button>
      </form>
    </aside>
  );
}
