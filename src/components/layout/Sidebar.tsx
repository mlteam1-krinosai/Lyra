import React from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { cn } from "@/lib/utils";
import {
  Menu,
  LayoutDashboard,
  Users,
  CreditCard,
  DollarSign,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Plug,
  Settings,
  MessageSquarePlus,
  MoreHorizontal,
  Pencil,
  Pin,
  PinOff,
  Trash2,
  FolderOpen,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { BookOpen } from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { useIsMobile } from "@/hooks/use-mobile";
import { useChat } from "@/contexts/ChatContext";
import { useAuth } from "@/contexts/AuthContext";
import { ScrollArea } from "@/components/ui/scroll-area";

interface NavItem {
  label: string;
  href: string;
  icon: React.ReactNode;
  primary?: boolean;
}

interface SidebarProps {
  role: "clinic" | "admin";
  collapsed?: boolean;
  onToggleCollapsed?: () => void;
}

const adminNavItems: NavItem[] = [
  {
    label: "Overview",
    href: "/admin/overview",
    icon: <LayoutDashboard className="h-5 w-5" />,
  },
  {
    label: "Clients",
    href: "/admin/clients",
    icon: <Users className="h-5 w-5" />,
  },
  {
    label: "Plans & Pricing",
    href: "/admin/pricing",
    icon: <DollarSign className="h-5 w-5" />,
  },
  {
    label: "Payments",
    href: "/admin/payments",
    icon: <CreditCard className="h-5 w-5" />,
  },
  {
    label: "Integrations",
    href: "/admin/integrations",
    icon: <Plug className="h-5 w-5" />,
  },
  {
    label: "Global Knowledge",
    href: "/admin/global-knowledge",
    icon: <BookOpen className="h-5 w-5" />,
  },
];

/** Clinic sidebar: New chat button + recent chats list (from ChatContext). */
function ClinicNavContent({
  collapsed,
  onItemClick,
}: {
  collapsed?: boolean;
  onItemClick?: () => void;
}) {
  const navigate = useNavigate();
  const {
    chats,
    activeChatId,
    setActiveChatId,
    openNewChatComposer,
    formatLastUpdated,
    updateChatTitle,
    togglePin,
    deleteChat,
  } = useChat();

  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [deleteChatId, setDeleteChatId] = React.useState<string | null>(null);
  const [renamingChatId, setRenamingChatId] = React.useState<string | null>(
    null
  );
  const [renamingValue, setRenamingValue] = React.useState("");
  const [renamingOriginalValue, setRenamingOriginalValue] = React.useState("");
  const renameInputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (renamingChatId) {
      renameInputRef.current?.focus();
      renameInputRef.current?.select();
    }
  }, [renamingChatId]);

  const sortedChats = [...chats].sort((a, b) => {
    const aPinned = a.pinned ?? false;
    const bPinned = b.pinned ?? false;
    if (aPinned !== bPinned) return aPinned ? -1 : 1;
    return (
      new Date(b.lastUpdated).getTime() - new Date(a.lastUpdated).getTime()
    );
  });

  const handleNewChat = () => {
    openNewChatComposer();
    navigate("/chat");
    onItemClick?.();
  };

  const startRename = (chat: { id: string; title: string }) => {
    setRenamingChatId(chat.id);
    setRenamingValue(chat.title);
    setRenamingOriginalValue(chat.title);
  };

  const commitRename = () => {
    if (renamingChatId && renamingValue.trim()) {
      updateChatTitle(renamingChatId, renamingValue.trim());
    }
    setRenamingChatId(null);
    setRenamingValue("");
    setRenamingOriginalValue("");
  };

  const cancelRename = () => {
    setRenamingChatId(null);
    setRenamingValue("");
    setRenamingOriginalValue("");
  };

  const handleRenameBlur = () => {
    const trimmed = renamingValue.trim();
    if (trimmed && trimmed !== renamingOriginalValue) {
      commitRename();
    } else {
      cancelRename();
    }
  };

  const openDelete = (chatId: string) => {
    setDeleteChatId(chatId);
    setDeleteOpen(true);
  };

  const confirmDelete = () => {
    if (deleteChatId) {
      deleteChat(deleteChatId);
    }
    setDeleteOpen(false);
    setDeleteChatId(null);
  };

  if (collapsed) {
    return (
      <Tooltip delayDuration={0}>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="w-full text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
            onClick={handleNewChat}
          >
            <MessageSquarePlus className="h-5 w-5" />
          </Button>
        </TooltipTrigger>
        <TooltipContent side="right" sideOffset={12} className="font-medium">
          New chat
        </TooltipContent>
      </Tooltip>
    );
  }

  return (
    <>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-1 w-full">
        <Button
          variant="ghost"
          className="w-full min-w-0 shrink-0 justify-start gap-2 text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
          onClick={handleNewChat}
        >
          <MessageSquarePlus className="h-5 w-5 shrink-0" />
          <span className="font-medium">New chat</span>
        </Button>
        <ScrollArea className="min-h-0 flex-1 basis-0 w-full">
          <div className="space-y-0.5 px-1">
            {sortedChats.map((chat) => {
              const isActive = activeChatId === chat.id;
              const pinned = chat.pinned ?? false;
              return (
                <div
                  key={chat.id}
                  className={cn(
                    "group relative flex items-center rounded-lg transition-colors",
                    isActive && renamingChatId !== chat.id
                      ? "bg-primary text-primary-foreground"
                      : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                  )}
                >
                  {renamingChatId === chat.id ? (
                    <div
                      className="flex flex-1 min-w-0 items-center rounded-lg px-2 py-1.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Input
                        ref={renameInputRef}
                        value={renamingValue}
                        onChange={(e) => setRenamingValue(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            if (renamingValue.trim()) commitRename();
                            else cancelRename();
                          }
                          if (e.key === "Escape") cancelRename();
                        }}
                        onBlur={handleRenameBlur}
                        className="h-8 flex-1 min-w-0 text-sm bg-background text-foreground border-sidebar-border"
                        placeholder="Chat name"
                      />
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveChatId(chat.id);
                          navigate("/chat");
                          onItemClick?.();
                        }}
                        className="flex-1 min-w-0 rounded-lg px-3 py-2.5 pr-9 text-left text-sm transition-colors"
                      >
                        <div
                          className="truncate font-medium"
                          title={chat.title}
                        >
                          {chat.title}
                        </div>
                        <div
                          className={cn(
                            "truncate text-xs mt-0.5",
                            isActive
                              ? "text-primary-foreground/80"
                              : "text-sidebar-foreground/70"
                          )}
                        >
                          {formatLastUpdated(chat.lastUpdated)}
                        </div>
                      </button>
                      <div className="absolute right-1 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              className={cn(
                                "h-7 w-7 rounded-md",
                                isActive
                                  ? "text-primary-foreground hover:bg-primary-foreground/25"
                                  : "text-sidebar-foreground hover:bg-sidebar-accent"
                              )}
                              onClick={(e) => e.stopPropagation()}
                              aria-label="Chat options"
                            >
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent
                            align="end"
                            side="right"
                            className="w-48"
                          >
                            <DropdownMenuItem onClick={() => startRename(chat)}>
                              <Pencil className="mr-2 h-4 w-4" />
                              Rename
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => togglePin(chat.id)}
                            >
                              {pinned ? (
                                <>
                                  <PinOff className="mr-2 h-4 w-4" />
                                  Unpin
                                </>
                              ) : (
                                <>
                                  <Pin className="mr-2 h-4 w-4" />
                                  Pin
                                </>
                              )}
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => openDelete(chat.id)}
                              className="text-destructive hover:bg-destructive/10 focus:bg-destructive/10 focus:text-destructive"
                            >
                              <Trash2 className="mr-2 h-4 w-4" />
                              Delete
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </ScrollArea>
      </div>

      <AlertDialog
        open={deleteOpen}
        onOpenChange={(open) => {
          setDeleteOpen(open);
          if (!open) setDeleteChatId(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete chat?</AlertDialogTitle>
            <AlertDialogDescription>
              This chat will be permanently removed. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function getInitials(firstName: string, lastName: string): string {
  const first = firstName.trim().charAt(0).toUpperCase();
  const last = lastName.trim().charAt(0).toUpperCase();
  return first && last ? `${first}${last}` : first || last || "?";
}

const UserSettingsLink = ({
  to,
  onClick,
  user,
}: {
  to: string;
  onClick?: () => void;
  user: {
    firstName: string;
    lastName: string;
    email: string;
    imageUrl: string | null;
    displayName?: string;
  };
}) => {
  const fullName = `${user.firstName} ${user.lastName}`;
  const initials = getInitials(user.firstName, user.lastName);

  return (
    <Link
      to={to}
      onClick={onClick}
      className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sidebar-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:ring-offset-2 focus-visible:ring-offset-sidebar"
      aria-label={`Go to settings for ${fullName}`}
    >
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-sidebar-accent text-sm font-semibold text-sidebar-accent-foreground">
        {user.imageUrl ? (
          <img
            src={user.imageUrl}
            alt=""
            className="h-full w-full rounded-full object-cover"
          />
        ) : (
          initials
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium">{fullName}</div>
        <div className="truncate text-xs text-sidebar-foreground/80">
          {user.email}
        </div>
      </div>
    </Link>
  );
};

const SiteLogo = ({ to }: { to: string }) => (
  <Link
    to={to}
    className="inline-flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:ring-offset-2 rounded-md py-1"
  >
    <img
      src="/TrueNorth-logo.png"
      alt="True North"
      className="h-20 w-auto max-w-[280px] object-contain"
    />
  </Link>
);

const NavItemLink = ({
  item,
  onClick,
  collapsed,
}: {
  item: NavItem;
  onClick?: () => void;
  collapsed?: boolean;
}) => {
  const location = useLocation();
  const isActive = location.pathname === item.href;

  const link = (
    <Link
      to={item.href}
      onClick={onClick}
      className={cn(
        "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all duration-200",
        collapsed &&
          "justify-center px-2 [&_svg]:!h-5 [&_svg]:!w-5 [&_svg]:!shrink-0",
        isActive
          ? "bg-primary text-primary-foreground"
          : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
      )}
    >
      {item.icon}
      {!collapsed && <span>{item.label}</span>}
    </Link>
  );

  if (collapsed) {
    return (
      <Tooltip delayDuration={0}>
        <TooltipTrigger asChild>{link}</TooltipTrigger>
        <TooltipContent side="right" sideOffset={12} className="font-medium">
          {item.label}
        </TooltipContent>
      </Tooltip>
    );
  }

  return link;
};

export const Sidebar: React.FC<SidebarProps> = ({
  role,
  collapsed = false,
  onToggleCollapsed,
}) => {
  const isMobile = useIsMobile();
  const [open, setOpen] = React.useState(false);
  const navigate = React.useMemo(() => undefined, []); // removed unused
  const { signOut, displayUser, loading } = useAuth();
  const navItems = adminNavItems;
  const sidebarUser = displayUser ?? {
    firstName: "?",
    lastName: "",
    email: loading ? "Loading..." : "",
    imageUrl: null,
  };
  const showDesktopToggle = !isMobile && onToggleCollapsed;
  const logoTo = role === "clinic" ? "/chat" : "/admin/overview";

  const SidebarContent = ({
    collapsed: isCollapsed = false,
    hideLogout = false,
  }: {
    collapsed?: boolean;
    hideLogout?: boolean;
  }) => (
    <div className="flex h-full min-h-0 flex-col bg-sidebar">
      <div
        className={cn(
          "relative flex shrink-0 items-center justify-center border-b border-sidebar-border",
          isCollapsed ? "h-20 px-4 py-4 group" : "h-28 px-4"
        )}
      >
        {isCollapsed ? (
          <Link
            to={logoTo}
            className={cn(
              "flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:ring-offset-2 rounded-md py-1 transition-opacity duration-200",
              "group-hover:opacity-0"
            )}
            title="True North"
          >
            <img
              src="/TrueNorth-icon.svg"
              alt="True North"
              className="h-14 w-14 object-contain"
            />
          </Link>
        ) : (
          <SiteLogo to={logoTo} />
        )}
        {showDesktopToggle &&
          (isCollapsed ? (
            <Tooltip delayDuration={0}>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="absolute left-1/2 top-1/2 h-10 w-10 -translate-x-1/2 -translate-y-1/2 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-opacity duration-200"
                  onClick={onToggleCollapsed}
                >
                  <PanelLeftOpen className="h-5 w-5" />
                </Button>
              </TooltipTrigger>
              <TooltipContent
                side="right"
                sideOffset={12}
                className="font-medium"
              >
                Open sidebar
              </TooltipContent>
            </Tooltip>
          ) : (
            <Button
              variant="ghost"
              size="icon"
              className="absolute right-2 top-1/2 h-8 w-8 -translate-y-1/2 text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
              onClick={onToggleCollapsed}
              title="Close sidebar"
            >
              <PanelLeftClose className="h-4 w-4" />
            </Button>
          ))}
      </div>

      <nav
        className={cn(
          "flex min-h-0 flex-1 flex-col overflow-hidden space-y-1",
          isCollapsed ? "px-4 py-4" : "p-4",
          "min-w-0 w-full"
        )}
      >
        {role === "clinic" ? (
          <>
            <div className="shrink-0 mb-1">
              <NavItemLink
                item={{
                  label: "Plans",
                  href: "/plans",
                  icon: <FolderOpen className="h-5 w-5" />,
                }}
                onClick={() => setOpen(false)}
                collapsed={isCollapsed}
              />
            </div>
            <ClinicNavContent
              collapsed={isCollapsed}
              onItemClick={() => setOpen(false)}
            />
          </>
        ) : (
          navItems.map((item) => (
            <NavItemLink
              key={item.href}
              item={item}
              onClick={() => setOpen(false)}
              collapsed={isCollapsed}
            />
          ))
        )}
      </nav>

      {!isCollapsed && (
        <div className="border-t border-sidebar-border p-4">
          <UserSettingsLink
            to={role === "clinic" ? "/settings" : "/admin/settings"}
            onClick={() => setOpen(false)}
            user={sidebarUser}
          />
        </div>
      )}

      {!hideLogout && (
        <div
          className={cn(
            "shrink-0 border-t border-sidebar-border",
            isCollapsed ? "space-y-1 px-4 py-4" : "p-4"
          )}
        >
          {!isCollapsed && (
            <button
              type="button"
              onClick={async () => {
                await signOut();
                window.location.href = "/login";
              }}
              className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-all duration-200"
            >
              <LogOut className="h-5 w-5" />
              Logout
            </button>
          )}
          {isCollapsed && (
            <>
              <Tooltip delayDuration={0}>
                <TooltipTrigger asChild>
                  <Link
                    to={role === "clinic" ? "/settings" : "/admin/settings"}
                    className="flex items-center justify-center rounded-lg px-2 py-2.5 text-sm font-medium text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-all duration-200"
                  >
                    <Settings className="h-5 w-5 shrink-0" />
                  </Link>
                </TooltipTrigger>
                <TooltipContent
                  side="right"
                  sideOffset={12}
                  className="font-medium"
                >
                  Settings
                </TooltipContent>
              </Tooltip>
              <Tooltip delayDuration={0}>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={async () => {
                      await signOut();
                      window.location.href = "/login";
                    }}
                    className="flex w-full items-center justify-center rounded-lg px-2 py-2.5 text-sm font-medium text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-all duration-200"
                  >
                    <LogOut className="h-5 w-5 shrink-0" />
                  </button>
                </TooltipTrigger>
                <TooltipContent
                  side="right"
                  sideOffset={12}
                  className="font-medium"
                >
                  Logout
                </TooltipContent>
              </Tooltip>
            </>
          )}
        </div>
      )}
    </div>
  );

  if (isMobile) {
    return (
      <>
        <div className="fixed top-0 left-0 right-0 z-50 flex h-16 items-center justify-between border-b border-sidebar-border bg-sidebar px-4">
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="text-sidebar-foreground"
              >
                <Menu className="h-6 w-6" />
              </Button>
            </SheetTrigger>
            <SheetContent
              side="left"
              className="flex h-dvh max-h-dvh w-72 flex-col overflow-hidden p-0 bg-sidebar border-sidebar-border"
            >
              <SidebarContent collapsed={false} hideLogout={true} />
            </SheetContent>
          </Sheet>
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
            <SiteLogo to={logoTo} />
          </div>
          <div className="w-10 shrink-0" aria-hidden />
        </div>
        <div className="h-16" /> {/* Spacer for fixed header */}
      </>
    );
  }

  return (
    <aside
      className={cn(
        "fixed left-0 top-0 z-40 h-screen border-r border-sidebar-border transition-[width] duration-300",
        collapsed ? "w-[72px]" : "w-72"
      )}
    >
      <SidebarContent collapsed={collapsed} />
    </aside>
  );
};

export default Sidebar;
