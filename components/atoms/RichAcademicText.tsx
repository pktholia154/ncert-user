import React from 'react';
import { MathFormula } from '@/components/atoms/MathFormula';
import {
  parseRichBlocks,
  parseRichInline,
  type InlineAstNode,
} from '@/lib/content/math-markdown';

interface RichAcademicTextProps {
  text: string;
  className?: string;
  asBlock?: boolean;
}

function renderInlineNodes(nodes: InlineAstNode[], keyPrefix = 'n'): React.ReactNode[] {
  return nodes.map((node, idx) => {
    const key = `${keyPrefix}-${idx}`;
    switch (node.type) {
      case 'text':
        return <React.Fragment key={key}>{node.value}</React.Fragment>;
      case 'lineBreak':
        return <br key={key} />;
      case 'inlineMath':
        return <MathFormula key={key} latex={node.latex} />;
      case 'displayMath':
        return <MathFormula key={key} latex={node.latex} displayMode inlineContainer />;
      case 'code':
        return (
          <code
            key={key}
            className="rounded bg-slate-100 px-1.5 py-0.5 font-mono-num text-[0.9em] text-indigo-800 dark:bg-slate-800 dark:text-indigo-200"
          >
            {node.value}
          </code>
        );
      case 'strong':
        return (
          <strong key={key} className="font-semibold text-slate-900 dark:text-slate-100">
            {renderInlineNodes(node.children, key)}
          </strong>
        );
      case 'em':
        return (
          <em key={key} className="italic">
            {renderInlineNodes(node.children, key)}
          </em>
        );
      case 'del':
        return (
          <del key={key} className="line-through text-slate-500 dark:text-slate-400">
            {renderInlineNodes(node.children, key)}
          </del>
        );
    }
  });
}

/**
 * Pure, SSR-safe math-before-Markdown renderer for academic copy.
 * Tokenizes display (`$$...$$`) and inline (`$...$`) math + `\ce{...}` chemistry FIRST,
 * then parses inline Markdown (`**bold**`, `*italic*`, `~~strike~~`, `` `code` ``, line breaks)
 * strictly on non-math text segments.
 */
export function RichAcademicText({
  text,
  className,
  asBlock = false,
}: RichAcademicTextProps) {
  if (!text) return null;

  if (!asBlock) {
    const inlineNodes = parseRichInline(text);
    return <span className={className}>{renderInlineNodes(inlineNodes, 'in')}</span>;
  }

  const blocks = parseRichBlocks(text);
  if (blocks.length === 0) return null;

  return (
    <div className={className ? `space-y-3 ${className}` : 'space-y-3'}>
      {blocks.map((block, idx) => {
        if (block.type === 'displayMath') {
          return (
            <div
              key={`dm-${idx}`}
              className="my-2 max-w-full overflow-x-auto rounded-lg border border-slate-200/80 bg-slate-50/70 px-2 py-2 sm:px-3 dark:border-slate-800 dark:bg-slate-900/60"
            >
              <MathFormula latex={block.latex} displayMode />
            </div>
          );
        }

        return (
          <p key={`p-${idx}`} className="leading-relaxed">
            {renderInlineNodes(block.children, `p${idx}`)}
          </p>
        );
      })}
    </div>
  );
}
