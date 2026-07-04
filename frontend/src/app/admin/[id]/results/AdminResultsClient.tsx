"use client";

import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { SessionRadarReportView } from "@/features/report/SessionRadarReportView";
import {
  approveJudgeReview,
  getJudgeReview,
  getSessionIntegritySummary,
  listPendingJudgeReviews,
  type JudgeReviewListItem,
  type JudgeReviewRead,
  type SessionIntegritySnapshot,
} from "@/lib/admin-api";
import { listAssessmentSessions } from "@/lib/session-api";

interface SessionListItem {
  id: string;
  status: string;
  created_at: string;
  learner_name: string;
}

function IntegrityPanel({ snapshot }: { snapshot: SessionIntegritySnapshot }) {
  return (
    <section className="rounded-xl border border-border bg-white p-4">
      <h2 className="text-sm font-semibold text-neutral">Integrity summary</h2>
      <dl className="mt-3 grid gap-2 text-sm text-neutral/80 sm:grid-cols-2">
        <div>
          <dt className="text-neutral/60">Verification</dt>
          <dd className="capitalize">{snapshot.verification_status.replace(/_/g, " ")}</dd>
        </div>
        <div>
          <dt className="text-neutral/60">Identity verified</dt>
          <dd>{snapshot.identity_verified ? "Yes" : "No"}</dd>
        </div>
        <div>
          <dt className="text-neutral/60">High-severity events</dt>
          <dd>
            {snapshot.high_severity_count} / {snapshot.threshold}
          </dd>
        </div>
      </dl>
    </section>
  );
}

function JudgeReviewPanel({
  review,
  onApproved,
}: {
  review: JudgeReviewRead;
  onApproved: () => void;
}) {
  const [approving, setApproving] = useState(false);
  const [approveError, setApproveError] = useState<string | null>(null);

  const handleApprove = useCallback(async () => {
    setApproving(true);
    setApproveError(null);
    try {
      await approveJudgeReview(review.session_id);
      onApproved();
    } catch (err) {
      setApproveError(
        err instanceof Error ? err.message : "Failed to approve",
      );
    } finally {
      setApproving(false);
    }
  }, [review.session_id, onApproved]);

  return (
    <section className="rounded-xl border border-[#FFB300]/40 bg-[#FFB300]/5 p-5">
      <div className="flex items-center gap-2">
        <span className="inline-flex rounded-full bg-[#FFB300]/20 px-3 py-1 text-xs font-semibold uppercase text-[#996B00]">
          Pending Review
        </span>
        {review.llm_judge_score != null && (
          <span className="text-sm text-neutral/70">
            Judge score: {review.llm_judge_score.toFixed(2)}
          </span>
        )}
      </div>
      {review.review_reason && (
        <p className="mt-3 text-sm text-neutral/80">
          <span className="font-medium">Reason: </span>
          {review.review_reason}
        </p>
      )}
      {review.narrative && (
        <p className="mt-2 text-sm text-neutral/70 italic">
          {review.narrative}
        </p>
      )}
      <p className="mt-2 text-xs text-neutral/60">
        {review.grade_result_count} grade result(s)
      </p>
      {approveError && (
        <p className="mt-2 text-sm text-error">{approveError}</p>
      )}
      <button
        type="button"
        onClick={handleApprove}
        disabled={approving}
        className="mt-4 rounded-lg bg-[#059669] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#047857] disabled:opacity-60"
      >
        {approving ? "Approving…" : "Approve & Release Report"}
      </button>
    </section>
  );
}

export function AdminResultsClient() {
  const params = useParams<{ id: string }>();
  const search = useSearchParams();
  const sessionId = search.get("session_id");
  const adminToken =
    typeof window !== "undefined" ? localStorage.getItem("masaar_admin_token") : null;

  const [sessions, setSessions] = useState<SessionListItem[]>([]);
  const [pendingReviews, setPendingReviews] = useState<JudgeReviewListItem[]>([]);
  const [integrity, setIntegrity] = useState<SessionIntegritySnapshot | null>(null);
  const [judgeReview, setJudgeReview] = useState<JudgeReviewRead | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadSessions = useCallback(async () => {
    if (!adminToken) return;
    setLoading(true);
    setError(null);
    try {
      const [loaded, reviews] = await Promise.all([
        listAssessmentSessions(params.id, adminToken),
        listPendingJudgeReviews(params.id),
      ]);
      setSessions(loaded);
      setPendingReviews(reviews);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load sessions");
    } finally {
      setLoading(false);
    }
  }, [adminToken, params.id]);

  useEffect(() => {
    if (sessionId) return;
    void loadSessions();
  }, [sessionId, loadSessions]);

  useEffect(() => {
    if (!sessionId || !adminToken) return;
    let cancelled = false;
    getSessionIntegritySummary(sessionId)
      .then((snapshot) => {
        if (!cancelled) setIntegrity(snapshot);
      })
      .catch(() => {
        if (!cancelled) setIntegrity(null);
      });

    getJudgeReview(sessionId)
      .then((review) => {
        if (!cancelled) setJudgeReview(review);
      })
      .catch(() => {
        if (!cancelled) setJudgeReview(null);
      });

    return () => {
      cancelled = true;
    };
  }, [sessionId, adminToken]);

  const handleApproved = useCallback(() => {
    setJudgeReview(null);
    void loadSessions();
  }, [loadSessions]);

  const pendingSessionIds = new Set(pendingReviews.map((r) => r.session_id));

  return (
    <main className="mx-auto min-h-screen max-w-4xl space-y-6 px-4 py-8">
      <header>
        <h1 className="text-2xl font-semibold text-neutral">Assessment results</h1>
        <p className="mt-1 text-sm text-neutral/70">
          Assessment {params.id}
          {sessionId ? ` · Session ${sessionId}` : ""}
        </p>
      </header>

      {sessionId ? (
        <div className="space-y-6">
          {judgeReview && judgeReview.review_status === "pending_admin_review" ? (
            <JudgeReviewPanel
              review={judgeReview}
              onApproved={handleApproved}
            />
          ) : null}
          {integrity ? <IntegrityPanel snapshot={integrity} /> : null}
          <SessionRadarReportView
            sessionId={sessionId}
            title="Candidate skill profile"
            accessToken={adminToken ?? undefined}
          />
        </div>
      ) : loading ? (
        <p className="text-sm text-neutral/70">Loading sessions…</p>
      ) : error ? (
        <p className="rounded-lg border border-error/30 bg-error/5 p-3 text-sm text-error">
          {error}
        </p>
      ) : sessions.length === 0 && pendingReviews.length === 0 ? (
        <p className="text-sm text-neutral/70">
          No completed sessions yet for this assessment.
        </p>
      ) : (
        <>
          {pendingReviews.length > 0 && (
            <section>
              <h2 className="mb-2 text-sm font-semibold text-[#996B00]">
                Pending judge review ({pendingReviews.length})
              </h2>
              <ul className="space-y-2">
                {pendingReviews.map((review) => (
                  <li
                    key={review.session_id}
                    className="flex items-center justify-between rounded-lg border border-[#FFB300]/40 bg-[#FFB300]/5 px-4 py-3"
                  >
                    <div>
                      <p className="text-sm font-medium text-neutral">
                        {review.learner_name}
                        <span className="ml-2 inline-flex rounded-full bg-[#FFB300]/20 px-2 py-0.5 text-[10px] font-semibold uppercase text-[#996B00]">
                          Needs Review
                        </span>
                      </p>
                      {review.review_reason && (
                        <p className="mt-0.5 text-xs text-neutral/60">
                          {review.review_reason}
                        </p>
                      )}
                    </div>
                    <Link
                      href={`/admin/${params.id}/results?session_id=${encodeURIComponent(review.session_id)}`}
                      className="rounded-lg bg-[#FFB300] px-3 py-1.5 text-sm font-semibold text-white transition hover:bg-[#E6A200]"
                    >
                      Review
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {sessions.length > 0 && (
            <section>
              <h2 className="mb-2 text-sm font-semibold text-neutral/70">
                Sessions ({sessions.length})
              </h2>
              <ul className="space-y-2">
                {sessions.map((session) => (
                  <li
                    key={session.id}
                    className="flex items-center justify-between rounded-lg border border-border bg-white px-4 py-3"
                  >
                    <div>
                      <p className="text-sm font-medium text-neutral">
                        {session.learner_name}
                        {pendingSessionIds.has(session.id) && (
                          <span className="ml-2 inline-flex rounded-full bg-[#FFB300]/20 px-2 py-0.5 text-[10px] font-semibold uppercase text-[#996B00]">
                            Pending Review
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-neutral/60">
                        {session.status === "pending_review"
                          ? "Awaiting review"
                          : `Completed ${new Date(session.created_at).toLocaleString()}`}
                      </p>
                    </div>
                    <Link
                      href={`/admin/${params.id}/results?session_id=${encodeURIComponent(session.id)}`}
                      className="rounded-lg bg-primary px-3 py-1.5 text-sm font-semibold text-white transition hover:bg-primary-60"
                    >
                      {pendingSessionIds.has(session.id) ? "Review" : "View Report"}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </main>
  );
}
