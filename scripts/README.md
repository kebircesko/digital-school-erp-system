# Skriptet

| Kategoria           | Skriptet                                                                                                                                                                                           | Si ekzekutohen                                                |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| Runner integrimi    | `integration.mjs` (Postgres i përkohshëm + API)                                                                                                                                                    | `npm run test:erp`, `npm run test:billing`                    |
| Kontrolle të API-së | `erp-integration.mjs`, `admin-tools-checks.mjs`, `billing-checks.mjs`, `monthly-price-checks.mjs`                                                                                                  | thirren nga `integration.mjs` (`--erp`, `--billing`)          |
| UI smoke (Chrome)   | `erp-ui-smoke.mjs`, `ui-smoke.mjs`, `admin-tools-ui.mjs`, `admin-usability-smoke.mjs`, `batch-invoices-smoke.mjs`, `i18n-smoke.mjs`, `session-refresh-smoke.mjs`, `student-autocomplete-smoke.mjs` | `--ui`, `--erp-ui`, `--admin-tools` ose `node scripts/<emri>` |
| Desktop             | `test-desktop.mjs`, `verify-desktop-packages.mjs`                                                                                                                                                  | `npm run test:desktop`                                        |
| Të dhëna demo       | `seed-demo.mjs`, `seed-arrears-demo.mjs`                                                                                                                                                           | `node scripts/<emri>`                                         |
| Mirëmbajtje         | `apply-term-pricing.mjs`, `recalculate-open-deadlines.mjs`                                                                                                                                         | `node scripts/<emri>` (prekin DB-në reale)                    |
| Zhvillim            | `dev-local.mjs`, `remote-preview.mjs`                                                                                                                                                              | `npm run dev:local`                                           |
| Prezantim           | `create-presentation-video.mjs`, `render-presentation-video.py`, `i18n-document-preview.mjs`                                                                                                       | manual                                                        |

Output-i (screenshot, PDF) shkon në `output/`, i cili nuk ruhet në git.

## Rendi i kontrolleve të integrimit

`integration.mjs` nis një Postgres bosh për çdo ekzekutim, por kontrollet brenda
një ekzekutimi ndajnë të njëjtën DB. Rendi ka rëndësi: `erp-integration` krijon
të dhënat bazë, pastaj `security-grades-checks` (përdor sesione të veta,
ndryshon fjalëkalimin e financës), pastaj `--billing`/`--admin-tools`. Prandaj
`--ui` me përdoruesin e financës duhet ekzekutuar pa `--erp`. Email-et testohen
me `smtp-sink.mjs` (server SMTP lokal), jo me transport JSON.
