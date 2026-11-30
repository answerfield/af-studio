import type { NeedsProfile } from '@answerfield/runtime-core';

type Change = (p: NeedsProfile) => NeedsProfile;

/** A switch of the needs profile: label, group, current state and how to set it. */
interface Toggle {
    label: string;
    get(p: NeedsProfile): boolean;
    set(p: NeedsProfile, on: boolean): NeedsProfile;
}

const SCALES = [1, 1.5, 2, 3];

const DISPLAY: Toggle[] = [
    { label: 'Kontrast', get: p => p.display?.contrast === 'high', set: (p, v) => ({ ...p, display: { ...p.display, contrast: v ? 'high' : 'normal' } }) },
    { label: 'Umbruch', get: p => p.display?.reflow === true, set: (p, v) => ({ ...p, display: { ...p.display, reflow: v } }) }
];

const AIDS: Toggle[] = [
    { label: 'Beschreibungen', get: p => p.content?.extended_descriptions === true, set: (p, v) => ({ ...p, content: { ...p.content, extended_descriptions: v } }) },
    { label: 'Vorlesen', get: p => p.content?.read_aloud === 'on_demand', set: (p, v) => ({ ...p, content: { ...p.content, read_aloud: v ? 'on_demand' : 'off' } }) },
    { label: 'Fokus', get: p => p.display?.focus_emphasis === true, set: (p, v) => ({ ...p, display: { ...p.display, focus_emphasis: v } }) },
    {
        label: 'Taster', get: p => p.interaction?.switch_access !== undefined, set: (p, v) => {
            const { switch_access: _, ...interaction } = p.interaction ?? {};
            return { ...p, interaction: v ? { ...interaction, switch_access: { mode: 'step' } } : interaction };
        }
    }
];

/** Language levels; they exclude each other. */
const LANGUAGES = [
    { label: 'Standard', simple: false, easy: false },
    { label: 'Einfache Sprache', simple: true, easy: false },
    { label: 'Leichte Sprache', simple: false, easy: true }
];

/**
 * The needs profile behind one toolbar button: it counts the active adjustments (and names them as tooltip),
 * a popover holds the switches grouped by display, language and aids. Keyboard: Esc closes, focus returns to the button.
 */
export class ProfileMenu {
    private readonly button: HTMLButtonElement;
    private readonly popover: HTMLElement;
    private reset?: HTMLButtonElement;

    constructor(container: HTMLElement, private readonly profile: () => NeedsProfile, private readonly change: (change: Change) => void) {
        const doc = container.ownerDocument;
        this.button = doc.createElement('button');
        this.button.type = 'button';
        this.button.className = 'studio-profile-button';
        this.button.setAttribute('aria-expanded', 'false');
        this.button.setAttribute('aria-controls', 'studio-profile-popover');
        this.button.addEventListener('click', () => this.popover.hidden ? this.open() : this.close());
        this.popover = doc.createElement('div');
        this.popover.id = 'studio-profile-popover';
        this.popover.className = 'studio-profile-popover';
        this.popover.setAttribute('role', 'dialog');
        this.popover.setAttribute('aria-label', 'Anpassungen');
        this.popover.hidden = true;
        this.popover.addEventListener('keydown', e => {
            if (e.key !== 'Escape') return;
            e.preventDefault();
            this.close();
            this.button.focus();
        });
        container.replaceChildren(this.button, this.popover);
        this.update();
    }

    private open(): void {
        this.render();
        this.popover.hidden = false;
        this.button.setAttribute('aria-expanded', 'true');
        this.popover.querySelector<HTMLElement>('select, input')?.focus();
        this.popover.ownerDocument.addEventListener('pointerdown', this.onPointerDown, true);
    }

    private close(): void {
        this.popover.hidden = true;
        this.button.setAttribute('aria-expanded', 'false');
        this.popover.ownerDocument.removeEventListener('pointerdown', this.onPointerDown, true);
    }

    private readonly onPointerDown = (e: PointerEvent): void => {
        const target = e.target as Node;
        if (!this.popover.contains(target) && !this.button.contains(target)) this.close();
    };

    private set(change: Change): void {
        this.change(change);
        this.update();
    }

    /** Button: count of active adjustments, their names as tooltip, highlighted when any is active. */
    private update(): void {
        const active = activeAdjustments(this.profile());
        this.button.textContent = active.length > 0 ? `Anpassungen · ${active.length}` : 'Anpassungen';
        this.button.title = active.length > 0 ? `Aktiv: ${active.join(', ')}` : 'Bedarfsprofil: Darstellung, Sprache, Hilfen';
        this.button.toggleAttribute('data-active', active.length > 0);
        if (this.reset) this.reset.disabled = active.length === 0;
    }

    private render(): void {
        const doc = this.popover.ownerDocument;
        const p = this.profile();
        const group = (legend: string, ...controls: HTMLElement[]) => {
            const fieldset = doc.createElement('fieldset');
            const title = doc.createElement('legend');
            title.textContent = legend;
            fieldset.append(title, ...controls);
            return fieldset;
        };
        const label = (input: HTMLElement, text: string) => {
            const wrapper = doc.createElement('label');
            wrapper.append(input, ` ${text}`);
            return wrapper;
        };
        const toggle = (t: Toggle) => {
            const input = doc.createElement('input');
            input.type = 'checkbox';
            input.checked = t.get(p);
            input.addEventListener('change', () => this.set(q => t.set(q, input.checked)));
            return label(input, t.label);
        };

        const zoom = doc.createElement('select');
        zoom.setAttribute('aria-label', 'Vergrößerung');
        for (const scale of SCALES) {
            const option = doc.createElement('option');
            option.value = String(scale);
            option.textContent = `${scale * 100} %`;
            option.selected = (p.display?.scale ?? 1) === scale;
            zoom.append(option);
        }
        zoom.addEventListener('change', () => this.set(q => ({ ...q, display: { ...q.display, scale: Number(zoom.value) } })));
        const zoomLabel = doc.createElement('label');
        zoomLabel.append('Zoom ', zoom);

        const languages = LANGUAGES.map(l => {
            const input = doc.createElement('input');
            input.type = 'radio';
            input.name = 'studio-language';
            input.checked = (p.content?.simple_language === true) === l.simple && (p.content?.easy_language === true) === l.easy;
            input.addEventListener('change', () => this.set(q => ({ ...q, content: { ...q.content, simple_language: l.simple, easy_language: l.easy } })));
            return label(input, l.label);
        });

        const reset = doc.createElement('button');
        reset.type = 'button';
        reset.textContent = 'Alle zurücksetzen';
        this.reset = reset;
        reset.disabled = activeAdjustments(p).length === 0;
        reset.addEventListener('click', () => {
            this.set(() => ({}));
            this.render();
            this.popover.querySelector<HTMLElement>('select')?.focus();
        });
        const footer = doc.createElement('div');
        footer.className = 'studio-profile-footer';
        footer.append(reset);

        this.popover.replaceChildren(
            group('Darstellung', zoomLabel, ...DISPLAY.map(toggle)),
            group('Sprache', ...languages),
            group('Hilfen', ...AIDS.map(toggle)),
            footer);
    }
}

/** Names of the adjustments that differ from the default, e.g. ["Zoom 150 %", "Einfache Sprache"]. */
export function activeAdjustments(p: NeedsProfile): string[] {
    const scale = p.display?.scale ?? 1;
    const language = LANGUAGES.find(l => l.label !== 'Standard'
        && (p.content?.simple_language === true) === l.simple && (p.content?.easy_language === true) === l.easy);
    return [
        ...(scale !== 1 ? [`Zoom ${scale * 100} %`] : []),
        ...DISPLAY.filter(t => t.get(p)).map(t => t.label),
        ...(language ? [language.label] : []),
        ...AIDS.filter(t => t.get(p)).map(t => t.label)
    ];
}
