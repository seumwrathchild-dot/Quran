import { useMemo, useState } from 'react';
import { ArrowRight, Bookmark, Cloud, Search, Trash2 } from 'lucide-react';
import { BookmarkItem, ScriptStyle } from '../types';
import { formatRelativeDate } from '../utils/arabic';

interface BookmarksViewProps {
  bookmarks: BookmarkItem[];
  script: ScriptStyle;
  hasUnsavedChanges: boolean;
  onOpenVerse: (surahNumber: number, ayahNumber: number) => void;
  onRemoveBookmark: (verseKey: string) => void;
  onBrowseSurahs: () => void;
  onRequestSaveToDrive: () => void;
}

export function BookmarksView({
  bookmarks,
  script,
  hasUnsavedChanges,
  onOpenVerse,
  onRemoveBookmark,
  onBrowseSurahs,
  onRequestSaveToDrive,
}: BookmarksViewProps) {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const sorted = [...bookmarks].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    if (!q) return sorted;
    return sorted.filter(
      (b) =>
        b.verseKey.includes(q) ||
        b.surahName.toLowerCase().includes(q) ||
        b.translationSnippet.toLowerCase().includes(q)
    );
  }, [bookmarks, query]);

  return (
    <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:py-12">
      <header className="flex flex-col gap-4 border-b border-[#D9D0C1] pb-5 sm:flex-row sm:items-end sm:justify-between dark:border-[#2F2B25]">
        <div>
          <h1 className="font-display text-4xl font-semibold text-[#1C1917] dark:text-[#EBE6DC]">
            Bookmarks
          </h1>
          <p className="mt-1 text-sm text-[#676158] dark:text-[#988F82]">
            {bookmarks.length} saved {bookmarks.length === 1 ? 'verse' : 'verses'} · Stored in your
            Google Drive folder
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {bookmarks.length > 0 && (
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#676158] dark:text-[#988F82]" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter bookmarks…"
                aria-label="Filter saved bookmarks"
                className="w-full rounded-md border border-[#D9D0C1] bg-[#FBF9F5] py-2 pl-9 pr-3 text-sm text-[#1C1917] placeholder:text-[#676158]/70 focus:border-[#14532D] focus:outline-none sm:w-56 dark:border-[#2F2B25] dark:bg-[#1B1916] dark:text-[#EBE6DC] dark:focus:border-[#4D9A73]"
              />
            </div>
          )}

          {hasUnsavedChanges && (
            <button
              type="button"
              onClick={onRequestSaveToDrive}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#14532D] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#0F3F22] whitespace-nowrap shrink-0 dark:bg-[#3A7D5C] dark:hover:bg-[#4D9A73]"
            >
              <Cloud className="h-3.5 w-3.5" />
              <span>Save to Drive</span>
            </button>
          )}
        </div>
      </header>

      {bookmarks.length === 0 ? (
        <div className="mt-12 rounded-lg border border-[#D9D0C1] bg-[#FBF9F5] px-6 py-14 text-center dark:border-[#2F2B25] dark:bg-[#1B1916]">
          <Bookmark className="mx-auto h-8 w-8 text-[#8A6232]/70 dark:text-[#C49A62]/70" />
          <h2 className="mt-4 font-display text-2xl font-semibold text-[#1C1917] dark:text-[#EBE6DC]">
            No bookmarked verses yet
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[#676158] dark:text-[#988F82]">
            While reading any Surah, click Bookmark on a verse to keep it here for quick return and
            study.
          </p>
          <button
            type="button"
            onClick={onBrowseSurahs}
            className="mt-6 inline-flex items-center gap-2 rounded-md bg-[#14532D] px-4 py-2 text-sm font-medium text-white hover:bg-[#0F3F22] dark:bg-[#3A7D5C] dark:hover:bg-[#4D9A73]"
          >
            <span>Browse Surahs</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="mt-10 py-10 text-center text-sm text-[#676158] dark:text-[#988F82]">
          No bookmarks match &ldquo;{query}&rdquo;.
        </div>
      ) : (
        <div className="mt-6 divide-y divide-[#D9D0C1] rounded-lg border border-[#D9D0C1] bg-[#FBF9F5] dark:divide-[#2F2B25] dark:border-[#2F2B25] dark:bg-[#1B1916]">
          {filtered.map((item) => (
            <article key={item.verseKey} className="p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#676158] dark:text-[#988F82]">
                <div className="flex items-center gap-2 tabular-nums">
                  <span className="font-semibold text-[#1C1917] dark:text-[#EBE6DC]">
                    {item.surahName} {item.verseKey}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>Saved {formatRelativeDate(item.createdAt)}</span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenVerse(item.surahNumber, item.ayahNumber)}
                    className="inline-flex items-center gap-1 font-medium text-[#14532D] hover:underline dark:text-[#4D9A73]"
                  >
                    <span>Open verse</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveBookmark(item.verseKey)}
                    aria-label={`Remove bookmark for ${item.verseKey}`}
                    className="rounded p-1.5 text-[#676158] transition-colors hover:bg-red-50 hover:text-red-700 dark:text-[#988F82] dark:hover:bg-red-950/30 dark:hover:text-red-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {item.arabicSnippet && (
                <p
                  lang="ar"
                  className={`mt-4 text-right ${
                    script === 'indopak'
                      ? 'font-indopak text-2xl leading-[2.3]'
                      : 'font-uthmani text-2xl leading-[2.1]'
                  } text-[#1C1917] dark:text-[#EBE6DC]`}
                >
                  {item.arabicSnippet}
                </p>
              )}

              {item.translationSnippet && (
                <p className="mt-3 max-w-[65ch] font-prose text-[15px] leading-relaxed text-[#44403C] dark:text-[#C8C0B4]">
                  {item.translationSnippet}
                </p>
              )}
            </article>
          ))}
        </div>
      )}
    </main>
  );
}
