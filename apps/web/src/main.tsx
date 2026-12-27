import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App";

const root = createRoot(document.getElementById("root")!);
if (import.meta.env.DEV && new URLSearchParams(location.search).has("cinematic")) {
  void import("./pages/CinematicPreview").then(({ default: Preview }) => root.render(<Preview />));
} else {
  root.render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
