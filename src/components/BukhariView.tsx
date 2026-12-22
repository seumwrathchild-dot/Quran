import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Cloud,
  Minus,
  NotebookPen,
  Plus,
  RefreshCw,
  Save,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  BukhariHadith,
  BukhariLastRead,
  BukhariNote,
  BukhariSection,
  ScriptStyle,
} from '../types';
import {
  fetchBukhariSectionHadiths,
  findBukhariSectionForHadith,
} from '../services/bukhariApi';
import { formatRelativeDate } from '../utils/arabic';

interface BukhariViewProps {
  sections: BukhariSection[];
  isLoadingSections: boolean;
  sectionsError: string | null;
  onRetrySections: () => void;
  activeSectionNumber: number | null;
  onSelectSection: (sectionNumber: number | null, targetHadith?: number | null) => void;
  scrollTargetHadith: number | null;
  onClearScrollTarget: () => void;
  lastRead: BukhariLastRead | null;
  bookmarkedNumbers: Set<number>;
  notesByNumber: Map<number, BukhariNote>;
  script: ScriptStyle;
  fontSize: number;
  onChangeFontSize: (next: number) => void;
  hasUnsavedChanges: boolean;
  onMarkHadithCircle: (hadith: BukhariHadith, section: BukhariSection) => void;
  onToggleBookmark: (hadith: BukhariHadith, section: BukhariSection) => void;
  onSaveNote: (hadith: BukhariHadith, section: BukhariSection, body: string) => void;
  onDeleteNote: (hadithNumber: number) => void;
  onRequestSaveToDrive: () => void;
}

type HadithDisplayMode = 'both' | 'english' | 'arabic';

const FONT_SIZE_CLASSES: Record<number, { english: string; arabic: string }> = {
  1: { english: 'text-[14.5px] leading-[1.72]', arabic: 'text-[1.25rem] leading-[2.25]' },
  2: { english: 'text-[16px] leading-[1.78]', arabic: 'text-[1.45rem] leading-[2.3]' },
  3: { english: 'text-[18px] leading-[1.8]', arabic: 'text-[1.7rem] leading-[2.35]' },
  4: { english: 'text-[20px] leading-[1.82]', arabic: 'text-[1.95rem] leading-[2.4]' },
};

const QUICK_BOOKS = [
  { id: 1, label: 'Revelation' },
  { id: 2, label: 'Belief' },
  { id: 8, label: 'Prayers' },
  { id: 30, label: 'Fasting' },
  { id: 78, label: 'Good Manners' },
];

const MAX_NOTE_LENGTH = 4000;

export function BukhariView({
  sections,
  isLoadingSections,
  sectionsError,
  onRetrySections,
  activeSectionNumber,
  onSelectSection,
  scrollTargetHadith,
  onClearScrollTarget,
  lastRead,
  bookmarkedNumbers,
  notesByNumber,
  script,
  fontSize,
  onChangeFontSize,
  hasUnsavedChanges,
  onMarkHadithCircle,
  onToggleBookmark,
  onSaveNote,
  onDeleteNote,
  onRequestSaveToDrive,
}: BukhariViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [hadithSearchInput, setHadithSearchInput] = useState('');
  const [readerFilter, setReaderFilter] = useState('');
  const [displayMode, setDisplayMode] = useState<HadithDisplayMode>('both');

  const [hadiths, setHadiths] = useState<BukhariHadith[]>([]);
  const [isLoadingHadiths, setIsLoadingHadiths] = useState(false);
  const [hadithsError, setHadithsError] = useState<string | null>(null);
  const [retryToken, setRetryToken] = useState(0);

  const [editingNoteFor, setEditingNoteFor] = useState<number | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const hadithElementsRef = useRef<Map<number, HTMLElement>>(new Map());

  const activeSection = useMemo(
    () =>
      activeSectionNumber
        ? sections.find((s) => s.sectionNumber === activeSectionNumber)
        : undefined,
    [sections, activeSectionNumber]
  );

  // Load selected Bukhari section on demand from jsDelivr CDN
  useEffect(() => {
    if (!activeSectionNumber) return;
    let cancelled = false;
    setIsLoadingHadiths(true);
    setHadithsError(null);
    setReaderFilter('');
    setEditingNoteFor(null);

    fetchBukhariSectionHadiths(activeSectionNumber)
      .then((list) => {
        if (!cancelled) {
          setHadiths(list);
          setIsLoadingHadiths(false);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setHadiths([]);
          setHadithsError(
            err instanceof Error
              ? err.message
              : `Unable to load Book ${activeSectionNumber} of Sahih al-Bukhari.`
          );
          setIsLoadingHadiths(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [activeSectionNumber, retryToken]);

  // Smooth jump to requested hadith once book finishes loading
  useEffect(() => {
    if (!scrollTargetHadith || isLoadingHadiths || hadiths.length === 0) return;
    const raf = requestAnimationFrame(() => {
      const el = hadithElementsRef.current.get(scrollTargetHadith);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      onClearScrollTarget();
    });
    return () => cancelAnimationFrame(raf);
  }, [scrollTargetHadith, isLoadingHadiths, hadiths, onClearScrollTarget]);

  const parsedDirectoryHadithNumber = useMemo(() => {
    const trimmed = searchQuery.trim();
    if (!/^\d+$/.test(trimmed)) return null;
    const n = Number(trimmed);
    if (n < 1 || n > 7563) return null;
    return n;
  }, [searchQuery]);

  const matchedHadithSection = useMemo(
    () =>
      parsedDirectoryHadithNumber
        ? findBukhariSectionForHadith(sections, parsedDirectoryHadithNumber)
        : undefined,
    [sections, parsedDirectoryHadithNumber]
  );

  const filteredSections = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return sections;
    return sections.filter(
      (s) =>
        String(s.sectionNumber) === q ||
        s.title.toLowerCase().includes(q) ||
        (parsedDirectoryHadithNumber !== null &&
          parsedDirectoryHadithNumber >= s.firstHadith &&
          parsedDirectoryHadithNumber <= s.lastHadith)
    );
  }, [sections, searchQuery, parsedDirectoryHadithNumber]);

  const filteredHadiths = useMemo(() => {
    const raw = readerFilter.trim();
    const q = raw.toLowerCase();
    if (!q) return hadiths;
    return hadiths.filter(
      (h) =>
        String(h.hadithNumber) === q ||
        String(h.bookHadithNumber) === q ||
        h.text.toLowerCase().includes(q) ||
        (h.arabicText ? h.arabicText.includes(raw) : false)
    );
  }, [hadiths, readerFilter]);

  const handleJumpToHadith = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(hadithSearchInput.trim());
    if (!Number.isFinite(num) || num < 1) return;
    const targetSection = findBukhariSectionForHadith(sections, num);
    if (!targetSection) return;
    setHadithSearchInput('');
    onSelectSection(targetSection.sectionNumber, num);
  };

  const sizeScale = FONT_SIZE_CLASSES[fontSize] ?? FONT_SIZE_CLASSES[2];

  // VIEW 1: BOOK INDEX (all 97 Books of Sahih al-Bukhari)
  if (!activeSectionNumber) {
    return (
      <main className="mx-auto max-w-[1200px] px-4 py-8 sm:px-6 lg:py-12">
        {/* Editorial Hero / Continue Reading */}
        <section className="rounded-lg border border-[#D9D0C1] bg-[#FBF9F5] p-6 sm:p-8 dark:border-[#2F2B25] dark:bg-[#1B1916]">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-2xl">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#676158] dark:text-[#988F82]">
                <span>{lastRead ? 'Last Read Hadith' : 'Sahih al-Bukhari'}</span>
                <span aria-hidden="true">·</span>
                <span>Arabic &amp; English (Muhsin Khan)</span>
                <span aria-hidden="true">·</span>
                <span>Loaded on demand</span>
              </div>

              {lastRead ? (
                <>
                  <h1 className="mt-3 font-display text-3xl font-semibold text-[#1C1917] sm:text-4xl dark:text-[#EBE6DC]">
                    Hadith {lastRead.hadithNumber} · {lastRead.sectionTitle}
                  </h1>
                  {lastRead.textSnippet && (
                    <p className="mt-3 line-clamp-2 max-w-[65ch] font-prose text-[15px] leading-relaxed text-[#44403C] dark:text-[#C8C0B4]">
                      {lastRead.textSnippet}
                    </p>
                  )}
                  <p className="mt-2 text-xs text-[#676158] dark:text-[#988F82]">
                    Book {lastRead.sectionNumber} · Hadith #{lastRead.hadithNumber}
                    {lastRead.updatedAt ? ` · Tracked ${formatRelativeDate(lastRead.updatedAt)}` : ''}
                  </p>
                </>
              ) : (
                <>
                  <h1 className="mt-3 font-display text-3xl font-semibold text-[#1C1917] sm:text-4xl text-balance dark:text-[#EBE6DC]">
                    Sahih al-Bukhari (Bukhari Sharif)
                  </h1>
                  <p className="mt-2.5 text-[15px] leading-relaxed text-[#44403C] dark:text-[#C8C0B4]">
                    Browse all 97 books with original Arabic and English translation side by side.
                    Only the single book you open is fetched at a time, and your reading position,
                    bookmarks, and notes sync to your Google Drive folder.
                  </p>
                </>
              )}
            </div>

            <div className="flex flex-col items-stretch gap-2.5 sm:flex-row lg:flex-col lg:items-end shrink-0">
              <button
                type="button"
                onClick={() =>
                  lastRead
                    ? onSelectSection(lastRead.sectionNumber, lastRead.hadithNumber)
                    : onSelectSection(1, 1)
                }
                className="inline-flex items-center justify-center gap-2 rounded-md bg-[#14532D] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#0F3F22] whitespace-nowrap shrink-0 dark:bg-[#3A7D5C] dark:hover:bg-[#4D9A73]"
              >
                <BookOpen className="h-4 w-4" />
                <span>{lastRead ? 'Continue Reading' : 'Start at Book 1'}</span>
                <ArrowRight className="h-4 w-4" />
              </button>

              {hasUnsavedChanges && (
                <button
                  type="button"
                  onClick={onRequestSaveToDrive}
                  className="inline-flex items-center justify-center gap-2 rounded-md border border-[#14532D]/35 bg-transparent px-4 py-2 text-xs font-medium text-[#14532D] transition-colors hover:bg-[#14532D]/8 whitespace-nowrap shrink-0 dark:border-[#4D9A73]/40 dark:text-[#4D9A73] dark:hover:bg-[#4D9A73]/10"
                >
                  <Cloud className="h-3.5 w-3.5" />
                  <span>Save updates to Drive</span>
                </button>
              )}
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-[#D9D0C1]/70 pt-4 text-sm dark:border-[#2F2B25]">
            <span className="text-xs text-[#676158] dark:text-[#988F82]">Quick open</span>
            {QUICK_BOOKS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectSection(item.id, null)}
                className="text-sm font-medium text-[#44403C] underline-offset-4 transition-colors hover:text-[#14532D] hover:underline whitespace-nowrap shrink-0 dark:text-[#C8C0B4] dark:hover:text-[#4D9A73]"
              >
                {item.id}. {item.label}
              </button>
            ))}
          </div>
        </section>

        {/* Book Index */}
        <section className="mt-10">
          <div className="flex flex-col gap-4 border-b border-[#D9D0C1] pb-5 md:flex-row md:items-end md:justify-between dark:border-[#2F2B25]">
            <div>
              <h2 className="font-display text-3xl font-semibold text-[#1C1917] dark:text-[#EBE6DC]">
                Book Index
              </h2>
              <p className="mt-1 text-sm text-[#676158] dark:text-[#988F82]">
                {sections.length || 97} books · Hadiths 1–7,563 · Arabic &amp; English
              </p>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#676158] dark:text-[#988F82]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search book or hadith #…"
                aria-label="Search Sahih al-Bukhari books or enter a hadith number"
                className="w-full rounded-md border border-[#D9D0C1] bg-[#FBF9F5] py-2 pl-9 pr-3 text-sm text-[#1C1917] placeholder:text-[#676158]/70 focus:border-[#14532D] focus:outline-none sm:w-72 dark:border-[#2F2B25] dark:bg-[#1B1916] dark:text-[#EBE6DC] dark:placeholder:text-[#988F82]/70 dark:focus:border-[#4D9A73]"
              />
            </div>
          </div>

          {parsedDirectoryHadithNumber !== null && matchedHadithSection && (
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#14532D]/35 bg-[#14532D]/[0.05] px-4 py-3 text-sm dark:border-[#4D9A73]/40 dark:bg-[#4D9A73]/[0.1]">
              <span className="text-[#1C1917] dark:text-[#EBE6DC]">
                Hadith <strong className="tabular-nums">#{parsedDirectoryHadithNumber}</strong> is in{' '}
                <strong>
                  Book {matchedHadithSection.sectionNumber}: {matchedHadithSection.title}
                </strong>
              </span>
              <button
                type="button"
                onClick={() =>
                  onSelectSection(matchedHadithSection.sectionNumber, parsedDirectoryHadithNumber)
                }
                className="inline-flex items-center gap-1.5 rounded-md bg-[#14532D] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#0F3F22] whitespace-nowrap shrink-0 dark:bg-[#3A7D5C] dark:hover:bg-[#4D9A73]"
              >
                <span>Open Hadith #{parsedDirectoryHadithNumber}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {sectionsError ? (
            <div className="mt-8 rounded-lg border border-red-300 bg-red-50/70 p-6 text-center dark:border-red-900/60 dark:bg-red-950/30">
              <p className="text-sm text-red-800 dark:text-red-200">{sectionsError}</p>
              <button
                type="button"
                onClick={onRetrySections}
                className="mt-4 inline-flex items-center gap-2 rounded-md bg-[#14532D] px-4 py-2 text-xs font-medium text-white hover:bg-[#0F3F22]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Retry loading books</span>
              </button>
            </div>
          ) : isLoadingSections ? (
            <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 12 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-24 animate-pulse rounded-md border border-[#D9D0C1]/60 bg-[#FBF9F5] dark:border-[#2F2B25] dark:bg-[#1B1916]"
                />
              ))}
            </div>
          ) : filteredSections.length === 0 ? (
            <div className="mt-10 py-12 text-center">
              <p className="font-display text-2xl text-[#1C1917] dark:text-[#EBE6DC]">
                No matching books
              </p>
              <p className="mt-1 text-sm text-[#676158] dark:text-[#988F82]">
                Try searching by topic (e.g., Prayer, Fasting, Patience) or a hadith number (1–7563).
              </p>
            </div>
          ) : (
            <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {filteredSections.map((sec) => {
                const isLastReadBook = lastRead?.sectionNumber === sec.sectionNumber;
                return (
                  <button
                    key={sec.sectionNumber}
                    type="button"
                    onClick={() =>
                      onSelectSection(
                        sec.sectionNumber,
                        isLastReadBook ? lastRead.hadithNumber : null
                      )
                    }
                    className={`group flex items-start gap-3.5 rounded-md border px-4 py-3.5 text-left transition-colors ${
                      isLastReadBook
                        ? 'border-[#14532D]/60 bg-[#14532D]/[0.04] dark:border-[#4D9A73]/60 dark:bg-[#4D9A73]/[0.07]'
                        : 'border-[#D9D0C1] bg-[#FBF9F5] hover:border-[#14532D]/45 dark:border-[#2F2B25] dark:bg-[#1B1916] dark:hover:border-[#4D9A73]/45'
                    }`}
                  >
                    <span className="mt-0.5 w-8 shrink-0 font-prose text-sm font-medium tabular-nums text-[#8A6232] dark:text-[#C49A62]">
                      {String(sec.sectionNumber).padStart(2, '0')}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-display text-xl font-semibold leading-snug text-[#1C1917] transition-colors group-hover:text-[#14532D] dark:text-[#EBE6DC] dark:group-hover:text-[#4D9A73]">
                        {sec.title}
                      </p>
                      <p className="mt-1 text-xs tabular-nums text-[#676158] dark:text-[#988F82]">
                        {sec.firstHadith > 0
                          ? `Hadiths ${sec.firstHadith}–${sec.lastHadith} · ${sec.hadithCount} narrations`
                          : 'View narrations'}
                        {isLastReadBook ? ` · Last read #${lastRead.hadithNumber}` : ''}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </main>
    );
  }

  // VIEW 2: BOOK READER
  const maxSection = sections.length || 97;

  return (
    <div className="min-h-[calc(100vh-57px)]">
      {/* Reader Toolbar */}
      <div className="border-b border-[#D9D0C1] bg-[#F7F4EE]/95 px-4 py-3 sm:px-6 dark:border-[#2F2B25] dark:bg-[#141311]/95">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onSelectSection(null, null)}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#D9D0C1] bg-[#FBF9F5] px-2.5 py-1.5 text-xs font-medium text-[#44403C] transition-colors hover:border-[#14532D]/50 whitespace-nowrap shrink-0 dark:border-[#2F2B25] dark:bg-[#1B1916] dark:text-[#C8C0B4]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>All Books</span>
            </button>

            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={activeSectionNumber <= 1}
                onClick={() => onSelectSection(activeSectionNumber - 1, null)}
                aria-label="Previous Book"
                className="rounded-md border border-[#D9D0C1] bg-[#FBF9F5] p-1.5 text-[#44403C] transition-colors hover:border-[#14532D]/50 disabled:opacity-40 dark:border-[#2F2B25] dark:bg-[#1B1916] dark:text-[#C8C0B4]"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>

              <select
                aria-label="Select Bukhari Book"
                value={activeSectionNumber}
                onChange={(e) => onSelectSection(Number(e.target.value), null)}
                className="max-w-[230px] truncate rounded-md border border-[#D9D0C1] bg-[#FBF9F5] px-2.5 py-1.5 text-xs font-medium text-[#1C1917] focus:border-[#14532D] focus:outline-none sm:max-w-[280px] sm:text-sm dark:border-[#2F2B25] dark:bg-[#1B1916] dark:text-[#EBE6DC] dark:focus:border-[#4D9A73]"
              >
                {sections.map((s) => (
                  <option key={s.sectionNumber} value={s.sectionNumber}>
                    {s.sectionNumber}. {s.title}
                  </option>
                ))}
              </select>

              <button
                type="button"
                disabled={activeSectionNumber >= maxSection}
                onClick={() => onSelectSection(activeSectionNumber + 1, null)}
                aria-label="Next Book"
                className="rounded-md border border-[#D9D0C1] bg-[#FBF9F5] p-1.5 text-[#44403C] transition-colors hover:border-[#14532D]/50 disabled:opacity-40 dark:border-[#2F2B25] dark:bg-[#1B1916] dark:text-[#C8C0B4]"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Language Display Toggle: Both | English | Arabic */}
            <div
              role="group"
              aria-label="Hadith language display"
              className="inline-flex items-center rounded-md bg-[#EBE6DF] p-0.5 dark:bg-[#24211D]"
            >
              {(
                [
                  { id: 'both', label: 'Both' },
                  { id: 'english', label: 'English' },
                  { id: 'arabic', label: 'Arabic' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDisplayMode(opt.id)}
                  className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    displayMode === opt.id
                      ? 'bg-[#FBF9F5] text-[#1C1917] shadow-xs dark:bg-[#1B1916] dark:text-[#EBE6DC]'
                      : 'text-[#676158] hover:text-[#1C1917] dark:text-[#988F82] dark:hover:text-[#EBE6DC]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Jump to Hadith # */}
            <form onSubmit={handleJumpToHadith} className="flex items-center gap-1">
              <input
                type="number"
                min={1}
                max={7563}
                value={hadithSearchInput}
                onChange={(e) => setHadithSearchInput(e.target.value)}
                placeholder="Hadith #"
                aria-label="Jump to hadith number"
                className="w-24 rounded-md border border-[#D9D0C1] bg-[#FBF9F5] px-2.5 py-1.5 text-xs tabular-nums text-[#1C1917] placeholder:text-[#676158]/70 focus:border-[#14532D] focus:outline-none dark:border-[#2F2B25] dark:bg-[#1B1916] dark:text-[#EBE6DC] dark:focus:border-[#4D9A73]"
              />
              <button
                type="submit"
                className="rounded-md border border-[#D9D0C1] bg-[#FBF9F5] px-2.5 py-1.5 text-xs font-medium text-[#44403C] transition-colors hover:border-[#14532D]/50 whitespace-nowrap shrink-0 dark:border-[#2F2B25] dark:bg-[#1B1916] dark:text-[#C8C0B4]"
              >
                Go
              </button>
            </form>

            {/* Font size stepper */}
            <div className="inline-flex items-center rounded-md border border-[#D9D0C1] bg-[#FBF9F5] dark:border-[#2F2B25] dark:bg-[#1B1916]">
              <button
                type="button"
                disabled={fontSize <= 1}
                onClick={() => onChangeFontSize(Math.max(1, fontSize - 1))}
                aria-label="Decrease text size"
                className="p-1.5 text-[#44403C] hover:bg-[#EBE6DF] disabled:opacity-35 dark:text-[#C8C0B4] dark:hover:bg-[#24211D]"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <span className="px-2 text-xs tabular-nums text-[#676158] dark:text-[#988F82]">
                A
              </span>
              <button
                type="button"
                disabled={fontSize >= 4}
                onClick={() => onChangeFontSize(Math.min(4, fontSize + 1))}
                aria-label="Increase text size"
                className="p-1.5 text-[#44403C] hover:bg-[#EBE6DF] disabled:opacity-35 dark:text-[#C8C0B4] dark:hover:bg-[#24211D]"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Main Reading Column */}
      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:py-10">
        {activeSection && (
          <header className="mb-7 rounded-md border border-[#8A6232]/35 bg-[#FBF9F5] p-1.5 dark:border-[#C49A62]/30 dark:bg-[#1B1916]">
            <div className="rounded-[4px] border border-[#8A6232]/20 px-5 py-6 text-center dark:border-[#C49A62]/20">
              <p className="text-xs uppercase tracking-[0.14em] text-[#8A6232] dark:text-[#C49A62]">
                Sahih al-Bukhari · Book {activeSection.sectionNumber}
              </p>
              <h1 className="mt-2 font-display text-3xl font-semibold text-[#1C1917] sm:text-4xl text-balance dark:text-[#EBE6DC]">
                {activeSection.title}
              </h1>
              <p className="mt-1.5 text-xs tabular-nums text-[#676158] dark:text-[#988F82]">
                {activeSection.firstHadith > 0
                  ? `Hadiths ${activeSection.firstHadith}–${activeSection.lastHadith} · ${activeSection.hadithCount} narrations · `
                  : ''}
                Arabic &amp; English (Muhsin Khan)
              </p>
            </div>
          </header>
        )}

        {/* Filter & Tracking Strip */}
        {!isLoadingHadiths && !hadithsError && activeSection && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#D9D0C1] bg-[#FBF9F5] px-4 py-2.5 text-xs dark:border-[#2F2B25] dark:bg-[#1B1916]">
            <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#676158] dark:text-[#988F82]" />
              <input
                type="search"
                value={readerFilter}
                onChange={(e) => setReaderFilter(e.target.value)}
                placeholder="Filter text or hadith # in this book…"
                aria-label="Filter hadiths in this book"
                className="w-full rounded border border-[#D9D0C1] bg-[#F7F4EE] py-1.5 pl-8 pr-2.5 text-xs text-[#1C1917] placeholder:text-[#676158]/70 focus:border-[#14532D] focus:outline-none dark:border-[#2F2B25] dark:bg-[#141311] dark:text-[#EBE6DC] dark:focus:border-[#4D9A73]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {lastRead?.sectionNumber === activeSection.sectionNumber && (
                <span className="inline-flex items-center gap-1.5 text-[#14532D] dark:text-[#4D9A73]">
                  <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-[#14532D] text-white dark:bg-[#4D9A73] dark:text-[#141311]">
                    <Check className="h-2.5 w-2.5" />
                  </span>
                  <span className="font-medium tabular-nums">
                    Tracked at #{lastRead.hadithNumber}
                  </span>
                </span>
              )}

              {hasUnsavedChanges && (
                <button
                  type="button"
                  onClick={onRequestSaveToDrive}
                  className="inline-flex items-center gap-1.5 rounded bg-[#14532D] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#0F3F22] whitespace-nowrap shrink-0 dark:bg-[#3A7D5C] dark:hover:bg-[#4D9A73]"
                >
                  <Cloud className="h-3.5 w-3.5" />
                  <span>Save to Drive</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Hadiths List / Loading / Error */}
        {hadithsError ? (
          <div className="rounded-lg border border-red-300 bg-red-50/70 p-8 text-center dark:border-red-900/60 dark:bg-red-950/30">
            <p className="text-sm text-red-900 dark:text-red-200">{hadithsError}</p>
            <button
              type="button"
              onClick={() => setRetryToken((t) => t + 1)}
              className="mt-4 inline-flex items-center gap-2 rounded-md bg-[#14532D] px-4 py-2 text-xs font-medium text-white hover:bg-[#0F3F22]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Retry loading book</span>
            </button>
          </div>
        ) : isLoadingHadiths ? (
          <div className="space-y-7">
            {Array.from({ length: 5 }).map((_, i) => (
              <div
                key={i}
                className="space-y-3 border-b border-[#D9D0C1]/70 pb-7 dark:border-[#2F2B25]"
              >
                <div className="h-4 w-40 animate-pulse rounded bg-[#EBE6DF] dark:bg-[#24211D]" />
                <div className="h-4 w-full animate-pulse rounded bg-[#EBE6DF] dark:bg-[#24211D]" />
                <div className="h-4 w-11/12 animate-pulse rounded bg-[#EBE6DF] dark:bg-[#24211D]" />
                <div className="h-4 w-3/4 animate-pulse rounded bg-[#EBE6DF] dark:bg-[#24211D]" />
              </div>
            ))}
          </div>
        ) : filteredHadiths.length === 0 ? (
          <div className="py-12 text-center text-sm text-[#676158] dark:text-[#988F82]">
            No narrations in this book match &ldquo;{readerFilter}&rdquo;.
          </div>
        ) : (
          <div className="divide-y divide-[#D9D0C1]/80 dark:divide-[#2F2B25]">
            {filteredHadiths.map((hadith) => {
              const isLastRead = lastRead?.hadithNumber === hadith.hadithNumber;
              const isBookmarked = bookmarkedNumbers.has(hadith.hadithNumber);
              const existingNote = notesByNumber.get(hadith.hadithNumber);
              const isEditingNote = editingNoteFor === hadith.hadithNumber;

              return (
                <article
                  key={hadith.hadithNumber}
                  ref={(el) => {
                    if (el) hadithElementsRef.current.set(hadith.hadithNumber, el);
                    else hadithElementsRef.current.delete(hadith.hadithNumber);
                  }}
                  className={`py-7 transition-colors ${
                    isLastRead
                      ? '-mx-4 rounded-md bg-[#14532D]/[0.04] px-4 dark:bg-[#4D9A73]/[0.07]'
                      : ''
                  }`}
                >
                  {/* Hadith Header + Actions */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2.5 text-xs text-[#676158] dark:text-[#988F82]">
                      {activeSection && (
                        <button
                          type="button"
                          onClick={() => onMarkHadithCircle(hadith, activeSection)}
                          aria-label={`Track reading position at Hadith ${hadith.hadithNumber}`}
                          aria-pressed={isLastRead}
                          title={
                            isLastRead
                              ? `Current saved position (Hadith #${hadith.hadithNumber})`
                              : `Click to save reading position at Hadith #${hadith.hadithNumber}`
                          }
                          className={`inline-flex h-8 min-w-8 cursor-pointer items-center justify-center rounded-full border px-2 font-prose text-xs font-semibold tabular-nums transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#14532D] ${
                            isLastRead
                              ? 'border-[#14532D] bg-[#14532D] text-white ring-2 ring-[#14532D]/25 dark:border-[#4D9A73] dark:bg-[#4D9A73] dark:text-[#141311]'
                              : 'border-[#8A6232]/55 text-[#8A6232] hover:border-[#14532D] hover:bg-[#14532D]/10 hover:text-[#14532D] dark:border-[#C49A62]/50 dark:text-[#C49A62] dark:hover:border-[#4D9A73] dark:hover:text-[#4D9A73]'
                          }`}
                        >
                          {hadith.hadithNumber}
                        </button>
                      )}
                      <span className="font-semibold text-[#1C1917] dark:text-[#EBE6DC]">
                        Sahih al-Bukhari {hadith.hadithNumber}
                      </span>
                      {hadith.bookHadithNumber > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">
                            Book {hadith.bookNumber}, Hadith {hadith.bookHadithNumber}
                          </span>
                        </>
                      )}
                      {isLastRead && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-[#14532D] dark:text-[#4D9A73]">
                            Tracked here
                          </span>
                        </>
                      )}
                    </div>

                    {activeSection && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            if (isEditingNote) {
                              setEditingNoteFor(null);
                            } else {
                              setEditingNoteFor(hadith.hadithNumber);
                              setNoteDraft(existingNote?.body ?? '');
                            }
                          }}
                          className={`inline-flex items-center gap-1.5 rounded px-2 py-1 text-xs transition-colors whitespace-nowrap shrink-0 ${
                            existingNote
                              ? 'text-[#14532D] hover:bg-[#EBE6DF] dark:text-[#4D9A73] dark:hover:bg-[#24211D]'
                              : 'text-[#44403C] hover:bg-[#EBE6DF] dark:text-[#C8C0B4] dark:hover:bg-[#24211D]'
                          }`}
                        >
                          <NotebookPen className="h-3.5 w-3.5" />
                          <span>{existingNote ? 'Note saved' : 'Reflect'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onToggleBookmark(hadith, activeSection)}
                          aria-label={
                            isBookmarked
                              ? `Remove bookmark for Hadith ${hadith.hadithNumber}`
                              : `Bookmark Hadith ${hadith.hadithNumber}`
                          }
                          className={`inline-flex items-center gap-1 rounded px-2 py-1 text-xs transition-colors whitespace-nowrap shrink-0 ${
                            isBookmarked
                              ? 'text-[#8A6232] hover:bg-[#EBE6DF] dark:text-[#C49A62] dark:hover:bg-[#24211D]'
                              : 'text-[#676158] hover:bg-[#EBE6DF] hover:text-[#1C1917] dark:text-[#988F82] dark:hover:bg-[#24211D]'
                          }`}
                        >
                          <Bookmark
                            className={`h-3.5 w-3.5 ${isBookmarked ? 'fill-current' : ''}`}
                          />
                          <span>{isBookmarked ? 'Bookmarked' : 'Bookmark'}</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Arabic Hadith Text */}
                  {(displayMode === 'both' || displayMode === 'arabic') && hadith.arabicText && (
                    <p
                      lang="ar"
                      dir="rtl"
                      className={`mt-5 text-right ${
                        script === 'indopak' ? 'font-indopak' : 'font-uthmani'
                      } ${sizeScale.arabic} text-[#1C1917] dark:text-[#EBE6DC]`}
                    >
                      {script === 'indopak'
                        ? hadith.arabicText.replace(/\u0652/g, '\u06E1')
                        : hadith.arabicText}
                    </p>
                  )}

                  {/* English Hadith Translation */}
                  {(displayMode === 'both' || displayMode === 'english') && (
                    <p
                      className={`mt-4 max-w-[68ch] whitespace-pre-line font-prose ${sizeScale.english} text-[#2E2A26] dark:text-[#D5CEC3]`}
                    >
                      {hadith.text}
                    </p>
                  )}

                  {/* Saved note preview */}
                  {existingNote && !isEditingNote && (
                    <div className="mt-4 max-w-[68ch] border-l-2 border-[#14532D]/50 bg-[#F7F4EE]/80 px-4 py-2.5 text-sm leading-relaxed text-[#44403C] dark:border-[#4D9A73]/50 dark:bg-[#141311]/70 dark:text-[#C8C0B4]">
                      <p className="text-[11px] font-medium text-[#14532D] dark:text-[#4D9A73]">
                        Personal note · Updated {formatRelativeDate(existingNote.updatedAt)}
                      </p>
                      <p className="mt-1 whitespace-pre-wrap font-prose">{existingNote.body}</p>
                    </div>
                  )}

                  {/* Inline Reflection Note Editor */}
                  {isEditingNote && activeSection && (
                    <div className="mt-4 max-w-[68ch] space-y-2.5 rounded-md border border-[#D9D0C1] bg-[#FBF9F5] p-4 dark:border-[#2F2B25] dark:bg-[#1B1916]">
                      <div className="flex items-center justify-between text-xs text-[#676158] dark:text-[#988F82]">
                        <span>Personal reflection for Hadith #{hadith.hadithNumber}</span>
                        <span className="tabular-nums">
                          {noteDraft.length} / {MAX_NOTE_LENGTH}
                        </span>
                      </div>
                      <textarea
                        value={noteDraft}
                        onChange={(e) => setNoteDraft(e.target.value.slice(0, MAX_NOTE_LENGTH))}
                        rows={4}
                        placeholder="Write your reflection, lesson, or reminder from this hadith…"
                        className="w-full resize-none rounded border border-[#D9D0C1] bg-[#F7F4EE] p-3 font-prose text-[15px] leading-relaxed text-[#1C1917] placeholder:text-[#676158]/70 focus:border-[#14532D] focus:outline-none dark:border-[#2F2B25] dark:bg-[#141311] dark:text-[#EBE6DC] dark:focus:border-[#4D9A73]"
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        {existingNote ? (
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteNote(hadith.hadithNumber);
                              setEditingNoteFor(null);
                            }}
                            className="inline-flex items-center gap-1 rounded px-2.5 py-1.5 text-xs text-red-700 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/30"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Delete</span>
                          </button>
                        ) : (
                          <span />
                        )}
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingNoteFor(null)}
                            className="inline-flex items-center gap-1 rounded border border-[#D9D0C1] px-3 py-1.5 text-xs text-[#44403C] hover:bg-[#EBE6DF] dark:border-[#2F2B25] dark:text-[#C8C0B4] dark:hover:bg-[#24211D]"
                          >
                            <X className="h-3.5 w-3.5" />
                            <span>Cancel</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const trimmed = noteDraft.trim();
                              if (trimmed) {
                                onSaveNote(hadith, activeSection, trimmed);
                              } else if (existingNote) {
                                onDeleteNote(hadith.hadithNumber);
                              }
                              setEditingNoteFor(null);
                            }}
                            className="inline-flex items-center gap-1 rounded bg-[#14532D] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#0F3F22] dark:bg-[#3A7D5C] dark:hover:bg-[#4D9A73]"
                          >
                            <Save className="h-3.5 w-3.5" />
                            <span>Save Note</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}

        {/* Footer Book Navigation */}
        {!isLoadingHadiths && !hadithsError && activeSection && (
          <div className="mt-10 flex items-center justify-between gap-4 border-t border-[#D9D0C1] pt-6 dark:border-[#2F2B25]">
            {activeSection.sectionNumber > 1 ? (
              <button
                type="button"
                onClick={() => {
                  onSelectSection(activeSection.sectionNumber - 1, null);
                  window.scrollTo({ top: 0, behavior: 'auto' });
                }}
                className="inline-flex items-center gap-2 rounded-md border border-[#D9D0C1] bg-[#FBF9F5] px-4 py-2 text-sm font-medium text-[#1C1917] transition-colors hover:border-[#14532D]/50 dark:border-[#2F2B25] dark:bg-[#1B1916] dark:text-[#EBE6DC]"
              >
                <ChevronLeft className="h-4 w-4" />
                <span>Previous Book</span>
              </button>
            ) : (
              <span />
            )}

            {activeSection.sectionNumber < maxSection && (
              <button
                type="button"
                onClick={() => {
                  onSelectSection(activeSection.sectionNumber + 1, null);
                  window.scrollTo({ top: 0, behavior: 'auto' });
                }}
                className="inline-flex items-center gap-2 rounded-md bg-[#14532D] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#0F3F22] dark:bg-[#3A7D5C] dark:hover:bg-[#4D9A73]"
              >
                <span>Next Book</span>
                <ChevronRight className="h-4 w-4" />
              </button>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
