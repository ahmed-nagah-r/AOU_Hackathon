"use client";

import { useEffect, useState } from "react";

import { DimensionCard } from "@/components/report/DimensionCard";
import { SkillRadarChart } from "@/components/report/RadarChart";
import {
  getSessionRadarReport,
  type SessionRadarReport,
} from "@/lib/report-api";

export interface SessionRadarReportViewProps {
  sessionId: string;
  title?: string;
  accessToken?: string;
  /** Retry while the post-completion judge pipeline is still running. */
  pollWhilePending?: boolean;
}

const POLL_INTERVAL_MS = 2500;
const POLL_ATTEMPTS = 24;

function isRetryableReportError(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    lower.includes("not completed") ||
    lower.includes("not ready") ||
    lower.includes("pending") ||
    lower.includes("404") ||
    lower.includes("409") ||
    lower.includes("425") ||
    lower.includes("503")
  );
}

export function SessionRadarReportView({
  sessionId,
  title = "Your skill profile",
  accessToken,
  pollWhilePending = false,
}: SessionRadarReportViewProps) {
  const [report, setReport] = useState<SessionRadarReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const load = async (attempt: number) => {
      try {
        const loaded = await getSessionRadarReport(sessionId, { accessToken });
        if (cancelled) return;
        setReport(loaded);
        setError(null);
        setLoading(false);
      } catch (err) {
        if (cancelled) return;
        const message =
          err instanceof Error ? err.message : "Failed to load report";
        const canRetry =
          pollWhilePending &&
          attempt < POLL_ATTEMPTS &&
          isRetryableReportError(message);
        if (canRetry) {
          setLoading(true);
          setError(null);
          timer = setTimeout(() => {
            void load(attempt + 1);
          }, POLL_INTERVAL_MS);
          return;
        }
        setError(message);
        setLoading(false);
      }
    };

    setLoading(true);
    setError(null);
    void load(1);

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [sessionId, accessToken, pollWhilePending]);

  if (loading) {
    return <p className="text-sm text-neutral/70">Generating your report…</p>;
  }

  if (error || !report) {
    return (
      <div className="rounded-lg border border-error/30 bg-error/5 p-4 text-sm text-error">
        {error ?? "Report unavailable"}
      </div>
    );
  }

  const hasScores = report.dimensions.some((dim) => dim.score !== null);

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <h2 className="text-xl font-semibold text-neutral">{title}</h2>
        <p className="text-sm text-neutral/80">{report.summary}</p>
        <div className="flex flex-wrap gap-2 text-xs text-neutral/60">
          {report.overall_score !== null ? (
            <span className="rounded-full bg-primary/10 px-3 py-1 text-primary">
              Overall {report.overall_score}/10
            </span>
          ) : null}
          <span className="rounded-full bg-surface-muted px-3 py-1">
            {report.questions_answered} question(s) assessed
          </span>
          {report.tools_used.map((tool) => (
            <span key={tool} className="rounded-full bg-surface-muted px-3 py-1">
              {tool}
            </span>
          ))}
          {report.integrity ? (
            <span
              className={`rounded-full px-3 py-1 capitalize ${
                report.integrity.verification_status === "verified"
                  ? "bg-success/10 text-success"
                  : report.integrity.verification_status === "flagged"
                    ? "bg-error/10 text-error"
                    : "bg-surface-muted text-neutral/70"
              }`}
            >
              Integrity: {report.integrity.verification_status.replace("_", " ")}
            </span>
          ) : null}
        </div>
      </header>

      {hasScores ? (
        <>
          <SkillRadarChart dimensions={report.dimensions} />
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {report.dimensions.map((dimension) => (
              <DimensionCard key={dimension.name} dimension={dimension} />
            ))}
          </div>
        </>
      ) : (
        <p className="text-sm text-neutral/70">
          Complete at least one assessed question to see your radar chart.
        </p>
      )}

      {report.strengths.length > 0 ? (
        <section>
          <h3 className="text-sm font-semibold text-neutral">Strengths</h3>
          <p className="mt-1 text-sm text-neutral/80">
            {report.strengths.join(", ")}
          </p>
        </section>
      ) : null}

      {report.growth_areas.length > 0 ? (
        <section>
          <h3 className="text-sm font-semibold text-neutral">Areas to develop</h3>
          <p className="mt-1 text-sm text-neutral/80">
            {report.growth_areas.join(", ")}
          </p>
        </section>
      ) : null}

      {report.evidence_highlights.length > 0 ? (
        <section>
          <h3 className="text-sm font-semibold text-neutral">Evidence highlights</h3>
          <ul className="mt-2 space-y-2 text-sm text-neutral/80">
            {report.evidence_highlights.map((item, index) => (
              <li
                key={`evidence-${index}`}
                className="rounded-lg border border-border bg-white px-3 py-2"
              >
                {item}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
