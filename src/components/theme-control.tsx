"use client";

import { useEffect, useRef } from "react";
import { getThemePreference, resolveTheme, setThemePreference } from "@/lib/ui-preferences.js";

export function ThemeControl() {
  const selectRef = useRef<HTMLSelectElement>(null);
  useEffect(() => {
    const value = getThemePreference(window.localStorage);
    if (selectRef.current) selectRef.current.value = value;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const updateSystemTheme = () => { if (getThemePreference(window.localStorage) === "system") document.documentElement.dataset.theme = media.matches ? "dark" : "light"; };
    media.addEventListener("change", updateSystemTheme);
    return () => media.removeEventListener("change", updateSystemTheme);
  }, []);
  function change(value: "system" | "light" | "dark") {
    setThemePreference(window.localStorage, value);
    document.documentElement.dataset.theme = resolveTheme(value, window.matchMedia("(prefers-color-scheme: dark)").matches);
  }
  return <label className="theme-control"><span className="sr-only">Giao diện</span><select ref={selectRef} aria-label="Giao diện" defaultValue="system" onChange={(event) => change(event.target.value as "system" | "light" | "dark")}><option value="system">Theo thiết bị</option><option value="light">Sáng</option><option value="dark">Tối</option></select></label>;
}
