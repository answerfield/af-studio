import { EmptyFileSystem, URI } from 'langium';
import { afterEach, expect, test } from 'vitest';
import { createItemServices, describeNode, loadBuiltinDocuments } from '@answerfield/language';
import { PropertiesPanel, type EditIntent } from '@answerfield/designer';
import { LIBRARY as STD } from '@answerfield/stdlib';

afterEach(() => document.body.replaceChildren());

test('Formular einer Aufgabe: Metadaten je Schema mit Feldern, Entfernen und Hinzufügen', async () => {
    const { shared, Item } = createItemServices(EmptyFileSystem, { libraries: [STD] });
    await loadBuiltinDocuments(shared);
    const text = `enum Guideline {
  numbers,
  measure
}

metadata Vera(id: Text, grade: Int, guideline: Guideline)

metadata Study(study: Text)

item kuchen "Kuchen" {
  meta Vera(id: "K-1", grade: 3, guideline: numbers)
  p "Text"
}
`;
    const source = shared.workspace.LangiumDocumentFactory.fromString(text, URI.parse('file:///test/meta.af'));
    shared.workspace.LangiumDocuments.addDocument(source);
    await shared.workspace.DocumentBuilder.build([source], { validation: true });
    const item = (source.parseResult.value as { elements: object[] }).elements[3];
    const description = describeNode(Item, source, Item.workspace.AstNodeLocator.getAstNodePath(item as never))!;

    const edits: EditIntent[] = [];
    const container = document.createElement('div');
    document.body.append(container);
    const panel = new PropertiesPanel(container, { edit: async intent => { edits.push(intent); return { ok: true }; }, remove: () => {}, showSource: () => {} });
    panel.show(description);

    const section = container.querySelector('.designer-meta')!;
    expect(section.querySelector('legend span')!.textContent).toBe('Vera');
    expect([...section.querySelectorAll('.designer-field label')].map(l => l.firstChild?.textContent)).toEqual(['id', 'grade', 'guideline']);
    expect((section.querySelector('select[data-field="guideline"]') as HTMLSelectElement).value).toBe('numbers');
    expect([...section.querySelectorAll<HTMLOptionElement>('select[aria-label="Schema für Metadaten"] option')].map(o => o.value)).toEqual(['Study']);

    section.querySelector<HTMLButtonElement>('button.designer-add')!.click();
    section.querySelector<HTMLButtonElement>('legend button')!.click();
    expect(edits).toEqual([
        { kind: 'create', callable: 'Study', target: description.id, position: 'inside' },
        { kind: 'delete', node: description.meta![0].id }
    ]);
});

test('Felder je Typ: Dauer, Punkt ohne Wert, Liste von Punkten, Doku als Markdown', async () => {
    const edits: EditIntent[] = [];
    const container = document.createElement('div');
    document.body.append(container);
    const panel = new PropertiesPanel(container, { edit: async intent => { edits.push(intent); return { ok: true }; }, remove: () => {}, showSource: () => {} });
    panel.show({
        id: '/n', label: 'Probe', kind: 'component', container: false, removable: true,
        doc: 'Zeigt `Text` an.\n\n- *eins*\n- **zwei**',
        params: [
            { name: 'pause', label: 'pause', type: 'Duration', required: false, doc: 'Pause zwischen den Wiedergaben, z. B. `5s`' },
            { name: 'at', label: 'at', type: 'Point?', required: false },
            { name: 'points', label: 'points', type: 'List<Point?>', required: false }
        ]
    });
    const commit = (field: string, text: string) => {
        const input = container.querySelector<HTMLInputElement>(`[data-field="${field}"]`)!;
        input.value = text;
        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    };

    // doc comments as Markdown: code, list, emphasis; nothing as HTML
    const doc = container.querySelector('.designer-doc')!;
    expect(doc.querySelector('p code')!.textContent).toBe('Text');
    expect([...doc.querySelectorAll('li')].map(li => li.innerHTML)).toEqual(['<em>eins</em>', '<strong>zwei</strong>']);
    expect(container.querySelector('.designer-help code')!.textContent).toBe('5s');

    // a duration is a duration, not a size
    commit('pause', '30s');
    commit('pause', '5');
    await Promise.resolve();
    expect(container.querySelector('[data-field="pause"]')!.parentElement!.querySelector('.designer-error')!.textContent).toBe('Dauer erwartet, z. B. 500ms, 30s oder 2min');

    // a point without a value: an expression with an example, not a quoted text
    const at = container.querySelector<HTMLInputElement>('[data-field="at"]')!;
    expect(at.placeholder).toBe('z. B. (2 | 3)');
    commit('at', '(1 | 2)');

    // a new entry in a list of points is a point
    container.querySelector<HTMLButtonElement>('[data-field="points"] .designer-add')!.click();
    await Promise.resolve();
    expect(edits).toEqual([
        { kind: 'setArgument', node: '/n', param: 'pause', value: '30s' },
        { kind: 'setArgument', node: '/n', param: 'at', value: '(1 | 2)' },
        { kind: 'setArgument', node: '/n', param: 'points', value: '[(0 | 0)]' }
    ]);
});
