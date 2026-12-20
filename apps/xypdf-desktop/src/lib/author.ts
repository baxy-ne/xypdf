import { invoke } from "@tauri-apps/api/core";
import { create } from "zustand";

const KEY = "xypdf.author";
const THEME_KEY = "xypdf.theme";

export type Theme = "system" | "light" | "dark";

/** Light, dark or as Windows is set: a class on <html> that the stylesheet reads. */
export function applyTheme(theme: Theme = (localStorage.getItem(THEME_KEY) as Theme) ?? "system") {
  localStorage.setItem(THEME_KEY, theme);
  const dark = theme === "dark" || (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
  document.documentElement.dataset.theme = theme;
}

export function currentTheme(): Theme {
  return (localStorage.getItem(THEME_KEY) as Theme) ?? "system";
}

/** The name comments and Fill & Sign marks carry: set in Settings, else the Windows user name. */
export const useAuthor = create<{ author: string }>()(() => ({ author: localStorage.getItem(KEY) ?? "" }));

if (!localStorage.getItem(KEY)) {
  void invoke<string>("user_name")
    .then((name) => {
      if (name && !localStorage.getItem(KEY)) useAuthor.setState({ author: name });
    })
    .catch(() => {});
}

export function setAuthor(author: string) {
  localStorage.setItem(KEY, author);
  useAuthor.setState({ author });
}

/** `{ author }` for tools that take one, or nothing when no name is known. */
export function authorArgs(): Record<string, string> {
  const { author } = useAuthor.getState();
  return author ? { author } : {};
}
