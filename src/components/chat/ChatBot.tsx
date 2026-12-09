import { useState, useRef, useEffect } from "react";
import { useLocation } from "react-router-dom";
import { MessageCircle, X, Send, Bot, Sparkles, FileDown, FileText, Share2, Copy, Link2, Mic, MicOff, Volume2, VolumeX } from "lucide-react";
import ReactMarkdown from "react-markdown";
import { useAuth } from "@/context/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { exportRecordsCSV, exportRecordsPDF, shareText, buildRecordsPDFBlob } from "@/lib/exportUtils";
import ShareLinkDialog from "@/components/share/ShareLinkDialog";
import { toast } from "sonner";

type Msg = { role: "user" | "assistant"; content: string };

// ---- Voice (Web Speech API) — feature-detected, zero server changes ----
const speechSupported = typeof window !== "undefined" && "speechSynthesis" in window;
const recognitionSupported =
  typeof window !== "undefined" &&
  !!((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);

/** Strip markdown / links / emojis so a reply can be read aloud cleanly. */
function cleanTextForSpeech(text: string): string {
  let t = text
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1") // [label](url) -> label
    .replace(/https?:\/\/\S+/g, "")
    .replace(/[*_#`>~|]/g, "")
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, "") // emoji & symbols
    .replace(/\s+/g, " ")
    .trim();
  if (t.length > 400) {
    const cut = t.slice(0, 400);
    const lastEnd = Math.max(
      cut.lastIndexOf("।"),
      cut.lastIndexOf("."),
      cut.lastIndexOf("!"),
      cut.lastIndexOf("?"),
      cut.lastIndexOf(",")
    );
    t = (lastEnd > 120 ? cut.slice(0, lastEnd + 1) : cut).trim();
  }
  return t;
}

const CHAT_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/chat`;

const DEFAULT_PROMPTS = [
  { label: "🔍 Search Products", msg: "Show me available products" },
  { label: "🛒 Order Help", msg: "How can I track my order?" },
  { label: "🚚 Delivery Info", msg: "What are the delivery charges?" },
  { label: "💰 Reseller Program", msg: "Tell me about the reseller program" },
  { label: "🇧🇩 বাংলায় কথা বলুন", msg: "আমি বাংলায় কথা বলতে চাই। আপনাদের দোকানে কী কী পণ্য পাওয়া যায়?" },
];

const RESELLER_PROMPTS = [
  { label: "📊 আমার পারফরম্যান্স সারাংশ", msg: "আমার সাম্প্রতিক পারফরম্যান্সের একটি সারাংশ দিন — মোট অর্ডার, কমিশন এবং ব্যালেন্স।" },
  { label: "🧾 সাম্প্রতিক অর্ডার", msg: "আমার সাম্প্রতিক অর্ডারগুলো এবং প্রতিটির স্ট্যাটাস দেখান।" },
  { label: "💡 AI ইনসাইট", msg: "আমার সাম্প্রতিক অর্ডার বিশ্লেষণ করে কেন বিক্রি হলো বা হলো না এবং পরবর্তী পদক্ষেপ সাজেস্ট করুন।" },
  { label: "💰 কমিশন ব্রেকডাউন", msg: "আমার কমিশন কত এসেছে, কত উইথড্র হয়েছে আর এখন কত ব্যালেন্স আছে?" },
  { label: "🚀 বিক্রি বাড়ানোর টিপস", msg: "আমার ডেটার ভিত্তিতে বিক্রি বাড়ানোর ৩টি কার্যকর টিপস দিন।" },
];

export default function ChatBot() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [shareBlob, setShareBlob] = useState<{ blob: Blob; filename: string; mimeType: string; title: string } | null>(null);
  // Voice state
  const [voiceOn, setVoiceOn] = useState<boolean>(() => {
    try {
      return localStorage.getItem("mms_assistant_voice") === "on";
    } catch {
      return false;
    }
  });
  const [listening, setListening] = useState(false);
  const [voiceHint, setVoiceHint] = useState<string | null>(null);
  const recognitionRef = useRef<any>(null);
  const prevLoadingRef = useRef(false);
  const location = useLocation();
  const { isReseller, session, profile } = useAuth();

  const resellerMode = isReseller && location.pathname.startsWith("/reseller");
  const quickPrompts = resellerMode ? RESELLER_PROMPTS : DEFAULT_PROMPTS;

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages]);

  // Allow other pages to open the chatbot with an optional prefilled prompt
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent).detail || {};
      setOpen(true);
      if (detail.prompt) {
        setTimeout(() => send(detail.prompt), 150);
      }
    };
    window.addEventListener("open-chatbot", handler as EventListener);
    return () => window.removeEventListener("open-chatbot", handler as EventListener);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages, isLoading, resellerMode, session]);

  const streamChat = async (allMessages: Msg[]) => {
    const token = session?.access_token || import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
    const resp = await fetch(CHAT_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
      },
      body: JSON.stringify({
        messages: allMessages,
        context: resellerMode ? "reseller" : undefined,
      }),
    });

    if (!resp.ok || !resp.body) {
      const err = await resp.json().catch(() => ({}));
      throw new Error(err.error || "Failed to connect");
    }

    const reader = resp.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let assistantText = "";

    const updateAssistant = (text: string) => {
      setMessages((prev) => {
        const last = prev[prev.length - 1];
        if (last?.role === "assistant") {
          return prev.map((m, i) => (i === prev.length - 1 ? { ...m, content: text } : m));
        }
        return [...prev, { role: "assistant", content: text }];
      });
    };

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      let idx: number;
      while ((idx = buffer.indexOf("\n")) !== -1) {
        let line = buffer.slice(0, idx);
        buffer = buffer.slice(idx + 1);
        if (line.endsWith("\r")) line = line.slice(0, -1);
        if (!line.startsWith("data: ") || line.trim() === "") continue;
        const json = line.slice(6).trim();
        if (json === "[DONE]") return;
        try {
          const parsed = JSON.parse(json);
          const content = parsed.choices?.[0]?.delta?.content;
          if (content) {
            assistantText += content;
            updateAssistant(assistantText);
          }
        } catch {
          buffer = line + "\n" + buffer;
          break;
        }
      }
    }
  };

  const send = async (text: string) => {
    if (!text.trim() || isLoading) return;
    if (speechSupported) window.speechSynthesis.cancel();
    const userMsg: Msg = { role: "user", content: text.trim() };
    const updated = [...messages, userMsg];
    setMessages(updated);
    setInput("");
    setIsLoading(true);
    try {
      await streamChat(updated);
    } catch (e: any) {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: `⚠️ ${e.message || "Something went wrong. Please try again."}` },
      ]);
    }
    setIsLoading(false);
  };

  const clearChat = () => setMessages([]);

  // ---- Voice output (TTS) ----
  const speak = (text: string) => {
    if (!speechSupported) return;
    const clean = cleanTextForSpeech(text);
    if (!clean) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(clean);
    const bnVoice = window.speechSynthesis
      .getVoices()
      .find((v) => v.lang?.toLowerCase().startsWith("bn"));
    if (bnVoice) utter.voice = bnVoice;
    utter.rate = 1.0;
    window.speechSynthesis.speak(utter);
  };

  const toggleVoice = () => {
    setVoiceOn((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("mms_assistant_voice", next ? "on" : "off");
      } catch {
        /* ignore */
      }
      if (!next && speechSupported) window.speechSynthesis.cancel();
      return next;
    });
  };

  // Speak each new assistant reply once streaming finishes
  useEffect(() => {
    if (prevLoadingRef.current && !isLoading && voiceOn) {
      const last = messages[messages.length - 1];
      if (last?.role === "assistant" && last.content) speak(last.content);
    }
    prevLoadingRef.current = isLoading;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoading, messages, voiceOn]);

  // ---- Voice input (speech recognition, bn-BD) ----
  const stopListening = () => {
    try {
      recognitionRef.current?.stop();
    } catch {
      /* ignore */
    }
    recognitionRef.current = null;
    setListening(false);
  };

  const startListening = () => {
    const Ctor = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!Ctor) return;
    setVoiceHint(null);
    const rec = new Ctor();
    rec.lang = "bn-BD";
    rec.interimResults = true;
    rec.continuous = false;
    rec.onresult = (event: any) => {
      let interim = "";
      let finalText = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        if (res.isFinal) finalText += res[0].transcript;
        else interim += res[0].transcript;
      }
      if (interim) setInput(interim);
      if (finalText.trim()) {
        setInput("");
        send(finalText); // auto-send through the normal send path
      }
    };
    rec.onerror = (event: any) => {
      recognitionRef.current = null;
      setListening(false);
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        setVoiceHint("🎤 মাইক্রোফোনের অনুমতি দিন — ব্রাউজারে মাইক অ্যাক্সেস চালু করে আবার চেষ্টা করুন।");
      } else if (event.error === "no-speech") {
        setVoiceHint("🎤 কিছু শোনা যায়নি — মাইক বাটনে চাপ দিয়ে আবার বলুন।");
      } else if (event.error !== "aborted") {
        setVoiceHint("🎤 ভয়েস ইনপুটে সমস্যা হয়েছে — আবার চেষ্টা করুন।");
      }
    };
    rec.onend = () => {
      recognitionRef.current = null;
      setListening(false);
    };
    recognitionRef.current = rec;
    try {
      rec.start();
      setListening(true);
    } catch {
      recognitionRef.current = null;
      setListening(false);
    }
  };

  // Stop voice I/O when the widget unmounts
  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.abort();
      } catch {
        /* ignore */
      }
      if (speechSupported) window.speechSynthesis.cancel();
    };
  }, []);

  const handleToggleOpen = () => {
    if (open) {
      stopListening();
      if (speechSupported) window.speechSynthesis.cancel();
    }
    setOpen(!open);
  };

  const exportChat = (fmt: "csv" | "pdf") => {
    const records = messages.map((m) => ({
      role: m.role === "user" ? "User" : "AI Assistant",
      content: m.content,
    }));
    const name = `chat-${resellerMode ? "reseller-" : ""}${Date.now()}`;
    if (fmt === "csv") exportRecordsCSV(records, name, "Mega Multi Shop - Chat Transcript");
    else exportRecordsPDF(records, name, "Mega Multi Shop - Chat Transcript");
  };

  const shareAllChat = async () => {
    const text = messages.map((m) => `${m.role === "user" ? "🙋 You" : "🤖 AI"}: ${m.content}`).join("\n\n");
    await shareText(text, "Mega Multi Shop Chat");
  };

  const copyMessage = async (content: string) => {
    await navigator.clipboard.writeText(content);
    toast.success("কপি হয়েছে");
  };

  const openShareLinkForChat = () => {
    if (!session) {
      toast.error("শেয়ার লিংক তৈরির জন্য লগইন প্রয়োজন");
      return;
    }
    const records = messages.map((m) => ({ role: m.role === "user" ? "User" : "AI Assistant", content: m.content }));
    const built = buildRecordsPDFBlob(records, `chat-${Date.now()}`, "Mega Multi Shop - Chat Transcript");
    setShareBlob({ ...built, title: "Mega Chat Transcript" });
  };

  const openShareLinkForMessage = (content: string) => {
    if (!session) {
      toast.error("শেয়ার লিংক তৈরির জন্য লগইন প্রয়োজন");
      return;
    }
    const built = buildRecordsPDFBlob([{ role: "AI Assistant", content }], `ai-insight-${Date.now()}`, "Mega Multi Shop - AI Insight");
    setShareBlob({ ...built, title: "AI Insight" });
  };

  return (
    <>
      {/* Floating button */}
      <button
        onClick={handleToggleOpen}
        className="fixed bottom-24 right-5 z-50 w-11 h-11 rounded-full bg-gradient-primary text-primary-foreground shadow-xl flex items-center justify-center hover:scale-105 transition-transform"
        aria-label="Chat"
      >
        {open ? <X size={20} /> : <MessageCircle size={20} />}
        {resellerMode && !open && (
          <span className="absolute -top-1 -right-1 bg-accent text-accent-foreground text-[10px] font-bold rounded-full px-1.5 py-0.5 flex items-center gap-0.5">
            <Sparkles size={10} /> AI
          </span>
        )}
      </button>

      {/* Chat window */}
      {open && (
        <div className="fixed bottom-40 right-5 z-50 w-[380px] max-w-[calc(100vw-2rem)] h-[540px] max-h-[75vh] bg-card border border-border rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-in slide-in-from-bottom-4">
          {/* Header */}
          <div className="bg-gradient-primary text-primary-foreground px-4 py-3 flex items-center gap-2">
            <Bot size={20} />
            <div className="flex-1">
              <p className="font-bold text-sm flex items-center gap-1.5">
                Mega Assistant
                {resellerMode && (
                  <span className="text-[10px] bg-white/20 px-1.5 py-0.5 rounded-full flex items-center gap-1">
                    <Sparkles size={10} /> Reseller Mode
                  </span>
                )}
              </p>
              <p className="text-xs opacity-80">
                {resellerMode
                  ? `${profile?.full_name || "Reseller"} • আপনার ডেটা সম্পর্কে জিজ্ঞাসা করুন`
                  : "Bengali & English Support"}
              </p>
            </div>
            {speechSupported && (
              <button
                onClick={toggleVoice}
                title={voiceOn ? "ভয়েস উত্তর বন্ধ করুন" : "ভয়েস উত্তর চালু করুন"}
                className="p-1.5 rounded hover:bg-white/10 opacity-80 hover:opacity-100"
              >
                {voiceOn ? <Volume2 size={16} /> : <VolumeX size={16} />}
              </button>
            )}
            {messages.length > 0 && (
              <div className="flex items-center gap-1">
                <button
                  onClick={() => exportChat("csv")}
                  title="CSV এক্সপোর্ট"
                  className="p-1.5 rounded hover:bg-white/10 opacity-80 hover:opacity-100"
                >
                  <FileText size={14} />
                </button>
                <button
                  onClick={() => exportChat("pdf")}
                  title="PDF এক্সপোর্ট"
                  className="p-1.5 rounded hover:bg-white/10 opacity-80 hover:opacity-100"
                >
                  <FileDown size={14} />
                </button>
                <button
                  onClick={shareAllChat}
                  title="শেয়ার"
                  className="p-1.5 rounded hover:bg-white/10 opacity-80 hover:opacity-100"
                >
                  <Share2 size={14} />
                </button>
                <button
                  onClick={openShareLinkForChat}
                  title="শেয়ার লিংক (মেয়াদ/পাসওয়ার্ড)"
                  className="p-1.5 rounded hover:bg-white/10 opacity-80 hover:opacity-100"
                >
                  <Link2 size={14} />
                </button>
                <button
                  onClick={clearChat}
                  className="text-xs opacity-70 hover:opacity-100 px-2 py-1 rounded hover:bg-white/10"
                >
                  Clear
                </button>
              </div>
            )}
          </div>

          {/* Messages */}
          <div ref={scrollRef} className="flex-1 overflow-y-auto p-3 space-y-3">
            {messages.length === 0 && (
              <div className="space-y-3">
                <p className="text-sm text-muted-foreground text-center mt-4">
                  {resellerMode ? (
                    <>
                      👋 আপনার রেসেলার ড্যাশবোর্ড সহকারী!<br />
                      <span className="text-xs">অর্ডার, কমিশন, ইনসাইট সম্পর্কে জিজ্ঞাসা করুন</span>
                    </>
                  ) : (
                    <>
                      👋 Hi! How can I help you today?<br />
                      <span className="text-xs">আমি বাংলা ও English-এ সাহায্য করতে পারি!</span>
                    </>
                  )}
                </p>
                <div className="flex flex-wrap gap-2 justify-center">
                  {quickPrompts.map((q) => (
                    <button
                      key={q.label}
                      onClick={() => send(q.msg)}
                      className="text-xs px-3 py-1.5 rounded-full border border-border bg-background hover:bg-accent hover:text-accent-foreground transition-colors"
                    >
                      {q.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((m, i) => (
              <div key={i} className={`flex flex-col ${m.role === "user" ? "items-end" : "items-start"}`}>
                <div
                  className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm ${
                    m.role === "user"
                      ? "bg-primary text-primary-foreground rounded-br-md"
                      : "bg-muted text-foreground rounded-bl-md"
                  }`}
                >
                  {m.role === "assistant" ? (
                    <div className="prose prose-sm dark:prose-invert max-w-none [&>p]:m-0">
                      <ReactMarkdown>{m.content}</ReactMarkdown>
                    </div>
                  ) : (
                    m.content
                  )}
                </div>
                {m.role === "assistant" && m.content && !isLoading && (
                  <div className="flex gap-1 mt-1 opacity-70">
                    <button
                      onClick={() => copyMessage(m.content)}
                      title="কপি"
                      className="p-1 rounded hover:bg-muted"
                    >
                      <Copy size={11} />
                    </button>
                    <button
                      onClick={() =>
                        exportRecordsPDF(
                          [{ role: "AI Assistant", content: m.content }],
                          `ai-insight-${Date.now()}`,
                          "Mega Multi Shop - AI Insight"
                        )
                      }
                      title="PDF এক্সপোর্ট"
                      className="p-1 rounded hover:bg-muted"
                    >
                      <FileDown size={11} />
                    </button>
                    <button
                      onClick={() => shareText(m.content, "AI Insight")}
                      title="শেয়ার"
                      className="p-1 rounded hover:bg-muted"
                    >
                      <Share2 size={11} />
                    </button>
                    <button
                      onClick={() => openShareLinkForMessage(m.content)}
                      title="শেয়ার লিংক"
                      className="p-1 rounded hover:bg-muted"
                    >
                      <Link2 size={11} />
                    </button>
                  </div>
                )}
              </div>
            ))}

            {isLoading && messages[messages.length - 1]?.role === "user" && (
              <div className="flex justify-start">
                <div className="bg-muted rounded-2xl rounded-bl-md px-4 py-2 text-sm">
                  <span className="animate-pulse">●●●</span>
                </div>
              </div>
            )}
          </div>

          {/* Voice hint (mic errors) */}
          {voiceHint && (
            <div className="border-t border-border px-3 py-1.5 text-xs text-destructive bg-destructive/10">
              {voiceHint}
            </div>
          )}

          {/* Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              send(input);
            }}
            className="border-t border-border p-2 flex gap-2"
          >
            {recognitionSupported && (
              <button
                type="button"
                onClick={listening ? stopListening : startListening}
                disabled={isLoading}
                title={listening ? "শোনা বন্ধ করুন" : "বলুন — ভয়েসে বার্তা পাঠান"}
                className={`p-2 rounded-lg disabled:opacity-50 transition-all ${
                  listening
                    ? "bg-[#ff5722] text-white animate-pulse"
                    : "bg-muted text-foreground hover:bg-accent"
                }`}
              >
                {listening ? <MicOff size={18} /> : <Mic size={18} />}
              </button>
            )}
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={listening ? "🎤 শুনছি... বলুন" : resellerMode ? "আপনার অর্ডার/কমিশন সম্পর্কে জিজ্ঞাসা করুন..." : "Type a message... / বার্তা লিখুন..."}
              className="flex-1 px-3 py-2 text-sm rounded-lg border border-input bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              disabled={isLoading}
            />
            <button
              type="submit"
              disabled={isLoading || !input.trim()}
              className="p-2 rounded-lg bg-primary text-primary-foreground disabled:opacity-50 hover:opacity-90 transition-opacity"
            >
              <Send size={18} />
            </button>
          </form>
        </div>
      )}
      {shareBlob && (
        <ShareLinkDialog
          open
          onClose={() => setShareBlob(null)}
          blob={shareBlob.blob}
          filename={shareBlob.filename}
          mimeType={shareBlob.mimeType}
          title={shareBlob.title}
        />
      )}
    </>
  );
}
