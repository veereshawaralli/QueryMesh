// Costs refer to the operation in the guide, excluding the playground's
// setup and printing. Only show these notes for the original program.
export type GuideReview = [time: string, space: string, advice: string];
export const reviews: Record<string, GuideReview> = {
  "two-sum": [
    "O(n) average",
    "O(n)",
    "The dictionary stores one index per distinct value. Check for the complement before storing the current index to avoid reusing it. A nested scan would take quadratic time.",
  ],
  "binary-search": [
    "O(log n)",
    "O(1)",
    "Each comparison discards half the remaining sorted range. Keep the index bounds instead of slicing. Sorting for just one lookup can cost more than a linear scan.",
  ],
  "sliding-window": [
    "O(n) average",
    "O(min(n, alphabet size))",
    "Keep the last position of each character. Jump directly past a duplicate and never move the left boundary backwards.",
  ],
  "valid-brackets": [
    "O(n)",
    "O(n)",
    "Each opening bracket needs at most one push and one pop. Reject the first unmatched closer immediately.",
  ],
  kadane: [
    "O(n)",
    "O(n) with the slice",
    "nums[1:] copies the tail. Use an iterator, read the first element with next(), then loop over the rest for O(1) auxiliary space.",
  ],
  "cycle-list": [
    "O(n)",
    "O(1)",
    "Two pointers moving at different speeds avoid an extra set of visited nodes. Compare node identities, since equal values can belong to different nodes.",
  ],
  "reverse-linked-list": [
    "O(n)",
    "O(1)",
    "Store the next pointer before rewiring each node. The iterative version avoids a recursive call stack.",
  ],
  "graph-bfs": [
    "O(V + E)",
    "O(V)",
    "V counts reachable vertices and E counts their edges. Mark vertices when enqueuing them and use deque.popleft() to avoid shifting a list.",
  ],
  "graph-dfs": [
    "O(V + E)",
    "O(V + E)",
    "V counts reachable vertices and E counts their edges. This stack may contain duplicate vertices. Mark vertices on push to bound stack space by O(V).",
  ],
  bisect: [
    "O(log n)",
    "O(1)",
    "Keep keys sorted across queries. Finding an insertion point is logarithmic, but inserting into a list may still shift n items.",
  ],
  cache: [
    "O(n) for a cold Fibonacci call",
    "O(n) stack plus 128 cached values",
    "Counting additions as constant cost, caching avoids recomputing overlapping calls. Use two running values to avoid recursion for large indices.",
  ],
  count: [
    "O(n) average",
    "O(k)",
    "k is the number of distinct words. Counter scans once. most_common(5) keeps the selection small instead of sorting all k counts.",
  ],
  csv: [
    "O(n) for n input characters",
    "O(largest row + header)",
    "DictReader streams one row at a time. Keep processing rows as they arrive instead of storing a full list.",
  ],
  dataclass: [
    "O(1) per Point",
    "O(1) per Point",
    "The two fields have fixed count. Consider slots=True when creating many instances and no dynamic attributes are needed.",
  ],
  dates: [
    "O(1) for this fixed date",
    "O(1)",
    "Parse a repeated date once and reuse the date object. Validate invalid dates with a ValueError handler.",
  ],
  dedup: [
    "O(n) average",
    "O(k)",
    "The dictionary retains k unique items in order. Iterate its keys directly if you do not need a separate result list.",
  ],
  env: [
    "O(1) for a fixed-size value",
    "O(1) for a fixed-size value",
    "Read the setting once at startup if it stays constant. Check the range after converting the port.",
  ],
  filetext: [
    "O(n)",
    "O(n)",
    "read_text loads all n characters. Iterate an open file when you can process one line at a time.",
  ],
  flatten: [
    "O(n + b)",
    "O(n) result",
    "For n items across b batches, chain visits each once. Drop list() when consumers can use the iterator directly.",
  ],
  gather: [
    "O(k) scheduling plus task work",
    "O(k) plus results",
    "For k independent coroutines, elapsed time depends on the slowest task. Limit concurrency when the task list can grow.",
  ],
  group: [
    "O(n) average",
    "O(n)",
    "defaultdict creates one list per distinct key. If only frequencies matter, use Counter instead of storing every item.",
  ],
  heap: [
    "O(n) for fixed k = 5",
    "O(k)",
    "A heap keeps only k candidates while scanning n rows. For one result, use max(rows, key=len).",
  ],
  json: [
    "O(n) for simple JSON",
    "O(n)",
    "Parse the document once and reuse its fields. For very large feeds, consider one JSON record per line.",
  ],
  "json-out": [
    "O(n) for n output characters",
    "O(n)",
    "Skip indentation for smaller payloads. Use json.dump with a file to avoid building one large output string.",
  ],
  path: [
    "O(n + k log k)",
    "O(k) results plus traversal",
    "The scan visits n entries and sorts k matches, ignoring path length. Consume rglob directly when ordering does not matter.",
  ],
  "py-async-run": [
    "O(1) in this example",
    "O(1)",
    "The browser already runs an event loop. Use await here to avoid starting a second loop.",
  ],
  "py-copy": [
    "O(n) for n list elements",
    "O(n)",
    "Only copy nested objects that you will mutate if sharing the rest is safe.",
  ],
  "py-enumerate": [
    "O(n)",
    "O(1) auxiliary",
    "enumerate produces an index as it iterates. Avoid repeated list.index() calls, which rescan the list.",
  ],
  "py-files": [
    "O(n) for n characters",
    "O(longest line)",
    "The loop reads one line at a time. Avoid readlines() when processing large files.",
  ],
  "py-generator": [
    "O(n) to consume n values",
    "O(1) auxiliary",
    "Yielding squares one at a time avoids a list. Stop consuming once you have enough values.",
  ],
  "py-merge": [
    "O(n + m) average",
    "O(n + m)",
    "The union copies two dictionaries. Use update() if modifying the original defaults is acceptable.",
  ],
  "py-unpack": [
    "O(n)",
    "O(n)",
    "The starred target builds a new list. If you only need the endpoints, index the original sequence directly.",
  ],
  "python-int": [
    "Depends on digit count",
    "Grows with the integer",
    "Parse once and handle ValueError. Bound the number of digits if you expect small inputs.",
  ],
  queue: [
    "O(1) per removal",
    "O(1) auxiliary",
    "deque.popleft removes the first value without shifting the rest. Check that the queue is nonempty first.",
  ],
  regex: [
    "O(n) for this digit pattern",
    "O(n) in the worst case",
    "Use finditer instead of findall to process matches one at a time.",
  ],
  semaphore: [
    "One operation plus wait time",
    "O(1) for this task",
    "A semaphore limits simultaneous operations. For many jobs, use a bounded queue to limit waiting tasks too.",
  ],
  shield: [
    "Depends on the task",
    "O(1) wrapper",
    "Use shield only for work that should outlive the caller’s cancellation. Keep a reference to the task.",
  ],
  sort: [
    "O(n log n) worst case",
    "O(n)",
    "The key is computed once per row. Use max with the same key if you only need the highest score.",
  ],
  taskgroup: [
    "O(k) scheduling plus task work",
    "O(k) for k tasks",
    "Use a task group to manage related tasks together. Add a concurrency limit if they share a constrained resource.",
  ],
  timeout: [
    "Depends on the awaited work",
    "O(1) timer",
    "Choose a deadline for the whole block. A timeout requires cooperative cancellation and cannot preempt a CPU-bound loop.",
  ],
  "wait-for": [
    "Depends on the awaited work",
    "O(1) wrapper",
    "Set a timeout appropriate for the operation. Cancellation cleanup can add time beyond the deadline.",
  ],
  zip: [
    "O(n)",
    "O(n) result",
    "zip is lazy. Remove list() when iterating once and exhaust the iterator for strict length validation.",
  ],
};

export type ExampleCase = [label: string, input: string, expected: string];
const cases: Record<string, ExampleCase[]> = {
  "two-sum": [
    ["Duplicates", "3 3\n6", "(0, 1)"],
    ["No pair", "1 2 4\n8", "None"],
    ["Negative values", "-5 4 9\n4", "(0, 2)"],
  ],
  "binary-search": [
    ["First item", "1 4 9\n1", "0"],
    ["Missing value", "1 4 9\n3", "-1"],
    ["One item", "7\n7", "0"],
  ],
  kadane: [
    ["All negative", "-9 -1 -3", "-1"],
    ["Single value", "0", "0"],
  ],
  "sliding-window": [
    ["Repeats", "abba", "2"],
    ["All equal", "zzzz", "1"],
  ],
  "valid-brackets": [
    ["Wrong order", "([)]", "False"],
    ["Nested", "[{}()]", "True"],
  ],
  "cycle-list": [["Self loop", "7", "True"]],
  "reverse-linked-list": [
    ["Single node", "9", "9"],
    ["Three nodes", "A B C", "C\nB\nA"],
  ],
  "graph-bfs": [
    ["Leaf", "D", "{'D': 0}"],
    ["One edge", "B", "{'B': 0, 'D': 1}"],
  ],
  "graph-dfs": [
    ["Leaf", "D", "['D']"],
    ["One edge", "C", "['C', 'D']"],
  ],
  bisect: [
    ["Existing key", "5", "2"],
    ["After last", "8", "4"],
  ],
  cache: [
    [
      "Base case",
      "1",
      "1\nCacheInfo(hits=0, misses=1, maxsize=128, currsize=1)",
    ],
  ],
  count: [["Tied counts", "a b b a", "[('a', 2), ('b', 2)]"]],
  csv: [["Quoted comma", 'a,b\n"x,y",z', "{'a': 'x,y', 'b': 'z'}"]],
  dataclass: [["Negative coordinates", "-1 -2", "Point(x=-1, y=-2)"]],
  dedup: [["Mixed order", "z a z b a", "['z', 'a', 'b']"]],
  filetext: [["Unicode", "café", "café"]],
  group: [["Shared prefix", "ice ink", "{'i': ['ice', 'ink']}"]],
  heap: [["Short list", "a xyz bb", "['xyz', 'bb', 'a']"]],
  json: [["Null and boolean", "[null, true]", "[None, True]"]],
  "py-files": [["Blank line", "a\n\nb", "a\n\nb"]],
  "python-int": [
    ["Negative", "-42", "-42"],
    ["Invalid", "3.5", "Enter a whole number"],
  ],
  queue: [["One element", "solo", "solo"]],
  regex: [
    ["No digits", "abc", "[]"],
    ["Leading zeros", "id 007", "['007']"],
  ],
};

const variants: Record<string, [string, string, string, string]> = {
  dates: ["Leap day", "2026-12-27", "2024-02-29", "2024-02-29"],
  env: ["Different fallback", "'8000'", "'9000'", "9000"],
  flatten: [
    "Empty inner list",
    "[[1, 2], [3], [4, 5]]",
    "[[], [7], []]",
    "[7]",
  ],
  gather: ["Reverse order", "first(), second()", "second(), first()", "[2, 1]"],
  "json-out": ["Empty object", "{'name': 'Ada', 'score': 97}", "{}", "{}"],
  path: ["No matches", "*.md", "*.csv", "[]"],
  "py-async-run": ["Zero result", "return 42", "return 0", "0"],
  "py-copy": [
    "Change clone",
    "= 9",
    "= -5",
    "[[1, 2], [3, 4]] [[-5, 2], [3, 4]]",
  ],
  "py-enumerate": ["Zero based", "start=1", "start=0", "0 Ada\n1 Lin"],
  "py-generator": ["Single square", "squares(3)", "squares(1)", "0"],
  "py-merge": [
    "No override",
    '{"delay": 5}',
    "{}",
    "{'retries': 3, 'delay': 1}",
  ],
  "py-unpack": ["Empty middle", "[4, 5, 6, 7]", "[4, 7]", "4 [] 7"],
  semaphore: [
    "Single permit",
    "Semaphore(2)",
    "Semaphore(1)",
    "Simulated download: example.txt",
  ],
  shield: ["Custom result", '"Done"', '"OK"', "OK"],
  sort: [
    "Ascending scores",
    "reverse=True",
    "reverse=False",
    "[{'score': 18}, {'score': 42}]",
  ],
  taskgroup: [
    "Two tasks",
    "as group: group.create_task(job())",
    "as group:\n    group.create_task(job())\n    group.create_task(job())",
    "Job complete\nJob complete",
  ],
  timeout: ["Fast operation", "sleep(0.1)", "sleep(0)", "Finished in time"],
  "wait-for": ["Fast response", "sleep(0.1)", "sleep(0)", "Ready"],
  zip: [
    "Empty inputs",
    '["name", "score"]\nvalues = ["Ada", 97]',
    "[]\nvalues = []",
    "[]",
  ],
};

export function guideTests(id: string, code: string) {
  const v = variants[id];
  if (v && code.includes(v[1]))
    return [
      {
        label: v[0],
        code: code.replace(v[1], v[2]),
        input: "",
        expected: v[3],
      },
    ];
  return (cases[id] ?? []).map(([label, input, expected]) => ({
    label,
    input,
    expected,
    code,
  }));
}
