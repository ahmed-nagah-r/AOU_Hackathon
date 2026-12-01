"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { HeroChat } from "@/features/home/HeroChat";
import { useAssessmentLinkInput } from "@/hooks/useAssessmentLinkInput";
import { useScrollReveal } from "@/hooks/useScrollReveal";
import { LanguageToggle, useI18n } from "@/lib/i18n";
import { getDimensions, type DimensionInfo } from "@/lib/session-api";

const DIMENSION_ICONS: Record<string, string> = {
  thinking: "psychology",
  soft: "forum",
  work: "work_history",
  digital_ai: "computer",
  growth: "trending_up",
};

const FALLBACK_DIMENSIONS: DimensionInfo[] = [
  { name: "thinking", label: "Thinking", description: "How the candidate reasons through choices" },
  { name: "soft", label: "Soft", description: "How they work with people" },
  { name: "work", label: "Work", description: "How they execute and deliver" },
  { name: "digital_ai", label: "Digital / AI", description: "How they use their tools" },
  { name: "growth", label: "Growth", description: "How they take feedback and get better" },
];

export default function HomePage() {
  const { t } = useI18n();
  const [dimensions, setDimensions] = useState<DimensionInfo[]>([]);
  const [dimensionsLoading, setDimensionsLoading] = useState(true);
  const assessmentLink = useAssessmentLinkInput();

  const howItWorks = useScrollReveal();
  const dimensionsSection = useScrollReveal();
  const toolsSection = useScrollReveal();

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await getDimensions();
        if (!cancelled) setDimensions(data);
      } catch {
        if (!cancelled) setDimensions(FALLBACK_DIMENSIONS);
      } finally {
        if (!cancelled) setDimensionsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <>
      <header className="fixed top-0 z-50 w-full border-b border-border-base bg-surface/80 backdrop-blur-md transition-colors duration-200">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-8">
          <span className="text-headline-md tracking-tight text-primary">
            {t("appName")}
          </span>
          <nav className="hidden items-center gap-6 md:flex">
            <LanguageToggle />
            <Link
              href="#how-it-works"
              className="text-label-md text-on-surface-variant transition-colors hover:text-primary"
            >
              {t("howItWorks")}
            </Link>
            <Link
              href="#dimensions"
              className="text-label-md text-on-surface-variant transition-colors hover:text-primary"
            >
              Dimensions
            </Link>
            <Link
              href="#green-skills"
              className="text-label-md text-on-surface-variant transition-colors hover:text-primary"
            >
              {t("greenSkills")}
            </Link>
            <Link
              href="/get-started"
              className="rounded-lg bg-primary px-6 py-2 text-label-md text-on-primary shadow-sm transition-colors hover:bg-primary-hover"
            >
              {t("getStarted")}
            </Link>
          </nav>
        </div>
      </header>

      <main className="overflow-hidden pt-24 pb-section">
        {/* HERO */}
        <section className="mx-auto flex max-w-7xl flex-col items-center px-8 pb-section pt-section text-center">
          <h1 className="mb-md max-w-4xl text-headline-display tracking-tight text-on-surface">
            {t("tagline")}
          </h1>
          <p className="mb-lg max-w-2xl text-body-lg text-on-surface-variant">
            {t("greenSkillsBlurb")}
          </p>
          <div className="flex flex-col items-center gap-sm sm:flex-row sm:items-start">
            <Link
              href="/admin"
              className="flex h-11 items-center justify-center rounded-lg bg-primary px-8 text-label-lg text-on-primary shadow-sm transition-colors hover:bg-primary-hover"
            >
              Create Assessment
            </Link>
            <div className="flex flex-col items-start gap-1">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  placeholder="Paste your assessment link..."
                  value={assessmentLink.value}
                  onChange={(e) => assessmentLink.handleChange(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && assessmentLink.handleGo()}
                  className="h-11 w-64 rounded-lg border border-border-base bg-surface px-4 text-body-sm text-on-surface placeholder-on-surface-variant focus:outline-none focus:ring-2 focus:ring-primary"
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
          <div className="mt-section w-full max-w-5xl">
            <HeroChat />
          </div>
        </section>

        {/* HOW IT WORKS */}
        <section
          id="how-it-works"
          ref={howItWorks.ref}
          className="mx-auto max-w-7xl border-t border-border-base px-8 py-section"
        >
          <div
            className={`reveal mb-xl text-center ${howItWorks.visible ? "visible" : ""}`}
          >
            <h2 className="text-headline-lg tracking-tight text-on-surface">
              How It Works
            </h2>
            <p className="mt-xs text-body-md text-on-surface-variant">
              A seamless flow from creation to insight.
            </p>
          </div>
          <div className="relative grid grid-cols-1 gap-gutter md:grid-cols-3">
            <div className="absolute left-1/6 right-1/6 top-12 z-0 hidden h-[1px] bg-border-base md:block" />
            {/* Step 1 */}
            <div
              className={`reveal reveal-delay-1 relative z-10 flex flex-col items-center rounded-xl border border-border-base bg-surface-container-lowest p-md text-center shadow-sm ${howItWorks.visible ? "visible" : ""}`}
            >
              <div className="mb-sm flex h-16 w-16 items-center justify-center rounded-full border border-border-base bg-surface-accent text-primary shadow-sm">
                <span
                  className="material-symbols-outlined text-[32px]"
                  style={{ fontVariationSettings: "'FILL' 0" }}
                >
                  target
                </span>
              </div>
              <h3 className="mb-xs text-title-md text-on-surface">
                1. Define Objective
              </h3>
              <p className="text-body-sm text-on-surface-variant">
                Admin describes what to test, AI builds the blueprint.
              </p>
            </div>
            {/* Step 2 */}
            <div
              className={`reveal reveal-delay-2 relative z-10 flex flex-col items-center rounded-xl border border-border-base bg-surface-container-lowest p-md text-center shadow-sm ${howItWorks.visible ? "visible" : ""}`}
            >
              <div className="mb-sm flex h-16 w-16 items-center justify-center rounded-full border border-border-base bg-surface-accent text-primary shadow-sm">
                <span
                  className="material-symbols-outlined text-[32px]"
                  style={{ fontVariationSettings: "'FILL' 0" }}
                >
                  network_node
                </span>
              </div>
              <h3 className="mb-xs text-title-md text-on-surface">
                2. Adaptive Intake
              </h3>
              <p className="text-body-sm text-on-surface-variant">
                Learner receives a link and takes the adaptive exam.
              </p>
            </div>
            {/* Step 3 */}
            <div
              className={`reveal reveal-delay-3 relative z-10 flex flex-col items-center rounded-xl border border-border-base bg-surface-container-lowest p-md text-center shadow-sm ${howItWorks.visible ? "visible" : ""}`}
            >
              <div className="mb-sm flex h-16 w-16 items-center justify-center rounded-full border border-border-base bg-surface-accent text-primary shadow-sm">
                <span
                  className="material-symbols-outlined text-[32px]"
                  style={{ fontVariationSettings: "'FILL' 0" }}
                >
                  radar
                </span>
              </div>
              <h3 className="mb-xs text-title-md text-on-surface">
                3. Insightful Reporting
              </h3>
              <p className="text-body-sm text-on-surface-variant">
                Admin receives a radar report visualizing strengths and gaps.
              </p>
            </div>
          </div>
        </section>

        {/* DIMENSIONS ANALYZED */}
        <section
          id="dimensions"
          ref={dimensionsSection.ref}
          className="mx-auto max-w-7xl border-t border-border-base bg-surface-container-low/30 px-8 py-section"
        >
          <div
            className={`reveal mb-xl ${dimensionsSection.visible ? "visible" : ""}`}
          >
            <h2 className="text-headline-lg tracking-tight text-on-surface">
              Dimensions Analyzed
            </h2>
            <p className="mt-xs text-body-md text-on-surface-variant">
              Comprehensive evaluation across five key vectors.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-sm sm:grid-cols-2 lg:grid-cols-5">
            {dimensionsLoading
              ? null
              : dimensions.map((dim, index) => (
                  <DimensionCard
                    key={dim.name}
                    icon={DIMENSION_ICONS[dim.name] ?? "psychology"}
                    title={dim.label}
                    description={dim.description}
                    className={`reveal reveal-delay-${Math.min(index + 1, 5)} ${dimensionsSection.visible ? "visible" : ""}`}
                  />
                ))}
          </div>
        </section>

        {/* TOOLS */}
        <section
          id="tools"
          ref={toolsSection.ref}
          className="mx-auto max-w-7xl border-t border-border-base px-8 py-section"
        >
          <div
            className={`reveal mb-xl text-center ${toolsSection.visible ? "visible" : ""}`}
          >
            <h2 className="text-headline-lg tracking-tight text-on-surface">
              Assessment Tools
            </h2>
            <p className="mt-xs text-body-md text-on-surface-variant">
              Diverse methodologies to capture a complete profile.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-gutter sm:grid-cols-2 lg:grid-cols-4">
            <ToolCard
              icon="list_alt"
              title="MCQ"
              description="Objectively scored multiple-choice questions dynamically adjusted for difficulty."
              className={`reveal reveal-delay-1 ${toolsSection.visible ? "visible" : ""}`}
            />
            <ToolCard
              icon="mic"
              title="Voice Interview"
              description="Verbal responses analyzed for clarity, depth, and communication style."
              className={`reveal reveal-delay-2 ${toolsSection.visible ? "visible" : ""}`}
            />
            <ToolCard
              icon="account_tree"
              title="Diagram"
              description="Visual reasoning and structural analysis tasks to evaluate systemic thinking."
              className={`reveal reveal-delay-3 ${toolsSection.visible ? "visible" : ""}`}
            />
            <ToolCard
              icon="terminal"
              title="Code Execution"
              description="Sandboxed coding challenges for verified technical proficiency evaluation."
              className={`reveal reveal-delay-4 ${toolsSection.visible ? "visible" : ""}`}
            />
          </div>
        </section>

        <section
          id="green-skills"
          className="mx-auto max-w-7xl px-8 pb-section"
        >
          <div className="rounded-[24px] border border-primary/20 bg-primary-20/40 p-md md:p-lg">
            <h2 className="text-headline-lg tracking-tight text-on-surface">
              {t("greenSkills")}
            </h2>
            <p className="mt-xs max-w-3xl text-body-md text-on-surface-variant">
              {t("greenSkillsBlurb")}
            </p>
            <Link
              href="/admin/new"
              className="mt-md inline-flex rounded-lg bg-primary px-6 py-2 text-label-md text-on-primary shadow-sm transition-colors hover:bg-primary-hover"
            >
              {t("useGreenPreset")}
            </Link>
          </div>
        </section>
      </main>

      <footer className="w-full border-t border-border-base bg-surface-container-lowest py-lg">
        <div className="mx-auto flex max-w-7xl flex-col items-center gap-sm px-8 text-center md:flex-row md:justify-between md:text-left">
          <p className="text-body-sm font-medium text-on-surface-variant">
            {t("appName")} &mdash; {t("tagline")}
          </p>
          <div className="flex gap-sm">
            <Link
              href="/get-started"
              className="text-label-sm text-outline transition-colors hover:text-primary"
            >
              {t("privacy")}
            </Link>
            <Link
              href="/get-started"
              className="text-label-sm text-outline transition-colors hover:text-primary"
            >
              {t("terms")}
            </Link>
          </div>
        </div>
      </footer>
    </>
  );
}

function DimensionCard({
  icon,
  title,
  description,
  className = "",
}: {
  icon: string;
  title: string;
  description: string;
  className?: string;
}) {
  return (
    <div
      className={`rounded-[24px] border border-border-base bg-surface-container-lowest p-md shadow-sm transition-transform duration-300 hover:-translate-y-1 ${className}`}
    >
      <div className="mb-sm flex h-10 w-10 items-center justify-center rounded-lg bg-surface-accent text-primary">
        <span
          className="material-symbols-outlined"
          style={{ fontVariationSettings: "'FILL' 0" }}
        >
          {icon}
        </span>
      </div>
      <h3 className="mb-xs text-title-md text-on-surface">{title}</h3>
      <p className="text-body-sm text-on-surface-variant">{description}</p>
    </div>
  );
}

function ToolCard({
  icon,
  title,
  description,
  className = "",
}: {
  icon: string;
  title: string;
  description: string;
  className?: string;
}) {
  return (
    <div
      className={`group flex flex-col rounded-[24px] border border-border-base bg-surface-container-lowest p-md shadow-sm ${className}`}
    >
      <div className="mb-sm flex items-center gap-xs">
        <span
          className="material-symbols-outlined text-primary transition-transform group-hover:scale-110"
          style={{ fontVariationSettings: "'FILL' 0" }}
        >
          {icon}
        </span>
        <h3 className="text-title-md text-on-surface">{title}</h3>
      </div>
      <p className="flex-grow text-body-sm text-on-surface-variant">
        {description}
      </p>
    </div>
  );
}
