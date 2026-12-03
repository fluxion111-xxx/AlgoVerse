import { Extension } from '@uiw/react-codemirror';
import { CreateThemeOptions } from '@uiw/codemirror-themes';
import { PGliteInterface } from '@electric-sql/pglite';
export type ReplTheme = 'light' | 'dark' | 'auto';
type ThemeInit = (options?: Partial<CreateThemeOptions>) => Extension;
export declare const defaultLightThemeInit: ThemeInit;
export declare const defaultLightTheme: Extension;
export declare const defaultDarkThemeInit: ThemeInit;
export declare const defaultDarkTheme: Extension;
/** The local worker implements just the operations consumed by the REPL. */
export interface ClassroomDatabase {
    waitReady: Promise<void>;
    classroomMetaCommands: true;
    exec(sql: string): Promise<unknown>;
    query(sql: string): Promise<unknown>;
}
export interface ReplProps {
    initialQuery?: string;
    registerRun?: (run: ((sql: string, manual?: "manual") => Promise<void>) | null) => void;
    assistantExec?: (sql: string) => Promise<unknown>;
    onDraft?: (sql: string) => void;
    onResponse?: (response: {query: string; time: number; error?: string; results?: {fields: {name: string}[]; rows: unknown[][]}[]}) => void;
    busy?: boolean;
    loadedExample?: {sql: string; key: string};
    language?: "zh"|"en";
    pg?: PGliteInterface | ClassroomDatabase;
    border?: boolean;
    lightTheme?: Extension;
    darkTheme?: Extension;
    theme?: ReplTheme;
    showTime?: boolean;
    disableUpdateSchema?: boolean;
}
export declare function Repl({ pg: pgProp, border, lightTheme, darkTheme, theme, showTime, disableUpdateSchema, }: ReplProps): import("react/jsx-runtime").JSX.Element;
export {};
