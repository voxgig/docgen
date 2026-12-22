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
const sdkgen_1 = require("@voxgig/sdkgen");
const content_1 = require("../dist/content");
const sdk_reference_1 = require("../dist/sdk-reference");
const docgen_1 = require("../dist/docgen");
const shape_1 = require("./shape");
const language_1 = require("./language");
const PACKAGE = node_path_1.default.resolve(__dirname, '..');
const TM = node_path_1.default.join(PACKAGE, 'project/.sdk/tm/edition/github-pages');
const SETUP = JSON.parse(node_fs_1.default.readFileSync(node_path_1.default.join(TM, 'sdk-setup.json'), 'utf8'));
const PROMPT = node_fs_1.default.readFileSync(node_path_1.default.join(TM, 'sdk-prompt.md'), 'utf8');
const LANGS = Object.keys(SETUP);
const EDITION = { name: 'github-pages', kind: 'github-pages', output: { path: 'docs' } };
const ROOT = (0, language_1.languageRoot)();
(0, node_test_1.after)(() => node_fs_1.default.rmSync(ROOT, { recursive: true, force: true }));
const AUTH = {
    none: { auth: { apikey: false, needs: [], secret: false }, quick: { readme: { key: false, note: '' } } },
    optional: { auth: { apikey: true, needs: ['apikey'], secret: false }, quick: { readme: { key: false, note: 'optional' } } },
    required: { auth: { apikey: true, needs: ['apikey'], secret: false }, quick: { readme: { key: true, note: '' } } },
    basic: { auth: { apikey: true, needs: ['apikey', 'secret'], secret: true }, quick: { readme: { key: true, note: '' } } },
};
function model(shape) {
    const target = {};
    for (const name of LANGS)
        target[name] = { name, title: 'Lang ' + name, active: true, module: { name: 'demo' } };
    target['go-mcp'] = { name: 'go-mcp', title: 'MCP server', active: true, module: { name: 'demo' } };
    return (0, shape_1.withShape)({ name: 'demo', origin: 'acme', main: { kit: {
                info: { title: 'Demo' },
                entity: { pet: { name: 'pet', active: true, fields: { id: { n: 'id', t: '`$STRING`', r: true } },
                        op: { list: { name: 'list', points: [{ m: 'GET', o: '/pets' }] }, load: { name: 'load', points: [{ m: 'GET', o: '/pets/{id}' }] } } } },
                target, feature: {}, doc: {},
            } } }, { ...AUTH[shape], env: { apikey: 'DEMO_APIKEY', secret: 'DEMO_SECRET' } });
}
function sitePages(m) {
    const examples = Object.fromEntries(Object.values(m.main.kit.target).map(t => [t.name, (0, sdk_reference_1.setupExample)(m, t, SETUP)]));
    return (0, content_1.pages)((0, content_1.view)(m, EDITION, undefined, ROOT), examples, PROMPT);
}
const promptOf = (markdown) => {
    const at = markdown.indexOf('## Set up with a coding agent');
    if (at < 0)
        return '';
    const rest = markdown.slice(at);
    const open = rest.indexOf('````text') >= 0 ? '````text\n' : '```text\n';
    const start = rest.indexOf(open) + open.length;
    return rest.slice(start, rest.indexOf('\n' + open.slice(0, -5) + '\n', start));
};
(0, node_test_1.test)('every SDK page carries an agent prompt naming its package and its credential', () => {
    for (const shape of Object.keys(AUTH)) {
        const m = model(shape), all = sitePages(m);
        for (const lang of LANGS) {
            const page = all.find(p => p.path === 'sdks/' + lang).markdown;
            const prompt = promptOf(page);
            const where = shape + ' ' + lang;
            strict_1.default.ok(prompt, where);
            strict_1.default.ok(prompt.includes('`' + (0, sdkgen_1.packageName)(m, lang) + '`'), where);
            strict_1.default.match(prompt, /Do not install or run the SDK generator/, where);
            strict_1.default.match(prompt, /README\.md/, where);
            strict_1.default.match(prompt, /REFERENCE\.md/, where);
            strict_1.default.match(prompt, /`list` on the Pet entity/, where);
            if ('none' === shape) {
                strict_1.default.doesNotMatch(prompt, /apikey|DEMO_APIKEY|secret/i, where);
                strict_1.default.match(prompt, /This API takes no credential, so pass no credential option to the client\./, where);
            }
            if ('optional' === shape)
                strict_1.default.match(prompt, /created without one\. If a later call needs it, pass it as the `apikey` option, read from the `DEMO_APIKEY` environment variable/, where);
            if ('required' === shape)
                strict_1.default.match(prompt, /reads the API key from the `DEMO_APIKEY` environment variable\. Ask the user to set that variable/, where);
            if ('basic' === shape)
                strict_1.default.match(prompt, /`DEMO_APIKEY` environment variable and the secret from `DEMO_SECRET`/, where);
            // The setup fragment in the prompt is the one the page shows.
            strict_1.default.ok(prompt.includes((0, sdk_reference_1.setupExample)(m, m.main.kit.target[lang], SETUP).split('\n').pop().trim()), where);
        }
        const mcp = all.find(p => p.path === 'tools/go-mcp').markdown;
        strict_1.default.doesNotMatch(mcp, /coding agent/);
    }
});
(0, node_test_1.test)('the prompt shows the first call in the languages docgen can phrase one in', () => {
    const all = sitePages(model('required'));
    strict_1.default.match(promptOf(all.find(p => p.path === 'sdks/ts').markdown), /    const pets = await client\.Pet\(\)\.list\(/);
    strict_1.default.match(promptOf(all.find(p => p.path === 'sdks/py').markdown), /    pets = client\.Pet\(\)\.list\(/);
    strict_1.default.match(promptOf(all.find(p => p.path === 'sdks/java').markdown), /`list` on the Pet entity, as the README's quick start shows\./);
});
(0, node_test_1.test)('the prompt wording passes the house style', () => {
    for (const shape of Object.keys(AUTH))
        for (const lang of ['ts', 'java']) {
            const prompt = promptOf(sitePages(model(shape)).find(p => p.path === 'sdks/' + lang).markdown);
            const words = prompt.split('\n').filter(line => !/^ {4}/.test(line)).join('\n');
            strict_1.default.deepEqual((0, docgen_1.checkText)(words, 'prompt.md'), [], shape + ' ' + lang);
        }
});
//# sourceMappingURL=agent-prompt.test.js.map