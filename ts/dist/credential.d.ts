export type Shape = 'none' | 'key' | 'keyAndSecret';
export type Credential = {
    shape: Shape;
    takes: boolean;
    secret: boolean;
    required: boolean;
    note: string;
    option: string;
    secretOption: string;
    env: string;
    secretEnv: string;
    source: 'quick' | 'auth' | 'declared';
};
export declare function credential(model: any): Credential;
