// Direct topic matches are independent of the fixed MiniLM vector index.
export const quickGuides = [
  {
    id: "reverse-linked-list",
    topic: "Python · Data structures",
    api: "reverse_list(head)",
    title: "Reverse a singly linked list in Python",
    body: "Save the next node before pointing the current node back to its predecessor. Advance both pointers until the current node is None, then return the previous node as the new head. This reverses the links in place in O(n) time and O(1) extra space. An empty list returns None.",
    code: "def reverse_list(head):\n    prev = None\n    while head is not None:\n        nxt = head.next\n        head.next = prev\n        prev, head = head, nxt\n    return prev",
    matches: (q: string) =>
      /\breverse_list\b/i.test(q) ||
      (/\brevers(?:e|ing|al)\b/i.test(q) &&
        /\blinked[ -]?lists?\b/i.test(q) &&
        !/\b(doubly|circular|recursive|recursively|groups?|sublist)\b/i.test(
          q,
        )),
  },
  {
    id: "git-merge-conflict",
    topic: "Git",
    api: "git merge --continue",
    title: "Resolve a Git merge conflict",
    body: "Run git status to find conflicting files. Edit each file to keep the intended changes and remove the conflict markers. Stage each resolved file with git add, review the staged changes, then continue the merge. Replace path/to/file with the resolved file name.",
    code: "git status\n# Edit and save each conflicted file\ngit add -- path/to/file\ngit diff --cached\ngit merge --continue",
    matches: (q: string) =>
      /\bmerge\b/i.test(q) &&
      /\bconflicts?\b|git merge --continue/i.test(q) &&
      !/\b(abort|rebase|cancel)\b/i.test(q),
  },
  {
    id: "python-int",
    topic: "Python",
    api: "int(text)",
    title: "Convert a string to an integer in Python",
    body: "Call int(text) to parse a decimal integer. Surrounding whitespace and an optional sign are allowed. Catch ValueError if the input might contain invalid digits or a decimal point.",
    code: 'text = "42"\ntry:\n    number = int(text)\nexcept ValueError:\n    print("Enter a whole number")',
    matches: (q: string) =>
      /\bint\(text\)/i.test(q) ||
      (/\bpython\b/i.test(q) &&
        /\b(str|string|text)\b.*\bint(eger)?\b/i.test(q)),
  },
];
