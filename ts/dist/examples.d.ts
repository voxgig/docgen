import type { ExampleLang } from '@voxgig/sdkgen';
export declare const EXAMPLE_LANGUAGES: ExampleLang[];
export declare function exampleLanguage(target: any): ExampleLang | undefined;
export declare function entityExample(entity: any, lang: ExampleLang): string;
export declare function opExample(entity: any, lang: ExampleLang, op: string): string;
export declare function firstCall(entities: any[], quick?: any): {
    entity: any;
    op: string;
} | undefined;
