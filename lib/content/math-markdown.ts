import katex from 'katex';
import 'katex/contrib/mhchem';

export const KATEX_STEM_MACROS: Record<string, string> = {
  '\\R': '\\mathbb{R}',
  '\\N': '\\mathbb{N}',
  '\\Z': '\\mathbb{Z}',
  '\\Q': '\\mathbb{Q}',
  '\\C': '\\mathbb{C}',
  '\\degree': '^\\circ',
  '\\degC': '^\\circ\\text{C}',
  '\\ohm': '\\Omega',
  '\\micro': '\\mu',
  '\\angstrom': '\\text{\\AA}',
  '\\abs': '\\left|#1\\right|',
  '\\norm': '\\left\\|#1\\right\\|',
  '\\vect': '\\vec{#1}',
};

export interface KatexRenderOptions {
  output?: 'htmlAndMathml' | 'html';
}

/**
 * Renders a LaTeX or mhchem (`\ce{...}`) expression to deterministic KaTeX HTML.
 * Defaults to `htmlAndMathml` for callers requiring MathML, and supports `html` mode
 * to keep math-heavy SSR pages well under Googlebot's 2 MB HTML crawl budget.
 */
export function renderKatexToHtml(
  latex: string,
  displayMode = false,
  options?: KatexRenderOptions,
): string {
  const cleaned = latex.trim();
  if (!cleaned) return '';
  try {
    return katex.renderToString(cleaned, {
      displayMode,
      throwOnError: false,
      strict: 'ignore',
      trust: false,
      output: options?.output ?? 'htmlAndMathml',
      macros: KATEX_STEM_MACROS,
      maxExpand: 1000,
    });
  } catch {
    return cleaned
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }
}

export type InlineAstNode =
  | { type: 'text'; value: string }
  | { type: 'lineBreak' }
  | { type: 'inlineMath'; latex: string }
  | { type: 'displayMath'; latex: string }
  | { type: 'code'; value: string }
  | { type: 'strong'; children: InlineAstNode[] }
  | { type: 'em'; children: InlineAstNode[] }
  | { type: 'del'; children: InlineAstNode[] };

export type RichBlockNode =
  | { type: 'paragraph'; children: InlineAstNode[] }
  | { type: 'displayMath'; latex: string };

interface ExtractedToken {
  kind: 'displayMath' | 'inlineMath' | 'code';
  value: string;
}

const SENTINEL_OPEN = '\uE000';
const SENTINEL_CLOSE = '\uE001';
const SENTINEL_REGEX = /\uE000(DM|IM|CD)(\d+)\uE001/g;
const DISPLAY_SENTINEL_LINE_REGEX = /\uE000DM(\d+)\uE001/;

function makeSentinel(kind: ExtractedToken['kind'], idx: number): string {
  const prefix = kind === 'displayMath' ? 'DM' : kind === 'inlineMath' ? 'IM' : 'CD';
  return `${SENTINEL_OPEN}${prefix}${idx}${SENTINEL_CLOSE}`;
}

/**
 * Phase 1: Tokenize Display Math (`$$...$$`), Inline Math (`$...$`), and inline code (`` `...` ``)
 * BEFORE any Markdown parsing runs, replacing them with private-use sentinels.
 * This prevents Markdown `*`, `_`, and `~` rules from corrupting math subscripts, exponents, or products.
 */
export function extractProtectedTokens(input: string): {
  masked: string;
  tokens: ExtractedToken[];
} {
  const tokens: ExtractedToken[] = [];
  const normalized = input.replace(/\r\n?/g, '\n');
  let out = '';
  let i = 0;
  const len = normalized.length;

  while (i < len) {
    const ch = normalized[i];

    // Escaped dollar sign `\$` -> literal `$` (preserve outside math)
    if (ch === '\\' && i + 1 < len && normalized[i + 1] === '$') {
      out += '$';
      i += 2;
      continue;
    }

    // Inline code span `` `...` `` (protect before math & markdown)
    if (ch === '`') {
      const endTick = normalized.indexOf('`', i + 1);
      if (endTick !== -1 && !normalized.slice(i + 1, endTick).includes('\n')) {
        const codeContent = normalized.slice(i + 1, endTick);
        if (codeContent.length > 0) {
          const idx = tokens.length;
          tokens.push({ kind: 'code', value: codeContent });
          out += makeSentinel('code', idx);
          i = endTick + 1;
          continue;
        }
      }
      out += ch;
      i += 1;
      continue;
    }

    // Display math `$$...$$` (supports multiline equations & environments like aligned, cases, matrices)
    if (ch === '$' && i + 1 < len && normalized[i + 1] === '$') {
      let searchFrom = i + 2;
      let closeIdx = -1;
      while (searchFrom < len) {
        const candidate = normalized.indexOf('$$', searchFrom);
        if (candidate === -1) break;
        // Skip escaped `\$$`
        let backslashes = 0;
        let k = candidate - 1;
        while (k >= i + 2 && normalized[k] === '\\') {
          backslashes += 1;
          k -= 1;
        }
        if (backslashes % 2 === 0) {
          closeIdx = candidate;
          break;
        }
        searchFrom = candidate + 2;
      }

      if (closeIdx !== -1) {
        const latex = normalized.slice(i + 2, closeIdx).trim();
        if (latex.length > 0) {
          const idx = tokens.length;
          tokens.push({ kind: 'displayMath', value: latex });
          out += makeSentinel('displayMath', idx);
          i = closeIdx + 2;
          continue;
        }
      }
      out += '$$';
      i += 2;
      continue;
    }

    // Inline math `$...$` with zero inner-boundary whitespace (never crossing blank lines)
    if (ch === '$') {
      const nextCh = i + 1 < len ? normalized[i + 1] : '';
      if (nextCh && !/\s/.test(nextCh) && nextCh !== '$') {
        let j = i + 1;
        let closeIdx = -1;
        while (j < len) {
          if (normalized[j] === '\n' && normalized[j + 1] === '\n') {
            break; // Don't cross paragraph boundaries
          }
          if (normalized[j] === '\\' && j + 1 < len) {
            j += 2; // Skip escaped character inside LaTeX (e.g. `\$`, `\{`, `\\`)
            continue;
          }
          if (normalized[j] === '$') {
            const prevCh = normalized[j - 1];
            const afterCh = j + 1 < len ? normalized[j + 1] : '';
            if (prevCh && !/\s/.test(prevCh) && afterCh !== '$') {
              closeIdx = j;
              break;
            }
          }
          j += 1;
        }

        if (closeIdx !== -1) {
          const latex = normalized.slice(i + 1, closeIdx);
          if (latex.length > 0 && !latex.includes('\n')) {
            const idx = tokens.length;
            tokens.push({ kind: 'inlineMath', value: latex });
            out += makeSentinel('inlineMath', idx);
            i = closeIdx + 1;
            continue;
          }
        }
      }
      out += '$';
      i += 1;
      continue;
    }

    out += ch;
    i += 1;
  }

  return { masked: out, tokens };
}

function restoreSentinelsAndLineBreaks(
  text: string,
  tokens: ExtractedToken[],
): InlineAstNode[] {
  const nodes: InlineAstNode[] = [];
  const lines = text.split('\n');

  lines.forEach((line, lineIdx) => {
    if (lineIdx > 0) {
      nodes.push({ type: 'lineBreak' });
    }
    if (!line) return;

    SENTINEL_REGEX.lastIndex = 0;
    let lastIdx = 0;
    let match: RegExpExecArray | null;

    while ((match = SENTINEL_REGEX.exec(line)) !== null) {
      if (match.index > lastIdx) {
        nodes.push({ type: 'text', value: line.slice(lastIdx, match.index) });
      }
      const tokenIdx = Number(match[2]);
      const tok = tokens[tokenIdx];
      if (tok) {
        if (tok.kind === 'displayMath') {
          nodes.push({ type: 'displayMath', latex: tok.value });
        } else if (tok.kind === 'inlineMath') {
          nodes.push({ type: 'inlineMath', latex: tok.value });
        } else {
          nodes.push({ type: 'code', value: tok.value });
        }
      }
      lastIdx = match.index + match[0].length;
    }

    if (lastIdx < line.length) {
      nodes.push({ type: 'text', value: line.slice(lastIdx) });
    }
  });

  return nodes;
}

/**
 * Phase 2: Parse inline Markdown (`***bold+italic***`, `**bold**`, `*italic*`,
 * `~~strikethrough~~`, word-bounded `_italic_`, line breaks) ONLY on the
 * non-math sentinel-protected string, then restore math & code tokens.
 */
function parseInlineMarkdown(masked: string, tokens: ExtractedToken[]): InlineAstNode[] {
  // Ordered longest/strongest first: ***...***, **...**, ~~...~~, *...*, word-bounded _..._
  const mdRegex =
    /(\*\*\*([^\s*](?:[^*\n]*?[^\s*])?)\*\*\*|\*\*([^\s*](?:[^*\n]*?[^\s*])?)\*\*|~~([^\s~](?:[^~\n]*?[^\s~])?)~~|\*([^\s*](?:[^*\n]*?[^\s*])?)\*|(?<![A-Za-z0-9_])_([^\s_](?:[^_\n]*?[^\s_])?)_(?![A-Za-z0-9_]))/g;

  const nodes: InlineAstNode[] = [];
  let lastIdx = 0;
  let match: RegExpExecArray | null;

  while ((match = mdRegex.exec(masked)) !== null) {
    if (match.index > lastIdx) {
      nodes.push(...restoreSentinelsAndLineBreaks(masked.slice(lastIdx, match.index), tokens));
    }

    if (match[2] !== undefined) {
      nodes.push({
        type: 'strong',
        children: [{ type: 'em', children: parseInlineMarkdown(match[2], tokens) }],
      });
    } else if (match[3] !== undefined) {
      nodes.push({
        type: 'strong',
        children: parseInlineMarkdown(match[3], tokens),
      });
    } else if (match[4] !== undefined) {
      nodes.push({
        type: 'del',
        children: parseInlineMarkdown(match[4], tokens),
      });
    } else if (match[5] !== undefined) {
      nodes.push({
        type: 'em',
        children: parseInlineMarkdown(match[5], tokens),
      });
    } else if (match[6] !== undefined) {
      nodes.push({
        type: 'em',
        children: parseInlineMarkdown(match[6], tokens),
      });
    }

    lastIdx = match.index + match[0].length;
  }

  if (lastIdx < masked.length) {
    nodes.push(...restoreSentinelsAndLineBreaks(masked.slice(lastIdx), tokens));
  }

  return nodes;
}

/**
 * Parses inline text (for table cells, list items, callout titles, MCQ options, flow steps).
 */
export function parseRichInline(input: string): InlineAstNode[] {
  if (!input) return [];
  const { masked, tokens } = extractProtectedTokens(input);
  return parseInlineMarkdown(masked, tokens);
}

/**
 * Parses multi-paragraph block text (for paragraphs, callout bodies, question stems, explanations).
 * Hoists display math (`$$...$$`) out of `<p>` tags into top-level `displayMath` blocks
 * so valid HTML is emitted and long equations scroll smoothly on mobile.
 */
export function parseRichBlocks(input: string): RichBlockNode[] {
  if (!input) return [];
  const { masked, tokens } = extractProtectedTokens(input);

  // Split around display math sentinels so `$$...$$` is always its own block sibling to `<p>`
  const parts = masked.split(/(\uE000DM\d+\uE001)/g);
  const blocks: RichBlockNode[] = [];

  for (const part of parts) {
    if (!part) continue;
    const dmMatch = part.match(DISPLAY_SENTINEL_LINE_REGEX);
    if (dmMatch && part.trim() === dmMatch[0]) {
      const tok = tokens[Number(dmMatch[1])];
      if (tok && tok.kind === 'displayMath') {
        blocks.push({ type: 'displayMath', latex: tok.value });
      }
      continue;
    }

    const paragraphs = part
      .split(/\n{2,}/)
      .map((p) => p.replace(/^\n+|\n+$/g, ''))
      .filter((p) => p.trim().length > 0);

    for (const para of paragraphs) {
      const children = parseInlineMarkdown(para, tokens);
      if (children.length > 0) {
        blocks.push({ type: 'paragraph', children });
      }
    }
  }

  return blocks;
}
