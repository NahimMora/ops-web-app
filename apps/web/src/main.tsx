import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./app/App";
import "./styles/legacy.css";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/shell.css";
import "./styles/components.css";
import "./styles/news.css";
import "./styles/videos.css";
import "./styles/instagram.css";
import "./styles/operations.css";

createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);
