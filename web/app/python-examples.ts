// The guide stays concise. Only the editable copy gets setup and sample calls.
const numbers = "nums = list(map(int, input().split()))";
const nodes = `from types import SimpleNamespace
nodes = [SimpleNamespace(value=x, next=None) for x in input().split()]
for a, b in zip(nodes, nodes[1:]):
    a.next = b`;
const graph = 'graph = {"A": ["B", "C"], "B": ["D"], "C": ["D"]}';
const asyncSetup = "import asyncio\n";
const examples = new Map<string, [string, string, string]>([
  // id, [standard input, setup, demonstration]
  [
    "two-sum",
    [
      "2 7 11 15\n9",
      "",
      numbers + "\ntarget = int(input())\nprint(two_sum(nums, target))",
    ],
  ],
  [
    "binary-search",
    [
      "1 3 5 7 9\n7",
      "",
      numbers + "\nprint(binary_search(nums, int(input())))",
    ],
  ],
  [
    "kadane",
    ["-2 1 -3 4 -1 2 1 -5 4", "", numbers + "\nprint(max_subarray(nums))"],
  ],
  ["sliding-window", ["abcabcbb", "", "print(longest_unique(input()))"]],
  ["valid-brackets", ["{[()]}", "", "print(valid_brackets(input()))"]],
  ["graph-bfs", ["A", "", graph + "\nprint(bfs(graph, input()))"]],
  ["graph-dfs", ["A", "", graph + "\nprint(sorted(dfs(graph, input())))"]],
  [
    "cycle-list",
    [
      "1 2 3",
      "",
      nodes + "\nnodes[-1].next = nodes[0]\nprint(has_cycle(nodes[0]))",
    ],
  ],
  [
    "reverse-linked-list",
    [
      "1 2 3",
      "",
      nodes +
        "\nnode = reverse_list(nodes[0])\nwhile node:\n    print(node.value)\n    node = node.next",
    ],
  ],
  [
    "bisect",
    [
      "4",
      "import bisect\nsorted_keys = [1, 3, 5, 7]\nkey = int(input())",
      "print(i)",
    ],
  ],
  [
    "cache",
    [
      "10",
      "import functools",
      "def fib(n):\n    return n if n < 2 else fib(n-1) + fib(n-2)\n\nprint(fib(int(input())))\nprint(fib.cache_info())",
    ],
  ],
  [
    "count",
    [
      "red blue red green red blue",
      "from collections import Counter\nwords = input().split()",
      "print(top)",
    ],
  ],
  [
    "csv",
    [
      "name,score\nAda,97\nLin,89",
      "import csv, sys\nfile = sys.stdin",
      "for row in rows:\n    print(row)",
    ],
  ],
  [
    "dataclass",
    ["3 4", "import dataclasses", "print(Point(*map(int, input().split())))"],
  ],
  ["dates", ["", "import datetime", ""]],
  ["dedup", ["a b a c b", "items = input().split()", ""]],
  ["env", ["", "import os", "print(port)"]],
  [
    "filetext",
    [
      "Hello QueryMesh",
      "from pathlib import Path\nPath('notes.txt').write_text(input(), encoding='utf-8')",
      "print(text)",
    ],
  ],
  ["flatten", ["", "import itertools\nbatches = [[1, 2], [3], [4, 5]]", ""]],
  [
    "group",
    [
      "abc apricot blue berry",
      "from collections import defaultdict",
      "for word in input().split():\n    groups[word[0]].append(word)\nprint(dict(groups))",
    ],
  ],
  [
    "heap",
    [
      "one two three four five six",
      "import heapq\nrows = input().split()",
      "print(best)",
    ],
  ],
  [
    "json",
    [
      '{"name": "Ada", "score": 97}',
      "import json, sys\nraw_text = sys.stdin.read()",
      "print(record)",
    ],
  ],
  ["json-out", ["", "import json\nrecord = {'name': 'Ada', 'score': 97}", ""]],
  [
    "path",
    [
      "",
      'from pathlib import Path\nroot = "docs"\nPath(root).mkdir(exist_ok=True)\nPath(root, "guide.md").touch()',
      "print(paths)",
    ],
  ],
  ["py-copy", ["", "", "print(rows, clone)"]],
  ["py-enumerate", ["", "", ""]],
  [
    "py-files",
    [
      "Start\nFinish",
      "import sys\nfrom pathlib import Path\nPath('events.log').write_text(sys.stdin.read(), encoding='utf-8')",
      "",
    ],
  ],
  ["py-generator", ["", "", ""]],
  ["py-merge", ["", "", ""]],
  ["py-unpack", ["", "", ""]],
  ["python-int", ["42", "", "else:\n    print(number)"]],
  [
    "queue",
    [
      "first second third",
      "from collections import deque\nqueue = deque(input().split())",
      "print(next_item)",
    ],
  ],
  ["regex", ["Order 123, quantity 4", "import re\nmessage = input()", ""]],
  ["sort", ["", 'rows = [{"score": 18}, {"score": 42}]', ""]],
  [
    "zip",
    ["", 'keys = ["name", "score"]\nvalues = ["Ada", 97]', "print(pairs)"],
  ],
  ["py-async-run", ["", "# The browser already has an event loop.", ""]],
  [
    "gather",
    [
      "",
      asyncSetup + "async def first(): return 1\nasync def second(): return 2",
      "print(values)",
    ],
  ],
  [
    "semaphore",
    [
      "",
      asyncSetup +
        'limit = asyncio.Semaphore(2)\nurl = "example.txt"\nasync def download(url):\n    await asyncio.sleep(0)\n    print("Simulated download:", url)',
      "",
    ],
  ],
  [
    "shield",
    [
      "",
      asyncSetup +
        'task = asyncio.create_task(asyncio.sleep(0, result="Done"))',
      "print(task.result())",
    ],
  ],
  [
    "taskgroup",
    ["", asyncSetup + 'async def job():\n    print("Job complete")', ""],
  ],
  [
    "timeout",
    [
      "",
      asyncSetup.trim(),
      '    await asyncio.sleep(0.1)\n    print("Finished in time")',
    ],
  ],
  [
    "wait-for",
    [
      "",
      asyncSetup +
        'async def fetch():\n    await asyncio.sleep(0.1)\n    print("Ready")',
      "",
    ],
  ],
]);

export function pythonExample(id: string, snippet: string) {
  const example = examples.get(id);
  if (!example || !snippet) return;
  const [input, setup, demo] = example;
  if (["dates", "dedup", "flatten", "json-out", "regex", "sort"].includes(id))
    snippet = "print(" + snippet + ")";
  if (id === "py-async-run")
    snippet = snippet.replace("asyncio.run(main())", "await main()");
  if (id === "python-int")
    snippet = snippet.replace('text = "42"', "text = input()");
  const code = [setup, snippet, demo].filter(Boolean).join("\n");
  return { code, input };
}
