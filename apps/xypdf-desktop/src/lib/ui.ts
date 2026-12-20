import { create } from "zustand";
import type { DialogName } from "@/components/ToolDialogs";

/** App-wide panels: one tool dialog for the active document, and the All tools catalogue. */
export const useUi = create<{ dialog: DialogName | null; allTools: boolean }>()(() => ({ dialog: null, allTools: false }));

export const showDialog = (dialog: DialogName) => useUi.setState({ dialog });
export const closeDialog = () => useUi.setState({ dialog: null });
export const showAllTools = (allTools = true) => useUi.setState({ allTools });
