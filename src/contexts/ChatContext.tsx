import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { FASTAPI_FETCH_HEADERS, getFastApiBaseUrl } from "@/lib/fastapiFetch";

type AIResponse = {
  id: string;
  content?: string;
  answer?: string;
  sources?: string[];
  created_at: string;
};

export interface ChatSource {
  title: string;
  snippet: string;
}

export interface LyraMessageSection {
  title: string;
  items: string[];
}

export interface LyraStructuredContent {
  sections: LyraMessageSection[];
  sources: ChatSource[];
}

export interface ChatAttachmentInfo {
  id: string;
  file_name: string;
  file_path: string;
  file_type: string | null;
}

export interface ChatMessage {
  id: string;
  role: "user" | "lyra";
  content: string;
  /** Present when role is "lyra" */
  structured?: LyraStructuredContent;
  createdAt: string;
  /** Attachment metadata for display (actual files live in Supabase Storage) */
  attachments?: ChatAttachmentInfo[];
}

export interface Chat {
  id: string;
  title: string;
  lastUpdated: string;
  /** Rolling summary used for low-latency long-chat memory */
  memorySummary?: string | null;
  messages: ChatMessage[];
  pinned?: boolean;
}

const formatLastUpdated = (iso: string) => {
  const d = new Date(iso);
  const today = new Date();
  if (d.toDateString() === today.toDateString()) {
    return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  }
  return d.toLocaleDateString([], { month: "short", day: "numeric" });
};


interface ChatContextValue {
  chats: Chat[];
  activeChatId: string | null;
  setActiveChatId: (id: string | null) => void;
  newChatComposerOpen: boolean;
  openNewChatComposer: () => void;
  addChat: () => string;
  startChatWithMessage: (userContent: string) => { chatId: string; messageId: string };
  updateChatTitle: (chatId: string, title: string) => void;
  togglePin: (chatId: string) => void;
  deleteChat: (chatId: string) => void;
  addMessage: (chatId: string, role: "user" | "lyra", content: string, structured?: LyraStructuredContent) => string;
  updateMessage: (chatId: string, messageId: string, newContent: string) => void;
  editAndResend: (chatId: string, messageId: string, newContent: string) => Promise<void>;
  sendMessageToAI: (chatId: string, message: string, files?: File[]) => Promise<ChatMessage>; // <-- Add files? parameter
  isTyping: boolean;
  setTyping: (value: boolean) => void;
  getActiveChat: () => Chat | null;
  formatLastUpdated: (iso: string) => string;
  renameRequestedForChatId: string | null;
  requestRename: (chatId: string) => void;
  clearRenameRequest: () => void;
  loading: boolean;
}

const ChatContext = createContext<ChatContextValue | null>(null);

// ── helpers ──────────────────────────────────────────────────────────────

function dbChatToLocal(
  dbChat: Record<string, unknown>,
  messages: ChatMessage[] = []
): Chat {
  return {
    id: dbChat.id as string,
    title: (dbChat.title as string) ?? "New chat",
    lastUpdated: dbChat.updated_at as string,
    memorySummary: (dbChat.memory_summary as string) ?? null,
    messages,
    pinned: (dbChat.pinned as boolean) ?? false,
  };
}

function dbMsgToLocal(row: Record<string, unknown>): ChatMessage {
  return {
    id: row.id as string,
    role: (row.role as string) === "lyra" ? "lyra" : "user",
    content: row.content as string,
    structured: row.structured ? (row.structured as LyraStructuredContent) : undefined,
    createdAt: row.created_at as string,
  };
}

// ── Provider ─────────────────────────────────────────────────────────────

export function ChatProvider({ children }: { children: React.ReactNode }) {
  const { user, clinicId } = useAuth();
  const [chats, setChats] = useState<Chat[]>([]);
  const [activeChatId, setActiveChatIdState] = useState<string | null>(null);
  const [newChatComposerOpen, setNewChatComposerOpen] = useState(false);
  const [isTyping, setTyping] = useState(false);
  const [renameRequestedForChatId, setRenameRequestedForChatId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  // Track pending optimistic chat ids so we can attach messages before DB returns
  const pendingChatsRef = useRef<Set<string>>(new Set());

  // ── Load chats from Supabase ────────────────────────────────────────
  const loadChats = useCallback(async () => {
    if (!user || !clinicId) {
      setChats([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const { data: dbChats, error } = await supabase
        .from("chats")
        .select("*")
        .eq("clinic_id", clinicId)
        .order("updated_at", { ascending: false });

      if (error) {
        console.error("Failed to load chats:", error);
        setLoading(false);
        return;
      }

      if (!dbChats || dbChats.length === 0) {
        setChats([]);
        setLoading(false);
        return;
      }

      // Fetch messages for all chats
      const chatIds = dbChats.map((c) => c.id);
      const { data: dbMessages, error: msgErr } = await supabase
        .from("chat_messages")
        .select("*")
        .in("chat_id", chatIds)
        .order("created_at", { ascending: true });

      if (msgErr) console.error("Failed to load messages:", msgErr);

      const messagesByChatId = new Map<string, ChatMessage[]>();
      for (const row of dbMessages ?? []) {
        const chatId = row.chat_id;
        if (!messagesByChatId.has(chatId)) messagesByChatId.set(chatId, []);
        messagesByChatId.get(chatId)!.push(dbMsgToLocal(row as Record<string, unknown>));
      }

      const loaded = dbChats.map((c) =>
        dbChatToLocal(c as Record<string, unknown>, messagesByChatId.get(c.id) ?? [])
      );

      setChats(loaded);
    } catch (e) {
      console.error("Unexpected error loading chats:", e);
    } finally {
      setLoading(false);
    }
  }, [user, clinicId]);

  useEffect(() => {
    loadChats();
  }, [loadChats]);

  // ── Context actions ────────────────────────────────────────────────────

  const requestRename = useCallback((chatId: string) => {
    setRenameRequestedForChatId(chatId);
  }, []);
  const clearRenameRequest = useCallback(() => setRenameRequestedForChatId(null), []);

  const setActiveChatId = useCallback((id: string | null) => {
    setActiveChatIdState(id);
    if (id !== null) setNewChatComposerOpen(false);
  }, []);

  const openNewChatComposer = useCallback(() => {
    setNewChatComposerOpen(true);
    setActiveChatIdState(null);
  }, []);

  const addChat = useCallback(() => {
    if (!user || !clinicId) return "";
    const id = crypto.randomUUID();
    const now = new Date().toISOString();

    // Optimistic local update
    const newChat: Chat = {
      id,
      title: "New chat",
      lastUpdated: now,
      messages: [],
      pinned: false,
    };
    pendingChatsRef.current.add(id);
    setChats((prev) => [newChat, ...prev]);
    setActiveChatIdState(id);

    // Persist to Supabase
    supabase
      .from("chats")
      .insert({
        id,
        clinic_id: clinicId,
        created_by: user.id,
        title: "New chat",
        pinned: false,
      })
      .then(({ error }) => {
        if (error) console.error("Failed to create chat:", error);
        pendingChatsRef.current.delete(id);
      });

    return id;
  }, [user, clinicId]);

  const startChatWithMessage = useCallback((userContent: string): { chatId: string; messageId: string } => {
    if (!user || !clinicId) return { chatId: "", messageId: "" };
    setNewChatComposerOpen(false);
    const chatId = crypto.randomUUID();
    const msgId = crypto.randomUUID();
    const now = new Date().toISOString();

    const userMsg: ChatMessage = {
      id: msgId,
      role: "user",
      content: userContent,
      createdAt: now,
    };
    const newChat: Chat = {
      id: chatId,
      title: "New chat",
      lastUpdated: now,
      messages: [userMsg],
      pinned: false,
    };
    pendingChatsRef.current.add(chatId);
    setChats((prev) => [newChat, ...prev]);
    setActiveChatIdState(chatId);

    // Persist chat + first message
    (async () => {
      const { error: chatErr } = await supabase.from("chats").insert({
        id: chatId,
        clinic_id: clinicId,
        created_by: user.id,
        title: "New chat",
        pinned: false,
      });
      if (chatErr) {
        console.error("Failed to create chat:", chatErr);
        return;
      }
      pendingChatsRef.current.delete(chatId);

      const { error: msgErr } = await supabase.from("chat_messages").insert({
        id: msgId,
        chat_id: chatId,
        role: "user",
        content: userContent,
      });
      if (msgErr) console.error("Failed to insert message:", msgErr);
    })();

    return { chatId, messageId: msgId };
  }, [user, clinicId]);

  const updateChatTitle = useCallback((chatId: string, title: string) => {
    setChats((prev) =>
      prev.map((c) => (c.id === chatId ? { ...c, title, lastUpdated: new Date().toISOString() } : c))
    );
    supabase
      .from("chats")
      .update({ title })
      .eq("id", chatId)
      .then(({ error }) => {
        if (error) console.error("Failed to update title:", error);
      });
  }, []);

  const togglePin = useCallback((chatId: string) => {
    setChats((prev) => {
      const chat = prev.find((c) => c.id === chatId);
      if (!chat) return prev;
      const newPinned = !chat.pinned;
      supabase
        .from("chats")
        .update({ pinned: newPinned })
        .eq("id", chatId)
        .then(({ error }) => {
          if (error) console.error("Failed to toggle pin:", error);
        });
      return prev.map((c) => (c.id === chatId ? { ...c, pinned: newPinned } : c));
    });
  }, []);

  const deleteChat = useCallback((chatId: string) => {
    setChats((prev) => prev.filter((c) => c.id !== chatId));
    setActiveChatIdState((id) => (id === chatId ? null : id));

    // Delete messages first, then chat (to respect FK)
    (async () => {
      const { error: msgErr } = await supabase
        .from("chat_messages")
        .delete()
        .eq("chat_id", chatId);
      if (msgErr) console.error("Failed to delete messages:", msgErr);

      // Delete only case_doc attachments — insurance_plan attachments are managed via Plans
      await supabase
        .from("chat_attachments")
        .delete()
        .eq("chat_id", chatId)
        .eq("attachment_type", "case_doc");

      const { error: chatErr } = await supabase
        .from("chats")
        .delete()
        .eq("id", chatId);
      if (chatErr) console.error("Failed to delete chat:", chatErr);
    })();
  }, []);

  const addMessage = useCallback(
    (chatId: string, role: "user" | "lyra", content: string, structured?: LyraStructuredContent): string => {
      const msgId = crypto.randomUUID();
      const now = new Date().toISOString();
      const msg: ChatMessage = {
        id: msgId,
        role,
        content,
        ...(structured && { structured }),
        createdAt: now,
      };
      setChats((prev) =>
        prev.map((c) =>
          c.id === chatId
            ? { ...c, messages: [...c.messages, msg], lastUpdated: now }
            : c
        )
      );

      // Persist to Supabase
      supabase
        .from("chat_messages")
        .insert([{
          id: msgId,
          chat_id: chatId,
          role,
          content,
          structured: structured ? JSON.parse(JSON.stringify(structured)) : null,
        }])
        .then(({ error }) => {
          if (error) console.error("Failed to insert message:", error);
        });

      return msgId;
    },
    []
  );

  const updateMessage = useCallback(
    (chatId: string, messageId: string, newContent: string) => {
      setChats((prev) =>
        prev.map((c) =>
          c.id === chatId
            ? {
                ...c,
                messages: c.messages.map((m) =>
                  m.id === messageId ? { ...m, content: newContent } : m
                ),
              }
            : c
        )
      );
      supabase
        .from("chat_messages")
        .update({ content: newContent })
        .eq("id", messageId)
        .then(({ error }) => {
          if (error) console.error("Failed to update message:", error);
        });
    },
    []
  );

  const getActiveChat = useCallback(() => {
    if (!activeChatId) return null;
    return chats.find((c) => c.id === activeChatId) ?? null;
  }, [activeChatId, chats]);

  const sendMessageToAI = useCallback(async (chatId: string, message: string, files?: File[]): Promise<ChatMessage> => {
  if (!clinicId) throw new Error("Missing clinicId");

  const fastapiUrl = getFastApiBaseUrl();
  if (!fastapiUrl) throw new Error("Missing VITE_FASTAPI_URL");

  // Build conversation history from prior messages in this chat (last 20)
  const chat = chats.find((c) => c.id === chatId);
  const summary = (chat?.memorySummary ?? "").toString();
  const priorMessages = (chat?.messages ?? [])
    .map((m) => ({
      role: m.role === "lyra" ? "assistant" : "user",
      content: m.content,
    }))
    .slice(-20);

  const formData = new FormData();
  formData.append("message", message);
  formData.append("chat_id", chatId);
  formData.append("clinic_id", clinicId);
  formData.append("summary", summary);
  formData.append("history", JSON.stringify(priorMessages));

  if (files && files.length > 0) {
    for (const file of files) {
      formData.append("files", file);
    }
  }

  const res = await fetch(`${fastapiUrl}/ai/chat`, {
    method: "POST",
    headers: FASTAPI_FETCH_HEADERS,
    body: formData,
  });

  if (!res.ok) throw new Error("AI request failed");

  const saved = await res.json();
  
  // 1. Generate local fallbacks since FastAPI doesn't return them
  const aiMessageId = crypto.randomUUID();
  const now = new Date().toISOString();

  const msg: ChatMessage = {
    id: saved.id || aiMessageId,
    role: "lyra",
    content: (saved.content || saved.answer || "No response") as string,
    structured: saved.sources
      ? {
          sections: [],
          sources: (saved.sources as string[]).map((s) => ({
            title: s,
            snippet: "",
          })),
        }
      : undefined,
    createdAt: saved.created_at || now,
  };

  // 2. Update local React state so it shows up instantly
  setChats((prev) =>
    prev.map((c) =>
      c.id === chatId
        ? { ...c, messages: [...c.messages, msg], lastUpdated: msg.createdAt }
        : c
    )
  );

  // 3. Explicitly save the AI response to Supabase (bypassing the edge function means we do this manually!)
  await supabase.from("chat_messages").insert({
    id: msg.id,
    chat_id: chatId,
    role: "lyra",
    content: msg.content,
    structured: msg.structured ? JSON.parse(JSON.stringify(msg.structured)) : null,
  });

  // Update the chat's last updated timestamp
  await supabase.from("chats").update({ updated_at: now }).eq("id", chatId);

  // Async: refresh rolling summary every 6 messages to keep long-chat memory cheap
  // (do not block the chat response)
  (async () => {
    const latestChat = chats.find((c) => c.id === chatId);
    const msgs = latestChat?.messages ?? [];
    if (msgs.length > 0 && msgs.length % 6 === 0) {
      try {
        const summaryRes = await fetch(`${fastapiUrl}/ai/summarize`, {
          method: "POST",
          headers: { ...FASTAPI_FETCH_HEADERS, "Content-Type": "application/json" },
          body: JSON.stringify({
            summary: latestChat?.memorySummary ?? "",
            messages: msgs.slice(-20).map((m) => ({
              role: m.role === "lyra" ? "assistant" : "user",
              content: m.content,
            })),
          }),
        });
        if (!summaryRes.ok) return;
        const data = await summaryRes.json();
        const newSummary = (data.summary as string) ?? "";
        if (!newSummary) return;

        // Update DB and local state
        await supabase
          .from("chats")
          .update({ memory_summary: newSummary, memory_summary_updated_at: new Date().toISOString() })
          .eq("id", chatId);

        setChats((prev) =>
          prev.map((c) => (c.id === chatId ? { ...c, memorySummary: newSummary } : c))
        );
      } catch {
        // ignore
      }
    }
  })();

  return msg;
}, [clinicId, chats]);

  const editAndResend = useCallback(
    async (chatId: string, messageId: string, newContent: string) => {
      const chat = chats.find((c) => c.id === chatId);
      if (!chat) return;

      const msgIndex = chat.messages.findIndex((m) => m.id === messageId);
      if (msgIndex === -1) return;

      const idsToDelete = chat.messages.slice(msgIndex).map((m) => m.id);

      // Optimistically truncate messages
      setChats((prev) =>
        prev.map((c) =>
          c.id === chatId
            ? { ...c, messages: c.messages.slice(0, msgIndex) }
            : c
        )
      );

      // Delete from DB
      supabase
        .from("chat_messages")
        .delete()
        .in("id", idsToDelete)
        .then(({ error }) => {
          if (error) console.error("Failed to delete messages for edit-resend:", error);
        });

      // Add new user message
      const newMsgId = crypto.randomUUID();
      const now = new Date().toISOString();
      const newMsg: ChatMessage = {
        id: newMsgId,
        role: "user",
        content: newContent,
        createdAt: now,
      };
      setChats((prev) =>
        prev.map((c) =>
          c.id === chatId
            ? { ...c, messages: [...c.messages, newMsg], lastUpdated: now }
            : c
        )
      );

      supabase
        .from("chat_messages")
        .insert({ id: newMsgId, chat_id: chatId, role: "user", content: newContent })
        .then(({ error }) => {
          if (error) console.error("Failed to insert edited message:", error);
        });

      await sendMessageToAI(chatId, newContent);
    },
    [chats, sendMessageToAI]
  );

  const value = useMemo<ChatContextValue>(
    () => ({
      chats,
      activeChatId,
      setActiveChatId,
      newChatComposerOpen,
      openNewChatComposer,
      addChat,
      startChatWithMessage,
      updateChatTitle,
      togglePin,
      deleteChat,
      addMessage,
      updateMessage,
      editAndResend,
      isTyping,
      setTyping,
      getActiveChat,
      formatLastUpdated,
      sendMessageToAI,
      renameRequestedForChatId,
      requestRename,
      clearRenameRequest,
      loading,
    }),
    [
      chats,
      activeChatId,
      newChatComposerOpen,
      openNewChatComposer,
      addChat,
      renameRequestedForChatId,
      requestRename,
      clearRenameRequest,
      startChatWithMessage,
      updateChatTitle,
      togglePin,
      deleteChat,
      addMessage,
      updateMessage,
      editAndResend,
      isTyping,
      getActiveChat,
      sendMessageToAI,
      loading,
    ]
  );

  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>;
}

export function useChat() {
  const ctx = useContext(ChatContext);
  if (!ctx) throw new Error("useChat must be used within ChatProvider");
  return ctx;
}
