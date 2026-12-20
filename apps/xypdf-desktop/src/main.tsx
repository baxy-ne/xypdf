import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./index.css";
import { applyTheme, currentTheme } from "./lib/author";

applyTheme();
window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => currentTheme() === "system" && applyTheme("system"));

const root = document.getElementById("root");
if (root) {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
