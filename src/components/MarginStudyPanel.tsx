import { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  BookOpenText,
  ChevronLeft,
  ChevronRight,
  Cloud,
  Layers,
  MapPin,
  RefreshCw,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import {
  Chapter,
  ConsolidatedTafsirSection,
  LastReadLocation,
  ReadingSessionRange,
  ReflectionNote,
  ScriptStyle,
  TafsirEdition,
  TafsirEntry,
  Verse,
} from '../types';
import { fetchConsolidatedTafsir, fetchVerseTafsir } from '../services/quranApi';
import { formatRelativeDate } from '../utils/arabic';

export type StudyTab = 'ibn-kathir' | 'maarif' | 'session' | 'note';

interface MarginStudyPanelProps {
  verse: Verse | null;
  verses: Verse[];
  chapter: Chapter | undefined;
  totalVerses: number;
  activeTab: StudyTab;
  onChangeTab: (tab: StudyTab) => void;
  script: ScriptStyle;
  preferredTafsir: TafsirEdition;
  onChangePreferredTafsir: (edition: TafsirEdition) => void;
  readingSession: ReadingSessionRange;
  onUpdateSessionRange: (startAyah: number, endAyah: number) => void;
  isBookmarked: boolean;
  isLastRead: boolean;
  lastRead: LastReadLocation | null;
  existingNote: ReflectionNote | undefined;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onStepVerse: (delta: -1 | 1) => void;
  onToggleBookmark: (verse: Verse) => void;
  onPinLastRead: (verse: Verse) => void;
  onSaveNote: (verse: Verse, body: string) => void;
  onDeleteNote: (verseKey: string) => void;
  onRequestSaveToDrive: () => void;
  hasUnsavedChanges: boolean;
}

const MAX_NOTE_LENGTH = 4000;

export function MarginStudyPanel({
  verse,
  verses,
  chapter,
  totalVerses,
  activeTab,
  onChangeTab,
  script,
  preferredTafsir,
  onChangePreferredTafsir,
  readingSession,
  onUpdateSessionRange,
  isBookmarked,
  isLastRead,
  existingNote,
  mobileOpen,
  onCloseMobile,
  onStepVerse,
  onToggleBookmark,
  onPinLastRead,
  onSaveNote,
  onDeleteNote,
  onRequestSaveToDrive,
  hasUnsavedChanges,
}: MarginStudyPanelProps) {
  // Single-verse tafsir state
  const [tafsir, setTafsir] = useState<TafsirEntry | null>(null);
  const [isLoadingTafsir, setIsLoadingTafsir] = useState(false);
  const [tafsirError, setTafsirError] = useState<string | null>(null);
  const [retryToken, setRetryToken] = useState(0);

  // Consolidated session tafsir state
  const [consolidatedSections, setConsolidatedSections] = useState<ConsolidatedTafsirSection[]>([]);
  const [consolidatedRangeMeta, setConsolidatedRangeMeta] = useState<{
    effectiveStart: number;
    effectiveEnd: number;
    wasCapped: boolean;
  } | null>(null);
  const [isLoadingConsolidated, setIsLoadingConsolidated] = useState(false);
  const [consolidatedError, setConsolidatedError] = useState<string | null>(null);
  const [consolidatedRetryToken, setConsolidatedRetryToken] = useState(0);

  // Reflection note draft state
  const [noteDraft, setNoteDraft] = useState('');
  const [noteDirty, setNoteDirty] = useState(false);

  const surahId = chapter?.id ?? readingSession.surahNumber;
  const maxAyah = Math.max(1, totalVerses);
  const sessionStart =
    readingSession.surahNumber === surahId
      ? Math.min(maxAyah, Math.max(1, Math.min(readingSession.startAyah, readingSession.endAyah)))
      : 1;
  const sessionEnd =
    readingSession.surahNumber === surahId
      ? Math.min(maxAyah, Math.max(sessionStart, Math.max(readingSession.startAyah, readingSession.endAyah)))
      : Math.min(maxAyah, verse?.verseNumber ?? 1);

  const versesByNumber = useMemo(() => {
    const map = new Map<number, Verse>();
    for (const v of verses) {
      map.set(v.verseNumber, v);
    }
    return map;
  }, [verses]);

  // Sync note draft whenever active verse or stored note changes
  useEffect(() => {
    setNoteDraft(existingNote?.body ?? '');
    setNoteDirty(false);
  }, [verse?.verseKey, existingNote?.body]);

  // Load single-verse Tafsir Ibn Kathir or Ma'arif al-Qur'an
  useEffect(() => {
    if (!verse || (activeTab !== 'ibn-kathir' && activeTab !== 'maarif')) return;

    let cancelled = false;
    const edition: TafsirEdition = activeTab;
    setIsLoadingTafsir(true);
    setTafsirError(null);

    fetchVerseTafsir(edition, verse.surahNumber, verse.verseNumber)
      .then((entry) => {
        if (!cancelled) {
          setTafsir(entry);
          setIsLoadingTafsir(false);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setTafsir(null);
          setTafsirError(
            err instanceof Error ? err.message : 'Unable to load commentary for this verse.'
          );
          setIsLoadingTafsir(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [verse?.verseKey, activeTab, retryToken]);

  // Load Consolidated Session Tafsir when 'session' tab is active
  useEffect(() => {
    if (activeTab !== 'session' || !surahId) return;

    let cancelled = false;
    setIsLoadingConsolidated(true);
    setConsolidatedError(null);

    fetchConsolidatedTafsir(preferredTafsir, surahId, sessionStart, sessionEnd)
      .then((res) => {
        if (!cancelled) {
          setConsolidatedSections(res.sections);
          setConsolidatedRangeMeta({
            effectiveStart: res.effectiveStart,
            effectiveEnd: res.effectiveEnd,
            wasCapped: res.wasCapped,
          });
          setIsLoadingConsolidated(false);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setConsolidatedSections([]);
          setConsolidatedRangeMeta(null);
          setConsolidatedError(
            err instanceof Error
              ? err.message
              : 'Unable to load consolidated commentary for this reading session.'
          );
          setIsLoadingConsolidated(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [activeTab, preferredTafsir, surahId, sessionStart, sessionEnd, consolidatedRetryToken]);

  const handleSaveNoteSubmit = () => {
    if (!verse) return;
    const trimmed = noteDraft.trim();
    if (!trimmed) {
      if (existingNote) {
        onDeleteNote(verse.verseKey);
      }
      setNoteDirty(false);
      return;
    }
    onSaveNote(verse, trimmed.slice(0, MAX_NOTE_LENGTH));
    setNoteDirty(false);
  };

  const renderTafsirBlocks = (blocks: TafsirEntry['blocks']) => (
    <div className="space-y-3.5 font-prose text-[15px] leading-[1.78] text-[#2E2A26] dark:text-[#D5CEC3]">
      {blocks.map((block, idx) => {
        if (block.type === 'heading') {
          return (
            <h4
              key={idx}
              className="pt-1.5 font-display text-lg font-semibold text-[#1C1917] dark:text-[#EBE6DC]"
            >
              {block.text}
            </h4>
          );
        }
        if (block.type === 'arabic') {
          return (
            <p
              key={idx}
              lang="ar"
              className={`rounded-md bg-[#F7F4EE] px-4 py-3 text-right ${
                script === 'indopak'
                  ? 'font-indopak text-xl leading-[2.3]'
                  : 'font-uthmani text-xl leading-[2.1]'
              } text-[#1C1917] dark:bg-[#141311] dark:text-[#EBE6DC]`}
            >
              {block.text}
            </p>
          );
        }
        return <p key={idx}>{block.text}</p>;
      })}
    </div>
  );

  const panelContent = (
    <div className="flex h-full flex-col bg-[#FBF9F5] dark:bg-[#1B1916]">
      {/* Panel Header */}
      <div className="flex items-center justify-between gap-2 border-b border-[#D9D0C1] px-5 py-3.5 dark:border-[#2F2B25]">
        <div className="min-w-0">
          <p className="text-xs text-[#676158] dark:text-[#988F82]">
            {activeTab === 'session' ? 'Consolidated Session Tafsir' : 'Study Margin'}
          </p>
          <h2 className="truncate font-display text-xl font-semibold text-[#1C1917] dark:text-[#EBE6DC]">
            {activeTab === 'session' && chapter
              ? `${chapter.nameSimple} · ${sessionStart}–${sessionEnd}`
              : verse && chapter
                ? `${chapter.nameSimple} · ${verse.verseKey}`
                : 'Select a Verse'}
          </h2>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {verse && activeTab !== 'session' && (
            <>
              <button
                type="button"
                disabled={verse.verseNumber <= 1}
                onClick={() => onStepVerse(-1)}
                aria-label="Previous Ayah"
                className="rounded border border-[#D9D0C1] p-1.5 text-[#44403C] transition-colors hover:bg-[#EBE6DF] disabled:opacity-35 dark:border-[#2F2B25] dark:text-[#C8C0B4] dark:hover:bg-[#24211D]"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={verse.verseNumber >= totalVerses}
                onClick={() => onStepVerse(1)}
                aria-label="Next Ayah"
                className="rounded border border-[#D9D0C1] p-1.5 text-[#44403C] transition-colors hover:bg-[#EBE6DF] disabled:opacity-35 dark:border-[#2F2B25] dark:text-[#C8C0B4] dark:hover:bg-[#24211D]"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close study panel"
            className="ml-1 rounded p-1.5 text-[#676158] hover:bg-[#EBE6DF] lg:hidden dark:text-[#988F82] dark:hover:bg-[#24211D]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Study Tabs: Ibn Kathir | Ma'arif | Session | Note */}
      <div className="border-b border-[#D9D0C1] px-4 py-2.5 dark:border-[#2F2B25]">
        <div
          role="tablist"
          aria-label="Commentary and reflection tabs"
          className="grid grid-cols-4 gap-1 rounded-md bg-[#EBE6DF] p-1 dark:bg-[#24211D]"
        >
          {(
            [
              { id: 'ibn-kathir', label: 'Ibn Kathir' },
              { id: 'maarif', label: "Ma'arif" },
              { id: 'session', label: 'Session' },
              { id: 'note', label: existingNote ? 'Note •' : 'Note' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => onChangeTab(tab.id)}
              className={`rounded px-1.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap truncate ${
                activeTab === tab.id
                  ? 'bg-[#FBF9F5] text-[#1C1917] shadow-xs dark:bg-[#1B1916] dark:text-[#EBE6DC]'
                  : 'text-[#676158] hover:text-[#1C1917] dark:text-[#988F82] dark:hover:text-[#EBE6DC]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Consolidated Session Tafsir Mode */}
      {activeTab === 'session' ? (
        <div className="flex flex-1 flex-col overflow-hidden">
          {/* Range & Tafsir Edition Controls */}
          <div className="border-b border-[#D9D0C1]/80 bg-[#F7F4EE]/80 px-5 py-3.5 dark:border-[#2F2B25] dark:bg-[#141311]/70">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2 text-xs text-[#676158] dark:text-[#988F82]">
                <label className="inline-flex items-center gap-1.5">
                  <span>From</span>
                  <input
                    type="number"
                    min={1}
                    max={maxAyah}
                    value={sessionStart}
                    onChange={(e) => {
                      const val = Math.max(1, Math.min(maxAyah, Number(e.target.value) || 1));
                      onUpdateSessionRange(val, Math.max(val, sessionEnd));
                    }}
                    aria-label="Session start ayah"
                    className="w-14 rounded border border-[#D9D0C1] bg-[#FBF9F5] px-2 py-1 text-center text-xs font-medium tabular-nums text-[#1C1917] focus:border-[#14532D] focus:outline-none dark:border-[#2F2B25] dark:bg-[#1B1916] dark:text-[#EBE6DC] dark:focus:border-[#4D9A73]"
                  />
                </label>
                <span aria-hidden="true">→</span>
                <label className="inline-flex items-center gap-1.5">
                  <span>To</span>
                  <input
                    type="number"
                    min={1}
                    max={maxAyah}
                    value={sessionEnd}
                    onChange={(e) => {
                      const val = Math.max(1, Math.min(maxAyah, Number(e.target.value) || 1));
                      onUpdateSessionRange(Math.min(sessionStart, val), val);
                    }}
                    aria-label="Session end ayah"
                    className="w-14 rounded border border-[#D9D0C1] bg-[#FBF9F5] px-2 py-1 text-center text-xs font-medium tabular-nums text-[#1C1917] focus:border-[#14532D] focus:outline-none dark:border-[#2F2B25] dark:bg-[#1B1916] dark:text-[#EBE6DC] dark:focus:border-[#4D9A73]"
                  />
                </label>
              </div>

              <div
                role="group"
                aria-label="Consolidated tafsir edition"
                className="inline-flex items-center rounded bg-[#EBE6DF] p-0.5 dark:bg-[#24211D]"
              >
                <button
                  type="button"
                  onClick={() => onChangePreferredTafsir('ibn-kathir')}
                  className={`rounded px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                    preferredTafsir === 'ibn-kathir'
                      ? 'bg-[#FBF9F5] text-[#1C1917] shadow-xs dark:bg-[#1B1916] dark:text-[#EBE6DC]'
                      : 'text-[#676158] hover:text-[#1C1917] dark:text-[#988F82] dark:hover:text-[#EBE6DC]'
                  }`}
                >
                  Ibn Kathir
                </button>
                <button
                  type="button"
                  onClick={() => onChangePreferredTafsir('maarif')}
                  className={`rounded px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                    preferredTafsir === 'maarif'
                      ? 'bg-[#FBF9F5] text-[#1C1917] shadow-xs dark:bg-[#1B1916] dark:text-[#EBE6DC]'
                      : 'text-[#676158] hover:text-[#1C1917] dark:text-[#988F82] dark:hover:text-[#EBE6DC]'
                  }`}
                >
                  Ma&apos;arif
                </button>
              </div>
            </div>

            {consolidatedRangeMeta?.wasCapped && (
              <p className="mt-2 text-[11px] text-[#8A6232] dark:text-[#C49A62]">
                Showing the latest 25 ayahs ({surahId}:{consolidatedRangeMeta.effectiveStart}–
                {consolidatedRangeMeta.effectiveEnd}). Adjust From / To above for earlier verses.
              </p>
            )}
          </div>

          <div className="flex-1 overflow-y-auto px-5 py-5">
            {isLoadingConsolidated ? (
              <div className="space-y-5">
                <div className="flex items-center gap-2 text-xs text-[#676158] dark:text-[#988F82]">
                  <Layers className="h-3.5 w-3.5 animate-pulse text-[#14532D] dark:text-[#4D9A73]" />
                  <span>
                    Consolidating commentary for {surahId}:{sessionStart}–{sessionEnd}…
                  </span>
                </div>
                {Array.from({ length: 2 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="space-y-3 border-b border-[#D9D0C1]/60 pb-5 dark:border-[#2F2B25]"
                  >
                    <div className="h-4 w-36 animate-pulse rounded bg-[#EBE6DF] dark:bg-[#24211D]" />
                    <div className="h-3.5 w-full animate-pulse rounded bg-[#EBE6DF] dark:bg-[#24211D]" />
                    <div className="h-3.5 w-11/12 animate-pulse rounded bg-[#EBE6DF] dark:bg-[#24211D]" />
                    <div className="h-3.5 w-4/5 animate-pulse rounded bg-[#EBE6DF] dark:bg-[#24211D]" />
                  </div>
                ))}
              </div>
            ) : consolidatedError ? (
              <div className="rounded-md border border-red-300 bg-red-50/70 p-4 text-center dark:border-red-900/60 dark:bg-red-950/30">
                <p className="text-sm text-red-900 dark:text-red-200">{consolidatedError}</p>
                <button
                  type="button"
                  onClick={() => setConsolidatedRetryToken((t) => t + 1)}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-md bg-[#14532D] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#0F3F22]"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Retry</span>
                </button>
              </div>
            ) : consolidatedSections.length > 0 ? (
              <div className="space-y-8">
                <header className="border-b border-[#D9D0C1]/80 pb-3 dark:border-[#2F2B25]">
                  <h3 className="font-display text-xl font-semibold text-[#1C1917] dark:text-[#EBE6DC]">
                    {consolidatedSections[0].resourceName}
                  </h3>
                  <p className="mt-0.5 text-xs text-[#676158] dark:text-[#988F82]">
                    {consolidatedSections[0].authorName} · {consolidatedSections.length}{' '}
                    {consolidatedSections.length === 1 ? 'section' : 'sections'} covering{' '}
                    {surahId}:{consolidatedRangeMeta?.effectiveStart ?? sessionStart}–
                    {consolidatedRangeMeta?.effectiveEnd ?? sessionEnd}
                  </p>
                </header>

                {consolidatedSections.map((section) => {
                  const sectionVerses: Verse[] = [];
                  for (let a = section.startAyah; a <= section.endAyah; a += 1) {
                    const matched = versesByNumber.get(a);
                    if (matched) sectionVerses.push(matched);
                  }
                  const rangeLabel =
                    section.startAyah === section.endAyah
                      ? `Verse ${section.surahNumber}:${section.startAyah}`
                      : `Verses ${section.surahNumber}:${section.startAyah} – ${section.surahNumber}:${section.endAyah}`;

                  return (
                    <article
                      key={`${section.surahNumber}:${section.startAyah}-${section.endAyah}`}
                      className="space-y-4 border-b border-[#D9D0C1]/80 pb-7 last:border-b-0 last:pb-2 dark:border-[#2F2B25]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="font-display text-lg font-semibold text-[#14532D] tabular-nums dark:text-[#4D9A73]">
                          {rangeLabel}
                        </h4>
                      </div>

                      {sectionVerses.length > 0 && (
                        <div className="space-y-1.5 border-l-2 border-[#8A6232]/45 bg-[#F7F4EE]/75 py-2.5 pl-3.5 pr-3 text-xs leading-relaxed text-[#44403C] dark:border-[#C49A62]/45 dark:bg-[#141311]/70 dark:text-[#C8C0B4]">
                          {sectionVerses.map((sv) => (
                            <p key={sv.verseKey}>
                              <span className="mr-1.5 font-semibold tabular-nums text-[#8A6232] dark:text-[#C49A62]">
                                {sv.verseNumber}.
                              </span>
                              <span>{sv.translationSaheeh}</span>
                            </p>
                          ))}
                        </div>
                      )}

                      {renderTafsirBlocks(section.blocks)}
                    </article>
                  );
                })}
              </div>
            ) : null}
          </div>
        </div>
      ) : !verse ? (
        <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
          <BookOpenText className="h-8 w-8 text-[#8A6232]/70 dark:text-[#C49A62]/70" />
          <p className="mt-4 font-display text-2xl font-medium text-[#1C1917] dark:text-[#EBE6DC]">
            Tafsir &amp; Reflections
          </p>
          <p className="mt-2 max-w-xs text-sm leading-relaxed text-[#676158] dark:text-[#988F82]">
            Select any verse in the reading canvas to read Tafsir Ibn Kathir, Ma&apos;arif
            al-Qur&apos;an, or write a personal reflection note.
          </p>
        </div>
      ) : (
        <>
          {/* Selected Verse Quick Reference + Actions */}
          <div className="border-b border-[#D9D0C1]/80 bg-[#F7F4EE]/75 px-5 py-4 dark:border-[#2F2B25] dark:bg-[#141311]/70">
            <div className="flex items-center justify-between gap-2 text-xs text-[#676158] dark:text-[#988F82]">
              <span className="tabular-nums">
                Verse {verse.verseKey} · Juz {verse.juzNumber} · Page {verse.pageNumber}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onToggleBookmark(verse)}
                  aria-label={isBookmarked ? 'Remove bookmark' : 'Bookmark verse'}
                  className={`inline-flex items-center gap-1 rounded px-2 py-1 text-xs transition-colors ${
                    isBookmarked
                      ? 'text-[#8A6232] hover:bg-[#EBE6DF] dark:text-[#C49A62] dark:hover:bg-[#24211D]'
                      : 'text-[#676158] hover:bg-[#EBE6DF] dark:text-[#988F82] dark:hover:bg-[#24211D]'
                  }`}
                >
                  <Bookmark className={`h-3.5 w-3.5 ${isBookmarked ? 'fill-current' : ''}`} />
                  <span>{isBookmarked ? 'Saved' : 'Bookmark'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onPinLastRead(verse)}
                  aria-label="Pin as last read"
                  className={`inline-flex items-center gap-1 rounded px-2 py-1 text-xs transition-colors ${
                    isLastRead
                      ? 'text-[#14532D] hover:bg-[#EBE6DF] dark:text-[#4D9A73] dark:hover:bg-[#24211D]'
                      : 'text-[#676158] hover:bg-[#EBE6DF] dark:text-[#988F82] dark:hover:bg-[#24211D]'
                  }`}
                >
                  <MapPin className="h-3.5 w-3.5" />
                  <span>{isLastRead ? 'Pinned' : 'Pin'}</span>
                </button>
              </div>
            </div>

            <p className="mt-2.5 text-sm leading-relaxed text-[#2E2A26] dark:text-[#D5CEC3]">
              &ldquo;{verse.translationSaheeh}&rdquo;
            </p>
            <p className="mt-1 text-[11px] text-[#676158] dark:text-[#988F82]">
              Saheeh International
            </p>
          </div>

          {/* Single-Verse Tab Body */}
          <div className="flex-1 overflow-y-auto px-5 py-5">
            {activeTab === 'note' ? (
              <div className="flex h-full flex-col">
                <div className="flex items-center justify-between text-xs text-[#676158] dark:text-[#988F82]">
                  <span>Personal reflection for {verse.verseKey}</span>
                  {existingNote && (
                    <span>Updated {formatRelativeDate(existingNote.updatedAt)}</span>
                  )}
                </div>

                <textarea
                  value={noteDraft}
                  onChange={(e) => {
                    setNoteDraft(e.target.value.slice(0, MAX_NOTE_LENGTH));
                    setNoteDirty(true);
                  }}
                  rows={10}
                  placeholder="Write your reflections, lessons, or reminders from this verse…"
                  aria-label={`Personal reflection note for verse ${verse.verseKey}`}
                  className="mt-3 w-full flex-1 resize-none rounded-md border border-[#D9D0C1] bg-[#F7F4EE] p-3.5 font-prose text-[15px] leading-relaxed text-[#1C1917] placeholder:text-[#676158]/70 focus:border-[#14532D] focus:outline-none dark:border-[#2F2B25] dark:bg-[#141311] dark:text-[#EBE6DC] dark:placeholder:text-[#988F82]/70 dark:focus:border-[#4D9A73]"
                />

                <div className="mt-2 flex items-center justify-between text-xs text-[#676158] tabular-nums dark:text-[#988F82]">
                  <span>
                    {noteDraft.length} / {MAX_NOTE_LENGTH} characters
                  </span>
                  {noteDirty && <span>Unsaved draft</span>}
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                  {existingNote ? (
                    <button
                      type="button"
                      onClick={() => onDeleteNote(verse.verseKey)}
                      className="inline-flex items-center gap-1.5 rounded-md border border-red-300 px-3 py-2 text-xs font-medium text-red-700 transition-colors hover:bg-red-50 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/30"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Delete note</span>
                    </button>
                  ) : (
                    <span />
                  )}

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={!noteDirty && Boolean(existingNote)}
                      onClick={handleSaveNoteSubmit}
                      className="inline-flex items-center gap-1.5 rounded-md bg-[#14532D] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#0F3F22] disabled:opacity-50 dark:bg-[#3A7D5C] dark:hover:bg-[#4D9A73]"
                    >
                      <Save className="h-3.5 w-3.5" />
                      <span>Save Note</span>
                    </button>
                  </div>
                </div>

                {hasUnsavedChanges && (
                  <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#D9D0C1]/70 pt-3 text-xs text-[#676158] dark:border-[#2F2B25] dark:text-[#988F82]">
                    <span>Sync notes to Google Drive folder</span>
                    <button
                      type="button"
                      onClick={onRequestSaveToDrive}
                      className="inline-flex items-center gap-1 font-medium text-[#14532D] hover:underline dark:text-[#4D9A73]"
                    >
                      <Cloud className="h-3.5 w-3.5" />
                      <span>Save to Drive</span>
                    </button>
                  </div>
                )}
              </div>
            ) : isLoadingTafsir ? (
              <div className="space-y-4">
                <div className="h-4 w-44 animate-pulse rounded bg-[#EBE6DF] dark:bg-[#24211D]" />
                <div className="h-3.5 w-full animate-pulse rounded bg-[#EBE6DF] dark:bg-[#24211D]" />
                <div className="h-3.5 w-11/12 animate-pulse rounded bg-[#EBE6DF] dark:bg-[#24211D]" />
                <div className="h-3.5 w-4/5 animate-pulse rounded bg-[#EBE6DF] dark:bg-[#24211D]" />
                <div className="h-3.5 w-full animate-pulse rounded bg-[#EBE6DF] dark:bg-[#24211D]" />
                <div className="h-3.5 w-5/6 animate-pulse rounded bg-[#EBE6DF] dark:bg-[#24211D]" />
              </div>
            ) : tafsirError ? (
              <div className="rounded-md border border-red-300 bg-red-50/70 p-4 text-center dark:border-red-900/60 dark:bg-red-950/30">
                <p className="text-sm text-red-900 dark:text-red-200">{tafsirError}</p>
                <button
                  type="button"
                  onClick={() => setRetryToken((t) => t + 1)}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-md bg-[#14532D] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#0F3F22]"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Retry</span>
                </button>
              </div>
            ) : tafsir ? (
              <article className="space-y-4">
                <header className="border-b border-[#D9D0C1]/70 pb-3 dark:border-[#2F2B25]">
                  <h3 className="font-display text-xl font-semibold text-[#1C1917] dark:text-[#EBE6DC]">
                    {tafsir.resourceName}
                  </h3>
                  <p className="mt-0.5 text-xs text-[#676158] dark:text-[#988F82]">
                    {tafsir.authorName} · Verse {tafsir.verseKey}
                  </p>
                  {tafsir.sourceNote && (
                    <p className="mt-1.5 text-xs italic text-[#8A6232] dark:text-[#C49A62]">
                      {tafsir.sourceNote}
                    </p>
                  )}
                </header>

                {renderTafsirBlocks(tafsir.blocks)}
              </article>
            ) : null}
          </div>
        </>
      )}
    </div>
  );

  return (
    <>
      {/* Desktop Sticky Margin Panel */}
      <aside
        aria-label="Tafsir and Reflection Study Margin"
        className="hidden lg:block lg:w-[420px] xl:w-[460px] shrink-0 border-l border-[#D9D0C1] dark:border-[#2F2B25]"
      >
        <div className="sticky top-[57px] h-[calc(100vh-57px)]">{panelContent}</div>
      </aside>

      {/* Mobile / Tablet Slide-Over Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex justify-end bg-black/45 lg:hidden">
          <div className="h-full w-full max-w-md shadow-2xl">{panelContent}</div>
        </div>
      )}
    </>
  );
}
