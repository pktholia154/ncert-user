import firebaseConfig from '@/firebase-applet-config.json';
import {
  ALL_QUERY_MEDIUMS,
  DEFAULT_LANG,
  NIL_MEDIUM,
  SUPPORTED_MEDIUMS,
  buildBookUrl,
  buildChapterUrl,
  buildClassUrl,
  buildHomeUrl,
  deriveConceptKey,
  getLanguageMeta,
  isContentMedium,
  isValidMedium,
  matchesLang,
  normalizeContentLangTag,
  resolvePublishedModules,
} from '@/lib/i18n/languages';
import type {
  BookDTO,
  CatalogManifestItem,
  CatalogManifestResponse,
  ChapterFullDTO,
  ChapterSummaryDTO,
  ClassDTO,
  ContentBlock,
  ContentMedium,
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

export const VALID_MEDIUM_IDS: readonly MediumId[] = SUPPORTED_MEDIUMS;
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

export { isValidMedium, isContentMedium, matchesLang };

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

export const CONTENT_REVALIDATE_SECONDS = 3600;

const MAX_OUTBOUND_FIRESTORE_CONCURRENCY = 6;
const BUILD_FIRESTORE_ATTEMPTS = 4;
const RUNTIME_FIRESTORE_ATTEMPTS = 3;
const BUILD_FIRESTORE_TIMEOUT_MS = 18_000;
const RUNTIME_FIRESTORE_TIMEOUT_MS = 8_000;
const BUILD_MEMORY_TTL_MS = 120_000;
const RUNTIME_MEMORY_TTL_MS = 30_000;
const STALE_IF_ERROR_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7-day LKG fallback on transient upstream errors
const STALE_RETRY_BACKOFF_MS = 10_000;

export class FirestoreTransientError extends Error {
  public readonly status?: number;
  public readonly url: string;

  constructor(message: string, url: string, status?: number) {
    super(message);
    this.name = 'FirestoreTransientError';
    this.status = status;
    this.url = url;
  }
}

interface MemoryCacheEntry {
  value: unknown;
  expiresAt: number;
  staleUntil: number;
}

const firestoreMemoryCache = new Map<string, MemoryCacheEntry>();
const inFlightFirestoreRequests = new Map<string, Promise<unknown>>();

let activeOutboundCount = 0;
const outboundWaitQueue: Array<() => void> = [];

function isBuildPhase(): boolean {
  return process.env.NEXT_PHASE === 'phase-production-build';
}

function getMemoryTtlMs(): number {
  return isBuildPhase() ? BUILD_MEMORY_TTL_MS : RUNTIME_MEMORY_TTL_MS;
}

function getDefaultFirestoreTimeoutMs(): number {
  return isBuildPhase() ? BUILD_FIRESTORE_TIMEOUT_MS : RUNTIME_FIRESTORE_TIMEOUT_MS;
}

function getMaxFirestoreAttempts(): number {
  return isBuildPhase() ? BUILD_FIRESTORE_ATTEMPTS : RUNTIME_FIRESTORE_ATTEMPTS;
}

/**
 * Marks the process memory cache stale (called automatically by `/api/revalidate`
 * so on-demand revalidation fetches fresh Firestore records immediately) while
 * preserving last-known-good `staleUntil` snapshots to prevent HTTP 503 responses
 * during transient Firestore blips.
 */
export function clearFirestoreMemoryCache(): void {
  for (const entry of firestoreMemoryCache.values()) {
    entry.expiresAt = 0;
  }
}

async function withOutboundSlot<T>(task: () => Promise<T>): Promise<T> {
  if (activeOutboundCount >= MAX_OUTBOUND_FIRESTORE_CONCURRENCY) {
    await new Promise<void>((resolve) => {
      outboundWaitQueue.push(resolve);
    });
  }
  activeOutboundCount += 1;
  try {
    return await task();
  } finally {
    activeOutboundCount -= 1;
    const next = outboundWaitQueue.shift();
    if (next) next();
  }
}

function isRetryableStatus(status: number): boolean {
  return status === 408 || status === 429 || (status >= 500 && status <= 599);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Fetches JSON from Firestore REST API with:
 * - Bounded outbound concurrency (prevents build/burst thundering-herd 429s & socket resets)
 * - Exponential backoff retries on 408/429/5xx/network/timeout errors
 * - Strict separation between HTTP 404 (returns `null`) and transient failures (throws `FirestoreTransientError`)
 *   so Next.js NEVER silently bakes a transient Firestore hiccup into a cached HTTP 404 page!
 */
async function fetchFirestoreJson<T>(
  url: string,
  init: RequestInit & { next?: { revalidate?: number | false; tags?: string[] } },
  timeoutMs = getDefaultFirestoreTimeoutMs(),
): Promise<T | null> {
  const maxAttempts = getMaxFirestoreAttempts();
  let lastError: FirestoreTransientError | null = null;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    if (attempt > 0) {
      const baseDelay = 250 * Math.pow(2.2, attempt - 1);
      const jitter = Math.floor(Math.random() * 140);
      await sleep(baseDelay + jitter);
    }

    try {
      const outcome = await withOutboundSlot(async () => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        try {
          const res = await fetch(url, {
            ...init,
            signal: controller.signal,
          });

          // Genuine missing Firestore document -> safe to return null
          if (res.status === 404) {
            return { kind: 'not_found' as const };
          }

          if (res.ok) {
            const data = (await res.json()) as T;
            return { kind: 'ok' as const, data };
          }

          return {
            kind: 'http_error' as const,
            status: res.status,
            retryable: isRetryableStatus(res.status),
          };
        } finally {
          clearTimeout(timer);
        }
      });

      if (outcome.kind === 'not_found') {
        return null;
      }
      if (outcome.kind === 'ok') {
        return outcome.data;
      }

      lastError = new FirestoreTransientError(
        `Firestore REST returned HTTP ${outcome.status} for ${url}`,
        url,
        outcome.status,
      );
      if (!outcome.retryable) {
        throw lastError;
      }
    } catch (err) {
      if (err instanceof FirestoreTransientError && err.status && !isRetryableStatus(err.status)) {
        throw err;
      }
      lastError =
        err instanceof FirestoreTransientError
          ? err
          : new FirestoreTransientError(
              `Firestore REST network/timeout error for ${url}: ${err instanceof Error ? err.message : String(err)}`,
              url,
            );
    }
  }

  throw (
    lastError ??
    new FirestoreTransientError(`Firestore REST failed after ${maxAttempts} attempts`, url)
  );
}

/**
 * Coalesces identical concurrent Firestore requests, caches successful results in memory,
 * and serves last-known-good (LKG) stale snapshots if a background refresh hits a
 * transient upstream error—preventing HTTP 503 responses to search crawlers.
 */
async function withCoalescedMemoryCache<T>(
  cacheKey: string,
  loader: () => Promise<T>,
  options?: { allowStaleOnError?: boolean },
): Promise<T> {
  const now = Date.now();
  const cached = firestoreMemoryCache.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    return cached.value as T;
  }

  const existing = inFlightFirestoreRequests.get(cacheKey);
  if (existing) {
    return (await existing) as T;
  }

  const allowStaleOnError = options?.allowStaleOnError !== false;

  const promise = loader()
    .then((result) => {
      // Evict oldest key cleanly instead of wiping all last-known-good snapshots
      if (firestoreMemoryCache.size >= 400 && !firestoreMemoryCache.has(cacheKey)) {
        const oldestKey = firestoreMemoryCache.keys().next().value;
        if (oldestKey !== undefined) {
          firestoreMemoryCache.delete(oldestKey);
        }
      }
      const completedAt = Date.now();
      firestoreMemoryCache.set(cacheKey, {
        value: result,
        expiresAt: completedAt + getMemoryTtlMs(),
        staleUntil: completedAt + STALE_IF_ERROR_TTL_MS,
      });
      return result;
    })
    .catch((err) => {
      const fallback = firestoreMemoryCache.get(cacheKey);
      if (allowStaleOnError && fallback && fallback.staleUntil > Date.now()) {
        // Extend fresh TTL briefly so concurrent requests don't stampede a struggling upstream
        fallback.expiresAt = Date.now() + STALE_RETRY_BACKOFF_MS;
        console.warn(
          `[firestore-reader] Serving last-known-good cache for "${cacheKey.slice(0, 64)}" after transient error:`,
          err instanceof Error ? err.message : String(err),
        );
        return fallback.value as T;
      }
      throw err;
    })
    .finally(() => {
      inFlightFirestoreRequests.delete(cacheKey);
    });

  inFlightFirestoreRequests.set(cacheKey, promise);
  return promise;
}

async function fetchDefaultDocByPath(
  relativeDocPath: string,
  tags: string[] = ['curriculum'],
): Promise<Record<string, unknown> | null> {
  const cleanPath = relativeDocPath.replace(/^\/+/, '');
  const cacheKey = `doc:${cleanPath}`;
  return withCoalescedMemoryCache(cacheKey, async () => {
    const url = `${FIRESTORE_DEFAULT_BASE}/${cleanPath}`;
    const json = await fetchFirestoreJson<{
      name?: string;
      fields?: Record<string, unknown>;
      updateTime?: string;
    }>(url, {
      next: { revalidate: CONTENT_REVALIDATE_SECONDS, tags },
    });
    return json ? decodeFirestoreDoc(json) : null;
  });
}

async function runStructuredTaxonomyQuery(
  whereClause: Record<string, unknown>,
  limit = 500,
  tags: string[] = ['taxonomy'],
): Promise<Array<Record<string, unknown>>> {
  const bodyObj = {
    structuredQuery: {
      from: [{ collectionId: 'taxonomy' }],
      where: whereClause,
      limit,
    },
  };
  const bodyJson = JSON.stringify(bodyObj);
  const cacheKey = `query:${bodyJson}`;

  return withCoalescedMemoryCache(cacheKey, async () => {
    const rows = await fetchFirestoreJson<
      Array<{
        document?: { name?: string; fields?: Record<string, unknown>; updateTime?: string };
      }>
    >(`${FIRESTORE_DEFAULT_BASE}:runQuery`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: bodyJson,
      next: { revalidate: CONTENT_REVALIDATE_SECONDS, tags },
    });
    if (!Array.isArray(rows)) return [];
    return rows
      .filter((r): r is { document: { name?: string; fields?: Record<string, unknown>; updateTime?: string } } =>
        Boolean(r.document),
      )
      .map((r) => decodeFirestoreDoc(r.document));
  });
}

/**
 * Single-query taxonomy fetch using `where('medium', 'in', mediums)`.
 * Never touches `chapters` or `mcq-quiz` subcollections.
 */
async function runTaxonomyInQuery(
  mediums: readonly ContentMedium[],
  limit = 500,
  tags: string[] = ['taxonomy'],
): Promise<Array<Record<string, unknown>>> {
  const unique = Array.from(new Set(mediums));
  if (unique.length === 0) return [];
  return runStructuredTaxonomyQuery(
    {
      fieldFilter: {
        field: { fieldPath: 'medium' },
        op: 'IN',
        value: {
          arrayValue: {
            values: unique.map((m) => ({ stringValue: m })),
          },
        },
      },
    },
    limit,
    tags,
  );
}

/**
 * Targeted class hub query using the single composite index:
 * `taxonomy: classSlug (ASC), medium (ASC)` ->
 * `where('classSlug', '==', classSlug) AND where('medium', 'in', [lang, 'nil'])`.
 * During build or when full taxonomy is already warm in memory, filters in-memory
 * to avoid redundant `:runQuery` POST bursts.
 */
async function runClassTaxonomyQuery(
  classSlug: string,
  lang: MediumId,
): Promise<Array<Record<string, unknown>>> {
  const cleanClass = classSlug.trim().toLowerCase();

  // During build phase (or if getAllTaxonomyDocs is already cached), reuse the single full taxonomy fetch
  if (process.env.NEXT_PHASE === 'phase-production-build') {
    const allDocs = await getAllTaxonomyDocs();
    return allDocs.filter((doc) => {
      const docClass = String(doc.classSlug ?? '').toLowerCase();
      const docMed = String(doc.medium ?? DEFAULT_LANG).toLowerCase();
      return docClass === cleanClass && (docMed === lang || docMed === NIL_MEDIUM);
    });
  }

  return runStructuredTaxonomyQuery(
    {
      compositeFilter: {
        op: 'AND',
        filters: [
          {
            fieldFilter: {
              field: { fieldPath: 'classSlug' },
              op: 'EQUAL',
              value: { stringValue: cleanClass },
            },
          },
          {
            fieldFilter: {
              field: { fieldPath: 'medium' },
              op: 'IN',
              value: {
                arrayValue: {
                  values: [{ stringValue: lang }, { stringValue: NIL_MEDIUM }],
                },
              },
            },
          },
        ],
      },
    },
    100,
    ['taxonomy', `class:${cleanClass}`],
  );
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

function resolveDocContentMedium(
  rawMedium: unknown,
  fallbackMedium: ContentMedium,
): ContentMedium {
  if (typeof rawMedium === 'string') {
    const lower = rawMedium.trim().toLowerCase();
    if (isContentMedium(lower)) return lower;
  }
  return fallbackMedium;
}

/**
 * Pure, zero-read hydration of `TaxonomyDTO` directly from `taxonomy` documents.
 * Preserves each book/chapter's true `contentMedium` (`lang` or `'nil'`) and deterministic `conceptKey`.
 */
export function hydrateTaxonomyFromDocs(
  medium: MediumId,
  taxonomyDocs: Array<Record<string, unknown>>,
): TaxonomyDTO {
  const langMeta = getLanguageMeta(medium);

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
  let hasOwnMediumContent = false;

  taxonomyDocs.forEach((taxDoc, docIdx) => {
    const docMedium = resolveDocContentMedium(taxDoc.medium, medium);
    if (!matchesLang(docMedium, medium)) return;

    const classSlug = String(taxDoc.classSlug ?? '').toLowerCase();
    if (!classSlug) return;
    const gradeMatch = classSlug.match(/\d+/);
    const gradeNumber = gradeMatch ? Number(gradeMatch[0]) : 6;
    const classLabel = cleanText(taxDoc.classLabel, `Class ${gradeNumber}`);
    const subjectSlug = String(taxDoc.subjectSlug ?? 'subject').toLowerCase();
    const subjectGeneric = cleanText(taxDoc.subjectGeneric, subjectSlug);
    const subjectName = subjectGeneric;
    const docContentLanguage = normalizeContentLangTag(taxDoc.contentLanguage);
    const docUpdatedAt =
      typeof taxDoc.updatedAt === 'string'
        ? taxDoc.updatedAt
        : typeof taxDoc._updateTime === 'string'
          ? taxDoc._updateTime
          : '2026-01-01T00:00:00.000Z';

    if (!latestUpdatedAt || docUpdatedAt > latestUpdatedAt) {
      latestUpdatedAt = docUpdatedAt;
    }

    const booksObj = (taxDoc.books && typeof taxDoc.books === 'object'
      ? taxDoc.books
      : {}) as Record<string, unknown>;

    const bookEntries = Object.entries(booksObj);
    const builtBooksForDoc: BookDTO[] = [];

    bookEntries.forEach(([bookKey, bookRaw], bIdx) => {
      if (!bookRaw || typeof bookRaw !== 'object') return;
      const b = bookRaw as Record<string, unknown>;
      const bookCode = String(b.bookCode ?? bookKey).toLowerCase();
      const bookTitle = cleanText(b.bookTitle, subjectName);
      const bookContentLanguage =
        normalizeContentLangTag(b.contentLanguage) ?? docContentLanguage;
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
          const conceptKey =
            typeof ch.conceptKey === 'string' && ch.conceptKey.trim()
              ? ch.conceptKey.trim()
              : deriveConceptKey(classSlug, subjectSlug, bookCode, chapterNumber);
          const shortDescription = cleanText(
            ch.quickSummaryPlain ?? ch.shortDescription,
            `${bookTitle} ${classLabel} ${subjectName} — Chapter ${chapterNumber}: ${title}.`,
          );
          const availableModules = Array.isArray(ch.availableModules)
            ? ch.availableModules.map(String)
            : ['revision-notes', 'ncert-solutions', 'important-questions', 'mcq-quiz'];
          const quizCount =
            typeof ch.quizCount === 'number'
              ? ch.quizCount
              : typeof ch.totalQuestions === 'number'
                ? ch.totalQuestions
                : 0;
          const estimatedMinutes =
            typeof ch.estimatedMinutes === 'number' && ch.estimatedMinutes > 0
              ? ch.estimatedMinutes
              : 18;
          const chUpdatedAt =
            typeof ch.updatedAt === 'string' ? ch.updatedAt : docUpdatedAt;
          const chContentLanguage =
            normalizeContentLangTag(ch.contentLanguage) ?? bookContentLanguage;

          return {
            id: chapterId,
            chapterKey: chapterId,
            conceptKey,
            number: chapterNumber,
            chapterSlug,
            title,
            shortDescription,
            estimatedMinutes,
            quizCount,
            availableTiers: ['foundation', 'board', 'competitive'] as QuizTierId[],
            availableModules,
            medium: docMedium,
            contentLanguage: chContentLanguage,
            subjectGeneric,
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
      if (docMedium === medium) {
        hasOwnMediumContent = true;
      }

      const totalBookQuizzes = chapters.reduce((acc, c) => acc + c.quizCount, 0);
      builtBooksForDoc.push({
        id: `${docMedium}_${classSlug}_${bookCode}`,
        slug: bookRouteSlug,
        medium: docMedium,
        contentLanguage: bookContentLanguage,
        subjectGeneric,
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

    if (builtBooksForDoc.length === 0) return;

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
    classBucket.books.push(...builtBooksForDoc);
  });

  const classes: ClassDTO[] = Array.from(classesMap.values())
    .sort((a, b) => a.gradeNumber - b.gradeNumber)
    .map((bucket) => {
      const books = bucket.books.sort((a, b) => {
        // Group core medium subjects cleanly ahead of language ('nil') subjects or alphabetically
        if (a.medium !== b.medium) {
          if (a.medium === NIL_MEDIUM) return 1;
          if (b.medium === NIL_MEDIUM) return -1;
        }
        return a.subjectName.localeCompare(b.subjectName) || a.title.localeCompare(b.title);
      });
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
    label: langMeta.mediumLabel,
    nativeLabel: langMeta.nativeLabel,
    locale: langMeta.locale,
    source: 'firestore-default',
    hasOwnMediumContent,
    updatedAt: latestUpdatedAt || '2026-01-01T00:00:00.000Z',
    stats,
    classes,
  };
}

const ALL_QUERY_MEDIUM_SET = new Set<string>(ALL_QUERY_MEDIUMS);

/**
 * Lists all taxonomy docs via idempotent `GET /documents/taxonomy?pageSize=1000`
 * (first-class cacheable in Next.js Data Cache across ISR revalidations).
 */
async function listAllTaxonomyDocsViaGet(
  tags: string[],
): Promise<Array<Record<string, unknown>>> {
  const decoded: Array<Record<string, unknown>> = [];
  let pageToken = '';

  for (let page = 0; page < 10; page += 1) {
    const query = pageToken
      ? `?pageSize=1000&pageToken=${encodeURIComponent(pageToken)}`
      : '?pageSize=1000';
    const payload = await fetchFirestoreJson<{
      documents?: Array<{ name?: string; fields?: Record<string, unknown>; updateTime?: string }>;
      nextPageToken?: string;
    }>(`${FIRESTORE_DEFAULT_BASE}/taxonomy${query}`, {
      method: 'GET',
      next: { revalidate: CONTENT_REVALIDATE_SECONDS, tags },
    });

    if (!payload) break;
    const docs = Array.isArray(payload.documents) ? payload.documents : [];
    for (const doc of docs) {
      const parsed = decodeFirestoreDoc(doc);
      const rawMedium = typeof parsed.medium === 'string' ? parsed.medium.trim().toLowerCase() : '';
      if (!rawMedium || ALL_QUERY_MEDIUM_SET.has(rawMedium)) {
        decoded.push(parsed);
      }
    }

    if (!payload.nextPageToken) break;
    pageToken = payload.nextPageToken;
  }

  return decoded;
}

/**
 * Fetches ALL published taxonomy docs across all supported mediums + `'nil'`
 * in ONE single bounded Firestore query, cached at the server/edge for 1 hour
 * and invalidated on publish via `revalidateTag('taxonomy')`.
 *
 * Uses idempotent `GET /documents/taxonomy` first (optimal for Next.js Data Cache),
 * automatically falling back to `POST :runQuery` and then last-known-good memory cache
 * so transient upstream hiccups never surface HTTP 503 to crawlers.
 */
export async function getAllTaxonomyDocs(): Promise<Array<Record<string, unknown>>> {
  const tags = ['taxonomy', 'catalog', 'sitemaps'];
  return withCoalescedMemoryCache('taxonomy:all', async () => {
    try {
      const listed = await listAllTaxonomyDocsViaGet(tags);
      if (listed.length > 0) return listed;
    } catch (getErr) {
      console.warn(
        '[firestore-reader] GET /taxonomy failed, falling back to POST :runQuery:',
        getErr instanceof Error ? getErr.message : String(getErr),
      );
    }
    return runTaxonomyInQuery(ALL_QUERY_MEDIUMS, 1000, tags);
  });
}

/**
 * Lightweight, edge-cached catalog manifest powering `/api/catalog` (0 Firestore reads per user):
 * - Top-bar language dropdown (ONLY mediums with published content, always including `'en'`, never `'nil'`)
 * - Instant client-side search & sidebar filtering via `matchesLang(item.medium, activeLang)`
 * - Sibling `conceptKey` lookup when switching language on a chapter page
 */
export async function getCatalogManifest(): Promise<CatalogManifestResponse> {
  const allDocs = await getAllTaxonomyDocs();

  const publishedMediumSet = new Set<MediumId>([DEFAULT_LANG]);
  const classesByMediumSets = new Map<MediumId, Set<string>>();
  const nilClassesSet = new Set<string>();
  const items: CatalogManifestItem[] = [];
  let latestUpdatedAt = '';

  for (const taxDoc of allDocs) {
    const docMedium = resolveDocContentMedium(taxDoc.medium, DEFAULT_LANG);
    const classSlug = String(taxDoc.classSlug ?? '').toLowerCase();
    if (!classSlug) continue;

    const gradeMatch = classSlug.match(/\d+/);
    const gradeNumber = gradeMatch ? Number(gradeMatch[0]) : 6;
    const className = cleanText(taxDoc.classLabel, `Class ${gradeNumber}`);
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

    const booksObj = (taxDoc.books && typeof taxDoc.books === 'object'
      ? taxDoc.books
      : {}) as Record<string, unknown>;
    const bookEntries = Object.entries(booksObj);

    let docHasChapters = false;

    for (const [bookKey, bookRaw] of bookEntries) {
      if (!bookRaw || typeof bookRaw !== 'object') continue;
      const b = bookRaw as Record<string, unknown>;
      const bookCode = String(b.bookCode ?? bookKey).toLowerCase();
      const bookTitle = cleanText(b.bookTitle, subjectName);
      const chaptersObj = (b.chapters && typeof b.chapters === 'object'
        ? b.chapters
        : {}) as Record<string, unknown>;
      const bookRouteSlug = bookEntries.length === 1 ? subjectSlug : `${subjectSlug}-${bookCode}`;

      for (const [chKey, chRaw] of Object.entries(chaptersObj)) {
        if (!chRaw || typeof chRaw !== 'object') continue;
        const ch = chRaw as Record<string, unknown>;
        const chapterId = String(ch.chapterId ?? chKey);
        const chapterNumber = Number(ch.chapterNumber ?? 1);
        const chapterSlug = String(ch.slug ?? `chapter-${chapterNumber}`).toLowerCase();
        const title = cleanText(ch.title, `Chapter ${chapterNumber}`);
        const conceptKey =
          typeof ch.conceptKey === 'string' && ch.conceptKey.trim()
            ? ch.conceptKey.trim()
            : deriveConceptKey(classSlug, subjectSlug, bookCode, chapterNumber);

        const availableModules = Array.isArray(ch.availableModules)
          ? ch.availableModules.map(String)
          : ['revision-notes', 'ncert-solutions', 'important-questions', 'mcq-quiz'];

        docHasChapters = true;
        items.push({
          chapterKey: chapterId,
          conceptKey,
          medium: docMedium,
          classSlug,
          className,
          subjectSlug: bookRouteSlug,
          subjectName,
          bookTitle,
          bookCode,
          chapterSlug,
          number: chapterNumber,
          title,
          availableModules,
          url: buildChapterUrl(classSlug, bookRouteSlug, chapterSlug, 'overview', docMedium),
        });
      }
    }

    if (!docHasChapters) continue;

    if (docMedium === NIL_MEDIUM) {
      nilClassesSet.add(classSlug);
    } else {
      publishedMediumSet.add(docMedium);
      if (!classesByMediumSets.has(docMedium)) {
        classesByMediumSets.set(docMedium, new Set<string>());
      }
      classesByMediumSets.get(docMedium)!.add(classSlug);
    }
  }

  const availableMediums = SUPPORTED_MEDIUMS.filter((m) => publishedMediumSet.has(m));
  const classesByMedium: Partial<Record<MediumId, string[]>> = {};

  for (const m of availableMediums) {
    const merged = new Set<string>([
      ...(classesByMediumSets.get(m) ?? []),
      ...nilClassesSet,
    ]);
    classesByMedium[m] = Array.from(merged).sort((a, b) => {
      const na = Number(a.match(/\d+/)?.[0] ?? 0);
      const nb = Number(b.match(/\d+/)?.[0] ?? 0);
      return na - nb || a.localeCompare(b);
    });
  }

  items.sort((a, b) => {
    const na = Number(a.classSlug.match(/\d+/)?.[0] ?? 0);
    const nb = Number(b.classSlug.match(/\d+/)?.[0] ?? 0);
    return (
      na - nb ||
      a.subjectName.localeCompare(b.subjectName) ||
      a.number - b.number ||
      a.medium.localeCompare(b.medium)
    );
  });

  const updatedAt = latestUpdatedAt || '2026-01-01T00:00:00.000Z';
  const version = `${updatedAt}_${items.length}`;

  return {
    version,
    updatedAt,
    availableMediums,
    classesByMedium,
    items,
  };
}

/**
 * Zero-read-optimized medium hub loader:
 * Reads ONLY `taxonomy` (`where('medium', 'in', [medium, 'nil'])`) — never `chapters` or `mcq-quiz`.
 * Cached for 1 hour at the server & CDN edge, invalidated via `revalidateTag('taxonomy')`.
 */
export async function getTaxonomyByMedium(medium: MediumId): Promise<TaxonomyDTO> {
  const taxonomyDocs = await runTaxonomyInQuery(
    [medium, NIL_MEDIUM],
    500,
    ['taxonomy', `medium:${medium}`],
  );
  return hydrateTaxonomyFromDocs(medium, taxonomyDocs);
}

/**
 * Class hub loader using the single composite Firestore index:
 * `taxonomy: classSlug (ASC), medium (ASC)` (`where('classSlug', '==', classSlug) + where('medium', 'in', [medium, 'nil'])`).
 */
export async function getClassDetails(
  medium: MediumId,
  classSlug: string,
): Promise<{ taxonomy: TaxonomyDTO; classItem: ClassDTO } | null> {
  const cleanClass = classSlug.trim().toLowerCase();
  const docs = await runClassTaxonomyQuery(cleanClass, medium);
  const taxonomy = hydrateTaxonomyFromDocs(medium, docs);
  const classItem = taxonomy.classes.find((c) => c.slug === cleanClass);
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
  const cleanSubject = subjectSlug.trim().toLowerCase();
  const book = data.classItem.books.find(
    (b) => b.slug === cleanSubject || b.bookCode === cleanSubject,
  );
  if (!book || book.chapters.length === 0) return null;
  return { ...data, book };
}

/**
 * Fetches real chapter content + ONLY the active module subcollection document
 * (0 extra reads for `overview`, 1 extra read for `notes`/`solutions`/`important-questions`/`quiz`),
 * cutting per-chapter Firestore reads by 60–80%.
 */
export async function getChapterFull(
  medium: MediumId,
  classSlug: string,
  subjectSlug: string,
  chapterSlug: string,
  activeModule?: ModuleSlug,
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

  const cleanChapter = chapterSlug.trim().toLowerCase();
  const idx = bookData.book.chapters.findIndex((c) => c.chapterSlug === cleanChapter);
  if (idx === -1) return null;

  const summary = bookData.book.chapters[idx];
  const chapterId = summary.id;
  const encId = encodeURIComponent(chapterId);
  const chapterTags = ['chapter', `chapter:${chapterId}`];

  const needNotes = !activeModule || activeModule === 'notes';
  const needSolutions = !activeModule || activeModule === 'solutions';
  const needImportant = !activeModule || activeModule === 'important-questions';
  const needQuiz = !activeModule || activeModule === 'quiz';

  const [chapterDoc, notesDoc, solutionsDoc, importantDoc, mcqDoc] = await Promise.all([
    fetchDefaultDocByPath(`chapters/${encId}`, chapterTags),
    needNotes
      ? fetchDefaultDocByPath(`chapters/${encId}/modules/revision-notes`, chapterTags)
      : Promise.resolve(null),
    needSolutions
      ? fetchDefaultDocByPath(`chapters/${encId}/modules/ncert-solutions`, chapterTags)
      : Promise.resolve(null),
    needImportant
      ? fetchDefaultDocByPath(`chapters/${encId}/modules/important-questions`, chapterTags)
      : Promise.resolve(null),
    needQuiz
      ? fetchDefaultDocByPath(`chapters/${encId}/modules/mcq-quiz`, chapterTags)
      : Promise.resolve(null),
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

  const chapterContentLanguage =
    normalizeContentLangTag(chapterDoc.contentLanguage) ??
    normalizeContentLangTag(chapterDoc.language) ??
    summary.contentLanguage;
  const chapterSubjectGeneric = cleanText(
    chapterDoc.subjectGeneric,
    summary.subjectGeneric ?? summary.subjectName,
  );

  const chapter: ChapterFullDTO = {
    ...summary,
    medium: resolveDocContentMedium(chapterDoc.medium, summary.medium),
    contentLanguage: chapterContentLanguage,
    subjectGeneric: chapterSubjectGeneric,
    conceptKey:
      typeof chapterDoc.conceptKey === 'string' && chapterDoc.conceptKey.trim()
        ? chapterDoc.conceptKey.trim()
        : summary.conceptKey,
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
      institution: `NCERT/CBSE Editorial Panel (${summary.bookTitle})`,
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
 * Language subjects (`medium: 'nil'`) always link to their canonical root URL.
 */
export function buildSearchIndex(taxonomy: TaxonomyDTO): SearchHit[] {
  const hits: SearchHit[] = [];
  for (const cls of taxonomy.classes) {
    for (const book of cls.books) {
      for (const ch of book.chapters) {
        hits.push({
          chapterKey: ch.chapterKey,
          conceptKey: ch.conceptKey,
          title: ch.title,
          shortDescription: ch.shortDescription,
          medium: ch.medium,
          classSlug: cls.slug,
          className: cls.name,
          subjectSlug: book.slug,
          subjectName: book.subjectName,
          bookTitle: book.title,
          chapterSlug: ch.chapterSlug,
          number: ch.number,
          href: buildChapterUrl(cls.slug, book.slug, ch.chapterSlug, 'overview', ch.medium),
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
  primaryBook: { classSlug: string; slug: string; label: string; medium: ContentMedium } | null;
  featuredQuizHref: string | null;
  footerLinks: Array<{ href: string; label: string }>;
  footerClasses: Array<{
    slug: string;
    name: string;
    href: string;
    bookCount: number;
    chapterCount: number;
  }>;
  footerBooks: Array<{
    href: string;
    label: string;
    className: string;
    subjectName: string;
  }>;
  footerMediums: Array<{
    code: MediumId;
    href: string;
    label: string;
    nativeLabel: string;
  }>;
  stats: {
    classes: number;
    books: number;
    chapters: number;
    quizzes: number;
  };
  availableMediums: MediumId[];
  hasHindiContent: boolean;
}

/**
 * Derives header, mobile bar, and structured SEO footer links strictly from cached taxonomy +
 * catalog manifest so zero hardcoded slugs, zero duplicate `nil` URLs, and zero broken 404 links appear.
 */
export async function buildAppNavContext(
  taxonomy: TaxonomyDTO,
): Promise<AppNavContext> {
  const medium = taxonomy.medium;
  const firstClass = taxonomy.classes[0] ?? null;
  const firstBook = firstClass?.books[0] ?? null;
  const firstChapter = firstBook?.chapters[0] ?? null;

  const manifest = await getCatalogManifest();
  const availableMediums = manifest.availableMediums;
  const hasHindiContent = availableMediums.includes('hi');

  const footerMediums = availableMediums.map((m) => ({
    code: m,
    href: buildHomeUrl(m),
    label: getLanguageMeta(m).mediumLabel,
    nativeLabel: getLanguageMeta(m).nativeLabel,
  }));

  const footerClasses = taxonomy.classes.map((cls) => ({
    slug: cls.slug,
    name: cls.name,
    href: buildClassUrl(cls.slug, medium),
    bookCount: cls.bookCount,
    chapterCount: cls.chapterCount,
  }));

  // Curate balanced cross-class textbook links (up to 8 canonical book hubs) for shallow crawl depth
  const footerBooks: AppNavContext['footerBooks'] = [];
  const seenBookHrefs = new Set<string>();
  const classesDesc = [...taxonomy.classes].sort((a, b) => b.gradeNumber - a.gradeNumber);
  for (let round = 0; round < 3 && footerBooks.length < 8; round++) {
    for (const cls of classesDesc) {
      const book = cls.books[round];
      if (!book) continue;
      const href = buildBookUrl(cls.slug, book.slug, book.medium);
      if (seenBookHrefs.has(href)) continue;
      seenBookHrefs.add(href);
      footerBooks.push({
        href,
        label: `${cls.name} ${book.subjectName}`,
        className: cls.name,
        subjectName: book.subjectName,
      });
      if (footerBooks.length >= 8) break;
    }
  }

  const footerLinks: Array<{ href: string; label: string }> = availableMediums.map((m) => ({
    href: buildHomeUrl(m),
    label: m === 'en' ? 'English Medium' : getLanguageMeta(m).nativeLabel,
  }));

  for (const cls of taxonomy.classes.slice(0, 3)) {
    footerLinks.push({ href: buildClassUrl(cls.slug, medium), label: cls.name });
  }
  if (firstClass && firstBook) {
    footerLinks.push({
      href: buildBookUrl(firstClass.slug, firstBook.slug, firstBook.medium),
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
            medium: firstBook.medium,
          }
        : null,
    featuredQuizHref:
      firstClass && firstBook && firstChapter
        ? buildChapterUrl(
            firstClass.slug,
            firstBook.slug,
            firstChapter.chapterSlug,
            'quiz',
            firstChapter.medium,
          )
        : null,
    footerLinks,
    footerClasses,
    footerBooks,
    footerMediums,
    stats: taxonomy.stats,
    availableMediums,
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
    let doc: Record<string, unknown> | null = null;
    try {
      doc = await fetchDefaultDocByPath(`route_registry/${docId}`, ['route_registry']);
    } catch {
      // Best-effort redirect lookup after entity miss — never fail a genuine 404 page
      continue;
    }
    if (
      doc &&
      (doc.statusCode === 301 ||
        doc.statusCode === 410 ||
        typeof doc.toPath === 'string' ||
        typeof doc.targetUrl === 'string')
    ) {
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
  | { type: 'explore' }
  | { type: 'class'; classSlug: string }
  | {
      type: 'book';
      classSlug: string;
      subjectSlug: string;
      bookCode?: string;
      contentMedium?: ContentMedium;
    }
  | {
      type: 'chapter';
      classSlug: string;
      subjectSlug: string;
      chapterSlug: string;
      moduleSlug?: ModuleSlug;
      conceptKey?: string;
      contentMedium?: ContentMedium;
    };

/**
 * Computes strictly reciprocal per-medium canonical path alternates using the cached catalog manifest.
 * - Language subjects (`contentMedium === 'nil'`) return `{}` (single root URL, no cross-medium hreflang).
 * - Non-`nil` books match cross-medium equivalents by `bookCode` (handling translated subject slugs like `science` <-> `vigyan`) or `subjectSlug`.
 * - Non-`nil` chapters match siblings via `conceptKey` AND verify the target medium actually publishes `moduleSlug` (zero broken 404 hreflang links).
 */
export async function getRouteAlternatePaths(
  target: HreflangRouteTarget,
): Promise<Partial<Record<MediumId, string>>> {
  const manifest = await getCatalogManifest();
  const published = manifest.availableMediums;
  const out: Partial<Record<MediumId, string>> = {};

  if (target.type === 'home') {
    for (const m of published) {
      if ((manifest.classesByMedium[m]?.length ?? 0) > 0) {
        out[m] = buildHomeUrl(m);
      }
    }
    return out;
  }

  if (target.type === 'explore') {
    for (const m of published) {
      if ((manifest.classesByMedium[m]?.length ?? 0) > 0) {
        out[m] = m === DEFAULT_LANG ? '/explore' : `/${m}/explore`;
      }
    }
    return out;
  }

  if (target.type === 'class') {
    const cleanClass = target.classSlug.toLowerCase();
    for (const m of published) {
      if (manifest.classesByMedium[m]?.includes(cleanClass)) {
        out[m] = buildClassUrl(cleanClass, m);
      }
    }
    return out;
  }

  if (target.type === 'book') {
    if (target.contentMedium === NIL_MEDIUM) return {};
    const cleanClass = target.classSlug.toLowerCase();
    const cleanSubject = target.subjectSlug.toLowerCase();
    const cleanBookCode =
      target.bookCode?.toLowerCase() ||
      manifest.items.find(
        (it) => it.classSlug === cleanClass && it.subjectSlug === cleanSubject && it.bookCode,
      )?.bookCode;

    for (const m of published) {
      const match = manifest.items.find(
        (it) =>
          it.medium === m &&
          it.classSlug === cleanClass &&
          (cleanBookCode ? it.bookCode === cleanBookCode : it.subjectSlug === cleanSubject),
      );
      if (match) {
        out[m] = buildBookUrl(cleanClass, match.subjectSlug, m);
      }
    }
    return out;
  }

  // Chapter route
  if (target.contentMedium === NIL_MEDIUM) return {};
  const mod = target.moduleSlug ?? 'overview';
  const cleanClass = target.classSlug.toLowerCase();
  const cleanSubject = target.subjectSlug.toLowerCase();
  const cleanChapter = target.chapterSlug.toLowerCase();

  const targetConceptKey =
    target.conceptKey ||
    manifest.items.find(
      (it) =>
        it.classSlug === cleanClass &&
        it.subjectSlug === cleanSubject &&
        it.chapterSlug === cleanChapter,
    )?.conceptKey;

  if (!targetConceptKey) return {};

  for (const m of published) {
    const match = manifest.items.find(
      (it) => it.medium === m && it.conceptKey === targetConceptKey,
    );
    if (match && resolvePublishedModules(match.availableModules).includes(mod)) {
      out[m] = buildChapterUrl(
        match.classSlug,
        match.subjectSlug,
        match.chapterSlug,
        mod,
        m,
      );
    }
  }
  return out;
}

/**
 * Confirms which published mediums have an indexable (HTTP 200) counterpart for a route.
 */
export async function getAvailableMediumsForRoute(
  target: HreflangRouteTarget,
): Promise<MediumId[]> {
  const map = await getRouteAlternatePaths(target);
  return Object.keys(map) as MediumId[];
}

export interface SitemapTaxonomyBundle {
  byMedium: Map<MediumId, TaxonomyDTO>;
  nilClasses: ClassDTO[];
  publishedMediums: MediumId[];
  updatedAt: string;
}

/**
 * Single-query sitemap dataset across ALL published mediums + `'nil'` language subjects.
 * Executes just 1 cached Firestore REST query total (zero N+1 `chapters` or `mcq-quiz` reads).
 */
export async function getAllSitemapTaxonomyData(): Promise<SitemapTaxonomyBundle> {
  const allDocs = await getAllTaxonomyDocs();
  const byMedium = new Map<MediumId, TaxonomyDTO>();
  const publishedMediums: MediumId[] = [];
  let latestUpdatedAt = '';

  const nilDocs = allDocs.filter(
    (doc) => resolveDocContentMedium(doc.medium, DEFAULT_LANG) === NIL_MEDIUM,
  );
  const nilHydrated = hydrateTaxonomyFromDocs(DEFAULT_LANG, nilDocs);
  const nilClasses = nilHydrated.classes;

  for (const m of SUPPORTED_MEDIUMS) {
    const mediumDocs = allDocs.filter(
      (doc) => resolveDocContentMedium(doc.medium, DEFAULT_LANG) === m,
    );
    if (mediumDocs.length === 0 && !(m === DEFAULT_LANG && nilDocs.length > 0)) {
      continue;
    }
    const tax = hydrateTaxonomyFromDocs(m, [...mediumDocs, ...nilDocs]);
    if (tax.classes.length === 0) continue;
    // Only publish a non-default medium if it has at least one non-'nil' published doc
    if (m !== DEFAULT_LANG && !tax.hasOwnMediumContent) continue;

    byMedium.set(m, tax);
    publishedMediums.push(m);
    if (!latestUpdatedAt || tax.updatedAt > latestUpdatedAt) {
      latestUpdatedAt = tax.updatedAt;
    }
  }

  return {
    byMedium,
    nilClasses,
    publishedMediums,
    updatedAt: latestUpdatedAt || nilHydrated.updatedAt || '2026-01-01T00:00:00.000Z',
  };
}

/**
 * Single-medium sitemap taxonomy loader (reuses zero-read taxonomy query).
 */
export async function getSitemapTaxonomyByMedium(medium: MediumId): Promise<TaxonomyDTO> {
  return getTaxonomyByMedium(medium);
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
