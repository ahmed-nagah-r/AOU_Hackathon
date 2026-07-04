"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

const UUID_PATTERN = /^[0-9a-f-]{36}$/i;

export function useAssessmentLinkInput() {
  const router = useRouter();
  const [value, setValue] = useState("");
  const [error, setError] = useState("");

  function handleChange(next: string) {
    setValue(next);
    if (error) setError("");
  }

  function handleGo() {
    const trimmed = value.trim();
    if (trimmed.toLowerCase().startsWith("http")) {
      window.location.href = trimmed;
      return;
    }
    if (UUID_PATTERN.test(trimmed)) {
      router.push(`/assessment/${trimmed}`);
      return;
    }
    setError("Please paste a valid assessment link");
  }

  return { value, error, handleChange, handleGo };
}
