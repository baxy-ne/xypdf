import { create } from "zustand";

export type DialogButton = { id: string; label: string; primary?: boolean; danger?: boolean };

type Request = {
  title: string;
  message: string;
  buttons: DialogButton[];
  resolve: (id: string | null) => void;
};

export const useDialog = create<{ request: Request | null }>()(() => ({ request: null }));

/** Asks a question in an in-app dialog; resolves to the chosen button's id, or null when dismissed. */
export function ask(options: Omit<Request, "resolve">): Promise<string | null> {
  return new Promise((resolve) => {
    useDialog.getState().request?.resolve(null);
    useDialog.setState({ request: { ...options, resolve } });
  });
}

export function answer(id: string | null) {
  const { request } = useDialog.getState();
  useDialog.setState({ request: null });
  request?.resolve(id);
}
