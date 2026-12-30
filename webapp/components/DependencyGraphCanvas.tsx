import React, { useMemo, useRef, useState } from "react";
import { Minus, Plus, RotateCcw } from "lucide-react";
import type { DependencyGraph } from "../types/project131";

interface PositionedNode {
  id: string;
  x: number;
  y: number;
  label: string;
  inDegree: number;
  outDegree: number;
  inCycle: boolean;
}

function shortLabel(filePath: string): string {
  const parts = filePath.split("/");
  if (parts.length <= 2) return filePath;
  return `${parts[parts.length - 2]}/${parts[parts.length - 1]}`;
}

export function DependencyGraphCanvas({
  graph,
  inDegree,
  outDegree,
  cyclicNodes,
  selectedNode,
  onSelectNode,
  highlightDirect,
  highlightTransitive,
  highlightTarget,
  hideIsolated = false,
}: {
  graph: DependencyGraph;
  inDegree: Record<string, number>;
  outDegree: Record<string, number>;
  cyclicNodes: Set<string>;
  selectedNode: string | null;
  onSelectNode: (node: string | null) => void;
  highlightDirect?: Set<string>;
  highlightTransitive?: Set<string>;
  highlightTarget?: string | null;
  hideIsolated?: boolean;
}) {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);

  const visibleNodes = useMemo(() => {
    const filtered = hideIsolated
      ? graph.nodes.filter((n) => (inDegree[n] ?? 0) > 0 || (outDegree[n] ?? 0) > 0)
      : graph.nodes;
    return filtered;
  }, [graph.nodes, hideIsolated, inDegree, outDegree]);

  const visibleSet = useMemo(() => new Set(visibleNodes), [visibleNodes]);

  const visibleEdges = useMemo(
    () => graph.edges.filter((e) => visibleSet.has(e.source) && visibleSet.has(e.target)),
    [graph.edges, visibleSet]
  );

  // Deterministic circular/layered layout keeping nodes crisp & readable without overlap.
  const { positions, width, height } = useMemo(() => {
    const count = visibleNodes.length;
    if (count === 0) {
      return { positions: new Map<string, PositionedNode>(), width: 800, height: 420 };
    }

    const nodeW = 196;
    const w = count <= 4 ? 760 : count <= 10 ? 920 : 1120;
    const h = count <= 4 ? 380 : count <= 10 ? 520 : 680;
    const cx = w / 2;
    const cy = h / 2;

    const map = new Map<string, PositionedNode>();

    if (count <= 6) {
      const rx = Math.max(150, w / 2 - nodeW / 2 - 48);
      const ry = Math.max(100, h / 2 - 58);
      visibleNodes.forEach((id, idx) => {
        const angle = (2 * Math.PI * idx) / count - Math.PI / 2;
        map.set(id, {
          id,
          x: cx + Math.cos(angle) * rx,
          y: cy + Math.sin(angle) * ry,
          label: shortLabel(id),
          inDegree: inDegree[id] ?? 0,
          outDegree: outDegree[id] ?? 0,
          inCycle: cyclicNodes.has(id),
        });
      });
    } else {
      const rings = count <= 16 ? 1 : 2;
      const outerCount = rings === 1 ? count : Math.ceil(count * 0.62);
      const rxOuter = w / 2 - nodeW / 2 - 36;
      const ryOuter = h / 2 - 52;
      visibleNodes.forEach((id, idx) => {
        if (idx < outerCount) {
          const angle = (2 * Math.PI * idx) / outerCount - Math.PI / 2;
          map.set(id, {
            id,
            x: cx + Math.cos(angle) * rxOuter,
            y: cy + Math.sin(angle) * ryOuter,
            label: shortLabel(id),
            inDegree: inDegree[id] ?? 0,
            outDegree: outDegree[id] ?? 0,
            inCycle: cyclicNodes.has(id),
          });
        } else {
          const innerCount = count - outerCount;
          const innerIdx = idx - outerCount;
          const angle = (2 * Math.PI * innerIdx) / Math.max(1, innerCount) - Math.PI / 2;
          map.set(id, {
            id,
            x: cx + Math.cos(angle) * rxOuter * 0.52,
            y: cy + Math.sin(angle) * ryOuter * 0.52,
            label: shortLabel(id),
            inDegree: inDegree[id] ?? 0,
            outDegree: outDegree[id] ?? 0,
            inCycle: cyclicNodes.has(id),
          });
        }
      });
    }

    return { positions: map, width: w, height: h };
  }, [visibleNodes, inDegree, outDegree, cyclicNodes]);

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if ((e.target as Element).closest("[data-node]")) return;
    dragRef.current = { startX: e.clientX, startY: e.clientY, origX: pan.x, origY: pan.y };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragRef.current) return;
    setPan({
      x: dragRef.current.origX + (e.clientX - dragRef.current.startX),
      y: dragRef.current.origY + (e.clientY - dragRef.current.startY),
    });
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const activeFocus = highlightTarget ?? selectedNode;

  return (
    <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-600">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span>{visibleNodes.length} nodes shown</span>
          <span aria-hidden="true">·</span>
          <span>{visibleEdges.length} directed edges</span>
          {cyclicNodes.size > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-red-700 font-medium">
                {cyclicNodes.size} in cycle group
              </span>
            </>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.15).toFixed(2))))}
            aria-label="Zoom out"
            className="flex h-8 w-8 items-center justify-center rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <span className="w-12 text-center font-mono tabular-nums text-slate-700">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2.2, Number((z + 0.15).toFixed(2))))}
            aria-label="Zoom in"
            className="flex h-8 w-8 items-center justify-center rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={resetView}
            aria-label="Reset graph view"
            className="flex h-8 items-center gap-1 rounded border border-slate-300 bg-white px-2.5 text-slate-700 hover:bg-slate-100 cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {visibleNodes.length === 0 ? (
        <div className="px-6 py-16 text-center text-sm text-slate-500">
          No dependency nodes match the current filter.
        </div>
      ) : (
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-[420px] sm:h-[520px] w-full cursor-grab active:cursor-grabbing bg-slate-50/40 select-none touch-none"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          role="img"
          aria-label="Directed module dependency graph"
        >
          <defs>
            <marker
              id="p131-arrow-default"
              viewBox="0 0 10 10"
              refX="10"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#94a3b8" />
            </marker>
            <marker
              id="p131-arrow-active"
              viewBox="0 0 10 10"
              refX="10"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#1d4ed8" />
            </marker>
            <marker
              id="p131-arrow-cycle"
              viewBox="0 0 10 10"
              refX="10"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#dc2626" />
            </marker>
          </defs>

          <g transform={`translate(${pan.x} ${pan.y}) scale(${zoom})`}>
            {visibleEdges.map((edge) => {
              const src = positions.get(edge.source);
              const dst = positions.get(edge.target);
              if (!src || !dst) return null;

              const dx = dst.x - src.x;
              const dy = dst.y - src.y;
              const dist = Math.hypot(dx, dy) || 1;
              const ux = dx / dist;
              const uy = dy / dist;
              const padStart = 28;
              const padEnd = 34;

              const x1 = src.x + ux * padStart;
              const y1 = src.y + uy * padStart;
              const x2 = dst.x - ux * padEnd;
              const y2 = dst.y - uy * padEnd;

              const isCycleEdge = src.inCycle && dst.inCycle;
              const isFocused =
                activeFocus !== null &&
                (edge.source === activeFocus || edge.target === activeFocus);
              const stroke = isCycleEdge
                ? "#dc2626"
                : isFocused
                  ? "#1d4ed8"
                  : "#94a3b8";
              const marker = isCycleEdge
                ? "url(#p131-arrow-cycle)"
                : isFocused
                  ? "url(#p131-arrow-active)"
                  : "url(#p131-arrow-default)";
              const opacity =
                activeFocus && !isFocused && !isCycleEdge ? 0.25 : 0.9;

              return (
                <line
                  key={`${edge.source}->${edge.target}`}
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={stroke}
                  strokeWidth={isFocused || isCycleEdge ? 2 : 1.3}
                  strokeOpacity={opacity}
                  markerEnd={marker}
                />
              );
            })}

            {visibleNodes.map((id) => {
              const node = positions.get(id);
              if (!node) return null;
              const isSelected = selectedNode === id || highlightTarget === id;
              const isDirect = highlightDirect?.has(id) ?? false;
              const isTrans = highlightTransitive?.has(id) ?? false;

              let fill = "#ffffff";
              let stroke = "#cbd5e1";
              let textFill = "#0f172a";

              if (isSelected) {
                fill = "#eff6ff";
                stroke = "#1d4ed8";
                textFill = "#1e3a8a";
              } else if (isDirect) {
                fill = "#fef3c7";
                stroke = "#d97706";
                textFill = "#92400e";
              } else if (isTrans) {
                fill = "#fefce8";
                stroke = "#ca8a04";
                textFill = "#854d0e";
              } else if (node.inCycle) {
                fill = "#fef2f2";
                stroke = "#dc2626";
                textFill = "#991b1b";
              }

              const boxW = 180;
              const boxH = 44;

              return (
                <g
                  key={id}
                  data-node="true"
                  transform={`translate(${node.x - boxW / 2} ${node.y - boxH / 2})`}
                  onClick={() => onSelectNode(selectedNode === id ? null : id)}
                  className="cursor-pointer"
                >
                  <title>{`${id} (in: ${node.inDegree}, out: ${node.outDegree})`}</title>
                  <rect
                    width={boxW}
                    height={boxH}
                    rx={6}
                    fill={fill}
                    stroke={stroke}
                    strokeWidth={isSelected ? 2 : 1.2}
                  />
                  <text
                    x={boxW / 2}
                    y={19}
                    textAnchor="middle"
                    fill={textFill}
                    fontSize="11"
                    fontFamily="IBM Plex Mono, monospace"
                    fontWeight={isSelected ? "600" : "500"}
                  >
                    {node.label.length > 24 ? `…${node.label.slice(-23)}` : node.label}
                  </text>
                  <text
                    x={boxW / 2}
                    y={35}
                    textAnchor="middle"
                    fill="#64748b"
                    fontSize="10"
                    fontFamily="IBM Plex Mono, monospace"
                  >
                    in {node.inDegree} · out {node.outDegree}
                    {node.inCycle ? " · cycle" : ""}
                  </text>
                </g>
              );
            })}
          </g>
        </svg>
      )}
    </div>
  );
}
