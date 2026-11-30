import * as vscode from 'vscode';
import type { LanguageClient } from 'vscode-languageclient/node';
import {
    EDIT_REQUEST, LIBRARY_INFO_REQUEST, LIBRARY_PROBLEMS_NOTIFICATION, RELOAD_LIBRARIES_REQUEST,
    type EditResponse, type LibraryInfoResponse, type LibraryProblems
} from './protocol.js';

type LibraryInfo = LibraryInfoResponse[number];
type Node = { library: LibraryInfo } | { library: LibraryInfo; entry: LibraryInfo['entries'][number] };

const KINDS = { component: 'Baustein', function: 'Funktion', enum: 'Aufzählung', metadata: 'Metadaten' } as const;

/**
 * Explorer view „answerfield-Bibliotheken“: every library the language server found, seen from the active .af file
 * (included, used), with its declarations. A declaration opens at its place in the library; a library can be included
 * in or removed from the file.
 */
export class LibrariesProvider implements vscode.TreeDataProvider<Node> {
    private readonly changed = new vscode.EventEmitter<void>();
    readonly onDidChangeTreeData = this.changed.event;
    /** The .af file the view refers to: the active text editor or AF editor, else the last one. */
    document?: vscode.Uri;

    constructor(private readonly client: LanguageClient) { }

    /** Shows the libraries anew, for `document` if given. */
    refresh(document?: vscode.Uri): void {
        if (document) this.document = document;
        this.changed.fire();
    }

    async getChildren(node?: Node): Promise<Node[]> {
        if (node) return 'entry' in node ? [] : node.library.entries.map(entry => ({ library: node.library, entry }));
        const libraries = await this.client.sendRequest<LibraryInfoResponse>(LIBRARY_INFO_REQUEST, { uri: this.document?.toString() }).catch(() => []);
        return libraries.map(library => ({ library }));
    }

    getTreeItem(node: Node): vscode.TreeItem {
        if ('entry' in node) {
            const item = new vscode.TreeItem(node.entry.name, vscode.TreeItemCollapsibleState.None);
            item.description = KINDS[node.entry.kind];
            item.tooltip = node.entry.doc;
            item.iconPath = new vscode.ThemeIcon(node.entry.kind === 'component' ? (node.entry.response ? 'question' : 'symbol-class') : node.entry.kind === 'function' ? 'symbol-function' : 'symbol-enum');
            item.command = { command: 'af.openLibraryEntry', title: 'Öffnen', arguments: [node.library.name, node.entry.name] };
            return item;
        }
        const { library } = node;
        const item = new vscode.TreeItem(library.name, vscode.TreeItemCollapsibleState.Collapsed);
        const state = !this.document ? '' : library.implicit ? ' · immer eingebunden'
            : library.included ? (library.used ? ' · eingebunden, genutzt' : ' · eingebunden') : '';
        item.description = `${library.version} · ${library.origin}${state}`;
        const problems = library.problems ?? [];
        item.tooltip = new vscode.MarkdownString([`**${library.package ?? library.name}** ${library.version}, ${library.origin}`, ...library.notes,
            ...problems.map(p => `$(error) ${p}`)].join('\n\n'), true);
        // errors in its text: what follows one is missing, so say so where its contents are listed
        item.iconPath = problems.length > 0 ? new vscode.ThemeIcon('error', new vscode.ThemeColor('errorForeground')) : new vscode.ThemeIcon('library');
        if (problems.length > 0) item.description = `${item.description} · ${problems.length === 1 ? '1 Fehler' : `${problems.length} Fehler`}`;
        // menus: include in the file, or remove a use nothing needs; an implicit library (std) has neither
        item.contextValue = !this.document || library.implicit ? 'library' : !library.included ? 'library-excluded' : library.used ? 'library-used' : 'library-included';
        return item;
    }
}

/** Registers the view and its commands. */
export function registerLibraries(context: vscode.ExtensionContext, client: LanguageClient, activeDocument: () => vscode.Uri | undefined): LibrariesProvider {
    const provider = new LibrariesProvider(client);
    let shown = '';
    context.subscriptions.push(vscode.window.createTreeView('af.libraries', { treeDataProvider: provider }));
    const update = () => {
        const uri = activeDocument();
        if (uri && uri.toString() !== provider.document?.toString()) provider.refresh(uri);
    };
    context.subscriptions.push(
        vscode.window.onDidChangeActiveTextEditor(update),
        vscode.commands.registerCommand('af.openLibraryEntry', async (library: string, name: string) => {
            const document = await vscode.workspace.openTextDocument(vscode.Uri.parse(`af-library:///${library}.af`));
            const offset = new RegExp(`^(component|fn|enum|metadata) ${name}\\b`, 'm').exec(document.getText())?.index ?? 0;
            const position = document.positionAt(offset);
            await vscode.window.showTextDocument(document, { preview: true, selection: new vscode.Range(position, position) });
        }),
        vscode.commands.registerCommand('af.reloadLibraries', async () => {
            const result = await vscode.window.withProgress({ location: { viewId: 'af.libraries' } },
                () => client.sendRequest<LibraryProblems>(RELOAD_LIBRARIES_REQUEST));
            provider.refresh();
            if (result.problems.length === 0) void vscode.window.showInformationMessage(`Bibliotheken neu geladen: ${result.libraries}.`);
        }),
        // problems after loading: shown once per new set, details in the output channel
        client.onNotification(LIBRARY_PROBLEMS_NOTIFICATION, (result: LibraryProblems) => {
            const key = result.problems.join('\n');
            if (key === shown) return;
            shown = key;
            provider.refresh();
            if (result.problems.length === 0) return;
            const text = result.problems.length === 1 ? result.problems[0] : `${result.problems.length} Probleme mit Bibliotheken, z. B. ${result.problems[0]}`;
            void vscode.window.showWarningMessage(`answerfield: ${text}`, 'Details').then(choice => { if (choice) client.outputChannel.show(true); });
        }),
        vscode.commands.registerCommand('af.includeLibrary', (node: Node) => useLibrary(client, provider, node.library.name, true)),
        vscode.commands.registerCommand('af.excludeLibrary', (node: Node) => useLibrary(client, provider, node.library.name, false))
    );
    update();
    return provider;
}

/** Adds or removes `use <library>` in the file the view refers to. */
async function useLibrary(client: LanguageClient, provider: LibrariesProvider, library: string, include: boolean): Promise<void> {
    const uri = provider.document;
    if (!uri) return void vscode.window.showInformationMessage('Zuerst eine .af-Datei öffnen.');
    const document = await vscode.workspace.openTextDocument(uri);
    const response = await client.sendRequest<EditResponse>(EDIT_REQUEST, {
        uri: uri.toString(), version: document.version, intent: { kind: 'use', library, include }
    }).catch((e: unknown) => ({ ok: false as const, error: e instanceof Error ? e.message : String(e) }));
    if (!response.ok) return void vscode.window.showWarningMessage(response.error ?? 'Nicht möglich.');
    const edit = new vscode.WorkspaceEdit();
    edit.set(uri, response.edits.map(e => new vscode.TextEdit(
        new vscode.Range(e.range.start.line, e.range.start.character, e.range.end.line, e.range.end.character), e.newText)));
    await vscode.workspace.applyEdit(edit);
}
