import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import ErrorBoundary from "./components/ErrorBoundary";
import { setupInstall } from "./services/install";
import "./styles.css";
setupInstall();
createRoot(document.getElementById("root")).render(
  <StrictMode>
    <ErrorBoundary reload>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
