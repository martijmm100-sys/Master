# Foundry Command Center

A GitHub Pages-ready, local-first foundry engineering web app for project management, BOM extraction, spare-parts setup, maintenance work packs, quality engineering, process engineering, CNC readiness, contractor coordination, and executive weekly updates.

## What it does

- Daily SQDC command dashboard
- Project and line-based portfolio management
- Project charter generator
- BOM/component extractor from pasted text, CSV, Markdown, or text files
- Spare-parts setup sheet generator
- Quote request email generator
- Maintenance work instruction generator
- Quality / Six Sigma / DMAIC pack generator
- PFMEA and control plan draft generator
- Process plan and CNC readiness generator
- Contractor scope-of-work package generator
- Weekly manager update generator
- Engineer Advantage tab: decision briefs, meeting packs, change-impact/MOC reviews, red-team reviews, and promotion evidence logs
- Supplier, equipment, and prompt libraries
- Local JSON backup/export/import
- Installable PWA with custom icons
- No build tooling and no external dependencies

## Important limitation

This is a static browser app. It does not perform true OCR or native PDF/PPTX/XLSX parsing without external libraries or AI services. Best workflow:

1. Copy table text from a print/manual, or export as CSV/text.
2. Paste that text into the BOM extractor.
3. Use the built-in AI prompt with Claude or an approved internal AI/OCR tool for scanned PDFs/images.
4. Paste the AI-extracted structured text back into the app.

This design keeps the GitHub Pages version simple, firewall-friendly, and safe for comparison testing.

## Local security note

The app stores data in browser `localStorage`. It does not transmit data anywhere. Do not paste proprietary company data into external AI tools unless your company policy explicitly permits it.

## Deploy to GitHub Pages

1. Create a new GitHub repository.
2. Upload all files in this folder to the root of the repository.
3. Go to **Settings → Pages**.
4. Source: **Deploy from branch**.
5. Branch: **main**, folder: **/root**.
6. Save and open the GitHub Pages URL.

No build command is required.

## Files

```text
index.html
styles.css
app.js
manifest.webmanifest
service-worker.js
assets/
  icon.svg
  logo.svg
  hero-foundry-flow.svg
  icon-192.png
  icon-512.png
  apple-touch-icon.png
  favicon.png
  foundry-command-center.ico
```

## V2 correction notes

- Dashboard hero and page header now appear only on the **Command Center** view.
- Other tabs open cleaner, with only the workspace content and compact controls.
- Hero artwork was redrawn with centered labels and better spacing.
- CSS was hardened against label/button/table text overflow.
- Added the Engineer Advantage tab for Fortune 100 engineering execution workflows.

## Suggested next upgrades

For a production-grade internal tool, add:

- Approved enterprise authentication
- Backend API proxy for AI calls
- Server-side PDF/OCR extraction
- SharePoint/OneDrive connector
- CMMS/crib system integration
- SQL database instead of localStorage
- Role-based permissions
- Audit trail
- Company-approved supplier list import
- Real drawing revision control

## Design philosophy

This app borrows proven patterns from:

- Project portfolio management: status updates, risks, due dates, blockers
- QMS: containment, root cause, corrective action, verification
- CMMS: work orders, parts, assets, acceptance criteria
- PLM/MBOM/BOP: component extraction, spare parts, process planning
- MES/frontline apps: digital work instructions and execution checklists

It is not a replacement for enterprise systems. It is a fast engineering command center for turning messy work into controlled action.
