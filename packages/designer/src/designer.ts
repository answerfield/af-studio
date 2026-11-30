import { Overlay, boundsOf, labelOf, parseSrc, type DropTarget, type NodeElement } from './overlay.js';
import { PropertiesPanel, quote } from './properties.js';
import type { DesignerHost, DiagnosticInfo, DropPosition, NodeDescription } from './protocol.js';
import { DRAG_NODE, InsertPalette } from './palette.js';
import { LibrariesSection } from './libraries.js';
import { findEditableText, openInlineEditor } from './inline.js';
import { PointHandles } from './handles.js';
import { DESIGNER_CSS } from './designer-css.js';
import { el } from './dom.js';

/**
 * Visual editor layered over the preview. New building blocks come from a palette that opens at the place of
 * insertion ("+"); the side panel shows the properties of the selection, without one those of the item and its libraries.
 * It never mutates the tree itself: it sends edit intents to the host, the source text changes, the preview rebuilds,
 * and the selection is restored.
 */
export class Designer {
    private readonly overlay: Overlay;
    private readonly panel: PropertiesPanel;
    private readonly path: HTMLElement;
    private readonly palette: InsertPalette;
    private readonly libraries: LibrariesSection;
    /** Announces the outcome of inserting, moving, including. */
    private readonly status: HTMLElement;
    /** Where the open palette inserts, and the alternative it offers (inside ↔ after a container). */
    private insertAt?: { target: DropTarget; alternative?: DropTarget };
    /** The palette's entries may be out of date (loaded when it opens, not on every rebuild). */
    private paletteStale = true;
    private readonly handles: PointHandles;
    /** Description of the selected node (container? points?) */
    private description?: NodeDescription;
    /** Node whose actions the overlay shows; kept across rebuilds so they do not flicker while typing. */
    private actionsFor?: string;
    private pendingOffset?: number;
    private describeToken = 0;

    constructor(private readonly preview: HTMLElement, properties: HTMLElement, private readonly host: DesignerHost) {
        installCss(preview.ownerDocument);
        const doc = preview.ownerDocument;
        // Breadcrumb to the selection; also reaches nodes without their own box (show, for)
        this.path = el(doc, 'nav', { class: 'designer-path', attrs: { 'aria-label': 'Pfad zur Auswahl' } });
        const panelContainer = el(doc, 'div');
        this.status = el(doc, 'p', { class: 'designer-status', attrs: { role: 'status' } });
        this.libraries = new LibrariesSection(el(doc, 'section'), (library, include) => void this.useLibrary(library, include));
        properties.replaceChildren(this.status, this.path, panelContainer, this.libraries.element);
        // fixed over everything; inside the studio so it inherits its theme
        this.palette = new InsertPalette(preview.closest<HTMLElement>('.af-studio') ?? doc.body, {
            insert: name => void this.insert(name),
            place: () => { if (this.insertAt?.alternative) this.showInsert(this.insertAt.alternative, this.insertAt.target); },
            closed: () => { this.insertAt = undefined; this.overlay.showDrop(undefined); }
        });
        this.panel = new PropertiesPanel(panelContainer, {
            edit: intent => host.edit(intent),
            remove: () => { const s = this.overlay.selection; if (s) void this.remove(s); },
            showSource: () => { const n = this.overlay.selection ?? this.root(); const src = n && parseSrc(n); if (src) host.showSource(src); },
            action: kind => { const s = this.overlay.selection; if (s) void host.edit({ kind, node: s.dataset.node }); }
        });
        this.overlay = new Overlay(preview, {
            select: el => this.onSelect(el, true),
            remove: el => void this.remove(el),
            activate: () => this.panel.focusFirst(),
            move: (el, target, position) => void this.moveTo(el.dataset.node, target, position),
            duplicate: el => void host.edit({ kind: 'duplicate', node: el.dataset.node }),
            editText: (el, point) => void this.editText(el, point),
            drawn: () => this.handles?.redraw(),
            insert: () => this.openInsert(),
            showSource: el => { const src = parseSrc(el); if (src) host.showSource(src); }
        });
        this.handles = new PointHandles(this.overlay.toolLayer, preview, (point, x, y) => {
            const s = this.overlay.selection;
            if (s) void host.edit({ kind: 'setPoint', node: s.dataset.node, param: point.param, ...(point.index !== undefined ? { index: point.index } : {}), x, y });
        });
        // Moving by dragging the selection label
        preview.addEventListener('dragover', this.onDragOver);
        preview.addEventListener('dragleave', this.onDragLeave);
        preview.addEventListener('drop', this.onDrop);
    }

    /**
     * Opens the palette at the selection: inside a selected container (offering "after it" instead), otherwise after
     * the selected node; without a selection at the end of the item.
     */
    openInsert(): void {
        const [target, alternative] = this.insertPlaces() ?? [];
        if (target) this.showInsert(target, alternative);
    }

    /** Inserts a building block where the palette is open, else where {@link openInsert} would open it. */
    async insert(name: string): Promise<void> {
        const target = this.insertAt?.target ?? this.insertPlaces()?.[0];
        this.palette.close();
        if (target) await this.create(name, target.el, target.position);
    }

    private insertPlaces(): [DropTarget, DropTarget?] | undefined {
        const root = this.root();
        const selected = this.overlay.selection;
        if (!selected || selected === root) return root ? [{ el: root, position: 'inside' }] : undefined;
        const after: DropTarget = { el: selected, position: 'after' };
        return this.description?.container ? [{ el: selected, position: 'inside' }, after] : [after];
    }

    private showInsert(target: DropTarget, alternative?: DropTarget): void {
        if (this.paletteStale) {
            this.paletteStale = false;
            void this.host.palette().then(entries => this.palette.setEntries(entries), () => this.say('Bausteine nicht verfügbar.'));
        }
        this.insertAt = { target, ...(alternative ? { alternative } : {}) };
        this.overlay.showDrop(target);
        this.palette.open({ label: placeLabel(target), ...(alternative ? { alternative: placeLabel(alternative) } : {}) }, () => {
            const r = boundsOf(this.insertAt?.target.el ?? target.el);
            return r && new DOMRect(r.left, r.bottom, r.width, 0);
        });
    }

    private root(): NodeElement | undefined {
        return this.overlay.nodes().find(n => n.tagName === 'AF-ROOT');
    }

    /** Drops a moved node at a point in the preview: before, after or into what is there. */
    async dropAt(node: string, x: number, y: number): Promise<void> {
        const target = this.overlay.dropTarget(x, y, this.overlay.find(node));
        this.overlay.showDrop(undefined);
        if (target && target.el.dataset.node !== node) await this.moveTo(node, target.el, target.position);
    }

    private async create(name: string, target: NodeElement, position: DropPosition): Promise<void> {
        const result = await this.host.edit({ kind: 'create', callable: name, target: target.dataset.node, position });
        this.say(result.ok ? `${name} eingefügt.` : result.error ?? 'Einfügen nicht möglich.');
    }

    private async moveTo(node: string, target: NodeElement, position: DropPosition): Promise<void> {
        const result = await this.host.edit({ kind: 'moveTo', node, target: target.dataset.node, position });
        if (!result.ok) this.say(result.error ?? 'Verschieben nicht möglich.');
    }

    /** Edits text in place (double-click, F2); falls back to the properties panel if no text matches. */
    private async editText(node: NodeElement, point?: { x: number; y: number }): Promise<void> {
        if (this.overlay.selection !== node) {
            this.overlay.setSelection(node.dataset.node);
            this.onSelect(node, true);
        }
        const description = await this.host.describe(node.dataset.node);
        const text = description && findEditableText(node, description, point);
        if (!text) return this.panel.focusFirst();
        openInlineEditor(this.overlay.toolLayer, this.preview, text, value => {
            void this.host.edit(text.index !== undefined
                ? { kind: 'setListItem', node: node.dataset.node, param: text.param, index: text.index, value: quote(value) }
                : { kind: 'setArgument', node: node.dataset.node, param: text.param, value: quote(value) });
        });
    }

    private readonly onDragOver = (e: DragEvent): void => {
        const types = [...(e.dataTransfer?.types ?? [])];
        if (!types.includes(DRAG_NODE)) return;
        e.preventDefault();
        if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
        // Drag data is unreadable during dragover; a moved node is always the selection
        this.overlay.showDrop(this.overlay.dropTarget(e.clientX, e.clientY, this.overlay.selection));
    };

    private readonly onDragLeave = (e: DragEvent): void => {
        if (!this.preview.contains(e.relatedTarget as Node | null)) this.overlay.showDrop(undefined);
    };

    private readonly onDrop = (e: DragEvent): void => {
        const node = e.dataTransfer?.getData(DRAG_NODE);
        if (!node) return;
        e.preventDefault();
        void this.dropAt(node, e.clientX, e.clientY);
    };

    /** Call after every preview rebuild: updates diagnostics and the palette (new components), restores the selection. */
    refresh(diagnostics: DiagnosticInfo[]): void {
        this.overlay.setDiagnostics(diagnostics);
        // new components appear in the palette: reloaded when it is (or next gets) open
        this.paletteStale = true;
        // the preview's elements are new: an open palette follows its place by node id
        if (this.insertAt) {
            const find = (t: DropTarget) => { const el = this.overlay.find(t.el.dataset.node); return el && { ...t, el }; };
            const target = find(this.insertAt.target), alternative = this.insertAt.alternative && find(this.insertAt.alternative);
            if (target) this.showInsert(target, alternative);
            else this.palette.close(false);
        }
        if (this.pendingOffset !== undefined) {
            const el = this.overlay.nodeStartingAt(this.pendingOffset);
            this.pendingOffset = undefined;
            if (el) {
                this.overlay.setSelection(el.dataset.node);
                this.onSelect(el, true);
                return;
            }
        }
        this.onSelect(this.overlay.selection, false);
    }

    /** Selects the node at a text cursor offset (without notifying the host back). */
    selectFromText(offset: number): void {
        const el = this.overlay.nodeAtOffset(offset);
        if (!el || el.dataset.node === this.overlay.selection?.dataset.node) return;
        this.overlay.setSelection(el.dataset.node);
        this.onSelect(el, false);
    }

    /** After a successful edit: select the node starting at this offset once the preview has rebuilt. */
    selectAfterRebuild(offset: number | undefined): void {
        this.pendingOffset = offset;
    }

    /** The libraries, seen from the item; only while their section is shown (without a selection). */
    private loadLibraries(): void {
        void this.host.libraries().then(libraries => this.libraries.set(libraries), () => this.libraries.set([]));
    }

    private async useLibrary(library: string, include: boolean): Promise<void> {
        const result = await this.host.edit({ kind: 'use', library, include });
        this.say(result.ok ? `${library} ${include ? 'eingebunden' : 'entfernt'}.` : result.error ?? 'Nicht möglich.');
    }

    /** Status message (e.g. a language error after inserting); announced via `role=status`. */
    private say(text: string): void {
        this.status.textContent = text;
    }

    /** Removes listeners and overlay elements. */
    dispose(): void {
        this.preview.removeEventListener('dragover', this.onDragOver);
        this.preview.removeEventListener('dragleave', this.onDragLeave);
        this.preview.removeEventListener('drop', this.onDrop);
        this.handles.clear();
        this.palette.dispose();
        this.overlay.dispose();
        this.panel.show(undefined);
        this.path.replaceChildren();
        this.libraries.element.remove();
        this.status.remove();
    }

    /** Renders the breadcrumb from the item to the selection; each segment selects its node. */
    private renderPath(selected: NodeElement | undefined): void {
        const doc = this.path.ownerDocument;
        const chain: NodeElement[] = [];
        for (let n: HTMLElement | null = selected ?? null; n; n = n.parentElement?.closest<HTMLElement>('[data-node]') ?? null) {
            chain.unshift(n as NodeElement);
        }
        const parts = chain.map((node, i) => {
            const button = el(doc, 'button', { text: labelOf(node), attrs: { type: 'button', 'aria-current': i === chain.length - 1 ? 'true' : undefined } });
            button.addEventListener('click', () => {
                this.overlay.setSelection(node.dataset.node);
                this.onSelect(node, true);
            });
            return button;
        });
        const separated = parts.flatMap((p, i) => i === 0 ? [p] : [el(doc, 'span', { class: 'designer-path-sep', text: '›', attrs: { 'aria-hidden': 'true' } }), p]);
        this.path.replaceChildren(...separated);
        this.path.hidden = parts.length === 0;
    }

    private onSelect(el: NodeElement | undefined, notify: boolean): void {
        if (notify) this.host.selected(el ? { id: el.dataset.node, src: parseSrc(el) } : undefined);
        this.renderPath(el);
        const token = ++this.describeToken;
        // without a selection the panel shows the item itself, with its libraries
        const root = this.root();
        const shown = el ?? root;
        this.libraries.element.hidden = !!el && el !== root;
        if (!this.libraries.element.hidden) this.loadLibraries();
        if (!el) this.handles.clear();
        if (el?.dataset.node !== this.actionsFor) {
            this.actionsFor = el?.dataset.node;
            this.overlay.setActions(undefined);
        }
        if (!shown) {
            this.description = undefined;
            this.panel.show(undefined);
            return;
        }
        const own = this.overlay.diagnosticsByNode().get(shown) ?? [];
        void this.host.describe(shown.dataset.node).then(description => {
            if (token !== this.describeToken) return;
            this.description = el ? description : undefined;
            this.panel.show(description, own);
            if (el) this.handles.show(el, description?.points);
            if (el) this.overlay.setActions({ duplicate: !!description?.actions?.includes('duplicate'), remove: !!description?.removable });
        });
    }

    private async remove(el: NodeElement): Promise<void> {
        const result = await this.host.edit({ kind: 'delete', node: el.dataset.node });
        if (result.ok) {
            this.overlay.setSelection(undefined);
            this.onSelect(undefined, true);
        }
    }
}

/** The place in words, for the palette's heading: "in section (am Ende)", "nach p", "am Ende der Aufgabe". */
function placeLabel(target: DropTarget): string {
    if (target.el.tagName === 'AF-ROOT') return 'am Ende der Aufgabe';
    const name = labelOf(target.el);
    return target.position === 'inside' ? `in ${name} (am Ende)` : target.position === 'after' ? `nach ${name}` : `vor ${name}`;
}

function installCss(doc: Document): void {
    if (doc.getElementById('af-designer-css')) return;
    doc.head.append(el(doc, 'style', { text: DESIGNER_CSS, attrs: { id: 'af-designer-css' } }));
}
