# LDC Digitizer

Reads scanned Lot Data Computation forms twice, with OCR and with Claude, compares every number, computes the traverse and gives AutoCAD, KML and CSV output. 20 designs, one mode button.

- `site/` the website, plain files, no build step
- `netlify/functions/claude.js` passes requests to Claude; needs `ANTHROPIC_API_KEY` in Netlify. Optional: `LDC_MODEL`, `LDC_EFFORT`
- `v1/` the first version (September 2026), kept for reference
- `npm run dev` runs it at http://localhost:5173 with the key from `.env`

Publish: `npx netlify-cli deploy --prod --site ldc-digitizer`, or link this repository to the Netlify project so every push to its production branch publishes.

Records stay in each visitor's browser. Lots saved with the first version are brought into RECORDS once.
