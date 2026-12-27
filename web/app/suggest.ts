// A single edit includes adjacent key transposition.
function near(a: string, b: string) {
  if (a.length < 4 || Math.abs(a.length - b.length) > 1) return false;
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
const norm = (s: string) => s.toLowerCase().replace(/[()]/g, "");
export function suggest(input: string, options: string[]) {
  const q = norm(input.trim());
  if (q.length < 2) return [];
  const prefix: string[] = [],
    matches: string[] = [],
    fix: string[] = [];
  for (const text of options) {
    const key = norm(text);
    if (key === q) continue;
    if (key.startsWith(q)) prefix.push(text);
    else if (key.includes(q)) matches.push(text);
    else if (near(q, key) || near(q, key.split(" ").at(-1)!)) fix.push(text);
    if (prefix.length >= 5) break;
  }
  return [...prefix, ...matches, ...fix].slice(0, 5);
}
