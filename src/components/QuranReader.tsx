import { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  BookOpenText,
  Check,
  ChevronLeft,
  ChevronRight,
  Cloud,
  Layers,
  MapPin,
  Minus,
  Moon,
  NotebookPen,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Sun,
} from 'lucide-react';
import {
  Chapter,
  LastReadLocation,
  ReadingPreferences,
  ReadingSessionRange,
  Verse,
} from '../types';
import { toArabicIndic } from '../utils/arabic';

interface QuranReaderProps {
  chapters: Chapter[];
  currentChapter: Chapter | undefined;
  verses: Verse[];
  isLoadingVerses: boolean;
  versesError: string | null;
  onRetryVerses: () => void;
  selectedVerseKey: string | null;
  lastRead: LastReadLocation | null;
  readingSession: ReadingSessionRange;
  bookmarkedKeys: Set<string>;
  notedKeys: Set<string>;
  preferences: ReadingPreferences;
  hasUnsavedChanges: boolean;
  scrollTargetAyah: number | null;
  onClearScrollTarget: () => void;
  onChangeSurah: (surahNumber: number, ayahNumber?: number) => void;
  onSelectVerseForStudy: (verse: Verse, tab?: 'tafsir' | 'note') => void;
  onMarkVerseCircle: (verse: Verse) => void;
  onPinLastRead: (verse: Verse) => void;
  onToggleBookmark: (verse: Verse) => void;
  onOpenSessionTafsir: () => void;
  onUpdatePreferences: (patch: Partial<ReadingPreferences>) => void;
  onRequestSaveToDrive: () => void;
}

const ARABIC_SIZE_CLASSES: Record<number, { study: string; mushaf: string; lineHeightRem: string }> = {
  1: { study: 'text-2xl leading-[2.45]', mushaf: 'text-[1.45rem] leading-[3.8rem]', lineHeightRem: '3.8rem' },
  2: { study: 'text-[1.75rem] leading-[2.5]', mushaf: 'text-[1.7rem] leading-[4.2rem]', lineHeightRem: '4.2rem' },
  3: { study: 'text-[2.05rem] leading-[2.55]', mushaf: 'text-[1.95rem] leading-[4.65rem]', lineHeightRem: '4.65rem' },
  4: { study: 'text-[2.35rem] leading-[2.6]', mushaf: 'text-[2.25rem] leading-[5.2rem]', lineHeightRem: '5.2rem' },
  5: { study: 'text-[2.7rem] leading-[2.65]', mushaf: 'text-[2.55rem] leading-[5.8rem]', lineHeightRem: '5.8rem' },
};

const TRANSLATION_SIZE_CLASSES: Record<number, string> = {
  1: 'text-[14.5px] leading-[1.7]',
  2: 'text-[16px] leading-[1.75]',
  3: 'text-[18px] leading-[1.75]',
  4: 'text-[20px] leading-[1.8]',
};

const BISMILLAH_INDOPAK = 'بِسۡمِ اللّٰهِ الرَّحۡمٰنِ الرَّحِيۡمِ';
const BISMILLAH_UTHMANI = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ';

export function QuranReader({
  chapters,
  currentChapter,
  verses,
  isLoadingVerses,
  versesError,
  onRetryVerses,
  selectedVerseKey,
  lastRead,
  readingSession,
  bookmarkedKeys,
  notedKeys,
  preferences,
  hasUnsavedChanges,
  scrollTargetAyah,
  onClearScrollTarget,
  onChangeSurah,
  onSelectVerseForStudy,
  onMarkVerseCircle,
  onPinLastRead,
  onToggleBookmark,
  onOpenSessionTafsir,
  onUpdatePreferences,
  onRequestSaveToDrive,
}: QuranReaderProps) {
  const [appearanceOpen, setAppearanceOpen] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);
  const appearanceRef = useRef<HTMLDivElement>(null);
  const verseElementsRef = useRef<Map<number, HTMLElement>>(new Map());

  // Close appearance popover on outside click
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (appearanceRef.current && !appearanceRef.current.contains(e.target as Node)) {
        setAppearanceOpen(false);
      }
    };
    if (appearanceOpen) {
      document.addEventListener('mousedown', onDown);
    }
    return () => document.removeEventListener('mousedown', onDown);
  }, [appearanceOpen]);

  // Reading depth progress bar
  useEffect(() => {
    const handleScroll = () => {
      const doc = document.documentElement;
      const maxScroll = doc.scrollHeight - window.innerHeight;
      if (maxScroll <= 0) {
        setScrollProgress(0);
        return;
      }
      setScrollProgress(Math.min(100, Math.max(0, (window.scrollY / maxScroll) * 100)));
    };
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [verses]);

  // Smooth jump to requested Ayah (Auto-resume / Continue Reading / Bookmark / Note / Stepper)
  useEffect(() => {
    if (!scrollTargetAyah || isLoadingVerses || verses.length === 0) return;

    const raf = requestAnimationFrame(() => {
      const targetEl = verseElementsRef.current.get(scrollTargetAyah);
      if (targetEl) {
        targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      onClearScrollTarget();
    });
    return () => cancelAnimationFrame(raf);
  }, [scrollTargetAyah, isLoadingVerses, verses, onClearScrollTarget]);

  const arabicScale = ARABIC_SIZE_CLASSES[preferences.arabicFontSize] ?? ARABIC_SIZE_CLASSES[3];
  const translationClass =
    TRANSLATION_SIZE_CLASSES[preferences.translationFontSize] ?? TRANSLATION_SIZE_CLASSES[2];
  const arabicFontClass = preferences.script === 'indopak' ? 'font-indopak' : 'font-uthmani';
  const surahNum = currentChapter?.id ?? 1;
  const hasSessionInCurrentSurah = readingSession.surahNumber === surahNum;
  const sessionStart = hasSessionInCurrentSurah
    ? Math.min(readingSession.startAyah, readingSession.endAyah)
    : 1;
  const sessionEnd = hasSessionInCurrentSurah
    ? Math.max(readingSession.startAyah, readingSession.endAyah)
    : 1;

  return (
    <div className="min-w-0 flex-1">
      {/* Thin manuscript reading depth progress bar */}
      <div className="sticky top-[57px] z-20 h-[2px] w-full bg-[#D9D0C1]/50 md:top-[57px] dark:bg-[#2F2B25]">
        <div
          className="h-full bg-[#14532D] transition-[width] duration-150 dark:bg-[#4D9A73]"
          style={{ width: `${scrollProgress}%` }}
        />
      </div>

      {/* Reader Workspace Toolbar (below top bar — honors Top Bar Contract) */}
      <div className="border-b border-[#D9D0C1] bg-[#F7F4EE]/95 px-4 py-3 sm:px-6 dark:border-[#2F2B25] dark:bg-[#141311]/95">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-3">
          {/* Surah Selector & Prev/Next */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={surahNum <= 1}
              onClick={() => onChangeSurah(surahNum - 1, 1)}
              aria-label="Previous Surah"
              className="rounded-md border border-[#D9D0C1] bg-[#FBF9F5] p-1.5 text-[#44403C] transition-colors hover:border-[#14532D]/50 disabled:opacity-40 dark:border-[#2F2B25] dark:bg-[#1B1916] dark:text-[#C8C0B4]"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <select
              aria-label="Select Surah"
              value={surahNum}
              onChange={(e) => onChangeSurah(Number(e.target.value), 1)}
              className="max-w-[200px] truncate rounded-md border border-[#D9D0C1] bg-[#FBF9F5] px-2.5 py-1.5 text-sm font-medium text-[#1C1917] focus:border-[#14532D] focus:outline-none dark:border-[#2F2B25] dark:bg-[#1B1916] dark:text-[#EBE6DC] dark:focus:border-[#4D9A73]"
            >
              {chapters.map((ch) => (
                <option key={ch.id} value={ch.id}>
                  {ch.id}. {ch.nameSimple}
                </option>
              ))}
            </select>

            <button
              type="button"
              disabled={surahNum >= 114}
              onClick={() => onChangeSurah(surahNum + 1, 1)}
              aria-label="Next Surah"
              className="rounded-md border border-[#D9D0C1] bg-[#FBF9F5] p-1.5 text-[#44403C] transition-colors hover:border-[#14532D]/50 disabled:opacity-40 dark:border-[#2F2B25] dark:bg-[#1B1916] dark:text-[#C8C0B4]"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {/* Reading Mode + Script + Appearance */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Study vs Ruled Mushaf */}
            <div
              role="group"
              aria-label="Reading layout"
              className="inline-flex items-center rounded-md bg-[#EBE6DF] p-0.5 dark:bg-[#24211D]"
            >
              <button
                type="button"
                onClick={() => onUpdatePreferences({ readingMode: 'study' })}
                className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  preferences.readingMode === 'study'
                    ? 'bg-[#FBF9F5] text-[#1C1917] shadow-xs dark:bg-[#1B1916] dark:text-[#EBE6DC]'
                    : 'text-[#676158] hover:text-[#1C1917] dark:text-[#988F82] dark:hover:text-[#EBE6DC]'
                }`}
              >
                Study View
              </button>
              <button
                type="button"
                onClick={() => onUpdatePreferences({ readingMode: 'mushaf' })}
                className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  preferences.readingMode === 'mushaf'
                    ? 'bg-[#FBF9F5] text-[#1C1917] shadow-xs dark:bg-[#1B1916] dark:text-[#EBE6DC]'
                    : 'text-[#676158] hover:text-[#1C1917] dark:text-[#988F82] dark:hover:text-[#EBE6DC]'
                }`}
              >
                Ruled Mushaf
              </button>
            </div>

            {/* Indo-Pak vs Uthmani */}
            <div
              role="group"
              aria-label="Arabic script style"
              className="inline-flex items-center rounded-md bg-[#EBE6DF] p-0.5 dark:bg-[#24211D]"
            >
              <button
                type="button"
                onClick={() => onUpdatePreferences({ script: 'indopak' })}
                className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  preferences.script === 'indopak'
                    ? 'bg-[#FBF9F5] text-[#1C1917] shadow-xs dark:bg-[#1B1916] dark:text-[#EBE6DC]'
                    : 'text-[#676158] hover:text-[#1C1917] dark:text-[#988F82] dark:hover:text-[#EBE6DC]'
                }`}
              >
                Indo-Pak
              </button>
              <button
                type="button"
                onClick={() => onUpdatePreferences({ script: 'uthmani' })}
                className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  preferences.script === 'uthmani'
                    ? 'bg-[#FBF9F5] text-[#1C1917] shadow-xs dark:bg-[#1B1916] dark:text-[#EBE6DC]'
                    : 'text-[#676158] hover:text-[#1C1917] dark:text-[#988F82] dark:hover:text-[#EBE6DC]'
                }`}
              >
                Uthmani
              </button>
            </div>

            {/* Appearance Popover */}
            <div className="relative" ref={appearanceRef}>
              <button
                type="button"
                onClick={() => setAppearanceOpen((prev) => !prev)}
                aria-expanded={appearanceOpen}
                aria-label="Reading typography and theme settings"
                className="inline-flex items-center gap-1.5 rounded-md border border-[#D9D0C1] bg-[#FBF9F5] px-2.5 py-1.5 text-xs font-medium text-[#44403C] transition-colors hover:border-[#14532D]/50 whitespace-nowrap shrink-0 dark:border-[#2F2B25] dark:bg-[#1B1916] dark:text-[#C8C0B4]"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>Display</span>
              </button>

              {appearanceOpen && (
                <div className="absolute right-0 z-30 mt-2 w-64 rounded-lg border border-[#D9D0C1] bg-[#FBF9F5] p-4 shadow-lg dark:border-[#2F2B25] dark:bg-[#1B1916]">
                  <div className="space-y-4">
                    <div>
                      <div className="flex items-center justify-between text-xs text-[#676158] dark:text-[#988F82]">
                        <span>Arabic size</span>
                        <span className="tabular-nums text-[#1C1917] dark:text-[#EBE6DC]">
                          {preferences.arabicFontSize} / 5
                        </span>
                      </div>
                      <div className="mt-2 flex items-center gap-2">
                        <button
                          type="button"
                          disabled={preferences.arabicFontSize <= 1}
                          onClick={() =>
                            onUpdatePreferences({
                              arabicFontSize: Math.max(1, preferences.arabicFontSize - 1),
                            })
                          }
                          aria-label="Decrease Arabic font size"
                          className="flex flex-1 items-center justify-center rounded border border-[#D9D0C1] py-1.5 text-[#1C1917] hover:bg-[#EBE6DF] disabled:opacity-40 dark:border-[#2F2B25] dark:text-[#EBE6DC] dark:hover:bg-[#24211D]"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={preferences.arabicFontSize >= 5}
                          onClick={() =>
                            onUpdatePreferences({
                              arabicFontSize: Math.min(5, preferences.arabicFontSize + 1),
                            })
                          }
                          aria-label="Increase Arabic font size"
                          className="flex flex-1 items-center justify-center rounded border border-[#D9D0C1] py-1.5 text-[#1C1917] hover:bg-[#EBE6DF] disabled:opacity-40 dark:border-[#2F2B25] dark:text-[#EBE6DC] dark:hover:bg-[#24211D]"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between text-xs text-[#676158] dark:text-[#988F82]">
                        <span>Translation size</span>
                        <span className="tabular-nums text-[#1C1917] dark:text-[#EBE6DC]">
                          {preferences.translationFontSize} / 4
                        </span>
                      </div>
                      <div className="mt-2 flex items-center gap-2">
                        <button
                          type="button"
                          disabled={preferences.translationFontSize <= 1}
                          onClick={() =>
                            onUpdatePreferences({
                              translationFontSize: Math.max(1, preferences.translationFontSize - 1),
                            })
                          }
                          aria-label="Decrease translation font size"
                          className="flex flex-1 items-center justify-center rounded border border-[#D9D0C1] py-1.5 text-[#1C1917] hover:bg-[#EBE6DF] disabled:opacity-40 dark:border-[#2F2B25] dark:text-[#EBE6DC] dark:hover:bg-[#24211D]"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={preferences.translationFontSize >= 4}
                          onClick={() =>
                            onUpdatePreferences({
                              translationFontSize: Math.min(4, preferences.translationFontSize + 1),
                            })
                          }
                          aria-label="Increase translation font size"
                          className="flex flex-1 items-center justify-center rounded border border-[#D9D0C1] py-1.5 text-[#1C1917] hover:bg-[#EBE6DF] disabled:opacity-40 dark:border-[#2F2B25] dark:text-[#EBE6DC] dark:hover:bg-[#24211D]"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="border-t border-[#D9D0C1]/70 pt-3 dark:border-[#2F2B25]">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdatePreferences({
                            theme: preferences.theme === 'parchment' ? 'night' : 'parchment',
                          })
                        }
                        className="flex w-full items-center justify-between rounded border border-[#D9D0C1] px-3 py-2 text-xs font-medium text-[#1C1917] hover:bg-[#EBE6DF] dark:border-[#2F2B25] dark:text-[#EBE6DC] dark:hover:bg-[#24211D]"
                      >
                        <span>Reading theme</span>
                        <span className="inline-flex items-center gap-1.5 text-[#14532D] dark:text-[#4D9A73]">
                          {preferences.theme === 'parchment' ? (
                            <>
                              <Sun className="h-3.5 w-3.5" />
                              Parchment
                            </>
                          ) : (
                            <>
                              <Moon className="h-3.5 w-3.5" />
                              Night
                            </>
                          )}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Main Reading Column */}
      <div className="mx-auto max-w-3xl px-4 py-8 sm:px-8 lg:py-10">
        {/* Surah Manuscript Header Cartouche */}
        {currentChapter && (
          <header className="mb-8 rounded-md border border-[#8A6232]/35 bg-[#FBF9F5] p-1.5 dark:border-[#C49A62]/30 dark:bg-[#1B1916]">
            <div className="rounded-[4px] border border-[#8A6232]/20 px-5 py-6 text-center dark:border-[#C49A62]/20">
              <p
                lang="ar"
                className={`${arabicFontClass} text-4xl leading-[1.9] text-[#1C1917] dark:text-[#EBE6DC]`}
              >
                سورة {currentChapter.nameArabic}
              </p>
              <h1 className="mt-1 font-display text-3xl font-semibold text-[#1C1917] text-balance dark:text-[#EBE6DC]">
                {currentChapter.nameSimple}
              </h1>
              <p className="mt-1 text-xs text-[#676158] dark:text-[#988F82]">
                {currentChapter.translatedName} · Surah {currentChapter.id} ·{' '}
                {currentChapter.revelationPlace === 'madinah' ? 'Madinan' : 'Makkan'} ·{' '}
                {currentChapter.versesCount} Ayahs
              </p>

              {currentChapter.bismillahPre && (
                <div className="mt-5 border-t border-[#8A6232]/20 pt-5 dark:border-[#C49A62]/20">
                  <p
                    lang="ar"
                    className={`${arabicFontClass} text-3xl leading-[2.3] text-[#1C1917] dark:text-[#EBE6DC]`}
                  >
                    {preferences.script === 'indopak' ? BISMILLAH_INDOPAK : BISMILLAH_UTHMANI}
                  </p>
                </div>
              )}
            </div>
          </header>
        )}

        {/* Line-by-Line Reading Session Bar */}
        {!isLoadingVerses && !versesError && currentChapter && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#D9D0C1] bg-[#FBF9F5] px-4 py-2.5 text-xs text-[#44403C] dark:border-[#2F2B25] dark:bg-[#1B1916] dark:text-[#C8C0B4]">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              {hasSessionInCurrentSurah &&
              lastRead?.surahNumber === surahNum ? (
                <>
                  <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-[#14532D] text-white dark:bg-[#4D9A73] dark:text-[#141311]">
                    <Check className="h-2.5 w-2.5" />
                  </span>
                  <span className="font-medium text-[#1C1917] tabular-nums dark:text-[#EBE6DC]">
                    Tracking {currentChapter.nameSimple} · Ayah{' '}
                    {sessionStart === sessionEnd
                      ? sessionEnd
                      : `${sessionStart} → ${sessionEnd}`}
                  </span>
                  <span className="hidden text-[#676158] sm:inline dark:text-[#988F82]">
                    · Tap the circle at the end of any ayah as you read
                  </span>
                </>
              ) : (
                <span className="text-[#676158] dark:text-[#988F82]">
                  Tap the circle at the end of any ayah to track your reading line by line.
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onOpenSessionTafsir}
                className="inline-flex items-center gap-1.5 rounded border border-[#D9D0C1] bg-[#F7F4EE] px-2.5 py-1 text-xs font-medium text-[#1C1917] transition-colors hover:border-[#14532D]/50 whitespace-nowrap shrink-0 dark:border-[#2F2B25] dark:bg-[#141311] dark:text-[#EBE6DC] dark:hover:border-[#4D9A73]/50"
              >
                <Layers className="h-3.5 w-3.5 text-[#8A6232] dark:text-[#C49A62]" />
                <span>Session Tafsir</span>
              </button>

              <button
                type="button"
                onClick={onRequestSaveToDrive}
                className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  hasUnsavedChanges
                    ? 'bg-[#14532D] text-white hover:bg-[#0F3F22] dark:bg-[#3A7D5C] dark:hover:bg-[#4D9A73]'
                    : 'border border-[#14532D]/35 text-[#14532D] hover:bg-[#14532D]/10 dark:border-[#4D9A73]/40 dark:text-[#4D9A73] dark:hover:bg-[#4D9A73]/15'
                }`}
              >
                <Cloud className="h-3.5 w-3.5" />
                <span>{hasUnsavedChanges ? 'Save & View Tafsir' : 'Save to Drive'}</span>
              </button>
            </div>
          </div>
        )}

        {/* Verses Area: Error / Loading / Study View / Ruled Mushaf View */}
        {versesError ? (
          <div className="rounded-lg border border-red-300 bg-red-50/70 p-8 text-center dark:border-red-900/60 dark:bg-red-950/30">
            <p className="text-sm text-red-900 dark:text-red-200">{versesError}</p>
            <button
              type="button"
              onClick={onRetryVerses}
              className="mt-4 inline-flex items-center gap-2 rounded-md bg-[#14532D] px-4 py-2 text-xs font-medium text-white hover:bg-[#0F3F22]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Retry loading Surah</span>
            </button>
          </div>
        ) : isLoadingVerses ? (
          <div className="space-y-8">
            {Array.from({ length: 5 }).map((_, i) => (
              <div
                key={i}
                className="space-y-4 border-b border-[#D9D0C1]/70 pb-8 dark:border-[#2F2B25]"
              >
                <div className="h-3 w-36 animate-pulse rounded bg-[#EBE6DF] dark:bg-[#24211D]" />
                <div className="ml-auto h-10 w-5/6 animate-pulse rounded bg-[#EBE6DF] dark:bg-[#24211D]" />
                <div className="h-4 w-full animate-pulse rounded bg-[#EBE6DF] dark:bg-[#24211D]" />
                <div className="h-4 w-3/4 animate-pulse rounded bg-[#EBE6DF] dark:bg-[#24211D]" />
              </div>
            ))}
          </div>
        ) : preferences.readingMode === 'study' ? (
          /* STUDY VIEW: Verse-by-Verse with Indo-Pak Script + Saheeh International */
          <div className="divide-y divide-[#D9D0C1]/80 dark:divide-[#2F2B25]">
            {verses.map((verse) => {
              const isSelected = selectedVerseKey === verse.verseKey;
              const isLastRead =
                lastRead?.surahNumber === verse.surahNumber &&
                lastRead?.ayahNumber === verse.verseNumber;
              const isInSessionRange =
                hasSessionInCurrentSurah &&
                lastRead?.surahNumber === verse.surahNumber &&
                verse.verseNumber >= sessionStart &&
                verse.verseNumber <= sessionEnd;
              const isBookmarked = bookmarkedKeys.has(verse.verseKey);
              const hasNote = notedKeys.has(verse.verseKey);
              const arabicText =
                preferences.script === 'indopak' ? verse.textIndopak : verse.textUthmani;

              return (
                <article
                  key={verse.verseKey}
                  data-ayah={verse.verseNumber}
                  ref={(el) => {
                    if (el) verseElementsRef.current.set(verse.verseNumber, el);
                    else verseElementsRef.current.delete(verse.verseNumber);
                  }}
                  className={`py-7 transition-colors ${
                    isSelected
                      ? '-mx-4 rounded-md bg-[#14532D]/[0.04] px-4 dark:bg-[#4D9A73]/[0.07]'
                      : ''
                  }`}
                >
                  {/* Top unboxed verse metadata & clean action bar */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#676158] dark:text-[#988F82]">
                    <div className="flex flex-wrap items-center gap-2 tabular-nums">
                      <span className="font-semibold text-[#1C1917] dark:text-[#EBE6DC]">
                        {verse.verseKey}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>Juz {verse.juzNumber}</span>
                      <span aria-hidden="true">·</span>
                      <span>Page {verse.pageNumber}</span>
                      {isLastRead && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-[#14532D] dark:text-[#4D9A73]">
                            Tracked here
                          </span>
                        </>
                      )}
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onSelectVerseForStudy(verse, 'tafsir')}
                        className={`inline-flex items-center gap-1.5 rounded px-2 py-1 text-xs transition-colors whitespace-nowrap shrink-0 ${
                          isSelected
                            ? 'bg-[#14532D] text-white dark:bg-[#3A7D5C]'
                            : 'text-[#44403C] hover:bg-[#EBE6DF] dark:text-[#C8C0B4] dark:hover:bg-[#24211D]'
                        }`}
                      >
                        <BookOpenText className="h-3.5 w-3.5" />
                        <span>Tafsir</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onSelectVerseForStudy(verse, 'note')}
                        className={`inline-flex items-center gap-1.5 rounded px-2 py-1 text-xs transition-colors whitespace-nowrap shrink-0 ${
                          hasNote
                            ? 'text-[#14532D] hover:bg-[#EBE6DF] dark:text-[#4D9A73] dark:hover:bg-[#24211D]'
                            : 'text-[#44403C] hover:bg-[#EBE6DF] dark:text-[#C8C0B4] dark:hover:bg-[#24211D]'
                        }`}
                      >
                        <NotebookPen className="h-3.5 w-3.5" />
                        <span>{hasNote ? 'Note saved' : 'Reflect'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onToggleBookmark(verse)}
                        aria-label={isBookmarked ? 'Remove bookmark' : 'Bookmark verse'}
                        className={`inline-flex items-center gap-1 rounded px-2 py-1 text-xs transition-colors whitespace-nowrap shrink-0 ${
                          isBookmarked
                            ? 'text-[#8A6232] hover:bg-[#EBE6DF] dark:text-[#C49A62] dark:hover:bg-[#24211D]'
                            : 'text-[#676158] hover:bg-[#EBE6DF] hover:text-[#1C1917] dark:text-[#988F82] dark:hover:bg-[#24211D]'
                        }`}
                      >
                        <Bookmark className={`h-3.5 w-3.5 ${isBookmarked ? 'fill-current' : ''}`} />
                        <span className="hidden sm:inline">
                          {isBookmarked ? 'Bookmarked' : 'Bookmark'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onPinLastRead(verse)}
                        title="Save as current reading position"
                        aria-label="Mark as last read"
                        className={`inline-flex items-center gap-1 rounded px-2 py-1 text-xs transition-colors whitespace-nowrap shrink-0 ${
                          isLastRead
                            ? 'text-[#14532D] hover:bg-[#EBE6DF] dark:text-[#4D9A73] dark:hover:bg-[#24211D]'
                            : 'text-[#676158] hover:bg-[#EBE6DF] hover:text-[#1C1917] dark:text-[#988F82] dark:hover:bg-[#24211D]'
                        }`}
                      >
                        <MapPin className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">Last read</span>
                      </button>
                    </div>
                  </div>

                  {/* Arabic Verse Text with Clickable End-of-Ayah Circle Tracker */}
                  <p
                    lang="ar"
                    onClick={() => onSelectVerseForStudy(verse, 'tafsir')}
                    className={`mt-5 cursor-pointer text-right ${arabicFontClass} ${arabicScale.study} text-[#1C1917] dark:text-[#EBE6DC]`}
                  >
                    {arabicText}{' '}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onMarkVerseCircle(verse);
                      }}
                      aria-label={`Track reading position at Surah ${verse.surahNumber} Ayah ${verse.verseNumber}`}
                      aria-pressed={isLastRead}
                      title={
                        isLastRead
                          ? `Current saved position (Ayah ${verse.verseNumber})`
                          : `Click to save reading position at Ayah ${verse.verseNumber}`
                      }
                      className={`inline-flex h-8 min-w-8 cursor-pointer items-center justify-center rounded-full border px-1.5 align-middle font-prose text-xs font-semibold transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#14532D] ${
                        isLastRead
                          ? 'border-[#14532D] bg-[#14532D] text-white ring-2 ring-[#14532D]/25 dark:border-[#4D9A73] dark:bg-[#4D9A73] dark:text-[#141311] dark:ring-[#4D9A73]/30'
                          : isInSessionRange
                            ? 'border-[#14532D]/60 bg-[#14532D]/12 text-[#14532D] hover:bg-[#14532D]/20 dark:border-[#4D9A73]/60 dark:bg-[#4D9A73]/18 dark:text-[#4D9A73]'
                            : 'border-[#8A6232]/55 text-[#8A6232] hover:border-[#14532D] hover:bg-[#14532D]/10 hover:text-[#14532D] dark:border-[#C49A62]/50 dark:text-[#C49A62] dark:hover:border-[#4D9A73] dark:hover:bg-[#4D9A73]/15 dark:hover:text-[#4D9A73]'
                      }`}
                    >
                      {toArabicIndic(verse.verseNumber)}
                    </button>
                  </p>

                  {/* Saheeh International Meaning */}
                  <p
                    className={`mt-5 max-w-[66ch] font-prose ${translationClass} text-[#2E2A26] dark:text-[#D5CEC3]`}
                  >
                    {verse.translationSaheeh}
                  </p>
                </article>
              );
            })}
          </div>
        ) : (
          /* RULED MUSHAF VIEW: Kolkata / Nurani style ruled lines with clickable end-of-ayah tracking circles */
          <section
            aria-label="Ruled Mushaf page view"
            className="rounded-md border border-[#8A6232]/45 bg-[#FBF9F5] p-2 dark:border-[#C49A62]/35 dark:bg-[#1B1916]"
          >
            <div className="rounded-[4px] border border-[#8A6232]/25 px-5 py-6 sm:px-8 dark:border-[#C49A62]/20">
              <p className="mb-4 text-center text-xs text-[#676158] dark:text-[#988F82]">
                Click the circle at the end of any ayah to save your reading location · Click verse
                text to open meaning &amp; tafsir
              </p>

              <div
                lang="ar"
                dir="rtl"
                style={{ ['--mushaf-line-height' as string]: arabicScale.lineHeightRem }}
                className={`mushaf-ruled-surface text-justify ${arabicFontClass} ${arabicScale.mushaf} text-[#1C1917] dark:text-[#EBE6DC]`}
              >
                {verses.map((verse) => {
                  const isSelected = selectedVerseKey === verse.verseKey;
                  const isLastRead =
                    lastRead?.surahNumber === verse.surahNumber &&
                    lastRead?.ayahNumber === verse.verseNumber;
                  const isInSessionRange =
                    hasSessionInCurrentSurah &&
                    lastRead?.surahNumber === verse.surahNumber &&
                    verse.verseNumber >= sessionStart &&
                    verse.verseNumber <= sessionEnd;
                  const arabicText =
                    preferences.script === 'indopak' ? verse.textIndopak : verse.textUthmani;

                  return (
                    <span
                      key={verse.verseKey}
                      data-ayah={verse.verseNumber}
                      ref={(el) => {
                        if (el) verseElementsRef.current.set(verse.verseNumber, el);
                        else verseElementsRef.current.delete(verse.verseNumber);
                      }}
                      onClick={() => onSelectVerseForStudy(verse, 'tafsir')}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onSelectVerseForStudy(verse, 'tafsir');
                        }
                      }}
                      className={`cursor-pointer rounded px-1 transition-colors ${
                        isSelected
                          ? 'bg-[#14532D]/14 dark:bg-[#4D9A73]/22'
                          : isLastRead
                            ? 'bg-[#14532D]/10 dark:bg-[#4D9A73]/16'
                            : 'hover:bg-[#EBE6DF]/80 dark:hover:bg-[#24211D]'
                      }`}
                    >
                      {arabicText}{' '}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onMarkVerseCircle(verse);
                        }}
                        aria-label={`Track reading position at Surah ${verse.surahNumber} Ayah ${verse.verseNumber}`}
                        aria-pressed={isLastRead}
                        title={
                          isLastRead
                            ? `Current saved position (Ayah ${verse.verseNumber})`
                            : `Click to save reading position at Ayah ${verse.verseNumber}`
                        }
                        className={`mx-1 inline-flex h-7 min-w-7 cursor-pointer items-center justify-center rounded-full border px-1 align-middle font-prose text-xs font-semibold transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#14532D] ${
                          isLastRead
                            ? 'border-[#14532D] bg-[#14532D] text-white ring-2 ring-[#14532D]/25 dark:border-[#4D9A73] dark:bg-[#4D9A73] dark:text-[#141311] dark:ring-[#4D9A73]/30'
                            : isInSessionRange
                              ? 'border-[#14532D]/60 bg-[#14532D]/14 text-[#14532D] hover:bg-[#14532D]/22 dark:border-[#4D9A73]/60 dark:bg-[#4D9A73]/18 dark:text-[#4D9A73]'
                              : 'border-[#8A6232]/65 text-[#8A6232] hover:border-[#14532D] hover:bg-[#14532D]/10 hover:text-[#14532D] dark:border-[#C49A62]/60 dark:text-[#C49A62] dark:hover:border-[#4D9A73] dark:hover:bg-[#4D9A73]/15 dark:hover:text-[#4D9A73]'
                        }`}
                      >
                        {toArabicIndic(verse.verseNumber)}
                      </button>{' '}
                    </span>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        {/* Surah Footer Navigation */}
        {!isLoadingVerses && !versesError && currentChapter && (
          <div className="mt-10 flex items-center justify-between gap-4 border-t border-[#D9D0C1] pt-6 dark:border-[#2F2B25]">
            {currentChapter.id > 1 ? (
              <button
                type="button"
                onClick={() => onChangeSurah(currentChapter.id - 1, 1)}
                className="inline-flex items-center gap-2 rounded-md border border-[#D9D0C1] bg-[#FBF9F5] px-4 py-2 text-sm font-medium text-[#1C1917] transition-colors hover:border-[#14532D]/50 dark:border-[#2F2B25] dark:bg-[#1B1916] dark:text-[#EBE6DC]"
              >
                <ChevronLeft className="h-4 w-4" />
                <span>Previous Surah</span>
              </button>
            ) : (
              <span />
            )}

            {currentChapter.id < 114 && (
              <button
                type="button"
                onClick={() => onChangeSurah(currentChapter.id + 1, 1)}
                className="inline-flex items-center gap-2 rounded-md bg-[#14532D] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#0F3F22] dark:bg-[#3A7D5C] dark:hover:bg-[#4D9A73]"
              >
                <span>Next Surah</span>
                <ChevronRight className="h-4 w-4" />
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
