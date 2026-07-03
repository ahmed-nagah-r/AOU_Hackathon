"use client";

import Link from "next/link";

import { useAssessmentLinkInput } from "@/hooks/useAssessmentLinkInput";

export default function GetStartedPage() {
  const assessmentLink = useAssessmentLinkInput();

  return (
    <main className="flex min-h-screen flex-col bg-surface px-8 py-lg">
      <Link
        href="/"
        className="text-label-md text-on-surface-variant transition-colors hover:text-primary"
      >
        &larr; Back to home
      </Link>

      <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col items-center justify-center py-section text-center">
        <h1 className="mb-xs text-headline-lg tracking-tight text-on-surface">
          How are you using Masaar?
        </h1>
        <p className="mb-xl text-body-md text-on-surface-variant">
          Choose your path to continue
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
              I&apos;m creating an assessment
            </h2>
            <p className="mb-sm text-body-sm text-on-surface-variant">
              Set up and manage adaptive assessments for your team
            </p>
            <Link
              href="/admin"
              className="mt-auto flex h-11 items-center justify-center rounded-lg bg-primary px-6 text-label-md text-on-primary shadow-sm transition-colors hover:bg-primary-hover"
            >
              Go to Admin Dashboard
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
              I received an assessment link
            </h2>
            <p className="mb-sm text-body-sm text-on-surface-variant">
              Enter or paste the link shared with you to begin
            </p>
            <div className="mt-auto flex flex-col gap-1">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  placeholder="Paste your assessment link..."
                  value={assessmentLink.value}
                  onChange={(e) => assessmentLink.handleChange(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && assessmentLink.handleGo()}
                  className="h-11 flex-1 rounded-lg border border-border-base bg-surface px-4 text-body-sm text-on-surface placeholder-on-surface-variant focus:outline-none focus:ring-2 focus:ring-primary"
                />
                <button
                  onClick={assessmentLink.handleGo}
                  className="flex h-11 items-center justify-center rounded-lg border border-primary bg-transparent px-5 text-label-md text-primary transition-colors hover:bg-surface-muted"
                >
                  Go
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
