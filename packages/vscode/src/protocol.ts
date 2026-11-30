import type { Bundle } from '@answerfield/bundle';
import type { DiagnosticInfo, EditIntent, LibraryInfo, NodeDescription, PaletteEntry } from '@answerfield/editing';

/** Request to the language server: dev bundle of a document. */
export const DEV_BUNDLE_REQUEST = 'af/devBundle';
/** Request: turn a visual editor intent into a text edit. */
export const EDIT_REQUEST = 'af/edit';
/** Request: describe a node for the properties form. */
export const DESCRIBE_REQUEST = 'af/describe';
/** Request: building blocks for the visual editor's palette. */
export const PALETTE_REQUEST = 'af/palette';
/** Request: the libraries the language server chose for the workspace, with their texts. */
export const LIBRARIES_REQUEST = 'af/libraries';
/** Request: texts of the built-in libraries (prelude, std) by file name. */
export const BUILTINS_REQUEST = 'af/builtins';
/** The libraries with their contents, seen from a document (overview in the designer and the explorer view). */
export const LIBRARY_INFO_REQUEST = 'af/libraryInfo';
/** Request: search the libraries again and rebuild (command „Bibliotheken neu laden“) → ReloadLibrariesResult. */
export const RELOAD_LIBRARIES_REQUEST = 'af/reloadLibraries';
/** Server notification after loading the libraries: what went wrong (empty if nothing). */
export const LIBRARY_PROBLEMS_NOTIFICATION = 'af/libraryProblems';
/** Server notification: documents were revalidated. */
export const VALIDATED_NOTIFICATION = 'af/validated';

/** Parameters of DEV_BUNDLE_REQUEST. */
export interface DevBundleParams {
    uri: string;
}

/** Result of DEV_BUNDLE_REQUEST. */
export interface DevBundleResult {
    bundle: Bundle;
    /** Document version that node IDs and offsets refer to. */
    version: number;
    /** All involved documents (items, components, codings); changes to any of them refresh the preview. */
    documents?: string[];
    diagnostics: { errors: number; warnings: number; syntax: number; list: DiagnosticInfo[] };
}

/** Parameters of EDIT_REQUEST; `version` must match the current document version. */
export interface EditParams {
    uri: string;
    version: number;
    intent: EditIntent;
}

/** Text edits for an intent (plus an optional offset to select afterwards), or an error message. */
export type EditResponse =
    | { ok: true; edits: Array<{ range: { start: { line: number; character: number }; end: { line: number; character: number } }; newText: string }>; select?: number }
    | { ok: false; error: string };

/** Parameters of DESCRIBE_REQUEST; `node` is the node ID from the dev bundle. */
export interface DescribeParams {
    uri: string;
    node: string;
}

export type DescribeResponse = NodeDescription | null;

/** Parameters of PALETTE_REQUEST: the edited document (its folder decides which own components are offered). */
export interface PaletteParams {
    uri?: string;
}

export type PaletteResponse = PaletteEntry[];

/** Parameters of LIBRARY_INFO_REQUEST: the document that includes or uses the libraries, if any. */
export interface LibraryInfoParams {
    uri?: string;
}

export type LibraryInfoResponse = LibraryInfo[];

/** Result of BUILTINS_REQUEST: the prelude. */
export type BuiltinsResponse = Array<{ file: string; text: string }>;

/** Result of RELOAD_LIBRARIES_REQUEST; also the payload of LIBRARY_PROBLEMS_NOTIFICATION. */
export interface LibraryProblems {
    /** Number of libraries loaded. */
    libraries: number;
    problems: string[];
}

/** Result of LIBRARIES_REQUEST: name, version, package and text of each library. */
export type LibrariesResponse = Array<{ name: string; version: string; package?: string; source: string }>;
