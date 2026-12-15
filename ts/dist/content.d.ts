import { type Credential } from './credential';
export type Page = {
    path: string;
    title: string;
    group: string;
    markdown: string;
    sections?: Section[];
    quotes?: string[];
};
export type Quoted = {
    markdown: string;
    quotes: string[];
};
export declare const html: (v: any) => string;
export declare const prose: (v: any) => string;
export declare const code: (v: any) => string;
export declare const cell: (v: any) => string;
export declare function unmark(text: string): Quoted;
export declare const quoteInline: (v: any) => string;
export declare function quote(v: any): string;
export declare function entityPage(name: string): string;
export declare function fence(text: string, language?: string): string;
export declare function rows(map: any): any[];
export declare function repoLinkFor(model: any): {
    url: string;
    path: string;
};
export declare function specLink(model: any): string;
export declare function readmeText(model: any): any;
export declare function view(model: any, edition: any, resolved?: any): {
    model: any;
    kit: any;
    edition: any;
    resolved: any;
    entities: any[];
    targets: any[];
    features: any[];
    title: any;
    description: any;
    info: any;
};
export declare function surface(target: any, kit: any): string;
export declare function installation(model: any, target: any): string;
export declare function summary(v: ReturnType<typeof view>): string;
export declare function quotedSummary(v: ReturnType<typeof view>): Quoted;
export declare function operationFacts(point: any, resolved?: any): any;
export declare const METHODS = "GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS";
export type Section = {
    id: string;
    title: string;
};
export declare function slugFor(text: string): string;
export declare function typeName(schema: any): string;
export declare function setupText(c: Credential): string;
export declare function agentPrompt(v: ReturnType<typeof view>, target: any, setup: string, template: string): string;
export declare function pages(v: ReturnType<typeof view>, examples?: Record<string, string>, prompt?: string): Page[];
export declare function slideBodies(v: ReturnType<typeof view>, example?: string): string[];
export declare function slides(v: ReturnType<typeof view>, example?: string): string;
export declare function quotedSlides(v: ReturnType<typeof view>, example?: string): Quoted;
