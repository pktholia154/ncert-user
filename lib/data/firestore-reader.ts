import firebaseConfig from '@/firebase-applet-config.json';
import type {
  BookDTO,
  ChapterFullDTO,
  ChapterSummaryDTO,
  ClassDTO,
  ContentBlock,
  EmblemSpec,
  ExerciseQuestionItem,
  ImportantCaseStudyItem,
  ImportantMcqItem,
  ImportantSubjectiveItem,
  MediumId,
  ModuleSeoMeta,
  ModuleSlug,
  QuizQuestion,
  QuizSetDTO,
  QuizTierId,
  RouteRegistryEntry,
  SearchHit,
  TaxonomyDTO,
} from '@/lib/types/curriculum';

export const FIRESTORE_DEFAULT_PROJECT = firebaseConfig.projectId || 'ncert-plus';
export const FIRESTORE_DEFAULT_BASE = `https://firestore.googleapis.com/v1/projects/${FIRESTORE_DEFAULT_PROJECT}/databases/(default)/documents`;

export const VALID_MEDIUM_IDS: readonly MediumId[] = ['en', 'hi'];
export const VALID_MODULE_SLUGS: readonly ModuleSlug[] = [
  'overview',
  'notes',
  'solutions',
  'important-questions',
  'quiz',
];

const MODULE_ALIAS_MAP: Record<string, ModuleSlug> = {
  overview: 'overview',
  notes: 'notes',
  'revision-notes': 'notes',
  solutions: 'solutions',
  'ncert-solutions': 'solutions',
  'important-questions': 'important-questions',
  quiz: 'quiz',
  'mcq-quiz': 'quiz',
};

export function isValidMedium(value: string): value is MediumId {
  return value === 'en' || value === 'hi';
}

export function isValidModuleSlug(value: string): value is ModuleSlug {
  return (VALID_MODULE_SLUGS as readonly string[]).includes(value);
}

export function normalizeModuleSlug(value: string): ModuleSlug | null {
  return MODULE_ALIAS_MAP[value.toLowerCase()] ?? null;
}

export function cleanText(value: unknown, fallback = ''): string {
  if (typeof value !== 'string') return fallback;
  return value.replace(/[ \t]+/g, ' ').trim();
}

export function cleanMultilineText(value: unknown, fallback = ''): string {
  if (typeof value !== 'string') return fallback;
  return value
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trimEnd())
    .join('\n')
    .trim();
}

/**
 * Recursively unwraps Firestore encoded nested 2D array wrappers
 * (`{ __fsNestedArray: true, items: [...] }`) into native JavaScript arrays
 * immediately upon document decoding.
 */
export function unwrapFirestoreNestedArrays(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(unwrapFirestoreNestedArrays);
  }
  if (value && typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    if (obj.__fsNestedArray === true && Array.isArray(obj.items)) {
      return obj.items.map(unwrapFirestoreNestedArrays);
    }
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj)) {
      out[k] = unwrapFirestoreNestedArrays(v);
    }
    return out;
  }
  return value;
}

/**
 * Decodes a Firestore REST Value object into plain JS values,
 * immediately unwrapping encoded nested 2D arrays (`__fsNestedArray`).
 */
export function decodeFirestoreValue(val: unknown): unknown {
  if (!val || typeof val !== 'object') return val;
  const obj = val as Record<string, unknown>;
  if ('stringValue' in obj) return obj.stringValue;
  if ('integerValue' in obj) return Number(obj.integerValue);
  if ('doubleValue' in obj) return Number(obj.doubleValue);
  if ('booleanValue' in obj) return Boolean(obj.booleanValue);
  if ('nullValue' in obj) return null;
  if ('timestampValue' in obj) return String(obj.timestampValue);
  if ('arrayValue' in obj) {
    const arr = (obj.arrayValue as { values?: unknown[] })?.values ?? [];
    return arr.map(decodeFirestoreValue);
  }
  if ('mapValue' in obj) {
    const fields = (obj.mapValue as { fields?: Record<string, unknown> })?.fields ?? {};
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = decodeFirestoreValue(v);
    }
    if (out.__fsNestedArray === true && Array.isArray(out.items)) {
      return out.items;
    }
    return out;
  }
  return unwrapFirestoreNestedArrays(val);
}

export function decodeFirestoreDoc(doc: {
  name?: string;
  fields?: Record<string, unknown>;
  updateTime?: string;
}): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (doc.name) {
    const parts = doc.name.split('/');
    out._docId = parts[parts.length - 1];
    out.id = parts[parts.length - 1];
  }
  if (doc.updateTime) {
    out._updateTime = doc.updateTime;
  }
  if (doc.fields) {
    for (const [k, v] of Object.entries(doc.fields)) {
      out[k] = decodeFirestoreValue(v);
    }
  }
  return unwrapFirestoreNestedArrays(out) as Record<string, unknown>;
}

/**
 * Unwraps Firestore `{ __fsNestedArray: true, items: [...] }` or native 2D table rows/headers.
 */
export function unwrapFsNestedRows(raw: unknown): string[][] {
  const unwrapped = unwrapFirestoreNestedArrays(raw);
  if (!Array.isArray(unwrapped)) return [];
  return unwrapped
    .map((entry) => {
      if (Array.isArray(entry)) {
        return entry.map((cell) => String(cell ?? ''));
      }
      if (
        entry &&
        typeof entry === 'object' &&
        'items' in entry &&
        Array.isArray((entry as { items?: unknown[] }).items)
      ) {
        return (entry as { items: unknown[] }).items.map((cell) => String(cell ?? ''));
      }
      if (typeof entry === 'string' || typeof entry === 'number') {
        return [String(entry)];
      }
      return [];
    })
    .filter((row) => row.length > 0);
}

export function unwrapFsNestedHeaderRows(raw: unknown): string[][] {
  const unwrapped = unwrapFirestoreNestedArrays(raw);
  if (!Array.isArray(unwrapped) || unwrapped.length === 0) return [];
  const first = unwrapped[0];
  if (
    Array.isArray(first) ||
    (first &&
      typeof first === 'object' &&
      'items' in first &&
      Array.isArray((first as { items?: unknown[] }).items))
  ) {
    return unwrapFsNestedRows(unwrapped);
  }
  return [unwrapped.map((h) => String(h ?? ''))];
}

export function unwrapFsNestedHeaders(raw: unknown): string[] {
  const rows = unwrapFsNestedHeaderRows(raw);
  return rows[0] ?? [];
}

export const CONTENT_REVALIDATE_SECONDS = 900;

async function fetchJsonWithTimeout<T>(
  url: string,
  init: RequestInit & { next?: { revalidate?: number | false } },
  timeoutMs = 15000,
): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      ...init,
      signal: controller.signal,
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchDefaultDocByPath(
  relativeDocPath: string,
): Promise<Record<string, unknown> | null> {
  const cleanPath = relativeDocPath.replace(/^\/+/, '');
  const url = `${FIRESTORE_DEFAULT_BASE}/${cleanPath}`;
  const json = await fetchJsonWithTimeout<{
    name?: string;
    fields?: Record<string, unknown>;
    updateTime?: string;
  }>(url, {
    next: { revalidate: CONTENT_REVALIDATE_SECONDS },
  });
  return json ? decodeFirestoreDoc(json) : null;
}

async function runDefaultQuery(
  collectionId: string,
  fieldPath: string,
  stringValue: string,
  limit = 200,
): Promise<Array<Record<string, unknown>>> {
  const rows = await fetchJsonWithTimeout<
    Array<{
      document?: { name?: string; fields?: Record<string, unknown>; updateTime?: string };
    }>
  >(`${FIRESTORE_DEFAULT_BASE}:runQuery`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId }],
        where: {
          fieldFilter: {
            field: { fieldPath },
            op: 'EQUAL',
            value: { stringValue },
          },
        },
        limit,
      },
    }),
    next: { revalidate: CONTENT_REVALIDATE_SECONDS },
  });
  if (!Array.isArray(rows)) return [];
  return rows
    .filter((r): r is { document: { name?: string; fields?: Record<string, unknown>; updateTime?: string } } =>
      Boolean(r.document),
    )
    .map((r) => decodeFirestoreDoc(r.document));
}

const PALETTES: readonly EmblemSpec['palette'][] = [
  'emerald',
  'indigo',
  'sky',
  'amber',
  'violet',
  'teal',
  'rose',
  'slate',
];

function inferSubjectEmblem(subjectSlug: string, gradeNumber: number, fallbackIdx: number): EmblemSpec {
  const s = subjectSlug.toLowerCase();
  if (s.includes('science') || s.includes('chemistry')) {
    return { code: `S${gradeNumber}`, palette: 'emerald', motif: 'flask' };
  }
  if (s.includes('physics')) {
    return { code: `P${gradeNumber}`, palette: 'sky', motif: 'prism' };
  }
  if (s.includes('bio')) {
    return { code: `B${gradeNumber}`, palette: 'teal', motif: 'dna' };
  }
  if (s.includes('math')) {
    return { code: `M${gradeNumber}`, palette: 'indigo', motif: 'formula' };
  }
  if (s.includes('social') || s.includes('history') || s.includes('geo') || s.includes('polity')) {
    return { code: `SS${gradeNumber}`, palette: 'amber', motif: 'globe' };
  }
  if (s.includes('english') || s.includes('hindi')) {
    return { code: `L${gradeNumber}`, palette: 'violet', motif: 'book' };
  }
  return {
    code: `${s.slice(0, 1).toUpperCase() || 'N'}${gradeNumber}`,
    palette: PALETTES[fallbackIdx % PALETTES.length],
    motif: 'atom',
  };
}

function inferClassEmblem(gradeNumber: number): EmblemSpec {
  const paletteByGrade: Record<number, EmblemSpec['palette']> = {
    6: 'teal',
    7: 'emerald',
    8: 'sky',
    9: 'amber',
    10: 'indigo',
    11: 'violet',
    12: 'rose',
  };
  const motifByGrade: Record<number, EmblemSpec['motif']> = {
    6: 'flask',
    7: 'dna',
    8: 'globe',
    9: 'compass',
    10: 'formula',
    11: 'prism',
    12: 'atom',
  };
  return {
    code: String(gradeNumber).padStart(2, '0'),
    palette: paletteByGrade[gradeNumber] ?? 'indigo',
    motif: motifByGrade[gradeNumber] ?? 'book',
  };
}

function mapDifficultyTier(raw: unknown): QuizTierId {
  const s = String(raw ?? '').toLowerCase();
  if (s.includes('easy') || s.includes('foundation') || s.includes('basic')) return 'foundation';
  if (s.includes('hots') || s.includes('hard') || s.includes('competitive') || s.includes('adv')) {
    return 'competitive';
  }
  return 'board';
}

function extractModuleSeo(doc: Record<string, unknown> | null): ModuleSeoMeta | undefined {
  if (!doc || !doc.seo || typeof doc.seo !== 'object') return undefined;
  const seo = doc.seo as Record<string, unknown>;
  return {
    metaTitle: typeof seo.metaTitle === 'string' ? cleanText(seo.metaTitle) : undefined,
    metaDescription: typeof seo.metaDescription === 'string' ? cleanText(seo.metaDescription) : undefined,
    h1: typeof seo.h1 === 'string' ? cleanText(seo.h1) : undefined,
    canonicalUrl: typeof seo.canonicalUrl === 'string' ? seo.canonicalUrl : undefined,
  };
}

/**
 * Normalizes any real Firestore `(default)` contentBlock into our strongly typed ContentBlock union.
 */
export function normalizeFirestoreBlocks(rawBlocks: unknown, idPrefix: string): ContentBlock[] {
  const decodedBlocks = unwrapFirestoreNestedArrays(rawBlocks);
  if (!Array.isArray(decodedBlocks)) return [];
  const blocks: ContentBlock[] = [];

  decodedBlocks.forEach((raw, idx) => {
    if (!raw || typeof raw !== 'object') return;
    const b = raw as Record<string, unknown>;
    const type = String(b.type ?? '').toLowerCase();
    const id =
      typeof b.anchorId === 'string' && b.anchorId.trim()
        ? b.anchorId.trim()
        : `${idPrefix}-b${idx + 1}`;

    switch (type) {
      case 'heading': {
        const text = cleanText(b.text);
        if (!text) return;
        const rawLevel = Number(b.level);
        const level: 2 | 3 | 4 = rawLevel === 4 ? 4 : rawLevel === 3 ? 3 : 2;
        blocks.push({ id, type: 'heading', level, text });
        return;
      }

      case 'para':
      case 'paragraph': {
        const text = cleanMultilineText(b.text);
        if (!text) return;
        blocks.push({ id, type: 'paragraph', text });
        return;
      }

      case 'list': {
        const items = Array.isArray(b.items)
          ? b.items.map((item) => cleanMultilineText(item)).filter(Boolean)
          : [];
        if (items.length === 0) return;
        blocks.push({ id, type: 'list', ordered: Boolean(b.ordered), items });
        return;
      }

      case 'leadin_list':
      case 'leadinlist': {
        const rawItems = Array.isArray(b.items) ? b.items : [];
        const items = rawItems
          .filter((it): it is Record<string, unknown> => Boolean(it && typeof it === 'object'))
          .map((it) => ({
            leadin: cleanText(it.leadin ?? it.title ?? ''),
            text: cleanMultilineText(it.text ?? it.detail ?? ''),
          }))
          .filter((it) => it.leadin || it.text);
        if (items.length === 0) return;
        blocks.push({ id, type: 'leadinList', ordered: Boolean(b.ordered), items });
        return;
      }

      case 'table': {
        const headerRows = unwrapFsNestedHeaderRows(b.headers);
        const headers = headerRows[0] ?? [];
        const rows = unwrapFsNestedRows(b.rows);
        if (headers.length === 0 && rows.length === 0) return;
        blocks.push({
          id,
          type: 'comparisonTable',
          title: cleanText(b.title, ''),
          headers,
          headerRows: headerRows.length > 0 ? headerRows : undefined,
          rows,
        });
        return;
      }

      case 'callout': {
        const text = cleanMultilineText(b.text);
        const title = cleanText(b.title, 'Key Note');
        if (!text && !title) return;
        const rawVar = String(b.variant ?? 'note').toLowerCase();
        const variant =
          rawVar === 'exam_trap' ||
          rawVar === 'tip' ||
          rawVar === 'warning' ||
          rawVar === 'activity' ||
          rawVar === 'theorem' ||
          rawVar === 'example'
            ? rawVar
            : 'note';
        blocks.push({ id, type: 'callout', variant, title, text });
        return;
      }

      case 'chart': {
        const series = Array.isArray(b.series)
          ? b.series
              .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
              .map((s) => ({
                key: String(s.key ?? ''),
                label: cleanText(s.label ?? s.key ?? ''),
              }))
              .filter((s) => s.key)
          : [];
        const data = Array.isArray(b.data)
          ? b.data
              .filter((d): d is Record<string, unknown> => Boolean(d && typeof d === 'object'))
              .map((d) => {
                const row: Record<string, string | number> = {};
                for (const [k, v] of Object.entries(d)) {
                  if (typeof v === 'number' || typeof v === 'string') row[k] = v;
                }
                return row;
              })
          : [];
        if (series.length === 0 || data.length === 0) return;
        const rawChartType = String(b.chartType ?? 'bar').toLowerCase();
        const chartType: 'bar' | 'line' | 'area' | 'scatter' =
          rawChartType === 'line' || rawChartType === 'area' || rawChartType === 'scatter'
            ? rawChartType
            : 'bar';
        blocks.push({
          id,
          type: 'chart',
          title: cleanText(b.title, 'Data Comparison'),
          chartType,
          xAxisKey: String(b.xAxisKey ?? Object.keys(data[0])[0] ?? 'label'),
          xLabel: cleanText(b.xLabel),
          yLabel: cleanText(b.yLabel),
          series,
          data,
        });
        return;
      }

      case 'plot': {
        const parseDomain = (rawDom: unknown, fallback: [number, number]): [number, number] => {
          if (Array.isArray(rawDom) && rawDom.length >= 2) {
            const min = Number(rawDom[0]);
            const max = Number(rawDom[1]);
            if (Number.isFinite(min) && Number.isFinite(max) && max > min) {
              return [min, max];
            }
          }
          return fallback;
        };
        const rawExprs = Array.isArray(b.expressions) ? b.expressions : [];
        const expressions = rawExprs
          .filter((e): e is Record<string, unknown> => Boolean(e && typeof e === 'object'))
          .map((e) => ({
            fn: String(e.fn ?? '').trim(),
            label: typeof e.label === 'string' ? cleanText(e.label) : undefined,
            color: typeof e.color === 'string' ? e.color.trim() : undefined,
          }))
          .filter((e) => e.fn.length > 0);
        if (expressions.length === 0) return;
        blocks.push({
          id,
          type: 'plot',
          title: cleanText(b.title, 'Function Plot'),
          caption: typeof b.caption === 'string' ? cleanText(b.caption) : undefined,
          xDomain: parseDomain(b.xDomain, [-10, 10]),
          yDomain: parseDomain(b.yDomain, [-10, 10]),
          xLabel: typeof b.xLabel === 'string' ? cleanText(b.xLabel) : undefined,
          yLabel: typeof b.yLabel === 'string' ? cleanText(b.yLabel) : undefined,
          expressions,
        });
        return;
      }

      case 'flow': {
        const steps = Array.isArray(b.steps)
          ? b.steps
              .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
              .map((s) => ({
                label: cleanText(s.label ?? s.title ?? ''),
                detail: cleanMultilineText(s.detail ?? s.text ?? ''),
                condition: typeof s.condition === 'string' ? cleanText(s.condition) : undefined,
              }))
              .filter((s) => s.label || s.detail)
          : [];
        if (steps.length === 0) return;
        blocks.push({
          id,
          type: 'flow',
          title: cleanText(b.title, 'Process Flow'),
          steps,
        });
        return;
      }

      case 'mermaid': {
        const data = typeof b.data === 'string' ? b.data.trim() : '';
        if (!data) return;
        blocks.push({
          id,
          type: 'mermaid',
          title: cleanText(b.title, 'Concept Flow Diagram'),
          caption: typeof b.caption === 'string' ? cleanText(b.caption) : undefined,
          data,
        });
        return;
      }

      case 'svg': {
        const svgMarkup = typeof b.data === 'string' ? b.data.trim() : '';
        if (!svgMarkup.includes('<svg')) return;
        blocks.push({
          id,
          type: 'inlineSvg',
          title: cleanText(b.title, 'Scientific Diagram'),
          caption: typeof b.caption === 'string' ? cleanText(b.caption) : undefined,
          svgMarkup,
        });
        return;
      }

      case 'smiles': {
        const data = typeof b.data === 'string' ? b.data.trim() : '';
        if (!data) return;
        blocks.push({
          id,
          type: 'smiles',
          title: cleanText(b.title, 'Molecular Structure'),
          caption: typeof b.caption === 'string' ? cleanText(b.caption) : undefined,
          data,
        });
        return;
      }

      case 'html5': {
        const data = typeof b.data === 'string' ? b.data.trim() : '';
        if (!data) return;
        const rawHeight = Number(b.height);
        const height = Number.isFinite(rawHeight)
          ? Math.min(Math.max(Math.round(rawHeight), 120), 800)
          : 260;
        blocks.push({
          id,
          type: 'html5',
          title: cleanText(b.title, 'Interactive Visual'),
          caption: typeof b.caption === 'string' ? cleanText(b.caption) : undefined,
          height,
          data,
        });
        return;
      }

      case 'math':
      case 'formula': {
        const latex = String(b.latex ?? b.formula ?? '').trim();
        if (!latex) return;
        blocks.push({
          id,
          type: 'math',
          title: cleanText(b.title, 'Formula'),
          latex,
          explanation: cleanMultilineText(b.explanation ?? b.text ?? ''),
        });
        return;
      }
    }
  });

  return blocks;
}

/**
 * Fetches 100% REAL curriculum taxonomy directly from `ncert-plus` `(default)` Firestore.
 * Combines `taxonomy` (`where medium == {medium}`) and published `chapters` (`where status == 'published'`)
 * plus real quiz counts from `chapters/{id}/modules/mcq-quiz`.
 */
export async function getTaxonomyByMedium(medium: MediumId): Promise<TaxonomyDTO> {
  const isHi = medium === 'hi';
  const [taxonomyDocs, publishedChapterDocs] = await Promise.all([
    runDefaultQuery('taxonomy', 'medium', medium, 200),
    runDefaultQuery('chapters', 'status', 'published', 300),
  ]);

  const chapterMetaById = new Map<string, Record<string, unknown>>();
  for (const chDoc of publishedChapterDocs) {
    const docId = String(chDoc.id ?? chDoc._docId ?? '');
    if (docId) chapterMetaById.set(docId, chDoc);
  }

  // Collect all chapterIds across this medium to fetch real MCQ quiz counts in parallel
  const allChapterIds: string[] = [];
  for (const taxDoc of taxonomyDocs) {
    const booksObj = (taxDoc.books && typeof taxDoc.books === 'object'
      ? taxDoc.books
      : {}) as Record<string, unknown>;
    for (const bookVal of Object.values(booksObj)) {
      if (!bookVal || typeof bookVal !== 'object') continue;
      const chaptersObj = ((bookVal as Record<string, unknown>).chapters ?? {}) as Record<
        string,
        unknown
      >;
      for (const [chKey, chVal] of Object.entries(chaptersObj)) {
        const cid =
          chVal && typeof chVal === 'object' && typeof (chVal as Record<string, unknown>).chapterId === 'string'
            ? String((chVal as Record<string, unknown>).chapterId)
            : chKey;
        if (cid) allChapterIds.push(cid);
      }
    }
  }

  // Fetch real mcq-quiz counts from `(default)/chapters/{id}/modules/mcq-quiz`
  const quizCountsByChapter = new Map<string, number>();
  const uniqueIds = Array.from(new Set(allChapterIds));
  await Promise.all(
    uniqueIds.map(async (cid) => {
      const mcqDoc = await fetchDefaultDocByPath(`chapters/${encodeURIComponent(cid)}/modules/mcq-quiz`);
      if (mcqDoc) {
        const count =
          typeof mcqDoc.totalQuestions === 'number'
            ? mcqDoc.totalQuestions
            : Array.isArray(mcqDoc.quizzes)
              ? mcqDoc.quizzes.reduce((sum: number, qz: unknown) => {
                  const qs = (qz as { questions?: unknown[] })?.questions;
                  return sum + (Array.isArray(qs) ? qs.length : 0);
                }, 0)
              : 0;
        quizCountsByChapter.set(cid, count);
      }
    }),
  );

  // Group taxonomy docs by classSlug
  const classesMap = new Map<
    string,
    {
      classSlug: string;
      classLabel: string;
      gradeNumber: number;
      books: BookDTO[];
      updatedAt: string;
    }
  >();

  let latestUpdatedAt = '';

  taxonomyDocs.forEach((taxDoc, docIdx) => {
    const classSlug = String(taxDoc.classSlug ?? '').toLowerCase();
    if (!classSlug) return;
    const gradeMatch = classSlug.match(/\d+/);
    const gradeNumber = gradeMatch ? Number(gradeMatch[0]) : 6;
    const classLabel = cleanText(taxDoc.classLabel, `Class ${gradeNumber}`);
    const subjectSlug = String(taxDoc.subjectSlug ?? 'subject').toLowerCase();
    const subjectName = cleanText(taxDoc.subjectGeneric, subjectSlug);
    const docUpdatedAt =
      typeof taxDoc.updatedAt === 'string'
        ? taxDoc.updatedAt
        : typeof taxDoc._updateTime === 'string'
          ? taxDoc._updateTime
          : new Date().toISOString();

    if (!latestUpdatedAt || docUpdatedAt > latestUpdatedAt) {
      latestUpdatedAt = docUpdatedAt;
    }

    if (!classesMap.has(classSlug)) {
      classesMap.set(classSlug, {
        classSlug,
        classLabel,
        gradeNumber,
        books: [],
        updatedAt: docUpdatedAt,
      });
    }
    const classBucket = classesMap.get(classSlug)!;
    if (docUpdatedAt > classBucket.updatedAt) classBucket.updatedAt = docUpdatedAt;

    const booksObj = (taxDoc.books && typeof taxDoc.books === 'object'
      ? taxDoc.books
      : {}) as Record<string, unknown>;

    const bookEntries = Object.entries(booksObj);
    bookEntries.forEach(([bookKey, bookRaw], bIdx) => {
      if (!bookRaw || typeof bookRaw !== 'object') return;
      const b = bookRaw as Record<string, unknown>;
      const bookCode = String(b.bookCode ?? bookKey).toLowerCase();
      const bookTitle = cleanText(b.bookTitle, subjectName);
      const chaptersObj = (b.chapters && typeof b.chapters === 'object'
        ? b.chapters
        : {}) as Record<string, unknown>;

      // If a class+subject has a single book, route slug = subjectSlug (matches DB canonicalUrl `/class-6/science/...`);
      // if multiple books share the same subjectSlug, use `${subjectSlug}-${bookCode}` for secondary books.
      const bookRouteSlug = bookEntries.length === 1 ? subjectSlug : `${subjectSlug}-${bookCode}`;

      const chapters: ChapterSummaryDTO[] = Object.entries(chaptersObj)
        .filter(([, chRaw]) => Boolean(chRaw && typeof chRaw === 'object'))
        .map(([chKey, chRaw]) => {
          const ch = chRaw as Record<string, unknown>;
          const chapterId = String(ch.chapterId ?? chKey);
          const fullMeta = chapterMetaById.get(chapterId);
          const chapterNumber = Number(ch.chapterNumber ?? fullMeta?.chapterNumber ?? 1);
          const chapterSlug = String(
            ch.slug ?? fullMeta?.currentSlug ?? `chapter-${chapterNumber}`,
          ).toLowerCase();
          const title = cleanText(ch.title ?? fullMeta?.title, `Chapter ${chapterNumber}`);
          const shortDescription = cleanText(
            fullMeta?.quickSummaryPlain,
            `${bookTitle} ${classLabel} ${subjectName} — Chapter ${chapterNumber}: ${title}.`,
          );
          const availableModules = Array.isArray(ch.availableModules)
            ? ch.availableModules.map(String)
            : Array.isArray(fullMeta?.availableModules)
              ? (fullMeta.availableModules as unknown[]).map(String)
              : ['revision-notes', 'ncert-solutions', 'important-questions', 'mcq-quiz'];
          const quizCount = quizCountsByChapter.get(chapterId) ?? 0;
          const chUpdatedAt =
            typeof ch.updatedAt === 'string'
              ? ch.updatedAt
              : typeof fullMeta?.updatedAt === 'string'
                ? String(fullMeta.updatedAt)
                : docUpdatedAt;

          const blockCount = Array.isArray(fullMeta?.contentBlocks)
            ? (fullMeta.contentBlocks as unknown[]).length
            : 12;
          const estimatedMinutes = Math.max(10, Math.min(45, Math.round(blockCount * 1.5)));

          return {
            id: chapterId,
            chapterKey: chapterId,
            number: chapterNumber,
            chapterSlug,
            title,
            shortDescription,
            estimatedMinutes,
            quizCount,
            availableTiers: ['foundation', 'board', 'competitive'] as QuizTierId[],
            availableModules,
            medium,
            classSlug,
            className: classLabel,
            subjectSlug: bookRouteSlug,
            subjectName,
            bookTitle,
            bookCode,
            updatedAt: chUpdatedAt,
          };
        })
        .sort((a, b) => a.number - b.number);

      if (chapters.length === 0) return;

      const totalBookQuizzes = chapters.reduce((acc, c) => acc + c.quizCount, 0);
      classBucket.books.push({
        id: `${medium}_${classSlug}_${bookCode}`,
        slug: bookRouteSlug,
        bookCode,
        title: `${bookTitle} — ${subjectName}`,
        subjectName,
        subjectCategory: subjectName,
        ncertCode: `NCERT · ${bookCode.toUpperCase()}`,
        description: `Official NCERT ${classLabel} ${subjectName} (${bookTitle}) syllabus with chapter overviews, revision notes, NCERT solutions, important questions, and MCQs.`,
        chapterCount: chapters.length,
        quizCount: totalBookQuizzes,
        emblem: inferSubjectEmblem(subjectSlug, gradeNumber, docIdx + bIdx),
        chapters,
        updatedAt: docUpdatedAt,
      });
    });
  });

  const classes: ClassDTO[] = Array.from(classesMap.values())
    .sort((a, b) => a.gradeNumber - b.gradeNumber)
    .map((bucket) => {
      const books = bucket.books.sort((a, b) => a.subjectName.localeCompare(b.subjectName));
      const subjects = Array.from(new Set(books.map((b) => b.subjectName)));
      const chapterCount = books.reduce((s, b) => s + b.chapterCount, 0);
      const quizCount = books.reduce((s, b) => s + b.quizCount, 0);
      return {
        id: `${medium}_${bucket.classSlug}`,
        slug: bucket.classSlug,
        gradeNumber: bucket.gradeNumber,
        name: bucket.classLabel,
        tagline: `CBSE & NCERT ${bucket.classLabel} Curriculum`,
        overview: `Structured NCERT ${bucket.classLabel} study library for ${subjects.join(', ')} with chapter overviews, revision notes, textbook solutions, and MCQ quizzes.`,
        bookCount: books.length,
        chapterCount,
        quizCount,
        emblem: inferClassEmblem(bucket.gradeNumber),
        subjects,
        books,
        updatedAt: bucket.updatedAt,
      };
    });

  const stats = {
    classes: classes.length,
    books: classes.reduce((s, c) => s + c.bookCount, 0),
    chapters: classes.reduce((s, c) => s + c.chapterCount, 0),
    quizzes: classes.reduce((s, c) => s + c.quizCount, 0),
  };

  return {
    medium,
    label: isHi ? 'Hindi Medium' : 'English Medium',
    nativeLabel: isHi ? 'हिन्दी माध्यम' : 'English Medium',
    locale: isHi ? 'hi-IN' : 'en-IN',
    source: 'firestore-default',
    updatedAt: latestUpdatedAt || new Date().toISOString(),
    stats,
    classes,
  };
}

export async function getClassDetails(
  medium: MediumId,
  classSlug: string,
): Promise<{ taxonomy: TaxonomyDTO; classItem: ClassDTO } | null> {
  const taxonomy = await getTaxonomyByMedium(medium);
  const classItem = taxonomy.classes.find((c) => c.slug === classSlug);
  if (!classItem || classItem.books.length === 0) return null;
  return { taxonomy, classItem };
}

export async function getBookDetails(
  medium: MediumId,
  classSlug: string,
  subjectSlug: string,
): Promise<{ taxonomy: TaxonomyDTO; classItem: ClassDTO; book: BookDTO } | null> {
  const data = await getClassDetails(medium, classSlug);
  if (!data) return null;
  const book = data.classItem.books.find(
    (b) => b.slug === subjectSlug || b.bookCode === subjectSlug,
  );
  if (!book || book.chapters.length === 0) return null;
  return { ...data, book };
}

/**
 * Fetches complete real chapter content + all 4 module subcollection documents
 * (`revision-notes`, `ncert-solutions`, `important-questions`, `mcq-quiz`)
 * directly from `ncert-plus` `(default)` Firestore.
 */
export async function getChapterFull(
  medium: MediumId,
  classSlug: string,
  subjectSlug: string,
  chapterSlug: string,
): Promise<{
  taxonomy: TaxonomyDTO;
  classItem: ClassDTO;
  book: BookDTO;
  chapter: ChapterFullDTO;
  prevChapter: ChapterSummaryDTO | null;
  nextChapter: ChapterSummaryDTO | null;
} | null> {
  const bookData = await getBookDetails(medium, classSlug, subjectSlug);
  if (!bookData) return null;

  const idx = bookData.book.chapters.findIndex((c) => c.chapterSlug === chapterSlug);
  if (idx === -1) return null;

  const summary = bookData.book.chapters[idx];
  const chapterId = summary.id;
  const encId = encodeURIComponent(chapterId);

  const [chapterDoc, notesDoc, solutionsDoc, importantDoc, mcqDoc] = await Promise.all([
    fetchDefaultDocByPath(`chapters/${encId}`),
    fetchDefaultDocByPath(`chapters/${encId}/modules/revision-notes`),
    fetchDefaultDocByPath(`chapters/${encId}/modules/ncert-solutions`),
    fetchDefaultDocByPath(`chapters/${encId}/modules/important-questions`),
    fetchDefaultDocByPath(`chapters/${encId}/modules/mcq-quiz`),
  ]);

  if (!chapterDoc) return null;

  // 1. Overview module blocks (from main chapter doc; quickSummary renders once in the Overview header)
  const overviewBlocks: ContentBlock[] = [];
  const quickSummary = cleanText(chapterDoc.quickSummaryPlain, summary.shortDescription);
  overviewBlocks.push(...normalizeFirestoreBlocks(chapterDoc.contentBlocks, 'ov'));
  if (typeof chapterDoc.examWeightageHint === 'string' && chapterDoc.examWeightageHint.trim()) {
    overviewBlocks.push({
      id: 'exam-weightage-hint',
      type: 'callout',
      variant: 'tip',
      title: 'CBSE Exam Weightage & Assessment Focus',
      text: cleanMultilineText(chapterDoc.examWeightageHint),
    });
  }

  // 2. Revision Notes module blocks (from `modules/revision-notes`)
  const notesBlocks: ContentBlock[] = [];
  if (notesDoc) {
    if (typeof notesDoc.quickSummaryPlain === 'string' && notesDoc.quickSummaryPlain.trim()) {
      notesBlocks.push({
        id: 'notes-summary',
        type: 'answerBox',
        heading: 'Revision Summary',
        summary: cleanText(notesDoc.quickSummaryPlain),
      });
    }
    if (Array.isArray(notesDoc.tldrPointsMd) && notesDoc.tldrPointsMd.length > 0) {
      notesBlocks.push({
        id: 'notes-tldr',
        type: 'keyTakeaways',
        title: 'Key Revision Takeaways (TL;DR)',
        points: notesDoc.tldrPointsMd.map((p) => cleanMultilineText(p)).filter(Boolean),
      });
    }
    if (Array.isArray(notesDoc.sections)) {
      notesDoc.sections.forEach((secRaw, sIdx) => {
        if (!secRaw || typeof secRaw !== 'object') return;
        const sec = secRaw as Record<string, unknown>;
        const secAnchor =
          typeof sec.anchorId === 'string' && sec.anchorId.trim()
            ? sec.anchorId.trim()
            : `notes-sec-${sIdx + 1}`;
        const secHeading = cleanText(sec.heading, `Section ${sIdx + 1}`);
        notesBlocks.push({
          id: secAnchor,
          type: 'heading',
          level: 2,
          text: secHeading,
        });
        notesBlocks.push(...normalizeFirestoreBlocks(sec.blocks, `${secAnchor}`));
      });
    }
    if (Array.isArray(notesDoc.glossary) && notesDoc.glossary.length > 0) {
      const glossaryItems = notesDoc.glossary
        .filter((g): g is Record<string, unknown> => Boolean(g && typeof g === 'object'))
        .map((g) => ({
          term: cleanText(g.term),
          slug: cleanText(g.slug),
          definitionPlain: cleanMultilineText(g.definitionPlain),
        }))
        .filter((g) => g.term && g.definitionPlain);
      if (glossaryItems.length > 0) {
        notesBlocks.push({
          id: 'chapter-glossary',
          type: 'glossaryList',
          title: `Chapter Glossary (${glossaryItems.length} Key Terms)`,
          items: glossaryItems,
        });
      }
    }
  }

  // 3. NCERT Solutions module blocks (from `modules/ncert-solutions`)
  const solutionsBlocks: ContentBlock[] = [];
  if (solutionsDoc) {
    if (typeof solutionsDoc.quickSummaryPlain === 'string' && solutionsDoc.quickSummaryPlain.trim()) {
      solutionsBlocks.push({
        id: 'solutions-summary',
        type: 'answerBox',
        heading: `NCERT Textbook Solutions (${Number(solutionsDoc.totalQuestions ?? 0) || ''} Solved Questions)`.replace(
          '() ',
          '',
        ),
        summary: cleanText(solutionsDoc.quickSummaryPlain),
      });
    }
    if (Array.isArray(solutionsDoc.exercises)) {
      solutionsDoc.exercises.forEach((exRaw, exIdx) => {
        if (!exRaw || typeof exRaw !== 'object') return;
        const ex = exRaw as Record<string, unknown>;
        const exId =
          typeof ex.anchorId === 'string' && ex.anchorId.trim()
            ? ex.anchorId.trim()
            : `exercise-${exIdx + 1}`;
        const rawQs = Array.isArray(ex.questions) ? ex.questions : [];
        const questions: ExerciseQuestionItem[] = rawQs
          .filter((q): q is Record<string, unknown> => Boolean(q && typeof q === 'object'))
          .map((q, qIdx) => ({
            qId: String(q.qId ?? `${exId}-q${qIdx + 1}`),
            anchorId: typeof q.anchorId === 'string' ? q.anchorId : undefined,
            questionNo: String(q.questionNo ?? qIdx + 1),
            marks: typeof q.marks === 'number' ? q.marks : undefined,
            questionMd: cleanMultilineText(q.questionMd),
            answerBlocks: normalizeFirestoreBlocks(q.answerBlocks, `${exId}-q${qIdx + 1}`),
          }))
          .filter((q) => q.questionMd || q.answerBlocks.length > 0);

        if (questions.length > 0) {
          solutionsBlocks.push({
            id: exId,
            type: 'exerciseGroup',
            groupTitle: cleanText(ex.groupTitle, `Exercise ${exIdx + 1}`),
            groupType: typeof ex.groupType === 'string' ? ex.groupType : undefined,
            pageNumber: typeof ex.pageNumber === 'number' ? ex.pageNumber : undefined,
            questions,
          });
        }
      });
    }
  }

  // 4. Important Questions module blocks (from `modules/important-questions`)
  const importantBlocks: ContentBlock[] = [];
  if (importantDoc) {
    if (typeof importantDoc.quickSummaryPlain === 'string' && importantDoc.quickSummaryPlain.trim()) {
      const counts = (importantDoc.summaryCounts ?? {}) as Record<string, unknown>;
      const totalItems = typeof counts.totalItems === 'number' ? counts.totalItems : null;
      importantBlocks.push({
        id: 'important-summary',
        type: 'answerBox',
        heading: totalItems
          ? `CBSE Exam Question Bank (${totalItems} Curated Questions)`
          : 'CBSE Exam Question Bank',
        summary: cleanText(importantDoc.quickSummaryPlain),
      });
    }

    // Type 1: Competency MCQs
    if (Array.isArray(importantDoc.type1Mcqs) && importantDoc.type1Mcqs.length > 0) {
      const items: ImportantMcqItem[] = importantDoc.type1Mcqs
        .filter((m): m is Record<string, unknown> => Boolean(m && typeof m === 'object'))
        .map((m, mIdx) => {
          const meta = (m.meta && typeof m.meta === 'object' ? m.meta : {}) as Record<string, unknown>;
          return {
            qId: String(m.qId ?? `iq-mcq-${mIdx + 1}`),
            anchorId: typeof m.anchorId === 'string' ? m.anchorId : undefined,
            mcqSubtype: typeof m.mcqSubtype === 'string' ? m.mcqSubtype : undefined,
            topic: typeof meta.topic === 'string' ? cleanText(meta.topic) : undefined,
            difficulty: typeof meta.difficulty === 'string' ? cleanText(meta.difficulty) : undefined,
            source: typeof meta.source === 'string' ? cleanText(meta.source) : undefined,
            stimulusBlocks: normalizeFirestoreBlocks(m.stimulusBlocks, `iq-mcq-stim-${mIdx + 1}`),
            questionMd: cleanMultilineText(m.questionMd),
            optionsMd: Array.isArray(m.optionsMd) ? m.optionsMd.map((o) => cleanMultilineText(o)) : [],
            answerIndex: Number(m.answerIndex ?? 0),
            explanationMd: cleanMultilineText(m.explanationMd),
          };
        });
      importantBlocks.push({
        id: 'type-1-competency-mcqs',
        type: 'importantMcqGroup',
        title: `Section A: Competency-Based MCQs (${items.length} Questions)`,
        items,
      });
    }

    const parseSubjective = (rawArr: unknown, prefix: string, defaultMarks: number): ImportantSubjectiveItem[] => {
      if (!Array.isArray(rawArr)) return [];
      return rawArr
        .filter((it): it is Record<string, unknown> => Boolean(it && typeof it === 'object'))
        .map((it, i) => {
          const meta = (it.meta && typeof it.meta === 'object' ? it.meta : {}) as Record<string, unknown>;
          return {
            qId: String(it.qId ?? `${prefix}-${i + 1}`),
            anchorId: typeof it.anchorId === 'string' ? it.anchorId : undefined,
            marks: Number(it.marks ?? defaultMarks),
            topic: typeof meta.topic === 'string' ? cleanText(meta.topic) : undefined,
            difficulty: typeof meta.difficulty === 'string' ? cleanText(meta.difficulty) : undefined,
            cognitiveProcess:
              typeof meta.cognitiveProcess === 'string' ? cleanText(meta.cognitiveProcess) : undefined,
            source: typeof meta.source === 'string' ? cleanText(meta.source) : undefined,
            questionMd: cleanMultilineText(it.questionMd),
            answerBlocks: normalizeFirestoreBlocks(it.answerBlocks, `${prefix}-ans-${i + 1}`),
            cbseTip: typeof it.cbseTip === 'string' ? cleanMultilineText(it.cbseTip) : undefined,
          };
        });
    };

    const vsaItems = parseSubjective(importantDoc.type2Vsa, 'vsa', 2);
    if (vsaItems.length > 0) {
      importantBlocks.push({
        id: 'type-2-very-short-answer',
        type: 'importantSubjectiveGroup',
        title: `Section B: Very Short Answer Questions (${vsaItems.length} Questions)`,
        marksLabel: '2 Marks',
        items: vsaItems,
      });
    }

    const saItems = parseSubjective(importantDoc.type3Sa, 'sa', 3);
    if (saItems.length > 0) {
      importantBlocks.push({
        id: 'type-3-short-answer',
        type: 'importantSubjectiveGroup',
        title: `Section C: Short Answer Questions (${saItems.length} Questions)`,
        marksLabel: '3 Marks',
        items: saItems,
      });
    }

    if (Array.isArray(importantDoc.type4Cases) && importantDoc.type4Cases.length > 0) {
      const cases: ImportantCaseStudyItem[] = importantDoc.type4Cases
        .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
        .map((c, cIdx) => {
          const meta = (c.meta && typeof c.meta === 'object' ? c.meta : {}) as Record<string, unknown>;
          const rawSub = Array.isArray(c.subQuestions) ? c.subQuestions : [];
          const subQuestions = rawSub
            .filter((sq): sq is Record<string, unknown> => Boolean(sq && typeof sq === 'object'))
            .map((sq, sIdx) => ({
              subLabel:
                typeof sq.subLabel === 'string'
                  ? sq.subLabel
                  : typeof sq.label === 'string'
                    ? sq.label
                    : `(${String.fromCharCode(97 + sIdx)})`,
              questionMd: cleanMultilineText(sq.questionMd ?? sq.question ?? ''),
              marks: typeof sq.marks === 'number' ? sq.marks : undefined,
              answerBlocks: normalizeFirestoreBlocks(sq.answerBlocks, `case-${cIdx + 1}-sq-${sIdx + 1}`),
            }));
          return {
            qId: String(c.qId ?? `case-${cIdx + 1}`),
            anchorId: typeof c.anchorId === 'string' ? c.anchorId : undefined,
            marks: Number(c.marks ?? 4),
            topic: typeof meta.topic === 'string' ? cleanText(meta.topic) : undefined,
            difficulty: typeof meta.difficulty === 'string' ? cleanText(meta.difficulty) : undefined,
            source: typeof meta.source === 'string' ? cleanText(meta.source) : undefined,
            caseTitle: cleanText(c.caseTitle, `Case Study ${cIdx + 1}`),
            contextBlocks: normalizeFirestoreBlocks(c.contextBlocks, `case-ctx-${cIdx + 1}`),
            subQuestions,
          };
        });
      importantBlocks.push({
        id: 'type-4-case-studies',
        type: 'importantCaseGroup',
        title: `Section D: Case-Based & Source-Based Questions (${cases.length} Cases)`,
        items: cases,
      });
    }

    const laItems = parseSubjective(importantDoc.type5La, 'la', 5);
    if (laItems.length > 0) {
      importantBlocks.push({
        id: 'type-5-long-answer',
        type: 'importantSubjectiveGroup',
        title: `Section E: Long Answer Questions (${laItems.length} Questions)`,
        marksLabel: '5 Marks',
        items: laItems,
      });
    }
  }

  // 5. Interactive MCQ Quizzes (from `modules/mcq-quiz`)
  const quizSets: QuizSetDTO[] = [];
  const quizQuestions: QuizQuestion[] = [];
  if (mcqDoc && Array.isArray(mcqDoc.quizzes)) {
    mcqDoc.quizzes.forEach((qzRaw, qzIdx) => {
      if (!qzRaw || typeof qzRaw !== 'object') return;
      const qz = qzRaw as Record<string, unknown>;
      const quizId = String(qz.quizId ?? `quiz_${qzIdx + 1}`);
      const quizNumber = Number(qz.quizNumber ?? qzIdx + 1);
      const quizTitle = cleanText(qz.title, `Quiz ${quizNumber}`);
      const difficultyTier = cleanText(qz.difficultyTier, 'Moderate');
      const mappedTier = mapDifficultyTier(difficultyTier);
      const focusTopics = Array.isArray(qz.focusTopics)
        ? qz.focusTopics.map((t) => cleanText(t)).filter(Boolean)
        : [];
      const rawQuestions = Array.isArray(qz.questions) ? qz.questions : [];

      quizSets.push({
        quizId,
        quizNumber,
        title: quizTitle,
        difficultyTier,
        mappedTier,
        focusTopics,
        estimatedMinutes: Number(qz.estimatedMinutes ?? 10),
        questionCount: rawQuestions.length,
      });

      rawQuestions.forEach((qRaw, qIdx) => {
        if (!qRaw || typeof qRaw !== 'object') return;
        const q = qRaw as Record<string, unknown>;
        quizQuestions.push({
          id: String(q.qId ?? `${quizId}_q${qIdx + 1}`),
          tier: mappedTier,
          tierLabel: difficultyTier,
          quizId,
          quizNumber,
          quizTitle,
          prompt: cleanMultilineText(q.questionMd ?? q.prompt ?? ''),
          stimulusBlocks: normalizeFirestoreBlocks(q.stimulusBlocks, `${quizId}-q${qIdx + 1}-stim`),
          options: Array.isArray(q.optionsMd) ? q.optionsMd.map((o) => cleanMultilineText(o)) : [],
          correctIndex: Number(q.answerIndex ?? 0),
          explanation: cleanMultilineText(q.explanationMd ?? q.explanation ?? ''),
          conceptTag: cleanText(
            q.assessmentPattern ?? focusTopics[0] ?? summary.subjectName,
            summary.subjectName,
          ),
          bloomLevel: typeof q.bloomLevel === 'string' ? cleanText(q.bloomLevel) : undefined,
        });
      });
    });
  }

  const eeat = (chapterDoc.eeat && typeof chapterDoc.eeat === 'object'
    ? chapterDoc.eeat
    : {}) as Record<string, unknown>;
  const sourcePdfRaw =
    chapterDoc.sourcePdf && typeof chapterDoc.sourcePdf === 'object'
      ? (chapterDoc.sourcePdf as Record<string, unknown>)
      : null;

  const chapter: ChapterFullDTO = {
    ...summary,
    title: cleanText(chapterDoc.title, summary.title),
    shortDescription: quickSummary,
    quizCount: quizQuestions.length || summary.quizCount,
    board: typeof chapterDoc.board === 'string' ? cleanText(chapterDoc.board) : 'CBSE',
    examWeightageHint:
      typeof chapterDoc.examWeightageHint === 'string'
        ? cleanMultilineText(chapterDoc.examWeightageHint)
        : undefined,
    conceptTags: Array.isArray(chapterDoc.conceptTags)
      ? chapterDoc.conceptTags.map((t) => cleanText(t)).filter(Boolean)
      : undefined,
    sourcePdf:
      sourcePdfRaw && typeof sourcePdfRaw.downloadUrl === 'string'
        ? {
            downloadUrl: sourcePdfRaw.downloadUrl,
            pageCount: typeof sourcePdfRaw.pageCount === 'number' ? sourcePdfRaw.pageCount : undefined,
            fileSizeKb: typeof sourcePdfRaw.fileSizeKb === 'number' ? sourcePdfRaw.fileSizeKb : undefined,
          }
        : undefined,
    updatedAt:
      typeof chapterDoc.updatedAt === 'string' ? chapterDoc.updatedAt : summary.updatedAt,
    reviewer: {
      name: cleanText(eeat.reviewerName, 'Academic Review Board'),
      authorName: typeof eeat.authorName === 'string' ? cleanText(eeat.authorName) : undefined,
      credentials: `${cleanText(chapterDoc.board, 'CBSE')} Curriculum Reviewer`,
      institution: `NCERT+ Editorial Panel (${summary.bookTitle})`,
      verifiedDate:
        typeof eeat.contentUpdatedAt === 'string'
          ? eeat.contentUpdatedAt
          : typeof eeat.publishedAt === 'string'
            ? eeat.publishedAt
            : summary.updatedAt,
      reviewNote: `Verified against official NCERT ${summary.className} ${summary.subjectName} (${summary.bookTitle}) textbook syllabus and CBSE assessment standards.`,
    },
    moduleSeo: {
      overview: extractModuleSeo(chapterDoc),
      notes: extractModuleSeo(notesDoc),
      solutions: extractModuleSeo(solutionsDoc),
      'important-questions': extractModuleSeo(importantDoc),
      quiz: extractModuleSeo(mcqDoc),
    },
    modules: {
      overview: overviewBlocks,
      notes: notesBlocks,
      solutions: solutionsBlocks,
      'important-questions': importantBlocks,
    },
    quizSets,
    quizQuestions,
  };

  return {
    ...bookData,
    chapter,
    prevChapter: idx > 0 ? bookData.book.chapters[idx - 1] : null,
    nextChapter: idx < bookData.book.chapters.length - 1 ? bookData.book.chapters[idx + 1] : null,
  };
}

/**
 * Pure search index builder (DTO whitelisted for light client hydration).
 */
export function buildSearchIndex(taxonomy: TaxonomyDTO): SearchHit[] {
  const hits: SearchHit[] = [];
  for (const cls of taxonomy.classes) {
    for (const book of cls.books) {
      for (const ch of book.chapters) {
        hits.push({
          chapterKey: ch.chapterKey,
          title: ch.title,
          shortDescription: ch.shortDescription,
          medium: taxonomy.medium,
          classSlug: cls.slug,
          className: cls.name,
          subjectSlug: book.slug,
          subjectName: book.subjectName,
          bookTitle: book.title,
          chapterSlug: ch.chapterSlug,
          number: ch.number,
          href: `/${taxonomy.medium}/${cls.slug}/${book.slug}/${ch.chapterSlug}/overview`,
        });
      }
    }
  }
  return hits;
}

/**
 * Flattens all published chapters from a medium's taxonomy in deterministic syllabus order
 * (Class grade ascending -> Generic subject name -> Chapter number ascending).
 */
export function flattenTaxonomyChapters(taxonomy: TaxonomyDTO): ChapterSummaryDTO[] {
  const chapters: ChapterSummaryDTO[] = [];
  const sortedClasses = [...taxonomy.classes].sort((a, b) => a.gradeNumber - b.gradeNumber);
  for (const cls of sortedClasses) {
    const sortedBooks = [...cls.books].sort((a, b) =>
      a.subjectName.localeCompare(b.subjectName) || a.title.localeCompare(b.title),
    );
    for (const book of sortedBooks) {
      for (const ch of book.chapters) {
        chapters.push(ch);
      }
    }
  }
  return chapters;
}

/**
 * Deterministic ranked chapter & topic search (zero AI, client-safe).
 */
export function searchCurriculum(hits: SearchHit[], rawQuery: string, limit = 8): SearchHit[] {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return [];
  const tokens = query.split(/\s+/).filter(Boolean);

  const scored = hits
    .map((hit) => {
      const title = hit.title.toLowerCase();
      const desc = hit.shortDescription.toLowerCase();
      const meta = `${hit.className} ${hit.subjectName} ${hit.bookTitle}`.toLowerCase();
      let score = 0;

      if (title === query) score += 100;
      else if (title.startsWith(query)) score += 60;
      else if (title.includes(query)) score += 40;

      for (const token of tokens) {
        if (title.includes(token)) score += 20;
        if (meta.includes(token)) score += 12;
        if (desc.includes(token)) score += 8;
      }

      return { hit, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.hit.number - b.hit.number);

  return scored.slice(0, limit).map((e) => e.hit);
}

/**
 * Matches a pathname against an explicit list of live `route_registry` records (no hardcoded demo entries).
 */
export function resolveRouteRegistryEntry(
  pathname: string,
  registry: RouteRegistryEntry[] = [],
): RouteRegistryEntry | null {
  if (registry.length === 0) return null;
  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, '').toLowerCase() : pathname;
  return registry.find((entry) => entry.fromPath.toLowerCase() === normalized) ?? null;
}

export interface AppNavContext {
  primaryClass: { slug: string; name: string } | null;
  primaryBook: { classSlug: string; slug: string; label: string } | null;
  featuredQuizHref: string | null;
  footerLinks: Array<{ href: string; label: string }>;
  hasHindiContent: boolean;
}

/**
 * Derives header, mobile bar, and footer links strictly from live Firestore taxonomy
 * so zero hardcoded slugs or broken 404 links ever appear in navigation chrome.
 */
export async function buildAppNavContext(
  taxonomy: TaxonomyDTO,
): Promise<AppNavContext> {
  const medium = taxonomy.medium;
  const firstClass = taxonomy.classes[0] ?? null;
  const firstBook = firstClass?.books[0] ?? null;
  const firstChapter = firstBook?.chapters[0] ?? null;

  const hiTax =
    medium === 'hi' ? taxonomy : await getTaxonomyByMedium('hi');
  const hasHindiContent = hiTax.classes.length > 0;

  const footerLinks: Array<{ href: string; label: string }> = [
    { href: '/en', label: 'English Medium' },
  ];
  if (hasHindiContent) {
    footerLinks.push({ href: '/hi', label: 'हिन्दी माध्यम' });
  }
  for (const cls of taxonomy.classes.slice(0, 3)) {
    footerLinks.push({ href: `/${medium}/${cls.slug}`, label: cls.name });
  }
  if (firstClass && firstBook) {
    footerLinks.push({
      href: `/${medium}/${firstClass.slug}/${firstBook.slug}`,
      label: `${firstClass.name} ${firstBook.subjectName}`,
    });
  }

  return {
    primaryClass: firstClass ? { slug: firstClass.slug, name: firstClass.name } : null,
    primaryBook:
      firstClass && firstBook
        ? {
            classSlug: firstClass.slug,
            slug: firstBook.slug,
            label: firstBook.subjectName,
          }
        : null,
    featuredQuizHref:
      firstClass && firstBook && firstChapter
        ? `/${medium}/${firstClass.slug}/${firstBook.slug}/${firstChapter.chapterSlug}/quiz`
        : null,
    footerLinks,
    hasHindiContent,
  };
}

/**
 * Looks up a live `route_registry/{docId}` record on `(default)` for unknown/legacy URLs.
 */
export async function lookupLiveRouteRegistryDoc(
  pathname: string,
): Promise<RouteRegistryEntry | null> {
  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, '').toLowerCase() : pathname;
  const candidateIds = [
    encodeURIComponent(normalized),
    normalized.replace(/^\/+/, '').replace(/\//g, '_'),
  ];
  for (const docId of candidateIds) {
    const doc = await fetchDefaultDocByPath(`route_registry/${docId}`);
    if (doc && (doc.statusCode === 301 || doc.statusCode === 410 || typeof doc.toPath === 'string' || typeof doc.targetUrl === 'string')) {
      return {
        fromPath: normalized,
        toPath:
          typeof doc.toPath === 'string'
            ? doc.toPath
            : typeof doc.targetUrl === 'string'
              ? doc.targetUrl
              : undefined,
        statusCode: doc.statusCode === 410 ? 410 : 301,
      };
    }
  }
  return null;
}

export type HreflangRouteTarget =
  | { type: 'home' }
  | { type: 'class'; classSlug: string }
  | { type: 'book'; classSlug: string; subjectSlug: string }
  | { type: 'chapter'; classSlug: string; subjectSlug: string; chapterSlug: string };

function taxonomyHasRoute(taxonomy: TaxonomyDTO, target: HreflangRouteTarget): boolean {
  if (taxonomy.classes.length === 0) return false;
  if (target.type === 'home') return true;

  const cls = taxonomy.classes.find((c) => c.slug === target.classSlug);
  if (!cls || cls.books.length === 0) return false;
  if (target.type === 'class') return true;

  const book = cls.books.find(
    (b) => b.slug === target.subjectSlug || b.bookCode === target.subjectSlug,
  );
  if (!book || book.chapters.length === 0) return false;
  if (target.type === 'book') return true;

  return book.chapters.some((ch) => ch.chapterSlug === target.chapterSlug);
}

/**
 * Confirms which mediums (`en` / `hi`) have a published, indexable (HTTP 200) counterpart
 * for a given route so `hreflang` links are strictly reciprocal and never point to 404/noindex URLs.
 */
export async function getAvailableMediumsForRoute(
  target: HreflangRouteTarget,
  knownTaxonomy?: TaxonomyDTO,
): Promise<MediumId[]> {
  const enPromise =
    knownTaxonomy?.medium === 'en' ? Promise.resolve(knownTaxonomy) : getTaxonomyByMedium('en');
  const hiPromise =
    knownTaxonomy?.medium === 'hi' ? Promise.resolve(knownTaxonomy) : getTaxonomyByMedium('hi');

  const [enTax, hiTax] = await Promise.all([enPromise, hiPromise]);
  const available: MediumId[] = [];
  if (taxonomyHasRoute(enTax, target)) available.push('en');
  if (taxonomyHasRoute(hiTax, target)) available.push('hi');
  return available;
}

/**
 * Lightweight, quota-efficient taxonomy loader dedicated to XML sitemap generation.
 * Uses a single bounded Firestore query per medium (`taxonomy` collection only — zero N+1
 * `chapters` or `mcq-quiz` subcollection reads) so scaling to 10,000+ URLs stays fast and cheap.
 */
export async function getSitemapTaxonomyByMedium(medium: MediumId): Promise<TaxonomyDTO> {
  const isHi = medium === 'hi';
  const taxonomyDocs = await runDefaultQuery('taxonomy', 'medium', medium, 500);

  const classesMap = new Map<
    string,
    {
      classSlug: string;
      classLabel: string;
      gradeNumber: number;
      books: BookDTO[];
      updatedAt: string;
    }
  >();

  let latestUpdatedAt = '';

  taxonomyDocs.forEach((taxDoc, docIdx) => {
    const classSlug = String(taxDoc.classSlug ?? '').toLowerCase();
    if (!classSlug) return;
    const gradeMatch = classSlug.match(/\d+/);
    const gradeNumber = gradeMatch ? Number(gradeMatch[0]) : 6;
    const classLabel = cleanText(taxDoc.classLabel, `Class ${gradeNumber}`);
    const subjectSlug = String(taxDoc.subjectSlug ?? 'subject').toLowerCase();
    const subjectName = cleanText(taxDoc.subjectGeneric, subjectSlug);
    const docUpdatedAt =
      typeof taxDoc.updatedAt === 'string'
        ? taxDoc.updatedAt
        : typeof taxDoc._updateTime === 'string'
          ? taxDoc._updateTime
          : '2026-01-01T00:00:00.000Z';

    if (!latestUpdatedAt || docUpdatedAt > latestUpdatedAt) {
      latestUpdatedAt = docUpdatedAt;
    }

    if (!classesMap.has(classSlug)) {
      classesMap.set(classSlug, {
        classSlug,
        classLabel,
        gradeNumber,
        books: [],
        updatedAt: docUpdatedAt,
      });
    }
    const classBucket = classesMap.get(classSlug)!;
    if (docUpdatedAt > classBucket.updatedAt) classBucket.updatedAt = docUpdatedAt;

    const booksObj = (taxDoc.books && typeof taxDoc.books === 'object'
      ? taxDoc.books
      : {}) as Record<string, unknown>;

    const bookEntries = Object.entries(booksObj);
    bookEntries.forEach(([bookKey, bookRaw], bIdx) => {
      if (!bookRaw || typeof bookRaw !== 'object') return;
      const b = bookRaw as Record<string, unknown>;
      const bookCode = String(b.bookCode ?? bookKey).toLowerCase();
      const bookTitle = cleanText(b.bookTitle, subjectName);
      const chaptersObj = (b.chapters && typeof b.chapters === 'object'
        ? b.chapters
        : {}) as Record<string, unknown>;

      const bookRouteSlug = bookEntries.length === 1 ? subjectSlug : `${subjectSlug}-${bookCode}`;

      const chapters: ChapterSummaryDTO[] = Object.entries(chaptersObj)
        .filter(([, chRaw]) => Boolean(chRaw && typeof chRaw === 'object'))
        .map(([chKey, chRaw]) => {
          const ch = chRaw as Record<string, unknown>;
          const chapterId = String(ch.chapterId ?? chKey);
          const chapterNumber = Number(ch.chapterNumber ?? 1);
          const chapterSlug = String(ch.slug ?? `chapter-${chapterNumber}`).toLowerCase();
          const title = cleanText(ch.title, `Chapter ${chapterNumber}`);
          const availableModules = Array.isArray(ch.availableModules)
            ? ch.availableModules.map(String)
            : undefined;
          const chUpdatedAt =
            typeof ch.updatedAt === 'string' ? ch.updatedAt : docUpdatedAt;

          return {
            id: chapterId,
            chapterKey: chapterId,
            number: chapterNumber,
            chapterSlug,
            title,
            shortDescription: '',
            estimatedMinutes: 15,
            quizCount: 0,
            availableTiers: ['foundation', 'board', 'competitive'] as QuizTierId[],
            availableModules,
            medium,
            classSlug,
            className: classLabel,
            subjectSlug: bookRouteSlug,
            subjectName,
            bookTitle,
            bookCode,
            updatedAt: chUpdatedAt,
          };
        })
        .sort((a, b) => a.number - b.number);

      if (chapters.length === 0) return;

      classBucket.books.push({
        id: `${medium}_${classSlug}_${bookCode}`,
        slug: bookRouteSlug,
        bookCode,
        title: `${bookTitle} — ${subjectName}`,
        subjectName,
        subjectCategory: subjectName,
        ncertCode: `NCERT · ${bookCode.toUpperCase()}`,
        description: '',
        chapterCount: chapters.length,
        quizCount: 0,
        emblem: inferSubjectEmblem(subjectSlug, gradeNumber, docIdx + bIdx),
        updatedAt: docUpdatedAt,
        chapters,
      });
    });
  });

  const classes: ClassDTO[] = Array.from(classesMap.values())
    .sort((a, b) => a.gradeNumber - b.gradeNumber)
    .map((bucket) => ({
      id: `${medium}_${bucket.classSlug}`,
      slug: bucket.classSlug,
      gradeNumber: bucket.gradeNumber,
      name: bucket.classLabel,
      tagline: '',
      overview: '',
      bookCount: bucket.books.length,
      chapterCount: bucket.books.reduce((s, b) => s + b.chapterCount, 0),
      quizCount: 0,
      emblem: {
        code: String(bucket.gradeNumber).padStart(2, '0'),
        palette: PALETTES[bucket.gradeNumber % PALETTES.length],
        motif: 'book',
      },
      subjects: Array.from(new Set(bucket.books.map((b) => b.subjectName))),
      updatedAt: bucket.updatedAt,
      books: bucket.books,
    }));

  return {
    medium,
    label: isHi ? 'Hindi Medium' : 'English Medium',
    nativeLabel: isHi ? 'हिन्दी माध्यम' : 'English Medium',
    locale: isHi ? 'hi-IN' : 'en-IN',
    source: 'firestore-default',
    updatedAt: latestUpdatedAt || '2026-01-01T00:00:00.000Z',
    stats: {
      classes: classes.length,
      books: classes.reduce((s, c) => s + c.bookCount, 0),
      chapters: classes.reduce((s, c) => s + c.chapterCount, 0),
      quizzes: 0,
    },
    classes,
  };
}

/**
 * Pure quiz scoring utility (unit-tested via node:test).
 */
export function computeQuizScore(
  questions: QuizQuestion[],
  selectedAnswers: Record<string, number>,
): { score: number; total: number; accuracyPercent: number; answeredCount: number } {
  const total = questions.length;
  let score = 0;
  let answeredCount = 0;

  for (const q of questions) {
    const choice = selectedAnswers[q.id];
    if (typeof choice === 'number') {
      answeredCount += 1;
      if (choice === q.correctIndex) {
        score += 1;
      }
    }
  }

  const accuracyPercent = total > 0 ? Math.round((score / total) * 100) : 0;
  return { score, total, accuracyPercent, answeredCount };
}
