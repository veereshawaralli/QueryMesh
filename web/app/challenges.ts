import type { TestCase } from "./test-suite";

export const levels = ["Easy", "Medium", "Hard"] as const;
export type Challenge = {
  id: string;
  title: string;
  level: (typeof levels)[number];
  minutes: number;
  task: string;
  hint: string;
  params: string;
  cases: [args: string, answer: number][];
};

// Arguments are Python literals from this fixed catalog, never URL or editor input.
export const challenges: Challenge[] = [
  {
    id: "unique",
    title: "Count distinct values",
    level: "Easy",
    minutes: 5,
    task: "Return the number of distinct integers in nums. An empty list has no distinct values.",
    params: "nums",
    hint: "A set contains one copy of each value.",
    cases: [
      ["[3, 1, 3, 2]", 3],
      ["[]", 0],
      ["[-2, -2, 0, 8, 0]", 3],
      ["[7, 7, 7]", 1],
      ["[9, 4, 2, 1]", 4],
    ],
  },
  {
    id: "profit",
    title: "Best single trade",
    level: "Easy",
    minutes: 10,
    task: "Each number is a daily price. Return the best profit from buying once and selling on a later day. Return 0 if no trade is profitable.",
    params: "prices",
    hint: "Track the lowest price before each sale day.",
    cases: [
      ["[7, 1, 5, 3, 6, 4]", 5],
      ["[9, 5, 3]", 0],
      ["[5]", 0],
      ["[2, 9, 1, 4]", 7],
      ["[0, 0, 3]", 3],
    ],
  },
  {
    id: "window",
    title: "Longest unique substring",
    level: "Medium",
    minutes: 15,
    task: "Return the length of the longest contiguous substring of text with no repeated characters. Uppercase and lowercase letters are different.",
    params: "text",
    hint: "Move the start of a sliding window past the previous occurrence of a repeated character. Never move it backwards.",
    cases: [
      ['"abcabcbb"', 3],
      ['""', 0],
      ['"abba"', 2],
      ['"pwwkew"', 3],
      ['"aA bA"', 4],
    ],
  },
  {
    id: "target",
    title: "Count target sums",
    level: "Medium",
    minutes: 20,
    task: "Count nonempty contiguous subarrays of nums whose sum equals target. The integers may be negative. Overlapping matches count separately.",
    params: "nums, target",
    hint: "For each running sum s, count earlier prefix sums equal to s minus target. Include the empty prefix.",
    cases: [
      ["[1, 1, 1], 2", 2],
      ["[1, -1, 0], 0", 3],
      ["[0, 0, 0], 0", 6],
      ["[-1, 2, -1], -1", 2],
      ["[2, 4], 1", 0],
    ],
  },
  {
    id: "water",
    title: "Trapped rainwater",
    level: "Hard",
    minutes: 25,
    task: "A skyline consists of adjacent bars of unit width with nonnegative heights. Return the total units of rainwater held between bars after the rain stops.",
    params: "heights",
    hint: "At each bar the lower of the tallest walls on its left and right limits the water level.",
    cases: [
      ["[3, 0, 2, 0, 4]", 7],
      ["[]", 0],
      ["[1, 2, 3, 4]", 0],
      ["[4, 2, 0, 3, 2, 5]", 9],
      ["[2, 0, 2, 0, 2]", 4],
    ],
  },
  {
    id: "cover",
    title: "Smallest covering window",
    level: "Hard",
    minutes: 30,
    task: "Return the length of the shortest substring of text containing every character of need, including repeats, in any order. Matching is case sensitive. Return 0 for an empty need or no match.",
    params: "text, need",
    hint: "Count how many required characters are still missing. When that count reaches zero, shrink the window from the left.",
    cases: [
      ['"ADOBECODEBANC", "ABC"', 4],
      ['"a", "aa"', 0],
      ['"bbacaba", "aab"', 3],
      ['"abC", "c"', 0],
      ['"abc", ""', 0],
    ],
  },
];
export function practiceTests(challenge: Challenge, code: string): TestCase[] {
  return challenge.cases.map(([args, answer], i) => ({
    label: "Case " + (i + 1),
    code: code + "\n\nprint(solve(" + args + "))",
    input: "",
    expected: String(answer),
  }));
}
export function clock(ms: number) {
  const secs = Math.floor(ms / 1000);
  return [Math.floor(secs / 60), secs % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
}
export type Scores = Record<string, number>;
export function parseScores(raw: string | null): Scores {
  try {
    const obj = JSON.parse(raw || "{}");
    return Object.fromEntries(
      challenges
        .filter((c) => Number.isSafeInteger(obj?.[c.id]) && obj[c.id] >= 0)
        .map((c) => [c.id, obj[c.id]]),
    );
  } catch {
    return {};
  }
}
