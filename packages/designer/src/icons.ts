/**
 * The symbols a doc comment can name with `@icon`: one set for all building blocks, so that libraries stay plain `.af`
 * files and everything looks alike. 16 × 16, lines in the current text colour; `•` marks filled shapes.
 */
const ICONS: Readonly<Record<string, string>> = {
    // text and layout
    text: '<path d="M3 3h10M8 3v10"/>',
    paragraph: '<path d="M2 4h12M2 7h12M2 10h12M2 13h8"/>',
    heading: '<path d="M3 3v10M11 3v10M3 8h8"/>',
    page: '<rect x="3" y="1.5" width="10" height="13" rx="1"/><path d="M5.5 5h5M5.5 8h5M5.5 11h3"/>',
    columns: '<rect x="2" y="3" width="5" height="10" rx="1"/><rect x="9" y="3" width="5" height="10" rx="1"/>',
    group: '<rect x="2" y="2" width="12" height="12" rx="2" stroke-dasharray="2 1.5"/><path d="M5 6h6M5 10h6"/>',
    box: '<rect x="2" y="3" width="12" height="10" rx="2"/><path d="M5 8h6"/>',
    list: '<path d="M6 4h8M6 8h8M6 12h8"/><circle class="fill" cx="3" cy="4" r="1"/><circle class="fill" cx="3" cy="8" r="1"/><circle class="fill" cx="3" cy="12" r="1"/>',
    document: '<path d="M4 1.5h6l3 3v10H4z"/><path d="M10 1.5v3h3M6 8h5M6 11h5"/>',
    table: '<rect x="2" y="3" width="12" height="10" rx="1"/><path d="M2 6.5h12M7 3v10"/>',
    lines: '<path d="M5.5 4h8.5M5.5 8h8.5M5.5 12h8.5M2 3.5v1M2 7.5v1M2 11.5v1"/>',
    image: '<rect x="2" y="3" width="12" height="10" rx="1"/><path d="M2 11l3.5-3.5 3 3 2-2 3.5 3.5"/><circle cx="10.5" cy="6" r="1"/>',
    formula: '<path d="M12 3H4.5l4 5-4 5H12"/>',
    // flow and media
    show: '<path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z"/><circle cx="8" cy="8" r="2"/>',
    flow: '<path d="M2 8h10M9 5l3 3-3 3"/>',
    timer: '<circle cx="8" cy="9" r="5.5"/><path d="M8 9V6M6.5 1.5h3"/>',
    audio: '<path d="M2 6h3l4-3v10l-4-3H2z"/><path d="M11 5.5a3.5 3.5 0 0 1 0 5"/>',
    video: '<rect x="1.5" y="4" width="9" height="8" rx="1"/><path d="M10.5 7l4-2v6l-4-2"/>',
    // item types
    task: '<rect x="2" y="2" width="12" height="12" rx="2"/><path d="M6 6.5a2 2 0 1 1 2.5 1.9v1.1M8.5 11.5v.5"/>',
    gap: '<path d="M2 11h12"/><path d="M5 8.5V4.5"/>',
    number: '<path d="M6 3l-1 10M11 3l-1 10M3.5 6h10M2.5 10h10"/>',
    freetext: '<rect x="2" y="2" width="12" height="12" rx="1"/><path d="M4.5 5.5h7M4.5 8h7M4.5 10.5h4"/>',
    check: '<rect x="2.5" y="2.5" width="11" height="11" rx="2"/><path d="M5 8l2 2 4-4"/>',
    choice: '<circle cx="4" cy="5" r="2"/><circle class="fill" cx="4" cy="5" r=".9"/><circle cx="4" cy="11" r="2"/><path d="M8 5h6M8 11h6"/>',
    select: '<rect x="2" y="4.5" width="12" height="7" rx="1"/><path d="M9.5 7l1.5 2 1.5-2"/>',
    button: '<rect x="2" y="4.5" width="12" height="7" rx="3.5"/>',
    tabs: '<path d="M2 13V5h4V3h4v2h4v8z"/>',
    mark: '<ellipse cx="8" cy="8" rx="6.5" ry="4"/><path d="M5 8h6"/>',
    match: '<circle cx="3" cy="4" r="1.5"/><circle cx="3" cy="12" r="1.5"/><circle cx="13" cy="4" r="1.5"/><circle cx="13" cy="12" r="1.5"/><path d="M4.5 4.5l7 7M4.5 11.5l7-7"/>',
    matrix: '<rect x="2" y="2" width="12" height="12" rx="1"/><path d="M2 6h12M2 10h12M6 2v12M10 2v12"/>',
    // plane and geometry
    plane: '<path d="M3 13V2M3 13h11M1.5 3.5L3 2l1.5 1.5M12.5 11.5L14 13l-1.5 1.5"/>',
    point: '<circle class="fill" cx="8" cy="8" r="2"/><path d="M8 2v3M8 11v3M2 8h3M11 8h3"/>',
    polygon: '<path d="M3 12l3-8 7 3-2 6z"/>',
    line: '<path d="M2 14L14 2"/>',
    segment: '<path d="M4 12l8-8"/><circle class="fill" cx="4" cy="12" r="1.5"/><circle class="fill" cx="12" cy="4" r="1.5"/>',
    circle: '<circle cx="8" cy="8" r="5.5"/>',
    sector: '<circle cx="8" cy="8" r="5.5"/><path class="fill" d="M8 8V2.5A5.5 5.5 0 0 1 13.5 8z"/>',
    angle: '<path d="M3 13h11M3 13L11 4"/><path d="M8 13a5 5 0 0 0-1.6-3.7"/>',
    tick: '<path d="M2 10h12M8 6v8"/>',
    ruler: '<path d="M2 10l8-8 4 4-8 8z"/><path d="M5 7l1.5 1.5M7 5l1.5 1.5M9 3l1.5 1.5"/>',
    setsquare: '<path d="M2 14V3l11 11z"/><path d="M5 11h2.5V8.5"/>',
    grid: '<circle class="fill" cx="4" cy="4" r="1"/><circle class="fill" cx="8" cy="4" r="1"/><circle class="fill" cx="12" cy="4" r="1"/><circle class="fill" cx="4" cy="8" r="1"/><circle class="fill" cx="8" cy="8" r="1"/><circle class="fill" cx="12" cy="8" r="1"/><circle class="fill" cx="4" cy="12" r="1"/><circle class="fill" cx="8" cy="12" r="1"/><circle class="fill" cx="12" cy="12" r="1"/>',
    chart: '<path d="M2 14h12M4 14V9M8 14V5M12 14V7"/>',
    // general symbols by kind, for building blocks without @icon
    element: '<path d="M5 4L2 8l3 4M11 4l3 4-3 4"/>',
    component: '<path d="M8 1.5l6 3.25v6.5L8 14.5 2 11.25v-6.5z"/><path d="M2 4.75l6 3.25 6-3.25M8 8v6.5"/>'
};

/** Names of all symbols, e.g. for checking `@icon`. */
export const ICON_NAMES: readonly string[] = Object.keys(ICONS);

/**
 * The symbol `name` as inline SVG, hidden from screen readers (the entry's name says what it is); an unknown or missing
 * name falls back to `fallback`.
 */
export function icon(doc: Document, name: string | undefined, fallback: 'task' | 'element' | 'component'): SVGSVGElement {
    const svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 16 16');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('class', 'designer-icon');
    svg.innerHTML = ICONS[name ?? ''] ?? ICONS[fallback];
    return svg;
}

/** Symbols of the editor's own actions; not available to `@icon`. */
const ACTIONS = {
    // lines of text with the cursor at a place: "show me where this is written"
    source: '<path d="M2 3.5h12M2 7h7M2 10.5h5M2 14h12"/><path d="M11.5 5.5v5.5M10.25 5.5h2.5M10.25 11h2.5"/>',
    duplicate: '<rect x="5.5" y="5.5" width="8.5" height="8.5" rx="1.5"/><path d="M10.5 5.5V3.5A1.5 1.5 0 0 0 9 2H3.5A1.5 1.5 0 0 0 2 3.5V9a1.5 1.5 0 0 0 1.5 1.5h2"/>',
    remove: '<path d="M2.5 4h11M6 4V2.5h4V4M4 4l.7 9.5h6.6L12 4M6.8 6.5v4.5M9.2 6.5v4.5"/>'
} as const;

/** Symbol of an editor action as inline SVG, hidden from screen readers (the button's label says what it does). */
export function actionIcon(doc: Document, name: keyof typeof ACTIONS): SVGSVGElement {
    const svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 16 16');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('class', 'designer-icon');
    svg.innerHTML = ACTIONS[name];
    return svg;
}

/** A button showing only an action symbol; label for screen readers and as tooltip. */
export function iconButton(doc: Document, name: keyof typeof ACTIONS, label: string, onClick: () => void, variant?: string): HTMLButtonElement {
    const button = doc.createElement('button');
    button.type = 'button';
    button.className = `designer-icon-button${variant ? ` ${variant}` : ''}`;
    button.setAttribute('aria-label', label);
    button.title = label;
    button.append(actionIcon(doc, name));
    button.addEventListener('click', onClick);
    return button;
}
