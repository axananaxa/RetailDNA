// Shared settings for the QA scripts (override with environment variables).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
export const BASE = process.env.BASE_URL || "http://127.0.0.1:5173";      // frontend (dev server or :8000 single-process)
export const API = process.env.API_URL || "http://127.0.0.1:8000";        // FastAPI
export const CHROME = process.env.CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
export const SHOTS = process.env.QA_OUT || path.join(here, "out");          // screenshots/videos (git-ignored)
fs.mkdirSync(SHOTS, { recursive: true });
