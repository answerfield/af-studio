import * as path from 'node:path';
import * as vscode from 'vscode';
import { LanguageClient, TransportKind, type LanguageClientOptions, type ServerOptions } from 'vscode-languageclient/node';
import { AfEditorProvider, EDITOR_VIEW_TYPE, LANGUAGE_ID } from './editor.js';
import { BUILTINS_REQUEST, LIBRARIES_REQUEST, VALIDATED_NOTIFICATION, type BuiltinsResponse, type LibrariesResponse } from './protocol.js';
import { StructureProvider } from './structure.js';
import { createFile } from './create.js';
import { registerLibraries } from './libraries.js';
import { registerAssociation } from './association.js';
const BUILTIN_SCHEME = 'af-builtin';
/** Scheme of library documents (`use`); their texts come from the language server, which chose them. */
const LIBRARY_SCHEME = 'af-library';

let client: LanguageClient | undefined;

/** API returned from `activate`, used by the integration tests. */
export interface AfExtensionApi {
    structure: StructureProvider;
}

/** Activates the extension: built-in library documents, language client, structure view and AF editor. */
export async function activate(context: vscode.ExtensionContext): Promise<AfExtensionApi> {
    // Views that only make sense once an .af file was opened (activation) appear from now on
    void vscode.commands.executeCommand('setContext', 'af.active', true);
    // Serve the prelude read-only, e.g. for "Go to Definition".
    const builtins = async (): Promise<BuiltinsResponse> => client ? await client.sendRequest<BuiltinsResponse>(BUILTINS_REQUEST) : [];
    context.subscriptions.push(vscode.workspace.registerTextDocumentContentProvider(BUILTIN_SCHEME, {
        provideTextDocumentContent: async uri => (await builtins()).find(b => b.file === path.posix.basename(uri.path))?.text ?? ''
    }));
    const libraries = async (): Promise<LibrariesResponse> => client ? await client.sendRequest<LibrariesResponse>(LIBRARIES_REQUEST) : [];
    context.subscriptions.push(vscode.workspace.registerTextDocumentContentProvider(LIBRARY_SCHEME, {
        provideTextDocumentContent: async uri => (await libraries()).find(l => `${l.name}.af` === path.posix.basename(uri.path))?.source ?? ''
    }));
    context.subscriptions.push(vscode.workspace.onDidOpenTextDocument(document => {
        if ((document.uri.scheme === BUILTIN_SCHEME || document.uri.scheme === LIBRARY_SCHEME) && document.languageId !== LANGUAGE_ID) {
            void vscode.languages.setTextDocumentLanguage(document, LANGUAGE_ID);
        }
    }));
    context.subscriptions.push(vscode.commands.registerCommand('af.openLibrary', async () => {
        const items = [
            ...(await builtins()).map(({ file }) => ({ label: file, uri: `${BUILTIN_SCHEME}:///${file}` })),
            ...(await libraries()).map(l => ({ label: `${l.name}.af`, description: `${l.package ?? l.name} ${l.version}`, uri: `${LIBRARY_SCHEME}:///${l.name}.af` }))
        ];
        const chosen = await vscode.window.showQuickPick(items, { placeHolder: 'Bibliothek öffnen' });
        if (chosen) {
            const document = await vscode.workspace.openTextDocument(vscode.Uri.parse(chosen.uri));
            await vscode.window.showTextDocument(document, { preview: true });
        }
    }));

    const languageClient = startLanguageClient(context);
    client = languageClient;
    const structure = new StructureProvider();
    context.subscriptions.push(structure.setView(vscode.window.createTreeView('af.structure', { treeDataProvider: structure, showCollapseAll: true })));
    const provider = new AfEditorProvider(context, languageClient, structure);
    context.subscriptions.push(vscode.commands.registerCommand('af.revealNode', (uri: vscode.Uri, range: vscode.Range) => provider.revealNode(uri, range)));

    // Show the "answerfield-Struktur" view for any active .af file, whether in a text editor or the AF editor
    const updateStructure = () => {
        const text = vscode.window.activeTextEditor;
        const textItem = text?.document.languageId === LANGUAGE_ID ? text.document.uri : undefined;
        if (!provider.isActive && textItem) structure.setDocument(textItem);
        void vscode.commands.executeCommand('setContext', 'af.structureAvailable', provider.isActive || textItem !== undefined);
    };
    context.subscriptions.push(
        provider.onDidChangeActive.event(updateStructure),
        vscode.window.onDidChangeActiveTextEditor(updateStructure),
        vscode.window.onDidChangeTextEditorSelection(e => {
            if (e.textEditor.document.languageId === LANGUAGE_ID) void structure.reveal(e.textEditor.document.uri, e.selections[0].active);
        })
    );
    updateStructure();
    context.subscriptions.push(vscode.window.registerCustomEditorProvider(EDITOR_VIEW_TYPE, provider, {
        webviewOptions: { retainContextWhenHidden: true }
    }));
    context.subscriptions.push(vscode.commands.registerCommand('af.openPreview', async (uri?: vscode.Uri) => {
        const target = uri ?? vscode.window.activeTextEditor?.document.uri;
        if (!target) {
            void vscode.window.showInformationMessage('Zuerst eine .af-Datei öffnen.');
            return;
        }
        await vscode.commands.executeCommand('vscode.openWith', target, EDITOR_VIEW_TYPE, { viewColumn: vscode.ViewColumn.Beside, preserveFocus: true });
    }));
    context.subscriptions.push(
        vscode.commands.registerCommand('af.newItem', (uri?: vscode.Uri) => createFile(languageClient, 'item', uri)),
        vscode.commands.registerCommand('af.newComponent', (uri?: vscode.Uri) => createFile(languageClient, 'component', uri))
    );
    registerAssociation(context, uri => provider.hasEditor(uri));
    // Libraries seen from the active .af file, in a text editor or the AF editor
    const activeAf = () => provider.activeUri ?? (vscode.window.activeTextEditor?.document.languageId === LANGUAGE_ID ? vscode.window.activeTextEditor.document.uri : undefined);
    const libraryView = registerLibraries(context, languageClient, activeAf);
    context.subscriptions.push(provider.onDidChangeActive.event(() => { const uri = activeAf(); if (uri) libraryView.refresh(uri); }));
    context.subscriptions.push(languageClient.onNotification(VALIDATED_NOTIFICATION, (params: { uris?: string[] }) => {
        provider.refreshAll(params?.uris);
        // included and used change with the text of the file
        if (libraryView.document && params?.uris?.includes(libraryView.document.toString())) libraryView.refresh();
    }));
    // Start the server without waiting: VS Code waits for activation before it shows a restored AF editor, and requests
    // wait for the server anyway. The editor appears at once and fills when the first bundle arrives.
    languageClient.start().catch(e => languageClient.outputChannel.appendLine(`Sprachserver nicht gestartet: ${e instanceof Error ? e.message : String(e)}`));
    return { structure };
}

/** Stops the language client. */
export async function deactivate(): Promise<void> {
    await client?.stop();
}

function startLanguageClient(context: vscode.ExtensionContext): LanguageClient {
    const serverModule = context.asAbsolutePath(path.join('out', 'server.cjs'));
    // Attach the inspector to the server only on request (AF_DEBUG_SERVER=1)
    const inspect = process.env.AF_DEBUG_SERVER ? { execArgv: ['--nolazy', `--inspect${process.env.DEBUG_BREAK ? '-brk' : ''}=${process.env.DEBUG_SOCKET || '6009'}`] } : undefined;
    const serverOptions: ServerOptions = {
        run: { module: serverModule, transport: TransportKind.ipc },
        debug: { module: serverModule, transport: TransportKind.ipc, ...(inspect ? { options: inspect } : {}) }
    };
    const clientOptions: LanguageClientOptions = {
        documentSelector: [
            { scheme: 'file', language: LANGUAGE_ID },
            { scheme: 'untitled', language: LANGUAGE_ID },
            { scheme: BUILTIN_SCHEME, language: LANGUAGE_ID },
            { scheme: LIBRARY_SCHEME, language: LANGUAGE_ID }
        ],
        synchronize: {
            fileEvents: vscode.workspace.createFileSystemWatcher('**/*.af')
        }
    };
    return new LanguageClient(LANGUAGE_ID, 'answerfield', serverOptions, clientOptions);
}
