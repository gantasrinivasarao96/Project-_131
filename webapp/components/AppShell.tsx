import React, { useState } from "react";
import {
  Activity,
  FileCode2,
  GitBranch,
  LayoutDashboard,
  Lock,
  Menu,
  Network,
  Settings,
  ShieldAlert,
  SlidersHorizontal,
  Upload,
  Wrench,
  X,
} from "lucide-react";
import { useAnalysis } from "../context/AnalysisContext";
import type { PageId } from "../types/project131";

interface NavItem {
  id: PageId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const CORE_NAV: NavItem[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "upload", label: "Repository Upload", icon: Upload },
  { id: "metrics", label: "Code Metrics", icon: FileCode2 },
  { id: "graph", label: "Dependency Graph", icon: Network },
  { id: "quality", label: "Static Analysis", icon: SlidersHorizontal },
  { id: "security", label: "Security Analysis", icon: ShieldAlert },
  { id: "risk", label: "Review-Risk Baseline", icon: Activity },
  { id: "impact", label: "Change Impact", icon: GitBranch },
  { id: "refactoring", label: "Refactoring", icon: Wrench },
];

const UPCOMING_M4 = [
  "Historical Defects",
  "Modernization Plan",
  "Reports & History",
];

const PAGE_TITLES: Record<PageId, string> = {
  overview: "Overview",
  upload: "Repository Upload",
  metrics: "Code Metrics",
  graph: "Dependency Graph Explorer",
  quality: "Static Analysis",
  security: "Security Analysis",
  risk: "Review-Risk Assessment",
  impact: "Change-Impact Explorer",
  refactoring: "Refactoring Recommendations",
  settings: "Settings & Diagnostics",
};

export function AppShell({ children }: { children: React.ReactNode }) {
  const { page, setPage, activeAnalysis } = useAnalysis();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navigate = (next: PageId) => {
    setPage(next);
    setMobileOpen(false);
  };

  const navContent = (
    <div className="flex h-full flex-col bg-white border-r border-slate-200">
      <div className="flex h-16 items-center justify-between px-5 border-b border-slate-200">
        <button
          type="button"
          onClick={() => navigate("overview")}
          className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          style={{ fontFamily: "var(--font-display)" }}
        >
          Project 131
        </button>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation menu"
          className="lg:hidden flex h-9 w-9 items-center justify-center rounded-md text-slate-600 hover:bg-slate-100 cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-6" aria-label="Primary navigation">
        <div className="space-y-1">
          {CORE_NAV.map((item) => {
            const Icon = item.icon;
            const active = page === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                className={`flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? "bg-blue-50 text-blue-800 font-semibold"
                    : "text-slate-700 hover:bg-slate-100 hover:text-slate-900 font-medium"
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${active ? "text-blue-700" : "text-slate-500"}`} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>

        <div className="pt-4 border-t border-slate-200 space-y-1">
          <div className="px-3 pb-1 text-xs font-medium text-slate-400">
            Scheduled for M4
          </div>
          {UPCOMING_M4.map((label) => (
            <div
              key={label}
              title="Planned for Milestone M4 — not implemented yet"
              className="flex items-center justify-between gap-2 rounded-md px-3 py-1.5 text-xs text-slate-400 select-none"
            >
              <span className="truncate">{label}</span>
              <Lock className="h-3 w-3 shrink-0 opacity-70" aria-hidden="true" />
            </div>
          ))}
        </div>

        <div className="pt-4 border-t border-slate-200">
          <button
            type="button"
            onClick={() => navigate("settings")}
            className={`flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors whitespace-nowrap cursor-pointer ${
              page === "settings"
                ? "bg-blue-50 text-blue-800 font-semibold"
                : "text-slate-700 hover:bg-slate-100 hover:text-slate-900 font-medium"
            }`}
          >
            <Settings className={`h-4 w-4 shrink-0 ${page === "settings" ? "text-blue-700" : "text-slate-500"}`} />
            <span className="truncate">Settings</span>
          </button>
        </div>
      </nav>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      <aside className="hidden lg:block lg:w-64 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen">
        {navContent}
      </aside>

      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 flex lg:hidden bg-slate-900/40"
          onClick={() => setMobileOpen(false)}
        >
          <div className="w-64 h-full" onClick={(e) => e.stopPropagation()}>
            {navContent}
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 sm:h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden flex h-9 w-9 items-center justify-center rounded-md border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer shrink-0"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-slate-500 whitespace-nowrap shrink-0">
                {activeAnalysis ? activeAnalysis.repository_name : "Workspace"}
              </span>
              <span className="hidden sm:inline text-slate-300" aria-hidden="true">
                /
              </span>
              <span className="font-semibold text-slate-900 truncate">
                {PAGE_TITLES[page]}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigate("upload")}
            className="px-4 py-2 text-xs font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Analyze Repository
          </button>
        </header>

        <main className="flex-1 w-full max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
