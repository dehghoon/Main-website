export function commandCenterLocale(): "en-CA" | "fa-IR" {
  if (typeof window === "undefined") return "en-CA";
  try {
    return window.localStorage.getItem("linkoteq-command-center-language") === "fa" ? "fa-IR" : "en-CA";
  } catch {
    return "en-CA";
  }
}

export function formatCommandCenterDate(value: string | number | Date, dateOnly = false): string {
  const date = new Date(value);
  return dateOnly
    ? date.toLocaleDateString(commandCenterLocale(), { timeZone: "America/Toronto" })
    : date.toLocaleString(commandCenterLocale(), { timeZone: "America/Toronto" });
}
