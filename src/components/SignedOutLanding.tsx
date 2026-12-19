import { AlertCircle, BookOpen, FolderLock, Loader2, Moon, Sun } from 'lucide-react';
import { ThemeMode } from '../types';
import { DRIVE_FOLDER_NAME } from '../services/driveSync';

interface SignedOutLandingProps {
  onSignIn: () => void;
  isSigningIn: boolean;
  notice: string | null;
  theme: ThemeMode;
  onToggleTheme: () => void;
}

export function SignedOutLanding({
  onSignIn,
  isSigningIn,
  notice,
  theme,
  onToggleTheme,
}: SignedOutLandingProps) {
  return (
    <div className="min-h-screen bg-[#F7F4EE] text-[#1C1917] dark:bg-[#141311] dark:text-[#EBE6DC] flex flex-col">
      {/* Minimal editorial header */}
      <header className="border-b border-[#D9D0C1] bg-[#FBF9F5]/90 dark:border-[#2F2B25] dark:bg-[#1B1916]/90">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-6 py-4">
          <span className="font-display text-2xl font-semibold tracking-tight text-[#1C1917] dark:text-[#EBE6DC] whitespace-nowrap shrink-0">
            Bayan
          </span>
          <button
            type="button"
            onClick={onToggleTheme}
            className="inline-flex items-center gap-2 rounded-md border border-[#D9D0C1] px-3 py-1.5 text-sm text-[#44403C] transition-colors hover:bg-[#EBE6DF] whitespace-nowrap shrink-0 dark:border-[#2F2B25] dark:text-[#C8C0B4] dark:hover:bg-[#24211D]"
            aria-label={theme === 'parchment' ? 'Switch to Night theme' : 'Switch to Parchment theme'}
          >
            {theme === 'parchment' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            <span>{theme === 'parchment' ? 'Night' : 'Parchment'}</span>
          </button>
        </div>
      </header>

      {/* Editorial manuscript connect hero */}
      <main className="mx-auto flex w-full max-w-5xl flex-1 items-center px-6 py-14 lg:py-20">
        <div className="grid w-full grid-cols-1 items-stretch gap-12 lg:grid-cols-12">
          {/* Left: Primary Editorial Copy + Google Sign-In */}
          <div className="flex flex-col justify-center lg:col-span-7">
            <p className="text-xs tracking-[0.16em] uppercase text-[#676158] dark:text-[#988F82]">
              Indo-Pak Manuscript · Saheeh International · Classical Tafsir
            </p>

            <h1 className="mt-4 font-display text-4xl font-semibold leading-[1.12] text-[#1C1917] sm:text-5xl text-balance dark:text-[#EBE6DC]">
              Read the Noble Quran and return right where you left off.
            </h1>

            <p className="mt-5 max-w-xl text-base leading-relaxed text-[#44403C] dark:text-[#C8C0B4]">
              Bayan brings authentic Indo-Pak script together with Saheeh International meaning,
              Tafsir Ibn Kathir, and Ma&apos;arif al-Qur&apos;an. Connect Google Drive to keep your
              last-read position, bookmarks, and personal reflection notes safely organized in a
              dedicated folder.
            </p>

            {notice && (
              <div
                role="alert"
                className="mt-6 flex items-start gap-3 rounded-md border border-red-300 bg-red-50/90 px-4 py-3 text-sm text-red-900 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{notice}</span>
              </div>
            )}

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={onSignIn}
                disabled={isSigningIn}
                className="gsi-material-button"
              >
                <span className="mr-3 flex h-5 w-5 items-center justify-center">
                  {isSigningIn ? (
                    <Loader2 className="h-4 w-4 animate-spin text-[#14532D] dark:text-[#4D9A73]" />
                  ) : (
                    <svg
                      version="1.1"
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 48 48"
                      className="block h-5 w-5"
                      aria-hidden="true"
                    >
                      <path
                        fill="#EA4335"
                        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                      />
                      <path
                        fill="#4285F4"
                        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                      />
                      <path
                        fill="#34A853"
                        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                      />
                      <path fill="none" d="M0 0h48v48H0z" />
                    </svg>
                  )}
                </span>
                <span>{isSigningIn ? 'Connecting Google Drive…' : 'Sign in with Google'}</span>
              </button>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-6 border-t border-[#D9D0C1] pt-6 sm:grid-cols-2 dark:border-[#2F2B25]">
              <div>
                <div className="flex items-center gap-2 text-sm font-semibold text-[#1C1917] dark:text-[#EBE6DC]">
                  <FolderLock className="h-4 w-4 text-[#14532D] dark:text-[#4D9A73]" />
                  <span>Private Dedicated Folder</span>
                </div>
                <p className="mt-1.5 text-sm leading-relaxed text-[#676158] dark:text-[#988F82]">
                  Saves exclusively inside your own{' '}
                  <span className="font-medium text-[#1C1917] dark:text-[#EBE6DC]">
                    {DRIVE_FOLDER_NAME}
                  </span>{' '}
                  folder in Google Drive—never accessing your other files.
                </p>
              </div>
              <div>
                <div className="flex items-center gap-2 text-sm font-semibold text-[#1C1917] dark:text-[#EBE6DC]">
                  <BookOpen className="h-4 w-4 text-[#14532D] dark:text-[#4D9A73]" />
                  <span>Full Meaning &amp; Dual Tafsir</span>
                </div>
                <p className="mt-1.5 text-sm leading-relaxed text-[#676158] dark:text-[#988F82]">
                  Switch seamlessly between Study View and Ruled Mushaf View, with Ibn Kathir and
                  Ma&apos;arif al-Qur&apos;an beside every verse.
                </p>
              </div>
            </div>
          </div>

          {/* Right: Archival Manuscript Specimen Frame (No fake user data — authentic Quran calligraphy specimen) */}
          <div className="flex items-stretch lg:col-span-5">
            <div className="flex w-full flex-col justify-between rounded-lg border border-[#D9D0C1] bg-[#FBF9F5] p-8 dark:border-[#2F2B25] dark:bg-[#1B1916]">
              <div className="border-b border-[#D9D0C1]/80 pb-4 text-center dark:border-[#2F2B25]">
                <p className="text-xs tracking-[0.14em] uppercase text-[#8A6232] dark:text-[#C49A62]">
                  Al-Fatihah · The Opening
                </p>
              </div>

              <div className="my-8 flex flex-col items-center justify-center text-center">
                <p
                  lang="ar"
                  className="font-indopak text-3xl leading-[2.4] text-[#1C1917] sm:text-4xl dark:text-[#EBE6DC]"
                >
                  بِسۡمِ اللّٰهِ الرَّحۡمٰنِ الرَّحِيۡمِ
                </p>
                <div className="my-5 h-px w-20 bg-[#8A6232]/40 dark:bg-[#C49A62]/40" />
                <p className="max-w-xs font-prose text-sm italic leading-relaxed text-[#676158] dark:text-[#988F82]">
                  &ldquo;In the name of Allah, the Entirely Merciful, the Especially
                  Merciful.&rdquo;
                </p>
                <p className="mt-2 text-xs text-[#676158] dark:text-[#988F82]">
                  Saheeh International · 1:1
                </p>
              </div>

              <div className="border-t border-[#D9D0C1]/80 pt-4 text-center text-xs text-[#676158] dark:border-[#2F2B25] dark:text-[#988F82]">
                Indo-Pak Nastaleeq · Uthmani Option · 114 Surahs
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
