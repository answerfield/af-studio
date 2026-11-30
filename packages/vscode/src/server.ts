// Language server: Langium services plus dev bundles and edits for the preview and the visual editor.
import { DocumentState, DocumentValidator, URI, type LangiumDocument } from 'langium';
import { startLanguageServer } from 'langium/lsp';
import { NodeFileSystem } from 'langium/node';
import { createConnection, ProposedFeatures } from 'vscode-languageserver/node';
import { builtinSources, computeEdit, createItemServices, libraryErrors, replaceLibraries, describeNode, EditError, librariesOf, libraryInfos, paletteOf, setLibraries, type LibrarySource } from '@answerfield/language';
import { findLibraries } from '@answerfield/language/node';
import { LIBRARY as GEOMETRY } from '@answerfield/lib-geometry';
import { LIBRARY as STD } from '@answerfield/stdlib';
import { LIBRARY as MEDIA } from '@answerfield/lib-media';
import { compileForEditor, registerCompilerChecks } from '@answerfield/compiler';
import {
    BUILTINS_REQUEST, DESCRIBE_REQUEST, DEV_BUNDLE_REQUEST, LIBRARY_PROBLEMS_NOTIFICATION, RELOAD_LIBRARIES_REQUEST, type LibraryProblems, EDIT_REQUEST, LIBRARIES_REQUEST, LIBRARY_INFO_REQUEST, PALETTE_REQUEST, VALIDATED_NOTIFICATION, type LibrariesResponse,
    type BuiltinsResponse, type LibraryInfoParams, type LibraryInfoResponse,
    type DescribeParams, type DescribeResponse, type PaletteParams, type PaletteResponse, type DevBundleParams, type DevBundleResult, type EditParams, type EditResponse
} from './protocol.js';

const SYNTAX_CODES = new Set([DocumentValidator.LexingError, DocumentValidator.ParsingError]);

/** Libraries the extension brings along; a workspace or an installed package of the same name replaces one. */
const BUNDLED: readonly LibrarySource[] = [STD, GEOMETRY, MEDIA];

const connection = createConnection(ProposedFeatures.all);
const { shared, Item } = createItemServices({ connection, ...NodeFileSystem });
registerCompilerChecks(Item);
/** Root folders of the workspace; libraries are searched in all of them. */
let folders: string[] = [];
/** Problems of the last search (two packages of one name, invalid names); errors in library texts come on top. */
let searchProblems: string[] = [];

// Libraries are chosen before the workspace documents load, and again when a package or library file changes
shared.lsp.LanguageServer.onInitialize(params => {
    const uris = params.workspaceFolders?.map(f => f.uri) ?? (params.rootUri ? [params.rootUri] : []);
    folders = uris.map(uri => URI.parse(uri).fsPath);
    const found = findLibraries(folders, BUNDLED);
    setLibraries(shared, found.libraries);
    searchProblems = found.problems;
    logNotes(found.notes);
});
startLanguageServer(shared);
void shared.workspace.WorkspaceManager.ready.then(() => reportLibraries());

/**
 * Notes on implicit libraries (e.g. std replaced from the workspace) go to the output channel only: they are no
 * problem, and the library view shows them in its tooltip.
 */
function logNotes(notes: readonly string[]): void {
    notes.forEach(n => connection.console.warn(`Bibliotheken: ${n}`));
}

/** Searches the libraries again and rebuilds the workspace with them. */
async function reloadLibraries(): Promise<LibraryProblems> {
    await shared.workspace.WorkspaceManager.ready;
    const found = findLibraries(folders, BUNDLED);
    searchProblems = found.problems;
    logNotes(found.notes);
    await shared.workspace.WorkspaceLock.write(token => replaceLibraries(shared, found.libraries, token));
    return reportLibraries();
}

/** Problems with the libraries, in the output channel and to the client (which shows them once). */
function reportLibraries(): LibraryProblems {
    const problems = [...searchProblems, ...[...libraryErrors(shared)].flatMap(([name, errors]) => errors.map(e => `Bibliothek '${name}', ${e}`))];
    problems.forEach(p => connection.console.error(`Bibliotheken: ${p}`));
    const result = { libraries: librariesOf(shared).all().length, problems };
    void connection.sendNotification(LIBRARY_PROBLEMS_NOTIFICATION, result);
    return result;
}

// A package (new library, installed or removed with npm) or the .af file of a library changed: reload, briefly debounced
let reloadTimer: ReturnType<typeof setTimeout> | undefined;
shared.lsp.DocumentUpdateHandler.onWatchedFilesChange(({ changes }) => {
    const registry = librariesOf(shared);
    const relevant = changes.some(({ uri }) => {
        const path = URI.parse(uri).fsPath;
        return /[\\/](package\.json|package-lock\.json)$/.test(path) || registry.hasFile(path);
    });
    if (!relevant) return;
    clearTimeout(reloadTimer);
    reloadTimer = setTimeout(() => void reloadLibraries().catch(e => connection.console.error(`Bibliotheken neu laden: ${describe(e)}`)), 500);
});

connection.onRequest(RELOAD_LIBRARIES_REQUEST, (): Promise<LibraryProblems> => reloadLibraries());

// A single error must not kill the server: Node exits on unhandled errors, and VS Code gives up after five restarts.
process.on('unhandledRejection', reason => connection.console.error(`Unbehandelter Fehler: ${describe(reason)}`));
process.on('uncaughtException', error => connection.console.error(`Unbehandelte Ausnahme: ${describe(error)}`));

function describe(e: unknown): string {
    return e instanceof Error ? `${e.message}\n${e.stack ?? ''}` : String(e);
}

async function validated(uri: string): Promise<LangiumDocument | undefined> {
    const parsed = URI.parse(uri);
    if (!shared.workspace.LangiumDocuments.hasDocument(parsed)) return undefined;
    await shared.workspace.DocumentBuilder.waitUntil(DocumentState.Validated, parsed);
    return shared.workspace.LangiumDocuments.getDocument(parsed);
}

connection.onRequest(DEV_BUNDLE_REQUEST, async ({ uri }: DevBundleParams): Promise<DevBundleResult | null> => {
    const document = await validated(uri);
    if (!document) return null;
    let bundle, documents: string[];
    try {
        ({ bundle, documents } = await compileForEditor(Item, document));
    } catch (e) {
        // Compiler crash: the preview keeps its last state; details go to the output channel
        connection.console.error(`Dev-Bundle für ${uri} fehlgeschlagen: ${describe(e)}`);
        return null;
    }
    const diagnostics = (document.diagnostics ?? []).filter(d => d.severity === 1 || d.severity === 2);
    return {
        bundle,
        version: document.textDocument.version,
        documents,
        diagnostics: {
            errors: diagnostics.filter(d => d.severity === 1).length,
            warnings: diagnostics.filter(d => d.severity === 2).length,
            syntax: diagnostics.filter(d => SYNTAX_CODES.has((d.data as { code?: string } | undefined)?.code ?? '')).length,
            list: diagnostics.map(d => ({
                severity: d.severity === 1 ? 'error' : 'warning',
                message: typeof d.message === 'string' ? d.message : d.message.value,
                start: document.textDocument.offsetAt(d.range.start),
                end: document.textDocument.offsetAt(d.range.end)
            }))
        }
    };
});

connection.onRequest(EDIT_REQUEST, async ({ uri, version, intent }: EditParams): Promise<EditResponse> => {
    const document = await validated(uri);
    if (!document) return { ok: false, error: 'Dokument nicht gefunden.' };
    if (document.textDocument.version !== version) {
        return { ok: false, error: 'Das Dokument hat sich inzwischen geändert – bitte erneut versuchen.' };
    }
    try {
        const result = computeEdit(Item, document, intent);
        return { ok: true, edits: result.edits, ...(result.select !== undefined ? { select: result.select } : {}) };
    } catch (e) {
        if (e instanceof EditError) return { ok: false, error: e.message };
        connection.console.error(`Bearbeitung fehlgeschlagen: ${describe(e)}`);
        return { ok: false, error: 'Interner Fehler bei der Bearbeitung (Details im Ausgabefenster „answerfield“).' };
    }
});

connection.onRequest(DESCRIBE_REQUEST, async ({ uri, node }: DescribeParams): Promise<DescribeResponse> => {
    const document = await validated(uri);
    try {
        return document ? describeNode(Item, document, node) ?? null : null;
    } catch (e) {
        connection.console.error(`Beschreibung von ${node} fehlgeschlagen: ${describe(e)}`);
        return null;
    }
});

connection.onRequest(PALETTE_REQUEST, async ({ uri }: PaletteParams): Promise<PaletteResponse> => {
    await shared.workspace.WorkspaceManager.ready;
    return paletteOf(Item, uri ? URI.parse(uri) : undefined);
});

connection.onRequest(LIBRARY_INFO_REQUEST, async ({ uri }: LibraryInfoParams): Promise<LibraryInfoResponse> => {
    if (uri) await validated(uri);
    else await shared.workspace.WorkspaceManager.ready;
    return libraryInfos(Item, uri ? URI.parse(uri) : undefined);
});

connection.onRequest(BUILTINS_REQUEST, (): BuiltinsResponse =>
    builtinSources().map(({ uri, text }) => ({ file: uri.path.replace(/^\//, ''), text })));

connection.onRequest(LIBRARIES_REQUEST, (): LibrariesResponse =>
    librariesOf(shared).all().map(({ name, version, package: pkg, source }) => ({ name, version, package: pkg, source })));

shared.workspace.DocumentBuilder.onBuildPhase(DocumentState.Validated, documents => {
    void connection.sendNotification(VALIDATED_NOTIFICATION, { uris: documents.map(d => d.uri.toString()) });
});
