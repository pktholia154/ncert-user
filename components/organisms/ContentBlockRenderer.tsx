import React from 'react';
import {
  AlertTriangle,
  ArrowDown,
  BookMarked,
  BookOpenCheck,
  Calculator,
  CheckCircle2,
  ChevronDown,
  FlaskConical,
  Info,
  Lightbulb,
} from 'lucide-react';
import { ClientIslandBoundary } from '@/components/atoms/ClientIslandBoundary';
import { MathFormula } from '@/components/atoms/MathFormula';
import { RichAcademicText } from '@/components/atoms/RichAcademicText';
import { ChartBlockClient } from '@/components/molecules/visuals/ChartBlockClient';
import { Html5SandboxFrame } from '@/components/molecules/visuals/Html5SandboxFrame';
import { MermaidBlockClient } from '@/components/molecules/visuals/MermaidBlockClient';
import { PlotBlockSvg } from '@/components/molecules/visuals/PlotBlockSvg';
import { SmilesBlockClient } from '@/components/molecules/visuals/SmilesBlockClient';
import { parseMermaidFlowchart } from '@/lib/content/mermaid-fallback';
import { sanitizeInlineSvg } from '@/lib/content/sanitize-svg';
import type { ContentBlock } from '@/lib/types/curriculum';

interface ContentBlockRendererProps {
  blocks: ContentBlock[];
  nested?: boolean;
}

export function extractTocItems(blocks: ContentBlock[]): Array<{ id: string; label: string }> {
  const items: Array<{ id: string; label: string }> = [];
  for (const block of blocks) {
    if (block.type === 'answerBox') {
      items.push({ id: block.id, label: block.heading });
    } else if (block.type === 'heading' && block.level === 2) {
      items.push({ id: block.id, label: block.text });
    } else if (block.type === 'formulaGrid') {
      items.push({ id: block.id, label: block.title });
    } else if (block.type === 'glossaryList') {
      items.push({ id: block.id, label: block.title });
    } else if (block.type === 'exerciseGroup') {
      items.push({ id: block.id, label: block.groupTitle });
    } else if (
      block.type === 'importantMcqGroup' ||
      block.type === 'importantSubjectiveGroup' ||
      block.type === 'importantCaseGroup'
    ) {
      items.push({ id: block.id, label: block.title });
    } else if (block.type === 'solutionList') {
      items.push({ id: block.id, label: block.exerciseTitle });
    } else if (block.type === 'qaList') {
      items.push({ id: block.id, label: block.sectionTitle });
    } else if (block.type === 'keyTakeaways') {
      items.push({ id: block.id, label: block.title });
    }
  }
  return items;
}

function isH2Block(block: ContentBlock): boolean {
  return (
    block.type === 'answerBox' ||
    (block.type === 'heading' && block.level === 2) ||
    block.type === 'glossaryList' ||
    block.type === 'exerciseGroup' ||
    block.type === 'importantMcqGroup' ||
    block.type === 'importantSubjectiveGroup' ||
    block.type === 'importantCaseGroup' ||
    block.type === 'formulaGrid' ||
    block.type === 'keyTakeaways'
  );
}

/**
 * 100% SSR-compatible ContentBlockRenderer dispatching all 13 curriculum content blocks:
 * heading (2|3|4), para, list, leadin_list, callout (6 variants), flow, table,
 * chart (Recharts + SSR data table), plot (SSR SVG), svg (allowlist-sanitized),
 * smiles (2D molecule), mermaid (strict SVG + SSR concept map), and html5 (sandboxed iframe),
 * plus composite chapter modules (glossaries, NCERT exercises, CBSE 5-type important questions).
 */
export function ContentBlockRenderer({ blocks, nested = false }: ContentBlockRendererProps) {
  if (!blocks || blocks.length === 0) return null;

  const firstH2Index = nested ? 0 : blocks.findIndex(isH2Block);

  return (
    <div className={nested ? 'space-y-2.5 sm:space-y-3 min-w-0' : 'space-y-4 sm:space-y-5 min-w-0'}>
      {blocks.map((block, blockIdx) => {
        switch (block.type) {
          case 'answerBox':
            return (
              <section
                key={block.id}
                id={block.id}
                className="scroll-mt-24 rounded-xl border border-indigo-200/80 bg-indigo-50/45 px-3 py-3 sm:p-5 dark:border-indigo-900/70 dark:bg-indigo-950/30"
              >
                <h2 className="font-display reader-h3 font-semibold text-slate-900 dark:text-white">
                  {block.heading}
                </h2>
                {/* Plain-text summary field kept unparsed per content hygiene policy */}
                <p className="mt-2 reader-body text-slate-700 dark:text-slate-200">
                  {block.summary}
                </p>
                {block.keyFormula && (
                  <div className="mt-3 rounded-lg border border-indigo-200/70 bg-white px-2.5 py-2 dark:border-indigo-900/60 dark:bg-slate-900/80 overflow-x-auto">
                    <MathFormula latex={block.keyFormula} displayMode />
                  </div>
                )}
              </section>
            );

          case 'heading': {
            // Heading fields are always clean plain text with zero math or Markdown parsing
            if (nested) {
              return (
                <p
                  key={block.id}
                  id={block.id}
                  className="scroll-mt-28 font-display reader-h4 font-semibold text-slate-900 dark:text-slate-100"
                >
                  {block.text}
                </p>
              );
            }
            const hasPrecedingH2 = firstH2Index !== -1 && firstH2Index < blockIdx;
            if (block.level === 2 || !hasPrecedingH2) {
              return (
                <h2
                  key={block.id}
                  id={block.id}
                  className="scroll-mt-28 font-display reader-h2 font-semibold text-slate-900 dark:text-white pt-4 border-t border-slate-200/75 first:border-t-0 first:pt-0 dark:border-slate-800/80"
                >
                  {block.text}
                </h2>
              );
            }
            if (block.level === 4) {
              return (
                <h4
                  key={block.id}
                  id={block.id}
                  className="scroll-mt-28 font-display reader-h4 font-semibold text-slate-900 dark:text-slate-100 pt-0.5"
                >
                  {block.text}
                </h4>
              );
            }
            return (
              <h3
                key={block.id}
                id={block.id}
                className="scroll-mt-28 font-display reader-h3 font-semibold text-slate-900 dark:text-slate-100 pt-1"
              >
                {block.text}
              </h3>
            );
          }

          case 'paragraph':
            return (
              <RichAcademicText
                key={block.id}
                text={block.text}
                asBlock
                className="reader-body text-slate-700 dark:text-slate-300 max-w-[74ch] min-w-0"
              />
            );

          case 'list': {
            const ListTag = block.ordered ? 'ol' : 'ul';
            return (
              <ListTag
                key={block.id}
                className={`space-y-2 pl-4 sm:pl-5 reader-body text-slate-700 dark:text-slate-300 max-w-[74ch] marker:text-slate-400 dark:marker:text-slate-500 ${
                  block.ordered ? 'list-decimal' : 'list-disc'
                }`}
              >
                {block.items.map((item, idx) => (
                  <li key={idx} className="pl-0.5 sm:pl-1 min-w-0">
                    <RichAcademicText text={item} />
                  </li>
                ))}
              </ListTag>
            );
          }

          case 'leadinList': {
            const ListTag = block.ordered ? 'ol' : 'ul';
            return (
              <ListTag
                key={block.id}
                className="divide-y divide-slate-200/80 rounded-xl border border-slate-200/80 bg-slate-50/45 dark:divide-slate-800/80 dark:border-slate-800/80 dark:bg-slate-900/40 max-w-[74ch]"
              >
                {block.items.map((item, idx) => (
                  <li
                    key={idx}
                    className="px-2.5 py-2.5 sm:px-4 sm:py-3 reader-body text-slate-700 dark:text-slate-300 min-w-0"
                  >
                    {item.leadin && (
                      <span className="font-display font-semibold text-slate-900 dark:text-slate-100">
                        {block.ordered ? `${idx + 1}. ` : ''}
                        <RichAcademicText text={item.leadin} />
                        {item.text ? ': ' : ''}
                      </span>
                    )}
                    <RichAcademicText text={item.text} />
                  </li>
                ))}
              </ListTag>
            );
          }

          case 'callout':
            return <CalloutBlock key={block.id} block={block} />;

          case 'chart':
            return <DataChartBlock key={block.id} block={block} />;

          case 'plot':
            return (
              <PlotBlockSvg
                key={block.id}
                id={block.id}
                title={block.title}
                caption={block.caption}
                xDomain={block.xDomain}
                yDomain={block.yDomain}
                xLabel={block.xLabel}
                yLabel={block.yLabel}
                expressions={block.expressions}
              />
            );

          case 'flow':
            return <ProcessFlowBlock key={block.id} block={block} />;

          case 'mermaid':
            return <MermaidDiagramBlock key={block.id} block={block} />;

          case 'inlineSvg':
            return <InlineSvgBlock key={block.id} block={block} />;

          case 'smiles':
            return (
              <figure
                key={block.id}
                id={block.id}
                className="scroll-mt-28 rounded-xl border border-slate-200 bg-white px-2.5 py-3 sm:p-5 dark:border-slate-800 dark:bg-slate-900/70"
              >
                {block.title && (
                  <p className="font-display reader-h4 font-semibold text-slate-900 dark:text-white">
                    <RichAcademicText text={block.title} />
                  </p>
                )}
                <ClientIslandBoundary
                  fallback={
                    <p className="mt-2 font-mono text-xs text-slate-600 dark:text-slate-300 break-all">
                      SMILES: {block.data}
                    </p>
                  }
                >
                  <SmilesBlockClient smiles={block.data} title={block.title} />
                </ClientIslandBoundary>
                {block.caption && (
                  <figcaption className="mt-2.5 reader-meta text-slate-600 dark:text-slate-400">
                    <RichAcademicText text={block.caption} />
                  </figcaption>
                )}
              </figure>
            );

          case 'html5':
            return (
              <ClientIslandBoundary key={block.id}>
                <Html5SandboxFrame
                  id={block.id}
                  title={block.title}
                  caption={block.caption}
                  height={block.height}
                  data={block.data}
                />
              </ClientIslandBoundary>
            );

          case 'glossaryList':
            return (
              <section key={block.id} id={block.id} className="scroll-mt-24 space-y-2.5 sm:space-y-3 pt-2">
                <div className="flex items-center gap-2">
                  <BookMarked className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" aria-hidden="true" />
                  <h2 className="font-display reader-h2 font-semibold text-slate-900 dark:text-white">
                    {block.title}
                  </h2>
                </div>
                <dl className="grid grid-cols-1 gap-2 sm:gap-3 sm:grid-cols-2">
                  {block.items.map((item) => (
                    <div
                      key={item.slug || item.term}
                      className="rounded-xl border border-slate-200/90 bg-white px-2.5 py-2.5 sm:p-3.5 dark:border-slate-800 dark:bg-slate-900/70"
                    >
                      <dt className="font-display reader-q font-semibold text-indigo-700 dark:text-indigo-300">
                        {item.term}
                      </dt>
                      {/* Plain-text glossary definition kept unparsed */}
                      <dd className="mt-1 reader-sub text-slate-600 dark:text-slate-300">
                        {item.definitionPlain}
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>
            );

          case 'exerciseGroup':
            return (
              <section key={block.id} id={block.id} className="scroll-mt-24 space-y-2.5 sm:space-y-3 pt-1">
                <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-200 pb-2 dark:border-slate-800">
                  <h2 className="font-display reader-h2 font-semibold text-slate-900 dark:text-white">
                    {block.groupTitle}
                  </h2>
                  <span className="font-mono-num reader-meta text-slate-500 dark:text-slate-400">
                    {block.questions.length} {block.questions.length === 1 ? 'Question' : 'Questions'}
                    {block.groupType ? ` · ${block.groupType.replace(/_/g, ' ')}` : ''}
                  </span>
                </div>
                <div className="space-y-2.5 sm:space-y-3.5">
                  {block.questions.map((q) => (
                    <article
                      key={q.qId}
                      id={q.anchorId}
                      className="scroll-mt-24 rounded-xl border border-slate-200/90 bg-white px-2.5 py-3 sm:p-4 dark:border-slate-800 dark:bg-slate-900/70 min-w-0"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 reader-meta font-mono-num">
                        <span className="font-semibold text-indigo-700 dark:text-indigo-300">
                          Question {q.questionNo}
                        </span>
                        {q.marks ? (
                          <span className="text-slate-500 dark:text-slate-400">
                            {q.marks} {q.marks === 1 ? 'Mark' : 'Marks'}
                          </span>
                        ) : null}
                      </div>
                      <div className="mt-1.5 font-display reader-q font-semibold text-slate-900 dark:text-slate-100">
                        <RichAcademicText text={q.questionMd} asBlock />
                      </div>
                      <details
                        open
                        className="group mt-3 border-t border-slate-100 pt-2.5 dark:border-slate-800"
                      >
                        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 py-0.5 select-none [&::-webkit-details-marker]:hidden">
                          <span className="inline-flex items-center gap-1.5 reader-meta font-semibold text-emerald-700 dark:text-emerald-400">
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span>Verified Solution</span>
                          </span>
                          <ChevronDown
                            className="h-4 w-4 text-slate-400 transition-transform duration-150 group-open:rotate-180"
                            aria-hidden="true"
                          />
                        </summary>
                        <div className="mt-2.5">
                          <ContentBlockRenderer blocks={q.answerBlocks} nested />
                        </div>
                      </details>
                    </article>
                  ))}
                </div>
              </section>
            );

          case 'importantMcqGroup':
            return (
              <section key={block.id} id={block.id} className="scroll-mt-24 space-y-2.5 sm:space-y-3 pt-1">
                <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-200 pb-2 dark:border-slate-800">
                  <h2 className="font-display reader-h2 font-semibold text-slate-900 dark:text-white">
                    {block.title}
                  </h2>
                  <span className="font-mono-num reader-meta text-slate-500 dark:text-slate-400">
                    {block.items.length} MCQs
                  </span>
                </div>
                <div className="space-y-2.5 sm:space-y-3.5">
                  {block.items.map((item, idx) => (
                    <article
                      key={item.qId}
                      id={item.anchorId}
                      className="scroll-mt-24 rounded-xl border border-slate-200/90 bg-white px-2.5 py-3 sm:p-4 dark:border-slate-800 dark:bg-slate-900/70 min-w-0"
                    >
                      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 reader-meta text-slate-500 dark:text-slate-400 font-mono-num">
                        <span className="font-semibold text-indigo-700 dark:text-indigo-300">
                          Q{idx + 1}
                        </span>
                        {item.difficulty && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-sans">{item.difficulty}</span>
                          </>
                        )}
                        {item.topic && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-sans">{item.topic}</span>
                          </>
                        )}
                      </div>

                      {item.stimulusBlocks && item.stimulusBlocks.length > 0 && (
                        <div className="mt-2.5">
                          <ContentBlockRenderer blocks={item.stimulusBlocks} nested />
                        </div>
                      )}

                      <div className="mt-2 font-display reader-q font-semibold text-slate-900 dark:text-slate-100">
                        <RichAcademicText text={item.questionMd} asBlock />
                      </div>

                      <ol className="mt-2.5 grid grid-cols-1 gap-1.5 sm:gap-2 sm:grid-cols-2">
                        {item.optionsMd.map((opt, oIdx) => (
                          <li
                            key={oIdx}
                            className="flex items-start gap-2 rounded-lg border border-slate-200/80 bg-slate-50/70 px-2.5 py-2 reader-sub text-slate-700 dark:border-slate-800 dark:bg-slate-950/40 dark:text-slate-300 min-w-0"
                          >
                            <span className="font-mono-num font-semibold text-slate-900 dark:text-slate-100 shrink-0">
                              ({String.fromCharCode(65 + oIdx)})
                            </span>
                            <span className="min-w-0 overflow-x-auto">
                              <RichAcademicText text={opt} />
                            </span>
                          </li>
                        ))}
                      </ol>

                      <details className="group mt-2.5 rounded-lg border border-emerald-200/80 bg-emerald-50/45 px-2.5 py-2 sm:px-3 dark:border-emerald-900/60 dark:bg-emerald-950/25">
                        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 reader-meta font-semibold text-emerald-800 dark:text-emerald-300 select-none [&::-webkit-details-marker]:hidden">
                          <span>Show Answer &amp; Explanation</span>
                          <ChevronDown
                            className="h-4 w-4 text-emerald-600/80 transition-transform duration-150 group-open:rotate-180 dark:text-emerald-400"
                            aria-hidden="true"
                          />
                        </summary>
                        <div className="mt-2 space-y-1.5 border-t border-emerald-200/60 pt-2 reader-sub text-slate-700 dark:border-emerald-900/50 dark:text-slate-200">
                          <p className="inline-flex flex-wrap items-baseline gap-1 font-semibold text-emerald-800 dark:text-emerald-300">
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 translate-y-0.5" aria-hidden="true" />
                            <span>
                              Correct Answer: ({String.fromCharCode(65 + item.answerIndex)}){' '}
                              <RichAcademicText text={item.optionsMd[item.answerIndex] ?? ''} />
                            </span>
                          </p>
                          <RichAcademicText text={item.explanationMd} asBlock />
                        </div>
                      </details>
                    </article>
                  ))}
                </div>
              </section>
            );

          case 'importantSubjectiveGroup':
            return (
              <section key={block.id} id={block.id} className="scroll-mt-24 space-y-2.5 sm:space-y-3 pt-1">
                <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-200 pb-2 dark:border-slate-800">
                  <h2 className="font-display reader-h2 font-semibold text-slate-900 dark:text-white">
                    {block.title}
                  </h2>
                  <span className="font-mono-num reader-meta font-semibold text-amber-700 dark:text-amber-300">
                    {block.marksLabel} Each
                  </span>
                </div>
                <div className="space-y-2.5 sm:space-y-3.5">
                  {block.items.map((item, idx) => (
                    <article
                      key={item.qId}
                      id={item.anchorId}
                      className="scroll-mt-24 rounded-xl border border-slate-200/90 bg-white px-2.5 py-3 sm:p-4 dark:border-slate-800 dark:bg-slate-900/70 min-w-0"
                    >
                      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 reader-meta text-slate-500 dark:text-slate-400 font-mono-num">
                        <span className="font-semibold text-amber-700 dark:text-amber-300">
                          Q{idx + 1} · {item.marks}M
                        </span>
                        {item.difficulty && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-sans">{item.difficulty}</span>
                          </>
                        )}
                        {item.cognitiveProcess && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-sans">{item.cognitiveProcess}</span>
                          </>
                        )}
                        {item.source && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-sans">{item.source}</span>
                          </>
                        )}
                      </div>

                      <div className="mt-1.5 font-display reader-q font-semibold text-slate-900 dark:text-slate-100">
                        <RichAcademicText text={item.questionMd} asBlock />
                      </div>

                      <details
                        open
                        className="group mt-3 border-t border-slate-100 pt-2.5 dark:border-slate-800"
                      >
                        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 py-0.5 select-none [&::-webkit-details-marker]:hidden">
                          <span className="inline-flex items-center gap-1.5 reader-meta font-semibold text-emerald-700 dark:text-emerald-400">
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span>Model Answer</span>
                          </span>
                          <ChevronDown
                            className="h-4 w-4 text-slate-400 transition-transform duration-150 group-open:rotate-180"
                            aria-hidden="true"
                          />
                        </summary>
                        <div className="mt-2.5">
                          <ContentBlockRenderer blocks={item.answerBlocks} nested />
                        </div>
                      </details>

                      {item.cbseTip && (
                        <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-200/80 bg-amber-50/60 px-2.5 py-2 sm:px-3 reader-sub text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
                          <Lightbulb
                            className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"
                            aria-hidden="true"
                          />
                          <div className="min-w-0">
                            <span className="font-semibold">CBSE Marking Tip: </span>
                            <RichAcademicText text={item.cbseTip} />
                          </div>
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              </section>
            );

          case 'importantCaseGroup':
            return (
              <section key={block.id} id={block.id} className="scroll-mt-24 space-y-2.5 sm:space-y-3 pt-1">
                <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-200 pb-2 dark:border-slate-800">
                  <h2 className="font-display reader-h2 font-semibold text-slate-900 dark:text-white">
                    {block.title}
                  </h2>
                  <span className="font-mono-num reader-meta text-slate-500 dark:text-slate-400">
                    {block.items.length} {block.items.length === 1 ? 'Case Study' : 'Case Studies'}
                  </span>
                </div>
                <div className="space-y-3 sm:space-y-4">
                  {block.items.map((item, idx) => (
                    <article
                      key={item.qId}
                      id={item.anchorId}
                      className="scroll-mt-24 rounded-xl border border-slate-200/90 bg-white px-2.5 py-3 sm:p-5 dark:border-slate-800 dark:bg-slate-900/70 min-w-0"
                    >
                      <div className="flex flex-wrap items-center gap-1.5 reader-meta font-mono-num text-slate-500 dark:text-slate-400">
                        <span className="font-semibold text-indigo-700 dark:text-indigo-300">
                          Case {idx + 1} · {item.marks}M
                        </span>
                        {item.topic && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-sans">{item.topic}</span>
                          </>
                        )}
                      </div>

                      <h3 className="mt-1.5 font-display reader-h3 font-semibold text-slate-900 dark:text-white">
                        {item.caseTitle}
                      </h3>

                      {/* Single-elevation tinted passage container (avoids boxy nested borders on mobile) */}
                      <div className="mt-2.5 rounded-lg bg-slate-50/85 px-2.5 py-2.5 sm:p-3.5 dark:bg-slate-950/45">
                        <ContentBlockRenderer blocks={item.contextBlocks} nested />
                      </div>

                      <div className="mt-3 divide-y divide-slate-200/80 dark:divide-slate-800/80">
                        {item.subQuestions.map((sq, sIdx) => (
                          <div key={sIdx} className="py-3 first:pt-2 last:pb-0">
                            <div className="flex flex-wrap items-baseline gap-1.5 reader-q font-semibold text-slate-900 dark:text-slate-100">
                              <span className="font-mono-num text-indigo-700 dark:text-indigo-300 shrink-0">
                                {sq.subLabel || `(${String.fromCharCode(97 + sIdx)})`}
                              </span>
                              <div className="min-w-0 flex-1">
                                <RichAcademicText text={sq.questionMd} asBlock />
                              </div>
                              {sq.marks ? (
                                <span className="font-mono-num reader-meta font-normal text-slate-500 shrink-0">
                                  [{sq.marks}M]
                                </span>
                              ) : null}
                            </div>
                            <div className="mt-2">
                              <ContentBlockRenderer blocks={sq.answerBlocks} nested />
                            </div>
                          </div>
                        ))}
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            );

          case 'math':
            return (
              <figure
                key={block.id}
                id={block.id}
                className="scroll-mt-24 rounded-xl border border-slate-200/90 bg-slate-50/80 px-2.5 py-3 sm:p-4 dark:border-slate-800 dark:bg-slate-900/70"
              >
                <figcaption className="reader-meta font-semibold text-slate-600 dark:text-slate-400">
                  <RichAcademicText text={block.title} />
                </figcaption>
                <div className="mt-2 rounded-lg bg-white px-2.5 py-2 border border-slate-200/80 dark:border-slate-800 dark:bg-slate-950/60 overflow-x-auto">
                  <MathFormula latex={block.latex} displayMode />
                </div>
                {block.explanation && (
                  <div className="mt-2 reader-sub text-slate-600 dark:text-slate-300">
                    <RichAcademicText text={block.explanation} asBlock />
                  </div>
                )}
              </figure>
            );

          case 'formulaGrid':
            return (
              <section key={block.id} id={block.id} className="scroll-mt-24 space-y-2.5 sm:space-y-3 pt-1">
                <h2 className="font-display reader-h2 font-semibold text-slate-900 dark:text-white">
                  {block.title}
                </h2>
                <div className="grid grid-cols-1 gap-2 sm:gap-3 md:grid-cols-2">
                  {block.items.map((item) => (
                    <div
                      key={item.label}
                      className="rounded-xl border border-slate-200/90 bg-white px-2.5 py-2.5 sm:p-3.5 dark:border-slate-800 dark:bg-slate-900/70 min-w-0"
                    >
                      <p className="reader-meta font-semibold text-indigo-700 dark:text-indigo-300">
                        <RichAcademicText text={item.label} />
                      </p>
                      <div className="mt-1.5 py-0.5 overflow-x-auto">
                        <MathFormula latex={item.latex} displayMode />
                      </div>
                      <p className="mt-1.5 reader-sub text-slate-600 dark:text-slate-400">
                        <RichAcademicText text={item.note} />
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            );

          case 'comparisonTable': {
            const headerRows =
              block.headerRows && block.headerRows.length > 0
                ? block.headerRows
                : block.headers.length > 0
                  ? [block.headers]
                  : [];

            return (
              <section key={block.id} id={block.id} className="scroll-mt-24 space-y-2 min-w-0">
                {block.title && (
                  <p className="font-display reader-h4 font-semibold text-slate-900 dark:text-white">
                    <RichAcademicText text={block.title} />
                  </p>
                )}
                <div className="max-w-full overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                  <table className="w-full min-w-[380px] text-left reader-sub border-collapse">
                    {headerRows.length > 0 && (
                      <thead>
                        {headerRows.map((hRow, hrIdx) => (
                          <tr
                            key={hrIdx}
                            className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800"
                          >
                            {hRow.map((header, hIdx) => (
                              <th
                                key={hIdx}
                                scope="col"
                                className="px-2.5 sm:px-3.5 py-2 font-display reader-meta font-semibold text-slate-700 dark:text-slate-200 align-top"
                              >
                                <RichAcademicText text={header} />
                              </th>
                            ))}
                          </tr>
                        ))}
                      </thead>
                    )}
                    <tbody className="divide-y divide-slate-200 bg-white dark:divide-slate-800 dark:bg-slate-950/40">
                      {block.rows.map((row, rIdx) => (
                        <tr
                          key={rIdx}
                          className="even:bg-slate-50/45 hover:bg-slate-50/80 dark:even:bg-slate-900/35 dark:hover:bg-slate-900/60"
                        >
                          {row.map((cell, cIdx) => (
                            <td
                              key={cIdx}
                              className={`px-2.5 sm:px-3.5 py-2 align-top text-slate-700 dark:text-slate-300 ${
                                cIdx === 0 ? 'font-medium text-slate-900 dark:text-slate-100' : ''
                              }`}
                            >
                              <RichAcademicText text={cell} />
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            );
          }

          case 'keyTakeaways':
            return (
              <section
                key={block.id}
                id={block.id}
                className="scroll-mt-24 rounded-xl border border-slate-200/90 bg-slate-50/70 px-3 py-3 sm:p-4 dark:border-slate-800 dark:bg-slate-900/60"
              >
                <h2 className="font-display reader-h3 font-semibold text-slate-900 dark:text-white">
                  {block.title}
                </h2>
                <ul className="mt-2.5 space-y-2">
                  {block.points.map((pt, i) => (
                    <li
                      key={i}
                      className="flex items-start gap-2 reader-body text-slate-700 dark:text-slate-300"
                    >
                      <CheckCircle2
                        className="mt-1 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                        aria-hidden="true"
                      />
                      <span className="min-w-0">
                        <RichAcademicText text={pt} />
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            );

          case 'workedExample':
          case 'solutionList':
          case 'qaList':
          case 'svgPlot':
          case 'svgDiagram':
            return null;
        }
      })}
    </div>
  );
}

function CalloutBlock({ block }: { block: Extract<ContentBlock, { type: 'callout' }> }) {
  const styles = {
    exam_trap: {
      wrapper:
        'border-rose-200 bg-rose-50/60 dark:border-rose-900/60 dark:bg-rose-950/30',
      title: 'text-rose-900 dark:text-rose-200',
      icon: <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" aria-hidden="true" />,
    },
    warning: {
      wrapper:
        'border-amber-200 bg-amber-50/60 dark:border-amber-900/60 dark:bg-amber-950/30',
      title: 'text-amber-900 dark:text-amber-200',
      icon: <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />,
    },
    tip: {
      wrapper:
        'border-emerald-200 bg-emerald-50/60 dark:border-emerald-900/60 dark:bg-emerald-950/30',
      title: 'text-emerald-900 dark:text-emerald-200',
      icon: <Lightbulb className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />,
    },
    activity: {
      wrapper:
        'border-sky-200 bg-sky-50/60 dark:border-sky-900/60 dark:bg-sky-950/30',
      title: 'text-sky-900 dark:text-sky-200',
      icon: <FlaskConical className="h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" aria-hidden="true" />,
    },
    theorem: {
      wrapper:
        'border-violet-200 bg-violet-50/60 dark:border-violet-900/60 dark:bg-violet-950/30',
      title: 'text-violet-900 dark:text-violet-200',
      icon: <BookOpenCheck className="h-4 w-4 shrink-0 text-violet-600 dark:text-violet-400" aria-hidden="true" />,
    },
    example: {
      wrapper:
        'border-teal-200 bg-teal-50/60 dark:border-teal-900/60 dark:bg-teal-950/30',
      title: 'text-teal-900 dark:text-teal-200',
      icon: <Calculator className="h-4 w-4 shrink-0 text-teal-600 dark:text-teal-400" aria-hidden="true" />,
    },
    note: {
      wrapper:
        'border-indigo-200 bg-indigo-50/50 dark:border-indigo-900/60 dark:bg-indigo-950/30',
      title: 'text-indigo-900 dark:text-indigo-200',
      icon: <Info className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />,
    },
  }[block.variant];

  return (
    <aside
      id={block.id}
      className={`scroll-mt-24 rounded-xl border px-3 py-2.5 sm:p-4 min-w-0 ${styles.wrapper}`}
    >
      <div className={`flex items-center gap-2 font-display reader-q font-semibold ${styles.title}`}>
        {styles.icon}
        <span className="min-w-0">
          <RichAcademicText text={block.title} />
        </span>
      </div>
      <RichAcademicText
        text={block.text}
        asBlock
        className="mt-1.5 reader-sub text-slate-700 dark:text-slate-200 min-w-0"
      />
    </aside>
  );
}

function DataChartBlock({ block }: { block: Extract<ContentBlock, { type: 'chart' }> }) {
  return (
    <figure
      id={block.id}
      className="scroll-mt-28 rounded-xl border border-slate-200 bg-white px-2.5 py-3 sm:p-5 dark:border-slate-800 dark:bg-slate-900/70"
    >
      <p className="font-display reader-h4 font-semibold text-slate-900 dark:text-white">
        <RichAcademicText text={block.title} />
      </p>

      {/* Interactive Recharts island with fixed container height (CLS = 0) */}
      <ClientIslandBoundary>
        <ChartBlockClient
          chartType={block.chartType}
          xAxisKey={block.xAxisKey}
          xLabel={block.xLabel}
          yLabel={block.yLabel}
          series={block.series}
          data={block.data}
        />
      </ClientIslandBoundary>

      {/* Zero-JS SSR accessible data table for search crawlers & screen readers */}
      <table className="sr-only">
        <caption>{block.title}</caption>
        <thead>
          <tr>
            <th scope="col">{block.xLabel || block.xAxisKey}</th>
            {block.series.map((s) => (
              <th key={s.key} scope="col">
                {s.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {block.data.map((row, rIdx) => (
            <tr key={rIdx}>
              <td>{String(row[block.xAxisKey] ?? '')}</td>
              {block.series.map((s) => (
                <td key={s.key}>{String(row[s.key] ?? '')}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

function InlineSvgBlock({ block }: { block: Extract<ContentBlock, { type: 'inlineSvg' }> }) {
  const sanitized = sanitizeInlineSvg(block.svgMarkup);
  if (!sanitized) return null;

  return (
    <figure
      id={block.id}
      className="scroll-mt-28 rounded-xl border border-slate-200 bg-white px-2.5 py-3 sm:p-5 dark:border-slate-800 dark:bg-slate-900/70"
    >
      {block.title && (
        <p className="font-display reader-h4 font-semibold text-slate-900 dark:text-white">
          <RichAcademicText text={block.title} />
        </p>
      )}
      <div className="mt-2.5 overflow-x-auto rounded-lg border border-slate-200/80 bg-white p-2 sm:p-3 dark:border-slate-700 dark:bg-slate-100">
        <div
          role="img"
          aria-label={block.title || 'Scientific diagram'}
          className="mx-auto flex items-center justify-center [&_svg]:max-w-full [&_svg]:h-auto"
          style={{
            maxWidth: `${Math.min(Math.max(sanitized.width, 220), 680)}px`,
            aspectRatio: `${sanitized.width} / ${sanitized.height}`,
          }}
          dangerouslySetInnerHTML={{ __html: sanitized.markup }}
        />
      </div>
      {block.caption && (
        <figcaption className="mt-2.5 reader-meta text-slate-600 dark:text-slate-400">
          <RichAcademicText text={block.caption} />
        </figcaption>
      )}
    </figure>
  );
}

function ProcessFlowBlock({ block }: { block: Extract<ContentBlock, { type: 'flow' }> }) {
  return (
    <figure
      id={block.id}
      className="scroll-mt-28 rounded-xl border border-slate-200 bg-white px-2.5 py-3 sm:p-5 dark:border-slate-800 dark:bg-slate-900/70"
    >
      <p className="font-display reader-h4 font-semibold text-slate-900 dark:text-white">
        <RichAcademicText text={block.title} />
      </p>
      <ol className="mt-3 space-y-1.5">
        {block.steps.map((step, idx) => (
          <li key={idx} className="relative">
            <div className="rounded-lg bg-slate-50/85 px-2.5 py-2.5 sm:px-3.5 sm:py-3 dark:bg-slate-950/50">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="inline-flex items-baseline gap-2 font-display reader-q font-semibold text-indigo-700 dark:text-indigo-300">
                  <span className="font-mono-num reader-meta text-slate-400 dark:text-slate-500">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <span>
                    <RichAcademicText text={step.label} />
                  </span>
                </span>
                {step.condition && (
                  <span className="font-mono-num reader-meta text-slate-600 dark:text-slate-300">
                    <RichAcademicText text={step.condition} />
                  </span>
                )}
              </div>
              {step.detail && (
                <div className="mt-1 pl-6 reader-sub text-slate-700 dark:text-slate-300">
                  <RichAcademicText text={step.detail} asBlock />
                </div>
              )}
            </div>
            {idx < block.steps.length - 1 && (
              <div className="flex justify-center py-0.5 text-slate-400" aria-hidden="true">
                <ArrowDown className="h-3.5 w-3.5" />
              </div>
            )}
          </li>
        ))}
      </ol>
    </figure>
  );
}

function MermaidDiagramBlock({ block }: { block: Extract<ContentBlock, { type: 'mermaid' }> }) {
  const parsed = parseMermaidFlowchart(block.data);

  return (
    <figure
      id={block.id}
      className="scroll-mt-28 rounded-xl border border-slate-200 bg-white px-2.5 py-3 sm:p-5 dark:border-slate-800 dark:bg-slate-900/70"
    >
      <p className="font-display reader-h4 font-semibold text-slate-900 dark:text-white">
        <RichAcademicText text={block.title} />
      </p>

      <ClientIslandBoundary>
        <MermaidBlockClient
          data={block.data}
          title={block.title}
          fallbackLayers={parsed.layers}
        />
      </ClientIslandBoundary>

      {block.caption && (
        <figcaption className="mt-2.5 reader-meta text-slate-600 dark:text-slate-400">
          <RichAcademicText text={block.caption} />
        </figcaption>
      )}
    </figure>
  );
}
