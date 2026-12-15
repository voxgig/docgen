import { type Shape } from './credential';
export declare function exampleValues(model: any, target: any): Record<string, string>;
export type SetupTemplate = string | Partial<Record<Shape, string>>;
export declare function setupExample(model: any, target: any, templates: Record<string, SetupTemplate>, fallback?: Record<string, SetupTemplate>): string;
export declare function toolContracts(model: any, target: any, entities: any[]): any[];
export declare function clientDefaults(model: any, target: any): any;
