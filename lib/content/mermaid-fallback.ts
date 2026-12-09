/**
 * Upgraded deterministic Mermaid flowchart parser for SSR byte-1 semantic HTML rendering
 * and graceful fallback if client-side Mermaid fails.
 * Handles chained edges (`A --> B --> C`), quoted labels, edge labels (`-->|"label"|`),
 * decision diamonds (`{...}`), rounded/stadium nodes, and subgraphs.
 */

export interface MermaidLayerNode {
  id: string;
  label: string;
  parentLabel?: string;
}

export interface ParsedMermaidGraph {
  nodes: Map<string, string>;
  edges: Array<{ from: string; to: string; label?: string }>;
  layers: MermaidLayerNode[][];
}

function cleanLabel(raw: string): string {
  return raw
    .replace(/^["']|["']$/g, '')
    .replace(/<br\s*\/?>/gi, ' · ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseMermaidFlowchart(src: string): ParsedMermaidGraph {
  const nodes = new Map<string, string>();
  const edges: Array<{ from: string; to: string; label?: string }> = [];

  const extractNode = (token: string): string => {
    const clean = token.trim();
    if (!clean) return '';
    // Match ID followed by optional Mermaid shape delimiters:
    // ["..."], [...], (["..."]), ([...]), (("...")), ((...)), ("..."), (...), {"..."}, {...}
    const match = clean.match(
      /^([A-Za-z0-9_-]+)\s*(?:\(\["([^"]+)"\]\)|\(\[([^\]]+)\]\)|\(\("([^"]+)"\)\)|\(\(([^)]+)\)\)|\["([^"]+)"\]|\[([^\]]+)\]|\("([^"]+)"\)|\(([^)]+)\)|\{"([^"]+)"\}|\{([^}]+)\})?$/,
    );
    if (!match) {
      const fallbackId = clean.replace(/[^A-Za-z0-9_-]/g, '');
      if (fallbackId && !nodes.has(fallbackId)) nodes.set(fallbackId, clean);
      return fallbackId;
    }
    const id = match[1];
    const label =
      match[2] ??
      match[3] ??
      match[4] ??
      match[5] ??
      match[6] ??
      match[7] ??
      match[8] ??
      match[9] ??
      match[10] ??
      match[11];
    if (label) {
      nodes.set(id, cleanLabel(label));
    } else if (!nodes.has(id)) {
      nodes.set(id, id);
    }
    return id;
  };

  // Edge separator regex matching `-->|"label"|`, `-->|label|`, `-- "label" -->`, `-->`, `-.->`, `==>`
  const edgeSplitRegex =
    /\s*(?:--+>\s*\|([^|]+)\||--\s+"([^"]+)"\s*--+>|--\s+([^-\s>][^->]*?)\s*--+>|-\.->|==>|--+>|---)\s*/g;

  for (const rawLine of src.split('\n')) {
    const line = rawLine.trim().replace(/;+$/, '');
    if (
      !line ||
      /^(?:flowchart|graph|sequenceDiagram|classDiagram|stateDiagram|erDiagram|pie|mindmap)\b/i.test(
        line,
      ) ||
      line.startsWith('%%') ||
      line.startsWith('style ') ||
      line.startsWith('classDef ') ||
      line.startsWith('class ') ||
      line.startsWith('linkStyle ') ||
      line.startsWith('subgraph') ||
      line === 'end'
    ) {
      continue;
    }

    edgeSplitRegex.lastIndex = 0;
    const nodeTokens: string[] = [];
    const edgeLabels: Array<string | undefined> = [];
    let lastIdx = 0;
    let m: RegExpExecArray | null;

    while ((m = edgeSplitRegex.exec(line)) !== null) {
      nodeTokens.push(line.slice(lastIdx, m.index));
      const lbl = m[1] ?? m[2] ?? m[3];
      edgeLabels.push(lbl ? cleanLabel(lbl) : undefined);
      lastIdx = m.index + m[0].length;
    }

    if (nodeTokens.length > 0) {
      nodeTokens.push(line.slice(lastIdx));
      const ids = nodeTokens.map(extractNode);
      for (let i = 0; i < ids.length - 1; i++) {
        if (ids[i] && ids[i + 1]) {
          edges.push({ from: ids[i], to: ids[i + 1], label: edgeLabels[i] });
        }
      }
    } else {
      extractNode(line);
    }
  }

  // Build BFS layers for structured semantic concept map
  const childrenMap = new Map<string, Array<{ to: string; label?: string }>>();
  const incomingCount = new Map<string, number>();

  for (const id of nodes.keys()) {
    incomingCount.set(id, 0);
  }
  for (const e of edges) {
    const list = childrenMap.get(e.from) ?? [];
    list.push({ to: e.to, label: e.label });
    childrenMap.set(e.from, list);
    incomingCount.set(e.to, (incomingCount.get(e.to) ?? 0) + 1);
  }

  const roots = Array.from(nodes.keys()).filter((id) => (incomingCount.get(id) ?? 0) === 0);
  const startNodes = roots.length > 0 ? roots : Array.from(nodes.keys()).slice(0, 1);

  const layers: MermaidLayerNode[][] = [];
  const visited = new Set<string>();
  let queue: Array<{ id: string; parentLabel?: string }> = startNodes.map((id) => ({ id }));

  while (queue.length > 0 && layers.length < 8) {
    const currentLayer: MermaidLayerNode[] = [];
    const nextQueue: Array<{ id: string; parentLabel?: string }> = [];
    for (const item of queue) {
      if (visited.has(item.id)) continue;
      visited.add(item.id);
      const label = nodes.get(item.id) ?? item.id;
      currentLayer.push({ id: item.id, label, parentLabel: item.parentLabel });
      for (const child of childrenMap.get(item.id) ?? []) {
        if (!visited.has(child.to)) {
          nextQueue.push({ id: child.to, parentLabel: child.label ?? label });
        }
      }
    }
    if (currentLayer.length > 0) layers.push(currentLayer);
    queue = nextQueue;
  }

  return { nodes, edges, layers };
}
