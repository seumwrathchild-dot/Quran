import { useMemo, useState } from 'react';
import { ArrowRight, Cloud, NotebookPen, Pencil, Save, Search, Trash2, X } from 'lucide-react';
import { ReflectionNote } from '../types';
import { formatRelativeDate } from '../utils/arabic';

interface NotesViewProps {
  notes: ReflectionNote[];
  hasUnsavedChanges: boolean;
  onOpenVerse: (surahNumber: number, ayahNumber: number) => void;
  onUpdateNote: (verseKey: string, body: string) => void;
  onDeleteNote: (verseKey: string) => void;
  onBrowseSurahs: () => void;
  onRequestSaveToDrive: () => void;
}

export function NotesView({
  notes,
  hasUnsavedChanges,
  onOpenVerse,
  onUpdateNote,
  onDeleteNote,
  onBrowseSurahs,
  onRequestSaveToDrive,
}: NotesViewProps) {
  const [query, setQuery] = useState('');
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [draftBody, setDraftBody] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const sorted = [...notes].sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );
    if (!q) return sorted;
    return sorted.filter(
      (n) =>
        n.verseKey.includes(q) ||
        n.surahName.toLowerCase().includes(q) ||
        n.body.toLowerCase().includes(q)
    );
  }, [notes, query]);

  return (
    <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:py-12">
      <header className="flex flex-col gap-4 border-b border-[#D9D0C1] pb-5 sm:flex-row sm:items-end sm:justify-between dark:border-[#2F2B25]">
        <div>
          <h1 className="font-display text-4xl font-semibold text-[#1C1917] dark:text-[#EBE6DC]">
            Reflection Notes
          </h1>
          <p className="mt-1 text-sm text-[#676158] dark:text-[#988F82]">
            {notes.length} personal {notes.length === 1 ? 'reflection' : 'reflections'} · Synced to
            your Google Drive folder
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {notes.length > 0 && (
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#676158] dark:text-[#988F82]" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search reflections…"
                aria-label="Search personal reflection notes"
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

      {notes.length === 0 ? (
        <div className="mt-12 rounded-lg border border-[#D9D0C1] bg-[#FBF9F5] px-6 py-14 text-center dark:border-[#2F2B25] dark:bg-[#1B1916]">
          <NotebookPen className="mx-auto h-8 w-8 text-[#8A6232]/70 dark:text-[#C49A62]/70" />
          <h2 className="mt-4 font-display text-2xl font-semibold text-[#1C1917] dark:text-[#EBE6DC]">
            Your reflection journal is empty
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[#676158] dark:text-[#988F82]">
            Click Reflect on any verse while reading to capture personal insights, lessons, and
            reminders alongside the Quranic text.
          </p>
          <button
            type="button"
            onClick={onBrowseSurahs}
            className="mt-6 inline-flex items-center gap-2 rounded-md bg-[#14532D] px-4 py-2 text-sm font-medium text-white hover:bg-[#0F3F22] dark:bg-[#3A7D5C] dark:hover:bg-[#4D9A73]"
          >
            <span>Open a Surah</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="mt-10 py-10 text-center text-sm text-[#676158] dark:text-[#988F82]">
          No notes match &ldquo;{query}&rdquo;.
        </div>
      ) : (
        <div className="mt-6 divide-y divide-[#D9D0C1] rounded-lg border border-[#D9D0C1] bg-[#FBF9F5] dark:divide-[#2F2B25] dark:border-[#2F2B25] dark:bg-[#1B1916]">
          {filtered.map((note) => {
            const isEditing = editingKey === note.verseKey;
            return (
              <article key={note.verseKey} className="p-6">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#676158] dark:text-[#988F82]">
                  <div className="flex items-center gap-2 tabular-nums">
                    <span className="font-semibold text-[#1C1917] dark:text-[#EBE6DC]">
                      {note.surahName} {note.verseKey}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>Updated {formatRelativeDate(note.updatedAt)}</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenVerse(note.surahNumber, note.ayahNumber)}
                      className="inline-flex items-center gap-1 font-medium text-[#14532D] hover:underline dark:text-[#4D9A73]"
                    >
                      <span>Open verse</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>

                    {!isEditing && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingKey(note.verseKey);
                          setDraftBody(note.body);
                        }}
                        aria-label={`Edit note for ${note.verseKey}`}
                        className="rounded p-1.5 text-[#676158] transition-colors hover:bg-[#EBE6DF] hover:text-[#1C1917] dark:text-[#988F82] dark:hover:bg-[#24211D] dark:hover:text-[#EBE6DC]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onDeleteNote(note.verseKey)}
                      aria-label={`Delete note for ${note.verseKey}`}
                      className="rounded p-1.5 text-[#676158] transition-colors hover:bg-red-50 hover:text-red-700 dark:text-[#988F82] dark:hover:bg-red-950/30 dark:hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {isEditing ? (
                  <div className="mt-3 space-y-3">
                    <textarea
                      value={draftBody}
                      onChange={(e) => setDraftBody(e.target.value.slice(0, 4000))}
                      rows={5}
                      className="w-full rounded-md border border-[#D9D0C1] bg-[#F7F4EE] p-3 font-prose text-[15px] leading-relaxed text-[#1C1917] focus:border-[#14532D] focus:outline-none dark:border-[#2F2B25] dark:bg-[#141311] dark:text-[#EBE6DC] dark:focus:border-[#4D9A73]"
                    />
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingKey(null)}
                        className="inline-flex items-center gap-1 rounded-md border border-[#D9D0C1] px-3 py-1.5 text-xs text-[#44403C] hover:bg-[#EBE6DF] dark:border-[#2F2B25] dark:text-[#C8C0B4] dark:hover:bg-[#24211D]"
                      >
                        <X className="h-3.5 w-3.5" />
                        <span>Cancel</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const trimmed = draftBody.trim();
                          if (trimmed) {
                            onUpdateNote(note.verseKey, trimmed);
                          } else {
                            onDeleteNote(note.verseKey);
                          }
                          setEditingKey(null);
                        }}
                        className="inline-flex items-center gap-1 rounded-md bg-[#14532D] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#0F3F22] dark:bg-[#3A7D5C] dark:hover:bg-[#4D9A73]"
                      >
                        <Save className="h-3.5 w-3.5" />
                        <span>Save</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="mt-3 max-w-[66ch] whitespace-pre-wrap font-prose text-[15.5px] leading-[1.75] text-[#2E2A26] dark:text-[#D5CEC3]">
                    {note.body}
                  </p>
                )}
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}
