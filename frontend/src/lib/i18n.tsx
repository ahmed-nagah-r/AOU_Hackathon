"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export type Locale = "en" | "ar";

const STORAGE_KEY = "masaar_locale";

const messages = {
  en: {
    appName: "Masaar",
    tagline: "Adaptive AI assessment for sustainable skills",
    howItWorks: "How it works",
    getStarted: "Get started",
    admin: "Admin",
    language: "Language",
    english: "English",
    arabic: "Arabic",
    pasteLink: "Paste your assessment link",
    continue: "Continue",
    creating: "I'm creating an assessment",
    taking: "I have an assessment link",
    greenSkills: "Green skills assessment",
    greenSkillsBlurb:
      "Employability for sustainability roles in the Arab region — energy, water, climate literacy, and responsible AI — scored on Thinking, Soft, Work, Digital/AI, and Growth.",
    useGreenPreset: "Use sustainability skills preset",
    verifyTitle: "Verify your identity",
    consent: "I consent to camera and microphone monitoring during this assessment",
    nameOptional: "Name (optional)",
    emailRequired: "Email (for your skill report)",
    uploadId: "National ID card image",
    uploadCv: "CV (PDF)",
    startAssessment: "Start assessment",
    assessmentComplete: "Assessment complete",
    completeBody:
      "Thank you for completing your assessment. Your five-dimension skill profile appears below as soon as scoring finishes.",
    backHome: "Back to home",
    startAgain: "Start again",
    yourProfile: "Your skill profile",
    privacy: "Privacy",
    terms: "Terms",
    newAssessment: "New assessment",
    assessmentPrompt: "What should this assessment test?",
    title: "Title",
    tools: "Tools",
    create: "Create assessment",
    learnerLanguage: "Learner language",
  },
  ar: {
    appName: "مسار",
    tagline: "تقييم تكيّفي بالذكاء الاصطناعي لمهارات الاستدامة",
    howItWorks: "كيف يعمل",
    getStarted: "ابدأ",
    admin: "لوحة الإدارة",
    language: "اللغة",
    english: "الإنجليزية",
    arabic: "العربية",
    pasteLink: "الصق رابط التقييم",
    continue: "متابعة",
    creating: "أريد إنشاء تقييم",
    taking: "لدي رابط تقييم",
    greenSkills: "تقييم المهارات الخضراء",
    greenSkillsBlurb:
      "قابلية التوظيف لأدوار الاستدامة في المنطقة العربية — الطاقة والمياه والمعرفة المناخية والذكاء الاصطناعي المسؤول — عبر أبعاد التفكير والمهارات الناعمة والعمل والرقمي/الذكاء الاصطناعي والنمو.",
    useGreenPreset: "استخدم قالب مهارات الاستدامة",
    verifyTitle: "تحقق من هويتك",
    consent: "أوافق على مراقبة الكاميرا والميكروفون أثناء التقييم",
    nameOptional: "الاسم (اختياري)",
    emailRequired: "البريد الإلكتروني (لتقرير المهارات)",
    uploadId: "صورة بطاقة الهوية",
    uploadCv: "السيرة الذاتية (PDF)",
    startAssessment: "بدء التقييم",
    assessmentComplete: "اكتمل التقييم",
    completeBody:
      "شكرًا لإكمال التقييم. يظهر ملفك المهاري خماسي الأبعاد أدناه فور انتهاء التصحيح.",
    backHome: "العودة للرئيسية",
    startAgain: "البدء من جديد",
    yourProfile: "ملفك المهاري",
    privacy: "الخصوصية",
    terms: "الشروط",
    newAssessment: "تقييم جديد",
    assessmentPrompt: "ماذا يجب أن يختبر هذا التقييم؟",
    title: "العنوان",
    tools: "الأدوات",
    create: "إنشاء التقييم",
    learnerLanguage: "لغة المتعلم",
  },
} as const;

export type MessageKey = keyof typeof messages.en;

type I18nContextValue = {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: MessageKey) => string;
  dir: "ltr" | "rtl";
};

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>("en");

  useEffect(() => {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === "ar" || stored === "en") {
      setLocaleState(stored);
    }
  }, []);

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    window.localStorage.setItem(STORAGE_KEY, next);
    document.documentElement.lang = next;
    document.documentElement.dir = next === "ar" ? "rtl" : "ltr";
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = locale === "ar" ? "rtl" : "ltr";
  }, [locale]);

  const value = useMemo<I18nContextValue>(
    () => ({
      locale,
      setLocale,
      dir: locale === "ar" ? "rtl" : "ltr",
      t: (key) => messages[locale][key] ?? messages.en[key] ?? key,
    }),
    [locale, setLocale],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error("useI18n must be used within I18nProvider");
  }
  return ctx;
}

export function LanguageToggle({ className = "" }: { className?: string }) {
  const { locale, setLocale, t } = useI18n();
  return (
    <div className={`inline-flex items-center gap-2 text-sm ${className}`}>
      <span className="text-neutral/70">{t("language")}</span>
      <button
        type="button"
        onClick={() => setLocale("en")}
        className={`rounded-full px-3 py-1 ${
          locale === "en" ? "bg-primary text-white" : "bg-surface-muted text-neutral"
        }`}
      >
        {t("english")}
      </button>
      <button
        type="button"
        onClick={() => setLocale("ar")}
        className={`rounded-full px-3 py-1 ${
          locale === "ar" ? "bg-primary text-white" : "bg-surface-muted text-neutral"
        }`}
      >
        {t("arabic")}
      </button>
    </div>
  );
}

export const GREEN_SKILLS_PRESET = {
  en: {
    title: "Green skills for sustainable careers",
    prompt:
      "[language:en] Assess employability for sustainability roles in the Arab region. Cover energy and water stewardship, climate literacy, responsible AI use, collaboration, and growth mindset. Keep the existing five skill dimensions (thinking, soft, work, digital_ai, growth) and make questions practical for early-career candidates.",
  },
  ar: {
    title: "المهارات الخضراء لمسارات مهنية مستدامة",
    prompt:
      "[language:ar] قيّم قابلية التوظيف لأدوار الاستدامة في المنطقة العربية. غطِّ إدارة الطاقة والمياه، والمعرفة المناخية، والاستخدام المسؤول للذكاء الاصطناعي، والتعاون، وعقلية النمو. حافظ على الأبعاد الخمسة (thinking, soft, work, digital_ai, growth) واجعل الأسئلة عملية لحديثي التخرج.",
  },
} as const;
