import React, { useCallback, useEffect, useRef, useState } from "react";
import { DashboardLayout } from "@/components/layout";
import { supabase } from "@/integrations/supabase/client";
import { useChat } from "@/contexts/ChatContext";
import { useAttachments, type AttachmentMeta } from "@/hooks/useAttachments";
import { usePlans } from "@/hooks/usePlans";
import AttachmentChip from "@/components/chat/AttachmentChip";
import InlineFileClassification from "@/components/chat/InlineFileClassification";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  Send,
  ChevronRight,
  FileText,
  AlertTriangle,
  CheckCircle,
  Plus,
  Pencil,
  Check,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { looksLikeMarkdown } from "@/lib/chatMarkdown";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";

const lyraMarkdownComponents = {
  p: ({ children }) => <p className="text-sm text-charcoal my-1.5 last:mb-0">{children}</p>,
  ul: ({ children }) => <ul className="list-disc pl-5 my-1.5 space-y-0.5 text-sm text-charcoal">{children}</ul>,
  ol: ({ children }) => <ol className="list-decimal pl-5 my-1.5 space-y-0.5 text-sm text-charcoal">{children}</ol>,
  li: ({ children }) => <li className="text-charcoal">{children}</li>,
  strong: ({ children }) => <strong className="font-semibold text-charcoal">{children}</strong>,
  a: ({ href, children }) => <a href={href} className="text-primary underline hover:no-underline" target="_blank" rel="noopener noreferrer">{children}</a>,
  code: ({ children }) => <code className="text-sm bg-muted px-1 py-0.5 rounded">{children}</code>,
  pre: ({ children }) => <pre className="text-sm bg-muted p-3 rounded overflow-x-auto my-1.5">{children}</pre>,
  h1: ({ children }) => <h1 className="text-base font-semibold text-charcoal mt-3 mb-1">{children}</h1>,
  h2: ({ children }) => <h2 className="text-sm font-semibold text-charcoal mt-2 mb-1">{children}</h2>,
  h3: ({ children }) => <h3 className="text-sm font-semibold text-charcoal mt-2 mb-1">{children}</h3>,
};

function LyraContent({ content }: { content: string }) {
  if (looksLikeMarkdown(content)) {
    return (
      <div className="text-charcoal">
        <ReactMarkdown remarkPlugins={[remarkGfm]} components={lyraMarkdownComponents}>
          {content}
        </ReactMarkdown>
      </div>
    );
  }
  return <p className="text-sm text-charcoal whitespace-pre-wrap">{content}</p>;
}

const LyraChatPage: React.FC = () => {
  const {
    activeChatId,
    getActiveChat,
    newChatComposerOpen,
    addChat,
    startChatWithMessage,
    addMessage,
    updateMessage,
    editAndResend,
    updateChatTitle,
    isTyping,
    setTyping,
    formatLastUpdated,
    sendMessageToAI,
    renameRequestedForChatId,
    clearRenameRequest,
  } = useChat();

  const { uploadFile, fetchAttachments: fetchAttachmentsFromDb } = useAttachments();
  const { uploadPlan } = usePlans();
  const { clinicId, user } = useAuth();

  const chat = getActiveChat();
  const [inputValue, setInputValue] = useState("");
  const [editingTitle, setEditingTitle] = useState(false);
  const [localTitle, setLocalTitle] = useState(chat?.title ?? "");
  const [attachedFiles, setAttachedFiles] = useState<File[]>([]);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editingMessageContent, setEditingMessageContent] = useState("");
  const [messageAttachments, setMessageAttachments] = useState<Record<string, AttachmentMeta[]>>({});
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const composerTextareaRef = useRef<HTMLTextAreaElement>(null);
  const [pendingClassifyFiles, setPendingClassifyFiles] = useState<File[]>([]);
  const [fileClassifications, setFileClassifications] = useState<Map<File, "case_doc" | "insurance_plan">>(new Map());

  // Fetch attachments for active chat and associate with closest preceding user message
  useEffect(() => {
    if (!chat?.id) return;
    fetchAttachmentsFromDb(chat.id).then((attachments) => {
      if (attachments.length === 0) { setMessageAttachments({}); return; }
      const userMsgs = chat.messages.filter((m) => m.role === "user");
      const grouped: Record<string, AttachmentMeta[]> = {};
      for (const a of attachments) {
        // Find the last user message created before or at the attachment's created_at
        let bestMsg = userMsgs[0];
        for (const m of userMsgs) {
          if (m.createdAt <= a.created_at) bestMsg = m;
          else break;
        }
        const key = bestMsg?.id ?? "__unlinked__";
        if (!grouped[key]) grouped[key] = [];
        grouped[key].push(a);
      }
      setMessageAttachments(grouped);
    }).catch(console.error);
  }, [chat?.id, chat?.messages.length, fetchAttachmentsFromDb]);

  const COMPOSER_MIN_H = 44;
  const COMPOSER_MAX_H = 200;

  useEffect(() => {
    const el = composerTextareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    const h = Math.min(Math.max(el.scrollHeight, COMPOSER_MIN_H), COMPOSER_MAX_H);
    el.style.height = `${h}px`;
  }, [inputValue]);

  useEffect(() => {
    setLocalTitle(chat?.title ?? "New chat");
  }, [chat?.id, chat?.title]);

  useEffect(() => {
    if (chat && renameRequestedForChatId === chat.id) {
      setEditingTitle(true);
      setLocalTitle(chat.title);
      clearRenameRequest();
    }
  }, [chat, renameRequestedForChatId, clearRenameRequest]);

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, []);

  useEffect(() => {
    if (chat?.messages.length) scrollToBottom();
  }, [chat?.messages.length, scrollToBottom]);

  const handleNewChat = useCallback(() => {
    addChat();
    setInputValue("");
  }, [addChat]);

  const handleSend = useCallback(async () => {
    const text = inputValue.trim();
    if (!text && attachedFiles.length === 0) return;

    const filesToUpload = [...attachedFiles];
    setAttachedFiles([]);
    setInputValue("");
    // Keep fileClassifications until after uploads, then clear
    const classificationsSnapshot = new Map(fileClassifications);
    setFileClassifications(new Map());

    if (!chat) {
      // Use startChatWithMessage for optimistic UI, then wait for DB to finish
      const content = text || "Attached files";
      const { chatId, messageId: firstMsgId } = startChatWithMessage(content);

      // Wait briefly for the fire-and-forget DB insert to complete
      // Then verify the chat exists before uploading files
      await new Promise((r) => setTimeout(r, 500));

      // Ensure chat row exists (startChatWithMessage may still be in-flight)
      const { data: chatCheck } = await supabase
        .from("chats")
        .select("id")
        .eq("id", chatId)
        .maybeSingle();

      if (!chatCheck) {
        // Chat didn't persist yet, insert it explicitly
        await supabase.from("chats").upsert({ 
          id: chatId,
          clinic_id: clinicId,
          created_by: user!.id,
          title: "New chat",
          pinned: false,
        });
      }

      // Now upload files (chat exists in DB, FK satisfied)
      if (filesToUpload.length > 0 && clinicId) {
        const uploaded: AttachmentMeta[] = [];
        for (const file of filesToUpload) {
          try {
            const meta = await uploadFile(chatId, clinicId, file, classificationsSnapshot.get(file) ?? "case_doc");
            uploaded.push(meta);
            
            // If classified as insurance_plan, check for duplicates before saving
            if (classificationsSnapshot.get(file) === "insurance_plan") {
              const defaultName = file.name.replace(/\.[^.]+$/, "").replace(/[_-]/g, " ");
              try {
                // 🔥 NEW: Check if this exact file name already exists in the clinic's plan library
                const { data: existingPlan } = await supabase
                  .from("insurance_plans")
                  .select("id")
                  .eq("clinic_id", clinicId)
                  .eq("file_name", file.name)
                  .maybeSingle();

                if (existingPlan) {
                  // Plan exists, skip the library upload but keep it in the chat
                  toast.info(`"${file.name}" is already in your Plans library.`);
                } else {
                  // New plan, upload to global library
                  await uploadPlan(clinicId, file, "Unknown Payer", defaultName, meta.id);
                  toast.success(`"${defaultName}" saved to Plans — you can rename it later`);
                }
              } catch (planErr) {
                console.error("Failed to save plan:", planErr);
                toast.error("Failed to save plan to library");
              }
            }
          } catch (e) {
            console.error("Upload failed:", e);
          }
        }
        if (uploaded.length > 0) {
          setMessageAttachments((prev) => ({ ...prev, [firstMsgId]: [...(prev[firstMsgId] ?? []), ...uploaded] }));
        }
      }

      setTyping(true);
      try {
        await sendMessageToAI(chatId, content, filesToUpload);
      } catch (e) {
        console.error("AI response error:", e);
        toast.error("Failed to get a response from Lyra. Please try again.");
      } finally {
        setTyping(false);
      }
      return;
    }

    const userMsgId = addMessage(chat.id, "user", text || "Attached files");

    // Upload files for existing chat
    if (filesToUpload.length > 0 && clinicId) {
      const uploaded: AttachmentMeta[] = [];
      for (const file of filesToUpload) {
        try {
          const meta = await uploadFile(chat.id, clinicId, file, classificationsSnapshot.get(file) ?? "case_doc");
          uploaded.push(meta);
          
          // If classified as insurance_plan, check for duplicates before saving
          if (classificationsSnapshot.get(file) === "insurance_plan") {
            const defaultName = file.name.replace(/\.[^.]+$/, "").replace(/[_-]/g, " ");
            try {
              // 🔥 NEW: Check if this exact file name already exists in the clinic's plan library
              const { data: existingPlan } = await supabase
                .from("insurance_plans")
                .select("id")
                .eq("clinic_id", clinicId)
                .eq("file_name", file.name)
                .maybeSingle();

              if (existingPlan) {
                 // Plan exists, skip the library upload but keep it in the chat
                toast.info(`"${file.name}" is already in your Plans library.`);
              } else {
                 // New plan, upload to global library
                await uploadPlan(clinicId, file, "Unknown Payer", defaultName, meta.id);
                toast.success(`"${defaultName}" saved to Plans — you can rename it later`);
              }
            } catch (planErr) {
              console.error("Failed to save plan:", planErr);
              toast.error("Failed to save plan to library");
            }
          }
        } catch (e) {
          console.error("Upload failed:", e);
        }
      }
      if (uploaded.length > 0) {
        setMessageAttachments((prev) => ({ ...prev, [userMsgId]: [...(prev[userMsgId] ?? []), ...uploaded] }));
      }
    }

    setTyping(true);
    try {
      await sendMessageToAI(chat.id, text || "Attached files", filesToUpload);
    } catch (e) {
      console.error("AI response error:", e);
      toast.error("Failed to get a response from Lyra. Please try again.");
    } finally {
      setTyping(false);
    }
  }, [
    inputValue,
    attachedFiles,
    chat,
    clinicId,
    user,
    startChatWithMessage,
    addMessage,
    setTyping,
    sendMessageToAI,
    uploadFile,
    uploadPlan,
  ]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleComposerDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingOver(true);
  };

  const handleComposerDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingOver(false);
  };

  const triggerClassification = (files: File[]) => {
    if (files.length === 0) return;
    setPendingClassifyFiles(files);
  };

  const handleFileClassified = useCallback(
    (classification: "case" | "plan", files: File[]) => {
      setPendingClassifyFiles([]);
      const dbType = classification === "plan" ? "insurance_plan" : "case_doc";
      setFileClassifications((prev) => {
        const next = new Map(prev);
        for (const f of files) next.set(f, dbType);
        return next;
      });
      setAttachedFiles((prev) => [...prev, ...files]);
    },
    []
  );

  const handleComposerDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingOver(false);
    const files = Array.from(e.dataTransfer.files ?? []);
    if (files.length) triggerClassification(files);
  };

  const handleChatAreaDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingOver(false);
    const files = Array.from(e.dataTransfer.files ?? []);
    if (files.length) triggerClassification(files);
  };

  const handleChatAreaDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingOver(true);
  };

  const handleChatAreaDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingOver(false);
  };

  const handleAddFilesClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    if (files.length) triggerClassification(files);
    e.target.value = "";
  };

  const removeAttachedFile = (index: number) => {
    setAttachedFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const hasPendingClassification = pendingClassifyFiles.length > 0;

  const composer = (
    <div
      className={cn(
        "max-w-3xl mx-auto rounded-xl border bg-background transition-colors",
        isDraggingOver
          ? "border-primary ring-2 ring-primary/20"
          : "border-input"
      )}
      onDragOver={handleComposerDragOver}
      onDragLeave={handleComposerDragLeave}
      onDrop={handleComposerDrop}
    >
      {hasPendingClassification && (
        <div className="px-3 pt-3">
          <InlineFileClassification
            files={pendingClassifyFiles}
            onClassified={handleFileClassified}
            onCancel={() => setPendingClassifyFiles([])}
          />
        </div>
      )}
      {attachedFiles.length > 0 && (
        <div className="flex flex-wrap gap-2 px-3 pt-2 pb-1">
          {attachedFiles.map((file, i) => (
            <span
              key={`${file.name}-${i}`}
              className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-1 text-xs text-muted-foreground"
            >
              <FileText className="h-3.5 w-3.5 shrink-0" />
              <span className="max-w-[120px] truncate">{file.name}</span>
              <button
                type="button"
                onClick={() => removeAttachedFile(i)}
                className="ml-0.5 rounded hover:bg-muted-foreground/20 p-0.5"
                aria-label="Remove file"
              >
                ×
              </button>
            </span>
          ))}
        </div>
      )}
      <div className="flex items-center gap-1 p-2">
        <Tooltip delayDuration={0}>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-9 w-9 shrink-0 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted"
              aria-label="Add images and files"
              onClick={handleAddFilesClick}
            >
              <Plus className="h-5 w-5" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="top" className="font-medium">
            Add images and files
          </TooltipContent>
        </Tooltip>
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="image/*,.pdf,.doc,.docx"
          className="hidden"
          onChange={handleFileInputChange}
        />
        <Textarea
          ref={composerTextareaRef}
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Message Lyra…"
          className="min-h-[44px] max-h-[200px] min-w-0 flex-1 resize-none border-0 bg-transparent shadow-none focus-visible:ring-0 placeholder:text-muted-foreground py-2.5 overflow-y-auto"
          rows={1}
          style={{ height: `${COMPOSER_MIN_H}px` }}
        />
        <Button
          onClick={handleSend}
          disabled={hasPendingClassification || (!inputValue.trim() && attachedFiles.length === 0)}
          size="icon"
          className="h-9 w-9 shrink-0 rounded-lg bg-primary hover:bg-primary/90"
          aria-label="Send"
        >
          <Send className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );

  const handleTitleBlur = () => {
    setEditingTitle(false);
    if (chat && localTitle.trim() && localTitle !== chat.title) {
      updateChatTitle(chat.id, localTitle.trim());
    }
  };

  if (!activeChatId && chat === null) {
    const isInitialState = !newChatComposerOpen;
    return (
      <DashboardLayout role="clinic">
        <div
          className="flex flex-col items-center justify-center h-[calc(100vh-4rem)] md:h-[calc(100vh-5rem)] -m-4 md:-m-6 lg:-m-8"
          onDragOver={handleChatAreaDragOver}
          onDragLeave={handleChatAreaDragLeave}
          onDrop={handleChatAreaDrop}
        >
          <div className="w-full max-w-3xl px-4 text-center mb-4">
            {isInitialState ? (
              <>
                <div className="rounded-full bg-primary/10 p-4 mb-4 inline-block">
                  <img src="/Lyra-icon.png" alt="Lyra" className="h-10 w-10" />
                </div>
                <h2 className="text-xl font-semibold text-charcoal mb-2">
                  Start a new chat with Lyra
                </h2>
              </>
            ) : (
              <p className="text-xl font-semibold text-charcoal text-center mb-4 font-heading">
                What would you like to review today?
              </p>
            )}
          </div>
          <div className="w-full max-w-3xl px-4">{composer}</div>
        </div>
      </DashboardLayout>
    );
  }

  if (!chat) return null;

  return (
    <DashboardLayout role="clinic">
      {chat.messages.length === 0 ? (
        <div
          className="flex flex-col items-center justify-center h-[calc(100vh-4rem)] md:h-[calc(100vh-5rem)] -m-4 md:-m-6 lg:-m-8"
          onDragOver={handleChatAreaDragOver}
          onDragLeave={handleChatAreaDragLeave}
          onDrop={handleChatAreaDrop}
        >
          <p className="text-xl font-semibold text-charcoal text-center mb-4 font-heading">
            What would you like to review today?
          </p>
          <div className="w-full max-w-3xl px-4">{composer}</div>
        </div>
      ) : (
        <div className="flex flex-col h-[calc(100vh-4rem)] md:h-[calc(100vh-5rem)] -m-4 md:-m-6 lg:-m-8">
          {/* Header: editable title */}
          <div className="shrink-0 border-b border-border bg-card/50 px-4 py-3">
            <div className="max-w-3xl mx-auto">
              {editingTitle ? (
                <input
                  type="text"
                  value={localTitle}
                  onChange={(e) => setLocalTitle(e.target.value)}
                  onBlur={handleTitleBlur}
                  onKeyDown={(e) =>
                    e.key === "Enter" && (e.target as HTMLInputElement).blur()
                  }
                  className="w-full text-lg font-semibold text-charcoal bg-transparent border-b border-primary focus:outline-none focus:border-primary"
                  autoFocus
                />
              ) : (
                <button
                  type="button"
                  onClick={() => setEditingTitle(true)}
                  className="text-left text-lg font-semibold text-charcoal hover:text-primary transition-colors truncate block w-full"
                >
                  {chat.title}
                </button>
              )}
            </div>
          </div>

          {/* Scrollable thread */}
          <div
            ref={scrollContainerRef}
            className="flex-1 overflow-y-auto px-4 pt-6 pb-0 flex flex-col items-center"
            onDragOver={handleChatAreaDragOver}
            onDragLeave={handleChatAreaDragLeave}
            onDrop={handleChatAreaDrop}
          >
            <div className="max-w-3xl mx-auto space-y-6 w-full">
              {chat.messages.map((msg) =>
                msg.role === "user" ? (
                  <div key={msg.id} className="flex flex-col items-end gap-1 group">
                    {editingMessageId === msg.id ? (
                      <div className="max-w-[85%] w-full flex flex-col gap-2">
                        <Textarea
                          value={editingMessageContent}
                          onChange={(e) => setEditingMessageContent(e.target.value)}
                          className="min-h-[60px] resize-none text-sm"
                          autoFocus
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && !e.shiftKey) {
                              e.preventDefault();
                              const trimmed = editingMessageContent.trim();
                              if (trimmed && trimmed !== msg.content) {
                                updateMessage(chat.id, msg.id, trimmed);
                              }
                              setEditingMessageId(null);
                            }
                            if (e.key === "Escape") setEditingMessageId(null);
                          }}
                        />
                        <div className="flex justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 px-2"
                            onClick={() => setEditingMessageId(null)}
                          >
                            <X className="h-3.5 w-3.5 mr-1" /> Cancel
                          </Button>
                          <Button
                            size="sm"
                            className="h-7 px-2"
                            onClick={() => {
                              const trimmed = editingMessageContent.trim();
                              if (trimmed) {
                                setEditingMessageId(null);
                                setTyping(true);
                                editAndResend(chat.id, msg.id, trimmed)
                                  .catch(() => toast.error("Failed to get a response from Lyra."))
                                  .finally(() => setTyping(false));
                              }
                            }}
                          >
                            <Send className="h-3.5 w-3.5 mr-1" /> Send
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="relative max-w-[85%]">
                        <div className="rounded-2xl bg-primary text-primary-foreground px-4 py-3 text-sm shadow-sm">
                          {msg.content}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingMessageId(msg.id);
                            setEditingMessageContent(msg.content);
                          }}
                          className="absolute -left-8 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 transition-opacity p-1 rounded hover:bg-muted"
                          aria-label="Edit message"
                        >
                          <Pencil className="h-3.5 w-3.5 text-muted-foreground" />
                        </button>
                      </div>
                    )}
                    {(messageAttachments[msg.id] ?? []).length > 0 && (
                      <div className="flex flex-wrap gap-1 max-w-[85%] justify-end">
                        {(messageAttachments[msg.id] ?? []).map((a) => (
                          <AttachmentChip key={a.id} attachment={a} />
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <div key={msg.id} className="flex justify-start">
                    <div className="max-w-[85%] w-full space-y-3">
                      <div className="flex items-center gap-2 text-sm text-muted-foreground mb-2">
                        <img
                          src="/Lyra-icon.png"
                          alt=""
                          className="h-4 w-4 shrink-0"
                        />
                        <span>Lyra</span>
                      </div>
                      {msg.structured?.sections ? (
                        <div className="rounded-lg bg-transparent p-4 space-y-4">
                          <LyraContent content={msg.content} />
                          {msg.structured.sections.map((section, i) => (
                              <div key={i}>
                                <h4 className="text-sm font-medium text-charcoal mb-2">
                                  {section.title}
                                </h4>
                                <ul className="space-y-1.5">
                                  {section.items.map((item, j) => (
                                    <li
                                      key={j}
                                      className="flex items-start gap-2 text-sm text-muted-foreground"
                                    >
                                      {section.title
                                        .toLowerCase()
                                        .includes("denial") ||
                                      section.title
                                        .toLowerCase()
                                        .includes("risk") ? (
                                        <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
                                      ) : (
                                        <CheckCircle className="h-4 w-4 shrink-0 text-primary mt-0.5" />
                                      )}
                                      <span className="text-charcoal">
                                        {item}
                                      </span>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            ))}
                        </div>
                      ) : (
                        <div className="rounded-lg bg-transparent p-4">
                          <LyraContent content={msg.content} />
                        </div>
                      )}
                      {msg.structured?.sources &&
                        msg.structured.sources.length > 0 && (
                          <Collapsible defaultOpen={false}>
                            <CollapsibleTrigger className="group flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-charcoal transition-colors">
                              <ChevronRight className="h-4 w-4 transition-transform group-data-[state=open]:rotate-90" />
                              Sources
                            </CollapsibleTrigger>
                            <CollapsibleContent>
                              <div className="mt-2 rounded-lg border border-border bg-muted/20 p-3 space-y-2">
                                {msg.structured.sources.map((src, i) => (
                                  <div key={i} className="flex gap-2 text-sm">
                                    <FileText className="h-4 w-4 shrink-0 text-primary mt-0.5" />
                                    <div>
                                      <p className="font-medium text-charcoal">
                                        {src.title}
                                      </p>
                                      <p className="text-muted-foreground text-xs mt-0.5 line-clamp-2">
                                        {src.snippet}
                                      </p>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </CollapsibleContent>
                          </Collapsible>
                        )}
                    </div>
                  </div>
                )
              )}
              {isTyping && (
                <div className="flex justify-start">
                  <div className="rounded-2xl bg-card px-4 py-3 text-sm text-muted-foreground flex items-center gap-2">
                    <span className="inline-block w-2 h-2 rounded-full bg-primary animate-pulse" />
                    <span className="inline-block w-2 h-2 rounded-full bg-primary animate-pulse delay-100" />
                    <span className="inline-block w-2 h-2 rounded-full bg-primary animate-pulse delay-200" />
                    <span className="ml-1">Lyra is thinking…</span>
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>
          </div>

          {/* Sticky composer */}
          <div className="shrink-0 bg-card/80 px-4 py-4">{composer}</div>
        </div>
      )}
    </DashboardLayout>
  );
};

export default LyraChatPage;
