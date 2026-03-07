'use client';

import '@xyflow/react/dist/style.css';
import { useCallback, useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  useNodesState,
  useEdgesState,
  type Node,
  type Edge,
  type NodeMouseHandler,
  type EdgeMouseHandler,
  BackgroundVariant,
  Panel,
} from '@xyflow/react';
import { Loader2, X, ExternalLink, RotateCcw } from 'lucide-react';
import { api } from '@/lib/api';
import type { GraphNode } from '@/lib/api';
import { WalletNode, type WalletNodeData } from './wallet-node';
import { WalletTypeBadge } from '@/components/common/wallet-type-badge';
import { ConfidenceBar } from '@/components/common/confidence-bar';
import { formatSol, formatAddress } from '@/lib/utils';

const nodeTypes = { walletNode: WalletNode };

// ── Layout: circular rings ─────────────────────────────────────────────────
function buildLayout(
  nodes: GraphNode[],
  centerAddress: string
): Record<string, { x: number; y: number }> {
  const positions: Record<string, { x: number; y: number }> = {};

  positions[centerAddress] = { x: 400, y: 280 };

  const radii = [180, 340, 500, 660];
  const remaining = nodes.filter((n) => n.id !== centerAddress);
  const ringCounts = [
    Math.min(remaining.length, 6),
    Math.min(Math.max(remaining.length - 6, 0), 10),
    Math.min(Math.max(remaining.length - 16, 0), 14),
    Math.max(remaining.length - 30, 0),
  ];

  let idx = 0;
  for (let ring = 0; ring < radii.length; ring++) {
    const count = ringCounts[ring];
    if (count === 0) continue;
    const r = radii[ring];
    for (let i = 0; i < count; i++) {
      if (idx >= remaining.length) break;
      const angle = (2 * Math.PI * i) / count - Math.PI / 2;
      positions[remaining[idx].id] = {
        x: 400 + r * Math.cos(angle),
        y: 280 + r * Math.sin(angle),
      };
      idx++;
    }
  }

  return positions;
}

function buildNodes(graphNodes: GraphNode[], centerAddress: string): Node[] {
  const positions = buildLayout(graphNodes, centerAddress);
  return graphNodes.map((n) => ({
    id: n.id,
    type: 'walletNode',
    position: positions[n.id] ?? { x: Math.random() * 800, y: Math.random() * 560 },
    data: {
      address: n.id,
      type: n.attributes.type,
      confidenceScore: n.attributes.confidenceScore,
      kolName: n.attributes.kolName,
      solBalance: n.attributes.solBalance,
      isCenter: n.id === centerAddress,
    } satisfies WalletNodeData,
  }));
}

function buildEdges(
  graphEdges: { source: string; target: string; attributes: { type: string; totalSol: number } }[],
  highlightedNodeId: string | null
): Edge[] {
  return graphEdges.map((e, i) => {
    const isFunded = e.attributes.type === 'funded';
    const isHighlighted =
      highlightedNodeId === null ||
      e.source === highlightedNodeId ||
      e.target === highlightedNodeId;

    return {
      id: `e-${i}`,
      source: e.source,
      target: e.target,
      animated: isFunded && isHighlighted,
      style: {
        stroke: isFunded ? '#00ff88' : '#f59e0b',
        strokeWidth: isHighlighted ? 2 : 1,
        strokeDasharray: isFunded ? undefined : '5,4',
        opacity: isHighlighted ? 1 : 0.2,
        transition: 'opacity 0.15s ease, stroke-width 0.15s ease',
      },
      label: isHighlighted
        ? isFunded
          ? `${e.attributes.totalSol.toFixed(2)} SOL`
          : 'bundle'
        : undefined,
      labelStyle: { fill: '#6b7280', fontSize: 9, fontFamily: 'monospace' },
      labelBgStyle: { fill: '#0a0a0a', fillOpacity: 0.8 },
    };
  });
}

// ── Main component ────────────────────────────────────────────────────────
interface WalletGraphProps {
  centerAddress: string;
}

export function WalletGraph({ centerAddress }: WalletGraphProps) {
  const [depth, setDepth] = useState(3);
  const [selectedNode, setSelectedNode] = useState<WalletNodeData | null>(null);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);

  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);

  const { data, isLoading, error } = useQuery({
    queryKey: ['wallet-graph', centerAddress, depth],
    queryFn: () => api.wallets.graph(centerAddress, depth),
    enabled: !!centerAddress,
  });

  // Sync query data → node/edge state (only on fresh data load)
  useEffect(() => {
    if (!data) return;
    setNodes(buildNodes(data.nodes, centerAddress));
    setEdges(buildEdges(data.edges, null));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, centerAddress]);

  // Update edge highlight when hovered node changes
  useEffect(() => {
    if (!data) return;
    setEdges(buildEdges(data.edges, hoveredNodeId));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hoveredNodeId, data]);

  const resetLayout = useCallback(() => {
    if (!data) return;
    setNodes(buildNodes(data.nodes, centerAddress));
    setEdges(buildEdges(data.edges, null));
    setHoveredNodeId(null);
  }, [data, centerAddress, setNodes, setEdges]);

  const onNodeClick: NodeMouseHandler = useCallback((_event, node) => {
    setSelectedNode(node.data as unknown as WalletNodeData);
  }, []);

  const onNodeMouseEnter: NodeMouseHandler = useCallback((_event, node) => {
    setHoveredNodeId(node.id);
  }, []);

  const onNodeMouseLeave: NodeMouseHandler = useCallback(() => {
    setHoveredNodeId(null);
  }, []);

  const onEdgeMouseEnter: EdgeMouseHandler = useCallback((_event, edge) => {
    setHoveredNodeId(edge.source);
  }, []);

  const onEdgeMouseLeave: EdgeMouseHandler = useCallback(() => {
    setHoveredNodeId(null);
  }, []);

  if (isLoading) {
    return (
      <div className="h-[560px] flex items-center justify-center">
        <Loader2 className="w-6 h-6 text-accent animate-spin" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="h-[560px] flex items-center justify-center text-muted text-sm">
        {error ? `Failed to load graph: ${(error as Error).message}` : 'No graph data'}
      </div>
    );
  }

  if (data.nodes.length === 0) {
    return (
      <div className="h-[560px] flex items-center justify-center text-muted text-sm">
        No wallet relationships found yet. Relationships are built as transactions are detected.
      </div>
    );
  }

  return (
    <div className="relative">
      {/* Depth + stats toolbar */}
      <div className="flex items-center gap-3 mb-3 px-1">
        <span className="text-xs text-muted">Depth</span>
        {[1, 2, 3, 4, 5].map((d) => (
          <button
            key={d}
            onClick={() => setDepth(d)}
            className={`w-7 h-7 rounded-md text-xs font-mono font-semibold transition-all ${
              depth === d
                ? 'bg-accent/20 text-accent border border-accent/30'
                : 'bg-card text-muted border border-border hover:text-[#e5e5e5]'
            }`}
          >
            {d}
          </button>
        ))}
        <span className="text-xs text-muted ml-2">
          {data.nodes.length} nodes · {data.edges.length} edges
        </span>

        {/* Legend */}
        <div className="ml-auto flex items-center gap-3">
          <span className="flex items-center gap-1.5 text-[10px] text-muted">
            <span className="w-6 h-px bg-[#00ff88] inline-block" />funded
          </span>
          <span className="flex items-center gap-1.5 text-[10px] text-muted">
            <span className="w-6 h-px border-t border-dashed border-[#f59e0b] inline-block" />bundle
          </span>
        </div>
      </div>

      {/* Graph + detail panel */}
      <div className="flex gap-3">
        {/* ReactFlow canvas */}
        <div
          className="flex-1 rounded-xl overflow-hidden border border-border"
          style={{ height: 560 }}
        >
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onNodeClick={onNodeClick}
            onNodeMouseEnter={onNodeMouseEnter}
            onNodeMouseLeave={onNodeMouseLeave}
            onEdgeMouseEnter={onEdgeMouseEnter}
            onEdgeMouseLeave={onEdgeMouseLeave}
            nodesDraggable
            panOnDrag
            zoomOnScroll
            zoomOnPinch
            fitView
            fitViewOptions={{ padding: 0.3 }}
            minZoom={0.15}
            maxZoom={4}
            style={{ background: '#0a0a0a' }}
            deleteKeyCode={null}
          >
            <Background
              variant={BackgroundVariant.Dots}
              gap={24}
              size={1}
              color="#1f1f1f"
            />
            <Controls
              style={{
                background: '#141414',
                border: '1px solid #1f1f1f',
                borderRadius: 8,
              }}
            />
            <MiniMap
              style={{ background: '#111111', border: '1px solid #1f1f1f' }}
              nodeColor={(node) => {
                const d = node.data as unknown as WalletNodeData;
                const colors: Record<string, string> = {
                  MAIN: '#3b82f6',
                  SIDE: '#00ff88',
                  FRESH: '#f59e0b',
                  UNKNOWN: '#374151',
                };
                return colors[d.type] ?? '#374151';
              }}
              maskColor="rgba(0,0,0,0.6)"
            />

            {/* Reset layout button inside the canvas */}
            <Panel position="top-right">
              <button
                onClick={resetLayout}
                title="Reset layout"
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs text-muted bg-[#141414] border border-[#1f1f1f] hover:text-[#e5e5e5] hover:border-accent/30 transition-all"
              >
                <RotateCcw className="w-3 h-3" />
                Reset
              </button>
            </Panel>
          </ReactFlow>
        </div>

        {/* Detail panel */}
        {selectedNode && (
          <div className="w-56 flex-shrink-0 bg-card border border-border rounded-xl p-4 space-y-3 self-start">
            <div className="flex items-center justify-between">
              <WalletTypeBadge type={selectedNode.type} size="sm" />
              <button
                onClick={() => setSelectedNode(null)}
                className="text-muted hover:text-[#e5e5e5] transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div>
              <p className="text-[10px] text-muted mb-1">Address</p>
              <p className="text-xs font-mono text-[#e5e5e5] break-all">{formatAddress(selectedNode.address, 6)}</p>
            </div>

            {selectedNode.kolName && (
              <div>
                <p className="text-[10px] text-muted mb-1">KOL</p>
                <p className="text-xs text-[#e5e5e5] font-medium">{selectedNode.kolName}</p>
              </div>
            )}

            <div>
              <p className="text-[10px] text-muted mb-1.5">Confidence</p>
              <ConfidenceBar score={selectedNode.confidenceScore} size="md" />
            </div>

            <div>
              <p className="text-[10px] text-muted mb-1">SOL Balance</p>
              <p className="text-xs font-mono text-[#e5e5e5]">{formatSol(selectedNode.solBalance)}</p>
            </div>

            <a
              href={`https://solscan.io/account/${selectedNode.address}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1.5 text-xs text-accent hover:text-accent-dim transition-colors"
            >
              <ExternalLink className="w-3 h-3" />
              View on Solscan
            </a>
          </div>
        )}
      </div>
    </div>
  );
}
