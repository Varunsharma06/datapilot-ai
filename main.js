import Papa from "papaparse";
import { readSheet } from "read-excel-file/browser";
import Chart from "chart.js/auto";
import { clean, compile, ident, segments } from "./engine.mjs";
const $ = (id) => document.getElementById(id),
  fmt = (x) =>
    typeof x === "number"
      ? x.toLocaleString("en-IN", { maximumFractionDigits: 2 })
      : (x ?? "—");
const colors = [
  "#6145f6",
  "#20bfad",
  "#ffb44c",
  "#93a3ff",
  "#ef7a97",
  "#47a0fa",
  "#a566dc",
  "#8ac561",
];
let SQL, db, d, line, ring, page, filtered, draw, queries;
function sample() {
  const a = [["Order ID", "Month", "Region", "Category", "Revenue", "Profit"]];
  let seed = 43;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  [46, 63, 55, 86, 73, 94, 84, 117, 101, 124, 111, 148].forEach((n, m) => {
    for (let j = 0; j < n; j++) {
      const k = rnd(),
        v = Math.round(400 + rnd() * 1700 + m * 60);
      a.push([
        "DP-" + a.length,
        "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ")[m],
        ["North", "South", "East", "West"][j % 4],
        k < 0.42
          ? "Electronics"
          : k < 0.7
            ? "Fashion"
            : k < 0.88
              ? "Home"
              : "Beauty",
        v,
        Math.round(v * (0.1 + 0.18 * rnd())),
      ]);
    }
  });
  load(a, "Retail sales · Sample", true);
}
function load(matrix, name, demo = false) {
  const next = clean(matrix),
    { headers: h, numeric: n, rows: r } = next;
  const base = new SQL.Database();
  base.run("CREATE TABLE data (" + h.map(ident).join(",") + ")");
  const stmt = base.prepare(
    "INSERT INTO data VALUES (" + h.map(() => "?").join(",") + ")",
  );
  base.run("BEGIN");
  r.forEach((row) => stmt.run(row));
  stmt.free();
  base.run("COMMIT");
  db?.close();
  db = base;
  d = next;
  $("meta").textContent =
    name + "　/　" + fmt(r.length) + " rows　·　" + h.length + " columns";
  $("audit").textContent =
    "Whitespace trimmed · " +
    d.empty +
    " blank rows and " +
    d.duplicates +
    " duplicate rows removed · " +
    d.missing +
    " blanks kept as NULL. Numeric fields: " +
    (n.join(", ") || "none");
  $("search").value = "";
  filter();
  $("ask").value = "";
  $("error").textContent = "";
  const dim = h.filter((x) => !n.includes(x)),
    group =
      dim.find((x) => /category|region|city|type/i.test(x)) ||
      dim.at(-1) ||
      h[0],
    time = dim.find((x) => /date|month|week|day/i.test(x)) || dim[0] || h[0];
  const metric = n[0],
    unit = demo ? "₹" : "",
    vals = r.map((row) => row[h.indexOf(metric)]).filter((x) => x != null);
  const total = vals.reduce((a, b) => a + b, 0);
  const distinct = (x) => new Set(r.map((row) => row[h.indexOf(x)])).size;
  const cards = [
    metric ? ["Total " + metric, unit + fmt(total)] : ["Columns", h.length],
    [demo ? "Orders" : "Rows", fmt(r.length)],
    metric
      ? [
          demo ? "Avg. order value" : "Avg. " + metric,
          unit + fmt(total / vals.length),
        ]
      : ["Missing cells", d.missing],
    n[1]
      ? [
          "Total " + n[1],
          unit + fmt(r.reduce((s, row) => s + (row[h.indexOf(n[1])] || 0), 0)),
        ]
      : ["Unique " + group, fmt(distinct(group))],
  ];
  $("cards").replaceChildren(
    ...cards.map(([label, value], i) => {
      const a = document.createElement("article"),
        icon = document.createElement("i"),
        v = document.createElement("strong");
      icon.textContent = ["↗", "▤", "≋", "◇"][i];
      icon.style.cssText = "--f:" + colors[i] + ";--c:" + colors[i] + "18";
      v.textContent = value;
      a.append(label, icon, v);
      return a;
    }),
  );
  const agg = metric ? "SUM(" + ident(metric) + ")" : "COUNT(*)",
    label = metric || "Rows";
  const series = (key, sort, limit) =>
    db.exec(
      "SELECT " +
        ident(key) +
        "," +
        agg +
        " FROM data GROUP BY 1 " +
        sort +
        " LIMIT " +
        limit,
    )[0].values;
  const timeline = series(time, "ORDER BY MIN(_rowid_)", 100);
  // Keep first appearance order, including calendar labels like Jan, Feb.
  const order = new Map();
  r.forEach((row) => {
    const k = row[h.indexOf(time)];
    if (!order.has(k)) order.set(k, order.size);
  });
  timeline.sort((a, b) => order.get(a[0]) - order.get(b[0]));
  const parts = series(group, "ORDER BY 2 DESC", 8);
  $("trend").textContent =
    label + " by " + time + (order.size > 100 ? " · 100 groups" : "");
  $("mix").textContent =
    label + " by " + group + (distinct(group) > 8 ? " · Top 8" : "");
  $("insights").replaceChildren();
  const title = document.createElement("h2"),
    desc = document.createElement("p");
  title.textContent = "✦　Pilot insights";
  desc.textContent =
    fmt(parts[0][0]) +
    " leads by " +
    label +
    " with " +
    unit +
    fmt(parts[0][1]) +
    ". " +
    (total > 0 && Math.min(...vals) >= 0
      ? "That’s " +
        ((100 * parts[0][1]) / total).toFixed(1) +
        "% of the total. "
      : "") +
    segments(vals);
  $("insights").append(title, desc);
  draw = () => {
    line?.destroy();
    ring?.destroy();
    const ctx = $("line").getContext("2d"),
      grad = ctx.createLinearGradient(0, 0, 0, 225);
    grad.addColorStop(0, "#6947ff50");
    grad.addColorStop(1, "#6947ff02");
    const opts = {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { intersect: false, mode: "index" },
      plugins: { legend: { display: false } },
      scales: {
        x: {
          grid: { display: false },
          ticks: { maxTicksLimit: 12, maxRotation: 0 },
        },
        y: {
          beginAtZero: true,
          border: { display: false },
          grid: { color: "#edf0f7" },
          ticks: {
            maxTicksLimit: 6,
            callback: (v) =>
              unit +
              new Intl.NumberFormat("en", { notation: "compact" }).format(v),
          },
        },
      },
    };
    const bar = $("mode").value === "Bar";
    line = new Chart(ctx, {
      type: bar ? "bar" : "line",
      data: {
        labels: timeline.map((x) => fmt(x[0])),
        datasets: [
          {
            label,
            data: timeline.map((x) => x[1]),
            borderColor: colors[0],
            backgroundColor: bar ? colors[0] : grad,
            fill: true,
            tension: 0.36,
            pointBackgroundColor: "white",
            pointRadius: 3,
            borderRadius: 6,
          },
        ],
      },
      options: opts,
    });
    const pie = parts.every((x) => x[1] >= 0) && parts.some((x) => x[1] > 0);
    ring = new Chart($("ring"), {
      type: pie ? "doughnut" : "bar",
      data: {
        labels: parts.map((x) => fmt(x[0])),
        datasets: [
          {
            label,
            data: parts.map((x) => x[1]),
            backgroundColor: colors,
            borderWidth: 3,
            borderRadius: 5,
          },
        ],
      },
      options: pie
        ? {
            maintainAspectRatio: false,
            cutout: "70%",
            plugins: {
              legend: {
                position: "bottom",
                labels: { usePointStyle: true, boxHeight: 8, padding: 14 },
              },
            },
          }
        : opts,
    });
  };
  $("mode").onchange = draw;
  queries = metric
    ? [
        "Total " + metric + " by " + (metric === group ? "1" : group),
        "Average " + metric,
        "Max " + metric,
      ]
    : ["Count rows by " + group, "Count rows"];
  if (metric === group) queries[0] = "Total " + metric;
  if (demo)
    queries = ["Revenue by Region", "Average Profit", "श्रेणी के अनुसार कुल बिक्री"];
  $("ideas").replaceChildren(
    "Try asking",
    ...queries.map((q) => {
      const b = document.createElement("button");
      b.textContent = q;
      b.onclick = () => run(q);
      return b;
    }),
  );
  $("question").textContent = "Ask a question above";
  $("sql").textContent = "Your SQL will appear here.";
  $("result").replaceChildren();
  tab(0);
  draw();
}
function table(id, h, r) {
  const t = document.createElement("table");
  [h, ...r].forEach((a, i) => {
    const tr = t.insertRow();
    a.forEach((x) => {
      const c = document.createElement(i ? "td" : "th");
      c.textContent = id === "rows" ? (x ?? "NULL") : fmt(x);
      tr.append(c);
    });
  });
  $(id).replaceChildren(t);
}
function run(q) {
  $("ask").value = q;
  try {
    const sql = compile(q, d),
      out = db.exec(sql)[0];
    $("sql").textContent = sql;
    $("question").textContent = q;
    table("result", out.columns, out.values);
    tab(2);
  } catch (e) {
    $("error").textContent = e.message;
  }
}
function filter() {
  filtered = d.rows.filter((row) =>
    row.join(" ").toLowerCase().includes($("search").value.toLowerCase()),
  );
  page = 0;
  show();
}
function show() {
  table("rows", d.headers, filtered.slice(page * 20, page * 20 + 20));
  $("page").textContent =
    "Page " + (page + 1) + " · " + filtered.length + " rows";
  $("prev").disabled = !page;
  $("next").disabled = page * 20 + 20 >= filtered.length;
}
const tabs = [...document.querySelectorAll("nav button")];
function tab(i) {
  $("error").textContent = "";
  tabs.forEach((b, j) => {
    b.classList.toggle("on", i === j);
    $(["overview", "explorer", "lab"][j]).hidden = i !== j;
  });
  $("title").textContent = tabs[i].textContent;
}
tabs.forEach((b, i) => (b.onclick = () => tab(i)));
$("prev").onclick = () => {
  page--;
  show();
};
$("next").onclick = () => {
  page++;
  show();
};
$("search").oninput = filter;
$("reset").onclick = sample;
$("upload").onclick = () => $("file").click();
$("file").onchange = async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  e.target.value = "";
  try {
    if (f.size > 5 * 1024 * 1024) throw Error("Choose a file under 5 MB.");
    if (/\.xlsx$/i.test(f.name)) load(await readSheet(f, 1), f.name);
    else if (/\.csv$/i.test(f.name)) {
      const parsed = Papa.parse(await f.text(), { skipEmptyLines: false });
      if (parsed.errors.some((x) => x.type === "Quotes"))
        throw Error("Check CSV quotation marks.");
      load(parsed.data, f.name);
    } else throw Error("Choose CSV or XLSX.");
  } catch (err) {
    $("error").textContent = err.message;
  }
};
document.querySelector("form").onsubmit = (e) => {
  e.preventDefault();
  run($("ask").value);
};
$("pdf").onclick = () => {
  if (!$("explorer").hidden) tab(0);
  window.print();
};
initSqlJs()
  .then((lib) => {
    SQL = lib;
    Chart.defaults.animation = false;
    sample();
  })
  .catch((e) => ($("error").textContent = e.message));
