// Which editor opens .af files: asked once per workspace, changeable with a command. Not a default for everyone,
// because jumps (problems, search, go to definition) then land in the visual editor instead of at the place in the text.
import * as vscode from 'vscode';
import { EDITOR_VIEW_TYPE, LANGUAGE_ID } from './editor.js';

const PATTERN = '*.af';
/** workspaceState key: the question was answered in this workspace. */
const ASKED = 'af.editorAsked';

type Choice = 'editor' | 'text';

/** The configured editor for .af files, if any. */
function configured(): string | undefined {
    return vscode.workspace.getConfiguration('workbench').get<Record<string, string>>('editorAssociations')?.[PATTERN];
}

/** Writes the association for this workspace (user settings without a folder) and opens `uri` accordingly. */
async function associate(choice: Choice, uri?: vscode.Uri): Promise<void> {
    const config = vscode.workspace.getConfiguration('workbench');
    const target = vscode.workspace.workspaceFolders ? vscode.ConfigurationTarget.Workspace : vscode.ConfigurationTarget.Global;
    const current = config.inspect<Record<string, string>>('editorAssociations');
    const own = (target === vscode.ConfigurationTarget.Workspace ? current?.workspaceValue : current?.globalValue) ?? {};
    await config.update('editorAssociations', { ...own, [PATTERN]: choice === 'editor' ? EDITOR_VIEW_TYPE : 'default' }, target);
    if (uri && choice === 'editor') await vscode.commands.executeCommand('vscode.openWith', uri, EDITOR_VIEW_TYPE);
}

/**
 * Registers the question and the command "Standard-Editor wählen". `hasVisualEditor` tells whether a document is open
 * in the visual editor already (then the text was opened on purpose, e.g. "In der Quelle anzeigen").
 */
export function registerAssociation(context: vscode.ExtensionContext, hasVisualEditor: (uri: vscode.Uri) => boolean): void {
    let askedThisSession = false;
    const ask = async (editor: vscode.TextEditor | undefined) => {
        const document = editor?.document;
        if (!document || document.languageId !== LANGUAGE_ID || document.uri.scheme !== 'file') return;
        if (askedThisSession || context.workspaceState.get(ASKED) || configured() || hasVisualEditor(document.uri)) return;
        askedThisSession = true;
        const always = 'Immer', text = 'Nein, Text';
        const answer = await vscode.window.showInformationMessage(
            'answerfield-Dateien immer in Vorschau und Design öffnen? Ändern lässt sich das mit „answerfield: Standard-Editor wählen“.',
            always, text);
        if (!answer) return;   // dismissed: ask again next time
        await context.workspaceState.update(ASKED, true);
        await associate(answer === always ? 'editor' : 'text', document.uri);
    };
    context.subscriptions.push(
        vscode.window.onDidChangeActiveTextEditor(ask),
        vscode.commands.registerCommand('af.chooseEditor', async () => {
            const current = configured() === EDITOR_VIEW_TYPE ? 'editor' : 'text';
            const items: Array<vscode.QuickPickItem & { choice: Choice }> = [
                { label: 'Vorschau und Design', description: current === 'editor' ? 'aktuell' : '', choice: 'editor' },
                { label: 'Text', description: current === 'text' ? 'aktuell' : '', detail: 'Sprünge aus Problemen, Suche und Definitionen landen an der Stelle im Text', choice: 'text' }
            ];
            const picked = await vscode.window.showQuickPick(items, { placeHolder: '.af-Dateien öffnen in …' });
            if (!picked) return;
            await context.workspaceState.update(ASKED, true);
            const active = vscode.window.activeTextEditor?.document;
            await associate(picked.choice, active?.languageId === LANGUAGE_ID ? active.uri : undefined);
        })
    );
    void ask(vscode.window.activeTextEditor);
}
