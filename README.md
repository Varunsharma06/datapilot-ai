# DataPilot AI

**From spreadsheet to a verifiable SQL answer, directly in your browser.**

[Open live demo](https://datapilot-ai-sonu.khushi-chaur-7262.chatgpt.site) · [Learn in Hindi](DataPilot-Hindi.md) · [Practice CSV](examples/orders.csv) · [Excel workbook](examples/orders.xlsx) · [Mobile view](docs/mobile.png)

![Overview of 1,102 simulated orders](docs/dashboard.png)

## Try it in 60 seconds

1. Open the demo. Switch **Area** to **Bar** and hover over a month.
2. Ask **श्रेणी के अनुसार कुल बिक्री** or **Revenue by Category**. Inspect the SELECT statement in Query lab. Electronics contributes ₹734,170 of ₹1,786,540.
3. Import the practice CSV. In **Data explorer**, check that one repeated order was removed. Ask **Average Profit** to see why missing values matter.
4. Choose **Export PDF → Save as PDF**. Query lab includes its results in the report.

![Hindi question, generated SQL and ranked results](docs/query.png)

## Architecture

| Stage | Implementation | Design choice |
| --- | --- | --- |
| Read | Papa Parse and read-excel-file | UTF-8 CSV and first XLSX worksheet |
| Prepare | engine.mjs · clean | Normalize whitespace, remove blank and duplicate rows, infer numeric columns, keep NULL |
| Query | engine.mjs · compile | Map Hindi aliases and English headers to a constrained SELECT with quoted identifiers |
| Execute | main.js · load and run | sql.js runs SQLite in WebAssembly. Parameterized inserts and in-memory storage |
| Explain | engine.mjs · segments | One-dimensional two-cluster K-means plus descriptive group comparisons |
| Present | Chart.js, HTML, CSS | Adaptive charts, paged table, print styles |

The sample is generated deterministically in main.js with seed 43. No API keys, server database or model downloads. The app reads files locally. Reloading resets the session.

## Run and develop

Open dist/index.html directly or serve dist with a static server. For development use Node 22+ and npm.

```sh
npm ci
npm test
npm run build
```

Edit main.js and engine.mjs, then rebuild dist/app.js. HTML, CSS, the inline SQLite runtime and local fonts are checked into dist. Third-party notices are in THIRD_PARTY.txt.

## Boundaries

- Up to 5 MB, 25,000 data rows and 60 columns. Use trusted, flat files with unique headers and a stable ID per transaction. Repeated identical rows collapse. Currency symbols and mixed types may be read as text.
- Use one aggregate (sum, average, min, max or row count) and optionally one grouping column. For example, **Max Profit by Region**. The parser uses rules, with a small Hindi vocabulary. No LLM, forecasting, joins or arbitrary filters. Review SQL when names overlap.
- Overview selects the first numeric field. Trends use input order, up to 100 groups. The distribution displays up to eight leading groups. Query results cap at 100 groups. Explorer search affects only the table.
- Clustering automatically separates higher and lower values. It cannot prove causes or identify fraud. The browser main thread and floating point arithmetic limit large or accounting workloads.

Built with AI assistance as a learning project. Reproduce the checks before relying on a new dataset.
