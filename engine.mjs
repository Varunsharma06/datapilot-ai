export function clean(matrix) {
  const norm = (x) =>
    x instanceof Date ? x.toISOString().slice(0, 10) : String(x ?? "").trim();
  const data = matrix.map((r) => r.map(norm)).filter((r) => r.some(Boolean));
  if (data.length < 2 || data.length > 25001 || data[0].length > 60)
    throw Error("Expected headers and 1–25,000 rows with up to 60 columns.");
  const headers = data.shift(),
    keys = headers.map((s) => s.toLowerCase());
  if (
    new Set(keys).size !== keys.length ||
    headers.some((s) => !s || s.length > 64 || /[\x00-\x1f]/.test(s))
  )
    throw Error("Use unique, nonempty headers up to 64 characters.");
  if (data.some((r) => r.length > headers.length))
    throw Error("A row has extra fields. Check the delimiter.");
  const unique = [
    ...new Map(
      data.map((r) => {
        const a = headers.map((_, i) => r[i] || null);
        return [JSON.stringify(a), a];
      }),
    ).values(),
  ];
  const numeric = headers.filter(
    (h, i) =>
      !/(^|[ _])(id|zip|phone|year|code)$/i.test(h) &&
      unique.some((r) => r[i]) &&
      unique.every(
        (r) =>
          !r[i] ||
          (/^[+-]?(?:0|[1-9]\d*|[1-9]\d{0,2}(?:,\d{3})+)(?:\.\d+)?$/.test(
            r[i],
          ) &&
            Number.isFinite(Number(r[i].replaceAll(",", "")))),
      ),
  );
  const rows = unique.map((r) =>
    r.map((v, i) =>
      v && numeric.includes(headers[i]) ? Number(v.replaceAll(",", "")) : v,
    ),
  );
  return {
    headers,
    numeric,
    rows,
    duplicates: data.length - rows.length,
    empty: matrix.length - data.length - 1,
    missing: rows.flat().filter((x) => x === null).length,
  };
}
export const ident = (s) => '"' + s.replaceAll('"', '""') + '"';
export function compile(question, { headers, numeric }) {
  let q = question
    .toLowerCase()
    .trim()
    .replace(/[?？।]+$/, "")
    .trim();
  for (const [a, b] of Object.entries({
    राजस्व: "revenue",
    बिक्री: "sales",
    मुनाफा: "profit",
    क्षेत्र: "region",
    श्रेणी: "category",
    महीने: "month",
    माह: "month",
    औसत: "average",
    कुल: "total",
    कितनी: "total",
    अधिकतम: "max",
    न्यूनतम: "min",
    पंक्तियाँ: "rows",
    संख्या: "count",
    "के अनुसार": "by",
    वार: "by",
  }))
    q = q.replaceAll(a, b);
  if (!headers.some((h) => /^sales$/i.test(h)))
    q = q.replace(/\bsales\b/g, "revenue");
  const found = [];
  for (const h of [...headers].sort((a, b) => b.length - a.length)) {
    const token = " " + h.toLowerCase() + " ";
    if ((" " + q + " ").includes(token)) {
      found.push(h);
      q = (" " + q + " ").replace(token, " ").trim();
    }
  }
  const ops = [
    ["COUNT", /\b(count|rows)\b/],
    ["AVG", /\b(avg|average|mean)\b/],
    ["MAX", /\b(max|maximum|highest)\b/],
    ["MIN", /\b(min|minimum|lowest)\b/],
    ["SUM", /\b(sum|total)\b/],
  ].filter((x) => x[1].test(q));
  const op = ops[0]?.[0] || "SUM";
  const rest = q
    .replace(
      /\b(count|rows|avg|average|mean|max|maximum|highest|min|minimum|lowest|sum|total|show|me|the|what|is|of|by|per|each|for|how|many)\b|बताओ|दिखाओ|कितना|है|की|का|में|हर|कितने|बताएं/g,
      "",
    )
    .trim();
  const measure =
    op === "COUNT" ? null : found.find((h) => numeric.includes(h));
  const groups = found.filter((h) => h !== measure);
  if (
    rest ||
    ops.length > 1 ||
    groups.length > 1 ||
    (!measure && op !== "COUNT") ||
    (!found.length && !ops.length)
  )
    throw Error(
      "Try a suggested question. Use one metric and up to one group. Filters are unsupported.",
    );
  const g = groups.length ? ident(groups[0]) : "";
  return (
    "SELECT " +
    (g ? g + ", " : "") +
    op +
    "(" +
    (measure ? ident(measure) : "*") +
    ') AS "Result" FROM data' +
    (g ? " GROUP BY 1 ORDER BY 2 DESC" : "") +
    " LIMIT 100"
  );
}
// One dimensional k-means, seeded at the extremes.
export function segments(values) {
  if (!values.length) return "";
  let lo = Math.min(...values),
    hi = Math.max(...values),
    upper;
  if (lo === hi) return "";
  for (let i = 0; i < 25; i++) {
    let mid = (lo + hi) / 2;
    upper = values.filter((x) => x > mid);
    const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
    if (!upper.length || upper.length === values.length) return "";
    lo = mean(values.filter((x) => x <= mid));
    hi = mean(upper);
  }
  return (
    upper.length +
    " of " +
    values.length +
    " values fall in the higher cluster (mean " +
    hi.toLocaleString("en-IN", { maximumFractionDigits: 2 }) +
    " vs " +
    lo.toLocaleString("en-IN", { maximumFractionDigits: 2 }) +
    ")."
  );
}
