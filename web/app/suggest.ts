// A single edit includes adjacent key transposition.
function near(a: string, b: string) {
  if (a.length < 3 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.length !== b.length)
    return (
      a.slice(i + Number(a.length > b.length)) ===
      b.slice(i + Number(a.length < b.length))
    );
  return (
    a.slice(i + 1) === b.slice(i + 1) ||
    (a[i] === b[i + 1] &&
      b[i] === a[i + 1] &&
      a.slice(i + 2) === b.slice(i + 2))
  );
}

type Source = "guides" | "docs" | "aws";
type Guide = { id: string; api: string; title: string; topic: string };
export type Suggestion = {
  text: string;
  label: string;
  source: Source;
  corrected: boolean;
};
export type DocNames = Record<string, string[]>;
const aliases = new Map(
  Object.entries({
    js: "javascript",
    py: "python",
    k8s: "kubernetes",
    postgres: "sql",
    postgresql: "sql",
    reactjs: "react",
    nodejs: "javascript",
  }),
);
const noise = new Set(
  "a an the how do i to can in for with using my is of".split(" "),
);
const normalize = (s: string) =>
  s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

function entry(
  text: string,
  label: string,
  source: Source,
  id = text,
  context = "",
) {
  const key = normalize(text);
  const parts = normalize(text.replace(/([a-z0-9])([A-Z])/g, "$1 $2"));
  return {
    text,
    label,
    source,
    id,
    key,
    words: [
      ...new Set(
        (key + " " + parts + " " + normalize(context))
          .split(" ")
          .filter(Boolean),
      ),
    ],
  };
}
type Candidate = ReturnType<typeof entry>;

export function guideIndex(guides: Guide[]) {
  return guides.flatMap(({ id, api, title, topic }) => {
    const label =
      topic.startsWith("DSA") || topic.includes("Data structures")
        ? "DSA"
        : topic.split(" · ")[0];
    const context =
      label === "DSA" ? "DSA Python data structures algorithms" : label;
    return [
      entry(api, label, "guides", id, context),
      entry(title, label, "guides", id, context),
    ];
  });
}

export function docsIndex(names: DocNames) {
  return Object.entries(names).flatMap(([feed, names]) =>
    names.map((name) =>
      entry(feed + " " + name, "Tech docs", "docs", feed + " " + name, "docs"),
    ),
  );
}

export function awsIndex(names: string[]) {
  return names.map((name) => entry(name, "AWS", "aws"));
}

// Auto can offer an identifier before it is complete enough to route a search.
export function hintSource(
  scope: string,
  preview: Source,
  input: string,
): Source {
  if (scope !== "auto" || preview !== "guides") return preview;
  const q = input.trim().toLowerCase();
  if (
    /^(?:rea$|reac|recat|raect|dock|kub|k8s|jdk|use$|use(?:st|ef|co|re|me|la|tr))/.test(
      q,
    )
  )
    return "docs";
  if (/^(?:getob|putob|listbuck|describeins|dynamo|lambda\s+inv)/.test(q))
    return "aws";
  return "guides";
}

const featured = new Set([
  "react usestate",
  "react useeffect",
  "react useref",
  "react usecontext",
  "react usememo",
  "s3 getobject",
  "s3 putobject",
  "s3 listbuckets",
  "s3 deleteobject",
  "s3 listobjectsv2",
]);
const awsAliases = new Map(
  Object.entries({ upload: "put", download: "get", file: "object" }),
);
export function complete(input: string, index: Candidate[]) {
  const q = normalize(input);
  if (q.length < 2) return [];
  const tokens = q
    .split(" ")
    .filter((token) => !noise.has(token))
    .map((t) => aliases.get(t) ?? t);
  if (!tokens.length || tokens.length > 10) return [];
  const aws = index[0]?.source === "aws";
  const terms = aws
    ? tokens
        .filter((t) => t !== "aws")
        .map((t) => (tokens.includes("s3") ? (awsAliases.get(t) ?? t) : t))
    : tokens;
  if (!terms.length) return [];
  const feed =
    terms.find((t) =>
      ["react", "docker", "python", "java", "kubernetes"].includes(t),
    ) ?? (/^use(?:st|ef|co|re|me|la|tr)/.test(q) ? "react" : undefined);
  const matches: { candidate: Candidate; score: number; corrected: boolean }[] =
    [];
  for (const candidate of index) {
    const { key, words } = candidate;
    if (key === q) continue;
    if (candidate.source === "docs" && feed && !key.startsWith(feed + " "))
      continue;
    if (aws && terms.length > 1 && terms[0] === "s3" && !key.startsWith("s3 "))
      continue;
    let score = key.startsWith(q) ? 100 : key.includes(" " + q) ? 65 : 0;
    let corrections = 0;
    for (const term of terms) {
      if (words.includes(term)) {
        score += 30;
        continue;
      }
      let partial = false;
      for (const word of words)
        if (word.startsWith(term)) {
          partial = true;
          break;
        }
      if (partial) {
        score += 18;
        continue;
      }
      const minLength =
        terms.length > 1 && candidate.source === "guides" ? 3 : 4;
      if (
        term.length < minLength ||
        corrections ||
        !words.some(
          (w) =>
            w.length >= minLength &&
            !noise.has(w) &&
            w !== "from" &&
            near(term, w),
        )
      ) {
        score = -1;
        break;
      }
      corrections++;
      score += 5;
    }
    if (score < 0) continue;
    if (corrections) score -= 16;
    if (featured.has(key)) score += 6;
    if (candidate.source !== "guides") score -= Math.min(12, key.length / 12);
    if (
      candidate.source === "guides" &&
      candidate.label === "DSA" &&
      terms[0] === "python"
    )
      score -= 3;
    matches.push({ candidate, score, corrected: corrections > 0 });
  }
  matches.sort((a, b) => b.score - a.score);
  const seen = new Set<string>();
  const result: Suggestion[] = [];
  for (const {
    candidate: { id, text, source, label },
    corrected,
  } of matches) {
    if (seen.has(id) || seen.has(text)) continue;
    seen.add(id);
    seen.add(text);
    result.push({ text, source, label, corrected });
    if (result.length === 5) break;
  }
  return result;
}
