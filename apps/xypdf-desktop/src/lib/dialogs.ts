import { create } from "zustand";
import { t } from "./i18n";

export type DialogButton = { id: string; label: string; primary?: boolean; danger?: boolean };

type Request = {
  title: string;
  message: string;
  buttons: DialogButton[];
  /** Ask for text too: its kind and placeholder. */
  input?: { password?: boolean; placeholder?: string; error?: string };
  resolve: (answer: { id: string; text: string } | null) => void;
};

export const useDialog = create<{ request: Request | null }>()(() => ({ request: null }));

function show(options: Omit<Request, "resolve">): Promise<{ id: string; text: string } | null> {
  return new Promise((resolve) => {
    useDialog.getState().request?.resolve(null);
    useDialog.setState({ request: { ...options, resolve } });
  });
}

/** Asks a question in an in-app dialog; resolves to the chosen button's id, or null when dismissed. */
export async function ask(options: Omit<Request, "resolve" | "input">): Promise<string | null> {
  return (await show(options))?.id ?? null;
}

/** Asks for a line of text (or a password); null when cancelled. */
export async function askText(options: { title: string; message: string; ok: string; password?: boolean; placeholder?: string; error?: string }): Promise<string | null> {
  const answer = await show({
    title: options.title,
    message: options.message,
    input: { password: options.password, placeholder: options.placeholder, error: options.error },
    buttons: [
      { id: "cancel", label: t("Abbrechen") },
      { id: "ok", label: options.ok, primary: true },
    ],
  });
  return answer?.id === "ok" ? answer.text : null;
}

export function answer(id: string | null, text = "") {
  const { request } = useDialog.getState();
  useDialog.setState({ request: null });
  request?.resolve(id === null ? null : { id, text });
}
