"use client";

import React, { useEffect, useRef, useState } from "react";
import { ChatList } from "./components/ChatList";
import { ChatDetail } from "./components/ChatDetail";
import { Calendar } from "./components/Calendar";
import "./mobile-styles.css";
import { avatarDataUrl } from './avatarDataUrl';
import { supabase } from "../lib/supabase";
import { Sun, Moon } from "lucide-react";

const SERVER = "https://kiddost-ai.onrender.com";
const SESSION_KEY = "kiddost_auth";
const THEME_KEY = "kiddost_dark_mode";

type Chat = { id: string; name: string; avatar: string; lastMessage: string; time: string; unread?: number; agent?: string | null; lastMsgAt?: string | null; labels?: string[]; pinned?: boolean; needsHuman?: boolean };
type Message = { id: string; text: string; sender: "me" | "other" | "system"; time: string; created_at?: string; agent?: string | null; ai_enabled?: boolean; status?: string | null; media_url?: string | null; whatsapp_id?: string | null };
type AgentProfile = { id: string; name: string };

function avatarColor(name: string) {
  const palette = ['from-blue-600 to-blue-400', 'from-purple-600 to-purple-400', 'from-emerald-600 to-emerald-400', 'from-orange-500 to-amber-400', 'from-pink-600 to-pink-400', 'from-cyan-600 to-cyan-400'];
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % palette.length;
  return palette[h];
}

function avatarInitials(name: string) {
  return name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2);
}

export function formatFriendlyDate(isoString: string | undefined | null) {
  if (!isoString) return '';
  const d = new Date(isoString);
  if (isNaN(d.getTime())) return '';
  const now = new Date();
  
  const isToday = d.getDate() === now.getDate() && d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
  
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday = d.getDate() === yesterday.getDate() && d.getMonth() === yesterday.getMonth() && d.getFullYear() === yesterday.getFullYear();

  const timeStr = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });

  if (isToday) return `Today, ${timeStr}`;
  if (isYesterday) return `Yesterday, ${timeStr}`;
  
  return `${d.toLocaleDateString([], { month: 'short', day: 'numeric' })}, ${timeStr}`;
}

function LoginScreen({
  onLogin,
  isDarkMode,
  onToggleTheme,
}: {
  onLogin: (name: string) => void;
  isDarkMode: boolean;
  onToggleTheme: () => void;
}) {
  const [mode, setMode] = useState<'pick' | 'pin' | 'create_step1' | 'create_step2'>('pick');
  const [agents, setAgents] = useState<AgentProfile[]>([]);
  const [loadingAgents, setLoadingAgents] = useState(true);
  const [selectedAgent, setSelectedAgent] = useState<AgentProfile | null>(null);
  const [pin, setPin] = useState("");
  const [newName, setNewName] = useState("");
  const [newPin, setNewPin] = useState("");
  const [otp, setOtp] = useState("");
  const [token, setToken] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetch(`${SERVER}/agents`)
      .then(r => r.json())
      .then(j => setAgents(j.agents || []))
      .catch(() => setAgents([]))
      .finally(() => setLoadingAgents(false));
  }, []);

  const handleSelectAgent = (agent: AgentProfile) => {
    setSelectedAgent(agent); setPin(""); setError(""); setMode('pin');
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pin.trim() || !selectedAgent) return;
    setLoading(true); setError("");
    try {
      const res = await fetch(`${SERVER}/agent-login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin: pin.trim(), agentId: selectedAgent.id }),
      });
      const json = await res.json();
      if (res.ok && json.name) {
        localStorage.setItem(SESSION_KEY, JSON.stringify({ name: json.name, id: selectedAgent.id }));
        setPin("");
        onLogin(json.name);
      } else if (!res.ok) {
        setError(json.error === 'invalid_pin' ? "Incorrect PIN." : "Login failed. Try again.");
      }
    } catch { setError("Connection error. Try again."); }
    finally { setLoading(false); }
  };

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newPin.trim()) return;
    setLoading(true); setError("");
    try {
      const res = await fetch(`${SERVER}/request-agent-otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const json = await res.json();
      if (res.ok && json.token) {
        setToken(json.token);
        setMode('create_step2');
      } else {
        setError(json.error === 'no_admin_phone_configured'
          ? "Admin phone not configured on server."
          : "Failed to send OTP. Try again.");
      }
    } catch { setError("Connection error. Try again."); }
    finally { setLoading(false); }
  };

  const subtitle = mode === 'pick' ? 'Who are you?' : mode === 'pin' ? `Welcome, ${selectedAgent?.name}` : 'New Agent';

  const handleCreateAgent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otp.trim()) return;
    setLoading(true); setError("");
    try {
      const res = await fetch(`${SERVER}/create-agent`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, otp: otp.trim(), name: newName.trim(), pin: newPin.trim() }),
      });
      const json = await res.json();
      if (res.ok) {
        localStorage.setItem(SESSION_KEY, JSON.stringify({ name: json.name, id: json.id ?? null }));
        onLogin(json.name);
      } else {
        const msg = json.error === 'invalid_otp' ? "Incorrect OTP."
          : json.error === 'otp_expired' ? "OTP expired. Request a new one."
          : "Failed to create agent.";
        setError(msg);
        if (json.error === 'otp_expired') { setMode('create_step1'); setOtp(""); }
      }
    } catch { setError("Connection error. Try again."); }
    finally { setLoading(false); }
  };

  const inputCls = isDarkMode
    ? "w-full rounded-xl px-5 py-3 bg-gray-900 border border-blue-500/30 text-white placeholder-gray-500 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all"
    : "w-full rounded-xl px-5 py-3 bg-gray-50 border border-gray-300 text-gray-900 placeholder-gray-400 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all";
  const btnCls = "w-full py-4 rounded-xl bg-gradient-to-r from-blue-700 to-blue-600 text-white font-semibold text-sm disabled:opacity-40 hover:from-blue-600 hover:to-blue-500 active:scale-95 transition-all shadow-md";

  return (
    <div
      className={`relative app-container flex flex-col items-center justify-center transition-colors ${
        isDarkMode ? "bg-black text-white" : "bg-white text-gray-900"
      }`}
      style={isDarkMode ? { boxShadow: "0 0 100px rgba(59,130,246,0.3)" } : { boxShadow: "0 0 50px rgba(0,0,0,0.06)" }}
    >
      <div className="absolute top-4 right-4">
        <button
          type="button"
          onClick={onToggleTheme}
          className={`p-2.5 rounded-full transition-all ${
            isDarkMode ? "hover:bg-blue-900/30 text-gray-300 hover:text-white" : "hover:bg-gray-100 text-gray-600 hover:text-gray-900"
          }`}
          title={isDarkMode ? "Switch to Light Mode" : "Switch to Dark Mode"}
        >
          {isDarkMode ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
        </button>
      </div>

      <div className="mb-8 text-center">
        <div className="text-4xl mb-2">🐣</div>
        <h1 className={`text-2xl font-bold tracking-wide ${isDarkMode ? "text-white" : "text-gray-900"}`}>Kiddost</h1>
        <p className={`text-sm mt-1 ${isDarkMode ? "text-gray-400" : "text-gray-500"}`}>{subtitle}</p>
      </div>

      {mode === 'pick' && (
        <div className="w-full px-8 flex flex-col items-center gap-8">
          {loadingAgents ? (
            <p className={`text-sm animate-pulse ${isDarkMode ? "text-gray-500" : "text-gray-400"}`}>Loading profiles...</p>
          ) : agents.length === 0 ? (
            <p className={`text-sm ${isDarkMode ? "text-gray-400" : "text-gray-500"}`}>No agents yet. Create the first one below.</p>
          ) : (
            <div className="flex flex-wrap justify-center gap-8">
              {agents.map(agent => (
                <button key={agent.id} onClick={() => handleSelectAgent(agent)} className="flex flex-col items-center gap-3 group">
                  <div className={`w-20 h-20 rounded-2xl bg-gradient-to-br ${avatarColor(agent.name)} flex items-center justify-center text-white text-2xl font-bold group-hover:scale-110 group-active:scale-95 transition-transform duration-200`} style={{ boxShadow: '0 0 25px rgba(59,130,246,0.3)' }}>
                    {avatarInitials(agent.name)}
                  </div>
                  <span className={`text-sm font-medium transition-colors ${isDarkMode ? "text-gray-400 group-hover:text-white" : "text-gray-700 group-hover:text-gray-900"}`}>{agent.name}</span>
                </button>
              ))}
            </div>
          )}
          <button onClick={() => { setMode('create_step1'); setError(""); }} className={`flex items-center gap-2 text-xs transition-colors mt-2 ${isDarkMode ? "text-gray-500 hover:text-gray-300" : "text-gray-600 hover:text-gray-900"}`}>
            <span className={`w-6 h-6 rounded-full border flex items-center justify-center transition-colors text-base leading-none ${isDarkMode ? "border-gray-700 hover:border-gray-500" : "border-gray-300 hover:border-gray-400"}`}>+</span>
            Request access for new agent
          </button>
        </div>
      )}

      {mode === 'pin' && selectedAgent && (
        <form onSubmit={handleLogin} className="w-full px-10 flex flex-col gap-4">
          <div className="flex flex-col items-center mb-2">
            <div className={`w-16 h-16 rounded-2xl bg-gradient-to-br ${avatarColor(selectedAgent.name)} flex items-center justify-center text-white text-xl font-bold mb-2`} style={{ boxShadow: '0 0 20px rgba(59,130,246,0.3)' }}>
              {avatarInitials(selectedAgent.name)}
            </div>
          </div>
          <div>
            <label className={`text-xs mb-1 block text-center font-medium ${isDarkMode ? "text-gray-400" : "text-gray-600"}`}>ENTER YOUR PIN</label>
            <input type="password" value={pin} onChange={(e) => setPin(e.target.value)}
              placeholder="••••••" maxLength={20} autoFocus
              className={`${inputCls} text-center text-2xl tracking-widest`} />
          </div>
          {error && <p className="text-red-500 text-sm text-center font-medium">{error}</p>}
          <button type="submit" disabled={loading || !pin.trim()} className={btnCls}
            style={{ boxShadow: "0 0 20px rgba(37,99,235,0.4)" }}>
            {loading ? "Verifying..." : "Sign In"}
          </button>
          <button type="button" onClick={() => { setMode('pick'); setError(""); setPin(""); }}
            className={`text-xs text-center transition-colors ${isDarkMode ? "text-gray-500 hover:text-gray-300" : "text-gray-500 hover:text-gray-800"}`}>
            Switch profile
          </button>
        </form>
      )}

      {mode === 'create_step1' && (
        <form onSubmit={handleRequestOtp} className="w-full px-10 flex flex-col gap-4">
          <p className={`text-xs text-center ${isDarkMode ? "text-gray-400" : "text-gray-600"}`}>An OTP will be sent to the admin’s WhatsApp to verify this request.</p>
          <div>
            <label className={`text-xs mb-1 block font-medium ${isDarkMode ? "text-gray-400" : "text-gray-600"}`}>AGENT NAME</label>
            <input type="text" value={newName} onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g. Priya" maxLength={30} autoFocus className={inputCls} />
          </div>
          <div>
            <label className={`text-xs mb-1 block font-medium ${isDarkMode ? "text-gray-400" : "text-gray-600"}`}>CHOOSE A PIN</label>
            <input type="password" value={newPin} onChange={(e) => setNewPin(e.target.value)}
              placeholder="Pick a secret PIN" maxLength={20} className={inputCls} />
          </div>
          {error && <p className="text-red-500 text-sm text-center font-medium">{error}</p>}
          <button type="submit" disabled={loading || !newName.trim() || !newPin.trim()} className={btnCls}
            style={{ boxShadow: "0 0 20px rgba(37,99,235,0.4)" }}>
            {loading ? "Sending OTP..." : "Send OTP to Admin"}
          </button>
          <button type="button" onClick={() => { setMode('pick'); setError(""); }}
            className={`text-xs text-center transition-colors ${isDarkMode ? "text-gray-500 hover:text-gray-300" : "text-gray-500 hover:text-gray-800"}`}>
            Back
          </button>
        </form>
      )}

      {mode === 'create_step2' && (
        <form onSubmit={handleCreateAgent} className="w-full px-10 flex flex-col gap-4">
          <p className={`text-xs text-center ${isDarkMode ? "text-gray-400" : "text-gray-600"}`}>Enter the 6-digit OTP sent to the admin’s WhatsApp.</p>
          <div>
            <label className={`text-xs mb-1 block font-medium ${isDarkMode ? "text-gray-400" : "text-gray-600"}`}>OTP</label>
            <input type="text" inputMode="numeric" value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
              placeholder="123456" maxLength={6} autoFocus
              className={`${inputCls} text-center text-2xl tracking-widest`} />
          </div>
          {error && <p className="text-red-500 text-sm text-center font-medium">{error}</p>}
          <button type="submit" disabled={loading || otp.length < 6} className={btnCls}
            style={{ boxShadow: "0 0 20px rgba(37,99,235,0.4)" }}>
            {loading ? "Creating agent..." : "Create Agent"}
          </button>
          <button type="button" onClick={() => { setMode('create_step1'); setError(""); setOtp(""); }}
            className={`text-xs text-center transition-colors ${isDarkMode ? "text-gray-500 hover:text-gray-300" : "text-gray-500 hover:text-gray-800"}`}>
            ← Back
          </button>
        </form>
      )}
    </div>
  );
}

const CONTACTS_KEY = 'kiddost_contacts';
const PINNED_CHATS_KEY = 'kiddost_pinned_chats';
function getContacts(): Record<string, { name: string; notes: string; labels?: string[] }> {
  if (typeof window === 'undefined') return {};
  try { return JSON.parse(localStorage.getItem(CONTACTS_KEY) || '{}'); } catch { return {}; }
}
function saveContact(phone: string, data: { name: string; notes: string; labels?: string[] }) {
  const all = getContacts();
  all[phone] = data;
  try { localStorage.setItem(CONTACTS_KEY, JSON.stringify(all)); } catch {}
}

function getPinnedStore(): Record<string, string[]> {
  if (typeof window === 'undefined') return {};
  try {
    const parsed = JSON.parse(localStorage.getItem(PINNED_CHATS_KEY) || '{}');
    if (parsed && typeof parsed === 'object') return parsed;
  } catch {}
  return {};
}

function setPinnedStore(store: Record<string, string[]>) {
  try { localStorage.setItem(PINNED_CHATS_KEY, JSON.stringify(store)); } catch {}
}

export default function AppClient() {
  const [authed, setAuthed] = useState<boolean>(false);
  const [agentName, setAgentName] = useState<string>('Agent');
  const [agentId, setAgentId] = useState<string | null>(null);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deletePin, setDeletePin] = useState('');
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [contacts, setContacts] = useState<Record<string, { name: string; notes: string; labels?: string[] }>>({});

  // Read all localStorage state after mount to avoid SSR hydration mismatch and block pinch/double-tap zooming programmatically
  useEffect(() => {
    try {
      const session = JSON.parse(localStorage.getItem(SESSION_KEY) || '{}');
      if (session.name) {
        setAuthed(true);
        setAgentName(session.name);
        setAgentId(session.id ?? null);
      }
    } catch {}
    setContacts(getContacts());

    // Programmatically and bulletproofly prevent all user pinch-to-zoom and double-tap zoom gestures on iOS and Android
    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length > 1) {
        e.preventDefault();
      }
    };
    
    let lastTouchEnd = 0;
    const handleTouchEnd = (e: TouchEvent) => {
      const now = Date.now();
      if (now - lastTouchEnd <= 300) {
        e.preventDefault();
      }
      lastTouchEnd = now;
    };

    const handleFocusOut = (e: FocusEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
        window.scrollTo({ left: 0 });
      }
    };

    document.addEventListener('touchstart', handleTouchStart, { passive: false });
    document.addEventListener('touchend', handleTouchEnd, { passive: false });
    document.addEventListener('focusout', handleFocusOut);

    return () => {
      document.removeEventListener('touchstart', handleTouchStart);
      document.removeEventListener('touchend', handleTouchEnd);
      document.removeEventListener('focusout', handleFocusOut);
    };
  }, []);

  // Load shared contacts directly from Supabase (instant, zero cold-start latency) and sync with server
  useEffect(() => {
    const loadSharedContacts = async () => {
      try {
        const { data: dbContacts } = await supabase
          .from("contacts")
          .select("phone, name, notes, labels")
          .order("updated_at", { ascending: false })
          .limit(2000);
        if (dbContacts && dbContacts.length > 0) {
          const map: Record<string, { name: string; notes: string; labels?: string[] }> = {};
          for (const row of dbContacts) {
            if (row.phone) {
              map[row.phone] = {
                name: row.name || '',
                notes: row.notes || '',
                labels: Array.isArray(row.labels) ? row.labels : []
              };
            }
          }
          setContacts(prev => {
            const merged = { ...prev, ...map };
            try { localStorage.setItem(CONTACTS_KEY, JSON.stringify(merged)); } catch {}
            return merged;
          });
          setChats(prevChats => prevChats.map(c => {
            const entry = map[c.id];
            if (entry?.name && entry.name !== c.id && !/^(\+?\d+)$/.test(entry.name)) {
              return { ...c, name: entry.name, avatar: avatarDataUrl(entry.name, c.id), labels: entry.labels || c.labels };
            }
            return c;
          }));
        }
      } catch (err) {
        console.warn("Direct Supabase contacts load error:", err);
      }

      // Secondary sync via server
      fetch(`${SERVER}/contacts`)
        .then(r => r.json())
        .then(j => {
          if (j.contacts) {
            setContacts(prev => {
              const merged = { ...prev, ...j.contacts };
              try { localStorage.setItem(CONTACTS_KEY, JSON.stringify(merged)); } catch {}
              return merged;
            });
            setChats(prevChats => prevChats.map(c => {
              const entry = j.contacts[c.id];
              if (entry?.name && entry.name !== c.id && !/^(\+?\d+)$/.test(entry.name)) {
                return { ...c, name: entry.name, avatar: avatarDataUrl(entry.name, c.id), labels: entry.labels || c.labels };
              }
              return c;
            }));
          }
        })
        .catch(() => {});
    };

    loadSharedContacts();
  }, []);

  const [selectedChat, setSelectedChat] = useState<string | null>(null);
  const [isDarkMode, setIsDarkMode] = useState<boolean>(false); // Default to Light Mode!

  // Load saved theme preference from localStorage on mount
  useEffect(() => {
    try {
      const saved = localStorage.getItem(THEME_KEY);
      if (saved !== null) {
        setIsDarkMode(saved === 'true');
      }
    } catch {}
  }, []);

  // Synchronize document.body background and text color to match active theme
  useEffect(() => {
    if (typeof document !== 'undefined') {
      if (isDarkMode) {
        document.body.style.backgroundColor = '#0b141a';
        document.body.style.color = '#f1f5f9';
      } else {
        document.body.style.backgroundColor = '#f0f2f5';
        document.body.style.color = '#0f172a';
      }
    }
  }, [isDarkMode]);

  const handleToggleTheme = () => {
    setIsDarkMode((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(THEME_KEY, String(next));
      } catch {}
      return next;
    });
  };

  const [showCalendar, setShowCalendar] = useState(false);
  const [chats, setChats] = useState<Chat[]>([]);
  const [loadingChats, setLoadingChats] = useState<boolean>(true);
  const [messages, setMessages] = useState<Message[]>([]);
  const [allRecentMessages, setAllRecentMessages] = useState<any[]>([]);
  const [pinnedChatIds, setPinnedChatIds] = useState<string[]>([]);
  const [needsHumanPhones, setNeedsHumanPhones] = useState<Set<string>>(new Set());
  const bottomRef = useRef<HTMLDivElement | null>(null);
  // High-performance message cache: phone -> Message[] for 0ms chat transitions
  const messagesCacheRef = useRef<Record<string, Message[]>>({});
  // Track last-seen message timestamp per phone to calculate unread counts
  const lastSeenRef = useRef<Record<string, string>>({});

  // Load lastSeen from localStorage after mount
  useEffect(() => {
    try { lastSeenRef.current = JSON.parse(localStorage.getItem('kiddost_lastSeen') || '{}'); } catch {}
  }, []);

  // Fetch phones needing human attention
  const loadNeedsHuman = async () => {
    try {
      const r = await fetch(`${SERVER}/needs-human`);
      const j = await r.json();
      if (j.phones) {
        const sorted = [...j.phones].sort().join(',');
        setNeedsHumanPhones(prev => {
          const prevSorted = [...prev].sort().join(',');
          return prevSorted === sorted ? prev : new Set(j.phones);
        });
      }
    } catch {}
  };

  useEffect(() => {
    if (!authed) return;
    loadNeedsHuman();
    const iv = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      loadNeedsHuman();
    }, 30000);
    return () => clearInterval(iv);
  }, [authed]);

  const agentScopedKey = `${agentId || 'no-id'}::${agentName || 'Agent'}`;

  useEffect(() => {
    if (!authed) {
      setPinnedChatIds([]);
      return;
    }
    const store = getPinnedStore();
    let pins: string[] = [];
    if (Array.isArray(store['shared_pins'])) {
      pins = store['shared_pins'];
    } else if (Array.isArray(store[agentScopedKey])) {
      pins = store[agentScopedKey];
    } else {
      for (const val of Object.values(store)) {
        if (Array.isArray(val) && val.length > 0) {
          pins = val;
          break;
        }
      }
    }
    store['shared_pins'] = pins;
    store[agentScopedKey] = pins;
    setPinnedStore(store);
    setPinnedChatIds(pins);
  }, [authed, agentScopedKey]);

  const togglePinChat = (chatId: string) => {
    setPinnedChatIds((prev) => {
      const next = prev.includes(chatId) ? prev.filter((id) => id !== chatId) : [...prev, chatId];
      const store = getPinnedStore();
      store['shared_pins'] = next;
      store[agentScopedKey] = next;
      setPinnedStore(store);
      setChats((current) => current.map((c) => ({ ...c, pinned: next.includes(c.id) })));

      // Sync pin state to Supabase conversations so all agent profiles see it
      (async () => {
        try {
          const { data: conv } = await supabase.from('conversations').select('vars').eq('phone', chatId).maybeSingle();
          const currentVars = (conv && conv.vars && typeof conv.vars === 'object') ? conv.vars : {};
          await supabase.from('conversations').upsert({
            phone: chatId,
            vars: { ...currentVars, pinned: next.includes(chatId) }
          }, { onConflict: 'phone' });
        } catch (e) {
          console.warn('Failed to sync pin to Supabase:', e);
        }
      })();

      return next;
    });
  };

  const markRead = async (phone: string) => {
    const nowIso = new Date().toISOString();
    lastSeenRef.current[phone] = nowIso;
    try { localStorage.setItem('kiddost_lastSeen', JSON.stringify(lastSeenRef.current)); } catch {}

    // Immediately clear unread badge in current view
    setChats(prev => prev.map(c => c.id === phone ? { ...c, unread: 0 } : c));

    // Persist to Supabase conversations so all agent profiles on all devices see it as read
    try {
      const { data: conv } = await supabase.from('conversations').select('vars').eq('phone', phone).maybeSingle();
      const currentVars = (conv && conv.vars && typeof conv.vars === 'object') ? conv.vars : {};
      await supabase.from('conversations').upsert({
        phone: phone,
        vars: { ...currentVars, last_read_at: nowIso }
      }, { onConflict: 'phone' });
    } catch (err) {
      console.warn('Failed to sync markRead to Supabase:', err);
    }
  };

  const scrollToBottom = () => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  const loadChats = async (isBackgroundSync = false) => {
    // Read pinned chats locally (support shared pins across profiles, strictly capped to max 3)
    const store = getPinnedStore();
    let scopedPinned: string[] = [];
    if (Array.isArray(store['shared_pins'])) {
      scopedPinned = store['shared_pins'];
    } else if (Array.isArray(store[agentScopedKey])) {
      scopedPinned = store[agentScopedKey];
    } else {
      for (const val of Object.values(store)) {
        if (Array.isArray(val) && val.length > 0) {
          scopedPinned = val;
          break;
        }
      }
    }

    // Full load fetches 1000 conversations/messages + contacts (if not synced in last hour); background sync fetches top 150
    const convLimit = isBackgroundSync ? 150 : 1000;
    const msgLimit = isBackgroundSync ? 150 : 1000;
    let shouldFetchContacts = false;
    if (!isBackgroundSync) {
      try {
        const lastContactsSync = Number(localStorage.getItem('kiddost_contacts_sync_ts') || '0');
        shouldFetchContacts = !lastContactsSync || (Date.now() - lastContactsSync > 3600000) || Object.keys(getContacts()).length === 0;
      } catch {
        shouldFetchContacts = true;
      }
    }
    const queries: any[] = [
      supabase.from("conversations").select("phone, needs_human, vars").order("created_at", { ascending: false }).limit(convLimit),
      supabase.from("messages").select("phone, content, role, sender, agent, media_url, created_at").order("created_at", { ascending: false }).limit(msgLimit),
    ];
    if (shouldFetchContacts) {
      queries.push(
        supabase.from("contacts").select("phone, name, notes, labels").range(0, 999),
        supabase.from("contacts").select("phone, name, notes, labels").range(1000, 1999),
        supabase.from("contacts").select("phone, name, notes, labels").range(2000, 2999)
      );
    }
    const [convsRes, msgsRes, contactsRes1, contactsRes2, contactsRes3] = await Promise.all(queries);

    const conversationsData = convsRes.data || [];
    let messagesData = msgsRes.data || [];
    const dbContacts = shouldFetchContacts ? [...(contactsRes1?.data || []), ...(contactsRes2?.data || []), ...(contactsRes3?.data || [])] : [];
    if (shouldFetchContacts && dbContacts.length > 0) {
      try { localStorage.setItem('kiddost_contacts_sync_ts', String(Date.now())); } catch {}
    }

    if (msgsRes.error && conversationsData.length === 0) return;

    // Sync DB-level pinned flags cleanly (DB is authoritative so unpins stick across devices)
    const dbPinnedSet = new Set<string>();
    const dbUnpinnedSet = new Set<string>();
    const sharedReadMap: Record<string, string> = {};
    for (const c of conversationsData) {
      if (c.phone) {
        if (c.vars?.pinned === true) {
          dbPinnedSet.add(c.phone);
        } else if (c.vars?.pinned === false) {
          dbUnpinnedSet.add(c.phone);
        }
        if (c.vars?.last_read_at) {
          sharedReadMap[c.phone] = c.vars.last_read_at;
        }
      }
    }
    scopedPinned = Array.from(new Set([
      ...scopedPinned.filter(p => !dbUnpinnedSet.has(p)),
      ...Array.from(dbPinnedSet)
    ]));
    setPinnedChatIds(scopedPinned);
    const pinStore = getPinnedStore();
    pinStore['shared_pins'] = scopedPinned;
    pinStore[agentScopedKey] = scopedPinned;
    setPinnedStore(pinStore);

    // Map each phone number to its latest message row
    const latestMsgMap = new Map();
    for (const row of messagesData) {
      if (!latestMsgMap.has(row.phone)) {
        latestMsgMap.set(row.phone, row);
      }
    }

    // Backfill any conversation phone numbers not present in the top messages (skip on background syncs)
    const missingPhones = isBackgroundSync ? [] : conversationsData.map((c: any) => c.phone).filter((p: string) => !latestMsgMap.has(p)).slice(0, 200);
    if (missingPhones.length > 0) {
      try {
        const { data: missingMsgs } = await supabase
          .from("messages")
          .select("phone, content, role, sender, agent, media_url, created_at")
          .in("phone", missingPhones)
          .order("created_at", { ascending: false })
          .limit(300);
        if (missingMsgs && missingMsgs.length > 0) {
          for (const row of missingMsgs) {
            if (!latestMsgMap.has(row.phone)) {
              latestMsgMap.set(row.phone, row);
            }
          }
          messagesData = [...messagesData, ...missingMsgs];
        }
      } catch (err) {
        console.warn('Error fetching missing conversation messages:', err);
      }
    }

    // Save messages to allRecentMessages for global search
    setAllRecentMessages(messagesData);

    // Count unread: user messages newer than shared read timestamp or local last-seen
    const unreadCount: Record<string, number> = {};
    for (const row of messagesData) {
      if (row.role !== 'user' && row.sender !== 'user') continue;
      const readAt = sharedReadMap[row.phone] || lastSeenRef.current[row.phone];
      if (!readAt || row.created_at > readAt) {
        unreadCount[row.phone] = (unreadCount[row.phone] || 0) + 1;
      }
    }

    // Extract contacts from fresh Supabase query
    const serverContacts: Record<string, { name: string; notes: string; labels?: string[] }> = {};
    for (const row of dbContacts) {
      if (row.phone) {
        serverContacts[row.phone] = {
          name: row.name || '',
          notes: row.notes || '',
          labels: Array.isArray(row.labels) ? row.labels : []
        };
      }
    }

    // Use contacts merged from local cache, state, and direct Supabase database
    const contactsMap: Record<string, { name: string; notes: string; labels?: string[] }> = {
      ...getContacts(),
      ...contacts,
      ...serverContacts
    };
    setContacts(contactsMap);
    try { localStorage.setItem(CONTACTS_KEY, JSON.stringify(contactsMap)); } catch {}

    const getDisplayName = (phone: string) => {
      const entry = contactsMap[phone];
      if (entry?.name && entry.name !== phone && !/^(\+?\d+)$/.test(entry.name)) {
        return entry.name;
      }
      return phone;
    };

    const formatLastMsg = (m: any) => {
      if (!m) return '';
      if (m.content) {
        return m.media_url ? `📷 ${m.content}` : m.content;
      }
      if (m.media_url) return '📷 Photo';
      return '';
    };

    const addedPhones = new Set<string>();
    const result: Chat[] = [];

    // First, process all conversations from the database to guarantee they are displayed
    for (const c of conversationsData) {
      const phone = c.phone;
      const latestMsg = latestMsgMap.get(phone);
      const dispName = getDisplayName(phone);
      
      result.push({
        id: phone,
        name: dispName,
        avatar: avatarDataUrl(dispName, phone),
        lastMessage: formatLastMsg(latestMsg) || 'No recent messages',
        time: latestMsg?.created_at ? formatFriendlyDate(latestMsg.created_at) : "",
        agent: latestMsg?.agent ?? null,
        unread: unreadCount[phone] || 0,
        lastMsgAt: latestMsg?.created_at || null,
        labels: contactsMap[phone]?.labels || [],
        pinned: scopedPinned.includes(phone),
        needsHuman: c.needs_human || needsHumanPhones.has(phone),
      });
      addedPhones.add(phone);
    }

    // Also include any other phone numbers from recent messages not yet in conversationsData
    for (const phone of latestMsgMap.keys()) {
      if (!addedPhones.has(phone)) {
        const latestMsg = latestMsgMap.get(phone);
        const dispName = getDisplayName(phone);
        result.push({
          id: phone,
          name: dispName,
          avatar: avatarDataUrl(dispName, phone),
          lastMessage: formatLastMsg(latestMsg) || '',
          time: latestMsg?.created_at ? formatFriendlyDate(latestMsg.created_at) : "",
          agent: latestMsg?.agent ?? null,
          unread: unreadCount[phone] || 0,
          lastMsgAt: latestMsg?.created_at || null,
          labels: contactsMap[phone]?.labels || [],
          pinned: scopedPinned.includes(phone),
          needsHuman: needsHumanPhones.has(phone),
        });
        addedPhones.add(phone);
      }
    }

    // Also include all contacts from contactsMap so ANY saved contact can be searched up in the dashboard
    for (const phone of Object.keys(contactsMap)) {
      if (phone && !addedPhones.has(phone)) {
        const dispName = getDisplayName(phone);
        result.push({
          id: phone,
          name: dispName,
          avatar: avatarDataUrl(dispName, phone),
          lastMessage: 'No messages yet',
          time: '',
          agent: null,
          unread: 0,
          lastMsgAt: null,
          labels: contactsMap[phone]?.labels || [],
          pinned: scopedPinned.includes(phone),
          needsHuman: needsHumanPhones.has(phone),
        });
        addedPhones.add(phone);
      }
    }

    if (isBackgroundSync) {
      // Merge fresh updates into existing chats so older chats are never wiped out
      setChats(prev => {
        const byId = new Map<string, Chat>();
        for (const c of prev) byId.set(c.id, c);
        for (const fresh of result) {
          const existing = byId.get(fresh.id);
          if (!existing) {
            byId.set(fresh.id, fresh);
          } else {
            const useFreshMsg = fresh.lastMsgAt && (!existing.lastMsgAt || fresh.lastMsgAt >= existing.lastMsgAt);
            byId.set(fresh.id, {
              ...existing,
              name: fresh.name !== fresh.id ? fresh.name : existing.name,
              lastMessage: useFreshMsg ? fresh.lastMessage : existing.lastMessage,
              time: useFreshMsg ? fresh.time : existing.time,
              lastMsgAt: useFreshMsg ? fresh.lastMsgAt : existing.lastMsgAt,
              agent: useFreshMsg ? fresh.agent : existing.agent,
              unread: useFreshMsg ? fresh.unread : existing.unread,
              pinned: fresh.pinned,
              needsHuman: fresh.needsHuman,
              labels: fresh.labels && fresh.labels.length > 0 ? fresh.labels : existing.labels,
            });
          }
        }
        return Array.from(byId.values());
      });
    } else {
      setChats(result);
    }
    setLoadingChats(false);
  };

  const selectedChatRef = useRef<string | null>(null);
  const sendingRef = useRef(false);
  const sendMessage = async (text: string) => {
    if (!text || !selectedChat || sendingRef.current) return;
    sendingRef.current = true;
    // Optimistic: show message immediately
    const optimistic: Message = {
      id: 'optimistic-' + Date.now(),
      text,
      sender: 'me',
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      created_at: new Date().toISOString(),
      agent: agentName,
      status: 'sending',
      media_url: null,
      whatsapp_id: null,
    };
    setMessages(prev => {
      const next = [...prev, optimistic];
      if (selectedChat) {
        messagesCacheRef.current[selectedChat] = next;
      }
      return next;
    });
    setTimeout(scrollToBottom, 100);
    try {
      await fetch(`${SERVER}/agent-send`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: selectedChat, message: text, agent: agentName }),
      });
    } finally {
      sendingRef.current = false;
    }
  };

  const loadMessages = async (phone: string) => {
    // 1. Instant Cache Hit: render previous history with 0ms latency
    if (messagesCacheRef.current[phone] && messagesCacheRef.current[phone].length > 0) {
      setMessages(messagesCacheRef.current[phone]);
      setTimeout(scrollToBottom, 20);
    } else {
      setMessages([]);
    }

    // 2. Background sync to fetch fresh messages (cap to latest 200 for fast indexed read)
    const { data: rawDataDesc, error } = await supabase
      .from("messages")
      .select("id, phone, content, role, sender, agent, media_url, whatsapp_id, status, ai_enabled, created_at")
      .eq("phone", phone)
      .order("created_at", { ascending: false })
      .limit(200);
    if (error || selectedChatRef.current !== phone) return;
    const data = rawDataDesc ? [...rawDataDesc].reverse() : null;
    if (!data) {
      setMessages([]);
      messagesCacheRef.current[phone] = [];
      return;
    }
    const rawMsgs: Message[] = data.map((m: any) => {
      // prefer explicit sender column when present
      const isOther = m.sender === 'user' || m.role === 'user';
      const isSystem = m.sender === 'system' || m.role === 'system';
      return ({
        id: String(m.id || m.created_at),
        text: m.content || m.text || '',
        sender: isSystem ? 'system' : (isOther ? 'other' : 'me'),
        time: m.created_at ? new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '',
        created_at: m.created_at,
        agent: m.agent ?? null,
        ai_enabled: typeof m.ai_enabled !== 'undefined' ? !!m.ai_enabled : true,
        status: m.status ?? null,
        media_url: m.media_url ?? null,
        whatsapp_id: m.whatsapp_id ?? null,
      });
    });

    // Deduplicate any accidental duplicate messages (e.g. echo races with same whatsapp_id or same text/sender within 4 seconds)
    const seenWid = new Set<string>();
    const msgs: Message[] = [];
    for (const m of rawMsgs) {
      if (m.whatsapp_id) {
        if (seenWid.has(m.whatsapp_id)) continue;
        seenWid.add(m.whatsapp_id);
      }
      const isRecentDupe = msgs.some(prev =>
        prev.sender === m.sender &&
        prev.text === m.text &&
        prev.media_url === m.media_url &&
        (prev.created_at && m.created_at ? Math.abs(new Date(prev.created_at).getTime() - new Date(m.created_at).getTime()) < 4000 : false)
      );
      if (isRecentDupe) continue;
      msgs.push(m);
    }

    messagesCacheRef.current[phone] = msgs;
    setMessages(msgs);
    setTimeout(scrollToBottom, 50);
  };

  const selectedChatData = chats.find(c => c.id === selectedChat);

  // Keep ref up-to-date for async callbacks
  useEffect(() => {
    selectedChatRef.current = selectedChat;
    if (selectedChat) {
      loadMessages(selectedChat);
      // Mark as read in local unread tracking
      markRead(selectedChat);
      // Refresh chats so unread badge clears immediately
      setChats(prev => prev.map(c => c.id === selectedChat ? { ...c, unread: 0 } : c));
    }
  }, [selectedChat]);

  useEffect(() => {
    if (!authed) return;
    loadChats();
  }, [authed]);

  // When needsHumanPhones changes, patch chats in-place (no refetch)
  useEffect(() => {
    setChats(prev => prev.map(c => ({ ...c, needsHuman: needsHumanPhones.has(c.id) })));
  }, [needsHumanPhones]);

  useEffect(() => {
    if (!authed) return;
    const channel = supabase
      .channel("realtime-dashboard")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages" },
        (payload) => {
          const msg = payload.new;
          setAllRecentMessages(prev => [msg, ...prev]);
          console.log('realtime:', msg.phone, msg.content?.slice(0, 30));
          if (msg.phone === selectedChat) {
            const mapped = {
              id: String(msg.id || msg.created_at),
              text: msg.content || msg.text || '',
              sender: (msg.sender === 'system' || msg.role === 'system') ? 'system' as const
                : (msg.role === 'user' || msg.sender === 'user') ? 'other' as const
                : 'me' as const,
              time: msg.created_at ? new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '',
              created_at: msg.created_at,
              agent: msg.agent ?? null,
              ai_enabled: typeof msg.ai_enabled !== 'undefined' ? !!msg.ai_enabled : undefined,
              status: msg.status ?? null,
              media_url: msg.media_url ?? null,
              whatsapp_id: msg.whatsapp_id ?? null,
            };
            setMessages((prev) => {
              // Dedup: skip if message with same id, same whatsapp_id, or optimistic match
              const hasOptimisticMatch = prev.some(m => m.id.startsWith('optimistic-') && m.text === mapped.text && m.sender === mapped.sender);
              if (hasOptimisticMatch) {
                return prev.map(m => (m.id.startsWith('optimistic-') && m.text === mapped.text && m.sender === mapped.sender) ? mapped : m);
              }

              const isDupe = prev.some(m =>
                m.id === mapped.id ||
                (mapped.whatsapp_id && m.whatsapp_id === mapped.whatsapp_id) ||
                (m.text === mapped.text && m.sender === mapped.sender && m.media_url === mapped.media_url &&
                  (m.created_at && mapped.created_at ? Math.abs(new Date(m.created_at).getTime() - new Date(mapped.created_at).getTime()) < 4000 : false))
              );

              if (isDupe) {
                return prev.map(m => {
                  if (mapped.whatsapp_id && m.whatsapp_id === mapped.whatsapp_id) {
                    return { ...m, ...mapped, id: m.id };
                  }
                  return m;
                });
              }

              return [...prev, mapped];
            });
            setTimeout(scrollToBottom, 100);
            // Mark as read since we're looking at it
            markRead(msg.phone);
          } else if (msg.role === 'user' || msg.sender === 'user') {
            // Message for a background chat — bump its unread count
            const lastMsg = msg.content ? (msg.media_url ? `📷 ${msg.content}` : msg.content) : (msg.media_url ? '📷 Photo' : '');
            setChats(prev => prev.map(c =>
              c.id === msg.phone ? { ...c, unread: (c.unread || 0) + 1, lastMessage: lastMsg || c.lastMessage, time: msg.created_at ? formatFriendlyDate(msg.created_at) : c.time, lastMsgAt: msg.created_at || c.lastMsgAt } : c
            ));
          }
          // Update the chat's lastMessage without re-fetching everything
          setChats(prev => {
            const lastMsg = msg.content ? (msg.media_url ? `📷 ${msg.content}` : msg.content) : (msg.media_url ? '📷 Photo' : '');
            const exists = prev.some(c => c.id === msg.phone);
            if (exists) {
              return prev.map(c => c.id === msg.phone ? { ...c, lastMessage: lastMsg || c.lastMessage, time: msg.created_at ? formatFriendlyDate(msg.created_at) : c.time, lastMsgAt: msg.created_at || c.lastMsgAt, agent: msg.agent ?? c.agent } : c);
            }
            // New phone not in list — add it
            const contacts = getContacts();
            const rawName = (contacts[msg.phone]?.name || '').trim();
            const isNum = !rawName || rawName === msg.phone || /^(\+?\d+)$/.test(rawName);
            const dispName = (!isNum && rawName) ? rawName : msg.phone;
            return [{ id: msg.phone, name: dispName, avatar: avatarDataUrl(dispName, msg.phone), lastMessage: lastMsg || '', time: msg.created_at ? formatFriendlyDate(msg.created_at) : '', unread: 1, agent: msg.agent ?? null, lastMsgAt: msg.created_at, labels: contacts[msg.phone]?.labels || [], pinned: false, needsHuman: false }, ...prev];
          });
        }
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "messages" },
        (payload) => {
          const msg = payload.new;
          // Patch status on matching message in state (status tick update)
          if (msg.phone === selectedChat && msg.status) {
            setMessages(prev => prev.map(m =>
              (m.whatsapp_id && m.whatsapp_id === msg.whatsapp_id) ||
              (m.id === String(msg.id))
                ? { ...m, status: msg.status }
                : m
            ));
          }
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "contacts" },
        (payload) => {
          const row: any = payload.new;
          if (row && row.phone) {
            const rawName = (row.name || '').trim();
            const isNum = !rawName || rawName === row.phone || /^\+?\d+$/.test(rawName);
            if (!isNum && rawName) {
              setContacts(prev => {
                const updated = {
                  ...prev,
                  [row.phone]: {
                    name: rawName,
                    notes: row.notes || prev[row.phone]?.notes || '',
                    labels: row.labels || prev[row.phone]?.labels || []
                  }
                };
                try { localStorage.setItem(CONTACTS_KEY, JSON.stringify(updated)); } catch {}
                return updated;
              });
              setChats(prev => prev.map(c => {
                if (c.id === row.phone) {
                  return { ...c, name: rawName, avatar: avatarDataUrl(rawName, row.phone), labels: row.labels || c.labels };
                }
                return c;
              }));
            }
          }
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "conversations" },
        (payload) => {
          const row: any = payload.new;
          if (row && row.phone) {
            if (typeof row.needs_human !== 'undefined') {
              setChats(prev => prev.map(c => c.id === row.phone ? { ...c, needsHuman: row.needs_human } : c));
            }
            // Shared read state update: clear unread count across all profiles instantly!
            if (row.vars?.last_read_at) {
              lastSeenRef.current[row.phone] = row.vars.last_read_at;
              setChats(prev => prev.map(c => c.id === row.phone ? { ...c, unread: 0 } : c));
            }
            // Shared pin state update: sync pin across all profiles instantly!
            if (typeof row.vars?.pinned !== 'undefined') {
              setPinnedChatIds(prev => {
                const next = row.vars.pinned
                  ? Array.from(new Set([...prev, row.phone]))
                  : prev.filter(p => p !== row.phone);
                return next;
              });
              setChats(prev => prev.map(c => c.id === row.phone ? { ...c, pinned: !!row.vars.pinned } : c));
            }
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [selectedChat, authed]);

  // Polling fallback: refresh chats every 5m when tab is active (realtime handles immediate updates)
  const lastPollSyncRef = useRef<number>(Date.now());
  useEffect(() => {
    if (!authed) return;

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastPollSyncRef.current > 60000) {
        lastPollSyncRef.current = Date.now();
        loadChats(true);
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    const iv = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      lastPollSyncRef.current = Date.now();
      loadChats(true);
    }, 300000);

    return () => {
      clearInterval(iv);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [authed]);

  // Register service worker and subscribe to push notifications on login
  useEffect(() => {
    if (!authed) return;
    if (typeof window === 'undefined' || !('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return;

    function urlBase64ToUint8Array(base64String: string) {
      const padding = '='.repeat((4 - base64String.length % 4) % 4);
      const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
      const raw = atob(base64);
      return new Uint8Array([...raw].map(c => c.charCodeAt(0)));
    }

    async function subscribeAndSync() {
      try {
        await navigator.serviceWorker.register('/sw.js');
        const reg = await navigator.serviceWorker.ready;
        reg.update().catch(() => {});

        const keyRes = await fetch(`${SERVER}/vapid-public-key`);
        const { publicKey } = await keyRes.json();
        if (!publicKey) return;

        let existing = await reg.pushManager.getSubscription();
        // If subscription is expiring within 24 hours, renew it
        if (existing?.expirationTime && existing.expirationTime - Date.now() < 24 * 60 * 60 * 1000) {
          await existing.unsubscribe().catch(() => {});
          existing = null;
        }

        const subscription = existing || await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(publicKey)
        });

        await fetch(`${SERVER}/push-subscribe`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ subscription, agent: agentName })
        });
      } catch (e) {
        console.warn('Push setup failed:', e);
      }
    }

    async function setupPush() {
      if (Notification.permission === 'granted') {
        await subscribeAndSync();
        return;
      }
      if (Notification.permission === 'default') {
        try {
          const perm = await Notification.requestPermission();
          if (perm === 'granted') {
            await subscribeAndSync();
          }
        } catch {}
      }
    }

    // iOS Safari / PWA requires Notification.requestPermission() to be called directly inside a user tap/click handler
    const handleFirstUserGesture = async () => {
      if (Notification.permission === 'default') {
        try {
          const perm = await Notification.requestPermission();
          if (perm === 'granted') {
            await subscribeAndSync();
          }
        } catch {}
      } else if (Notification.permission === 'granted') {
        await subscribeAndSync();
      }
    };

    const handleVisibilitySync = () => {
      if (document.visibilityState === 'visible' && Notification.permission === 'granted') {
        subscribeAndSync();
      }
    };

    setupPush();
    window.addEventListener('click', handleFirstUserGesture, { once: true });
    document.addEventListener('visibilitychange', handleVisibilitySync);

    return () => {
      window.removeEventListener('click', handleFirstUserGesture);
      document.removeEventListener('visibilitychange', handleVisibilitySync);
    };
  }, [authed, agentName]);

  const currentChat = chats.find((c) => c.id === selectedChat);

  const handleDeleteAccount = async () => {
    if (!agentId || !deletePin.trim()) return;
    setDeleteLoading(true); setDeleteError('');
    try {
      const res = await fetch(`${SERVER}/delete-agent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ agentId, pin: deletePin.trim() }),
      });
      const json = await res.json();
      if (res.ok && json.ok) {
        setShowDeleteModal(false);
        localStorage.removeItem(SESSION_KEY);
        setAuthed(false); setAgentName('Agent'); setAgentId(null);
      } else {
        setDeleteError(json.error === 'invalid_pin' ? 'Incorrect PIN. Try again.' : 'Failed to delete account.');
      }
    } catch { setDeleteError('Connection error. Try again.'); }
    finally { setDeleteLoading(false); }
  };

  if (!authed) {
    return (
      <LoginScreen
        onLogin={(name) => {
          setAuthed(true);
          setAgentName(name);
          try {
            setAgentId(JSON.parse(localStorage.getItem(SESSION_KEY) || '{}').id ?? null);
          } catch {}
        }}
        isDarkMode={isDarkMode}
        onToggleTheme={handleToggleTheme}
      />
    );
  }

  return (
    <div
      className={`app-container shadow-2xl ${isDarkMode ? "bg-black" : "bg-white"}`}
      style={isDarkMode ? { boxShadow: "0 0 100px rgba(59, 130, 246, 0.3)" } : { boxShadow: "0 0 50px rgba(0, 0, 0, 0.1)" }}
    >
      {showCalendar ? (
        <Calendar isDarkMode={isDarkMode} onBack={() => setShowCalendar(false)} agentName={agentName} />
      ) : (
        <div className="h-full flex flex-col overflow-hidden">
          {/* Chat List: preserved in DOM to maintain scroll position perfectly */}
          <div className={selectedChat ? "hidden" : "h-full flex flex-col"}>
            {chats.length === 0 && !loadingChats ? (
              <div style={{ padding: 40, color: isDarkMode ? '#fff' : '#000', textAlign: 'center' }}>
                No chats yet — check DevTools console for errors.
              </div>
            ) : (
              <ChatList
                onSelectChat={(chatId) => setSelectedChat(chatId)}
                onTogglePin={togglePinChat}
                onOpenCalendar={() => setShowCalendar(true)}
                isDarkMode={isDarkMode}
                onToggleTheme={handleToggleTheme}
                onLogout={() => { localStorage.removeItem(SESSION_KEY); setAuthed(false); setAgentName('Agent'); setAgentId(null); }}
                onDeleteAccount={agentId && agentId !== 'admin' ? () => { setDeletePin(''); setDeleteError(''); setShowDeleteModal(true); } : undefined}
                chats={chats}
                allRecentMessages={allRecentMessages}
                loading={loadingChats}
                pinnedOrder={pinnedChatIds}
              />
            )}
          </div>

          {/* Chat Detail: rendered conditionally on top */}
          {selectedChat && (
            <div className="h-full flex flex-col">
              <ChatDetail
                chatId={selectedChat}
                onBack={() => setSelectedChat(null)}
                isDarkMode={isDarkMode}
                messages={messages}
                chatName={currentChat?.name}
                chatAvatar={currentChat?.avatar}
                onSend={sendMessage}
                agentName={agentName}
                onSaveContact={async (name, notes) => {
                  const trimmedName = name.trim();
                  const trimmedNotes = notes.trim();
                  const cur = contacts[selectedChat] || { name: '', notes: '', labels: [] };
                  // 1. Immediately persist directly to Supabase database
                  try {
                    await supabase.from("contacts").upsert({
                      phone: selectedChat,
                      name: trimmedName,
                      notes: trimmedNotes,
                      labels: cur.labels || [],
                      updated_at: new Date().toISOString()
                    }, { onConflict: 'phone' });
                  } catch (err) {
                    console.error("Failed to save contact directly to Supabase:", err);
                  }
                  // 2. Also notify server (shared across all agents)
                  fetch(`${SERVER}/contacts`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ phone: selectedChat, name: trimmedName, notes: trimmedNotes })
                  }).catch(() => {});
                  // 3. Update local state & cache immediately
                  saveContact(selectedChat, { name: trimmedName, notes: trimmedNotes, labels: cur.labels || [] });
                  setContacts(prev => ({ ...prev, [selectedChat]: { ...(prev[selectedChat] || {}), name: trimmedName, notes: trimmedNotes } }));
                  setChats(prev => prev.map(c => c.id === selectedChat ? { ...c, name: trimmedName || c.id, avatar: avatarDataUrl(trimmedName || c.id, c.id) } : c));
                }}
                initialContact={contacts[selectedChat] || { name: '', notes: '' }}
                initialLabels={contacts[selectedChat]?.labels || []}
                onAddLabel={async (label) => {
                  const cur = contacts[selectedChat] || { name: '', notes: '', labels: [] };
                  const newLabels = cur.labels?.includes(label) ? cur.labels : [...(cur.labels || []), label];
                  try {
                    await supabase.from("contacts").upsert({
                      phone: selectedChat,
                      name: cur.name || '',
                      notes: cur.notes || '',
                      labels: newLabels,
                      updated_at: new Date().toISOString()
                    }, { onConflict: 'phone' });
                  } catch (err) {
                    console.error("Failed to persist label to Supabase:", err);
                  }
                  fetch(`${SERVER}/label`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ phone: selectedChat, label })
                  }).catch(() => {});
                  setContacts(prev => {
                    const updated = { ...prev, [selectedChat]: { ...cur, labels: newLabels } };
                    try { localStorage.setItem(CONTACTS_KEY, JSON.stringify(updated)); } catch {}
                    return updated;
                  });
                  setChats(chats => chats.map(c => c.id === selectedChat ? { ...c, labels: newLabels } : c));
                }}
                onRemoveLabel={async (label) => {
                  const cur = contacts[selectedChat] || { name: '', notes: '', labels: [] };
                  const newLabels = (cur.labels || []).filter(l => l !== label);
                  try {
                    await supabase.from("contacts").upsert({
                      phone: selectedChat,
                      name: cur.name || '',
                      notes: cur.notes || '',
                      labels: newLabels,
                      updated_at: new Date().toISOString()
                    }, { onConflict: 'phone' });
                  } catch (err) {
                    console.error("Failed to persist label removal to Supabase:", err);
                  }
                  fetch(`${SERVER}/label?phone=${encodeURIComponent(selectedChat)}&label=${encodeURIComponent(label)}`, {
                    method: 'DELETE',
                  }).catch(() => {});
                  setContacts(prev => {
                    const updated = { ...prev, [selectedChat]: { ...cur, labels: newLabels } };
                    try { localStorage.setItem(CONTACTS_KEY, JSON.stringify(updated)); } catch {}
                    return updated;
                  });
                  setChats(chats => chats.map(c => c.id === selectedChat ? { ...c, labels: newLabels } : c));
                }}
              />
            </div>
          )}
        </div>
      )}
      <div ref={bottomRef} />

      {/* Delete Account Confirmation Modal */}
      {showDeleteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm" onClick={() => setShowDeleteModal(false)}>
          <div
            className={`w-80 rounded-2xl p-6 shadow-2xl ${isDarkMode ? 'bg-gray-900 border border-red-900/40' : 'bg-white border border-red-200'}`}
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className={`text-lg font-bold mb-1 ${isDarkMode ? 'text-white' : 'text-gray-900'}`}>Delete Account</h2>
            <p className={`text-sm mb-4 ${isDarkMode ? 'text-gray-400' : 'text-gray-500'}`}>
              This will permanently remove your agent account. Enter your PIN to confirm.
            </p>
            <input
              type="password"
              inputMode="numeric"
              placeholder="Enter your PIN"
              value={deletePin}
              onChange={(e) => setDeletePin(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleDeleteAccount()}
              maxLength={8}
              className={`w-full rounded-xl px-4 py-3 text-base outline-none mb-3 ${isDarkMode ? 'bg-gray-800 text-white border border-gray-700 focus:border-red-500' : 'bg-gray-100 text-gray-900 border border-gray-200 focus:border-red-400'}`}
            />
            {deleteError && <p className="text-red-500 text-xs mb-3">{deleteError}</p>}
            <div className="flex gap-3">
              <button
                onClick={() => setShowDeleteModal(false)}
                className={`flex-1 py-2.5 rounded-xl text-sm font-medium ${isDarkMode ? 'bg-gray-800 text-gray-300 hover:bg-gray-700' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
              >
                Cancel
              </button>
              <button
                onClick={handleDeleteAccount}
                disabled={deleteLoading || !deletePin.trim()}
                className="flex-1 py-2.5 rounded-xl text-sm font-semibold bg-red-600 text-white hover:bg-red-500 disabled:opacity-40 active:scale-95 transition-all"
              >
                {deleteLoading ? 'Deleting…' : 'Delete Account'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
