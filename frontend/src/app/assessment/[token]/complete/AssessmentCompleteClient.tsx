"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useSearchParams } from "next/navigation";

import { SessionRadarReportView } from "@/features/report/SessionRadarReportView";
import { LanguageToggle, useI18n } from "@/lib/i18n";
import { completeSession } from "@/lib/session-api";
import {
  readSessionAccessToken,
  readSessionId,
} from "@/lib/session-storage";

export function AssessmentCompleteClient({ token }: { token: string }) {
  const { t } = useI18n();
  const search = useSearchParams();
  const sessionId = search.get("session_id") ?? readSessionId();
  const accessToken =
    search.get("access_token") ??
    readSessionAccessToken();

  useEffect(() => {
    if (!sessionId || !accessToken) return;
    void completeSession(sessionId, accessToken);
  }, [accessToken, sessionId]);

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-3xl flex-col gap-6 px-4 py-8">
      <header className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold text-neutral">
            {t("assessmentComplete")}
          </h1>
          <LanguageToggle />
        </div>
        <p className="text-sm text-neutral/80">{t("completeBody")}</p>
      </header>

      {sessionId ? (
        <SessionRadarReportView
          sessionId={sessionId}
          accessToken={accessToken ?? undefined}
          title={t("yourProfile")}
          pollWhilePending
        />
      ) : (
        <p className="text-sm text-neutral/70">
          Session details were not found in this browser. Ask your administrator
          for the report link.
        </p>
      )}

      <div className="flex gap-3 pt-2">
        <Link
          href={`/assessment/${token}`}
          className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-neutral hover:bg-surface-muted"
        >
          {t("startAgain")}
        </Link>
        <Link
          href="/"
          className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white transition hover:bg-primary-60"
        >
          {t("backHome")}
        </Link>
      </div>
    </main>
  );
}
