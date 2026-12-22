"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = require("node:test");
const strict_1 = __importDefault(require("node:assert/strict"));
const node_fs_1 = __importDefault(require("node:fs"));
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
const node_child_process_1 = require("node:child_process");
const docgen_1 = require("../dist/docgen");
const language_1 = require("./language");
const PACKAGE = node_path_1.default.resolve(__dirname, '..');
const definitions = new WeakMap();
function model() {
    const m = { name: 'petstore', def: 'petstore.json', origin: 'acme', main: { kit: {
                info: { title: 'Pet API', summary: 'Store and retrieve pet records.', security: { type: 'http', scheme: 'bearer' }, servers: [{ url: 'https://api.example.test' }] },
                target: { ts: { name: 'ts', title: 'TypeScript', active: true, ext: 'ts', module: { name: 'petstore' }, publish: { registry: { active: false, state: 'pending' } } },
                    'go-mcp': { name: 'go-mcp', title: 'MCP server', active: true, module: { name: 'petstore' } } },
                entity: { pet: { name: 'pet', active: true,
                        fields: { id: { n: 'id', h: 'Id', t: 'number', r: true } },
                        op: { load: { name: 'load', points: [{ m: 'GET', o: '/pets/{id}', s: [{ lit: 'pets' }, { var: 'id' }] }] } }
                    } },
                feature: { retry: { name: 'retry', title: 'Retry', active: true, config: { options: { active: false } }, hook: { PreFetch: { active: true } } } },
                doc: { edition: { summary: { kind: 'summary', active: true, output: { path: 'SUMMARY.md' } }, 'github-pages': { kind: 'github-pages', active: true, output: { path: 'docs' } } },
                    target: { 'go-mcp': { kind: 'mcp', tool: { petstore_load: { description: 'Load a pet.', input: { type: 'object', properties: { id: { type: 'integer' } } } } } } } }
            } } };
    definitions.set(m, { openapi: '3.0.3', info: { title: 'Pet API', version: '1' }, paths: {
            '/pets/{id}': { get: {
                    parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
                    responses: { '200': { description: 'Pet record', content: { 'application/json': { schema: { type: 'object' } } } } },
                } },
        } });
    return m;
}
function fixture(m = model()) {
    const root = node_fs_1.default.mkdtempSync(node_path_1.default.join(node_os_1.default.tmpdir(), 'docgen-editions-'));
    const write = (p, s) => { const dest = node_path_1.default.join(root, p); node_fs_1.default.mkdirSync(node_path_1.default.dirname(dest), { recursive: true }); node_fs_1.default.writeFileSync(dest, s); };
    for (const [p, s] of Object.entries((0, docgen_1.scaffoldDefaults)()))
        write('.sdk/' + p, s);
    write('.sdk/package.json', '{}');
    write('.sdk/def/' + m.def, JSON.stringify(definitions.get(m)));
    const apidef = node_path_1.default.dirname(require.resolve('@voxgig/apidef/package.json'));
    node_fs_1.default.mkdirSync(node_path_1.default.join(root, '.sdk/node_modules/@voxgig'), { recursive: true });
    node_fs_1.default.symlinkSync(apidef, node_path_1.default.join(root, '.sdk/node_modules/@voxgig/apidef'), 'dir');
    (0, language_1.compileLanguages)(root);
    for (const [name, e] of Object.entries(m.main.kit.doc.edition)) {
        const from = node_path_1.default.join(PACKAGE, 'project/.sdk/tm/edition', e.kind);
        node_fs_1.default.cpSync(from, node_path_1.default.join(root, '.sdk/tm/edition', name), { recursive: true });
        write('.sdk/dist/cmp/edition/' + name + '/Main_' + name + '.js', 'exports.Main=require(' + JSON.stringify(node_path_1.default.join(PACKAGE, 'dist/docgen.js')) + ').renderEdition');
    }
    return { root, m, write, read: (p) => node_fs_1.default.readFileSync(node_path_1.default.join(root, p), 'utf8'), clean: () => node_fs_1.default.rmSync(root, { recursive: true, force: true }) };
}
(0, node_test_1.test)('a feature page explains itself to a reader who knows none of this', async () => {
    const m = model();
    const f = fixture(m);
    try {
        await (0, docgen_1.generate)({ folder: f.root, model: m });
        const page = f.read('docs/features/retry.html');
        strict_1.default.match(page, /adds behaviour around API calls/);
        strict_1.default.match(page, /features are off by\s*\n?\s*default/);
        strict_1.default.match(page, /defaults compiled into the SDK/);
        strict_1.default.match(page, /points in the request lifecycle/);
        // The model content is still there — the prose is an addition, not a
        // replacement.
        strict_1.default.match(page, /PreFetch/);
    }
    finally {
        f.clean();
    }
});
(0, node_test_1.test)('a feature page never renders a heading with nothing under it', async () => {
    const m = model();
    m.main.kit.feature.proxy = { name: 'proxy', title: 'Outbound proxy', active: true,
        config: { options: {} },
        hook: { PreFetch: { active: false }, PostFetch: { active: false } } };
    const f = fixture(m);
    try {
        await (0, docgen_1.generate)({ folder: f.root, model: m });
        const page = f.read('docs/features/proxy.html');
        // Both sections still appear — a reader asking whether proxy hooks into the
        // pipeline should get an answer, not a missing section.
        strict_1.default.match(page, /Pipeline stages/);
        strict_1.default.match(page, /No pipeline stages are enabled for this feature/);
        strict_1.default.match(page, /This feature takes no configuration options/);
        // And a feature that DOES have active stages still lists them.
        const test = f.read('docs/features/retry.html');
        strict_1.default.match(test, /PreFetch/);
        strict_1.default.ok(!/No pipeline stages are enabled/.test(test));
    }
    finally {
        f.clean();
    }
});
(0, node_test_1.test)('an entity named index does not collide with the API landing page', async () => {
    const m = model();
    m.main.kit.entity.index = { name: 'index', active: true, fields: { id: { n: 'id', h: 'Id', t: 'string', r: true } },
        op: { list: { name: 'list', points: [{ m: 'GET', o: '/index', s: [{ lit: 'index' }] }] } } };
    const f = fixture(m);
    try {
        await (0, docgen_1.generate)({ folder: f.root, model: m });
        // Both pages exist, and they are different pages.
        const overview = f.read('docs/api/index.html');
        const entity = f.read('docs/api/index-entity.html');
        // Both exist and are genuinely different pages. Not "the entity page lacks
        // the words API overview" — every page renders the nav, which links to it.
        strict_1.default.match(overview, /API overview/);
        strict_1.default.notEqual(overview, entity);
        strict_1.default.match(entity, /<h1[^>]*>Index<\/h1>/);
        // And the overview LINKS to the moved page, not to itself — a page that
        // moves without its links is worse than the collision.
        strict_1.default.match(overview, /index-entity\.html/);
    }
    finally {
        f.clean();
    }
});
(0, node_test_1.test)('default scaffold contains summary and Pages, without Slidev', () => {
    const files = (0, docgen_1.scaffoldDefaults)();
    strict_1.default.ok(files['model/edition/summary.aontu']);
    strict_1.default.ok(files['model/edition/github-pages.aontu']);
    strict_1.default.ok(!Object.keys(files).some(p => p.includes('presentation')));
});
(0, node_test_1.test)('the scaffolded Pages edition is off until the project turns it on', () => {
    const { Aontu } = require('aontu');
    const path = node_path_1.default.join(PACKAGE, 'model/docgen.aontu');
    const schema = node_fs_1.default.readFileSync(path, 'utf8');
    const pages = (0, docgen_1.scaffoldDefaults)()['model/edition/github-pages.aontu'].replace(/^@.*\r?\n/, '');
    strict_1.default.equal(new Aontu().generate(schema + '\n' + pages, { path }).main.kit.doc.edition['github-pages'].active, false);
    const on = schema + '\n' + pages + "\nmain: kit: doc: edition: 'github-pages': active: true";
    strict_1.default.equal(new Aontu().generate(on, { path }).main.kit.doc.edition['github-pages'].active, true);
});
(0, node_test_1.test)('all editions render model content; site links resolve and output is deterministic', async () => {
    const m = model();
    m.main.kit.doc.edition.presentation = { kind: 'presentation', active: true, output: { path: 'presentation' } };
    const f = fixture(m);
    try {
        f.write('.sdk/doc/content/start.md', '# Start\n\nRead the [details](nested/details.md).\n');
        f.write('.sdk/doc/content/nested/details.md', '# Details\n\nRead the [start](../start.md).\n');
        const first = await (0, docgen_1.generate)({ folder: f.root, model: m });
        strict_1.default.equal(first.editions.length, 3);
        strict_1.default.match(f.read('SUMMARY.md'), /TypeScript/);
        strict_1.default.match(f.read('docs/api/pet.html'), /Parameters/);
        strict_1.default.match(f.read('docs/api/pet.html'), /Responses/);
        strict_1.default.match(f.read('docs/tools/go-mcp.html'), /petstore_load/);
        strict_1.default.match(f.read('docs/features/retry.html'), /PreFetch/);
        strict_1.default.match(f.read('presentation/slides.md'), /provider: none/);
        for (const p of first.files.filter(p => p.endsWith('.html'))) {
            const html = f.read(p);
            for (const match of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
                const url = match[1].split('#')[0];
                if (!url || /^[a-z]+:/i.test(url))
                    continue;
                strict_1.default.ok(node_fs_1.default.existsSync(node_path_1.default.resolve(f.root, node_path_1.default.dirname(p), url)), p + ' broken link ' + url);
            }
        }
        const before = f.read('docs/index.html');
        await (0, docgen_1.generate)({ folder: f.root, model: m });
        strict_1.default.equal(f.read('docs/index.html'), before);
        const qa = JSON.parse(f.read('.sdk/doc/qa-manifest.json'));
        strict_1.default.ok(qa.files.includes('presentation/slides.md'));
        strict_1.default.ok(qa.files.includes('SUMMARY.md'));
        strict_1.default.ok(qa.files.includes('docs/additional/start.html'));
        strict_1.default.match(f.read('.github/workflows/docgen.yml'), /needs: check/);
        strict_1.default.match(f.read('.github/workflows/docgen.yml'), /voxgig-docgen generate \.\./);
        strict_1.default.doesNotMatch(f.read('.github/workflows/docgen.yml'), /npm run generate|voxgig-model/);
    }
    finally {
        f.clean();
    }
});
(0, node_test_1.test)('filters, aliases, and per-edition styles are independent', async () => {
    const m = model();
    m.main.kit.doc.style = { color: { primary: '#123456' }, font: 'Arial' };
    m.main.kit.doc.edition.summary.filter = { targets: ['ts'] };
    m.main.kit.doc.edition.portal = { kind: 'github-pages', active: true, output: { path: 'portal' }, style: { color: { primary: '#abcdef' } } };
    m.main.kit.doc.ci = { active: false };
    const f = fixture(m);
    try {
        await (0, docgen_1.generate)({ folder: f.root, model: m });
        strict_1.default.doesNotMatch(f.read('SUMMARY.md'), /MCP server/);
        strict_1.default.match(f.read('docs/assets/style.css'), /#123456/);
        strict_1.default.match(f.read('portal/assets/style.css'), /#abcdef/);
        strict_1.default.match(f.read('portal/assets/style.css'), /Arial/);
    }
    finally {
        f.clean();
    }
});
(0, node_test_1.test)('preflight refuses unsafe and overlapping output paths', async () => {
    for (const path of ['../escape', '.sdk', '.git', '.github', '.sdk/model', 'ts', 'docs']) {
        const m = model();
        m.main.kit.doc.edition.summary.output.path = path;
        const f = fixture(m);
        try {
            await strict_1.default.rejects((0, docgen_1.generate)({ folder: f.root, model: m }));
            strict_1.default.ok(!node_fs_1.default.existsSync(node_path_1.default.join(f.root, 'docs/index.html')));
        }
        finally {
            f.clean();
        }
    }
});
(0, node_test_1.test)('dry run writes nothing and stale owned pages are removed', async () => {
    const f = fixture();
    try {
        await (0, docgen_1.generate)({ folder: f.root, model: f.m, control: { dryrun: true } });
        strict_1.default.ok(!node_fs_1.default.existsSync(node_path_1.default.join(f.root, 'docs')));
        await (0, docgen_1.generate)({ folder: f.root, model: f.m });
        f.write('docs/handwritten.txt', 'keep');
        f.m.main.kit.entity.pet.active = false;
        await (0, docgen_1.generate)({ folder: f.root, model: f.m });
        strict_1.default.ok(!node_fs_1.default.existsSync(node_path_1.default.join(f.root, 'docs/api/pet.html')));
        strict_1.default.equal(f.read('docs/handwritten.txt'), 'keep');
    }
    finally {
        f.clean();
    }
});
(0, node_test_1.test)('the prose gate reads what docgen wrote, not what the definition said', () => {
    const { authored, proseText } = require('../dist/qa');
    const { prose } = require('../dist/content');
    const page = '<p>Docgen wrote this.</p><table><tr><td>remvoed amound wehn</td></tr></table>';
    strict_1.default.match(authored(page, 'html'), /Docgen wrote this/);
    strict_1.default.doesNotMatch(authored(page, 'html'), /remvoed|amound|wehn/);
    strict_1.default.match(proseText(page, 'html'), /remvoed/);
    const markdown = 'Docgen wrote this.\n\n| Field | Note |\n| --- | --- |\n| id | remvoed |\n';
    strict_1.default.match(authored(markdown, 'md'), /Docgen wrote this/);
    strict_1.default.doesNotMatch(authored(markdown, 'md'), /remvoed/);
    strict_1.default.equal(prose('Bearer scheme.<br/>\r\n          Enter your token.'), 'Bearer scheme. Enter your token.');
    // Escaping still happens after the unwrapping, so no markup survives.
    strict_1.default.equal(prose('<script>alert(1)</script>'), '&lt;script&gt;alert(1)&lt;/script&gt;');
});
(0, node_test_1.test)('the Vale pass reads the table cells, not only the authored prose', () => {
    const { valeText, authored } = require('../dist/qa');
    const page = '<p>Docgen wrote this.</p><table><tr><td>Vendor described this.</td></tr></table>';
    strict_1.default.match(valeText(page, 'html'), /Docgen wrote this/);
    strict_1.default.match(valeText(page, 'html'), /Vendor described this/);
    // The narrower text still exists, and the house-style rules still use it.
    strict_1.default.doesNotMatch(authored(page, 'html'), /Vendor described this/);
});
(0, node_test_1.test)('house style reads docgen prose; a defect reads everything rendered', () => {
    const { checkText } = require('../dist/qa');
    const voice = 'Use neutral or second-person prose';
    const banned = 'Avoid: leverag(?:e|es|ed|ing)';
    const cell = (body) => '<table><tr><td>' + body + '</td></tr></table>';
    const row = (body) => '| Field | Note |\n| --- | --- |\n| id | ' + body + ' |';
    strict_1.default.ok(checkText('<p>We built this for you.</p>', 'html').includes(voice));
    strict_1.default.ok(checkText('We built this for you.', 'md').includes(voice));
    strict_1.default.ok(!checkText(cell('returned for us'), 'html').includes(voice));
    strict_1.default.ok(!checkText(row('returned for us'), 'md').includes(voice));
    // The banned vocabulary is house style too: it says how THIS project
    // writes. In a table cell the words are a vendor's, and the SDK author
    // cannot edit the specification they came from.
    strict_1.default.ok(checkText('<p>Leverage the API.</p>', 'html').includes(banned));
    strict_1.default.ok(checkText('Leverage the API.', 'md').includes(banned));
    strict_1.default.ok(!checkText(cell('Leverage the API.'), 'html').includes(banned));
    strict_1.default.ok(!checkText(row('Leverage the API.'), 'md').includes(banned));
    // Tone is house style: a vendor's exclamation mark is theirs to keep.
    const exclaim = 'Use statements without exclamation marks';
    strict_1.default.ok(checkText('<p>Fast! Really fast!</p>', 'html').includes(exclaim));
    strict_1.default.ok(!checkText(cell('Fast! Really fast!'), 'html').includes(exclaim));
    const emoji = 'Do not use emoji in documentation';
    strict_1.default.ok(checkText('<p>Done ✨</p>', 'html').includes(emoji));
    strict_1.default.ok(!checkText(cell('Deletes every result. ⚠️'), 'html').includes(emoji));
    // A defect is a defect wherever it appears, cells included.
    strict_1.default.ok(checkText(cell('the the repeated word'), 'html').length > 0);
    // Words either side of code are not repeated: "ignores the `reference_id` the SDK sends".
    strict_1.default.ok(!checkText('<p>ignores the <code>reference_id</code> the SDK sends</p>', 'html').includes('Remove the repeated word'));
    strict_1.default.ok(!checkText('ignores the `reference_id` the SDK sends', 'md').includes('Remove the repeated word'));
    strict_1.default.ok(checkText(cell('an em — dash'), 'html').length > 0);
    strict_1.default.ok(!checkText('<p>See https://docs.microsoft.com/en-us/dotnet/standard</p>', 'html').includes(voice));
    // A route path is not a pronoun.
    strict_1.default.ok(!checkText('<h3><code>GET</code> /me</h3><p>Read /users/me/our or /us.</p>', 'html').includes(voice));
    strict_1.default.ok(checkText('<p>Read it for me.</p>', 'html').includes(voice));
});
(0, node_test_1.test)('a qualified name in vendor prose renders as code, so it is not linted as two sentences', () => {
    const { cell, quoteInline, unmark } = require('../dist/content');
    strict_1.default.equal(cell('See NoFrixion.MoneyMoov.Models.Payout.Amount.'), 'See `NoFrixion.MoneyMoov.Models.Payout.Amount`.');
    strict_1.default.match(unmark(quoteInline('In Models.Payout.Currency, as recorded')).markdown, /In `Models\.Payout\.Currency`, as recorded/);
    strict_1.default.equal(cell('Sorted, e.g. by date. Then paged.'), 'Sorted, for example by date. Then paged.');
    strict_1.default.equal(cell('Version 1.2.3 of the spec.'), 'Version 1.2.3 of the spec.');
    strict_1.default.equal(cell('Read https://docs.example.com/a.b.c now'), 'Read https://docs.example.com/a.b.c now');
});
(0, node_test_1.test)('a relative link in vendor text keeps its label, since it points into the vendor site', () => {
    const { cell, quote, quoteInline, unmark } = require('../dist/content');
    strict_1.default.equal(cell('[Where to find my workspace ID?](../how-to#how-to-find-my-workspaceid)'), 'Where to find my workspace ID?');
    strict_1.default.equal(unmark(quoteInline('See [the guide](guide.md) and [#top](#top)')).markdown, 'See the guide and #top');
    strict_1.default.equal(unmark(quote('See [the guide](additional/guide.md).')).markdown, 'See [the guide](additional/guide.md).');
    strict_1.default.equal(cell('[Docs](https://docs.example.com/a) and [mail](mailto:a@b.c)'), '[Docs](https://docs.example.com/a) and [mail](mailto:a@b.c)');
});
(0, node_test_1.test)('Vale reads everything for defects and only docgen text for house style', () => {
    const Fs = require('node:fs'), Path = require('node:path');
    const { VALE_ALL, VALE_OWN } = require('../dist/qa');
    const ini = Fs.readFileSync(Path.join(__dirname, '../qa/vale.ini'), 'utf8').replace(/\r\n/g, '\n');
    const section = (glob) => ini.split('\n[' + glob + ']\n')[1].split('\n[')[0];
    strict_1.default.match(section('*' + VALE_ALL), /^BasedOnStyles = Vale$/m);
    strict_1.default.match(section('*' + VALE_ALL), /^Vale\.Spelling = error$/m);
    strict_1.default.match(section('*' + VALE_OWN), /^BasedOnStyles = Vale, Google, Docgen$/m);
    strict_1.default.doesNotMatch(ini, /^\[\*\.txt\]$/m);
});
(0, node_test_1.test)('upstream spec prose is normalised before it reaches the gate', () => {
    const { prose } = require('../dist/content');
    strict_1.default.match(prose('Its 1 based. i.e firstpage is 1'), /that is firstpage/);
    strict_1.default.match(prose('e.g a value'), /for example a value/);
    strict_1.default.match(prose('i.e., the thing'), /that is, the thing/);
    // A DOUBLED WORD, from the same spec: "get the the FX held rates for".
    strict_1.default.equal(prose('get the the FX held rates for'), 'get the FX held rates for');
    // But only where repetition is never correct. English has genuine doublings,
    // and tidying a typo must not rewrite meaning.
    strict_1.default.equal(prose('he had had enough'), 'he had had enough');
    strict_1.default.equal(prose('that that is fine'), 'that that is fine');
});
(0, node_test_1.test)('an identifier in a vendor description is rendered as code, not prose', () => {
    const { cell, prose } = require('../dist/content');
    const { proseText } = require('../dist/qa');
    // Both shapes come from real specifications, and both are what made the
    // gate report a spelling mistake and a missing space against text nobody
    // in this project wrote.
    strict_1.default.equal(cell('Supports none, legitimate_interest, or explicit_consent.'), 'Supports none, `legitimate_interest`, or `explicit_consent`.');
    strict_1.default.equal(cell('visible under {{ contact.NAME }}. Note this.'), 'visible under `{{ contact.NAME }}`. Note this.');
    // The extraction the gate reads ignores code, which is the whole mechanism.
    const table = (body) => '| Field | Note |\n| --- | --- |\n| id | ' + body + ' |\n';
    strict_1.default.doesNotMatch(proseText(table(cell('a legitimate_interest value')), 'md'), /legitimate_interest/);
    strict_1.default.match(proseText(table(cell('a legitimate_interest value')), 'md'), /value/);
    // A code span that fuses to the words either side of it is unreadable, and
    // prose() trims, so every fragment boundary has to put the space back.
    strict_1.default.equal(cell('a default_group name'), 'a `default_group` name');
    strict_1.default.equal(cell('default_group'), '`default_group`');
    strict_1.default.equal(cell(''), '');
    strict_1.default.equal(cell(null), '');
    // Ordinary prose is untouched, and a pipe is still escaped.
    strict_1.default.equal(cell('A plain sentence.'), 'A plain sentence.');
    strict_1.default.equal(cell('one | two and a_b_c'), 'one \\| two and `a_b_c`');
    // prose() itself must NOT do this: it feeds the deck, where Slidev
    // interpolates `{{ }}` inside a code span as readily as outside one.
    strict_1.default.doesNotMatch(prose('under {{ contact.NAME }}'), /`/);
});
(0, node_test_1.test)('the first-person rule reads the pronoun, not the country or a hyphenated code', () => {
    const voice = 'Use neutral or second-person prose';
    for (const text of ['Amounts are in US dollars.', 'Deploy to us-east-1 or me-central-1.', 'Send en-us as the locale.']) {
        strict_1.default.ok(!(0, docgen_1.checkText)(text).includes(voice), text);
    }
    for (const text of ['Contact us for access.', 'We send the request.', 'Our API returns records.', 'Tell me more.']) {
        strict_1.default.ok((0, docgen_1.checkText)(text).includes(voice), text);
    }
});
(0, node_test_1.test)('an entity named Me is an identifier, not the first person, on every page', async () => {
    const voice = 'Use neutral or second-person prose';
    const { runQA } = require('../dist/docgen');
    const m = model();
    m.main.kit.entity.me = { name: 'me', active: true,
        fields: { id: { n: 'id', h: 'Id', t: 'string', r: true } },
        op: { load: { name: 'load', points: [{ m: 'GET', o: '/me', s: [{ lit: 'me' }] }] } } };
    definitions.get(m).paths['/me'] = { get: { responses: { '200': { description: 'Who is signed in',
                    content: { 'application/json': { schema: { type: 'object' } } } } } } };
    const f = fixture(m);
    try {
        await (0, docgen_1.generate)({ folder: f.root, model: m });
        strict_1.default.deepEqual(JSON.parse(f.read('.sdk/doc/qa-manifest.json')).identifiers, ['Me', 'Pet']);
        strict_1.default.match(f.read('SUMMARY.md'), /^### .*\bMe\b/m);
        strict_1.default.match(f.read('docs/api/me.html'), /\bMe\b/);
        strict_1.default.deepEqual(runQA('.sdk/doc/qa-manifest.json', f.root, false).errors.filter((e) => e.includes(voice)), []);
    }
    finally {
        f.clean();
    }
    // Only the name is left out: the pronoun in prose is still caught.
    strict_1.default.ok((0, docgen_1.checkText)('Tell me more about Me.', 'md', undefined, [], ['Me']).includes(voice));
    strict_1.default.ok(!(0, docgen_1.checkText)('### Me\n\nThe calling token.', 'md', undefined, [], ['Me']).includes(voice));
    strict_1.default.ok((0, docgen_1.checkText)('### Me\n\nThe calling token.', 'md').includes(voice));
});
(0, node_test_1.test)('an identifier that starts or ends with an underscore is code; emphasis, code and links are kept', () => {
    const { cell } = require('../dist/content');
    strict_1.default.equal(cell('Prefixed drv_ or drvrun_, keyed by _id.'), 'Prefixed `drv_` or `drvrun_`, keyed by `_id`.');
    strict_1.default.equal(cell('An _important_ note.'), 'An _important_ note.');
    strict_1.default.equal(cell('Use `asset_id` as the key.'), 'Use `asset_id` as the key.');
    strict_1.default.equal(cell('See https://example.test/rate_limits for limits.'), 'See https://example.test/rate_limits for limits.');
    strict_1.default.equal(cell('Read asset_id<br>next'), 'Read `asset_id` next');
    strict_1.default.equal(cell('See [limits](https://example.test/rate_limits) or [details](https://example.test/#rate_limits).'), 'See [limits](https://example.test/rate_limits) or [details](https://example.test/#rate_limits).');
    strict_1.default.equal(cell('Read [rate_limits](https://example.test/rate_limits.md).'), 'Read [`rate_limits`](https://example.test/rate_limits.md).');
    const { quoteInline, unmark } = require('../dist/content');
    strict_1.default.equal(unmark(quoteInline('See [details](https://example.test/#rate_limits).')).markdown, 'See [details](https://example.test/#rate_limits).');
});
(0, node_test_1.test)('identifiers in vendor prose outside tables are code, and slots stay out of code', async () => {
    const { quote, quoteInline } = require('../dist/content');
    strict_1.default.doesNotMatch(quote('under {{ contact.NAME }}'), /`/);
    strict_1.default.doesNotMatch(quoteInline('under {{ contact.NAME }}'), /`/);
    const m = model();
    m.main.kit.info.description = 'Records carry an asset_id, keyed by _id.';
    m.main.kit.entity.pet.desc = 'A pet, found by its pet_id.';
    m.main.kit.entity.pet.fields.id.sh = 'Prefixed with drv_.';
    const f = fixture(m);
    try {
        await (0, docgen_1.generate)({ folder: f.root, model: m });
        const summary = f.read('SUMMARY.md');
        strict_1.default.match(summary, /an `asset_id`, keyed by `_id`\./);
        strict_1.default.match(summary, /found by its `pet_id`\./);
        strict_1.default.match(summary, /Prefixed with `drv_`\./);
        for (const [file, format] of [['SUMMARY.md', 'md'], ['docs/index.html', 'html'], ['docs/api/pet.html', 'html']]) {
            strict_1.default.doesNotMatch((0, docgen_1.proseText)(f.read(file), format), /asset_id|\b_id|pet_id|drv_/, file);
        }
    }
    finally {
        f.clean();
    }
});
(0, node_test_1.test)('house style skips vendor text wherever it is rendered, and still reads the project', async () => {
    const { authored } = require('../dist/qa');
    const page = 'Docgen wrote this.\n\n- `url`: The url to which we should POST reports.\n';
    const quoted = ['The url to which we should POST reports.'];
    strict_1.default.match(authored(page, 'md', quoted), /Docgen wrote this/);
    strict_1.default.doesNotMatch(authored(page, 'md', quoted), /POST reports/);
    // A vendor description with a table in it: the page drops the cells, so the
    // quote is matched block by block and the prose after the table still goes.
    const vendor = 'Rate limits apply.\n\n| Header | Meaning |\n| --- | --- |\n| X-Limit | The quota that binds |\n\nClients must be robust to that. We throttle.';
    const html = '<h1>Overview</h1><blockquote><p>Rate limits apply.</p><table><tr><th>Header</th><th>Meaning</th></tr><tr><td>X-Limit</td><td>The quota that binds</td></tr></table><p>Clients must be robust to that. We throttle.</p></blockquote><p>Docgen wrote this.</p>';
    strict_1.default.match(authored(html, 'html', [vendor]), /Docgen wrote this/);
    strict_1.default.doesNotMatch(authored(html, 'html', [vendor]), /robust|throttle|Rate limits/);
    strict_1.default.match(authored(page, 'md'), /POST reports/);
    const { runQA } = require('../dist/docgen');
    const voice = (root) => runQA('.sdk/doc/qa-manifest.json', root, false).errors
        .filter((e) => e.includes('Use neutral or second-person prose'));
    const m = model();
    m.main.kit.info.description = 'Our API is designed for pets. Refer to our documentation.';
    m.main.kit.info.servers[0].description = 'Our production server';
    m.main.kit.entity.pet.fields.id.sh = 'The url to which we should POST delivery reports.';
    definitions.get(m).paths['/pets/{id}'].get.responses['200'].description = 'The pet we found';
    const f = fixture(m);
    try {
        await (0, docgen_1.generate)({ folder: f.root, model: m });
        strict_1.default.deepEqual(voice(f.root), []);
        m.main.kit.doc.brand = { notice: 'We are not affiliated with the API provider.' };
        await (0, docgen_1.generate)({ folder: f.root, model: m });
        strict_1.default.ok(voice(f.root).some((e) => e.startsWith('SUMMARY.md')));
    }
    finally {
        f.clean();
    }
});
(0, node_test_1.test)('a vendor description written in blocks keeps them, as a quotation', async () => {
    const m = model();
    m.main.kit.info.description = 'Send SMS messages.\n\n### Authorization\nAuthorization at SMSAPI uses OAuth 2 tokens.\n\n' +
        '### URL addresses\nAPI URL addresses:\n* `https://api.smsapi.com/` - for secure connections\n* `http://api.smsapi.com/` - for plain connections\n';
    m.main.kit.entity.pet.desc = 'A pet record.\n  It wraps onto a second line.';
    const f = fixture(m);
    try {
        await (0, docgen_1.generate)({ folder: f.root, model: m });
        const summary = f.read('SUMMARY.md');
        strict_1.default.match(summary, /^> ### Authorization\n> Authorization at SMSAPI uses OAuth 2 tokens\.$/m);
        strict_1.default.match(summary, /^> \* `https:\/\/api\.smsapi\.com\/` - for secure connections$/m);
        strict_1.default.match(summary, /^A pet record\. It wraps onto a second line\.$/m);
        const index = f.read('docs/index.html');
        strict_1.default.match(index, /<blockquote>[\s\S]*<h3[^>]*>Authorization<\/h3>[\s\S]*<li><code>https:\/\/api\.smsapi\.com\/<\/code> - for secure connections<\/li>[\s\S]*<\/blockquote>/);
        for (const [text, format] of [[summary, 'md'], [index, 'html']]) {
            strict_1.default.ok(!(0, docgen_1.checkText)(text, format).includes('Remove the repeated word'), format);
        }
    }
    finally {
        f.clean();
    }
});
(0, node_test_1.test)('the project README wording in main.kit.text words over the spec info', async () => {
    const m = model();
    m.main.kit.info.entity_desc = { pet: 'Spec wording for a pet.' };
    m.main.kit.info.description = 'Spec description of the pet service.';
    m.main.kit.text = { title: 'Quokkadex', summary: 'Catalogues zanzibarian pets.', tagline: '',
        entity_desc: { pet: 'A marsupialish pet record.' } };
    const f = fixture(m);
    try {
        await (0, docgen_1.generate)({ folder: f.root, model: m });
        const summary = f.read('SUMMARY.md');
        strict_1.default.match(summary, /^# Quokkadex$/m);
        strict_1.default.match(summary, /Catalogues zanzibarian pets\./);
        strict_1.default.match(summary, /A marsupialish pet record\./);
        strict_1.default.match(f.read('docs/api/index.html'), /Catalogues zanzibarian pets\./);
        const entity = f.read('docs/api/pet.html');
        strict_1.default.match(entity, /A marsupialish pet record\./);
        strict_1.default.match(f.read('docs/index.html'), /Catalogues zanzibarian pets\./);
        for (const page of [summary, f.read('docs/index.html'), f.read('docs/api/index.html'), entity]) {
            strict_1.default.doesNotMatch(page, /Store and retrieve pet records|Spec wording for a pet|Spec description of the pet service/);
        }
        const vocabulary = f.read('.sdk/doc/qa/styles/config/vocabularies/Docgen/accept.txt').split('\n');
        const accepts = (word) => vocabulary.some(line => line && new RegExp('^' + line + '$').test(word));
        for (const word of ['Quokkadex', 'zanzibarian', 'marsupialish'])
            strict_1.default.ok(accepts(word), 'not accepted: ' + word);
    }
    finally {
        f.clean();
    }
});
(0, node_test_1.test)('model prose cannot execute HTML or Vue expressions', async () => {
    const m = model();
    m.main.kit.info.summary = '<script>alert(1)</script> {{ execute() }}';
    m.main.kit.doc.edition.presentation = { kind: 'presentation', active: true, output: { path: 'presentation' } };
    const f = fixture(m);
    try {
        await (0, docgen_1.generate)({ folder: f.root, model: m });
        strict_1.default.doesNotMatch(f.read('docs/index.html'), /<script>alert/);
        strict_1.default.doesNotMatch(f.read('presentation/slides.md'), /\{\{ execute/);
    }
    finally {
        f.clean();
    }
});
(0, node_test_1.test)('text QA gates Markdown, rendered HTML, and Slidev prose but excludes code', () => {
    strict_1.default.ok((0, docgen_1.checkText)('A seamless\nintegration.').length);
    strict_1.default.ok((0, docgen_1.checkText)('<main>A seamless integration.</main>', 'html').length);
    strict_1.default.ok((0, docgen_1.checkText)('---\ntheme: none\n---\n# A seamless integration').length);
    strict_1.default.equal((0, docgen_1.checkText)('Use `seamless` as an identifier.\n```ts\nconst seamless = true\n```').length, 0);
    strict_1.default.equal((0, docgen_1.checkText)('<main>Use the identifier.<pre>seamless</pre></main>', 'html').length, 0);
    strict_1.default.ok((0, docgen_1.checkText)('We make requests.').length);
    strict_1.default.ok((0, docgen_1.checkText)('One — two.').length);
    strict_1.default.equal((0, docgen_1.proseText)('<p>A &amp; B</p>', 'html'), 'A & B');
});
(0, node_test_1.test)('model schema compiles with all three editions and shared style overrides', () => {
    const { Aontu } = require('aontu');
    const source = node_fs_1.default.readFileSync(node_path_1.default.join(PACKAGE, 'model/docgen.aontu'), 'utf8') + '\nmain: kit: doc: style: color: primary: "#123456"\nmain: kit: doc: edition: summary: {kind: "summary", active:true, output:path:"SUMMARY.md"}';
    const all = source + '\nmain: kit: doc: edition: {presentation: {kind: \"presentation\", output:path:\"presentation\"}, \"github-pages\": {kind:\"github-pages\", output:path:\"docs\"}}';
    const out = new Aontu().generate(all, { path: node_path_1.default.join(PACKAGE, 'model/docgen.aontu') });
    strict_1.default.equal(out.main.kit.doc.edition.summary.output.path, 'SUMMARY.md');
    strict_1.default.equal(out.main.kit.doc.style.color.primary, '#123456');
    strict_1.default.equal(Object.keys(out.main.kit.doc.edition).length, 3);
    strict_1.default.throws(() => new Aontu().generate(all + '\nmain: kit: doc: edition: invalid: {kind: \"summary\", active: \"wrong type\", output:path:\"invalid.md\"}', { path: node_path_1.default.join(PACKAGE, 'model/docgen.aontu') }));
});
(0, node_test_1.test)('package manifest and shipped edition trees agree', () => {
    const manifest = require('../project/sdkgen-package.json');
    strict_1.default.deepEqual(manifest.provides.edition, ['summary', 'github-pages', 'presentation']);
    for (const name of manifest.provides.edition)
        strict_1.default.ok(node_fs_1.default.existsSync(node_path_1.default.join(PACKAGE, 'project/.sdk/src/cmp/edition', name, 'Main_' + name + '.ts')));
    const packed = (0, node_child_process_1.spawnSync)('npm', ['pack', '--dry-run', '--json', '--ignore-scripts'], { cwd: PACKAGE, shell: process.platform === 'win32', encoding: 'utf8', env: { ...process.env, npm_config_cache: node_path_1.default.join(node_os_1.default.tmpdir(), 'docgen-npm-cache') } });
    strict_1.default.equal(packed.status, 0, packed.stderr);
    const json = JSON.parse(packed.stdout), entry = Array.isArray(json) ? json[0] : Object.values(json)[0];
    const paths = entry.files.map((f) => f.path);
    strict_1.default.ok(!paths.some((path) => path.startsWith('.sdk/') || path === 'sdkgen-package.json'));
    strict_1.default.equal(manifest.version, require('../package.json').version);
    for (const path of ['qa/vale.ini', 'qa/styles/config/vocabularies/Docgen/reject.txt', 'model/docgen.aontu', 'bin/voxgig-docgen', 'README.md', 'LICENSE', 'project/sdkgen-package.json', 'project/.sdk/tm/edition/github-pages/page.html', 'assets/nunito.woff2', 'assets/nunito.woff2.license.txt', 'admin/setup-github-pages.sh', 'dist/admin/github-pages.js'])
        strict_1.default.ok(paths.includes(path), path);
});
(0, node_test_1.test)('project bootstrap installs defaults once and preserves customised templates', () => {
    const root = node_fs_1.default.mkdtempSync(node_path_1.default.join(node_os_1.default.tmpdir(), 'docgen-bootstrap-'));
    try {
        node_fs_1.default.mkdirSync(node_path_1.default.join(root, '.sdk/model'), { recursive: true });
        node_fs_1.default.writeFileSync(node_path_1.default.join(root, '.sdk/model/sdk.aontu'), 'main: kit: {}\n');
        (0, docgen_1.prepareProject)(root);
        const file = node_path_1.default.join(root, '.sdk/tm/edition/github-pages/page.html');
        strict_1.default.ok(node_fs_1.default.existsSync(file));
        strict_1.default.ok(!node_fs_1.default.existsSync(node_path_1.default.join(root, '.sdk/model/edition/presentation.aontu')));
        node_fs_1.default.writeFileSync(file, 'custom page');
        (0, docgen_1.prepareProject)(root);
        strict_1.default.equal(node_fs_1.default.readFileSync(file, 'utf8'), 'custom page');
        strict_1.default.equal(node_fs_1.default.readFileSync(node_path_1.default.join(root, '.sdk/model/sdk.aontu'), 'utf8').split('edition-index.aontu').length, 2);
        // A LATER DOCGEN THAT ADDS A TEMPLATE FILE STILL REACHES THIS PROJECT.
        // Deleting one stands in for a file the package has and the project has
        // not: the next prepareProject restores it, WITHOUT reverting the
        // customised template beside it, and without introducing an edition the
        // project never asked for.
        const added = node_path_1.default.join(root, '.sdk/tm/edition/github-pages/search.js');
        strict_1.default.ok(node_fs_1.default.existsSync(added));
        node_fs_1.default.rmSync(added);
        (0, docgen_1.prepareProject)(root);
        strict_1.default.ok(node_fs_1.default.existsSync(added));
        strict_1.default.equal(node_fs_1.default.readFileSync(file, 'utf8'), 'custom page');
        strict_1.default.ok(!node_fs_1.default.existsSync(node_path_1.default.join(root, '.sdk/tm/edition/presentation')));
    }
    finally {
        node_fs_1.default.rmSync(root, { recursive: true, force: true });
    }
});
const RETIRED_SETUP = node_fs_1.default.readFileSync(node_path_1.default.join(PACKAGE, 'test/fixture/sdk-setup-0.30.json'), 'utf8');
(0, node_test_1.test)('an unedited setup template from before 0.31 is replaced, and an edited one kept', () => {
    const root = node_fs_1.default.mkdtempSync(node_path_1.default.join(node_os_1.default.tmpdir(), 'docgen-setup-'));
    try {
        node_fs_1.default.mkdirSync(node_path_1.default.join(root, '.sdk/model'), { recursive: true });
        node_fs_1.default.writeFileSync(node_path_1.default.join(root, '.sdk/model/sdk.aontu'), 'main: kit: {}\n');
        (0, docgen_1.prepareProject)(root);
        const file = node_path_1.default.join(root, '.sdk/tm/edition/github-pages/sdk-setup.json');
        const shipped = node_fs_1.default.readFileSync(node_path_1.default.join(PACKAGE, 'project/.sdk/tm/edition/github-pages/sdk-setup.json'), 'utf8');
        node_fs_1.default.writeFileSync(file, RETIRED_SETUP);
        (0, docgen_1.prepareProject)(root);
        strict_1.default.equal(node_fs_1.default.readFileSync(file, 'utf8'), shipped);
        node_fs_1.default.writeFileSync(file, RETIRED_SETUP.replace(/\r?\n/g, '\r\n'));
        (0, docgen_1.prepareProject)(root);
        strict_1.default.equal(node_fs_1.default.readFileSync(file, 'utf8'), shipped);
        const edited = RETIRED_SETUP.replace('process.env', 'process.env ');
        node_fs_1.default.writeFileSync(file, edited);
        (0, docgen_1.prepareProject)(root);
        strict_1.default.equal(node_fs_1.default.readFileSync(file, 'utf8'), edited);
    }
    finally {
        node_fs_1.default.rmSync(root, { recursive: true, force: true });
    }
});
(0, node_test_1.test)('a page generated from an unedited 0.30 setup template follows the credential, not the old fragment', async () => {
    const m = model();
    delete m.main.kit.info.security;
    m.main.kit.info.auth = false;
    const f = fixture(m);
    try {
        f.write('.sdk/tm/edition/github-pages/sdk-setup.json', RETIRED_SETUP);
        await (0, docgen_1.generate)({ folder: f.root, model: m });
        const page = f.read('docs/sdks/ts.html');
        strict_1.default.match(page, /new PetstoreSDK\(\)/);
        strict_1.default.doesNotMatch(page, /apikey|PETSTORE_APIKEY/);
        strict_1.default.match(page, /This API takes no credential/);
    }
    finally {
        f.clean();
    }
});
(0, node_test_1.test)('an SDK page carries the agent prompt and every code block a copy button, even in a project installed before either', async () => {
    const m = model();
    const f = fixture(m);
    try {
        for (const file of ['sdk-prompt.md', 'copy.js'])
            node_fs_1.default.rmSync(node_path_1.default.join(f.root, '.sdk/tm/edition/github-pages', file));
        await (0, docgen_1.generate)({ folder: f.root, model: m });
        const page = f.read('docs/sdks/ts.html');
        strict_1.default.match(page, /<h2 id="set-up-with-a-coding-agent">Set up with a coding agent<\/h2>/);
        strict_1.default.match(page, /Add the Pet API SDK for TypeScript to this project/);
        strict_1.default.match(page, /PETSTORE_APIKEY/);
        strict_1.default.doesNotMatch(f.read('docs/tools/go-mcp.html'), /coding agent/);
        strict_1.default.match(f.read('docs/assets/search.js'), /className='copy'/);
        strict_1.default.match(page, /assets\/search\.js/);
    }
    finally {
        f.clean();
    }
});
(0, node_test_1.test)('the entry gains the .aontu edition index once, whatever the .aon one says', () => {
    for (const [entry, before] of [
        ['sdk.aon', 'main: kit: {}\n@"edition/edition-index.aon"\n'],
        ['sdk.aontu', 'main: kit: {}\n@"edition/edition-index.aontu"\n'],
    ]) {
        const root = node_fs_1.default.mkdtempSync(node_path_1.default.join(node_os_1.default.tmpdir(), 'docgen-entry-'));
        try {
            node_fs_1.default.mkdirSync(node_path_1.default.join(root, '.sdk/model/edition'), { recursive: true });
            node_fs_1.default.writeFileSync(node_path_1.default.join(root, '.sdk/model', entry), before);
            node_fs_1.default.writeFileSync(node_path_1.default.join(root, '.sdk/model/edition/edition-index.aon'), '# Populated by docgen.\n');
            (0, docgen_1.prepareProject)(root);
            const after = node_fs_1.default.readFileSync(node_path_1.default.join(root, '.sdk/model', entry), 'utf8');
            strict_1.default.equal(after.split('edition-index.aontu').length, 2, entry);
            strict_1.default.ok(!after.includes('edition-index.aon"'), entry);
            strict_1.default.match(after, /^@"edition\/edition-index\.aontu"$/m, entry);
            strict_1.default.match(node_fs_1.default.readFileSync(node_path_1.default.join(root, '.sdk/model/edition/edition-index.aontu'), 'utf8'), /^@"\.\/summary\.aontu"$/m, entry);
        }
        finally {
            node_fs_1.default.rmSync(root, { recursive: true, force: true });
        }
    }
});
(0, node_test_1.test)('a bootstrapped project has its legacy index include repaired, and nothing added', () => {
    const setup = (entry, index) => {
        const root = node_fs_1.default.mkdtempSync(node_path_1.default.join(node_os_1.default.tmpdir(), 'docgen-repair-'));
        node_fs_1.default.mkdirSync(node_path_1.default.join(root, '.sdk/model/edition'), { recursive: true });
        node_fs_1.default.mkdirSync(node_path_1.default.join(root, '.sdk/doc'), { recursive: true });
        node_fs_1.default.writeFileSync(node_path_1.default.join(root, '.sdk/doc/setup.json'), '{"version":1}\n');
        node_fs_1.default.writeFileSync(node_path_1.default.join(root, '.sdk/model/sdk.aontu'), entry);
        if (index)
            node_fs_1.default.writeFileSync(node_path_1.default.join(root, '.sdk/model/edition/edition-index.aontu'), '@"./summary.aontu"\n');
        return root;
    };
    const cases = [
        ['x: 1\n@"edition/edition-index.aon"\n', true, 'x: 1\n@"edition/edition-index.aontu"\n'],
        ['@"./edition/edition-index.aontu"\n@"edition/edition-index.aon"\n', true, '@"./edition/edition-index.aontu"\n'],
        ['x: 1\n@"edition/edition-index.aon"\n', false, 'x: 1\n@"edition/edition-index.aon"\n'],
        ['x: 1\n', true, 'x: 1\n'],
    ];
    for (const [before, index, expected] of cases) {
        const root = setup(before, index);
        try {
            (0, docgen_1.prepareProject)(root);
            strict_1.default.equal(node_fs_1.default.readFileSync(node_path_1.default.join(root, '.sdk/model/sdk.aontu'), 'utf8'), expected, JSON.stringify(before));
        }
        finally {
            node_fs_1.default.rmSync(root, { recursive: true, force: true });
        }
    }
});
(0, node_test_1.test)('an untouched Pages edition file from before the default changed takes the current default', () => {
    // Byte for byte what docgen installed from the .aontu rename until the Pages default changed.
    const installed = '@"@voxgig/docgen/model/docgen.aontu"\n' +
        "main: kit: doc: edition: 'github-pages': {\n" +
        "  kind: 'github-pages'\n" +
        '  active: *true | boolean\n' +
        "  base: 'node_modules/@voxgig/docgen/project/.sdk'\n" +
        "  package: '@voxgig/docgen'\n" +
        "  output: path: *'docs' | string\n" +
        '}\n';
    const current = (0, docgen_1.scaffoldDefaults)()['model/edition/github-pages.aontu'];
    const edited = installed.replace("*'docs'", "*'site'");
    const run = (text, bootstrapped, published = false) => {
        const root = node_fs_1.default.mkdtempSync(node_path_1.default.join(node_os_1.default.tmpdir(), 'docgen-retired-'));
        try {
            const write = (p, s) => { node_fs_1.default.mkdirSync(node_path_1.default.dirname(node_path_1.default.join(root, p)), { recursive: true }); node_fs_1.default.writeFileSync(node_path_1.default.join(root, p), s); };
            write('.sdk/model/sdk.aontu', 'main: kit: {}\n@"./edition/edition-index.aontu"\n');
            write('.sdk/model/edition/edition-index.aontu', '@"./summary.aontu"\n@"./github-pages.aontu"\n');
            write('.sdk/model/edition/github-pages.aontu', text);
            if (bootstrapped)
                write('.sdk/doc/setup.json', '{"version":1}\n');
            if (published)
                write('.sdk/model/sdk.json', JSON.stringify({ main: { kit: { doc: { edition: { 'github-pages': { published: true } } } } } }));
            (0, docgen_1.prepareProject)(root);
            return node_fs_1.default.readFileSync(node_path_1.default.join(root, '.sdk/model/edition/github-pages.aontu'), 'utf8');
        }
        finally {
            node_fs_1.default.rmSync(root, { recursive: true, force: true });
        }
    };
    strict_1.default.match(current, /active: \*false/);
    strict_1.default.equal(run(installed, true), current);
    strict_1.default.equal(run(installed, false), current);
    strict_1.default.equal(run(current, true), current);
    strict_1.default.equal(run(edited, true), edited);
    // A project that recorded its site as served relies on the edition being on.
    strict_1.default.equal(run(installed, true, true), installed);
});
(0, node_test_1.test)('local branding assets retain their bytes in the website and presentation', async () => {
    const m = model();
    m.main.kit.doc.style = { logo: 'logo.png', fontFile: 'brand.woff2' };
    m.main.kit.doc.edition.presentation = { kind: 'presentation', active: true, output: { path: 'presentation' } };
    const f = fixture(m), bytes = Buffer.from([0, 1, 127, 128, 255]);
    try {
        node_fs_1.default.mkdirSync(node_path_1.default.join(f.root, '.sdk/doc/assets'), { recursive: true });
        for (const file of ['logo.png', 'brand.woff2'])
            node_fs_1.default.writeFileSync(node_path_1.default.join(f.root, '.sdk/doc/assets', file), bytes);
        await (0, docgen_1.generate)({ folder: f.root, model: m });
        strict_1.default.deepEqual(node_fs_1.default.readFileSync(node_path_1.default.join(f.root, 'docs/assets/logo.png')), bytes);
        strict_1.default.deepEqual(node_fs_1.default.readFileSync(node_path_1.default.join(f.root, 'presentation/assets/font.woff2')), bytes);
        strict_1.default.match(f.read('presentation/global-top.vue'), /logo.png/);
        strict_1.default.match(f.read('docs/assets/style.css'), /DocgenLocal/);
    }
    finally {
        f.clean();
    }
});
(0, node_test_1.test)('SDK defaults and MCP capability limits reflect the model', async () => {
    const m = model();
    delete m.main.kit.doc.target['go-mcp'].tool;
    const f = fixture(m);
    try {
        await (0, docgen_1.generate)({ folder: f.root, model: m });
        strict_1.default.match(f.read('docs/sdks/ts.html'), /https:\/\/api.example.test/);
        strict_1.default.match(f.read('docs/sdks/ts.html'), /Bearer/);
        const mcp = f.read('docs/tools/go-mcp.html');
        strict_1.default.match(mcp, /no active entity supports <code>list<\/code>/);
        strict_1.default.match(mcp, /Supported entities: <code>pet<\/code>/);
        strict_1.default.doesNotMatch(mcp, /&quot;enum&quot;: \[\]/);
        strict_1.default.match(mcp, /<details open><summary>Tools<\/summary>/);
        strict_1.default.equal((0, docgen_1.checkText)(f.read('docs/index.html'), 'html').length, 0);
    }
    finally {
        f.clean();
    }
});
(0, node_test_1.test)('Pages staging excludes project-owned notes and stale output', async () => {
    const { stageSite } = require('../dist/docgen');
    const f = fixture();
    let artifact = '';
    try {
        await (0, docgen_1.generate)({ folder: f.root, model: f.m });
        f.write('.sdk/model/sdk.json', JSON.stringify(f.m));
        f.write('docs/reviews/private-note.md', 'Internal review');
        f.write('docs/old.html', 'Retired page');
        artifact = stageSite(f.root, 'github-pages');
        strict_1.default.ok(node_fs_1.default.existsSync(node_path_1.default.join(artifact, 'index.html')));
        strict_1.default.ok(node_fs_1.default.existsSync(node_path_1.default.join(artifact, '.nojekyll')));
        strict_1.default.ok(!node_fs_1.default.existsSync(node_path_1.default.join(artifact, 'reviews')));
        strict_1.default.ok(!node_fs_1.default.existsSync(node_path_1.default.join(artifact, 'old.html')));
        strict_1.default.match(f.read('.github/workflows/docgen.yml'), /steps.site.outputs.path/);
        node_fs_1.default.unlinkSync(node_path_1.default.join(f.root, 'docs/api/pet.html'));
        strict_1.default.throws(() => stageSite(f.root, 'github-pages'));
    }
    finally {
        f.clean();
        if (artifact)
            node_fs_1.default.rmSync(artifact, { recursive: true, force: true });
    }
});
(0, node_test_1.test)('summary orients readers and links from a nested output location', async () => {
    const m = model();
    m.main.kit.info.description = 'Store pet records and retrieve the current catalogue.';
    m.main.kit.entity.pet.op.list = { name: 'list', points: [{ m: 'GET', o: '/pets', s: [{ lit: 'pets' }] }] };
    definitions.get(m).paths['/pets'] = { get: { security: [], responses: { 200: { description: 'Pet records' } } } };
    m.main.kit.doc.edition.summary.output.path = 'overview/SUMMARY.md';
    const f = fixture(m);
    try {
        await (0, docgen_1.generate)({ folder: f.root, model: m });
        const text = f.read('overview/SUMMARY.md');
        strict_1.default.match(text, /Store pet records and retrieve the current catalogue/);
        strict_1.default.match(text, /curl --fail-with-body --silent --show-error 'https:\/\/api.example.test\/pets'/);
        strict_1.default.match(text, /\.\.\/docs\/api\/pet.html/);
        strict_1.default.match(text, /Choose an SDK/);
        strict_1.default.match(text, /Operational features/);
        strict_1.default.doesNotMatch(text, /curl[^\n]*\{id\}/);
    }
    finally {
        f.clean();
    }
});
(0, node_test_1.test)('summary does not invent anonymous examples or reference an inactive site', async () => {
    const m = model();
    m.main.kit.doc.edition['github-pages'].active = false;
    const f = fixture(m);
    try {
        await (0, docgen_1.generate)({ folder: f.root, model: m });
        strict_1.default.doesNotMatch(f.read('SUMMARY.md'), /curl --|\]\(docs\//);
    }
    finally {
        f.clean();
    }
});
(0, node_test_1.test)('the API reference is structured by entity, route and status', async () => {
    const m = model();
    m.main.kit.entity.pet.fields.Card_CardHolder = { n: 'Card_CardHolder', h: 'Card Card Holder', t: '`$STRING`', r: false };
    definitions.get(m).paths['/pets/{id}'].get = {
        operationId: 'loadPet',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' }, description: 'Pet identifier.' }],
        security: [{ bearerAuth: [] }],
        securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer' } },
        requestBody: { content: { 'application/json': { schema: { type: 'object', required: ['tag'],
                        properties: { tag: { type: 'string', description: 'Short label.' } } } } } },
        responses: { '200': { description: 'Pet record', content: { 'application/json': { schema: {
                            type: 'object', required: ['data'], properties: {
                                data: { type: 'object', required: ['name'], properties: {
                                        name: { type: 'string', description: 'Display name.' },
                                        tags: { type: 'array', items: { type: 'string' } }
                                    } },
                                ok: { type: 'boolean' }
                            }
                        } } } },
            '404': { description: 'No such pet' } }
    };
    definitions.get(m).components = { securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer' } } };
    const f = fixture(m);
    try {
        await (0, docgen_1.generate)({ folder: f.root, model: m });
        const page = f.read('docs/api/pet.html');
        // An index of every route, each link resolving to a heading on the page.
        strict_1.default.match(page, /Operations/);
        strict_1.default.match(page, /href="#get-petsid"/);
        strict_1.default.match(page, /<h3 id="get-petsid" class="operation" data-method="get">/);
        // The index reports what the route returns, from the 2xx description.
        strict_1.default.match(page, /Pet record/);
        // Responses are classed by status family so each is recognisable.
        strict_1.default.match(page, /<h5 id="200-pet-record" class="status" data-status="2xx">/);
        strict_1.default.match(page, /data-status="4xx"/);
        // Authentication in words, not the raw `security` array.
        strict_1.default.match(page, /Authentication: bearer token/);
        strict_1.default.match(page, /loadPet/);
        // Parameters, with where each one goes.
        strict_1.default.match(page, /Parameters/);
        strict_1.default.match(page, /<td>Pet identifier\.<\/td>/);
        strict_1.default.doesNotMatch(page, /\| Parameter \| In/);
        // A generated label does not repeat the word its prefix shares with the name.
        strict_1.default.match(page, /<td>Card Holder<\/td>/);
        // Schemas render as property tables: nested objects flatten to dotted
        // paths, arrays name their element type, and `required` is a column.
        strict_1.default.match(page, /data\.name/);
        strict_1.default.match(page, /array of string/);
        strict_1.default.match(page, /Display name/);
        // ... and the JSON Schema dump they replace is gone.
        strict_1.default.doesNotMatch(page, /&quot;properties&quot;/);
        // The sidebar reaches individual routes, but only for the page being
        // read: every entity page would otherwise list every other page's.
        strict_1.default.match(page, /class="nav-section" href="#get-petsid"/);
        strict_1.default.doesNotMatch(f.read('docs/index.html'), /class="nav-section"/);
        // Operation ids appear in generated prose (specs cross-reference them),
        // so the generated spelling vocabulary has to carry them.
        strict_1.default.match(f.read('.sdk/doc/qa/styles/config/vocabularies/Docgen/accept.txt'), /\[Ll\]\[Oo\]\[Aa\]\[Dd\]\[Pp\]\[Ee\]\[Tt\]/);
    }
    finally {
        f.clean();
    }
});
(0, node_test_1.test)('an entity page shows a call example per SDK target, phrased for its language', async () => {
    const m = model();
    m.main.kit.target.go = { name: 'go', title: 'Go', active: true, ext: 'go', module: { name: 'petstore' } };
    m.main.kit.target.java = { name: 'java', title: 'Java', active: true, ext: 'java', module: { name: 'petstore' } };
    m.main.kit.entity.pet.op.list = { name: 'list', points: [{ m: 'GET', o: '/pets', s: [{ lit: 'pets' }] }] };
    m.main.kit.entity.pet.op.load.points[0].g = { params: [{ k: 'param', n: 'id', r: true, t: 'number' }] };
    definitions.get(m).paths['/pets'] = { get: { responses: { 200: { description: 'Pet records' } } } };
    const f = fixture(m);
    try {
        await (0, docgen_1.generate)({ folder: f.root, model: m });
        const page = f.read('docs/api/pet.html');
        strict_1.default.match(page, /<h2 id="examples">Examples<\/h2>/);
        // Before the fields and the per-route reference: a reader who wants to
        // call the entity sees how before what it carries.
        strict_1.default.ok(page.indexOf('id="examples"') < page.indexOf('id="fields"'));
        // TypeScript, with the id key the model declares, and Go with its own
        // spelling of the same call.
        strict_1.default.match(page, /<h3 id="typescript">TypeScript<\/h3>/);
        strict_1.default.match(page, /<code class="language-ts">const pets = await client\.Pet\(\)\.list\(\)\nconst pet = await client\.Pet\(\)\.load\(\{ id: 1 \}\)\n<\/code>/);
        strict_1.default.match(page, /<h3 id="go">Go<\/h3>/);
        strict_1.default.match(page, /<code class="language-go">pets, err := client\.Pet\(nil\)\.List\(nil, nil\)/);
        strict_1.default.match(page, /pet, err := client\.Pet\(nil\)\.Load\(map\[string\]any\{&quot;id&quot;: 1\}, nil\)/);
        // Each block points at the page that constructs the client it assumes.
        strict_1.default.match(page, /href="\.\.\/sdks\/ts\.html#set-up-the-client"/);
        strict_1.default.match(f.read('docs/sdks/ts.html'), /id="set-up-the-client"/);
        // A tool is not an SDK, and a language sdkgen cannot phrase gets no
        // guessed example.
        strict_1.default.doesNotMatch(page, /<h3 id="mcp-server">/);
        strict_1.default.doesNotMatch(page, /<h3 id="java">/);
        // The code is not prose: the text gate reads none of it.
        strict_1.default.deepEqual((0, docgen_1.checkText)(page, 'html'), []);
        strict_1.default.doesNotMatch((0, docgen_1.proseText)(page, 'html'), /client\.Pet/);
    }
    finally {
        f.clean();
    }
});
(0, node_test_1.test)('the website links back to the SDK repository, declared or derived', async () => {
    // Derived: no `repo` declared, so `<origin>/<name>-sdk` under github.com —
    // the same rule sdkgen uses for go.mod and the package manifests.
    const m = model();
    m.def = 'petstore.json';
    const f = fixture(m);
    try {
        await (0, docgen_1.generate)({ folder: f.root, model: m });
        strict_1.default.match(f.read('docs/index.html'), /class="repo-link" href="https:\/\/github.com\/acme\/petstore-sdk">acme\/petstore-sdk<\/a>/);
        // Every page carries it, not just the index — a reader deep in the
        // reference must be able to get back to the source.
        strict_1.default.match(f.read('docs/api/index.html'), /class="repo-link" href="https:\/\/github.com\/acme\/petstore-sdk"/);
        // The API overview links the OpenAPI definition it was generated from,
        // at the path apidef resolves `def` against.
        strict_1.default.match(f.read('docs/api/index.html'), /href="https:\/\/github.com\/acme\/petstore-sdk\/blob\/main\/.sdk\/def\/petstore.json">OpenAPI specification<\/a>/);
    }
    finally {
        f.clean();
    }
    // Declared: a repo that is not `<origin>/<name>-sdk` says so, and the link
    // follows. This is the case the derivation gets wrong on its own.
    const m2 = model();
    m2.main.kit.repo = { path: 'acme/legacy-client-sdk', host: 'gitlab.example' };
    const f2 = fixture(m2);
    try {
        await (0, docgen_1.generate)({ folder: f2.root, model: m2 });
        strict_1.default.match(f2.read('docs/index.html'), /class="repo-link" href="https:\/\/gitlab.example\/acme\/legacy-client-sdk">acme\/legacy-client-sdk<\/a>/);
        strict_1.default.doesNotMatch(f2.read('docs/index.html'), /petstore-sdk/);
    }
    finally {
        f2.clean();
    }
    // No definition in the model -> no spec link at all. Linking
    // `.sdk/def/undefined` would be a guaranteed 404 on every generated site.
    const m3 = model();
    delete m3.def;
    const f3 = fixture(m3);
    try {
        await (0, docgen_1.generate)({ folder: f3.root, model: m3 });
        strict_1.default.doesNotMatch(f3.read('docs/api/index.html'), /OpenAPI specification|\.sdk\/def\//);
    }
    finally {
        f3.clean();
    }
});
(0, node_test_1.test)('branding, local typography, and a logo-free slide frame survive generation', async () => {
    const m = model();
    m.main.kit.doc.brand = { url: 'https://example.test', label: 'example.test', notice: 'Unofficial SDK. Generated by [Voxgig](https://voxgig.com/). No affiliation with the API provider.', shortNotice: 'Unofficial SDK. {{ literal }}' };
    m.main.kit.doc.style = { mode: 'dark', color: { primary: '#49d49e', darkBackground: '#0e1615', darkText: '#f3f0ec' }, fontFile: 'body.woff2', headingFontFile: 'heading.woff2', monoFile: 'mono.woff2' };
    m.main.kit.doc.edition.presentation = { kind: 'presentation', active: true, output: { path: 'presentation' } };
    const f = fixture(m);
    try {
        for (const name of ['body', 'heading', 'mono']) {
            f.write('.sdk/doc/assets/' + name + '.woff2', 'font fixture');
            f.write('.sdk/doc/assets/' + name + '.woff2.license.txt', 'Font license');
        }
        await (0, docgen_1.generate)({ folder: f.root, model: m });
        strict_1.default.match(f.read('docs/index.html'), /class="provider-link" href="https:\/\/example.test"/);
        strict_1.default.match(f.read('docs/index.html'), /Unofficial SDK/);
        strict_1.default.match(f.read('docs/index.html'), /Generated by <a href="https:\/\/voxgig.com\/">Voxgig<\/a>/);
        strict_1.default.match(f.read('SUMMARY.md'), /Unofficial SDK/);
        strict_1.default.match(f.read('presentation/slides.md'), /colorSchema: dark/);
        strict_1.default.match(f.read('presentation/global-top.vue'), /docgen-frame/);
        strict_1.default.match(f.read('presentation/global-top.vue'), /\$page/);
        strict_1.default.match(f.read('presentation/global-top.vue'), /v-pre>Unofficial SDK. \{\{ literal \}\}/);
        strict_1.default.doesNotMatch(f.read('presentation/global-top.vue'), /<img/);
        strict_1.default.match(f.read('presentation/assets/style.css'), /DocgenHeading/);
        strict_1.default.equal(f.read('docs/assets/heading-font.woff2.license.txt'), 'Font license');
        strict_1.default.equal(f.read('presentation/public/assets/heading-font.woff2.license.txt'), 'Font license');
        strict_1.default.ok(JSON.parse(f.read('.sdk/doc/qa-manifest.json')).files.includes('presentation/global-top.vue'));
        strict_1.default.ok((0, docgen_1.checkText)('<template><footer>This is seamless.</footer></template>', 'vue').length);
        m.main.kit.doc.brand.url = 'javascript:alert(1)';
        await strict_1.default.rejects((0, docgen_1.generate)({ folder: f.root, model: m }), /must use HTTP/);
    }
    finally {
        f.clean();
    }
});
(0, node_test_1.test)('Voxgig defaults and project themes are independent in all visual editions', async () => {
    const m = model();
    m.main.kit.doc.edition.presentation = { kind: 'presentation', active: true, output: { path: 'presentation' } };
    const f = fixture(m);
    try {
        const defaults = (0, docgen_1.styleFor)(m, {});
        strict_1.default.equal(defaults.mode, 'light');
        strict_1.default.equal(defaults.color.primary, '#e70042');
        const { Aontu } = require('aontu');
        const schema = new Aontu().generate(node_fs_1.default.readFileSync(node_path_1.default.join(PACKAGE, 'model/docgen.aontu'), 'utf8'));
        strict_1.default.deepEqual(schema.main.kit.doc.style.color, defaults.color);
        strict_1.default.equal(schema.main.kit.doc.style.font, defaults.font);
        strict_1.default.equal(schema.main.kit.doc.style.mode, defaults.mode);
        await (0, docgen_1.generate)({ folder: f.root, model: m });
        for (const prefix of ['docs', 'presentation']) {
            strict_1.default.match(f.read(prefix + '/assets/style.css'), /--primary:#e70042;--accent:#00c6d8;--background:#f5f5f9;--text:#0a0a0a/);
            strict_1.default.match(f.read(prefix + '/assets/style.css'), /font-family:Nunito/);
            strict_1.default.ok(node_fs_1.default.existsSync(node_path_1.default.join(f.root, prefix, 'assets/nunito.woff2')));
        }
        strict_1.default.ok(node_fs_1.default.existsSync(node_path_1.default.join(f.root, 'presentation/public/assets/nunito.woff2.license.txt')));
        strict_1.default.doesNotMatch(f.read('docs/index.html'), /univec.ai/);
        m.main.kit.doc.style = { mode: 'dark', font: 'Arial', headingFont: 'Arial', color: { primary: '#49d4a1', accent: '#f7bc45', darkBackground: '#0e1615', darkText: '#f3f1ec' } };
        await (0, docgen_1.generate)({ folder: f.root, model: m });
        for (const prefix of ['docs', 'presentation']) {
            strict_1.default.match(f.read(prefix + '/assets/style.css'), /--primary:#49d4a1/);
            strict_1.default.match(f.read(prefix + '/assets/style.css'), /--background:#0e1615;--text:#f3f1ec/);
            strict_1.default.doesNotMatch(f.read(prefix + '/assets/style.css'), /Nunito|#e70042/);
            strict_1.default.ok(!node_fs_1.default.existsSync(node_path_1.default.join(f.root, prefix, 'assets/nunito.woff2')));
        }
        strict_1.default.equal((0, docgen_1.styleFor)(model(), {}).color.primary, '#e70042');
        strict_1.default.equal((0, docgen_1.styleFor)(m, { style: { color: { primary: '#123456' } } }).color.primary, '#123456');
    }
    finally {
        f.clean();
    }
});
(0, node_test_1.test)('Pages admin script and deploy job are generated for an active Pages edition and removed when it is disabled', async () => {
    const m = model(), f = fixture(m);
    try {
        await (0, docgen_1.generate)({ folder: f.root, model: m, control: { dryrun: true } });
        strict_1.default.ok(!node_fs_1.default.existsSync(node_path_1.default.join(f.root, '.sdk/admin/setup-github-pages.sh')));
        await (0, docgen_1.generate)({ folder: f.root, model: m });
        const file = node_path_1.default.join(f.root, '.sdk/admin/setup-github-pages.sh');
        strict_1.default.match(f.read('.sdk/admin/setup-github-pages.sh'), /docgen\/dist\/admin\/github-pages.js/);
        if (process.platform !== 'win32')
            strict_1.default.ok(node_fs_1.default.statSync(file).mode & 0o111);
        strict_1.default.match(f.read('.github/workflows/docgen.yml'), /actions\/deploy-pages/);
        f.write('.sdk/admin/status.sh', '# status belongs to the scaffold\n');
        f.write('.sdk/admin/custom.sh', '# project script\n');
        m.main.kit.doc.edition['github-pages'].active = false;
        await (0, docgen_1.generate)({ folder: f.root, model: m });
        strict_1.default.ok(!node_fs_1.default.existsSync(file));
        strict_1.default.doesNotMatch(f.read('.github/workflows/docgen.yml'), /deploy-pages|pages: write/);
        strict_1.default.ok(node_fs_1.default.existsSync(node_path_1.default.join(f.root, '.sdk/admin/status.sh')));
        strict_1.default.ok(node_fs_1.default.existsSync(node_path_1.default.join(f.root, '.sdk/admin/custom.sh')));
    }
    finally {
        f.clean();
    }
});
// The `run` block of a workflow step, as the runner's shell receives it.
function stepScript(workflow, name) {
    const lines = workflow.split('\n'), indent = (line) => /^ */.exec(line)[0].length;
    const at = lines.findIndex(line => line.trim() === '- name: ' + name);
    const run = lines.findIndex((line, i) => at < i && /^ +run: \|$/.test(line));
    strict_1.default.ok(0 <= at && at < run, 'no run block for ' + name);
    const body = [];
    for (const line of lines.slice(run + 1)) {
        if (line.trim() && indent(line) <= indent(lines[run]))
            break;
        body.push(line);
    }
    const margin = Math.min(...body.filter(line => line.trim()).map(indent));
    return body.map(line => line.slice(margin)).join('\n');
}
(0, node_test_1.test)('the Pages deploy skips a repository with no Pages site, with a notice, and never enables one', async () => {
    const f = fixture();
    try {
        await (0, docgen_1.generate)({ folder: f.root, model: f.m });
        const workflow = f.read('.github/workflows/docgen.yml').replace(/\r\n/g, '\n');
        strict_1.default.doesNotMatch(workflow, /enablement/);
        strict_1.default.match(workflow, /\n  pages:\n(?:    .*\n)*    permissions:\n      pages: read\n/);
        strict_1.default.match(workflow, /\n  deploy:\n    needs: pages\n    if: needs\.pages\.outputs\.site == 'true'\n/);
        strict_1.default.ok(workflow.indexOf('  pages:') < workflow.indexOf('actions/configure-pages'));
        if (process.platform === 'win32')
            return;
        const script = stepScript(workflow, 'Look for the GitHub Pages site');
        const stub = node_path_1.default.join(f.root, 'stub'), calls = node_path_1.default.join(f.root, 'curl-calls');
        node_fs_1.default.mkdirSync(stub);
        node_fs_1.default.writeFileSync(node_path_1.default.join(stub, 'curl'), '#!/bin/sh\necho "$@" >> "$CURL_CALLS"\nprintf %s "$CURL_STATUS"\nexit "$CURL_EXIT"\n', { mode: 0o755 });
        const run = (status, exit = '0') => {
            const output = node_path_1.default.join(f.root, 'output-' + status);
            node_fs_1.default.writeFileSync(output, '');
            const result = (0, node_child_process_1.spawnSync)('bash', ['-e', '-c', script], { encoding: 'utf8', env: { ...process.env,
                    PATH: stub + node_path_1.default.delimiter + process.env.PATH, CURL_STATUS: status, CURL_EXIT: exit, CURL_CALLS: calls,
                    GITHUB_OUTPUT: output, GITHUB_API_URL: 'https://api.github.test', GITHUB_REPOSITORY: 'acme/petstore-sdk', GITHUB_TOKEN: 'token' } });
            return { status: result.status, stdout: result.stdout, output: node_fs_1.default.readFileSync(output, 'utf8') };
        };
        const missing = run('404');
        strict_1.default.equal(missing.status, 0);
        strict_1.default.equal(missing.output.trim(), 'site=false');
        strict_1.default.match(missing.stdout, /^::notice title=GitHub Pages is not enabled::/m);
        strict_1.default.match(missing.stdout, /setup-github-pages\.sh/);
        strict_1.default.match(missing.stdout, /main: kit: doc: edition: 'github-pages': active: false/);
        const present = run('200');
        strict_1.default.equal(present.status, 0);
        strict_1.default.equal(present.output.trim(), 'site=true');
        strict_1.default.doesNotMatch(present.stdout, /::notice/);
        // A refusal or an unreachable API is not evidence that no site exists.
        for (const [status, exit] of [['403', '0'], ['500', '0'], ['000', '7']]) {
            const failed = run(status, exit);
            strict_1.default.notEqual(failed.status, 0, status);
            strict_1.default.equal(failed.output, '', status);
        }
        for (const call of node_fs_1.default.readFileSync(calls, 'utf8').trim().split('\n')) {
            strict_1.default.match(call, /https:\/\/api\.github\.test\/repos\/acme\/petstore-sdk\/pages$/);
            strict_1.default.doesNotMatch(call, /--request|-X |POST|PUT/);
        }
    }
    finally {
        f.clean();
    }
});
(0, node_test_1.test)('the deck teaches capabilities, then a tutorial, then extending with sdkgen', async () => {
    const m = model();
    m.main.kit.doc.edition.deck = { kind: 'presentation', output: { path: 'docs/slidev' } };
    const f = fixture(m);
    try {
        await (0, docgen_1.generate)({ folder: f.root, model: m });
        const deck = f.read('docs/slidev/slides.md');
        const at = (heading) => deck.indexOf('# ' + heading);
        strict_1.default.ok(-1 < at('API capabilities'));
        strict_1.default.ok(at('API capabilities') < at('Tutorial: your first call'));
        strict_1.default.ok(at('Tutorial: your first call') < at('This SDK is generated'));
        const capabilitySlides = (deck.match(/# API capabilities/g) || []).length;
        strict_1.default.ok(4 > capabilitySlides, 'capabilities capped at three slides, got ' + capabilitySlides);
        const many = model();
        many.main.kit.doc.edition.deck = { kind: 'presentation', output: { path: 'docs/slidev' } };
        const pet = many.main.kit.entity.pet;
        for (let i = 0; 40 > i; i++) {
            const clone = JSON.parse(JSON.stringify(pet));
            clone.name = 'pet' + i;
            delete clone.Name;
            many.main.kit.entity['pet' + i] = clone;
        }
        const big = fixture(many);
        try {
            await (0, docgen_1.generate)({ folder: big.root, model: many });
            const bigDeck = big.read('docs/slidev/slides.md');
            strict_1.default.equal((bigDeck.match(/# API capabilities/g) || []).length, 3);
            strict_1.default.match(bigDeck, /and \d+ more, in the API reference/);
        }
        finally {
            big.clean();
        }
        // Act one states what comes with the SDK, features included. They were
        // absent from the deck entirely, though they are half of what it offers.
        strict_1.default.match(deck, /Built-in features/);
        strict_1.default.match(deck, /Authentication/);
        strict_1.default.match(deck, /Step 1: install/);
        strict_1.default.match(deck, /Step 3: call an operation/);
        strict_1.default.match(deck, /await client\.Pet\(\)\.load\(/);
        strict_1.default.match(deck, /Step 4: handle the failure/);
        strict_1.default.match(deck, /catch/);
        // Act three is about the generator, and names the one rule that decides
        // whether a customisation survives.
        strict_1.default.match(deck, /voxgig-sdkgen target add/);
        strict_1.default.match(deck, /voxgig-sdkgen feature add/);
        strict_1.default.match(deck, /project\.aontu/);
    }
    finally {
        f.clean();
    }
});
(0, node_test_1.test)('nested Slidev presentation stages built assets without its source or dependencies', async () => {
    const { stageSite, runQA } = require('../dist/docgen');
    const m = model();
    m.main.kit.doc.edition.deck = { kind: 'presentation', output: { path: 'docs/slidev' } };
    const f = fixture(m);
    let artifact = '';
    try {
        await (0, docgen_1.generate)({ folder: f.root, model: m });
        f.write('.sdk/model/sdk.json', JSON.stringify(m));
        strict_1.default.match(f.read('docs/index.html'), /href="slidev\/index.html"/);
        strict_1.default.match(f.read('docs/api/pet.html'), /href="..\/slidev\/index.html"/);
        strict_1.default.ok(node_fs_1.default.existsSync(node_path_1.default.join(f.root, 'docs/slidev/uno.config.ts')));
        strict_1.default.throws(() => stageSite(f.root, 'github-pages'), /Build presentation deck/);
        strict_1.default.ok(runQA('.sdk/doc/qa-manifest.json', f.root, false).errors.some((error) => error.includes('broken local link')));
        f.write('docs/slidev/dist/index.html', '<h1>Built slides</h1>');
        f.write('docs/slidev/dist/assets/deck.js', 'console.log("deck")');
        strict_1.default.deepEqual(runQA('.sdk/doc/qa-manifest.json', f.root, false).errors, []);
        f.write('docs/slidev/node_modules/private.txt', 'dependency');
        f.write('docs/reviews/notes.md', 'review notes');
        artifact = stageSite(f.root, 'github-pages');
        strict_1.default.equal(node_fs_1.default.readFileSync(node_path_1.default.join(artifact, 'slidev/index.html'), 'utf8'), '<h1>Built slides</h1>');
        strict_1.default.ok(node_fs_1.default.existsSync(node_path_1.default.join(artifact, 'slidev/assets/deck.js')));
        for (const name of ['slides.md', 'package.json', 'uno.config.ts', 'node_modules', 'dist']) {
            strict_1.default.ok(!node_fs_1.default.existsSync(node_path_1.default.join(artifact, 'slidev', name)), name + ' leaked into Pages');
        }
        strict_1.default.ok(!node_fs_1.default.existsSync(node_path_1.default.join(artifact, 'reviews')));
        node_fs_1.default.rmSync(artifact, { recursive: true });
        artifact = '';
        m.main.kit.doc.edition.deck.site = { active: false };
        await (0, docgen_1.generate)({ folder: f.root, model: m });
        f.write('.sdk/model/sdk.json', JSON.stringify(m));
        strict_1.default.doesNotMatch(f.read('docs/index.html'), /class="presentation-link"/);
        artifact = stageSite(f.root, 'github-pages');
        strict_1.default.ok(!node_fs_1.default.existsSync(node_path_1.default.join(artifact, 'slidev')));
    }
    finally {
        f.clean();
        if (artifact)
            node_fs_1.default.rmSync(artifact, { recursive: true, force: true });
    }
});
(0, node_test_1.test)('nested edition paths still reject file and directory collisions', async () => {
    const m = model();
    m.main.kit.doc.edition.presentation = { kind: 'presentation', output: { path: 'docs/api/index.html' } };
    const f = fixture(m);
    try {
        await strict_1.default.rejects((0, docgen_1.generate)({ folder: f.root, model: m }), /overlaps presentation|Duplicate edition output/);
        strict_1.default.ok(!node_fs_1.default.existsSync(node_path_1.default.join(f.root, 'docs/index.html')));
    }
    finally {
        f.clean();
    }
});
(0, node_test_1.test)('build facts supply reference content and QA vocabulary without reading the spec again', async () => {
    const f = fixture();
    try {
        node_fs_1.default.unlinkSync(node_path_1.default.join(f.root, '.sdk/def/' + f.m.def));
        const calls = [];
        await (0, docgen_1.generate)({ folder: f.root, model: f.m, meta: { apidef: { operation: (method, path) => {
                        calls.push(method + ' ' + path);
                        return { operationId: 'astrochronometryLookup', responses: { 200: { description: 'Astrochronometry records' } } };
                    } } } });
        strict_1.default.ok(calls.every(key => key === 'GET /pets/{id}'));
        strict_1.default.match(f.read('docs/api/pet.html'), /Astrochronometry records/);
        const vocabulary = f.read('.sdk/doc/qa/styles/config/vocabularies/Docgen/accept.txt');
        strict_1.default.ok(vocabulary.split('\n').some(line => line && new RegExp('^' + line + '$').test('astrochronometryLookup')));
        strict_1.default.ok(vocabulary.split('\n').some(line => line && new RegExp('^' + line + '$').test('Astrochronometry')));
        await strict_1.default.rejects((0, docgen_1.generate)({ folder: f.root, model: f.m }), /ENOENT/);
    }
    finally {
        f.clean();
    }
});
(0, node_test_1.test)('QA vocabulary keeps snake_case identifiers from the specification whole', async () => {
    const f = fixture();
    try {
        await (0, docgen_1.generate)({ folder: f.root, model: f.m, meta: { apidef: { operation: () => ({ operationId: 'listPets', responses: { 200: { description: 'Deprecated. Use segment_id or ORDER_STATUS instead.' } } }) } } });
        const vocabulary = f.read('.sdk/doc/qa/styles/config/vocabularies/Docgen/accept.txt').split('\n');
        const accepts = (word) => vocabulary.some(line => line && new RegExp('^' + line + '$').test(word));
        for (const word of ['segment_id', 'ORDER_STATUS', 'segment', 'Deprecated'])
            strict_1.default.ok(accepts(word), 'not accepted: ' + word);
    }
    finally {
        f.clean();
    }
});
(0, node_test_1.test)('standalone CLI reads the local specification with compact model points', () => {
    const f = fixture();
    try {
        f.write('.sdk/model/sdk.json', JSON.stringify(f.m));
        const result = (0, node_child_process_1.spawnSync)(process.execPath, [node_path_1.default.join(PACKAGE, 'bin/voxgig-docgen'), 'generate', f.root], { encoding: 'utf8' });
        strict_1.default.equal(result.status, 0, result.stderr);
        strict_1.default.match(f.read('docs/api/pet.html'), /Pet record/);
        strict_1.default.match(f.read('docs/api/pet.html'), /Parameters/);
    }
    finally {
        f.clean();
    }
});
// The guide's contract security, which the definition does not declare.
const GUIDE = "guide: entity: pet: path: '/pets/{id}': op: load: {\n  method: 'GET'\n  contract: security: [{ keyAuth: [] }]\n}\n";
function guarded() {
    const m = model();
    const def = definitions.get(m);
    def.components = { securitySchemes: { keyAuth: { type: 'apiKey', in: 'header', name: 'X-Key' } } };
    const f = fixture(m);
    f.write('.sdk/model/guide/guide.aontu', GUIDE);
    const aontu = node_path_1.default.dirname(require.resolve('aontu/package.json'));
    node_fs_1.default.symlinkSync(aontu, node_path_1.default.join(f.root, '.sdk/node_modules/aontu'), 'dir');
    return f;
}
const siteOf = (root) => Object.fromEntries(walkFiles(node_path_1.default.join(root, 'docs')).map(p => [p, node_fs_1.default.readFileSync(node_path_1.default.join(root, 'docs', p), 'utf8')]));
function walkFiles(dir, at = '') {
    return node_fs_1.default.readdirSync(dir).sort().flatMap(n => node_fs_1.default.statSync(node_path_1.default.join(dir, n)).isDirectory() ? walkFiles(node_path_1.default.join(dir, n), at + n + '/') : [at + n]);
}
(0, node_test_1.test)('standalone generation reads the guide, as an SDK build does', async () => {
    const built = guarded(), standalone = guarded();
    try {
        // What apidef publishes during an SDK build: the parsed definition, with
        // the guide that build unifies from guide.aontu.
        const { parse } = require('@voxgig/apidef');
        const { makeResolved } = require('@voxgig/apidef/dist/resolved');
        const { Aontu } = require('aontu');
        const guidePath = node_path_1.default.join(built.root, '.sdk/model/guide/guide.aontu');
        const guide = new Aontu().generate(GUIDE, { path: guidePath }).guide;
        const def = await parse('OpenAPI', built.read('.sdk/def/' + built.m.def), {});
        await (0, docgen_1.generate)({ folder: built.root, model: built.m, meta: { apidef: makeResolved('openapi3', def, () => guide) } });
        standalone.write('.sdk/model/sdk.json', JSON.stringify(standalone.m));
        const result = (0, node_child_process_1.spawnSync)(process.execPath, [node_path_1.default.join(PACKAGE, 'bin/voxgig-docgen'), 'generate', standalone.root], { encoding: 'utf8' });
        strict_1.default.equal(result.status, 0, result.stderr);
        const page = built.read('docs/api/pet.html');
        strict_1.default.match(page, /Authentication: API key in the header \(<code>keyAuth<\/code>\)/);
        strict_1.default.deepEqual(siteOf(standalone.root), siteOf(built.root));
        // Without the guide the definition alone says nothing about the route.
        node_fs_1.default.rmSync(node_path_1.default.join(standalone.root, '.sdk/model/guide/guide.aontu'));
        strict_1.default.equal((0, node_child_process_1.spawnSync)(process.execPath, [node_path_1.default.join(PACKAGE, 'bin/voxgig-docgen'), 'generate', standalone.root], { encoding: 'utf8' }).status, 0);
        strict_1.default.doesNotMatch(standalone.read('docs/api/pet.html'), /Authentication: API key/);
    }
    finally {
        built.clean();
        standalone.clean();
    }
});
(0, node_test_1.test)('a guide that does not compile stops standalone generation and names the file', () => {
    const f = guarded();
    try {
        f.write('.sdk/model/guide/guide.aontu', 'guide: x: 1\nguide: x: 2\n');
        f.write('.sdk/model/sdk.json', JSON.stringify(f.m));
        const result = (0, node_child_process_1.spawnSync)(process.execPath, [node_path_1.default.join(PACKAGE, 'bin/voxgig-docgen'), 'generate', f.root], { encoding: 'utf8' });
        strict_1.default.notEqual(result.status, 0);
        strict_1.default.match(result.stderr, /Unable to read the guide \.sdk\/model\/guide\/guide\.aontu/);
    }
    finally {
        f.clean();
    }
});
(0, node_test_1.test)('inactive editions do not require a specification', async () => {
    const f = fixture();
    try {
        node_fs_1.default.unlinkSync(node_path_1.default.join(f.root, '.sdk/def/' + f.m.def));
        for (const edition of Object.values(f.m.main.kit.doc.edition))
            edition.active = false;
        strict_1.default.deepEqual(await (0, docgen_1.generate)({ folder: f.root, model: f.m }), { editions: [], files: [], prune: { files: [], folders: [], refused: [] } });
    }
    finally {
        f.clean();
    }
});
// The set of generated files is a function of the model, so a shrinking model
// has to shrink the output tree. Removal authority is the ledger and nothing
// else: see ts/src/ledger.ts.
function twoEntities() {
    const m = model();
    m.main.kit.entity.order = { name: 'order', active: true,
        fields: { id: { n: 'id', h: 'Id', t: 'string', r: true } },
        op: { list: { name: 'list', points: [{ m: 'GET', o: '/orders', s: [{ lit: 'orders' }] }] } } };
    return m;
}
function ledgerOf(f) { return JSON.parse(f.read('.sdk/doc/generated.json')); }
(0, node_test_1.test)('a removed entity takes its own page and nothing else', async () => {
    const m = twoEntities();
    const f = fixture(m);
    try {
        await (0, docgen_1.generate)({ folder: f.root, model: m });
        strict_1.default.ok(node_fs_1.default.existsSync(node_path_1.default.join(f.root, 'docs/api/order.html')));
        strict_1.default.ok(ledgerOf(f).files.includes('docs/api/order.html'));
        f.write('docs/api/hand-written.md', 'A writer added this beside the generated pages.');
        delete m.main.kit.entity.order;
        const result = await (0, docgen_1.generate)({ folder: f.root, model: m });
        strict_1.default.ok(!node_fs_1.default.existsSync(node_path_1.default.join(f.root, 'docs/api/order.html')));
        strict_1.default.deepEqual(result.prune.files, ['docs/api/order.html']);
        strict_1.default.deepEqual(result.prune.refused, []);
        // Everything else in the same directory is untouched, generated or not.
        strict_1.default.match(f.read('docs/api/pet.html'), /<h1[^>]*>Pet<\/h1>/);
        strict_1.default.equal(f.read('docs/api/hand-written.md'), 'A writer added this beside the generated pages.');
        strict_1.default.ok(!ledgerOf(f).files.includes('docs/api/order.html'));
    }
    finally {
        f.clean();
    }
});
(0, node_test_1.test)('a retired edition leaves no empty directory serving a 404', async () => {
    const m = model();
    m.main.kit.doc.edition.presentation = { kind: 'presentation', active: true, output: { path: 'deck' } };
    const f = fixture(m);
    try {
        await (0, docgen_1.generate)({ folder: f.root, model: m });
        strict_1.default.ok(node_fs_1.default.existsSync(node_path_1.default.join(f.root, 'deck/assets/style.css')));
        strict_1.default.ok(node_fs_1.default.existsSync(node_path_1.default.join(f.root, 'deck/public/assets')));
        m.main.kit.doc.edition.presentation.active = false;
        const result = await (0, docgen_1.generate)({ folder: f.root, model: m });
        strict_1.default.ok(!node_fs_1.default.existsSync(node_path_1.default.join(f.root, 'deck')));
        // Deepest first, and the edition's own root is the shallowest it reaches.
        strict_1.default.deepEqual(result.prune.folders, ['deck/public/assets', 'deck/assets', 'deck/public', 'deck']);
        strict_1.default.ok(node_fs_1.default.existsSync(node_path_1.default.join(f.root, 'docs/index.html')));
    }
    finally {
        f.clean();
    }
});
(0, node_test_1.test)('a hand-added file keeps the directory its generated neighbours leave', async () => {
    const f = fixture();
    try {
        f.write('.sdk/doc/content/nested/only.md', '# Only\n\nA nested authored page.\n');
        await (0, docgen_1.generate)({ folder: f.root, model: f.m });
        strict_1.default.ok(node_fs_1.default.existsSync(node_path_1.default.join(f.root, 'docs/additional/nested/only.html')));
        f.write('docs/additional/nested/diagram.svg', '<svg xmlns="http://www.w3.org/2000/svg"/>');
        node_fs_1.default.rmSync(node_path_1.default.join(f.root, '.sdk/doc/content/nested'), { recursive: true });
        const result = await (0, docgen_1.generate)({ folder: f.root, model: f.m });
        strict_1.default.ok(!node_fs_1.default.existsSync(node_path_1.default.join(f.root, 'docs/additional/nested/only.html')));
        strict_1.default.ok(node_fs_1.default.existsSync(node_path_1.default.join(f.root, 'docs/additional/nested/diagram.svg')));
        strict_1.default.deepEqual(result.prune.folders, []);
    }
    finally {
        f.clean();
    }
});
(0, node_test_1.test)('a ledger entry outside the recorded roots is refused, never deleted', async () => {
    const f = fixture();
    try {
        f.write('.sdk/doc/content/start.md', '# Start\n\nAuthored, not generated.\n');
        f.write('.github/workflows/release.yml', 'name: Release\n');
        await (0, docgen_1.generate)({ folder: f.root, model: f.m });
        const outside = node_fs_1.default.mkdtempSync(node_path_1.default.join(node_os_1.default.tmpdir(), 'docgen-outside-'));
        node_fs_1.default.writeFileSync(node_path_1.default.join(outside, 'secret.html'), 'Not docgen output');
        node_fs_1.default.symlinkSync(outside, node_path_1.default.join(f.root, 'docs/away'), 'dir');
        const hostile = ['../escaped.html', '/etc/pwned', '.sdk/doc/content/start.md',
            '.github/workflows/release.yml', 'docs/away/secret.html'];
        const ledger = ledgerOf(f);
        ledger.files.push(...hostile);
        f.write('.sdk/doc/generated.json', JSON.stringify(ledger));
        const result = await (0, docgen_1.generate)({ folder: f.root, model: f.m });
        strict_1.default.deepEqual(result.prune.files, []);
        for (const entry of hostile)
            strict_1.default.ok(result.prune.refused.includes(entry), entry);
        strict_1.default.equal(f.read('.sdk/doc/content/start.md'), '# Start\n\nAuthored, not generated.\n');
        strict_1.default.equal(f.read('.github/workflows/release.yml'), 'name: Release\n');
        strict_1.default.ok(node_fs_1.default.existsSync(node_path_1.default.join(outside, 'secret.html')));
        node_fs_1.default.rmSync(outside, { recursive: true, force: true });
    }
    finally {
        f.clean();
    }
});
(0, node_test_1.test)('an unreadable ledger prunes nothing and says so', async () => {
    const m = twoEntities();
    const f = fixture(m);
    try {
        await (0, docgen_1.generate)({ folder: f.root, model: m });
        delete m.main.kit.entity.order;
        for (const [text, note] of [['{ not json', '<unreadable'], ['{"files":"nope"}', '<files is not a list>'],
            ['{"files":[42],"roots":["docs"]}', '42']]) {
            f.write('.sdk/doc/generated.json', text);
            const result = await (0, docgen_1.generate)({ folder: f.root, model: m });
            strict_1.default.deepEqual(result.prune.files, []);
            strict_1.default.ok(result.prune.refused.some((r) => r.includes(note)), text);
            strict_1.default.ok(node_fs_1.default.existsSync(node_path_1.default.join(f.root, 'docs/api/order.html')));
        }
    }
    finally {
        f.clean();
    }
});
(0, node_test_1.test)('a missing ledger is no licence to delete', async () => {
    const m = twoEntities();
    const f = fixture(m);
    try {
        await (0, docgen_1.generate)({ folder: f.root, model: m });
        node_fs_1.default.unlinkSync(node_path_1.default.join(f.root, '.sdk/doc/generated.json'));
        delete m.main.kit.entity.order;
        const result = await (0, docgen_1.generate)({ folder: f.root, model: m });
        strict_1.default.deepEqual(result.prune, { files: [], folders: [], refused: [] });
        strict_1.default.ok(node_fs_1.default.existsSync(node_path_1.default.join(f.root, 'docs/api/order.html')));
        // And the run that found none writes one, so the next run can prune.
        strict_1.default.ok(ledgerOf(f).roots.includes('docs'));
    }
    finally {
        f.clean();
    }
});
(0, node_test_1.test)('a dry run deletes nothing and reports what it would delete', async () => {
    const m = twoEntities();
    const f = fixture(m);
    try {
        await (0, docgen_1.generate)({ folder: f.root, model: m });
        const before = f.read('.sdk/doc/generated.json');
        delete m.main.kit.entity.order;
        const result = await (0, docgen_1.generate)({ folder: f.root, model: m, control: { dryrun: true } });
        strict_1.default.deepEqual(result.prune.files, ['docs/api/order.html']);
        strict_1.default.ok(node_fs_1.default.existsSync(node_path_1.default.join(f.root, 'docs/api/order.html')));
        strict_1.default.equal(f.read('.sdk/doc/generated.json'), before);
        f.write('.sdk/model/sdk.json', JSON.stringify(m));
        const reported = (0, node_child_process_1.spawnSync)(process.execPath, [node_path_1.default.join(PACKAGE, 'bin/voxgig-docgen'), 'generate', f.root, '--dry-run'], { encoding: 'utf8' });
        strict_1.default.equal(reported.status, 0, reported.stderr);
        strict_1.default.match(reported.stdout, /would remove docs\/api\/order\.html/);
        strict_1.default.ok(node_fs_1.default.existsSync(node_path_1.default.join(f.root, 'docs/api/order.html')));
    }
    finally {
        f.clean();
    }
});
(0, node_test_1.test)('a stored record without roots still retires its own files', async () => {
    const m = model();
    m.main.kit.doc.edition.presentation = { kind: 'presentation', active: true, output: { path: 'deck' } };
    const f = fixture(m);
    try {
        await (0, docgen_1.generate)({ folder: f.root, model: m });
        f.write('.sdk/doc/generated.json', JSON.stringify({ files: ledgerOf(f).files }));
        m.main.kit.doc.edition.presentation.active = false;
        const result = await (0, docgen_1.generate)({ folder: f.root, model: m });
        strict_1.default.ok(result.prune.files.includes('deck/slides.md'));
        strict_1.default.ok(!node_fs_1.default.existsSync(node_path_1.default.join(f.root, 'deck/slides.md')));
        // Directory removal needs a root to stop at, so it waits for the rewrite.
        strict_1.default.deepEqual(result.prune.folders, []);
        strict_1.default.ok(node_fs_1.default.existsSync(node_path_1.default.join(f.root, 'deck')));
        const after = await (0, docgen_1.generate)({ folder: f.root, model: m });
        strict_1.default.deepEqual(after.prune, { files: [], folders: [], refused: [] });
    }
    finally {
        f.clean();
    }
});
// A self-referential response schema must not stall the guide's field walk.
// Unguarded, it holds a core at 99% with flat memory and writes nothing, so the
// timeout fails the case here rather than hanging the suite.
(0, node_test_1.test)('a recursive response schema does not stall the summary', { timeout: 20000 }, () => {
    const { summary } = require('../dist/content');
    const selfRef = {
        type: 'object',
        properties: { name: { type: 'string', description: 'The thing name.' } },
    };
    selfRef.properties.child = selfRef;
    const shared = { type: 'object', properties: { ref: selfRef } };
    const facts = {
        responses: {
            '200': {
                description: 'OK',
                content: { 'application/json': { schema: selfRef } },
                extra: shared,
            },
        },
    };
    const v = {
        title: 'T', description: 'D', targets: [], kit: { doc: {} }, info: {},
        features: [], edition: { output: { path: 'SUMMARY.md' } },
        resolved: { operation: () => facts },
        entities: [{
                name: 'thing', Name: 'Thing', short: 'A thing',
                fields: { name: { n: 'name', sh: 'fallback' } },
                op: { load: { name: 'load', points: [{ m: 'GET', o: '/thing' }] } },
            }],
    };
    const md = summary(v);
    strict_1.default.match(md, /Thing/);
    // The walk still collected the description it was there to find.
    strict_1.default.match(md, /The thing name\./);
});
// Resolved facts are a graph, so a schema reached from many places is harvested
// once per path unless identity stops it. Unguarded, the collected text outgrows
// the longest string V8 allocates and generation dies in Array.join.
(0, node_test_1.test)('a shared response graph does not outgrow the QA vocabulary join', { timeout: 60000 }, async () => {
    const f = fixture();
    try {
        node_fs_1.default.unlinkSync(node_path_1.default.join(f.root, '.sdk/def/' + f.m.def));
        // Wide sharing at every level: small as a graph, vast as a tree.
        let node = { type: 'string', description: 'Leaf description text.' };
        for (let d = 0; d < 12; d++) {
            const parent = { type: 'object', description: 'Level ' + d + ' description.', properties: {} };
            for (let i = 0; i < 8; i++)
                parent.properties['p' + i] = node;
            node = parent;
        }
        const facts = {
            operationId: 'sharedGraphLookup',
            responses: { 200: { description: 'Shared graph records', content: { 'application/json': { schema: node } } } },
        };
        await (0, docgen_1.generate)({ folder: f.root, model: f.m, meta: { apidef: { operation: () => facts } } });
        const vocabulary = f.read('.sdk/doc/qa/styles/config/vocabularies/Docgen/accept.txt');
        strict_1.default.ok(vocabulary.split('\n').some(line => line && new RegExp('^' + line + '$').test('sharedGraphLookup')), 'the operation id did not reach the vocabulary');
        // Bounded: the cap is on unique words, not on how many paths reach them.
        strict_1.default.ok(vocabulary.split('\n').length < 40000, 'vocabulary is unbounded: ' + vocabulary.split('\n').length);
    }
    finally {
        f.clean();
    }
});
// A recent sdkgen's helpers throw on a model whose facts were never applied,
// as one read from sdk.json is.
(0, node_test_1.test)('a model without facts takes them from the installed sdkgen, once', () => {
    let calls = 0;
    const sdkgen = { applyFacts: (m) => { calls++; m.main.kit.fact = {}; } };
    const bare = { main: { kit: { target: {} } } };
    strict_1.default.equal((0, docgen_1.withFacts)(bare, sdkgen), bare);
    strict_1.default.deepEqual(bare.main.kit, { target: {}, fact: {} });
    (0, docgen_1.withFacts)(bare, sdkgen);
    strict_1.default.equal(calls, 1);
    strict_1.default.doesNotThrow(() => (0, docgen_1.withFacts)({ main: { kit: {} } }, {}));
});
//# sourceMappingURL=docgen.test.js.map