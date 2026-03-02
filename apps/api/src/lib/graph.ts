import Graph from 'graphology';
import { PrismaClient } from '@prisma/client';
import { logger } from './logger.js';

export const walletGraph = new Graph({ type: 'directed', multi: false });

export async function loadGraphFromDB(prismaClient: PrismaClient): Promise<void> {
  const edges = await prismaClient.walletEdge.findMany();

  for (const edge of edges) {
    if (!walletGraph.hasNode(edge.fromAddress)) {
      walletGraph.addNode(edge.fromAddress);
    }
    if (!walletGraph.hasNode(edge.toAddress)) {
      walletGraph.addNode(edge.toAddress);
    }

    const edgeKey = `${edge.fromAddress}->${edge.toAddress}`;
    if (!walletGraph.hasEdge(edgeKey)) {
      walletGraph.addEdgeWithKey(edgeKey, edge.fromAddress, edge.toAddress, {
        type: edge.relationshipType,
        totalSol: edge.totalSolTransferred,
        transfers: edge.totalTransfers,
      });
    }
  }

  logger.info(
    `Graph loaded: ${walletGraph.order} nodes, ${walletGraph.size} edges`
  );
}

export function addOrUpdateEdge(
  from: string,
  to: string,
  type: string,
  solAmount: number
): void {
  if (!walletGraph.hasNode(from)) walletGraph.addNode(from);
  if (!walletGraph.hasNode(to)) walletGraph.addNode(to);

  const edgeKey = `${from}->${to}`;
  if (!walletGraph.hasEdge(edgeKey)) {
    walletGraph.addEdgeWithKey(edgeKey, from, to, {
      type,
      totalSol: solAmount,
      transfers: 1,
    });
  } else {
    walletGraph.updateEdgeAttribute(edgeKey, 'totalSol', (v: number) => v + solAmount);
    walletGraph.updateEdgeAttribute(edgeKey, 'transfers', (v: number) => v + 1);
  }
}

export function getSubgraph(
  centerAddress: string,
  maxDepth: number = 3
): { nodes: Array<{ id: string; attributes: Record<string, unknown> }>; edges: Array<{ source: string; target: string; attributes: Record<string, unknown> }> } {
  const visited = new Set<string>();
  const resultNodes: Array<{ id: string; attributes: Record<string, unknown> }> = [];
  const resultEdges: Array<{ source: string; target: string; attributes: Record<string, unknown> }> = [];

  if (!walletGraph.hasNode(centerAddress)) {
    return { nodes: [], edges: [] };
  }

  const queue: Array<{ address: string; depth: number }> = [
    { address: centerAddress, depth: 0 },
  ];

  while (queue.length > 0) {
    const { address, depth } = queue.shift()!;
    if (visited.has(address)) continue;
    visited.add(address);

    resultNodes.push({
      id: address,
      attributes: walletGraph.getNodeAttributes(address),
    });

    if (depth >= maxDepth) continue;

    for (const neighbor of walletGraph.neighbors(address)) {
      if (!visited.has(neighbor)) {
        queue.push({ address: neighbor, depth: depth + 1 });
      }
    }
  }

  // Collect edges between visited nodes
  walletGraph.forEachEdge((edge, attrs, source, target) => {
    if (visited.has(source) && visited.has(target)) {
      resultEdges.push({ source, target, attributes: attrs });
    }
  });

  return { nodes: resultNodes, edges: resultEdges };
}
