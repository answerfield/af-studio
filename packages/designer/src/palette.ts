import type { PaletteEntry } from './protocol.js';
import { el } from './dom.js';
import { icon } from './icons.js';
import { inline } from './markdown.js';

/** Drag data type for moving an existing node. */
export const DRAG_NODE = 'application/x-af-node';

/** Where the palette inserts: a label for the heading and, for containers, the alternative "after it". */
export interface InsertPlace {
    /** e.g. "in section (am Ende)", "nach p", "am Ende der Aufgabe" */
    label: string;
    /** Second place to offer (inside ↔ after a container); switching calls {@link PaletteCallbacks.place}. */
    alternative?: string;
}

/** Callbacks of the {@link InsertPalette}. */
export interface PaletteCallbacks {
    /** Click or Enter on an entry: insert it at the current place. */
    insert(name: string): void;
    /** The user switched to the alternative place. */
    place?(): void;
    /** Closed without inserting (Esc, click outside, focus left). */
    closed?(): void;
}

/**
 * Searchable list of building blocks in a popover at the place of insertion, grouped as in the language reference
 * (item types, text and layout, plane …). Opened by "+" in the preview, the toolbar button or the "+" key;
 * closes after inserting. Fully operable by keyboard: typing filters, ↓/↑ walk the entries, Enter inserts, Esc closes.
 */
export class InsertPalette {
    readonly element: HTMLElement;
    private entries?: PaletteEntry[];
    private readonly heading: HTMLElement;
    private readonly switcher: HTMLButtonElement;
    private readonly search: HTMLInputElement;
    private readonly list: HTMLElement;
    private anchor?: () => DOMRect | undefined;
    private returnFocus?: HTMLElement;

    constructor(mount: HTMLElement, private readonly callbacks: PaletteCallbacks) {
        const doc = mount.ownerDocument;
        this.heading = el(doc, 'h3', { attrs: { id: 'designer-insert-title' } });
        this.switcher = el(doc, 'button', { class: 'designer-insert-switch', attrs: { type: 'button' } });
        this.switcher.addEventListener('click', () => this.callbacks.place?.());
        this.search = el(doc, 'input', { attrs: { type: 'search', placeholder: 'Baustein suchen …', 'aria-label': 'Baustein suchen', spellcheck: 'false' } });
        this.search.addEventListener('input', () => this.render());
        this.list = el(doc, 'div', { class: 'designer-palette-groups' });
        this.element = el(doc, 'div', {
            class: 'designer-palette designer-insert',
            attrs: { role: 'dialog', 'aria-labelledby': 'designer-insert-title', hidden: '' }
        }, el(doc, 'header', {}, this.heading, this.switcher), this.search, this.list);
        this.element.addEventListener('keydown', this.onKeyDown);
        this.element.addEventListener('focusout', e => {
            const next = e.relatedTarget as Node | null;
            if (next && !this.element.contains(next)) this.close(false);
        });
        mount.append(this.element);
    }

    get isOpen(): boolean {
        return !this.element.hidden;
    }

    /** Replaces the entries; re-renders only when they changed (keeps search and focus after a rebuild). */
    setEntries(entries: PaletteEntry[]): void {
        if (JSON.stringify(entries) === JSON.stringify(this.entries)) return;
        this.entries = entries;
        if (this.isOpen) this.render();
    }

    /** Opens at `anchor` (the place in the preview), or updates the place if already open. */
    open(place: InsertPlace, anchor: () => DOMRect | undefined): void {
        this.heading.textContent = `Einfügen ${place.label}`;
        this.switcher.hidden = !place.alternative;
        this.switcher.textContent = place.alternative ? `Stattdessen ${place.alternative}` : '';
        this.anchor = anchor;
        if (!this.isOpen) {
            const active = this.element.ownerDocument.activeElement;
            this.returnFocus = active instanceof HTMLElement && !this.element.contains(active) ? active : undefined;
            this.search.value = '';
            this.render();
            this.element.hidden = false;
            const win = this.element.ownerDocument.defaultView;
            win?.addEventListener('pointerdown', this.onPointerDown, true);
            win?.addEventListener('scroll', this.position, true);
            win?.addEventListener('resize', this.position);
            this.position();
            this.search.focus();
        } else this.position();
    }

    /** Closes; `restore` returns the focus to where it was before opening. */
    close(restore = true): void {
        if (!this.isOpen) return;
        this.element.hidden = true;
        const win = this.element.ownerDocument.defaultView;
        win?.removeEventListener('pointerdown', this.onPointerDown, true);
        win?.removeEventListener('scroll', this.position, true);
        win?.removeEventListener('resize', this.position);
        if (restore) this.returnFocus?.focus({ preventScroll: true });
        this.returnFocus = undefined;
        this.callbacks.closed?.();
    }

    dispose(): void {
        this.close(false);
        this.element.remove();
    }

    /** Below the anchor if there is room, else above; always inside the viewport. */
    private readonly position = (): void => {
        const r = this.anchor?.();
        const win = this.element.ownerDocument.defaultView;
        if (!r || !win) return;
        const s = this.element.style;
        const width = Math.min(this.element.offsetWidth || 320, win.innerWidth - 16);
        const height = this.element.offsetHeight || 360;
        const left = Math.max(8, Math.min(r.left + r.width / 2 - width / 2, win.innerWidth - width - 8));
        const below = r.bottom + 6;
        const top = below + height <= win.innerHeight - 8 ? below : Math.max(8, r.top - height - 6);
        s.left = `${left}px`;
        s.top = `${Math.min(top, Math.max(8, win.innerHeight - height - 8))}px`;
    };

    private readonly onPointerDown = (e: PointerEvent): void => {
        if (!this.element.contains(e.target as Node)) this.close(false);
    };

    private readonly onKeyDown = (e: KeyboardEvent): void => {
        const entries = [...this.list.querySelectorAll<HTMLButtonElement>('button[data-entry]')];
        const index = entries.indexOf(e.target as HTMLButtonElement);
        if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            this.close();
        } else if (e.key === 'Enter' && e.target === this.search) {
            e.preventDefault();
            if (entries[0]) this.callbacks.insert(entries[0].dataset.entry!);
        } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            const next = e.target === this.search ? (e.key === 'ArrowDown' ? 0 : -1) : index + (e.key === 'ArrowDown' ? 1 : -1);
            if (next < 0) this.search.focus();
            else entries[Math.min(next, entries.length - 1)]?.focus();
        }
    };

    private render(): void {
        const doc = this.element.ownerDocument;
        if (!this.entries) {
            this.list.replaceChildren(el(doc, 'p', { class: 'designer-muted', text: 'Bausteine werden geladen …' }));
            return;
        }
        const query = this.search.value.trim().toLowerCase();
        const shown = this.entries.filter(e => !query || [e.name, e.group, e.details ?? e.doc ?? ''].some(t => t.toLowerCase().includes(query)));
        const groups = [...new Set(shown.map(e => e.group))];
        this.list.replaceChildren(...groups.map(group => {
            const details = el(doc, 'details', { class: 'designer-palette-group' }, el(doc, 'summary', { text: group }));
            details.open = query !== '' || group === 'Aufgabentypen' || group === 'Text und Aufbau';
            const items = el(doc, 'div', { class: 'designer-palette-items' });
            for (const entry of shown.filter(e => e.group === group)) {
                const kind = entry.response ? 'task' : entry.own || entry.library ? 'component' : 'element';
                // one line each; the whole description as tooltip
                const button = el(doc, 'button', {
                    class: 'designer-palette-entry',
                    attrs: { type: 'button', 'data-entry': entry.name, title: plain(entry.details ?? entry.doc ?? entry.name) }
                }, icon(doc, entry.icon, kind), el(doc, 'span', { class: 'designer-palette-name', text: entry.name }));
                if (entry.doc) button.append(el(doc, 'span', { class: 'designer-palette-summary' }, ...inline(doc, entry.doc)));
                // a library the document does not include yet: inserting adds the use line
                if (entry.library && !entry.included) button.append(el(doc, 'span', { class: 'designer-palette-use', text: `use ${entry.library}` }));
                button.addEventListener('click', () => this.callbacks.insert(entry.name));
                items.append(button);
            }
            details.append(items);
            return details;
        }));
        if (shown.length === 0) this.list.append(el(doc, 'p', { class: 'designer-muted', text: 'Kein Baustein passt.' }));
    }
}

/** Markdown as plain text for a tooltip: without backticks and stars. */
function plain(text: string): string {
    return text.replace(/[`*]/g, '');
}
