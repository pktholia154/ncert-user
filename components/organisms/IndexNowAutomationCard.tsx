'use client';

import React, { useCallback, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  PauseCircle,
  Play,
  RefreshCw,
  Send,
  ShieldCheck,
} from 'lucide-react';

interface IndexNowPolicyConfig {
  enabled: boolean;
  batchSize: number;
  dailyLimit: number;
  minIntervalMinutes: number;
  urlCooldownHours: number;
}

interface IndexNowRunLog {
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

interface IndexNowStatusSnapshot {
  key: {
    configured: boolean;
    maskedKey: string | null;
    keyLocation: string;
    rootKeyPath: string | null;
  };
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

interface IndexNowAutomationCardProps {
  user: User;
}

function formatShortTime(iso: string | null): string {
  if (!iso) return '—';
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return '—';
  return new Date(ms).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function IndexNowAutomationCard({ user }: IndexNowAutomationCardProps) {
  const [status, setStatus] = useState<IndexNowStatusSnapshot | null>(null);
  const [draftPolicy, setDraftPolicy] = useState<IndexNowPolicyConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: 'ok' | 'warn' | 'err'; text: string } | null>(null);
  const [previewUrls, setPreviewUrls] = useState<string[] | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [nowMs, setNowMs] = useState<number>(0);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    try {
      const idToken = await user.getIdToken();
      const res = await fetch('/api/indexnow', {
        method: 'GET',
        headers: { Authorization: `Bearer ${idToken}` },
        cache: 'no-store',
      });
      if (!res.ok) {
        setMessage({ tone: 'err', text: 'Could not load IndexNow status.' });
        return;
      }
      const data = (await res.json()) as IndexNowStatusSnapshot;
      setStatus(data);
      setDraftPolicy(data.policy);
      setNowMs(Date.now());
    } catch {
      setMessage({ tone: 'err', text: 'Network error while loading IndexNow status.' });
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) {
        void loadStatus();
      }
    });
    return () => {
      active = false;
    };
  }, [loadStatus]);

  const runAction = async (action: 'run' | 'dry-run' | 'verify-key' | 'resume') => {
    if (busyAction) return;
    setBusyAction(action);
    setMessage(null);
    if (action !== 'dry-run') setPreviewUrls(null);

    try {
      const idToken = await user.getIdToken();
      const res = await fetch('/api/indexnow', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessage({ tone: 'err', text: data?.error || 'Action failed.' });
        return;
      }

      if (action === 'verify-key') {
        setMessage({
          tone: data.ok ? 'ok' : 'warn',
          text: data.ok
            ? 'Verification key file is live and matches INDEXNOW_KEY.'
            : data.reason || 'Key verification failed.',
        });
        await loadStatus();
        return;
      }

      if (data.status) {
        setStatus(data.status as IndexNowStatusSnapshot);
        setDraftPolicy((data.status as IndexNowStatusSnapshot).policy);
        setNowMs(Date.now());
      }

      if (action === 'dry-run') {
        const urls = Array.isArray(data.submission?.submittedUrls)
          ? (data.submission.submittedUrls as string[])
          : [];
        setPreviewUrls(urls);
        setMessage({
          tone: 'ok',
          text: data.reason || `Previewed ${urls.length} eligible URL(s).`,
        });
      } else if (action === 'resume') {
        setMessage({ tone: 'ok', text: 'Backoff cleared. Automation ready for the next calm cycle.' });
      } else {
        const ok = Boolean(data.submission?.submitted);
        setMessage({
          tone: ok ? 'ok' : 'warn',
          text: data.reason || (ok ? 'Batch submitted.' : 'No batch dispatched.'),
        });
      }
    } catch {
      setMessage({ tone: 'err', text: 'Network error during IndexNow request.' });
    } finally {
      setBusyAction(null);
    }
  };

  const savePolicy = async (next: IndexNowPolicyConfig) => {
    if (busyAction) return;
    setBusyAction('policy');
    setMessage(null);
    try {
      const idToken = await user.getIdToken();
      const res = await fetch('/api/indexnow', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify(next),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessage({ tone: 'err', text: data?.error || 'Could not update policy.' });
        return;
      }
      setStatus(data.status as IndexNowStatusSnapshot);
      setDraftPolicy((data.status as IndexNowStatusSnapshot).policy);
      setMessage({
        tone: 'ok',
        text: data.persistedToFirestore
          ? 'Policy saved and synced to Firestore.'
          : 'Policy updated for this server instance.',
      });
    } catch {
      setMessage({ tone: 'err', text: 'Network error while saving policy.' });
    } finally {
      setBusyAction(null);
    }
  };

  const isPaused =
    Boolean(status?.pausedUntil) && nowMs > 0 && Date.parse(status!.pausedUntil!) > nowMs;
  const dailyPct = status
    ? Math.min(100, Math.round((status.submittedLast24h / Math.max(1, status.policy.dailyLimit)) * 100))
    : 0;

  return (
    <section
      aria-labelledby="indexnow-automation-heading"
      className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900/75"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 shrink-0">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id="indexnow-automation-heading"
                className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-white"
              >
                IndexNow Automation
              </h2>
              {status && (
                <span
                  className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                    !status.key.configured
                      ? 'bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                      : isPaused
                        ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300'
                        : status.policy.enabled
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                          : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {!status.key.configured
                    ? 'Key Missing'
                    : isPaused
                      ? 'Backing Off'
                      : status.policy.enabled
                        ? 'Active · Calm Mode'
                        : 'Paused'}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Admin only · Change-only delta submissions with strict rate limits
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadStatus()}
            disabled={loading || Boolean(busyAction)}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex min-h-[34px] items-center rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300"
          >
            {expanded ? 'Hide Controls' : 'Configure & Logs'}
          </button>
        </div>
      </div>

      {status && (
        <>
          {!status.key.configured && (
            <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/80 px-3 py-2 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <p>
                Set the server-side environment variable <code className="font-mono font-semibold">INDEXNOW_KEY</code> in
                AI Studio Settings → Secrets and your App Hosting / Cloud Run environment to enable live verification and automated submissions.
              </p>
            </div>
          )}

          {isPaused && status.pausedUntil && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-200 bg-rose-50/80 px-3 py-2 text-xs text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
              <div className="flex items-center gap-2 min-w-0">
                <PauseCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">
                  Paused until {formatShortTime(status.pausedUntil)} ({status.lastErrorReason || 'backoff active'})
                </span>
              </div>
              <button
                type="button"
                onClick={() => void runAction('resume')}
                disabled={Boolean(busyAction)}
                className="inline-flex items-center gap-1 rounded-md bg-rose-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-rose-800 disabled:opacity-50"
              >
                <Play className="h-3 w-3" aria-hidden="true" />
                <span>Resume</span>
              </button>
            </div>
          )}

          <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/60">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Submitted (24h)
              </span>
              <p className="mt-1 font-mono-num text-lg font-bold text-slate-900 dark:text-white leading-none">
                {status.submittedLast24h}
                <span className="text-xs font-medium text-slate-400">/{status.policy.dailyLimit}</span>
              </p>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                <div
                  className="h-full rounded-full bg-indigo-600 dark:bg-indigo-400 transition-all"
                  style={{ width: `${dailyPct}%` }}
                />
              </div>
            </div>

            <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/60">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Pending Updates
              </span>
              <p className="mt-1 font-mono-num text-lg font-bold text-slate-900 dark:text-white leading-none">
                {status.pendingEligibleCount}
              </p>
              <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400 font-mono-num">
                {status.totalCanonicalUrls} canonical
              </p>
            </div>

            <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/60">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Tracked URLs
              </span>
              <p className="mt-1 font-mono-num text-lg font-bold text-slate-900 dark:text-white leading-none">
                {status.trackedUrlCount}
              </p>
              <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                {status.firestoreHydrated ? 'Firestore synced' : 'Runtime cache'}
              </p>
            </div>

            <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/60">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Key Status
              </span>
              <p className="mt-1 text-xs font-mono font-semibold text-slate-900 dark:text-white truncate">
                {status.key.maskedKey || 'Not set'}
              </p>
              <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400 truncate">
                Last: {formatShortTime(status.lastSuccessAt)}
              </p>
            </div>
          </div>

          <div className="mt-3.5 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void runAction('dry-run')}
              disabled={Boolean(busyAction) || !status.key.configured}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{busyAction === 'dry-run' ? 'Checking...' : 'Preview Next Batch'}</span>
            </button>

            <button
              type="button"
              onClick={() => void runAction('run')}
              disabled={Boolean(busyAction) || !status.key.configured || isPaused}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 dark:bg-indigo-500 dark:text-slate-950 dark:hover:bg-indigo-400"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{busyAction === 'run' ? 'Submitting...' : 'Submit Next Calm Batch'}</span>
            </button>

            <button
              type="button"
              onClick={() => void runAction('verify-key')}
              disabled={Boolean(busyAction) || !status.key.configured}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{busyAction === 'verify-key' ? 'Verifying...' : 'Verify Key File'}</span>
            </button>
          </div>

          {message && (
            <p
              className={`mt-3 rounded-lg border px-3 py-2 text-xs font-medium ${
                message.tone === 'ok'
                  ? 'border-emerald-200 bg-emerald-50/70 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300'
                  : message.tone === 'warn'
                    ? 'border-amber-200 bg-amber-50/70 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200'
                    : 'border-rose-200 bg-rose-50/70 text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300'
              }`}
            >
              {message.text}
            </p>
          )}

          {previewUrls && previewUrls.length > 0 && (
            <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
              <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                Eligible URLs preview ({previewUrls.length})
              </p>
              <ul className="mt-1.5 max-h-40 overflow-y-auto space-y-1 font-mono text-[11px] text-slate-600 dark:text-slate-400">
                {previewUrls.map((url) => (
                  <li key={url} className="truncate">
                    {url}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {expanded && draftPolicy && (
            <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200 min-h-[36px]">
                  <input
                    type="checkbox"
                    checked={draftPolicy.enabled}
                    onChange={(e) => setDraftPolicy({ ...draftPolicy, enabled: e.target.checked })}
                    className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span>Auto-submit enabled</span>
                </label>

                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                  Batch size (1–50)
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={draftPolicy.batchSize}
                    onChange={(e) =>
                      setDraftPolicy({ ...draftPolicy, batchSize: Number(e.target.value) || 25 })
                    }
                    className="mt-1 block w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-mono-num text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </label>

                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                  Daily cap (10–500)
                  <input
                    type="number"
                    min={10}
                    max={500}
                    value={draftPolicy.dailyLimit}
                    onChange={(e) =>
                      setDraftPolicy({ ...draftPolicy, dailyLimit: Number(e.target.value) || 150 })
                    }
                    className="mt-1 block w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-mono-num text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </label>

                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                  Min interval (15–1440m)
                  <input
                    type="number"
                    min={15}
                    max={1440}
                    value={draftPolicy.minIntervalMinutes}
                    onChange={(e) =>
                      setDraftPolicy({
                        ...draftPolicy,
                        minIntervalMinutes: Number(e.target.value) || 30,
                      })
                    }
                    className="mt-1 block w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-mono-num text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </label>

                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                  URL cooldown (6–168h)
                  <input
                    type="number"
                    min={6}
                    max={168}
                    value={draftPolicy.urlCooldownHours}
                    onChange={(e) =>
                      setDraftPolicy({
                        ...draftPolicy,
                        urlCooldownHours: Number(e.target.value) || 24,
                      })
                    }
                    className="mt-1 block w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-mono-num text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {status.searchEnginePolicyNote}
                </p>
                <button
                  type="button"
                  onClick={() => void savePolicy(draftPolicy)}
                  disabled={Boolean(busyAction)}
                  className="inline-flex min-h-[34px] items-center rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
                >
                  {busyAction === 'policy' ? 'Saving...' : 'Save Safe Policy'}
                </button>
              </div>

              {status.recentLogs.length > 0 && (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-[11px]">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                        <th className="py-1.5 pr-3 font-semibold">Time</th>
                        <th className="py-1.5 px-2 font-semibold">Trigger</th>
                        <th className="py-1.5 px-2 font-semibold text-right">URLs</th>
                        <th className="py-1.5 px-2 font-semibold">Status</th>
                        <th className="py-1.5 pl-2 font-semibold">Details</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {status.recentLogs.map((log) => (
                        <tr key={log.id}>
                          <td className="py-2 pr-3 font-mono-num text-slate-600 dark:text-slate-400 whitespace-nowrap">
                            {formatShortTime(log.at)}
                          </td>
                          <td className="py-2 px-2 capitalize text-slate-700 dark:text-slate-300">
                            {log.trigger}
                          </td>
                          <td className="py-2 px-2 text-right font-mono-num font-semibold text-slate-900 dark:text-white">
                            {log.submittedCount}
                          </td>
                          <td className="py-2 px-2 font-mono-num">
                            <span
                              className={
                                log.ok
                                  ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                                  : 'text-rose-700 dark:text-rose-400 font-semibold'
                              }
                            >
                              {log.status ?? (log.ok ? 'OK' : 'ERR')}
                            </span>
                          </td>
                          <td className="py-2 pl-2 text-slate-600 dark:text-slate-400 truncate max-w-[260px]">
                            {log.reason}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}
