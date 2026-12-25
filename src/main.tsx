import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import { ThemeProvider } from "./components/theme-provider";
import "@fontsource-variable/instrument-sans/wght.css";
import "./shared/styles/globals.css";

// After a deploy, an open tab may request lazy chunks whose hashes no longer
// exist. Reload once to pick up the new index.html instead of breaking the route.
window.addEventListener("vite:preloadError", (event) => {
  const key = "projectbrain-chunk-reload";
  try {
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, "1");
  } catch { /* storage unavailable: still reload once */ }
  event.preventDefault();
  window.location.reload();
});
window.addEventListener("load", () => {
  try { window.setTimeout(() => sessionStorage.removeItem("projectbrain-chunk-reload"), 10_000); } catch { /* ignore */ }
});

createRoot(document.getElementById("root")!).render(
  <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false} storageKey="project-brain-theme">
    <App />
  </ThemeProvider>
);
