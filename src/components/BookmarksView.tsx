import { useMemo, useState } from 'react';
import { ArrowRight, Bookmark, Cloud, Search, Trash2 } from 'lucide-react';
import { BookmarkItem, BukhariBookmark, ScriptStyle } from '../types';
import { formatRelativeDate } from '../utils/arabic';

interface BookmarksViewProps {
  bookmarks: BookmarkItem[];
  bukhariBookmarks: BukhariBookmark[];
  script: ScriptStyle;
  hasUnsavedChanges: boolean;
  onOpenVerse: (surahNumber: number, ayahNumber: number) => void;
  onRemoveBookmark: (verseKey: string) => void;
  onOpenHadith: (sectionNumber: number, hadithNumber: number) => void;
  onRemoveBukhariBookmark: (hadithNumber: number) => void;
  onBrowseSurahs: () => void;
  onBrowseBukhari: () => void;
  onRequestSaveToDrive: () => void;
}

type SourceFilter = 'all' | 'quran' | 'bukhari';

export function BookmarksView({
  bookmarks,
  bukhariBookmarks,
  script,
  hasUnsavedChanges,
  onOpenVerse,
  onRemoveBookmark,
  onOpenHadith,
  onRemoveBukhariBookmark,
  onBrowseSurahs,
  onBrowseBukhari,
  onRequestSaveToDrive,
}: BookmarksViewProps) {
  const [query, setQuery] = useState('');
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all');

  const totalCount = bookmarks.length + bukhariBookmarks.length;

  const combined = useMemo(() => {
    const q = query.trim().toLowerCase();
    type Entry =
      | { kind: 'quran'; createdAt: string; item: BookmarkItem }
      | { kind: 'bukhari'; createdAt: string; item: BukhariBookmark };

    const entries: Entry[] = [
      ...(sourceFilter !== 'bukhari'
        ? bookmarks.map((item) => ({ kind: 'quran' as const, createdAt: item.createdAt, item }))
        : []),
      ...(sourceFilter !== 'quran'
        ? bukhariBookmarks.map((item) => ({
            kind: 'bukhari' as const,
            createdAt: item.createdAt,
            item,
          }))
        : []),
    ];

    entries.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    if (!q) return entries;
    return entries.filter((entry) => {
      if (entry.kind === 'quran') {
        return (
          entry.item.verseKey.includes(q) ||
          entry.item.surahName.toLowerCase().includes(q) ||
          entry.item.translationSnippet.toLowerCase().includes(q)
        );
      }
      return (
        String(entry.item.hadithNumber).includes(q) ||
        entry.item.sectionTitle.toLowerCase().includes(q) ||
        entry.item.textSnippet.toLowerCase().includes(q)
      );
    });
  }, [bookmarks, bukhariBookmarks, query, sourceFilter]);

  return (
    <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:py-12">
      <header className="flex flex-col gap-4 border-b border-[#D9D0C1] pb-5 sm:flex-row sm:items-end sm:justify-between dark:border-[#2F2B25]">
        <div>
          <h1 className="font-display text-4xl font-semibold text-[#1C1917] dark:text-[#EBE6DC]">
            Bookmarks
          </h1>
          <p className="mt-1 text-sm text-[#676158] dark:text-[#988F82]">
            {totalCount} saved {totalCount === 1 ? 'item' : 'items'} · Stored in your Google Drive
            folder
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {totalCount > 0 && (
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

      {bookmarks.length > 0 && bukhariBookmarks.length > 0 && (
        <div className="mt-5 inline-flex items-center rounded-md bg-[#EBE6DF] p-1 dark:bg-[#24211D]">
          {(
            [
              { id: 'all', label: `All (${totalCount})` },
              { id: 'quran', label: `Quran (${bookmarks.length})` },
              { id: 'bukhari', label: `Bukhari (${bukhariBookmarks.length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSourceFilter(tab.id)}
              className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                sourceFilter === tab.id
                  ? 'bg-[#FBF9F5] text-[#1C1917] shadow-xs dark:bg-[#1B1916] dark:text-[#EBE6DC]'
                  : 'text-[#676158] hover:text-[#1C1917] dark:text-[#988F82] dark:hover:text-[#EBE6DC]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}

      {totalCount === 0 ? (
        <div className="mt-12 rounded-lg border border-[#D9D0C1] bg-[#FBF9F5] px-6 py-14 text-center dark:border-[#2F2B25] dark:bg-[#1B1916]">
          <Bookmark className="mx-auto h-8 w-8 text-[#8A6232]/70 dark:text-[#C49A62]/70" />
          <h2 className="mt-4 font-display text-2xl font-semibold text-[#1C1917] dark:text-[#EBE6DC]">
            No bookmarks yet
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[#676158] dark:text-[#988F82]">
            While reading any Surah or book of Sahih al-Bukhari, click Bookmark to keep it here for
            quick return and study.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onBrowseSurahs}
              className="inline-flex items-center gap-2 rounded-md bg-[#14532D] px-4 py-2 text-sm font-medium text-white hover:bg-[#0F3F22] dark:bg-[#3A7D5C] dark:hover:bg-[#4D9A73]"
            >
              <span>Browse Surahs</span>
              <ArrowRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onBrowseBukhari}
              className="inline-flex items-center gap-2 rounded-md border border-[#D9D0C1] bg-[#F7F4EE] px-4 py-2 text-sm font-medium text-[#1C1917] hover:border-[#14532D]/50 dark:border-[#2F2B25] dark:bg-[#141311] dark:text-[#EBE6DC]"
            >
              <span>Browse Bukhari</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      ) : combined.length === 0 ? (
        <div className="mt-10 py-10 text-center text-sm text-[#676158] dark:text-[#988F82]">
          No bookmarks match &ldquo;{query}&rdquo;.
        </div>
      ) : (
        <div className="mt-6 divide-y divide-[#D9D0C1] rounded-lg border border-[#D9D0C1] bg-[#FBF9F5] dark:divide-[#2F2B25] dark:border-[#2F2B25] dark:bg-[#1B1916]">
          {combined.map((entry) => {
            if (entry.kind === 'quran') {
              const item = entry.item;
              return (
                <article key={`q-${item.verseKey}`} className="p-6">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#676158] dark:text-[#988F82]">
                    <div className="flex items-center gap-2 tabular-nums">
                      <span className="font-semibold text-[#1C1917] dark:text-[#EBE6DC]">
                        {item.surahName} {item.verseKey}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>Quran</span>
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
              );
            }

            const hItem = entry.item;
            return (
              <article key={`b-${hItem.hadithNumber}`} className="p-6">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#676158] dark:text-[#988F82]">
                  <div className="flex flex-wrap items-center gap-2 tabular-nums">
                    <span className="font-semibold text-[#1C1917] dark:text-[#EBE6DC]">
                      Sahih al-Bukhari #{hItem.hadithNumber}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{hItem.sectionTitle}</span>
                    <span aria-hidden="true">·</span>
                    <span>Saved {formatRelativeDate(hItem.createdAt)}</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenHadith(hItem.sectionNumber, hItem.hadithNumber)}
                      className="inline-flex items-center gap-1 font-medium text-[#14532D] hover:underline dark:text-[#4D9A73]"
                    >
                      <span>Open hadith</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveBukhariBookmark(hItem.hadithNumber)}
                      aria-label={`Remove bookmark for Hadith ${hItem.hadithNumber}`}
                      className="rounded p-1.5 text-[#676158] transition-colors hover:bg-red-50 hover:text-red-700 dark:text-[#988F82] dark:hover:bg-red-950/30 dark:hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {hItem.arabicTextSnippet && (
                  <p
                    lang="ar"
                    dir="rtl"
                    className={`mt-4 text-right ${
                      script === 'indopak'
                        ? 'font-indopak text-xl leading-[2.3]'
                        : 'font-uthmani text-xl leading-[2.2]'
                    } text-[#1C1917] dark:text-[#EBE6DC]`}
                  >
                    {script === 'indopak'
                      ? hItem.arabicTextSnippet.replace(/\u0652/g, '\u06E1')
                      : hItem.arabicTextSnippet}
                  </p>
                )}

                <p className="mt-3 max-w-[65ch] font-prose text-[15px] leading-relaxed text-[#44403C] dark:text-[#C8C0B4]">
                  {hItem.textSnippet}
                </p>
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}
