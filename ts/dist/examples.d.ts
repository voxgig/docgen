import type { Language, PrimaryCall } from '@voxgig/sdkgen';
export type ExampleLanguage = Language & {
    example: {
        bind: (call: PrimaryCall) => string;
    };
};
export declare function exampleLanguage(v: {
    model: any;
    root?: string;
}, target: any): ExampleLanguage | undefined;
export declare function entityExample(entity: any, language: ExampleLanguage): string;
export declare function opExample(entity: any, language: ExampleLanguage, op: string): string;
export declare function firstCall(entities: any[], quick?: any): {
    entity: any;
    op: string;
} | undefined;
