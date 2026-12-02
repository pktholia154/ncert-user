import React from 'react';
import { MathFormula } from '@/components/atoms/MathFormula';

interface RichAcademicTextProps {
  text: string;
  className?: string;
  asBlock?: boolean;
}

/**
 * Pure, SSR-safe inline Markdown + KaTeX renderer for real Firestore academic copy.
 * Supports $$display$$, $inline$, **bold**, *italic*, and `code` without raw HTML injection.
 */
function renderInlineTokens(input: string): React.ReactNode[] {
  // Match $$...$$, $...$, **...**, *...*, `...`
  const tokenRegex =
    /(\$\$[\s\S]+?\$\$|\$(?!\s)([^$\n]+?)(?<!\s)\$|\*\*([^*\n]+?)\*\*|\*([^*\n]+?)\*|`([^`\n]+?)`)/g;

  const nodes: React.ReactNode[] = [];
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = tokenRegex.exec(input)) !== null) {
    if (match.index > lastIdx) {
      nodes.push(input.slice(lastIdx, match.index));
    }

    const full = match[0];
    if (full.startsWith('$$') && full.endsWith('$$')) {
      const latex = full.slice(2, -2).trim();
      nodes.push(
        <span key={`dm-${keyIdx++}`} className="my-2 block">
          <MathFormula latex={latex} displayMode />
        </span>,
      );
    } else if (match[2] !== undefined) {
      nodes.push(<MathFormula key={`im-${keyIdx++}`} latex={match[2].trim()} />);
    } else if (match[3] !== undefined) {
      nodes.push(
        <strong key={`b-${keyIdx++}`} className="font-semibold text-slate-900 dark:text-slate-100">
          {renderInlineTokens(match[3])}
        </strong>,
      );
    } else if (match[4] !== undefined) {
      nodes.push(
        <em key={`i-${keyIdx++}`} className="italic">
          {match[4]}
        </em>,
      );
    } else if (match[5] !== undefined) {
      nodes.push(
        <code
          key={`c-${keyIdx++}`}
          className="rounded bg-slate-100 px-1.5 py-0.5 font-mono-num text-[0.9em] text-indigo-800 dark:bg-slate-800 dark:text-indigo-200"
        >
          {match[5]}
        </code>,
      );
    }

    lastIdx = match.index + full.length;
  }

  if (lastIdx < input.length) {
    nodes.push(input.slice(lastIdx));
  }

  return nodes;
}

export function RichAcademicText({
  text,
  className,
  asBlock = false,
}: RichAcademicTextProps) {
  if (!text) return null;

  if (!asBlock) {
    return <span className={className}>{renderInlineTokens(text)}</span>;
  }

  const paragraphs = text.split(/\n{2,}/).filter((p) => p.trim().length > 0);
  return (
    <div className={className ? `space-y-3 ${className}` : 'space-y-3'}>
      {paragraphs.map((para, idx) => {
        const lines = para.split('\n');
        return (
          <p key={idx} className="leading-relaxed">
            {lines.map((line, lIdx) => (
              <React.Fragment key={lIdx}>
                {lIdx > 0 && <br />}
                {renderInlineTokens(line)}
              </React.Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}
