"use client";

import Link from "next/link";

import { useAssessmentLinkInput } from "@/hooks/useAssessmentLinkInput";
import { LanguageToggle, useI18n } from "@/lib/i18n";

export default function GetStartedPage() {
  const assessmentLink = useAssessmentLinkInput();
  const { t } = useI18n();

  return (
    <main className="flex min-h-screen flex-col bg-surface px-8 py-lg">
      <div className="flex items-center justify-between gap-4">
        <Link
          href="/"
          className="text-label-md text-on-surface-variant transition-colors hover:text-primary"
        >
          &larr; {t("backHome")}
        </Link>
        <LanguageToggle />
      </div>

      <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col items-center justify-center py-section text-center">
        <h1 className="mb-xs text-headline-lg tracking-tight text-on-surface">
          {t("getStarted")}
        </h1>
        <p className="mb-xl text-body-md text-on-surface-variant">
          {t("tagline")}
        </p>

        <div className="grid w-full grid-cols-1 gap-gutter text-left sm:grid-cols-2">
          {/* Admin / Company */}
          <div className="flex flex-col rounded-xl border border-primary bg-white p-md shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-card">
            <div className="mb-sm flex h-12 w-12 items-center justify-center rounded-full bg-primary-20 text-primary">
              <span
                className="material-symbols-outlined text-[28px]"
                style={{ fontVariationSettings: "'FILL' 0" }}
              >
                business_center
              </span>
            </div>
            <h2 className="mb-xs text-title-md text-primary">
              {t("creating")}
            </h2>
            <p className="mb-sm text-body-sm text-on-surface-variant">
              {t("greenSkillsBlurb")}
            </p>
            <Link
              href="/admin"
              className="mt-auto flex h-11 items-center justify-center rounded-lg bg-primary px-6 text-label-md text-on-primary shadow-sm transition-colors hover:bg-primary-hover"
            >
              {t("admin")}
            </Link>
          </div>

          {/* Learner / Candidate */}
          <div className="flex flex-col rounded-xl border border-border-base bg-white p-md shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-card">
            <div className="mb-sm flex h-12 w-12 items-center justify-center rounded-full bg-surface-container-low text-on-surface">
              <span
                className="material-symbols-outlined text-[28px]"
                style={{ fontVariationSettings: "'FILL' 0" }}
              >
                school
              </span>
            </div>
            <h2 className="mb-xs text-title-md text-on-surface">
              {t("taking")}
            </h2>
            <p className="mb-sm text-body-sm text-on-surface-variant">
              {t("pasteLink")}
            </p>
            <div className="mt-auto flex flex-col gap-1">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  placeholder={t("pasteLink")}
                  value={assessmentLink.value}
                  onChange={(e) => assessmentLink.handleChange(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && assessmentLink.handleGo()}
                  className="h-11 flex-1 rounded-lg border border-border-base bg-surface px-4 text-body-sm text-on-surface placeholder-on-surface-variant focus:outline-none focus:ring-2 focus:ring-primary"
                />
                <button
                  onClick={assessmentLink.handleGo}
                  className="flex h-11 items-center justify-center rounded-lg border border-primary bg-transparent px-5 text-label-md text-primary transition-colors hover:bg-surface-muted"
                >
                  {t("continue")}
                </button>
              </div>
              {assessmentLink.error && (
                <p className="text-label-sm text-error">{assessmentLink.error}</p>
              )}
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
