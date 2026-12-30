import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import {
  analyzeSample,
  analyzeZip,
  deleteAnalysis,
  fetchAnalysis,
  fetchHealth,
  listAnalyses,
  type PreparedZipUpload,
} from "../services/api";
import type { AnalysisRecord, AnalysisSummary, HealthStatus, PageId } from "../types/project131";

interface AnalysisContextValue {
  page: PageId;
  setPage: (page: PageId) => void;
  health: HealthStatus | null;
  healthLoading: boolean;
  healthError: string | null;
  recentAnalyses: AnalysisSummary[];
  recentTotal: number;
  activeAnalysis: AnalysisRecord | null;
  analysisLoading: boolean;
  analysisError: string | null;
  refreshHealth: () => Promise<void>;
  refreshRecent: () => Promise<{ items: AnalysisSummary[]; total: number } | null>;
  loadAnalysis: (id: string) => Promise<void>;
  runSampleAnalysis: (changedModule?: string) => Promise<AnalysisRecord>;
  uploadZipAnalysis: (file: File | PreparedZipUpload, changedModule?: string) => Promise<AnalysisRecord>;
  removeAnalysis: (id: string) => Promise<void>;
  clearError: () => void;
}

const AnalysisContext = createContext<AnalysisContextValue | null>(null);

const VALID_PAGES = new Set<PageId>([
  "overview",
  "upload",
  "metrics",
  "graph",
  "quality",
  "security",
  "risk",
  "impact",
  "refactoring",
  "settings",
]);

function readInitialPage(): PageId {
  const hash = window.location.hash.replace(/^#\/?/, "").trim() as PageId;
  return VALID_PAGES.has(hash) ? hash : "overview";
}

export function AnalysisProvider({ children }: { children: React.ReactNode }) {
  const [page, setPageState] = useState<PageId>(() => readInitialPage());
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [healthLoading, setHealthLoading] = useState(true);
  const [healthError, setHealthError] = useState<string | null>(null);
  const [recentAnalyses, setRecentAnalyses] = useState<AnalysisSummary[]>([]);
  const [recentTotal, setRecentTotal] = useState(0);
  const [activeAnalysis, setActiveAnalysis] = useState<AnalysisRecord | null>(null);
  const [analysisLoading, setAnalysisLoading] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);

  const setPage = useCallback((next: PageId) => {
    setPageState(next);
    window.history.replaceState(null, "", `#/${next}`);
  }, []);

  useEffect(() => {
    const onHash = () => setPageState(readInitialPage());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const refreshHealth = useCallback(async () => {
    setHealthLoading(true);
    setHealthError(null);
    try {
      const data = await fetchHealth();
      setHealth(data);
    } catch (err) {
      setHealth(null);
      setHealthError(err instanceof Error ? err.message : "Failed to reach backend health endpoint.");
    } finally {
      setHealthLoading(false);
    }
  }, []);

  const refreshRecent = useCallback(async () => {
    try {
      const list = await listAnalyses(15, 0);
      setRecentAnalyses(list.items);
      setRecentTotal(list.total);
      return list;
    } catch {
      return null;
    }
  }, []);

  const loadAnalysis = useCallback(async (id: string) => {
    setAnalysisLoading(true);
    setAnalysisError(null);
    try {
      const rec = await fetchAnalysis(id);
      setActiveAnalysis(rec);
    } catch (err) {
      setAnalysisError(err instanceof Error ? err.message : "Could not load analysis record.");
    } finally {
      setAnalysisLoading(false);
    }
  }, []);

  const runSampleAnalysis = useCallback(
    async (changedModule?: string) => {
      setAnalysisLoading(true);
      setAnalysisError(null);
      try {
        const rec = await analyzeSample(changedModule);
        setActiveAnalysis(rec);
        await refreshRecent();
        return rec;
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Sample analysis failed.";
        setAnalysisError(msg);
        throw err;
      } finally {
        setAnalysisLoading(false);
      }
    },
    [refreshRecent]
  );

  const uploadZipAnalysis = useCallback(
    async (file: File | PreparedZipUpload, changedModule?: string) => {
      setAnalysisLoading(true);
      setAnalysisError(null);
      try {
        const rec = await analyzeZip(file, changedModule);
        setActiveAnalysis(rec);
        await refreshRecent();
        return rec;
      } catch (err) {
        const msg = err instanceof Error ? err.message : "ZIP analysis failed.";
        setAnalysisError(msg);
        throw err;
      } finally {
        setAnalysisLoading(false);
      }
    },
    [refreshRecent]
  );

  const removeAnalysis = useCallback(
    async (id: string) => {
      await deleteAnalysis(id);
      setRecentAnalyses((prev) => prev.filter((item) => item.id !== id));
      setRecentTotal((prev) => Math.max(0, prev - 1));
      setActiveAnalysis((prev) => (prev?.id === id ? null : prev));
    },
    []
  );

  useEffect(() => {
    void refreshHealth();
    void (async () => {
      const list = await refreshRecent();
      if (list && list.items.length > 0) {
        await loadAnalysis(list.items[0].id);
      }
    })();
  }, [refreshHealth, refreshRecent, loadAnalysis]);

  return (
    <AnalysisContext.Provider
      value={{
        page,
        setPage,
        health,
        healthLoading,
        healthError,
        recentAnalyses,
        recentTotal,
        activeAnalysis,
        analysisLoading,
        analysisError,
        refreshHealth,
        refreshRecent,
        loadAnalysis,
        runSampleAnalysis,
        uploadZipAnalysis,
        removeAnalysis,
        clearError: () => setAnalysisError(null),
      }}
    >
      {children}
    </AnalysisContext.Provider>
  );
}

export function useAnalysis(): AnalysisContextValue {
  const ctx = useContext(AnalysisContext);
  if (!ctx) {
    throw new Error("useAnalysis must be used within AnalysisProvider");
  }
  return ctx;
}
