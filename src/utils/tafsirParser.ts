import { TafsirBlock } from '../types';

const ARABIC_CHAR_REGEX = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/g;
const LATIN_CHAR_REGEX = /[A-Za-z]/g;

function isPredominantlyArabic(text: string): boolean {
  const arabicMatches = text.match(ARABIC_CHAR_REGEX)?.length ?? 0;
  const latinMatches = text.match(LATIN_CHAR_REGEX)?.length ?? 0;
  return arabicMatches >= 6 && arabicMatches > latinMatches * 1.4;
}

export function stripHtmlToPlainText(raw: string): string {
  if (!raw) return '';
  if (typeof DOMParser === 'undefined') {
    return raw.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  }
  const parser = new DOMParser();
  const doc = parser.parseFromString(`<div>${raw}</div>`, 'text/html');
  // Remove Saheeh International numeric footnote superscripts from inline text
  doc.querySelectorAll('sup').forEach((sup) => sup.remove());
  return (doc.body.textContent ?? '').replace(/\s+/g, ' ').trim();
}

export function parseTafsirContent(raw: string): TafsirBlock[] {
  if (!raw || !raw.trim()) return [];

  const blocks: TafsirBlock[] = [];
  const trimmed = raw.trim();

  // If raw content contains HTML tags, parse safely via DOMParser (never dangerouslySetInnerHTML)
  if (/<[a-z][\s\S]*>/i.test(trimmed) && typeof DOMParser !== 'undefined') {
    const parser = new DOMParser();
    const doc = parser.parseFromString(`<div>${trimmed}</div>`, 'text/html');
    const root = doc.body.firstElementChild ?? doc.body;

    const pushTextBlock = (text: string, forcedHeading = false) => {
      const cleaned = text.replace(/\s+/g, ' ').trim();
      if (!cleaned) return;
      if (forcedHeading && cleaned.length < 180) {
        blocks.push({ type: 'heading', text: cleaned });
        return;
      }
      if (isPredominantlyArabic(cleaned)) {
        blocks.push({ type: 'arabic', text: cleaned });
      } else {
        blocks.push({ type: 'paragraph', text: cleaned });
      }
    };

    const walk = (node: Node) => {
      if (node.nodeType === Node.TEXT_NODE) {
        const text = (node.textContent ?? '').trim();
        if (text) {
          pushTextBlock(text);
        }
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return;

      const el = node as HTMLElement;
      const tag = el.tagName.toLowerCase();

      if (tag === 'h1' || tag === 'h2' || tag === 'h3' || tag === 'h4') {
        pushTextBlock(el.textContent ?? '', true);
        return;
      }

      if (tag === 'p' || tag === 'li' || tag === 'blockquote') {
        pushTextBlock(el.textContent ?? '', false);
        return;
      }

      if (tag === 'div' || tag === 'section' || tag === 'article') {
        const hasBlockChildren = Array.from(el.children).some((child) =>
          ['p', 'div', 'h1', 'h2', 'h3', 'h4', 'ul', 'ol', 'blockquote'].includes(
            child.tagName.toLowerCase()
          )
        );
        if (hasBlockChildren) {
          Array.from(el.childNodes).forEach(walk);
        } else {
          pushTextBlock(el.textContent ?? '', false);
        }
        return;
      }

      if (tag === 'ul' || tag === 'ol') {
        Array.from(el.children).forEach(walk);
        return;
      }

      if (el.childNodes.length > 0) {
        Array.from(el.childNodes).forEach(walk);
      }
    };

    Array.from(root.childNodes).forEach(walk);
    if (blocks.length > 0) return blocks;
  }

  // Fallback: plain text split by blank lines or newlines
  const paragraphs = trimmed
    .split(/\n{2,}|\r\n\r\n/)
    .map((p) => p.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  for (const p of paragraphs) {
    if (isPredominantlyArabic(p)) {
      blocks.push({ type: 'arabic', text: p });
    } else if (p.length < 95 && !p.endsWith('.') && !p.endsWith(',') && paragraphs.length > 1) {
      blocks.push({ type: 'heading', text: p });
    } else {
      blocks.push({ type: 'paragraph', text: p });
    }
  }

  return blocks;
}
