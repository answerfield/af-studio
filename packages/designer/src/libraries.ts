import type { LibraryInfo } from './protocol.js';
import { el } from './dom.js';
import { icon } from './icons.js';
import { inline } from './markdown.js';

const KINDS = { function: 'Funktion', enum: 'Aufzählung', metadata: 'Metadaten' } as const;

/**
 * The libraries the host found, seen from the item: version, origin, whether the item includes and uses each one,
 * a button to include or remove it, and its contents. Part of the item's properties (shown without a selection);
 * building blocks are inserted with "+", not from here.
 */
export class LibrariesSection {
    private libraries?: LibraryInfo[];

    constructor(readonly element: HTMLElement, private readonly use: (library: string, include: boolean) => void) {
        element.classList.add('designer-libraries');
        element.setAttribute('aria-labelledby', 'designer-libraries-title');
    }

    /** Replaces the libraries; unchanged ones keep the DOM (open details, focus). */
    set(libraries: LibraryInfo[]): void {
        if (this.libraries && JSON.stringify(libraries) === JSON.stringify(this.libraries)) return;
        this.libraries = libraries;
        this.render();
    }

    private render(): void {
        const doc = this.element.ownerDocument;
        const libraries = this.libraries ?? [];
        const title = el(doc, 'h4', { text: 'Bibliotheken', attrs: { id: 'designer-libraries-title' } });
        if (libraries.length === 0) {
            this.element.replaceChildren(title, el(doc, 'p', { class: 'designer-muted', text: 'Keine Bibliotheken gefunden.' }));
            return;
        }
        // included ones first, each group in the host's order
        const sorted = [...libraries].sort((a, b) => Number(b.included) - Number(a.included));
        this.element.replaceChildren(title, ...sorted.map(library => {
            const action = el(doc, 'button', {
                text: library.included ? 'Entfernen' : 'Einbinden',
                attrs: { type: 'button', 'aria-label': `${library.name} ${library.included ? 'entfernen' : 'einbinden'}` }
            });
            action.addEventListener('click', () => this.use(library.name, !library.included));
            if (library.included && library.used) {
                action.disabled = true;
                action.title = 'Wird in dieser Aufgabe genutzt';
            }
            const state = library.implicit ? 'immer eingebunden'
                : library.included ? (library.used ? 'eingebunden, wird genutzt' : 'eingebunden') : 'nicht eingebunden';
            const contents = el(doc, 'details', { class: 'designer-library-contents' }, el(doc, 'summary', { text: `Inhalt (${library.entries.length})` }));
            // building blocks first, then what is used in expressions; each in the order of the file
            const sorted = [...library.entries].sort((a, b) => Number(a.kind !== 'component') - Number(b.kind !== 'component'));
            for (const entry of sorted) {
                const kind = entry.kind === 'component' ? undefined : KINDS[entry.kind];
                contents.append(el(doc, 'div', { class: 'designer-library-entry', attrs: { title: entry.doc?.replace(/[`*]/g, '') ?? '' } },
                    icon(doc, entry.icon, entry.kind !== 'component' ? 'element' : entry.response ? 'task' : 'component'),
                    el(doc, 'span', { class: 'designer-palette-name', text: entry.name }),
                    ...(kind ? [el(doc, 'span', { class: 'designer-type', text: kind })] : []),
                    ...(entry.doc ? [el(doc, 'span', { class: 'designer-palette-summary' }, ...inline(doc, entry.doc))] : [])));
            }
            return el(doc, 'section', { class: 'designer-library', attrs: { 'aria-label': `Bibliothek ${library.name}` } },
                // an implicit library (std) can be neither included nor removed
                el(doc, 'header', {}, el(doc, 'h5', { text: library.name }), ...(library.implicit ? [] : [action])),
                el(doc, 'p', { class: 'designer-muted', text: `${library.version} · ${library.origin} · ${state}` }),
                ...library.notes.map(note => el(doc, 'p', { class: 'designer-note', text: note })),
                // errors in its text: what follows one is missing from the contents
                ...(library.problems ?? []).map(problem => el(doc, 'p', { class: 'designer-error', text: problem })),
                contents);
        }));
    }
}
