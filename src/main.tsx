import { createRoot } from "react-dom/client";
import { HelmetProvider } from "react-helmet-async";
import App from "./App.tsx";
import "./index.css";

const rootEl = document.getElementById("root")!;
// Clear prerender/splash markup so nothing can cover the app after mount.
rootEl.innerHTML = "";
createRoot(rootEl).render(
  <HelmetProvider>
    <App />
  </HelmetProvider>
);

// Remove the app-route refresh splash once React has painted.
requestAnimationFrame(() => {
  requestAnimationFrame(() => {
    document.documentElement.classList.remove("htp-app-route");
  });
});
