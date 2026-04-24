import React, { useState } from "react";
import { Sidebar } from "./Sidebar";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";

const SIDEBAR_COLLAPSED_KEY = "truenorth-sidebar-collapsed";

function getInitialSidebarCollapsed(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "true";
  } catch {
    return false;
  }
}

interface DashboardLayoutProps {
  children: React.ReactNode;
  role: "clinic" | "admin";
}

export const DashboardLayout: React.FC<DashboardLayoutProps> = ({
  children,
  role,
}) => {
  const isMobile = useIsMobile();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(getInitialSidebarCollapsed);

  const handleToggleCollapsed = () => {
    setSidebarCollapsed((s) => {
      const next = !s;
      try {
        localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  };

  return (
    <div className="min-h-screen bg-background">
      <Sidebar
        role={role}
        collapsed={sidebarCollapsed}
        onToggleCollapsed={handleToggleCollapsed}
      />
      <main
        className={cn(
          "min-h-screen transition-all duration-300",
          isMobile ? "pl-0" : sidebarCollapsed ? "pl-[72px]" : "pl-72"
        )}
      >
        <div className="p-4 md:p-6 lg:p-8">{children}</div>
      </main>
    </div>
  );
};

export default DashboardLayout;
