import React from 'react';
import {
  AlertTriangle,
  ArrowDown,
  BookMarked,
  CheckCircle2,
  FlaskConical,
  Info,
  Lightbulb,
} from 'lucide-react';
import { MathFormula } from '@/components/atoms/MathFormula';
import { RichAcademicText } from '@/components/atoms/RichAcademicText';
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

function sanitizeSvgMarkup(raw: string): string {
  return raw
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, '')
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '');
}

/**
 * 100% SSR-compatible ContentBlockRenderer supporting all real ncert-plus (default)
 * Firestore blocks: Markdown+KaTeX paragraphs, tables, charts, process flows,
 * mermaid flowcharts, scientific SVGs, glossaries, NCERT exercise solutions,
 * and CBSE 5-type important questions.
 */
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

export function ContentBlockRenderer({ blocks, nested = false }: ContentBlockRendererProps) {
  if (!blocks || blocks.length === 0) return null;

  const firstH2Index = nested ? 0 : blocks.findIndex(isH2Block);

  return (
    <div className={nested ? 'space-y-3' : 'space-y-4 sm:space-y-6'}>
      {blocks.map((block, blockIdx) => {
        switch (block.type) {
          case 'answerBox':
            return (
              <section
                key={block.id}
                id={block.id}
                className="scroll-mt-24 rounded-xl border border-indigo-200/80 bg-indigo-50/50 p-3.5 sm:p-5 dark:border-indigo-900/70 dark:bg-indigo-950/30"
              >
                <h2 className="font-display text-base sm:text-lg font-semibold text-slate-900 dark:text-white">
                  {block.heading}
                </h2>
                <RichAcademicText
                  text={block.summary}
                  asBlock
                  className="mt-2 text-sm sm:text-base text-slate-700 dark:text-slate-200"
                />
                {block.keyFormula && (
                  <div className="mt-3 rounded-lg border border-indigo-200/70 bg-white px-3 py-2 dark:border-indigo-900/60 dark:bg-slate-900/80">
                    <MathFormula latex={block.keyFormula} displayMode />
                  </div>
                )}
              </section>
            );

          case 'heading': {
            if (nested) {
              return (
                <p
                  key={block.id}
                  id={block.id}
                  className="scroll-mt-28 font-display text-base font-semibold text-slate-900 dark:text-slate-100"
                >
                  {block.text}
                </p>
              );
            }
            const hasPrecedingH2 = firstH2Index !== -1 && firstH2Index < blockIdx;
            const renderAsH2 = block.level === 2 || !hasPrecedingH2;
            if (renderAsH2) {
              return (
                <h2
                  key={block.id}
                  id={block.id}
                  className="scroll-mt-28 font-display text-xl sm:text-2xl font-semibold text-slate-900 dark:text-white pt-3 border-t border-slate-100 first:border-t-0 first:pt-0 dark:border-slate-800/80"
                >
                  {block.text}
                </h2>
              );
            }
            return (
              <h3
                key={block.id}
                id={block.id}
                className="scroll-mt-28 font-display text-lg font-semibold text-slate-900 dark:text-slate-100"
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
                className="text-sm sm:text-base text-slate-700 dark:text-slate-300 max-w-[74ch]"
              />
            );

          case 'list': {
            const ListTag = block.ordered ? 'ol' : 'ul';
            return (
              <ListTag
                key={block.id}
                className={`space-y-2 pl-5 text-sm sm:text-base leading-relaxed text-slate-700 dark:text-slate-300 max-w-[74ch] ${
                  block.ordered ? 'list-decimal' : 'list-disc'
                }`}
              >
                {block.items.map((item, idx) => (
                  <li key={idx} className="pl-1">
                    <RichAcademicText text={item} />
                  </li>
                ))}
              </ListTag>
            );
          }

          case 'leadinList': {
            const ListTag = block.ordered ? 'ol' : 'ul';
            return (
              <ListTag key={block.id} className="space-y-2 max-w-[74ch]">
                {block.items.map((item, idx) => (
                  <li
                    key={idx}
                    className="rounded-lg border border-slate-200/80 bg-slate-50/60 px-3 py-2.5 text-sm leading-relaxed text-slate-700 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-300"
                  >
                    {item.leadin && (
                      <span className="font-display font-semibold text-slate-900 dark:text-slate-100">
                        {block.ordered ? `${idx + 1}. ` : ''}
                        {item.leadin}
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

          case 'flow':
            return <ProcessFlowBlock key={block.id} block={block} />;

          case 'mermaid':
            return <MermaidDiagramBlock key={block.id} block={block} />;

          case 'inlineSvg':
            return (
              <figure
                key={block.id}
                id={block.id}
                className="scroll-mt-28 rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900/70"
              >
                {block.title && (
                  <p className="font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-white">
                    {block.title}
                  </p>
                )}
                <div
                  className="mt-3 overflow-x-auto rounded-lg border border-slate-200/80 bg-white p-3 dark:border-slate-700 dark:bg-slate-100 flex justify-center [&_svg]:max-w-full [&_svg]:h-auto"
                  dangerouslySetInnerHTML={{ __html: sanitizeSvgMarkup(block.svgMarkup) }}
                />
                {block.caption && (
                  <figcaption className="mt-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    <RichAcademicText text={block.caption} />
                  </figcaption>
                )}
              </figure>
            );

          case 'glossaryList':
            return (
              <section key={block.id} id={block.id} className="scroll-mt-24 space-y-3 pt-2">
                <div className="flex items-center gap-2">
                  <BookMarked className="h-4 w-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                  <h2 className="font-display text-lg sm:text-xl font-semibold text-slate-900 dark:text-white">
                    {block.title}
                  </h2>
                </div>
                <dl className="grid grid-cols-1 gap-2 sm:gap-3 sm:grid-cols-2">
                  {block.items.map((item) => (
                    <div
                      key={item.slug || item.term}
                      className="rounded-xl border border-slate-200 bg-white p-3 sm:p-3.5 dark:border-slate-800 dark:bg-slate-900/70"
                    >
                      <dt className="font-display text-sm font-semibold text-indigo-700 dark:text-indigo-300">
                        {item.term}
                      </dt>
                      <dd className="mt-1 text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                        <RichAcademicText text={item.definitionPlain} />
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>
            );

          case 'exerciseGroup':
            return (
              <section key={block.id} id={block.id} className="scroll-mt-24 space-y-3 pt-1">
                <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-200 pb-2 dark:border-slate-800">
                  <h2 className="font-display text-base sm:text-lg font-semibold text-slate-900 dark:text-white">
                    {block.groupTitle}
                  </h2>
                  <span className="font-mono-num text-[11px] text-slate-500 dark:text-slate-400">
                    {block.questions.length} {block.questions.length === 1 ? 'Q' : 'Qs'}
                    {block.groupType ? ` · ${block.groupType.replace(/_/g, ' ')}` : ''}
                  </span>
                </div>
                <div className="space-y-3">
                  {block.questions.map((q) => (
                    <article
                      key={q.qId}
                      id={q.anchorId}
                      className="scroll-mt-24 rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4 dark:border-slate-800 dark:bg-slate-900/70"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-num">
                        <span className="font-semibold text-indigo-700 dark:text-indigo-300">
                          Question {q.questionNo}
                        </span>
                        {q.marks ? (
                          <span className="text-slate-500 dark:text-slate-400">
                            {q.marks} {q.marks === 1 ? 'Mark' : 'Marks'}
                          </span>
                        ) : null}
                      </div>
                      <div className="mt-1.5 font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100">
                        <RichAcademicText text={q.questionMd} asBlock />
                      </div>
                      <div className="mt-3 border-t border-slate-100 pt-3 dark:border-slate-800">
                        <p className="mb-2 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                          Verified Solution
                        </p>
                        <ContentBlockRenderer blocks={q.answerBlocks} nested />
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            );

          case 'importantMcqGroup':
            return (
              <section key={block.id} id={block.id} className="scroll-mt-24 space-y-3 pt-1">
                <h2 className="font-display text-lg sm:text-xl font-semibold text-slate-900 dark:text-white">
                  {block.title}
                </h2>
                <div className="space-y-3">
                  {block.items.map((item, idx) => (
                    <article
                      key={item.qId}
                      id={item.anchorId}
                      className="scroll-mt-24 rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4 dark:border-slate-800 dark:bg-slate-900/70"
                    >
                      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400 font-mono-num">
                        <span className="font-semibold text-indigo-700 dark:text-indigo-300">
                          Q{idx + 1}
                        </span>
                        {item.difficulty && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{item.difficulty}</span>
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

                      <div className="mt-2 font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100">
                        <RichAcademicText text={item.questionMd} />
                      </div>

                      <ol className="mt-2.5 grid grid-cols-1 gap-1.5 sm:gap-2 sm:grid-cols-2">
                        {item.optionsMd.map((opt, oIdx) => (
                          <li
                            key={oIdx}
                            className="flex items-start gap-2 rounded-lg border border-slate-200/80 bg-slate-50/70 px-2.5 py-1.5 text-xs sm:text-sm text-slate-700 dark:border-slate-800 dark:bg-slate-950/40 dark:text-slate-300"
                          >
                            <span className="font-mono-num font-semibold text-slate-900 dark:text-slate-100 shrink-0">
                              ({String.fromCharCode(65 + oIdx)})
                            </span>
                            <RichAcademicText text={opt} />
                          </li>
                        ))}
                      </ol>

                      <details className="mt-2.5 rounded-lg border border-emerald-200/80 bg-emerald-50/50 px-3 py-2 dark:border-emerald-900/60 dark:bg-emerald-950/25">
                        <summary className="cursor-pointer text-xs font-semibold text-emerald-800 dark:text-emerald-300 select-none">
                          Show Correct Option & Explanation
                        </summary>
                        <div className="mt-2 space-y-1.5 text-xs sm:text-sm text-slate-700 dark:text-slate-200">
                          <p className="font-semibold text-emerald-800 dark:text-emerald-300">
                            Correct Answer: ({String.fromCharCode(65 + item.answerIndex)}){' '}
                            <RichAcademicText text={item.optionsMd[item.answerIndex] ?? ''} />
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
              <section key={block.id} id={block.id} className="scroll-mt-24 space-y-3 pt-1">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="font-display text-lg sm:text-xl font-semibold text-slate-900 dark:text-white">
                    {block.title}
                  </h2>
                  <span className="font-mono-num text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                    {block.marksLabel} Each
                  </span>
                </div>
                <div className="space-y-3">
                  {block.items.map((item, idx) => (
                    <article
                      key={item.qId}
                      id={item.anchorId}
                      className="scroll-mt-24 rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4 dark:border-slate-800 dark:bg-slate-900/70"
                    >
                      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400 font-mono-num">
                        <span className="font-semibold text-amber-700 dark:text-amber-300">
                          Q{idx + 1} · {item.marks}M
                        </span>
                        {item.difficulty && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{item.difficulty}</span>
                          </>
                        )}
                        {item.cognitiveProcess && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{item.cognitiveProcess}</span>
                          </>
                        )}
                        {item.source && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{item.source}</span>
                          </>
                        )}
                      </div>

                      <div className="mt-1.5 font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100">
                        <RichAcademicText text={item.questionMd} asBlock />
                      </div>

                      <div className="mt-3 border-t border-slate-100 pt-3 dark:border-slate-800">
                        <ContentBlockRenderer blocks={item.answerBlocks} nested />
                      </div>

                      {item.cbseTip && (
                        <div className="mt-3 rounded-lg border border-amber-200/80 bg-amber-50/60 px-3 py-2 text-xs leading-relaxed text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
                          <span className="font-semibold">CBSE Marking Tip: </span>
                          <RichAcademicText text={item.cbseTip} />
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              </section>
            );

          case 'importantCaseGroup':
            return (
              <section key={block.id} id={block.id} className="scroll-mt-24 space-y-3 pt-1">
                <h2 className="font-display text-lg sm:text-xl font-semibold text-slate-900 dark:text-white">
                  {block.title}
                </h2>
                <div className="space-y-3.5">
                  {block.items.map((item, idx) => (
                    <article
                      key={item.qId}
                      id={item.anchorId}
                      className="scroll-mt-24 rounded-xl border border-slate-200 bg-white p-3.5 sm:p-5 dark:border-slate-800 dark:bg-slate-900/70"
                    >
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono-num text-slate-500 dark:text-slate-400">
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

                      <h3 className="mt-1.5 font-display text-base sm:text-lg font-semibold text-slate-900 dark:text-white">
                        {item.caseTitle}
                      </h3>

                      <div className="mt-2.5 rounded-lg border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/40">
                        <ContentBlockRenderer blocks={item.contextBlocks} nested />
                      </div>

                      <div className="mt-3 space-y-3">
                        {item.subQuestions.map((sq, sIdx) => (
                          <div
                            key={sIdx}
                            className="rounded-lg border border-slate-200/80 bg-slate-50/40 p-3 dark:border-slate-800 dark:bg-slate-950/30"
                          >
                            <div className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100">
                              <span className="font-mono-num text-indigo-700 dark:text-indigo-300 mr-1.5">
                                {sq.subLabel || `(${String.fromCharCode(97 + sIdx)})`}
                              </span>
                              <RichAcademicText text={sq.questionMd} />
                              {sq.marks ? (
                                <span className="ml-1.5 font-mono-num text-[11px] font-normal text-slate-500">
                                  [{sq.marks}M]
                                </span>
                              ) : null}
                            </div>
                            <div className="mt-1.5">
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
                className="scroll-mt-24 rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 sm:p-4 dark:border-slate-800 dark:bg-slate-900/70"
              >
                <figcaption className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                  {block.title}
                </figcaption>
                <div className="mt-2 rounded-lg bg-white px-3 py-2 border border-slate-200/80 dark:border-slate-800 dark:bg-slate-950/60">
                  <MathFormula latex={block.latex} displayMode />
                </div>
                {block.explanation && (
                  <p className="mt-2 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                    <RichAcademicText text={block.explanation} />
                  </p>
                )}
              </figure>
            );

          case 'formulaGrid':
            return (
              <section key={block.id} id={block.id} className="scroll-mt-24 space-y-3">
                <h2 className="font-display text-lg sm:text-xl font-semibold text-slate-900 dark:text-white">
                  {block.title}
                </h2>
                <div className="grid grid-cols-1 gap-2.5 sm:gap-3 md:grid-cols-2">
                  {block.items.map((item) => (
                    <div
                      key={item.label}
                      className="rounded-xl border border-slate-200 bg-white p-3 sm:p-3.5 dark:border-slate-800 dark:bg-slate-900/70"
                    >
                      <p className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                        {item.label}
                      </p>
                      <div className="mt-1.5 py-0.5">
                        <MathFormula latex={item.latex} displayMode />
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                        {item.note}
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            );

          case 'comparisonTable':
            return (
              <section key={block.id} id={block.id} className="scroll-mt-24 space-y-2">
                {block.title && (
                  <p className="font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-white">
                    {block.title}
                  </p>
                )}
                <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                  <table className="w-full text-left text-xs sm:text-sm border-collapse">
                    {block.headers.length > 0 && (
                      <thead>
                        <tr className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
                          {block.headers.map((header, hIdx) => (
                            <th
                              key={hIdx}
                              scope="col"
                              className="px-2.5 sm:px-3.5 py-2 font-display text-xs font-semibold text-slate-700 dark:text-slate-200"
                            >
                              <RichAcademicText text={header} />
                            </th>
                          ))}
                        </tr>
                      </thead>
                    )}
                    <tbody className="divide-y divide-slate-200 bg-white dark:divide-slate-800 dark:bg-slate-950/40">
                      {block.rows.map((row, rIdx) => (
                        <tr key={rIdx} className="hover:bg-slate-50/70 dark:hover:bg-slate-900/50">
                          {row.map((cell, cIdx) => (
                            <td
                              key={cIdx}
                              className={`px-2.5 sm:px-3.5 py-2 align-top leading-relaxed text-slate-700 dark:text-slate-300 ${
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

          case 'keyTakeaways':
            return (
              <section
                key={block.id}
                id={block.id}
                className="scroll-mt-24 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 sm:p-4 dark:border-slate-800 dark:bg-slate-900/60"
              >
                <h2 className="font-display text-base sm:text-lg font-semibold text-slate-900 dark:text-white">
                  {block.title}
                </h2>
                <ul className="mt-2.5 space-y-2">
                  {block.points.map((pt, i) => (
                    <li
                      key={i}
                      className="flex items-start gap-2 text-xs sm:text-sm leading-relaxed text-slate-700 dark:text-slate-300"
                    >
                      <CheckCircle2
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400"
                        aria-hidden="true"
                      />
                      <span>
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
      className={`scroll-mt-24 rounded-xl border p-3.5 sm:p-4 ${styles.wrapper}`}
    >
      <div className={`flex items-center gap-2 font-display text-sm sm:text-base font-semibold ${styles.title}`}>
        {styles.icon}
        <span>{block.title}</span>
      </div>
      <RichAcademicText
        text={block.text}
        asBlock
        className="mt-2 text-xs sm:text-sm text-slate-700 dark:text-slate-200"
      />
    </aside>
  );
}

const CHART_COLORS = ['#4338CA', '#059669', '#D97706', '#0284C7', '#DC2626'];

function DataChartBlock({ block }: { block: Extract<ContentBlock, { type: 'chart' }> }) {
  const width = 620;
  const height = 270;
  const padL = 56;
  const padR = 24;
  const padT = 20;
  const padB = 54;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const allValues: number[] = [];
  for (const row of block.data) {
    for (const s of block.series) {
      const v = Number(row[s.key] ?? 0);
      if (Number.isFinite(v)) allValues.push(v);
    }
  }
  const maxVal = Math.max(...allValues, 1) * 1.15;
  const ticks = 4;
  const groupCount = Math.max(block.data.length, 1);
  const groupW = innerW / groupCount;

  return (
    <figure
      id={block.id}
      className="scroll-mt-28 rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900/70"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-white">
          {block.title}
        </p>
        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
          {block.series.map((s, idx) => (
            <span key={s.key} className="inline-flex items-center gap-1.5">
              <span
                className="inline-block h-2.5 w-2.5 rounded-sm"
                style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                aria-hidden="true"
              />
              <span>{s.label}</span>
            </span>
          ))}
        </div>
      </div>

      <div className="mt-4 overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full max-w-[660px] h-auto text-slate-500 dark:text-slate-400"
          role="img"
          aria-label={block.title}
        >
          {/* Y-axis gridlines */}
          {Array.from({ length: ticks + 1 }, (_, i) => {
            const val = (maxVal * i) / ticks;
            const py = padT + innerH - (val / maxVal) * innerH;
            return (
              <g key={i}>
                <line
                  x1={padL}
                  y1={py}
                  x2={padL + innerW}
                  y2={py}
                  stroke="currentColor"
                  strokeOpacity="0.16"
                  strokeWidth="1"
                />
                <text
                  x={padL - 8}
                  y={py + 3}
                  textAnchor="end"
                  className="fill-current text-[10px] font-mono"
                >
                  {val >= 10 ? Math.round(val) : Number(val.toFixed(1))}
                </text>
              </g>
            );
          })}

          {/* Baseline */}
          <line
            x1={padL}
            y1={padT + innerH}
            x2={padL + innerW}
            y2={padT + innerH}
            stroke="currentColor"
            strokeOpacity="0.5"
            strokeWidth="1.2"
          />

          {/* Bars or Lines */}
          {block.chartType === 'bar' ? (
            block.data.map((row, rIdx) => {
              const gx = padL + rIdx * groupW;
              const barGap = 4;
              const usableW = Math.min(groupW * 0.72, 92);
              const barW = Math.max(
                10,
                (usableW - barGap * (block.series.length - 1)) / Math.max(block.series.length, 1),
              );
              const startX = gx + (groupW - (barW * block.series.length + barGap * (block.series.length - 1))) / 2;

              return (
                <g key={rIdx}>
                  {block.series.map((s, sIdx) => {
                    const val = Number(row[s.key] ?? 0);
                    const bh = (Math.max(val, 0) / maxVal) * innerH;
                    const bx = startX + sIdx * (barW + barGap);
                    const by = padT + innerH - bh;
                    return (
                      <g key={s.key}>
                        <rect
                          x={bx}
                          y={by}
                          width={barW}
                          height={Math.max(bh, 1)}
                          rx="3"
                          fill={CHART_COLORS[sIdx % CHART_COLORS.length]}
                        />
                        <text
                          x={bx + barW / 2}
                          y={by - 4}
                          textAnchor="middle"
                          className="fill-slate-700 dark:fill-slate-200 text-[9px] font-mono font-semibold"
                        >
                          {Number(val.toFixed(1))}
                        </text>
                      </g>
                    );
                  })}
                  <text
                    x={gx + groupW / 2}
                    y={padT + innerH + 18}
                    textAnchor="middle"
                    className="fill-slate-700 dark:fill-slate-300 text-[10px] font-medium"
                  >
                    {String(row[block.xAxisKey] ?? '').slice(0, 18)}
                  </text>
                </g>
              );
            })
          ) : (
            <>
              {block.series.map((s, sIdx) => {
                const pathD = block.data
                  .map((row, rIdx) => {
                    const cx = padL + (rIdx + 0.5) * groupW;
                    const cy = padT + innerH - (Math.max(Number(row[s.key] ?? 0), 0) / maxVal) * innerH;
                    return `${rIdx === 0 ? 'M' : 'L'} ${cx.toFixed(1)} ${cy.toFixed(1)}`;
                  })
                  .join(' ');
                return (
                  <path
                    key={s.key}
                    d={pathD}
                    fill="none"
                    stroke={CHART_COLORS[sIdx % CHART_COLORS.length]}
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                );
              })}
              {block.data.map((row, rIdx) => (
                <text
                  key={rIdx}
                  x={padL + (rIdx + 0.5) * groupW}
                  y={padT + innerH + 18}
                  textAnchor="middle"
                  className="fill-slate-700 dark:fill-slate-300 text-[10px] font-medium"
                >
                  {String(row[block.xAxisKey] ?? '').slice(0, 18)}
                </text>
              ))}
            </>
          )}

          {block.xLabel && (
            <text
              x={padL + innerW / 2}
              y={height - 8}
              textAnchor="middle"
              className="fill-current text-[11px] font-medium"
            >
              {block.xLabel}
            </text>
          )}
          {block.yLabel && (
            <text
              x={14}
              y={padT + innerH / 2}
              textAnchor="middle"
              transform={`rotate(-90 14 ${padT + innerH / 2})`}
              className="fill-current text-[11px] font-medium"
            >
              {block.yLabel}
            </text>
          )}
        </svg>
      </div>
    </figure>
  );
}

function ProcessFlowBlock({ block }: { block: Extract<ContentBlock, { type: 'flow' }> }) {
  return (
    <figure
      id={block.id}
      className="scroll-mt-28 rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900/70"
    >
      <p className="font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-white">
        {block.title}
      </p>
      <ol className="mt-4 space-y-2.5">
        {block.steps.map((step, idx) => (
          <li key={idx} className="relative">
            <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 px-4 py-3 dark:border-slate-800 dark:bg-slate-950/50">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-display text-sm font-semibold text-indigo-700 dark:text-indigo-300">
                  {step.label}
                </span>
                {step.condition && (
                  <span className="font-mono-num text-[11px] text-slate-500 dark:text-slate-400">
                    {step.condition}
                  </span>
                )}
              </div>
              {step.detail && (
                <p className="mt-1 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
                  <RichAcademicText text={step.detail} />
                </p>
              )}
            </div>
            {idx < block.steps.length - 1 && (
              <div className="flex justify-center py-1 text-slate-400" aria-hidden="true">
                <ArrowDown className="h-3.5 w-3.5" />
              </div>
            )}
          </li>
        ))}
      </ol>
    </figure>
  );
}

interface ParsedMermaidGraph {
  nodes: Map<string, string>;
  edges: Array<{ from: string; to: string; label?: string }>;
}

function parseMermaidFlowchart(src: string): ParsedMermaidGraph {
  const nodes = new Map<string, string>();
  const edges: Array<{ from: string; to: string; label?: string }> = [];

  const extractNode = (token: string): string => {
    const clean = token.trim();
    const match = clean.match(/^([A-Za-z0-9_-]+)\s*(?:\["([^"]+)"\]|\[([^\]]+)\]|\("([^"]+)"\)|\(([^)]+)\)|\{"([^"]+)"\}|\{([^}]+)\})?$/);
    if (!match) return clean.replace(/[^A-Za-z0-9_-]/g, '');
    const id = match[1];
    const label = match[2] ?? match[3] ?? match[4] ?? match[5] ?? match[6] ?? match[7];
    if (label) {
      nodes.set(id, label.replace(/<br\s*\/?>/gi, ' · ').trim());
    } else if (!nodes.has(id)) {
      nodes.set(id, id);
    }
    return id;
  };

  for (const rawLine of src.split('\n')) {
    const line = rawLine.trim();
    if (
      !line ||
      line.startsWith('flowchart') ||
      line.startsWith('graph ') ||
      line.startsWith('%%') ||
      line.startsWith('style ') ||
      line.startsWith('classDef ') ||
      line.startsWith('subgraph') ||
      line === 'end'
    ) {
      continue;
    }

    const edgeMatch = line.match(/^(.+?)\s*--(?:>|\|([^|]+)\|->|->)\s*(.+)$/);
    if (edgeMatch) {
      const fromId = extractNode(edgeMatch[1]);
      const label = edgeMatch[2]?.trim();
      const toId = extractNode(edgeMatch[3]);
      if (fromId && toId) {
        edges.push({ from: fromId, to: toId, label });
      }
    } else {
      extractNode(line);
    }
  }

  return { nodes, edges };
}

function MermaidDiagramBlock({ block }: { block: Extract<ContentBlock, { type: 'mermaid' }> }) {
  const parsed = parseMermaidFlowchart(block.data);
  const childrenMap = new Map<string, Array<{ to: string; label?: string }>>();
  const incomingCount = new Map<string, number>();

  for (const id of parsed.nodes.keys()) {
    incomingCount.set(id, 0);
  }
  for (const e of parsed.edges) {
    const list = childrenMap.get(e.from) ?? [];
    list.push({ to: e.to, label: e.label });
    childrenMap.set(e.from, list);
    incomingCount.set(e.to, (incomingCount.get(e.to) ?? 0) + 1);
  }

  const roots = Array.from(parsed.nodes.keys()).filter((id) => (incomingCount.get(id) ?? 0) === 0);
  const primaryRoot = roots[0] ?? Array.from(parsed.nodes.keys())[0];

  // Build BFS layers for clean structured concept map rendering
  const layers: Array<Array<{ id: string; label: string; parentLabel?: string }>> = [];
  const visited = new Set<string>();
  if (primaryRoot) {
    let queue: Array<{ id: string; parentLabel?: string }> = roots.map((r) => ({ id: r }));
    while (queue.length > 0 && layers.length < 5) {
      const currentLayer: Array<{ id: string; label: string; parentLabel?: string }> = [];
      const nextQueue: Array<{ id: string; parentLabel?: string }> = [];
      for (const item of queue) {
        if (visited.has(item.id)) continue;
        visited.add(item.id);
        const label = parsed.nodes.get(item.id) ?? item.id;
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
  }

  return (
    <figure
      id={block.id}
      className="scroll-mt-28 rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900/70"
    >
      <p className="font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-white">
        {block.title}
      </p>

      {layers.length > 0 ? (
        <div className="mt-4 space-y-3 rounded-lg border border-slate-200/80 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/50">
          {layers.map((layer, lIdx) => (
            <div key={lIdx} className="space-y-2">
              {lIdx > 0 && (
                <div className="flex justify-center text-slate-400" aria-hidden="true">
                  <ArrowDown className="h-3.5 w-3.5" />
                </div>
              )}
              <div
                className={`grid gap-2.5 ${
                  layer.length === 1
                    ? 'grid-cols-1 max-w-md mx-auto'
                    : layer.length === 2
                      ? 'grid-cols-1 sm:grid-cols-2'
                      : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
                }`}
              >
                {layer.map((node) => (
                  <div
                    key={node.id}
                    className={`rounded-lg border px-3 py-2.5 text-center ${
                      lIdx === 0
                        ? 'border-indigo-300 bg-indigo-600 text-white dark:border-indigo-500 dark:bg-indigo-500 dark:text-slate-950'
                        : lIdx === 1
                          ? 'border-indigo-200 bg-indigo-50/80 text-indigo-950 dark:border-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-100'
                          : 'border-slate-200 bg-white text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                    }`}
                  >
                    {lIdx >= 2 && node.parentLabel && (
                      <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400 truncate mb-0.5">
                        {node.parentLabel}
                      </p>
                    )}
                    <p className="text-xs font-semibold leading-snug">{node.label}</p>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <pre className="mt-3 overflow-x-auto rounded-lg bg-slate-50 p-3 text-xs text-slate-700 dark:bg-slate-950 dark:text-slate-300">
          {block.data}
        </pre>
      )}

      {block.caption && (
        <figcaption className="mt-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
          <RichAcademicText text={block.caption} />
        </figcaption>
      )}
    </figure>
  );
}
