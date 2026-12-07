import { useCallback, useEffect, useRef, useState } from "react";
import { errorMessage } from "@/lib/tauri";
import type { Marks } from "@/features/marks/api";
import { searchMessages, type ResultFilter, type SearchHit } from "./api";

export type Mode = "ask" | "search";
export type Scope = { chatId: number; chatName: string } | null;

export type ResultsLoad =
  | { kind: "idle" }
  | { kind: "loading"; previous: SearchHit[] }
  | { kind: "loaded"; hits: SearchHit[]; corrected: string | null; asked: string }
  | { kind: "failed"; message: string };

const WORDS_DELAY_MS = 200;
const MEANING_DELAY_MS = 700;
const LIMIT = 100;

export function useSearch() {
  const [text, setText] = useState("");
  const [mode, setMode] = useState<Mode>("search");
  const [filter, setFilter] = useState<ResultFilter>("all");
  const [scope, setScope] = useState<Scope>(null);
  const [submitted, setSubmitted] = useState({ query: "", meaning: false, seq: 0 });
  const [results, setResults] = useState<ResultsLoad>({ kind: "idle" });
  const [inFlight, setInFlight] = useState(false);
  const seq = useRef(0);

  const submit = useCallback(
    () => setSubmitted((s) => ({ query: text.trim(), meaning: true, seq: s.seq + 1 })),
    [text],
  );

  useEffect(() => {
    if (mode !== "search") return;
    const query = text.trim();
    const words = setTimeout(
      () => setSubmitted((s) => (s.query === query ? s : { query, meaning: false, seq: s.seq + 1 })),
      WORDS_DELAY_MS,
    );
    const meaning = setTimeout(
      () => setSubmitted((s) => (s.query === query && s.meaning ? s : { query, meaning: true, seq: s.seq + 1 })),
      MEANING_DELAY_MS,
    );
    return () => {
      clearTimeout(words);
      clearTimeout(meaning);
    };
  }, [text, mode]);

  useEffect(() => {
    const mine = ++seq.current;
    if (!submitted.query && filter === "all") {
      setResults({ kind: "idle" });
      setInFlight(false);
      return;
    }
    setInFlight(true);
    const asked = JSON.stringify([submitted.query, filter, scope?.chatId ?? null]);
    setResults((r) =>
      submitted.meaning && r.kind === "loaded" && r.asked === asked
        ? r
        : { kind: "loading", previous: r.kind === "loaded" ? r.hits : [] },
    );
    searchMessages({
      query: submitted.query,
      filter,
      chatId: scope?.chatId ?? null,
      limit: LIMIT,
      meaning: submitted.meaning,
    })
      .then(({ hits, corrected }) => {
        if (seq.current === mine) setResults({ kind: "loaded", hits, corrected, asked });
      })
      .catch((error) => {
        if (seq.current === mine) setResults({ kind: "failed", message: errorMessage(error) });
      })
      .finally(() => {
        if (seq.current === mine) setInFlight(false);
      });
  }, [submitted, filter, scope]);

  const applyMarks = useCallback(
    (marks: Marks) => {
      if (filter !== "all") {
        setSubmitted((s) => ({ ...s, seq: s.seq + 1 }));
        return;
      }
      setResults((r) =>
        r.kind === "loaded"
          ? {
              ...r,
              hits: r.hits.map((h) =>
                h.messageId === marks.messageId ? { ...h, done: marks.done, starred: marks.starred } : h,
              ),
            }
          : r,
      );
    },
    [filter],
  );

  const showMarked = useCallback((which: Exclude<ResultFilter, "all">, nextScope: Scope) => {
    setText("");
    setSubmitted((s) => ({ query: "", meaning: false, seq: s.seq + 1 }));
    setScope(nextScope);
    setFilter(which);
  }, []);

  return {
    applyMarks,
    showMarked,
    text,
    setText,
    mode,
    setMode,
    filter,
    setFilter,
    scope,
    setScope,
    submit,
    query: submitted.query,
    results,
    busy:
      results.kind === "loading" ||
      (inFlight && results.kind !== "loaded") ||
      (mode === "search" && text.trim() !== submitted.query),
  };
}

export type Search = ReturnType<typeof useSearch>;
