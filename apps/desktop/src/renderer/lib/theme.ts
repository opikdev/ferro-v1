const STORAGE_KEY = "ferro.theme";
const DARK_QUERY = "(prefers-color-scheme: dark)";

type ThemePreference = "system" | "light" | "dark";

const readPreference = (): ThemePreference => {
  const stored = localStorage.getItem(STORAGE_KEY);
  return stored === "light" || stored === "dark" ? stored : "system";
};

/** Follows the system appearance unless Settings picked one; applies before the first paint. */
export function startTheme() {
  const media = matchMedia(DARK_QUERY);
  const apply = () => {
    const preference = readPreference();
    const dark = preference === "dark" || (preference === "system" && media.matches);
    document.documentElement.classList.toggle("dark", dark);
  };
  apply();
  media.addEventListener("change", apply);
  window.addEventListener("storage", apply);
}
