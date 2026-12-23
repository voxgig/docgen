"use strict";
/* Copyright (c) 2024-2026 Voxgig Ltd, MIT License */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = require("node:test");
const strict_1 = __importDefault(require("node:assert/strict"));
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const content_1 = require("../dist/content");
const sdk_reference_1 = require("../dist/sdk-reference");
const credential_1 = require("../dist/credential");
const docgen_1 = require("../dist/docgen");
const shape_1 = require("./shape");
const language_1 = require("./language");
const PACKAGE = node_path_1.default.resolve(__dirname, '..');
const TEMPLATES = Object.fromEntries(['github-pages', 'presentation'].map(name => [name, JSON.parse(node_fs_1.default.readFileSync(node_path_1.default.join(PACKAGE, 'project/.sdk/tm/edition', name, 'sdk-setup.json'), 'utf8'))]));
const LANGS = Object.keys(TEMPLATES['github-pages']);
const EDITION = { name: 'github-pages', kind: 'github-pages', output: { path: 'docs' } };
const ROOT = (0, language_1.languageRoot)();
(0, node_test_1.after)(() => node_fs_1.default.rmSync(ROOT, { recursive: true, force: true }));
// The facts applyFacts writes for each shape, as measured on a recent sdkgen.
const FACTS = {
    none: { auth: { apikey: false, needs: [], secret: false, required: false }, quick: { readme: { key: false, note: '' } } },
    optional: { auth: { apikey: true, needs: ['apikey'], secret: false, required: false }, quick: { readme: { key: false, note: 'optional' } } },
    required: { auth: { apikey: true, needs: ['apikey'], secret: false, required: true }, quick: { readme: { key: true, note: '' } } },
    basic: { auth: { apikey: true, basic: true, needs: ['apikey', 'secret'], secret: true, required: false }, quick: { readme: { key: true, note: '' } } },
};
const SECURITY = {
    none: undefined,
    optional: { type: 'apiKey', in: 'header', name: 'X-Api-Key' },
    required: { type: 'apiKey', in: 'header', name: 'X-Api-Key' },
    basic: { type: 'http', scheme: 'basic' },
};
function model(shape, facts = true) {
    const target = {};
    for (const name of LANGS)
        target[name] = { name, title: name, active: true, ext: name, module: { name: 'demo' } };
    const kit = {
        info: { title: 'Demo', ...(SECURITY[shape] ? { security: SECURITY[shape] } : {}) },
        entity: { pet: { name: 'pet', active: true, fields: {}, op: { list: { name: 'list', points: [{ m: 'GET', o: '/pets' }] } } } },
        target, feature: {}, doc: {},
    };
    const m = { name: 'demo', main: { kit } };
    if (facts)
        (0, shape_1.withShape)(m, { ...FACTS[shape], env: { apikey: 'DEMO_APIKEY', secret: 'DEMO_SECRET', prefix: 'DEMO' } });
    return m;
}
const sdkPage = (m, lang, edition = 'github-pages') => {
    const examples = Object.fromEntries(LANGS.map(l => [l, (0, sdk_reference_1.setupExample)(m, m.main.kit.target[l], TEMPLATES[edition])]));
    return (0, content_1.pages)((0, content_1.view)(m, EDITION, undefined, ROOT), examples).find(p => p.path === 'sdks/' + lang).markdown;
};
(0, node_test_1.test)('the setup fragment and its sentence follow the credential the model records', () => {
    for (const lang of ['ts', 'py', 'go', 'java']) {
        const none = sdkPage(model('none'), lang);
        strict_1.default.doesNotMatch(none, /apikey|DEMO_APIKEY/, lang);
        strict_1.default.match(none, /This API takes no credential, so this setup fragment passes no options\./);
        strict_1.default.match(none, /Set the server URL for your environment\./);
        const optional = sdkPage(model('optional'), lang);
        const fragment = optional.slice(optional.indexOf('## Set up the client'));
        strict_1.default.match(fragment, /The calls the quick start makes need no credential, so this setup fragment sets none\. The client also accepts one, as the `apikey` option, for a call that needs it; read it from the `DEMO_APIKEY` environment variable/);
        strict_1.default.doesNotMatch(fragment.slice(fragment.indexOf('```')), /apikey|DEMO_APIKEY/, lang);
        const required = sdkPage(model('required'), lang);
        strict_1.default.match(required, /reads the credential from the `DEMO_APIKEY` environment variable and passes it as the `apikey` option\. This client refuses to start without it, except in test mode\./);
        strict_1.default.match(required, /DEMO_APIKEY"?\)?/);
        strict_1.default.match(required, /Set the server URL and credentials for your environment\./);
        const basic = sdkPage(model('basic'), lang);
        strict_1.default.match(basic, /from the `DEMO_APIKEY` and `DEMO_SECRET` environment variables and passes them as the `apikey` and `secret` options\./);
        const code = basic.slice(basic.indexOf('## Set up the client'));
        strict_1.default.match(code, /"secret"|secret:/);
        strict_1.default.match(code, /DEMO_SECRET/);
    }
    strict_1.default.match(sdkPage(model('none'), 'ts'), /new DemoSDK\(\)/);
    strict_1.default.match(sdkPage(model('required'), 'ts'), /new DemoSDK\(\{ apikey: process\.env\.DEMO_APIKEY \}\)/);
    strict_1.default.match(sdkPage(model('none'), 'go'), /client, err := sdk\.New\(\)/);
    strict_1.default.match(sdkPage(model('none'), 'java'), /DemoSDK client = new DemoSDK\(\);/);
});
(0, node_test_1.test)('every language template has a fragment for every credential shape, in both editions', () => {
    strict_1.default.equal(LANGS.length, 23);
    for (const edition of ['github-pages', 'presentation']) {
        strict_1.default.deepEqual(Object.keys(TEMPLATES[edition]).sort(), [...LANGS].sort());
        for (const shape of Object.keys(FACTS))
            for (const lang of LANGS) {
                const m = model(shape);
                const text = (0, sdk_reference_1.setupExample)(m, m.main.kit.target[lang], TEMPLATES[edition]);
                const where = edition + ' ' + lang + ' ' + shape;
                strict_1.default.ok(text.trim(), where);
                strict_1.default.doesNotMatch(text, /\{\{|\}\}/, where);
                if ('none' === shape || 'optional' === shape)
                    strict_1.default.doesNotMatch(text, /apikey|DEMO_APIKEY|DEMO_SECRET/, where);
                if ('required' === shape) {
                    strict_1.default.match(text, /"?apikey"?/, where);
                    strict_1.default.match(text, /DEMO_APIKEY/, where);
                    strict_1.default.doesNotMatch(text, /DEMO_SECRET/, where);
                }
                if ('basic' === shape) {
                    strict_1.default.match(text, /DEMO_APIKEY/, where);
                    strict_1.default.match(text, /DEMO_SECRET/, where);
                    strict_1.default.match(text, /secret/, where);
                }
            }
    }
});
(0, node_test_1.test)('without facts, the declared scheme decides and the fragment matches it', () => {
    strict_1.default.equal((0, credential_1.credential)(model('none', false)).shape, 'none');
    strict_1.default.equal((0, credential_1.credential)(model('required', false)).shape, 'key');
    strict_1.default.equal((0, credential_1.credential)(model('basic', false)).shape, 'keyAndSecret');
    // Computed exactly as before facts existed, so an older project keeps its names.
    strict_1.default.equal((0, credential_1.credential)(model('required', false)).env, 'DEMO_APIKEY');
    strict_1.default.match(sdkPage(model('none', false), 'ts'), /new DemoSDK\(\)/);
    strict_1.default.match(sdkPage(model('basic', false), 'py'), /"secret": os\.environ\.get\("DEMO_SECRET"\)/);
});
(0, node_test_1.test)('a legacy single-string template still renders, whatever the shape', () => {
    const m = model('none');
    strict_1.default.equal((0, sdk_reference_1.setupExample)(m, m.main.kit.target.ts, { ts: 'x({{env}})' }), 'x(DEMO_APIKEY)');
    strict_1.default.match((0, sdk_reference_1.setupExample)(m, m.main.kit.target.py, { ts: 'x' }, TEMPLATES['github-pages']), /DemoSDK\(\)/);
});
(0, node_test_1.test)('the deck tells the same story as the page', () => {
    const deck = (shape) => {
        const m = model(shape);
        return (0, content_1.slides)((0, content_1.view)(m, EDITION, undefined, ROOT), '\n```ts\n' + (0, sdk_reference_1.setupExample)(m, m.main.kit.target.ts, TEMPLATES.presentation) + '\n```\n');
    };
    strict_1.default.match(deck('none'), /The client takes no credential, so the constructor needs no options\./);
    strict_1.default.match(deck('none'), /These calls need no credential/);
    strict_1.default.doesNotMatch(deck('none'), /apikey/);
    strict_1.default.match(deck('optional'), /The first calls need no credential\. For a call that does, pass the `apikey` option/);
    strict_1.default.match(deck('required'), /Pass the credential when you construct the client/);
    strict_1.default.match(deck('required'), /The credential is read from the environment/);
    strict_1.default.match(deck('basic'), /DEMO_SECRET/);
});
(0, node_test_1.test)('every setup sentence passes the house style', () => {
    for (const shape of Object.keys(FACTS))
        for (const unspecified of [false, true]) {
            const c = (0, credential_1.credential)(model(shape));
            if (unspecified)
                c.note = 'unspecified';
            strict_1.default.deepEqual((0, docgen_1.checkText)((0, content_1.setupText)(c), 'setup.md'), [], shape);
        }
});
//# sourceMappingURL=credential.test.js.map