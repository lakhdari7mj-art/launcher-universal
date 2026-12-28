import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import "./island.css";
import { Island } from "./island";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Island />
  </StrictMode>,
);
