"use client";

import Link from "next/link";
import {
  createContext,
  useContext,
  useMemo,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react";

export type SearchRecord = {
  id: string;
  type: "Tenant" | "Room" | "Charge" | "Payment";
  title: string;
  detail: string;
  href: string;
};

const SearchContext = createContext<{
  query: string;
  setQuery: Dispatch<SetStateAction<string>>;
} | null>(null);

export function RecordSearchProvider({ children }: { children: ReactNode }) {
  const [query, setQuery] = useState("");

  return (
    <SearchContext.Provider value={{ query, setQuery }}>
      {children}
    </SearchContext.Provider>
  );
}

function useRecordSearch() {
  const context = useContext(SearchContext);
  if (!context) {
    throw new Error("Record search components must be inside RecordSearchProvider.");
  }
  return context;
}

export function SearchableRecord({
  text,
  children,
}: {
  text: string;
  children: ReactNode;
}) {
  const { query } = useRecordSearch();
  const normalizedQuery = query.trim().toLocaleLowerCase();

  if (
    normalizedQuery &&
    !text.toLocaleLowerCase().includes(normalizedQuery)
  ) {
    return null;
  }

  return children;
}

export function SearchPageStatus({
  records,
  scope = "page",
}: {
  records: SearchRecord[];
  scope?: "page" | "workspace";
}) {
  const { query } = useRecordSearch();
  const normalizedQuery = query.trim().toLocaleLowerCase();
  if (!normalizedQuery) {
    return null;
  }

  const matchCount = records.filter((record) =>
    `${record.type} ${record.title} ${record.detail}`
      .toLocaleLowerCase()
      .includes(normalizedQuery),
  ).length;

  return (
    <p className="search-page-status" role="status">
      {matchCount === 0
        ? scope === "workspace"
          ? "No matching records found."
          : "No matching records on this page. Choose a search result to open another section."
        : `${matchCount} matching record${matchCount === 1 ? "" : "s"} ${scope === "workspace" ? "in the workspace" : "on this page"}.`}
    </p>
  );
}

export function RecordSearch({ records }: { records: SearchRecord[] }) {
  const { query, setQuery } = useRecordSearch();
  const results = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    if (!normalizedQuery) {
      return [];
    }

    return records
      .filter((record) =>
        `${record.type} ${record.title} ${record.detail}`
          .toLocaleLowerCase()
          .includes(normalizedQuery),
      )
      .slice(0, 8);
  }, [query, records]);

  return (
    <div className="record-search">
      <label className="sr-only" htmlFor="record-search-input">
        Search tenants, rooms, charges, and payments
      </label>
      <input
        id="record-search-input"
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Search all records"
        autoComplete="off"
      />
      {query.trim() && (
        <div className="search-results" role="listbox" aria-label="Search results">
          {results.length === 0 ? (
            <div className="search-empty">No matching records.</div>
          ) : (
            results.map((record) => (
              <Link
                className="search-result"
                href={record.href}
                key={`${record.type}-${record.id}`}
                role="option"
                aria-selected="false"
                onClick={() => setQuery("")}
              >
                <span className="search-result-type">{record.type}</span>
                <span className="search-result-content">
                  <strong>{record.title}</strong>
                  <span>{record.detail}</span>
                </span>
              </Link>
            ))
          )}
        </div>
      )}
    </div>
  );
}
