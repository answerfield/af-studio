import type { CodingDescription, ConditionValue, DiagnosticInfo, EditIntent, EditOutcome, NodeDescription, ParamDescription, ValueDescription } from './protocol.js';
import { el } from './dom.js';
import { markdown } from './markdown.js';
import { iconButton } from './icons.js';

/** Callbacks of the {@link PropertiesPanel}. */
export interface PropertiesCallbacks {
    /** Applies an edit to the source text. */
    edit(intent: EditIntent): Promise<EditOutcome>;
    /** Deletes the selected node. */
    remove(): void;
    /** Reveals the selected node in the text editor. */
    showSource(): void;
    /** Extra actions offered by the node description (duplicate, add column, extract a component). */
    action?(kind: 'duplicate' | 'addColumn' | 'extract'): void;
}

type ListItem = { kind: 'text' | 'number' | 'expression'; value: string };

const NUMBER = /^-?\d+(\.\d+)?(\s*\/\s*\d+)?$/;
const SIZE = /^\d+(\.\d+)?(em|rem|px|ch|%)$/;
const DURATION = /^\d+(\.\d+)?(ms|s|min)$/;
/** Types whose values are typed as plain text; others without a form control become expressions. */
const TEXT = ['Text', 'Content'];
/** Labels of the parameters of `code(…)` in its card. */
const CASE_LABELS: Record<string, string> = { code: 'Code', label: 'Bezeichnung', score: 'Score', feedback: 'Rückmeldung beim Üben' };
/** Example values for expression fields by type, shown as placeholder. */
const EXAMPLES: Record<string, string> = { Point: 'z. B. (2 | 3)', Set: 'z. B. {1, 2}', Interval: 'z. B. 1 .. 5' };

/**
 * Properties panel generated from the signature of the selected node.
 * Each commit (Enter, leaving a field, picking an option) is exactly one text edit.
 */
export class PropertiesPanel {
    constructor(private readonly container: HTMLElement, private readonly callbacks: PropertiesCallbacks) {
        container.classList.add('designer-properties');
        this.renderEmpty();
    }

    /** Renders the form for a node description with its own diagnostics; `undefined` shows an empty state. */
    show(description: NodeDescription | undefined, diagnostics: DiagnosticInfo[] = []): void {
        // Keep focus when the same node is described again after a rebuild
        const focused = this.container.ownerDocument.activeElement as HTMLElement | null;
        const focusKey = this.container.contains(focused) ? focused?.dataset.field : undefined;
        if (!description) {
            this.renderEmpty();
            return;
        }
        const doc = this.container.ownerDocument;
        // frequent actions as symbols (also on the selection in the preview), rarer ones in words
        const actions = el(doc, 'div', { class: 'designer-actions' }, iconButton(doc, 'source', 'In der Quelle anzeigen', () => this.callbacks.showSource()));
        if (description.actions?.includes('duplicate')) actions.append(iconButton(doc, 'duplicate', 'Duplizieren (Strg+D)', () => this.callbacks.action?.('duplicate')));
        if (description.removable) actions.append(iconButton(doc, 'remove', 'Entfernen (Entf)', () => this.callbacks.remove(), 'danger'));
        if (description.actions?.includes('addColumn')) actions.append(this.button('Spalte hinzufügen', () => this.callbacks.action?.('addColumn')));
        if (description.actions?.includes('extract')) actions.append(this.button('Als Komponente herausziehen', () => this.callbacks.action?.('extract')));
        const title = description.binding ? `${description.label} · ${description.binding}` : description.label;

        const parts: HTMLElement[] = [el(doc, 'header', {}, el(doc, 'h3', { text: title }), actions)];
        if (description.doc) parts.push(el(doc, 'div', { class: 'designer-doc' }, ...markdown(doc, description.doc)));
        if (description.reference) {
            parts.push(el(doc, 'p', { class: 'designer-reference' }, el(doc, 'a', {
                text: 'In der Referenz ↗', attrs: { href: description.reference, target: '_blank', rel: 'noopener', title: description.reference }
            })));
        }
        if (diagnostics.length > 0) {
            parts.push(el(doc, 'ul', { class: 'designer-diagnostics' }, ...diagnostics.map(d => el(doc, 'li', { class: d.severity, text: d.message }))));
        }
        if (description.params.length === 0) parts.push(el(doc, 'p', { class: 'designer-muted', text: 'Keine Eigenschaften.' }));
        for (const param of description.params) parts.push(this.field(description, param));
        if (description.coding) parts.push(this.coding(description, description.coding));
        if (description.meta || description.metaSchemas) parts.push(this.metadata(description));
        this.container.replaceChildren(...parts);
        if (focusKey) this.container.querySelector<HTMLElement>(`[data-field="${CSS.escape(focusKey)}"]`)?.focus();
    }

    /** Focuses the first field (Enter in the overlay). */
    focusFirst(): void {
        this.container.querySelector<HTMLElement>('input, select, textarea, button.designer-add')?.focus();
    }

    // --- Metadata ------------------------------------------------------------------------------

    /** Metadata of an item or booklet: per schema its fields and a remove button, then a choice to add a schema. */
    private metadata(owner: NodeDescription): HTMLElement {
        const doc = this.container.ownerDocument;
        const section = el(doc, 'section', { class: 'designer-meta', attrs: { 'aria-label': 'Metadaten' } }, el(doc, 'h4', { text: 'Metadaten' }));
        for (const meta of owner.meta ?? []) {
            const remove = this.button('Entfernen', () => void this.callbacks.edit({ kind: 'delete', node: meta.id }), 'danger');
            remove.setAttribute('aria-label', `Metadaten ${meta.label} entfernen`);
            section.append(el(doc, 'fieldset', {},
                el(doc, 'legend', {}, el(doc, 'span', { text: meta.label }), remove),
                ...(meta.doc ? [el(doc, 'div', { class: 'designer-doc' }, ...markdown(doc, meta.doc))] : []),
                ...meta.params.map(param => this.field(meta, param))));
        }
        if (owner.metaSchemas && owner.metaSchemas.length > 0) {
            const select = el(doc, 'select', { attrs: { 'aria-label': 'Schema für Metadaten' } },
                ...owner.metaSchemas.map(name => this.option(name, name, false, false)));
            const add = this.button('Metadaten hinzufügen', () =>
                void this.callbacks.edit({ kind: 'create', callable: select.value, target: owner.id, position: 'inside' }), 'designer-add');
            section.append(el(doc, 'div', { class: 'designer-actions' }, select, add));
        }
        return section;
    }

    // --- Coding --------------------------------------------------------------------------------

    /**
     * Coding rule of a response: its form (right/wrong or own codes), the condition as choices where possible,
     * each code as a card, practice feedback folded away.
     */
    private coding(owner: NodeDescription, coding: CodingDescription): HTMLElement {
        const doc = this.container.ownerDocument;
        const section = el(doc, 'section', { class: 'designer-coding', attrs: { 'aria-label': 'Kodierung' } });
        const title = el(doc, 'div', { class: 'designer-coding-title' }, el(doc, 'h4', { text: 'Kodierung' }));
        const head = el(doc, 'header', {}, title);
        section.append(head);
        const setRule = (value: string) => this.callbacks.edit({ kind: 'setArgument', node: owner.id, param: '#coding', value });
        if (coding.elsewhere) {
            section.append(el(doc, 'p', { class: 'designer-muted', text: `Steht in ${coding.elsewhere}; dort bearbeiten.` }),
                el(doc, 'pre', { class: 'designer-code' }, el(doc, 'code', { text: coding.text ?? '' })));
            return section;
        }
        const message = el(doc, 'div', { class: 'designer-error', attrs: { role: 'alert' } });
        const run = async (intent: EditIntent) => {
            message.textContent = '';
            const result = await this.callbacks.edit(intent);
            if (!result.ok) message.textContent = result.error ?? 'Änderung nicht möglich';
        };
        if (coding.form !== 'other') {
            const forms = el(doc, 'div', { class: 'designer-segmented', attrs: { role: 'group', 'aria-label': 'Art der Regel' } });
            for (const [form, text] of [['correct', 'richtig/falsch'], ['codes', 'eigene Codes']] as const) {
                const button = this.button(text, () => void run({ kind: 'codingForm', node: owner.id, form }));
                button.setAttribute('aria-pressed', String(coding.form === form));
                forms.append(button);
            }
            head.append(forms);
        }
        // only this response's line in the coding block; the other responses keep theirs
        if (coding.form !== 'none') title.append(iconButton(doc, 'remove', 'Kodierung dieser Antwort entfernen', () => void setRule(''), 'danger'));
        section.append(message);

        if (coding.form === 'none') {
            section.append(el(doc, 'p', { class: 'designer-muted', text: 'Noch keine Regel. Eine Art oben wählen oder einen Vorschlag übernehmen:' }));
            const list = el(doc, 'div', { class: 'designer-suggestions' });
            for (const s of coding.suggestions) {
                const button = this.button(s.label ?? s.value, () => void setRule(s.value));
                button.title = s.value;
                list.append(button);
            }
            section.append(list);
        } else if (coding.form === 'other' || !coding.rule) {
            section.append(this.codeArea(`designer-${owner.id}-coding`.replace(/[^\w-]/g, '_'), 'Regel', coding.text ?? '', text => setRule(text)));
        } else if (coding.form === 'correct') {
            const rule = coding.rule;
            const when = rule.params.find(p => p.name === 'when');
            if (when) section.append(this.conditionField(rule, when, 'Richtig, wenn'));
            section.append(this.practice(rule, rule.params.filter(p => p.name !== 'when'), 'Rückmeldung beim Üben'));
        } else {
            const rule = coding.rule;
            (coding.cases ?? []).forEach((c, index) => {
                const value = (name: string) => c.params.find(p => p.name === name)?.value;
                const number = value('code'), label = value('label');
                const title = `Code ${number?.kind === 'number' ? number.text : '?'}${label?.kind === 'text' ? ` · ${label.value}` : ''}`;
                const caseAction = (action: 'up' | 'duplicate' | 'remove') => () => void run({ kind: 'codeCase', node: rule.id, action, index });
                const up = this.button('↑', caseAction('up'));
                up.title = 'Nach oben';
                up.setAttribute('aria-label', `${title} nach oben`);
                up.disabled = index === 0;
                const card = el(doc, 'fieldset', { class: 'designer-code-case' },
                    el(doc, 'legend', {}, el(doc, 'span', { text: title }),
                        el(doc, 'span', { class: 'designer-actions' }, up,
                            iconButton(doc, 'duplicate', `${title} duplizieren`, caseAction('duplicate')),
                            iconButton(doc, 'remove', `${title} entfernen`, caseAction('remove'), 'danger'))));
                // number, label and score in one row; no help texts, the card explains itself
                const head = ['code', 'label', 'score'];
                card.append(el(doc, 'div', { class: 'designer-code-head' },
                    ...c.params.filter(p => head.includes(p.name)).map(p => this.field(c, { ...p, label: CASE_LABELS[p.name] ?? p.label }, true))));
                for (const param of c.params.filter(p => !head.includes(p.name))) {
                    card.append(param.name === 'when' ? this.conditionField(c, param, 'Gilt, wenn')
                        : this.field(c, { ...param, label: CASE_LABELS[param.name] ?? param.label }, true));
                }
                section.append(card);
            });
            const add = this.button('+ Code', () => void run({ kind: 'codeCase', node: rule.id, action: 'add', index: (coding.cases?.length ?? 0) - 1 }), 'designer-add');
            section.append(add, el(doc, 'p', { class: 'designer-help', text: 'Der erste zutreffende Code gilt; trifft keiner zu, Code 0 „falsch“.' }));
            section.append(this.practice(rule, rule.params, 'Üben: sonst, Tipps, Lösung'));
        }
        return section;
    }

    /** Feedback while practising (not part of the coding), folded away. */
    private practice(node: NodeDescription, params: ParamDescription[], title: string): HTMLElement {
        const doc = this.container.ownerDocument;
        const given = params.filter(p => p.value !== undefined).length;
        const details = el(doc, 'details', { class: 'designer-practice' },
            el(doc, 'summary', { text: `${title}${given > 0 ? ` (${given})` : ''}` }));
        for (const param of params) details.append(this.field(node, param));
        return details;
    }

    /** Condition of a coding: as choices where the language recognized one (options, spellings, number), else as an expression. */
    private conditionField(node: NodeDescription, param: ParamDescription, label: string): HTMLElement {
        const doc = this.container.ownerDocument;
        const id = `designer-${node.id}-when`.replace(/[^\w-]/g, '_');
        const message = el(doc, 'div', { class: 'designer-error', attrs: { role: 'alert' } });
        const commit = async (value: string, invalid?: string) => {
            message.textContent = invalid ?? '';
            if (invalid) return;
            const result = await this.callbacks.edit({ kind: 'setArgument', node: node.id, param: 'when', value });
            if (!result.ok) message.textContent = result.error ?? 'Änderung nicht möglich';
        };
        const text = valueText(param.value);
        const expression = this.codeArea(param.condition ? `${id}-expr` : id, label, text, value => commit(value === '' ? 'false' : value));
        const wrapper = el(doc, 'div', { class: 'designer-field designer-condition' });
        if (!param.condition) {
            wrapper.append(el(doc, 'label', { text: label, attrs: { for: id } }), expression, message);
            return wrapper;
        }
        const c = param.condition;
        wrapper.append(el(doc, 'label', { text: label, attrs: { for: id } }), this.conditionControl(id, c, commit), message,
            el(doc, 'details', { class: 'designer-as-expression' }, el(doc, 'summary', { text: 'als Ausdruck' }), expression));
        return wrapper;
    }

    private conditionControl(id: string, c: ConditionValue, commit: (value: string, invalid?: string) => Promise<void>): HTMLElement {
        const doc = this.container.ownerDocument;
        switch (c.kind) {
            case 'options': {
                const group = el(doc, 'div', { class: 'designer-options', attrs: { id, role: c.multiple ? 'group' : 'radiogroup' } });
                const inputs = c.options.map((text, i) => {
                    const input = el(doc, 'input', { attrs: { type: c.multiple ? 'checkbox' : 'radio', name: id, value: String(i + 1) } });
                    input.checked = c.selected.includes(i + 1);
                    group.append(el(doc, 'label', {}, input, doc.createTextNode(` ${text}`)));
                    return input;
                });
                group.addEventListener('change', () => {
                    const selected = inputs.filter(i => i.checked).map(i => c.byText ? quote(c.options[Number(i.value) - 1]) : i.value);
                    void commit(c.set ? `${c.response} == {${selected.join(', ')}}` : `${c.response} == ${selected[0] ?? 0}`);
                });
                return group;
            }
            case 'spellings': {
                const param: ParamDescription = { name: 'when', label: 'Schreibweise', type: 'List<Text>', required: false };
                return this.listField(id, param, c.values.map(value => ({ kind: 'text', value })), false, undefined, items => commit(items.length === 0
                    ? 'false' : `normalize(${c.response}) in {${items.map(i => quote(i.value)).join(', ')}}`));
            }
            case 'number': {
                const input = this.input(id, c.value, 'z. B. 3/4');
                this.onCommit(input, () => {
                    const value = input.value.trim().replace(/\s+/g, '');
                    void commit(`${c.response} == ${value}`, NUMBER.test(value) ? undefined : 'Zahl oder Bruch erwartet, z. B. 3 oder 3/4');
                });
                return input;
            }
        }
    }

    /** Multi-line expression in code font; Enter commits, Shift+Enter starts a new line. */
    private codeArea(id: string, label: string, text: string, apply: (text: string) => Promise<unknown>): HTMLTextAreaElement {
        const area = el(this.container.ownerDocument, 'textarea', { class: 'designer-expression', attrs: { id, spellcheck: 'false', 'aria-label': label } });
        area.value = text;
        area.rows = Math.min(8, Math.max(2, text.split('\n').length));
        area.title = 'Ausdruck – wird wie im Text eingegeben; Umschalt+Enter für eine neue Zeile';
        this.onCommit(area, () => { if (area.value.trim() !== text) void apply(area.value.trim()); });
        return area;
    }

    // --- Fields -------------------------------------------------------------------------------

    private field(node: NodeDescription, param: ParamDescription, compact = false): HTMLElement {
        const doc = this.container.ownerDocument;
        const id = `designer-${node.id}-${param.name}`.replace(/[^\w-]/g, '_');
        const label = el(doc, 'label', { text: param.label, attrs: { for: id } });
        if (param.required) label.append(el(doc, 'span', { class: 'designer-required', text: ' *', attrs: { title: 'Pflichtangabe' } }));
        label.append(el(doc, 'span', { class: 'designer-type', text: param.type }));

        const message = el(doc, 'div', { class: 'designer-error', attrs: { role: 'alert' } });
        const commit = async (intent: EditIntent | undefined, invalid?: string) => {
            message.textContent = invalid ?? '';
            if (!intent || invalid) return;
            const result = await this.callbacks.edit(intent);
            if (!result.ok) message.textContent = result.error ?? 'Änderung nicht möglich';
        };
        const set = (value: string) => ({ kind: 'setArgument', node: node.id, param: param.name, value }) as EditIntent;
        // Optional pseudo-parameters (doc, response type, coding) are cleared with an empty value
        const unset = param.required ? undefined
            : param.name.startsWith('#') ? (param.name === '#title' ? undefined : set(''))
            : { kind: 'removeArgument', node: node.id, param: param.name } as EditIntent;

        const control = this.control(param, id, set, unset, commit, compact);
        control.dataset.field = param.name;
        const wrapper = el(doc, 'div', { class: 'designer-field' }, label, control, message);
        if (param.doc && !compact) wrapper.append(el(doc, 'div', { class: 'designer-help' }, ...markdown(doc, param.doc)));
        if (compact && param.doc) wrapper.title = param.doc.replace(/[`*]/g, '');
        return wrapper;
    }

    private control(
        param: ParamDescription, id: string,
        set: (value: string) => EditIntent, unset: EditIntent | undefined,
        commit: (intent: EditIntent | undefined, invalid?: string) => Promise<void>,
        compact = false
    ): HTMLElement {
        const doc = this.container.ownerDocument;
        const value = param.value;
        const base = param.type.replace(/\?$/, '');
        const placeholder = param.default !== undefined ? (compact ? param.default : `Standard: ${param.default}`) : param.required || compact ? '' : 'nicht gesetzt';

        // Expressions no form control can represent, and fields with suggested expressions (coding, type)
        if (value?.kind === 'expression' || param.suggestions) {
            return this.expressionField(id, value?.kind === 'expression' ? value.text : '', text => commit(text === '' ? unset : set(text)), param.suggestions);
        }

        if (param.enumValues || base === 'Bool') {
            const select = doc.createElement('select');
            select.id = id;
            const options = param.enumValues ?? ['true', 'false'];
            const current = value?.kind === 'enum' ? value.value : value?.kind === 'bool' ? String(value.value) : undefined;
            if (!param.required) {
                select.append(this.option(placeholder || 'nicht gesetzt', '', current === undefined, current === undefined));
            }
            for (const o of options) select.append(this.option(o, o, o === current, o === current));
            select.addEventListener('change', () => void commit(select.value === '' ? unset : set(select.value)));
            return select;
        }

        if (base.startsWith('List<')) {
            const numeric = base.includes('Rational') || base.includes('Int');
            // a new entry of a list of points or other values without a text form is an expression to fill in
            const element = base.slice(5, -1).replace(/\?$/, '');
            const newItem = param.newItem ?? (element.startsWith('Point') ? '(0 | 0)' : numeric || TEXT.includes(element) ? undefined : '');
            return this.listField(id, param, value?.kind === 'list' ? value.items : [], numeric, newItem,
                items => commit(set(`[${items.map(i => i.kind === 'text' ? quote(i.value) : i.value).join(', ')}]`)));
        }

        if (base === 'Interval') {
            const [from, to] = value?.kind === 'interval' ? [value.from, value.to] : ['', ''];
            const a = this.input(id, from, 'von'), b = this.input(`${id}-to`, to, 'bis');
            const apply = () => {
                if (!NUMBER.test(a.value.trim()) || !NUMBER.test(b.value.trim())) return void commit(undefined, 'Zahlen oder Brüche angeben, z. B. 0 und 1');
                void commit(set(`${a.value.trim()} .. ${b.value.trim()}`));
            };
            for (const input of [a, b]) this.onCommit(input, apply);
            return el(doc, 'div', { class: 'designer-interval' }, a, el(doc, 'span', { text: '..' }), b);
        }

        // Points, sets and the like have no form control: an expression, not a quoted text
        const numeric = ['Int', 'Rational'].includes(base);
        const isSize = base === 'Size' || base === 'Duration';
        if (!numeric && !isSize && !TEXT.includes(base)) {
            const example = EXAMPLES[base.replace(/<.*$/, '')];
            const field = this.expressionField(id, '', text => commit(text === '' ? unset : set(text)));
            if (example) (field as HTMLInputElement).placeholder = example;
            return field;
        }

        // Text, number, size, duration
        const current = value?.kind === 'text' ? value.value : value?.kind === 'number' ? value.text : value?.kind === 'size' ? value.text : '';
        const multiline = !numeric && !isSize && current.length > 60;
        const input = multiline ? doc.createElement('textarea') : this.input(id, current, placeholder);
        input.id = id;
        if (multiline) {
            (input as HTMLTextAreaElement).value = current;
            (input as HTMLTextAreaElement).rows = 3;
        }
        input.placeholder = placeholder;
        this.onCommit(input, () => {
            const text = input.value;
            if (text === current) return;
            if (text.trim() === '') return void commit(unset, unset ? undefined : 'Pflichtangabe');
            if (numeric) return void commit(set(text.trim().replace(/\s+/g, '')), NUMBER.test(text.trim()) ? undefined : 'Zahl oder Bruch erwartet, z. B. 3 oder 1/20');
            if (base === 'Duration') return void commit(set(text.trim()), DURATION.test(text.trim()) ? undefined : 'Dauer erwartet, z. B. 500ms, 30s oder 2min');
            if (isSize) return void commit(set(text.trim()), SIZE.test(text.trim()) ? undefined : 'Größe erwartet, z. B. 6em, 120px oder 50%');
            void commit(set(quote(text)));
        });
        return input;
    }

    private expressionField(id: string, text: string, apply: (text: string) => Promise<void>, suggestions?: Array<{ value: string; label?: string }>): HTMLElement {
        const input = this.input(id, text, suggestions?.length ? 'Ausdruck – Vorschläge mit ↓' : 'Ausdruck');
        input.classList.add('designer-expression');
        input.title = 'Ausdruck – wird wie im Text eingegeben';
        if (suggestions?.length) {
            // Native suggestions: typing filters, ↓ opens the list; screen readers announce it as a combobox
            const list = el(this.container.ownerDocument, 'datalist', { attrs: { id: `${id}-suggestions` } },
                ...suggestions.map(s => el(this.container.ownerDocument, 'option', { attrs: { value: s.value, ...(s.label ? { label: s.label } : {}) } })));
            input.setAttribute('list', list.id);
            return el(this.container.ownerDocument, 'div', { class: 'designer-suggest' }, input, list);
        }
        this.onCommit(input, () => {
            if (input.value.trim() !== text) void apply(input.value.trim());
        });
        return input;
    }

    /** List with one field per entry; text and numbers edited directly, other entries (image, formula …) as expressions. */
    private listField(id: string, param: ParamDescription, items: ListItem[], numeric: boolean, newItem: string | undefined, apply: (items: ListItem[]) => Promise<void>): HTMLElement {
        const doc = this.container.ownerDocument;
        const list = el(doc, 'div', { class: 'designer-list', attrs: { id, role: 'group', 'aria-label': param.label } });
        const values = items.map(i => ({ ...i }));
        const save = () => void apply(values.filter(v => v.value.trim() !== ''));
        values.forEach((item, index) => {
            const input = this.input(`${id}-${index}`, item.value, `${index + 1}.`);
            input.setAttribute('aria-label', `${param.label} ${index + 1}`);
            if (item.kind === 'expression') {
                input.classList.add('designer-expression');
                input.title = 'Ausdruck – wird wie im Text eingegeben';
            }
            this.onCommit(input, () => {
                if (input.value === values[index].value) return;
                values[index].value = input.value;
                save();
            });
            const up = this.button('↑', () => { if (index > 0) { [values[index - 1], values[index]] = [values[index], values[index - 1]]; save(); } });
            up.title = 'Nach oben';
            up.disabled = index === 0;
            const copy = this.button('⧉', () => { values.splice(index + 1, 0, { ...values[index] }); save(); });
            copy.title = 'Duplizieren';
            const remove = this.button('✕', () => { values.splice(index, 1); save(); });
            remove.title = 'Entfernen';
            list.append(el(doc, 'div', { class: 'designer-list-row' }, input, up, copy, remove));
        });
        const add = this.button('+ Eintrag', () => {
            values.push(newItem !== undefined ? { kind: 'expression', value: newItem } : numeric ? { kind: 'number', value: '0' } : { kind: 'text', value: 'Neu' });
            save();
        });
        add.classList.add('designer-add');
        list.append(add);
        return list;
    }

    // --- Helpers ------------------------------------------------------------------------------

    private option(text: string, value: string, defaultSelected: boolean, selected: boolean): HTMLOptionElement {
        const option = el(this.container.ownerDocument, 'option', { text, attrs: { value } });
        option.defaultSelected = defaultSelected;
        option.selected = selected;
        return option;
    }

    private input(id: string, value: string, placeholder: string): HTMLInputElement {
        const input = el(this.container.ownerDocument, 'input', { attrs: { type: 'text', id, placeholder, spellcheck: 'false' } });
        input.value = value;
        return input;
    }

    /**
     * Commits on Enter or when leaving the field: one edit, one undo step.
     * The same value is committed only once (Enter followed by the `change` on blur).
     */
    private onCommit(input: HTMLInputElement | HTMLTextAreaElement, apply: () => void): void {
        let committed = input.value;
        const commitOnce = () => {
            if (input.value === committed) return;
            committed = input.value;
            apply();
        };
        (input as HTMLElement).addEventListener('keydown', (e: KeyboardEvent) => {
            if (e.key === 'Enter' && !(input instanceof HTMLTextAreaElement && e.shiftKey)) {
                e.preventDefault();
                commitOnce();
            }
        });
        input.addEventListener('change', commitOnce);
    }

    private button(text: string, onClick: () => void, variant?: string): HTMLButtonElement {
        const button = el(this.container.ownerDocument, 'button', { class: variant, text, attrs: { type: 'button' } });
        button.addEventListener('click', onClick);
        return button;
    }

    private renderEmpty(): void {
        this.container.replaceChildren(el(this.container.ownerDocument, 'p', {
            class: 'designer-muted',
            text: 'Element in der Vorschau auswählen (Klick oder Tab). Pfeiltasten: übergeordnet/untergeordnet, +: Baustein einfügen, Entf: entfernen.'
        }));
    }
}

/** Source text of a value as the form shows it in an expression field. */
function valueText(value: ValueDescription | undefined): string {
    if (!value) return '';
    switch (value.kind) {
        case 'expression': return value.text;
        case 'text': return quote(value.value);
        case 'bool': return String(value.value);
        case 'enum': return value.value;
        case 'number': case 'size': return value.text;
        case 'interval': return `${value.from} .. ${value.to}`;
        case 'list': return `[${value.items.map(i => i.kind === 'text' ? quote(i.value) : i.value).join(', ')}]`;
    }
}

/** Quotes text as an AF string literal. */
export function quote(text: string): string {
    return `"${text.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}
