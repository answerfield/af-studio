import { el } from './dom.js';

/**
 * The little Markdown that doc comments use, as DOM: paragraphs, lists (`- …`), `code`, **strong** and *emphasis*.
 * Everything else stays text; nothing is parsed as HTML.
 */
export function markdown(doc: Document, text: string): HTMLElement[] {
    return text.trim().split(/\n\s*\n/).map(block => {
        const lines = block.split('\n').map(l => l.trim()).filter(Boolean);
        if (lines.length > 0 && lines.every(l => /^[-*] /.test(l))) {
            return el(doc, 'ul', {}, ...lines.map(l => el(doc, 'li', {}, ...inline(doc, l.slice(2)))));
        }
        return el(doc, 'p', {}, ...inline(doc, lines.join(' ')));
    });
}

/** Inline Markdown only (`code`, **strong**, *emphasis*), for one line of text. */
export function inline(doc: Document, text: string): Node[] {
    const nodes: Node[] = [];
    // `code` first, so that stars inside code stay as they are; no _emphasis_, names like is_right_angle keep their _
    const pattern = /`([^`]+)`|\*\*([^*]+)\*\*|\*([^*\s][^*]*)\*/g;
    let last = 0;
    for (const m of text.matchAll(pattern)) {
        if (m.index > last) nodes.push(doc.createTextNode(text.slice(last, m.index)));
        if (m[1] !== undefined) nodes.push(el(doc, 'code', { text: m[1] }));
        else if (m[2] !== undefined) nodes.push(el(doc, 'strong', { text: m[2] }));
        else nodes.push(el(doc, 'em', { text: m[3] }));
        last = m.index + m[0].length;
    }
    if (last < text.length) nodes.push(doc.createTextNode(text.slice(last)));
    return nodes;
}
