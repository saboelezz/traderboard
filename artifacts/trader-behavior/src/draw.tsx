import { createRoot } from "react-dom/client";
import "./lib/pair-words";
import "./lib/density";
import App from "./App";
import { registerWorker } from "./lib/push";
import "./fonts.css";
import "./index.css";

/** The program itself. main.tsx brings it and calls this once the reader's language is here too. */
export function draw(): void {
  createRoot(document.getElementById("root")!).render(<App />);
  // Lets phone alerts open the right page when tapped (public/sw.js).
  void registerWorker();
}
