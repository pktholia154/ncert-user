import {
  FIRESTORE_DEFAULT_BASE,
  getAllSitemapTaxonomyData,
} from '@/lib/data/firestore-reader';
import {
  INDEXNOW_DEFAULT_BATCH_SIZE,
  getIndexNowKey,
  getIndexNowKeyInfo,
  isIndexNowEligiblePath,
  normalizeEligibleIndexNowUrl,
  submitIndexNowUrls,
  verifyIndexNowKeyLocation,
  type IndexNowKeyInfo,
  type IndexNowResult,
} from '@/lib/seo/indexnow';
import { buildSitemapShards } from '@/lib/seo/sitemap';
import { getSiteBaseUrl } from '@/lib/seo/structured-data';

// Conservative, search-engine-friendly automation limits
export const INDEXNOW_POLICY_DEFAULTS = {
  enabled: true,
  batchSize: INDEXNOW_DEFAULT_BATCH_SIZE, // 25 URLs per batch
  dailyLimit: 150, // Max 150 URLs per rolling 24h
  minIntervalMinutes: 30, // Min 30m between automated runs
  urlCooldownHours: 24, // Min 24h before same URL can be resubmitted
  coldStartRecencyDays: 7, // Unhydrated cold boot only considers last 7d updates
  coldStartBatchSize: 10, // Tiny calm initial boot batch
} as const;

export const INDEXNOW_POLICY_BOUNDS = {
  minBatchSize: 1,
  maxBatchSize: 50,
  minDailyLimit: 10,
  maxDailyLimit: 500,
  minIntervalMinutes: 15,
  maxIntervalMinutes: 1440,
  minUrlCooldownHours: 6,
  maxUrlCooldownHours: 168,
} as const;

export const MAX_TRACKED_URLS = 5000;
export const MAX_RECENT_LOGS = 30;
export const MIN_MANUAL_COOLDOWN_MS = 60 * 1000; // 60s manual anti-spam guard

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;

export interface IndexNowPolicyConfig {
  enabled: boolean;
  batchSize: number;
  dailyLimit: number;
  minIntervalMinutes: number;
  urlCooldownHours: number;
}

export interface IndexNowCandidate {
  url: string;
  pathname: string;
  lastmod: string;
  lastmodMs: number;
  isHub: boolean;
  priorityBoost?: boolean;
}

export interface IndexNowLedgerEntry {
  /** Last submitted sitemap/content `lastmod` ISO timestamp */
  l: string;
  /** Timestamp when this URL was last accepted by IndexNow */
  s: string;
}

export interface IndexNowDailyBucket {
  at: number;
  count: number;
}

export interface IndexNowRunLog {
  id: string;
  at: string;
  trigger: 'auto' | 'manual' | 'revalidate';
  submittedCount: number;
  status: number | null;
  ok: boolean;
  reason: string;
  sampleUrls: string[];
  skippedCount: number;
}

export interface IndexNowRuntimeState {
  policy: IndexNowPolicyConfig;
  /** True once state has been hydrated from durable Firestore storage in this process */
  firestoreHydrated: boolean;
  /** Compact hash -> { l: lastmodIso, s: submittedAtIso } map (bounded <= 5000) */
  ledger: Record<string, IndexNowLedgerEntry>;
  /** Rolling 24-hour submission buckets */
  dailyEvents: IndexNowDailyBucket[];
  /** Pending priority paths enqueued by `/api/revalidate` */
  priorityQueue: string[];
  lastRunAt: string | null;
  lastSuccessAt: string | null;
  lastManualRunAt: string | null;
  pausedUntil: string | null;
  consecutiveErrors: number;
  lastErrorReason: string | null;
  lastPreflightOk: boolean | null;
  lastPreflightAt: string | null;
  recentLogs: IndexNowRunLog[];
}

export interface IndexNowSelectionResult {
  selected: IndexNowCandidate[];
  skippedUnchanged: number;
  skippedCooldown: number;
  skippedColdStartOld: number;
  skippedDailyCap: number;
  pendingEligibleCount: number;
  submittedLast24h: number;
  remainingDailyQuota: number;
}

export interface IndexNowStatusSnapshot {
  key: IndexNowKeyInfo;
  policy: IndexNowPolicyConfig;
  firestoreHydrated: boolean;
  trackedUrlCount: number;
  totalCanonicalUrls: number;
  pendingEligibleCount: number;
  submittedLast24h: number;
  remainingDailyQuota: number;
  priorityQueueCount: number;
  lastRunAt: string | null;
  lastSuccessAt: string | null;
  nextEligibleRunAt: string | null;
  pausedUntil: string | null;
  consecutiveErrors: number;
  lastErrorReason: string | null;
  lastPreflightOk: boolean | null;
  lastPreflightAt: string | null;
  recentLogs: IndexNowRunLog[];
  searchEnginePolicyNote: string;
}

export interface IndexNowCycleResult {
  ran: boolean;
  reason: string;
  submission?: IndexNowResult;
  selection?: Omit<IndexNowSelectionResult, 'selected'> & { selectedCount: number };
  persistedToFirestore?: boolean;
  status: IndexNowStatusSnapshot;
}

function createDefaultState(): IndexNowRuntimeState {
  return {
    policy: {
      enabled: INDEXNOW_POLICY_DEFAULTS.enabled,
      batchSize: INDEXNOW_POLICY_DEFAULTS.batchSize,
      dailyLimit: INDEXNOW_POLICY_DEFAULTS.dailyLimit,
      minIntervalMinutes: INDEXNOW_POLICY_DEFAULTS.minIntervalMinutes,
      urlCooldownHours: INDEXNOW_POLICY_DEFAULTS.urlCooldownHours,
    },
    firestoreHydrated: false,
    ledger: {},
    dailyEvents: [],
    priorityQueue: [],
    lastRunAt: null,
    lastSuccessAt: null,
    lastManualRunAt: null,
    pausedUntil: null,
    consecutiveErrors: 0,
    lastErrorReason: null,
    lastPreflightOk: null,
    lastPreflightAt: null,
    recentLogs: [],
  };
}

let memoryState: IndexNowRuntimeState = createDefaultState();
let activeCyclePromise: Promise<IndexNowCycleResult> | null = null;
let schedulerStarted = false;

/**
 * Resets runtime state (used strictly in unit tests).
 */
export function resetIndexNowRuntimeState(): void {
  memoryState = createDefaultState();
}

/**
 * Computes a compact 12-character deterministic hex hash for a canonical URL
 * (zero Node.js built-in imports, portable across Node and Edge bundlers).
 */
export function hashIndexNowUrl(canonicalUrl: string): string {
  let h1 = 0xdeadbeef ^ canonicalUrl.length;
  let h2 = 0x41c6ce57 ^ canonicalUrl.length;
  for (let i = 0; i < canonicalUrl.length; i++) {
    const ch = canonicalUrl.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const part1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const part2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `${part1}${part2}`.slice(0, 12);
}

/**
 * Clamps user/config policy overrides strictly inside safe, non-aggressive boundaries.
 */
export function sanitizePolicyConfig(
  partial: Partial<IndexNowPolicyConfig> | undefined,
  base: IndexNowPolicyConfig = memoryState.policy,
): IndexNowPolicyConfig {
  const clamp = (val: unknown, fallback: number, min: number, max: number): number => {
    if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
    return Math.max(min, Math.min(max, Math.floor(val)));
  };

  return {
    enabled: typeof partial?.enabled === 'boolean' ? partial.enabled : base.enabled,
    batchSize: clamp(
      partial?.batchSize,
      base.batchSize,
      INDEXNOW_POLICY_BOUNDS.minBatchSize,
      INDEXNOW_POLICY_BOUNDS.maxBatchSize,
    ),
    dailyLimit: clamp(
      partial?.dailyLimit,
      base.dailyLimit,
      INDEXNOW_POLICY_BOUNDS.minDailyLimit,
      INDEXNOW_POLICY_BOUNDS.maxDailyLimit,
    ),
    minIntervalMinutes: clamp(
      partial?.minIntervalMinutes,
      base.minIntervalMinutes,
      INDEXNOW_POLICY_BOUNDS.minIntervalMinutes,
      INDEXNOW_POLICY_BOUNDS.maxIntervalMinutes,
    ),
    urlCooldownHours: clamp(
      partial?.urlCooldownHours,
      base.urlCooldownHours,
      INDEXNOW_POLICY_BOUNDS.minUrlCooldownHours,
      INDEXNOW_POLICY_BOUNDS.maxUrlCooldownHours,
    ),
  };
}

/**
 * Counts how many URLs were submitted during the rolling 24-hour window.
 */
export function countSubmittedLast24h(
  events: readonly IndexNowDailyBucket[],
  nowMs = Date.now(),
): number {
  const cutoff = nowMs - DAY_MS;
  let total = 0;
  for (const ev of events) {
    if (ev && typeof ev.at === 'number' && typeof ev.count === 'number' && ev.at > cutoff && ev.count > 0) {
      total += ev.count;
    }
  }
  return total;
}

/**
 * Computes conservative exponential backoff durations so errors never hammer search engines.
 */
export function computeBackoffMs(
  status: number | undefined,
  consecutiveErrors: number,
  retryAfterMs?: number,
): number {
  const errors = Math.max(1, consecutiveErrors);
  if (status === 429) {
    if (typeof retryAfterMs === 'number' && retryAfterMs > 0) {
      return Math.max(HOUR_MS, Math.min(DAY_MS, retryAfterMs));
    }
    return Math.min(DAY_MS, 6 * HOUR_MS * errors);
  }
  if (status === 403 || status === 422) {
    // Key ownership or host mismatch — pause 12h so admin can fix without burning domain trust
    return 12 * HOUR_MS;
  }
  if (status === 400) {
    return 6 * HOUR_MS;
  }
  // 5xx or transient network issue: 15m -> 30m -> 1h -> 3h -> 6h -> 12h -> 24h
  const steps = [15 * MINUTE_MS, 30 * MINUTE_MS, HOUR_MS, 3 * HOUR_MS, 6 * HOUR_MS, 12 * HOUR_MS, DAY_MS];
  return steps[Math.min(errors - 1, steps.length - 1)];
}

/**
 * Classifies whether a canonical URL is a top-level hub (home, explore, class, or book page).
 */
export function isHubPath(pathname: string): boolean {
  const parts = pathname.split('/').filter(Boolean);
  if (parts.length === 0) return true; // `/`
  if (parts.length === 1) return true; // `/explore`, `/class-10`, `/hi`
  if (parts.length === 2) return true; // `/class-10/science`, `/hi/explore`, `/hi/class-10`
  if (parts.length === 3 && parts[0].length === 2) return true; // `/hi/class-10/science`
  return false;
}

/**
 * Pure smart delta-selection engine:
 * - Only selects policy-eligible canonical URLs.
 * - Skips URLs already submitted with the same or newer `lastmod`.
 * - Enforces per-URL cooldown (default 24h) to prevent rapid edit thrashing.
 * - On an unhydrated cold-start boot, limits auto-submissions to recently modified URLs
 *   (last 7 days) and caps at 10 URLs so container restarts never burst-submit.
 * - Prioritizes explicitly queued revalidate URLs -> hubs -> newest chapters.
 */
export function selectSmartBatch(
  candidates: readonly IndexNowCandidate[],
  state: Pick<IndexNowRuntimeState, 'policy' | 'ledger' | 'dailyEvents' | 'priorityQueue' | 'firestoreHydrated'>,
  options: {
    nowMs?: number;
    trigger: 'auto' | 'manual' | 'revalidate';
  },
): IndexNowSelectionResult {
  const nowMs = options.nowMs ?? Date.now();
  const submittedLast24h = countSubmittedLast24h(state.dailyEvents, nowMs);
  const remainingDailyQuota = Math.max(0, state.policy.dailyLimit - submittedLast24h);
  const urlCooldownMs = state.policy.urlCooldownHours * HOUR_MS;
  const prioritySet = new Set(state.priorityQueue);

  const isColdAutoBoot = options.trigger === 'auto' && !state.firestoreHydrated;
  const coldCutoffMs = nowMs - INDEXNOW_POLICY_DEFAULTS.coldStartRecencyDays * DAY_MS;

  const effectiveBatchCap = isColdAutoBoot
    ? Math.min(state.policy.batchSize, INDEXNOW_POLICY_DEFAULTS.coldStartBatchSize, remainingDailyQuota)
    : Math.min(state.policy.batchSize, remainingDailyQuota);

  let skippedUnchanged = 0;
  let skippedCooldown = 0;
  let skippedColdStartOld = 0;
  const eligible: IndexNowCandidate[] = [];
  const seenUrls = new Set<string>();

  for (const candidate of candidates) {
    if (!candidate.url || seenUrls.has(candidate.url)) continue;
    const pathCheck = isIndexNowEligiblePath(candidate.pathname);
    if (!pathCheck.eligible) continue;
    seenUrls.add(candidate.url);

    const hash = hashIndexNowUrl(candidate.url);
    const prev = state.ledger[hash];

    if (prev) {
      const prevSubmittedMs = Date.parse(prev.s);
      const prevLastmodMs = Date.parse(prev.l);

      // Skip if content timestamp has not moved forward since last accepted submission
      if (!Number.isNaN(prevLastmodMs) && candidate.lastmodMs <= prevLastmodMs) {
        skippedUnchanged += 1;
        continue;
      }

      // Enforce per-URL cooldown even if `lastmod` changed (prevents edit thrashing)
      if (!Number.isNaN(prevSubmittedMs) && nowMs - prevSubmittedMs < urlCooldownMs) {
        skippedCooldown += 1;
        continue;
      }
    } else if (isColdAutoBoot && !candidate.priorityBoost && !prioritySet.has(candidate.pathname)) {
      // On cold restart without durable Firestore history, only ping recently updated URLs
      if (candidate.lastmodMs < coldCutoffMs) {
        skippedColdStartOld += 1;
        continue;
      }
    }

    eligible.push({
      ...candidate,
      priorityBoost: candidate.priorityBoost || prioritySet.has(candidate.pathname),
    });
  }

  // Sort: priority queue first -> newest lastmod -> hubs before deep modules -> alphabetical
  eligible.sort((a, b) => {
    if (Boolean(a.priorityBoost) !== Boolean(b.priorityBoost)) {
      return a.priorityBoost ? -1 : 1;
    }
    if (b.lastmodMs !== a.lastmodMs) {
      return b.lastmodMs - a.lastmodMs;
    }
    if (a.isHub !== b.isHub) {
      return a.isHub ? -1 : 1;
    }
    return a.url.localeCompare(b.url);
  });

  const selected = effectiveBatchCap > 0 ? eligible.slice(0, effectiveBatchCap) : [];
  const skippedDailyCap = Math.max(0, eligible.length - selected.length);

  return {
    selected,
    skippedUnchanged,
    skippedCooldown,
    skippedColdStartOld,
    skippedDailyCap,
    pendingEligibleCount: eligible.length,
    submittedLast24h,
    remainingDailyQuota,
  };
}

/**
 * Prunes the ledger cleanly to `MAX_TRACKED_URLS` (keeps most recently submitted entries).
 */
export function pruneLedger(
  ledger: Record<string, IndexNowLedgerEntry>,
  maxEntries = MAX_TRACKED_URLS,
): Record<string, IndexNowLedgerEntry> {
  const entries = Object.entries(ledger);
  if (entries.length <= maxEntries) return ledger;

  entries.sort((a, b) => {
    const msA = Date.parse(a[1].s) || 0;
    const msB = Date.parse(b[1].s) || 0;
    return msB - msA;
  });

  const pruned: Record<string, IndexNowLedgerEntry> = {};
  for (let i = 0; i < maxEntries; i++) {
    pruned[entries[i][0]] = entries[i][1];
  }
  return pruned;
}

/**
 * Applies the outcome of an IndexNow dispatch immutably onto the runtime state.
 */
export function applySubmissionOutcome(
  state: IndexNowRuntimeState,
  params: {
    trigger: 'auto' | 'manual' | 'revalidate';
    attempted: IndexNowCandidate[];
    result: IndexNowResult;
    nowMs?: number;
  },
): IndexNowRuntimeState {
  const nowMs = params.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const cutoff = nowMs - DAY_MS;

  const nextDailyEvents = state.dailyEvents.filter((ev) => ev.at > cutoff && ev.count > 0);
  const nextLedger = { ...state.ledger };
  const submittedSet = new Set(params.result.submittedUrls ?? []);
  const candidateByUrl = new Map(params.attempted.map((c) => [c.url, c]));
  const submittedPathnames = new Set<string>();

  if (params.result.submitted && submittedSet.size > 0) {
    for (const url of submittedSet) {
      const candidate = candidateByUrl.get(url);
      if (!candidate) continue;
      const hash = hashIndexNowUrl(url);
      nextLedger[hash] = { l: candidate.lastmod, s: nowIso };
      submittedPathnames.add(candidate.pathname);
    }
    nextDailyEvents.push({ at: nowMs, count: submittedSet.size });
  }

  const nextPriorityQueue = state.priorityQueue.filter((p) => !submittedPathnames.has(p));
  const nextConsecutiveErrors = params.result.submitted ? 0 : state.consecutiveErrors + 1;
  const pausedUntil = params.result.submitted
    ? null
    : new Date(
        nowMs + computeBackoffMs(params.result.status, nextConsecutiveErrors, params.result.retryAfterMs),
      ).toISOString();

  const logEntry: IndexNowRunLog = {
    id: `${nowMs}-${Math.random().toString(36).slice(2, 7)}`,
    at: nowIso,
    trigger: params.trigger,
    submittedCount: params.result.urlCount,
    status: params.result.status ?? null,
    ok: params.result.submitted,
    reason: params.result.reason || (params.result.submitted ? 'Submitted' : 'Failed'),
    sampleUrls: (params.result.submittedUrls ?? []).slice(0, 5),
    skippedCount: params.result.skippedUrls?.length ?? 0,
  };

  return {
    ...state,
    ledger: pruneLedger(nextLedger),
    dailyEvents: nextDailyEvents.slice(-120),
    priorityQueue: nextPriorityQueue,
    lastRunAt: nowIso,
    lastSuccessAt: params.result.submitted ? nowIso : state.lastSuccessAt,
    lastManualRunAt: params.trigger === 'manual' ? nowIso : state.lastManualRunAt,
    pausedUntil,
    consecutiveErrors: nextConsecutiveErrors,
    lastErrorReason: params.result.submitted ? null : logEntry.reason,
    recentLogs: [logEntry, ...state.recentLogs].slice(0, MAX_RECENT_LOGS),
  };
}

// ---------------------------------------------------------------------------
async function loadLocalSnapshotOnce(): Promise<void> {
  // Runtime state is kept in process memory and hydrated durably from Firestore
  // when accessed via verified admin requests (no ephemeral disk writes required).
}

async function saveLocalSnapshot(): Promise<void> {
  // Intentionally no-op: durable state lives in Firestore (`indexnow_state/{status,ledger}`).
}

function mergeStates(
  current: IndexNowRuntimeState,
  incoming: Partial<IndexNowRuntimeState>,
): IndexNowRuntimeState {
  const mergedLedger: Record<string, IndexNowLedgerEntry> = { ...current.ledger };
  if (incoming.ledger && typeof incoming.ledger === 'object') {
    for (const [k, v] of Object.entries(incoming.ledger)) {
      if (!/^[a-f0-9]{12}$/.test(k)) continue;
      if (!v || typeof v !== 'object' || typeof v.l !== 'string' || typeof v.s !== 'string') {
        continue;
      }
      const prev = mergedLedger[k];
      if (!prev || Date.parse(v.s) > Date.parse(prev.s)) {
        mergedLedger[k] = { l: v.l.slice(0, 40), s: v.s.slice(0, 40) };
      }
    }
  }

  const nowMs = Date.now();
  const cutoff = nowMs - DAY_MS;
  const eventMap = new Map<number, number>();
  for (const ev of [...current.dailyEvents, ...(Array.isArray(incoming.dailyEvents) ? incoming.dailyEvents : [])]) {
    if (ev && typeof ev.at === 'number' && typeof ev.count === 'number' && ev.at > cutoff && ev.count > 0) {
      eventMap.set(ev.at, Math.max(eventMap.get(ev.at) ?? 0, Math.floor(ev.count)));
    }
  }
  const mergedEvents = Array.from(eventMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([at, count]) => ({ at, count }))
    .slice(-120);

  const logById = new Map<string, IndexNowRunLog>();
  for (const log of [...(Array.isArray(incoming.recentLogs) ? incoming.recentLogs : []), ...current.recentLogs]) {
    if (log && typeof log.id === 'string' && typeof log.at === 'string') {
      logById.set(log.id, log);
    }
  }
  const mergedLogs = Array.from(logById.values())
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
    .slice(0, MAX_RECENT_LOGS);

  const latestIso = (a: string | null | undefined, b: string | null | undefined): string | null => {
    if (!a) return b || null;
    if (!b) return a || null;
    return Date.parse(a) >= Date.parse(b) ? a : b;
  };

  return {
    policy: sanitizePolicyConfig(incoming.policy, current.policy),
    firestoreHydrated: Boolean(current.firestoreHydrated || incoming.firestoreHydrated),
    ledger: pruneLedger(mergedLedger),
    dailyEvents: mergedEvents,
    priorityQueue: Array.from(
      new Set([
        ...(Array.isArray(incoming.priorityQueue)
          ? incoming.priorityQueue.filter((p): p is string => typeof p === 'string' && p.startsWith('/'))
          : []),
        ...current.priorityQueue,
      ]),
    ).slice(0, 100),
    lastRunAt: latestIso(current.lastRunAt, incoming.lastRunAt),
    lastSuccessAt: latestIso(current.lastSuccessAt, incoming.lastSuccessAt),
    lastManualRunAt: latestIso(current.lastManualRunAt, incoming.lastManualRunAt),
    pausedUntil: latestIso(current.pausedUntil, incoming.pausedUntil),
    consecutiveErrors:
      typeof incoming.consecutiveErrors === 'number' && incoming.consecutiveErrors >= 0
        ? Math.min(100, Math.floor(incoming.consecutiveErrors))
        : current.consecutiveErrors,
    lastErrorReason: incoming.lastErrorReason !== undefined ? incoming.lastErrorReason : current.lastErrorReason,
    lastPreflightOk: typeof incoming.lastPreflightOk === 'boolean' ? incoming.lastPreflightOk : current.lastPreflightOk,
    lastPreflightAt: latestIso(current.lastPreflightAt, incoming.lastPreflightAt),
    recentLogs: mergedLogs,
  };
}

// ---------------------------------------------------------------------------
// Firestore REST Persistence (strictly authenticated via Admin Bearer Token)
// ---------------------------------------------------------------------------

function toFsValue(val: unknown): Record<string, unknown> {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    return Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val };
  }
  if (typeof val === 'string') return { stringValue: val };
  if (Array.isArray(val)) return { arrayValue: { values: val.map(toFsValue) } };
  if (typeof val === 'object') {
    const fields: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v !== undefined) fields[k] = toFsValue(v);
    }
    return { mapValue: { fields } };
  }
  return { nullValue: null };
}

function fromFsValue(val: unknown): unknown {
  if (!val || typeof val !== 'object') return undefined;
  const v = val as Record<string, unknown>;
  if ('nullValue' in v) return null;
  if ('booleanValue' in v) return Boolean(v.booleanValue);
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('stringValue' in v) return v.stringValue;
  if ('timestampValue' in v) return v.timestampValue;
  if ('arrayValue' in v) {
    const arr = v.arrayValue as { values?: unknown[] } | undefined;
    return Array.isArray(arr?.values) ? arr.values.map(fromFsValue) : [];
  }
  if ('mapValue' in v) {
    const map = v.mapValue as { fields?: Record<string, unknown> } | undefined;
    const out: Record<string, unknown> = {};
    if (map?.fields) {
      for (const [k, fv] of Object.entries(map.fields)) {
        out[k] = fromFsValue(fv);
      }
    }
    return out;
  }
  return undefined;
}

function decodeFsFields(doc: { fields?: Record<string, unknown> } | null): Record<string, unknown> | null {
  if (!doc?.fields) return null;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(doc.fields)) {
    out[k] = fromFsValue(v);
  }
  return out;
}

export async function hydrateIndexNowStateFromFirestore(adminIdToken: string): Promise<boolean> {
  if (!adminIdToken) return false;
  await loadLocalSnapshotOnce();

  try {
    const [statusRes, ledgerRes] = await Promise.all([
      fetch(`${FIRESTORE_DEFAULT_BASE}/indexnow_state/status`, {
        method: 'GET',
        headers: { Authorization: `Bearer ${adminIdToken}` },
        cache: 'no-store',
        signal: AbortSignal.timeout(5000),
      }),
      fetch(`${FIRESTORE_DEFAULT_BASE}/indexnow_state/ledger`, {
        method: 'GET',
        headers: { Authorization: `Bearer ${adminIdToken}` },
        cache: 'no-store',
        signal: AbortSignal.timeout(5000),
      }),
    ]);

    if (!statusRes.ok && statusRes.status !== 404) return false;
    if (!ledgerRes.ok && ledgerRes.status !== 404) return false;

    const statusDoc = statusRes.ok
      ? decodeFsFields((await statusRes.json()) as { fields?: Record<string, unknown> })
      : null;
    const ledgerDoc = ledgerRes.ok
      ? decodeFsFields((await ledgerRes.json()) as { fields?: Record<string, unknown> })
      : null;

    memoryState = mergeStates(memoryState, {
      ...(statusDoc
        ? {
            policy: statusDoc.policy as Partial<IndexNowPolicyConfig> | undefined,
            dailyEvents: statusDoc.dailyEvents as IndexNowDailyBucket[] | undefined,
            priorityQueue: statusDoc.priorityQueue as string[] | undefined,
            lastRunAt: (statusDoc.lastRunAt as string | null) ?? null,
            lastSuccessAt: (statusDoc.lastSuccessAt as string | null) ?? null,
            lastManualRunAt: (statusDoc.lastManualRunAt as string | null) ?? null,
            pausedUntil: (statusDoc.pausedUntil as string | null) ?? null,
            consecutiveErrors:
              typeof statusDoc.consecutiveErrors === 'number' ? statusDoc.consecutiveErrors : 0,
            lastErrorReason: (statusDoc.lastErrorReason as string | null) ?? null,
            lastPreflightOk:
              typeof statusDoc.lastPreflightOk === 'boolean' ? statusDoc.lastPreflightOk : null,
            lastPreflightAt: (statusDoc.lastPreflightAt as string | null) ?? null,
            recentLogs: statusDoc.recentLogs as IndexNowRunLog[] | undefined,
          }
        : {}),
      ...(ledgerDoc?.entries
        ? { ledger: ledgerDoc.entries as Record<string, IndexNowLedgerEntry> }
        : {}),
      firestoreHydrated: true,
    });

    await saveLocalSnapshot();
    return true;
  } catch {
    return false;
  }
}

export async function persistIndexNowStateToFirestore(adminIdToken: string): Promise<boolean> {
  if (!adminIdToken) return false;
  const nowIso = new Date().toISOString();

  const statusFields = toFsValue({
    policy: memoryState.policy,
    dailyEvents: memoryState.dailyEvents.slice(-120),
    priorityQueue: memoryState.priorityQueue.slice(0, 100),
    lastRunAt: memoryState.lastRunAt,
    lastSuccessAt: memoryState.lastSuccessAt,
    lastManualRunAt: memoryState.lastManualRunAt,
    pausedUntil: memoryState.pausedUntil,
    consecutiveErrors: memoryState.consecutiveErrors,
    lastErrorReason: memoryState.lastErrorReason,
    lastPreflightOk: memoryState.lastPreflightOk,
    lastPreflightAt: memoryState.lastPreflightAt,
    recentLogs: memoryState.recentLogs.slice(0, MAX_RECENT_LOGS),
    updatedAt: nowIso,
  }) as { mapValue: { fields: Record<string, unknown> } };

  const ledgerFields = toFsValue({
    entries: pruneLedger(memoryState.ledger),
    entryCount: Object.keys(memoryState.ledger).length,
    updatedAt: nowIso,
  }) as { mapValue: { fields: Record<string, unknown> } };

  try {
    const [sRes, lRes] = await Promise.all([
      fetch(`${FIRESTORE_DEFAULT_BASE}/indexnow_state/status`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${adminIdToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ fields: statusFields.mapValue.fields }),
        cache: 'no-store',
        signal: AbortSignal.timeout(6000),
      }),
      fetch(`${FIRESTORE_DEFAULT_BASE}/indexnow_state/ledger`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${adminIdToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ fields: ledgerFields.mapValue.fields }),
        cache: 'no-store',
        signal: AbortSignal.timeout(6000),
      }),
    ]);

    return sRes.ok && lRes.ok;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Live Sitemap Candidate Collector (reuses 1 cached Firestore query!)
// ---------------------------------------------------------------------------

export async function collectCanonicalIndexNowCandidates(): Promise<IndexNowCandidate[]> {
  const bundle = await getAllSitemapTaxonomyData();
  const { manifest, shardsById } = buildSitemapShards(bundle);
  const host = new URL(getSiteBaseUrl()).host;

  const candidates: IndexNowCandidate[] = [];
  const seen = new Set<string>();

  for (const shard of manifest) {
    const entries = shardsById.get(shard.id) ?? [];
    for (const entry of entries) {
      const canonicalUrl = normalizeEligibleIndexNowUrl(entry.loc, host);
      if (!canonicalUrl || seen.has(canonicalUrl)) continue;
      seen.add(canonicalUrl);

      const pathname = new URL(canonicalUrl).pathname || '/';
      const parsedMs = Date.parse(entry.lastmod);
      const lastmodMs = Number.isNaN(parsedMs) ? 0 : parsedMs;
      const lastmod = lastmodMs > 0 ? new Date(lastmodMs).toISOString() : '2026-01-01T00:00:00.000Z';

      candidates.push({
        url: canonicalUrl,
        pathname,
        lastmod,
        lastmodMs,
        isHub: isHubPath(pathname),
      });
    }
  }

  return candidates;
}

/**
 * Builds the non-secret status snapshot returned to the Admin IndexNow Control Panel.
 */
export async function getIndexNowStatusSnapshot(options?: {
  adminIdToken?: string;
  includeLiveCounts?: boolean;
}): Promise<IndexNowStatusSnapshot> {
  await loadLocalSnapshotOnce();
  if (options?.adminIdToken && !memoryState.firestoreHydrated) {
    await hydrateIndexNowStateFromFirestore(options.adminIdToken);
  }

  const nowMs = Date.now();
  const submittedLast24h = countSubmittedLast24h(memoryState.dailyEvents, nowMs);
  const remainingDailyQuota = Math.max(0, memoryState.policy.dailyLimit - submittedLast24h);

  let totalCanonicalUrls = 0;
  let pendingEligibleCount = 0;

  if (options?.includeLiveCounts !== false) {
    try {
      const candidates = await collectCanonicalIndexNowCandidates();
      totalCanonicalUrls = candidates.length;
      const preview = selectSmartBatch(candidates, memoryState, {
        nowMs,
        trigger: 'manual',
      });
      pendingEligibleCount = preview.pendingEligibleCount;
    } catch {
      // Best-effort diagnostics
    }
  }

  const lastRunMs = memoryState.lastRunAt ? Date.parse(memoryState.lastRunAt) : NaN;
  const pausedMs = memoryState.pausedUntil ? Date.parse(memoryState.pausedUntil) : NaN;
  const intervalTargetMs = !Number.isNaN(lastRunMs)
    ? lastRunMs + memoryState.policy.minIntervalMinutes * MINUTE_MS
    : nowMs;
  const nextMs = !Number.isNaN(pausedMs) ? Math.max(intervalTargetMs, pausedMs) : intervalTargetMs;

  return {
    key: getIndexNowKeyInfo(),
    policy: { ...memoryState.policy },
    firestoreHydrated: memoryState.firestoreHydrated,
    trackedUrlCount: Object.keys(memoryState.ledger).length,
    totalCanonicalUrls,
    pendingEligibleCount,
    submittedLast24h,
    remainingDailyQuota,
    priorityQueueCount: memoryState.priorityQueue.length,
    lastRunAt: memoryState.lastRunAt,
    lastSuccessAt: memoryState.lastSuccessAt,
    nextEligibleRunAt: new Date(nextMs).toISOString(),
    pausedUntil: memoryState.pausedUntil,
    consecutiveErrors: memoryState.consecutiveErrors,
    lastErrorReason: memoryState.lastErrorReason,
    lastPreflightOk: memoryState.lastPreflightOk,
    lastPreflightAt: memoryState.lastPreflightAt,
    recentLogs: memoryState.recentLogs.slice(0, 15),
    searchEnginePolicyNote:
      'IndexNow notifies participating engines (Bing, Yandex, Seznam, Naver). Google uses your live /sitemap.xml shards and accurate <lastmod> timestamps instead.',
  };
}

/**
 * Updates policy settings (strictly clamped to safe non-aggressive bounds).
 */
export async function updateIndexNowPolicy(
  partial: Partial<IndexNowPolicyConfig>,
  adminIdToken?: string,
): Promise<{ status: IndexNowStatusSnapshot; persistedToFirestore: boolean }> {
  await loadLocalSnapshotOnce();
  if (adminIdToken && !memoryState.firestoreHydrated) {
    await hydrateIndexNowStateFromFirestore(adminIdToken);
  }
  memoryState = {
    ...memoryState,
    policy: sanitizePolicyConfig(partial, memoryState.policy),
  };
  await saveLocalSnapshot();
  const persistedToFirestore = adminIdToken
    ? await persistIndexNowStateToFirestore(adminIdToken)
    : false;
  const status = await getIndexNowStatusSnapshot({ includeLiveCounts: true });
  return { status, persistedToFirestore };
}

/**
 * Clears any active backoff pause window (admin-only action).
 */
export async function clearIndexNowPause(
  adminIdToken?: string,
): Promise<{ status: IndexNowStatusSnapshot; persistedToFirestore: boolean }> {
  await loadLocalSnapshotOnce();
  memoryState = {
    ...memoryState,
    pausedUntil: null,
    consecutiveErrors: 0,
    lastErrorReason: null,
  };
  await saveLocalSnapshot();
  const persistedToFirestore = adminIdToken
    ? await persistIndexNowStateToFirestore(adminIdToken)
    : false;
  const status = await getIndexNowStatusSnapshot({ includeLiveCounts: true });
  return { status, persistedToFirestore };
}

/**
 * Safely enqueues canonical paths updated/published via `/api/revalidate` so they are
 * prioritized on the very next calm cycle instead of burst-submitting immediately.
 */
export async function enqueueIndexNowPaths(
  pathsOrUrls: readonly string[],
  adminIdToken?: string,
): Promise<{ queued: number; totalQueued: number }> {
  await loadLocalSnapshotOnce();
  const host = new URL(getSiteBaseUrl()).host;
  const queueSet = new Set(memoryState.priorityQueue);
  let queued = 0;

  for (const raw of pathsOrUrls) {
    const canonical = normalizeEligibleIndexNowUrl(raw, host);
    if (!canonical) continue;
    const pathname = new URL(canonical).pathname || '/';
    if (!queueSet.has(pathname)) {
      queueSet.add(pathname);
      queued += 1;
    }
  }

  memoryState = {
    ...memoryState,
    priorityQueue: Array.from(queueSet).slice(0, 100),
  };
  await saveLocalSnapshot();
  if (adminIdToken && queued > 0) {
    await persistIndexNowStateToFirestore(adminIdToken);
  }
  return { queued, totalQueued: memoryState.priorityQueue.length };
}

/**
 * Executes a single serialized, rate-limited, policy-checked IndexNow submission cycle.
 */
export async function runSmartIndexNowCycle(options: {
  trigger: 'auto' | 'manual' | 'revalidate';
  adminIdToken?: string;
  dryRun?: boolean;
}): Promise<IndexNowCycleResult> {
  if (activeCyclePromise && !options.dryRun) {
    return activeCyclePromise;
  }

  const execute = async (): Promise<IndexNowCycleResult> => {
    await loadLocalSnapshotOnce();
    if (options.adminIdToken && !memoryState.firestoreHydrated) {
      await hydrateIndexNowStateFromFirestore(options.adminIdToken);
    }

    const nowMs = Date.now();
    const key = getIndexNowKey();

    if (!key) {
      return {
        ran: false,
        reason: 'INDEXNOW_KEY is not configured in server environment variables',
        status: await getIndexNowStatusSnapshot({ includeLiveCounts: !options.dryRun }),
      };
    }

    if (options.trigger !== 'manual' && !memoryState.policy.enabled) {
      return {
        ran: false,
        reason: 'Automated IndexNow submission is paused by policy setting',
        status: await getIndexNowStatusSnapshot({ includeLiveCounts: false }),
      };
    }

    // Respect backoff / pause window
    if (memoryState.pausedUntil && !options.dryRun) {
      const pausedMs = Date.parse(memoryState.pausedUntil);
      if (!Number.isNaN(pausedMs) && nowMs < pausedMs) {
        return {
          ran: false,
          reason: `Backing off until ${memoryState.pausedUntil} (${memoryState.lastErrorReason || 'previous error'})`,
          status: await getIndexNowStatusSnapshot({ includeLiveCounts: false }),
        };
      }
    }

    // Respect minimum interval between runs
    if (options.trigger === 'auto' || options.trigger === 'revalidate') {
      const lastRunMs = memoryState.lastRunAt ? Date.parse(memoryState.lastRunAt) : NaN;
      const minGapMs = memoryState.policy.minIntervalMinutes * MINUTE_MS;
      if (!Number.isNaN(lastRunMs) && nowMs - lastRunMs < minGapMs) {
        return {
          ran: false,
          reason: `Cooldown active (minimum ${memoryState.policy.minIntervalMinutes}m between automated batches)`,
          status: await getIndexNowStatusSnapshot({ includeLiveCounts: false }),
        };
      }
    } else if (options.trigger === 'manual' && !options.dryRun) {
      const lastManualMs = memoryState.lastManualRunAt ? Date.parse(memoryState.lastManualRunAt) : NaN;
      if (!Number.isNaN(lastManualMs) && nowMs - lastManualMs < MIN_MANUAL_COOLDOWN_MS) {
        return {
          ran: false,
          reason: 'Please wait 60 seconds between manual submissions',
          status: await getIndexNowStatusSnapshot({ includeLiveCounts: false }),
        };
      }
    }

    let candidates: IndexNowCandidate[] = [];
    try {
      candidates = await collectCanonicalIndexNowCandidates();
    } catch {
      return {
        ran: false,
        reason: 'Could not load live canonical sitemap candidates',
        status: await getIndexNowStatusSnapshot({ includeLiveCounts: false }),
      };
    }

    const selection = selectSmartBatch(candidates, memoryState, {
      nowMs,
      trigger: options.trigger,
    });

    const selectionSummary = {
      selectedCount: selection.selected.length,
      skippedUnchanged: selection.skippedUnchanged,
      skippedCooldown: selection.skippedCooldown,
      skippedColdStartOld: selection.skippedColdStartOld,
      skippedDailyCap: selection.skippedDailyCap,
      pendingEligibleCount: selection.pendingEligibleCount,
      submittedLast24h: selection.submittedLast24h,
      remainingDailyQuota: selection.remainingDailyQuota,
    };

    if (selection.selected.length === 0) {
      const reason =
        selection.remainingDailyQuota === 0
          ? `Daily submission cap reached (${memoryState.policy.dailyLimit}/24h)`
          : 'All canonical URLs are up to date (nothing new or modified to submit)';
      return {
        ran: false,
        reason,
        selection: selectionSummary,
        status: await getIndexNowStatusSnapshot({ includeLiveCounts: false }),
      };
    }

    if (options.dryRun) {
      return {
        ran: false,
        reason: `Dry run: ${selection.selected.length} URL(s) eligible for next calm batch`,
        selection: selectionSummary,
        submission: {
          submitted: false,
          urlCount: selection.selected.length,
          submittedUrls: selection.selected.map((c) => c.url),
          reason: 'Preview only (no external request sent)',
        },
        status: await getIndexNowStatusSnapshot({ includeLiveCounts: false }),
      };
    }

    // Verify public key file before submitting in production
    if (process.env.NODE_ENV === 'production') {
      const preflight = await verifyIndexNowKeyLocation(key);
      memoryState = {
        ...memoryState,
        lastPreflightOk: preflight.ok,
        lastPreflightAt: preflight.checkedAt,
      };
      if (!preflight.ok) {
        const failedResult: IndexNowResult = {
          submitted: false,
          status: preflight.status,
          urlCount: 0,
          reason: preflight.reason || 'Key verification failed',
        };
        memoryState = applySubmissionOutcome(memoryState, {
          trigger: options.trigger,
          attempted: selection.selected,
          result: failedResult,
          nowMs,
        });
        await saveLocalSnapshot();
        const persisted = options.adminIdToken
          ? await persistIndexNowStateToFirestore(options.adminIdToken)
          : false;
        return {
          ran: true,
          reason: failedResult.reason || 'Key verification failed',
          submission: failedResult,
          selection: selectionSummary,
          persistedToFirestore: persisted,
          status: await getIndexNowStatusSnapshot({ includeLiveCounts: true }),
        };
      }
    }

    const submission = await submitIndexNowUrls(
      selection.selected.map((c) => c.url),
      {
        maxBatchSize: selection.selected.length,
        skipPreflight: true, // Already checked above
        verifyLiveUrls: process.env.NODE_ENV === 'production',
      },
    );

    memoryState = applySubmissionOutcome(memoryState, {
      trigger: options.trigger,
      attempted: selection.selected,
      result: submission,
      nowMs,
    });
    await saveLocalSnapshot();
    const persisted = options.adminIdToken
      ? await persistIndexNowStateToFirestore(options.adminIdToken)
      : false;

    return {
      ran: true,
      reason: submission.reason || (submission.submitted ? 'Submitted batch' : 'Submission failed'),
      submission,
      selection: selectionSummary,
      persistedToFirestore: persisted,
      status: await getIndexNowStatusSnapshot({ includeLiveCounts: true }),
    };
  };

  if (options.dryRun) {
    return execute();
  }

  activeCyclePromise = execute().finally(() => {
    activeCyclePromise = null;
  });
  return activeCyclePromise;
}

/**
 * Starts the non-aggressive, in-process background IndexNow scheduler.
 * Runs ONLY in production Node.js runtime and skips cleanly when `INDEXNOW_KEY` is unset.
 */
export function startIndexNowScheduler(): void {
  if (schedulerStarted) return;
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  if (process.env.NODE_ENV !== 'production') return;
  if (process.env.NEXT_PHASE === 'phase-production-build') return;

  schedulerStarted = true;

  // Initial calm check 60 seconds after boot (lets startup prewarm complete first)
  const initialTimer = setTimeout(() => {
    void runSmartIndexNowCycle({ trigger: 'auto' }).catch(() => {
      // Background scheduler must never crash the server
    });
  }, 60 * 1000);
  if (typeof initialTimer === 'object' && typeof initialTimer.unref === 'function') {
    initialTimer.unref();
  }

  // Subsequent calm checks every 30 minutes (actual dispatches still gated by interval, daily cap, delta check & backoff)
  const intervalTimer = setInterval(() => {
    void runSmartIndexNowCycle({ trigger: 'auto' }).catch(() => {
      // Background scheduler must never crash the server
    });
  }, INDEXNOW_POLICY_DEFAULTS.minIntervalMinutes * MINUTE_MS);
  if (typeof intervalTimer === 'object' && typeof intervalTimer.unref === 'function') {
    intervalTimer.unref();
  }
}
