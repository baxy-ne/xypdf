import { invoke } from "@tauri-apps/api/core";
import { create } from "zustand";

const KEY = "xypdf.author";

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
