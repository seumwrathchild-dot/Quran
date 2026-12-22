import { useMemo, useState } from 'react';
import { ArrowRight, BookOpen, Cloud, RefreshCw, Search } from 'lucide-react';
import { Chapter, DriveSyncMeta, LastReadLocation, ScriptStyle } from '../types';
import { formatRelativeDate } from '../utils/arabic';

interface SurahDirectoryProps {
  chapters: Chapter[];
  isLoadingChapters: boolean;
  chaptersError: string | null;
  onRetryChapters: () => void;
  lastRead: LastReadLocation | null;
  script: ScriptStyle;
  driveMeta: DriveSyncMeta;
  hasUnsavedChanges: boolean;
  isLoadingDrive: boolean;
  onOpenSurah: (surahNumber: number, ayahNumber?: number) => void;
  onRequestSaveToDrive: () => void;
}

type RevelationFilter = 'all' | 'makkah' | 'madinah';

const QUICK_SURAHS = [
  { id: 1, label: 'Al-Fatihah' },
  { id: 18, label: 'Al-Kahf' },
  { id: 36, label: 'Ya-Sin' },
  { id: 55, label: 'Ar-Rahman' },
  { id: 67, label: 'Al-Mulk' },
];

const SURAH_ALIASES: Record<number, { displayAlias?: string; terms: string[] }> = {
  9: { displayAlias: "Al-Bara'ah", terms: ['baraah', 'baraa', 'tawba', 'taubah', 'براءة'] },
  17: {
    displayAlias: "Bani Isra'il",
    terms: ['bani israil', 'bani israel', 'banu israil', 'israa', 'بني إسرائيل', 'بني اسرائيل'],
  },
  40: { displayAlias: "Al-Mu'min", terms: ['mumin', 'momin', 'al mumin', 'المؤمن'] },
  41: { displayAlias: 'Ha-Mim As-Sajdah', terms: ['hamim', 'ha mim', 'sajdah', 'حم السجدة'] },
  76: { displayAlias: 'Ad-Dahr', terms: ['dahr', 'ad dahr', 'الدهر'] },
  94: { displayAlias: 'Al-Inshirah', terms: ['inshirah', 'alam nashrah', 'الانشراح'] },
  111: { displayAlias: 'Al-Lahab', terms: ['lahab', 'abu lahab', 'tabbat', 'اللهب'] },
};

function normalizeSearch(value: string): string {
  return value
    .toLowerCase()
    .replace(/['’`-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function SurahDirectory({
  chapters,
  isLoadingChapters,
  chaptersError,
  onRetryChapters,
  lastRead,
  script,
  driveMeta,
  hasUnsavedChanges,
  isLoadingDrive,
  onOpenSurah,
  onRequestSaveToDrive,
}: SurahDirectoryProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [revelationFilter, setRevelationFilter] = useState<RevelationFilter>('all');

  const filteredChapters = useMemo(() => {
    const raw = searchQuery.trim();
    const q = normalizeSearch(raw);
    return chapters.filter((ch) => {
      if (revelationFilter !== 'all' && ch.revelationPlace !== revelationFilter) {
        return false;
      }
      if (!q) return true;
      const alias = SURAH_ALIASES[ch.id];
      const aliasMatch = alias
        ? alias.terms.some((term) => normalizeSearch(term).includes(q) || term.includes(raw)) ||
          (alias.displayAlias ? normalizeSearch(alias.displayAlias).includes(q) : false)
        : false;
      return (
        String(ch.id) === q ||
        normalizeSearch(ch.nameSimple).includes(q) ||
        normalizeSearch(ch.translatedName).includes(q) ||
        ch.nameArabic.includes(raw) ||
        aliasMatch
      );
    });
  }, [chapters, searchQuery, revelationFilter]);

  const makkanCount = useMemo(
    () => chapters.filter((c) => c.revelationPlace === 'makkah').length,
    [chapters]
  );
  const madinanCount = chapters.length - makkanCount;

  return (
    <main className="mx-auto max-w-[1200px] px-4 py-8 sm:px-6 lg:py-12">
      {/* Focal Anchor: Continue Reading Editorial Hero */}
      <section className="rounded-lg border border-[#D9D0C1] bg-[#FBF9F5] p-6 sm:p-8 dark:border-[#2F2B25] dark:bg-[#1B1916]">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#676158] dark:text-[#988F82]">
              <span>{lastRead ? 'Last Read Position' : 'Begin Reading'}</span>
              <span aria-hidden="true">·</span>
              <span>Google Drive folder: {driveMeta.folderName}</span>
              {driveMeta.lastSyncedAt && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Synced {formatRelativeDate(driveMeta.lastSyncedAt)}</span>
                </>
              )}
            </div>

            {isLoadingDrive ? (
              <div className="mt-4 space-y-2.5">
                <div className="h-8 w-64 animate-pulse rounded bg-[#EBE6DF] dark:bg-[#24211D]" />
                <div className="h-4 w-96 max-w-full animate-pulse rounded bg-[#EBE6DF] dark:bg-[#24211D]" />
              </div>
            ) : lastRead ? (
              <>
                <div className="mt-3 flex flex-wrap items-baseline gap-x-4 gap-y-1">
                  <h1 className="font-display text-3xl font-semibold text-[#1C1917] sm:text-4xl dark:text-[#EBE6DC]">
                    {lastRead.surahName}, Ayah {lastRead.ayahNumber}
                  </h1>
                  <span
                    lang="ar"
                    className={`${script === 'indopak' ? 'font-indopak' : 'font-uthmani'} text-2xl text-[#8A6232] dark:text-[#C49A62]`}
                  >
                    {lastRead.surahArabicName}
                  </span>
                </div>

                {lastRead.arabicSnippet && (
                  <p
                    lang="ar"
                    className={`mt-4 line-clamp-2 ${
                      script === 'indopak' ? 'font-indopak text-2xl leading-[2.3]' : 'font-uthmani text-2xl leading-[2.1]'
                    } text-[#1C1917] dark:text-[#EBE6DC]`}
                  >
                    {lastRead.arabicSnippet}
                  </p>
                )}

                <p className="mt-2 text-xs text-[#676158] dark:text-[#988F82]">
                  Surah {lastRead.surahNumber} · Verse {lastRead.surahNumber}:{lastRead.ayahNumber}{' '}
                  {lastRead.updatedAt ? `· Updated ${formatRelativeDate(lastRead.updatedAt)}` : ''}
                </p>
              </>
            ) : (
              <>
                <h1 className="mt-3 font-display text-3xl font-semibold text-[#1C1917] sm:text-4xl text-balance dark:text-[#EBE6DC]">
                  The Noble Quran in Indo-Pak Script
                </h1>
                <p className="mt-2.5 text-[15px] leading-relaxed text-[#44403C] dark:text-[#C8C0B4]">
                  No reading position saved in your Google Drive folder yet. Open any Surah below
                  to start reading with Saheeh International meaning, Tafsir Ibn Kathir, and
                  Ma&apos;arif al-Qur&apos;an.
                </p>
              </>
            )}
          </div>

          <div className="flex flex-col items-stretch gap-2.5 sm:flex-row lg:flex-col lg:items-end shrink-0">
            <button
              type="button"
              onClick={() =>
                lastRead
                  ? onOpenSurah(lastRead.surahNumber, lastRead.ayahNumber)
                  : onOpenSurah(1, 1)
              }
              className="inline-flex items-center justify-center gap-2 rounded-md bg-[#14532D] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#0F3F22] whitespace-nowrap shrink-0 dark:bg-[#3A7D5C] dark:hover:bg-[#4D9A73]"
            >
              <BookOpen className="h-4 w-4" />
              <span>{lastRead ? 'Continue Reading' : 'Start at Al-Fatihah'}</span>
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

        {/* Quick Surah Jump Row */}
        <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-[#D9D0C1]/70 pt-4 text-sm dark:border-[#2F2B25]">
          <span className="text-xs text-[#676158] dark:text-[#988F82]">Quick open</span>
          {QUICK_SURAHS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onOpenSurah(item.id, 1)}
              className="text-sm font-medium text-[#44403C] underline-offset-4 transition-colors hover:text-[#14532D] hover:underline whitespace-nowrap shrink-0 dark:text-[#C8C0B4] dark:hover:text-[#4D9A73]"
            >
              {item.id}. {item.label}
            </button>
          ))}
        </div>
      </section>

      {/* Surah Catalog Toolbar */}
      <section className="mt-10">
        <div className="flex flex-col gap-4 border-b border-[#D9D0C1] pb-5 md:flex-row md:items-end md:justify-between dark:border-[#2F2B25]">
          <div>
            <h2 className="font-display text-3xl font-semibold text-[#1C1917] dark:text-[#EBE6DC]">
              Surah Index
            </h2>
            <p className="mt-1 text-sm text-[#676158] dark:text-[#988F82]">
              All 114 chapters · Indo-Pak Nastaleeq &amp; Uthmani · Saheeh International
            </p>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            {/* Search Input */}
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#676158] dark:text-[#988F82]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search Surah or number…"
                aria-label="Search Surahs by name, meaning, or number"
                className="w-full rounded-md border border-[#D9D0C1] bg-[#FBF9F5] py-2 pl-9 pr-3 text-sm text-[#1C1917] placeholder:text-[#676158]/70 focus:border-[#14532D] focus:outline-none sm:w-64 dark:border-[#2F2B25] dark:bg-[#1B1916] dark:text-[#EBE6DC] dark:placeholder:text-[#988F82]/70 dark:focus:border-[#4D9A73]"
              />
            </div>

            {/* Interactive Segmented Filter Control */}
            <div
              role="group"
              aria-label="Filter Surahs by revelation origin"
              className="inline-flex items-center rounded-md bg-[#EBE6DF] p-1 dark:bg-[#24211D]"
            >
              {(
                [
                  { id: 'all', label: `All (${chapters.length || 114})` },
                  { id: 'makkah', label: `Makkan (${makkanCount || 86})` },
                  { id: 'madinah', label: `Madinan (${madinanCount || 28})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setRevelationFilter(tab.id)}
                  className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    revelationFilter === tab.id
                      ? 'bg-[#FBF9F5] text-[#1C1917] shadow-xs dark:bg-[#1B1916] dark:text-[#EBE6DC]'
                      : 'text-[#676158] hover:text-[#1C1917] dark:text-[#988F82] dark:hover:text-[#EBE6DC]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Chapters Grid / Loading / Error */}
        {chaptersError ? (
          <div className="mt-8 rounded-lg border border-red-300 bg-red-50/70 p-6 text-center dark:border-red-900/60 dark:bg-red-950/30">
            <p className="text-sm text-red-800 dark:text-red-200">{chaptersError}</p>
            <button
              type="button"
              onClick={onRetryChapters}
              className="mt-4 inline-flex items-center gap-2 rounded-md bg-[#14532D] px-4 py-2 text-xs font-medium text-white hover:bg-[#0F3F22]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Retry loading Surahs</span>
            </button>
          </div>
        ) : isLoadingChapters ? (
          <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 12 }).map((_, idx) => (
              <div
                key={idx}
                className="h-24 animate-pulse rounded-md border border-[#D9D0C1]/60 bg-[#FBF9F5] dark:border-[#2F2B25] dark:bg-[#1B1916]"
              />
            ))}
          </div>
        ) : filteredChapters.length === 0 ? (
          <div className="mt-10 py-12 text-center">
            <p className="font-display text-2xl text-[#1C1917] dark:text-[#EBE6DC]">
              No matching Surahs
            </p>
            <p className="mt-1 text-sm text-[#676158] dark:text-[#988F82]">
              Try searching by Surah number (1–114), transliteration, or English meaning.
            </p>
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {filteredChapters.map((ch) => {
              const isLastReadSurah = lastRead?.surahNumber === ch.id;
              const aliasLabel = SURAH_ALIASES[ch.id]?.displayAlias;
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() =>
                    onOpenSurah(ch.id, isLastReadSurah ? lastRead.ayahNumber : 1)
                  }
                  className={`group flex items-center justify-between gap-4 rounded-md border px-4 py-3.5 text-left transition-colors ${
                    isLastReadSurah
                      ? 'border-[#14532D]/60 bg-[#14532D]/[0.04] dark:border-[#4D9A73]/60 dark:bg-[#4D9A73]/[0.07]'
                      : 'border-[#D9D0C1] bg-[#FBF9F5] hover:border-[#14532D]/45 hover:bg-[#FBF9F5] dark:border-[#2F2B25] dark:bg-[#1B1916] dark:hover:border-[#4D9A73]/45'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <span className="w-8 shrink-0 font-prose text-sm font-medium tabular-nums text-[#8A6232] dark:text-[#C49A62]">
                      {String(ch.id).padStart(2, '0')}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-display text-xl font-semibold text-[#1C1917] transition-colors group-hover:text-[#14532D] dark:text-[#EBE6DC] dark:group-hover:text-[#4D9A73]">
                        {ch.nameSimple}
                        {aliasLabel && (
                          <span className="ml-1.5 font-prose text-xs font-normal text-[#676158] dark:text-[#988F82]">
                            ({aliasLabel})
                          </span>
                        )}
                      </p>
                      <p className="truncate text-xs text-[#676158] dark:text-[#988F82]">
                        {ch.translatedName} · {ch.versesCount} Ayahs
                        {isLastReadSurah ? ` · Last read ${lastRead.ayahNumber}` : ''}
                      </p>
                    </div>
                  </div>

                  <span
                    lang="ar"
                    className={`${
                      script === 'indopak' ? 'font-indopak text-2xl' : 'font-uthmani text-2xl'
                    } shrink-0 text-[#1C1917] dark:text-[#EBE6DC]`}
                  >
                    {ch.nameArabic}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}
