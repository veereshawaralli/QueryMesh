import snapshot from "./snapshot.json";
const byTopic = new Map<string, typeof snapshot.docs>();
for (const doc of snapshot.docs) {
  const topic = doc.topic.includes("Data structures")
    ? "DSA"
    : doc.topic.split(" · ")[0];
  if (!byTopic.has(topic)) byTopic.set(topic, []);
  byTopic.get(topic)!.push(doc);
}
import Icon from "./icons";
import type { Info } from "./client";

export default function Guide({
  info,
  search,
}: {
  info?: Info;
  search: (q: string, scope: string, id?: string) => void;
}) {
  const examples = [
    ["all", "search", "All collections", "Python S3 csv.DictReader"],
    [
      "guides",
      "terminal",
      "Coding guides",
      "How do I undo my last Git commit?",
    ],
    ["aws", "layers", "AWS reference", "s3 GetObject"],
    ["docs", "globe", "Tech docs", "React useState"],
  ] as const;
  return (
    <>
      <h3>Try a search</h3>
      <div className="guideExamples">
        {examples.map(([scope, icon, name, q]) => (
          <button key={scope} onClick={() => search(q, scope)}>
            <span className="panelIcon">
              <Icon name={icon} size={20} />
            </span>
            <span>
              <strong>{name}</strong>
              <small>{q}</small>
            </span>
            <Icon name="arrow" size={18} />
          </button>
        ))}
      </div>
      <div className="keyTips">
        <span>
          <kbd>/</kbd> Focus search
        </span>
        <span>
          <kbd>Enter</kbd> Search
        </span>
        <span>
          <kbd>↑</kbd>
          <kbd>↓</kbd> Browse results
        </span>
      </div>
      <div className="guideTopics">
        <details>
          <summary>
            Browse all {snapshot.docs.length} coding guides <Icon name="down" />
          </summary>
          <div className="topicShelf">
            {[...byTopic].map(([topic, docs]) => (
              <details key={topic} name="guide-section">
                <summary>
                  {topic === "DSA" ? "Data structures & algorithms" : topic}{" "}
                  <span>{docs.length}</span>
                </summary>
                {docs.map((doc) => (
                  <button
                    key={doc.id}
                    onClick={() => search(doc.title, "guides", doc.id)}
                  >
                    {doc.title}
                    <Icon name="arrow" size={15} />
                  </button>
                ))}
              </details>
            ))}
          </div>
        </details>
        <details>
          <summary>
            How search works
            <Icon name="down" />
          </summary>
          <p>
            Type a few words, such as “js dup” or “python csv”. Use ↑ and ↓ to
            choose a suggestion, Tab to fill the box, Enter to search, or Esc to
            dismiss. Suggestions use local names and never send your keystrokes
            to a search endpoint.
          </p>
          <p>
            All searches the three collections together and sends your submitted
            query to QueryMesh. Auto chooses one collection in your browser.
            Select Coding guides to keep search processing on this device, or
            choose a reference collection yourself.
          </p>
          <p>
            Search {snapshot.docs.length} coding guides directly in your
            browser.{" "}
            {info?.hybrid &&
              "AI search combines keyword matches and meaning using MiniLM. Your first AI search downloads about 23 MB. Choose Keyword for exact terms."}
          </p>
          <p>
            AWS reference covers 193,099 operations, types and fields. Tech docs
            searches official page titles and API names. Both send your query to
            QueryMesh for ranking. Hybrid mode also compares meaning.
          </p>
        </details>
        <details>
          <summary>
            Read, verify and share results
            <Icon name="down" />
          </summary>
          <p>
            Choose a result to read the excerpt. Select “View source” or a
            citation to check the original text. “Why this result?” explains the
            ranking.
          </p>
          <p>
            The link icon beside the result count copies the search. The link
            beside the source copies that result. Both links contain your query.
          </p>
        </details>
        <details>
          <summary>
            AI follow-ups, bookmarks and privacy
            <Icon name="down" />
          </summary>
          <p>
            Follow-ups use your browser’s built-in model when available.
            Otherwise, QueryMesh finds matching sentences in the source.
          </p>
          <p>
            Guest bookmarks stay on this device. Enable Google Drive sync in
            Saved after signing in. You can choose whether to remember or sync
            your search history.
          </p>
        </details>
      </div>
      <footer className="panelFooter">
        <a className="actionPrimary" href="/api-docs.html">
          <Icon name="terminal" size={17} />
          Developer API &amp; status
          <Icon name="arrow" size={16} />
        </a>
        <a href="/ai/NOTICE.txt" target="_blank" rel="noreferrer">
          Model credits <Icon name="external" size={15} />
        </a>
      </footer>
    </>
  );
}
