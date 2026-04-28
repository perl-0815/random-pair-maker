"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";

type PairResult = {
  id: string;
  title: string;
  itemsPerPair: number;
  groups: string[][];
  createdAt: string;
};

type StoredState = {
  terms: string[];
  itemsPerPair: number;
  latestResult: PairResult | null;
  savedResults: PairResult[];
};

const STORAGE_KEY = "random-pair-maker:v1";
const LEGACY_PLACEHOLDER_TERMS = [
  "企画",
  "調査",
  "設計",
  "実装",
  "検証",
  "発表",
];
const DEFAULT_TERMS: string[] = [];
const DEFAULT_ITEMS_PER_PAIR = 2;

const initialState: StoredState = {
  terms: DEFAULT_TERMS,
  itemsPerPair: DEFAULT_ITEMS_PER_PAIR,
  latestResult: null,
  savedResults: [],
};

function createId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }

  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function shuffle<T>(items: T[]) {
  return items
    .map((item) => ({ item, sort: Math.random() }))
    .sort((a, b) => a.sort - b.sort)
    .map(({ item }) => item);
}

function distributeTerms(terms: string[], itemsPerPair: number) {
  const shuffledTerms = shuffle(terms);
  const groups: string[][] = [];

  for (let index = 0; index < shuffledTerms.length; index += itemsPerPair) {
    groups.push(shuffledTerms.slice(index, index + itemsPerPair));
  }

  return groups;
}

function normalizeStoredTerms(value: unknown) {
  if (!Array.isArray(value)) return initialState.terms;

  const storedTerms = value.filter(
    (term): term is string => typeof term === "string" && term.trim() !== "",
  );
  const isLegacyPlaceholder =
    storedTerms.length === LEGACY_PLACEHOLDER_TERMS.length &&
    storedTerms.every((term, index) => term === LEGACY_PLACEHOLDER_TERMS[index]);

  return isLegacyPlaceholder ? initialState.terms : storedTerms;
}

function normalizeStoredResult(value: unknown): PairResult | null {
  if (!value || typeof value !== "object") return null;

  const result = value as Partial<PairResult> & { pairCount?: number };
  if (
    typeof result.id !== "string" ||
    typeof result.title !== "string" ||
    !Array.isArray(result.groups) ||
    typeof result.createdAt !== "string"
  ) {
    return null;
  }

  const groups = result.groups.filter((group): group is string[] =>
    Array.isArray(group),
  );
  const itemsPerPair =
    typeof result.itemsPerPair === "number"
      ? Math.max(2, Math.floor(result.itemsPerPair))
      : Math.max(DEFAULT_ITEMS_PER_PAIR, ...groups.map((group) => group.length));

  return {
    id: result.id,
    title: result.title,
    itemsPerPair,
    groups,
    createdAt: result.createdAt,
  };
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("ja-JP", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

export default function Home() {
  const [terms, setTerms] = useState(initialState.terms);
  const [itemsPerPair, setItemsPerPair] = useState(
    initialState.itemsPerPair,
  );
  const [latestResult, setLatestResult] = useState<PairResult | null>(
    initialState.latestResult,
  );
  const [savedResults, setSavedResults] = useState<PairResult[]>(
    initialState.savedResults,
  );
  const [termInput, setTermInput] = useState("");
  const [saveTitle, setSaveTitle] = useState("");
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    const restore = window.setTimeout(() => {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) {
          setIsLoaded(true);
          return;
        }

        const parsed = JSON.parse(raw) as Partial<StoredState> & {
          pairCount?: number;
        };
        setTerms(normalizeStoredTerms(parsed.terms));
        setItemsPerPair(
          typeof parsed.itemsPerPair === "number"
            ? Math.max(2, Math.floor(parsed.itemsPerPair))
            : typeof parsed.pairCount === "number"
              ? Math.max(2, Math.floor(parsed.pairCount))
              : initialState.itemsPerPair,
        );
        setLatestResult(
          normalizeStoredResult(parsed.latestResult) ?? initialState.latestResult,
        );
        setSavedResults(
          Array.isArray(parsed.savedResults)
            ? parsed.savedResults
                .map((result) => normalizeStoredResult(result))
                .filter((result): result is PairResult => result !== null)
            : [],
        );
      } catch {
        setTerms(initialState.terms);
        setItemsPerPair(initialState.itemsPerPair);
        setLatestResult(initialState.latestResult);
        setSavedResults(initialState.savedResults);
      } finally {
        setIsLoaded(true);
      }
    }, 0);

    return () => window.clearTimeout(restore);
  }, []);

  useEffect(() => {
    if (!isLoaded) return;

    const state: StoredState = {
      terms,
      itemsPerPair,
      latestResult,
      savedResults,
    };

    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }, [isLoaded, itemsPerPair, latestResult, savedResults, terms]);

  const normalizedTerms = useMemo(
    () => Array.from(new Set(terms.map((term) => term.trim()).filter(Boolean))),
    [terms],
  );
  const canGenerate = normalizedTerms.length >= 2 && itemsPerPair >= 2;
  const maxItemsPerPair = Math.max(2, normalizedTerms.length);
  const clampedItemsPerPair = Math.min(itemsPerPair, maxItemsPerPair);

  function addTerm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const nextTerms = termInput
      .split(/\n|,/)
      .map((term) => term.trim())
      .filter(Boolean);

    if (nextTerms.length === 0) return;

    setTerms((current) => Array.from(new Set([...current, ...nextTerms])));
    setTermInput("");
  }

  function removeTerm(term: string) {
    setTerms((current) => current.filter((item) => item !== term));
  }

  function generatePairs() {
    if (!canGenerate) return;

    const nextItemsPerPair = Math.min(itemsPerPair, normalizedTerms.length);
    const result: PairResult = {
      id: createId(),
      title: `生成結果 ${savedResults.length + 1}`,
      itemsPerPair: nextItemsPerPair,
      groups: distributeTerms(normalizedTerms, nextItemsPerPair),
      createdAt: new Date().toISOString(),
    };

    setItemsPerPair(nextItemsPerPair);
    setLatestResult(result);
    setSaveTitle(result.title);
  }

  function saveLatestResult() {
    if (!latestResult) return;

    const result = {
      ...latestResult,
      id: createId(),
      title: saveTitle.trim() || latestResult.title,
      createdAt: new Date().toISOString(),
    };

    setSavedResults((current) => [result, ...current]);
  }

  function deleteSavedResult(id: string) {
    setSavedResults((current) => current.filter((result) => result.id !== id));
  }

  function clearAll() {
    setTerms([]);
    setItemsPerPair(DEFAULT_ITEMS_PER_PAIR);
    setLatestResult(null);
    setSavedResults([]);
    setTermInput("");
    setSaveTitle("");
  }

  return (
    <main className="min-h-screen bg-[#f7f3ea] text-[#20201d]">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-5 sm:px-6 lg:px-8">
        <header className="flex flex-col gap-3 border-b border-[#d7d0c2] pb-5 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-sm font-semibold text-[#7b4f28]">
              Random Pair Maker
            </p>
            <h1 className="mt-1 text-3xl font-semibold tracking-normal sm:text-4xl">
              用語ペア生成
            </h1>
          </div>
          <div className="grid grid-cols-3 gap-2 text-center sm:w-[360px]">
            <div className="border border-[#d7d0c2] bg-white px-3 py-2">
              <p className="text-xs text-[#6f6a60]">登録</p>
              <p className="text-xl font-semibold">{normalizedTerms.length}</p>
            </div>
            <div className="border border-[#d7d0c2] bg-white px-3 py-2">
              <p className="text-xs text-[#6f6a60]">要素/ペア</p>
              <p className="text-xl font-semibold">{clampedItemsPerPair}</p>
            </div>
            <div className="border border-[#d7d0c2] bg-white px-3 py-2">
              <p className="text-xs text-[#6f6a60]">保存</p>
              <p className="text-xl font-semibold">{savedResults.length}</p>
            </div>
          </div>
        </header>

        <div className="grid gap-6 lg:grid-cols-[minmax(320px,420px)_1fr]">
          <section className="flex flex-col gap-4">
            <div className="border border-[#d7d0c2] bg-white p-4">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-lg font-semibold">用語登録</h2>
                <button
                  type="button"
                  onClick={clearAll}
                  className="h-9 border border-[#c8bca8] px-3 text-sm font-medium text-[#6d2f22] transition hover:bg-[#f4ece0]"
                >
                  クリア
                </button>
              </div>

              <form onSubmit={addTerm} className="mt-4 flex flex-col gap-3">
                <textarea
                  value={termInput}
                  onChange={(event) => setTermInput(event.target.value)}
                  className="min-h-28 resize-y border border-[#c8bca8] bg-[#fffdf8] px-3 py-2 text-base outline-none transition placeholder:text-[#9b9284] focus:border-[#7b4f28]"
                />
                <button
                  type="submit"
                  className="h-11 bg-[#1f5f5b] px-4 text-sm font-semibold text-white transition hover:bg-[#174b48]"
                >
                  追加
                </button>
              </form>

              <div className="mt-4 flex flex-wrap gap-2">
                {normalizedTerms.length > 0 ? (
                  normalizedTerms.map((term) => (
                    <button
                      key={term}
                      type="button"
                      onClick={() => removeTerm(term)}
                      title={`${term}を削除`}
                      className="max-w-full border border-[#c8bca8] bg-[#fffdf8] px-3 py-2 text-sm font-medium transition hover:border-[#a44432] hover:text-[#a44432]"
                    >
                      <span className="break-all">{term}</span>
                      <span className="ml-2 text-[#a44432]">x</span>
                    </button>
                  ))
                ) : (
                  <p className="text-sm text-[#6f6a60]">
                    用語を2件以上登録すると生成できます。
                  </p>
                )}
              </div>
            </div>

            <div className="border border-[#d7d0c2] bg-white p-4">
              <h2 className="text-lg font-semibold">生成設定</h2>
              <label className="mt-4 block text-sm font-medium text-[#4d4941]">
                1ペアの要素数
              </label>
              <div className="mt-2 flex items-center gap-3">
                <input
                  type="range"
                  min={2}
                  max={maxItemsPerPair}
                  value={clampedItemsPerPair}
                  onChange={(event) =>
                    setItemsPerPair(Number(event.target.value))
                  }
                  className="w-full accent-[#1f5f5b]"
                />
                <input
                  type="number"
                  min={2}
                  max={maxItemsPerPair}
                  value={clampedItemsPerPair}
                  onChange={(event) =>
                    setItemsPerPair(Math.max(2, Number(event.target.value)))
                  }
                  className="h-10 w-20 border border-[#c8bca8] bg-[#fffdf8] px-2 text-center outline-none focus:border-[#7b4f28]"
                />
              </div>
              <button
                type="button"
                onClick={generatePairs}
                disabled={!canGenerate}
                className="mt-4 h-12 w-full bg-[#a44432] px-4 text-sm font-semibold text-white transition hover:bg-[#853628] disabled:cursor-not-allowed disabled:bg-[#cfc6b7] disabled:text-[#766f63]"
              >
                ランダム生成
              </button>
            </div>
          </section>

          <section className="flex flex-col gap-6">
            <div className="border border-[#d7d0c2] bg-white p-4">
              <div>
                <div>
                  <h2 className="text-lg font-semibold">生成結果</h2>
                  {latestResult ? (
                    <p className="mt-1 text-sm text-[#6f6a60]">
                      {formatDate(latestResult.createdAt)}
                    </p>
                  ) : null}
                </div>
              </div>

              {latestResult ? (
                <div className="mt-4">
                  <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                    {latestResult.groups.map((group, index) => (
                      <article
                        key={`${latestResult.id}-${index}`}
                        className="min-h-36 border border-[#d7d0c2] bg-[#fffdf8] p-3"
                      >
                        <h3 className="text-sm font-semibold text-[#7b4f28]">
                          ペア {index + 1}
                        </h3>
                        <ul className="mt-3 flex flex-col gap-2">
                          {group.map((term) => (
                            <li
                              key={term}
                              className="break-all border-l-4 border-[#1f5f5b] bg-white px-3 py-2 text-sm"
                            >
                              {term}
                            </li>
                          ))}
                        </ul>
                      </article>
                    ))}
                  </div>

                  <div className="mt-4 flex flex-col gap-2 border-t border-[#d7d0c2] pt-4 sm:flex-row">
                    <input
                      type="text"
                      value={saveTitle}
                      onChange={(event) => setSaveTitle(event.target.value)}
                      className="h-10 min-w-0 flex-1 border border-[#c8bca8] bg-[#fffdf8] px-3 text-sm outline-none transition focus:border-[#7b4f28]"
                    />
                    <button
                      type="button"
                      onClick={saveLatestResult}
                      className="h-10 bg-[#1f5f5b] px-4 text-sm font-semibold text-white transition hover:bg-[#174b48]"
                    >
                      保存
                    </button>
                  </div>
                </div>
              ) : (
                <div className="mt-4 flex min-h-64 items-center justify-center border border-dashed border-[#c8bca8] bg-[#fffdf8] p-6 text-center text-sm text-[#6f6a60]">
                  用語と1ペアの要素数を設定してランダム生成してください。
                </div>
              )}
            </div>

            <div className="border border-[#d7d0c2] bg-white p-4">
              <h2 className="text-lg font-semibold">保存済み結果</h2>
              <div className="mt-4 flex flex-col gap-3">
                {savedResults.length > 0 ? (
                  savedResults.map((result) => (
                    <article
                      key={result.id}
                      className="border border-[#d7d0c2] bg-[#fffdf8] p-3"
                    >
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                        <div>
                          <h3 className="font-semibold">{result.title}</h3>
                          <p className="mt-1 text-xs text-[#6f6a60]">
                            {formatDate(result.createdAt)} /{" "}
                            {result.itemsPerPair}要素ごと
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => deleteSavedResult(result.id)}
                          className="h-9 border border-[#c8bca8] px-3 text-sm font-medium text-[#6d2f22] transition hover:bg-[#f4ece0]"
                        >
                          削除
                        </button>
                      </div>
                      <div className="mt-3 grid gap-2 md:grid-cols-2">
                        {result.groups.map((group, index) => (
                          <div
                            key={`${result.id}-${index}`}
                            className="border border-[#e2d9ca] bg-white p-2 text-sm"
                          >
                            <span className="font-semibold text-[#7b4f28]">
                              {index + 1}.
                            </span>{" "}
                            {group.join(" / ")}
                          </div>
                        ))}
                      </div>
                    </article>
                  ))
                ) : (
                  <p className="border border-dashed border-[#c8bca8] bg-[#fffdf8] p-4 text-sm text-[#6f6a60]">
                    保存した結果はここに表示されます。
                  </p>
                )}
              </div>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
