# DataWeave

A browser-based data analytics and decision-intelligence app. Authentication and user profiles are stored locally in the browser; no account or session data is sent to a server.

## Local development

1. Install Node.js 22 or newer.
2. Install dependencies and start the static development server:

   ```powershell
   npm install
   npm run dev
   ```

3. Open `http://localhost:5500`.

Create an account in the browser to begin. User profiles and password hashes are saved in `localStorage` under `dataweave_users_db`, and the active session is saved under `dataweave_active_session`. Password reset updates the matching local account. Settings includes an Account & Local Storage Manager for reviewing saved accounts and removing accounts with their associated datasets from the browser's IndexedDB vault. Logout ends only the active session and keeps saved accounts and datasets. Clearing this browser's site data removes those accounts, sessions, and datasets.

## Vercel deployment

Deploy the repository root as a static site. `vercel.json` selects Vercel's **Other** preset, disables install/build commands, and serves the project root; no Python entrypoint or backend is required.

## Features

- Browser-local registration, sign-in, and password reset
- Empty-first analytics dashboard with account-scoped dashboard names and folders
- CSV, XLSX, PDF, DOCX, XML, and image ingestion (images use browser-side OCR)
- IndexedDB browser storage vault
- Dataset profiling, quality audits, automatic cleaning, keyword filtering, before/after comparison, and multi-dataset joins
- Data-derived KPI cards, categorical distribution, column breakdown, and numeric summaries
- AI Decision Co-Pilot chat is visible while locked until a dataset is uploaded; rule-based insights and optional OpenAI API chat use the active dataset
- Exports & Reports workflow for cleaned, joined, or folder-saved datasets in CSV, XLSX, PDF, DOCX, and XML, with account-scoped recent export history
- Dark and light themes

PDF, DOCX, and image parsing use browser-loaded third-party libraries; an internet connection is needed the first time those parsers are used. Image OCR runs in the browser and does not upload image contents to DataWeave servers.
