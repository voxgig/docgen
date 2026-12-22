"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.METHODS = exports.quoteInline = exports.cell = exports.code = exports.prose = exports.html = void 0;
exports.unmark = unmark;
exports.quote = quote;
exports.entityPage = entityPage;
exports.fence = fence;
exports.rows = rows;
exports.repoLinkFor = repoLinkFor;
exports.specLink = specLink;
exports.readmeText = readmeText;
exports.view = view;
exports.surface = surface;
exports.installation = installation;
exports.summary = summary;
exports.quotedSummary = quotedSummary;
exports.operationFacts = operationFacts;
exports.slugFor = slugFor;
exports.typeName = typeName;
exports.setupText = setupText;
exports.agentPrompt = agentPrompt;
exports.pages = pages;
exports.slideBodies = slideBodies;
exports.slides = slides;
exports.quotedSlides = quotedSlides;
const sdk_reference_1 = require("./sdk-reference");
const credential_1 = require("./credential");
const examples_1 = require("./examples");
const jostraca_1 = require("jostraca");
const node_path_1 = __importDefault(require("node:path"));
const sdkgen_1 = require("@voxgig/sdkgen");
const MarkdownIt = require('markdown-it');
const md = new MarkdownIt({ html: false });
const html = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
exports.html = html;
const NEVER_DOUBLED = ['the', 'a', 'an', 'of', 'to', 'and', 'in', 'for', 'on', 'at', 'by', 'with', 'from'];
const undouble = (s) => s.replace(new RegExp('\\b(' + NEVER_DOUBLED.join('|') + ')([ \\t]+\\1)+\\b', 'gi'), '$1');
const unwrap = (s) => s.replace(/<\s*br\s*\/?\s*>/gi, ' ').replace(/<\/?\s*p\s*>/gi, ' ').replace(/\s+/g, ' ').trim();
const prose = (v) => (0, exports.html)(unwrap(undouble(String(v ?? ''))).replace(/\be\.g\.?(?![a-z])/gi, 'for example').replace(/\bi\.e\.?(?![a-z])/gi, 'that is').replace(/\s*—\s*/g, ', ')).replace(/\{/g, '&#123;').replace(/\}/g, '&#125;');
exports.prose = prose;
const code = (v) => '`' + String(v ?? '').replace(/`/g, '') + '`';
exports.code = code;
// Vendor schema descriptions name enum values and template slots inline. As
// prose they are linted as English; they are not prose, and both extractions
// ignore code. Slots in cells only: prose escapes braces to defuse Slidev,
// which interpolates inside a code span too. No table reaches a deck.
const SLOT = /\{\{[^{}]*\}\}/;
// A word with an underscore anywhere in it; one wrapped in underscores is emphasis.
const IDENTIFIER = /(?<!\w)(?=\w*_)(?=\w*[A-Za-z])(?!_\w*_(?!\w))\w+/;
// A qualified name such as Models.Payout.Amount. Two-letter segments keep e.g and i.e prose.
const DOTTED = /(?<![\w.])[A-Za-z_]\w+(?:\.[A-Za-z_]\w+){2,}(?![\w])/;
// Already code, or a URL or link destination that a code span would break.
const KEPT = /(?<kept>(?<ticks>`+)[^`]*?\k<ticks>|\b[a-z][a-z0-9+.-]*:\/\/[^\s<>"')\]]+|\]\([^()\s]*\))/;
const tokens = (...parts) => new RegExp(parts.map(part => part.source).join('|'), 'gi');
const CELL_CODE = tokens(KEPT, SLOT, DOTTED, IDENTIFIER), PROSE_CODE = tokens(KEPT, DOTTED, IDENTIFIER);
function withCode(source, found) {
    // prose() trims, which is right for a whole cell and wrong for a fragment
    // of one: without this a code span fuses to the words either side of it.
    const span = (text) => {
        const lead = /^\s/.test(text) ? ' ' : '', tail = /\s$/.test(text) ? ' ' : '';
        const body = (0, exports.prose)(text);
        return '' === body ? (lead || tail) : lead + body + tail;
    };
    const text = unwrap(source), parts = [];
    let at = 0;
    for (const match of text.matchAll(found)) {
        parts.push(span(text.slice(at, match.index)), match.groups?.kept ? span(match[0]) : (0, exports.code)(match[0]));
        at = match.index + match[0].length;
    }
    parts.push(span(text.slice(at)));
    return parts.join('').trim();
}
// A relative link in a spec fragment points into the vendor's own site, from
// a page docgen cannot know, so it keeps its label and loses the link. quote()
// keeps links: its text can be the project's own, where a relative link works.
const unlinkRelative = (text) => text.replace(/\[([^\]]*)\]\((?![a-z][a-z\d+.-]*:|\/\/)[^)\s]*\)/gi, '$1');
// GFM escapes a pipe inside an inline span the same way, so this stays
// correct for the code spans withCode() writes.
const cell = (v) => withCode(unlinkRelative(String(v ?? '')), CELL_CODE).replace(/\|/g, '\\|');
exports.cell = cell;
// Vendor text is marked where it is rendered, and the marks become the page's
// quotes, so the house-style rules can leave it out whatever markup surrounds it.
const MARKS = /[\uE000\uE001]/g;
const mark = (text) => '' === text ? '' : '\uE000' + text + '\uE001';
function unmark(text) {
    const quotes = new Set();
    const clean = text.replace(/\uE000([^\uE000\uE001]*)\uE001/g, (_, quote) => {
        quotes.add(quote);
        return quote;
    }).replace(MARKS, '');
    return { markdown: clean, quotes: [...quotes].sort() };
}
const quoteText = (v) => mark(withCode(String(v ?? '').replace(MARKS, ''), PROSE_CODE));
const quoteInline = (v) => quoteText(unlinkRelative(String(v ?? '')));
exports.quoteInline = quoteInline;
// A vendor description given its own block keeps the blocks it was written in:
// flattened, a heading runs into the paragraph under it. More than one block is
// a quotation; code blocks are escaped and nothing else.
function quote(v) {
    const lines = String(v ?? '').replace(MARKS, '').replace(/\r\n?/g, '\n')
        .replace(/<\s*br\s*\/?\s*>[ \t]*\n?/gi, '\n').replace(/<\/?\s*p\s*>/gi, '\n\n')
        .split('\n').map(line => line.trimEnd());
    const margin = Math.min(...lines.slice(1).filter(Boolean).map(line => /^\s*/.exec(line)[0].length));
    const text = [lines[0].trim(), ...lines.slice(1).map(line => Number.isFinite(margin) ? line.slice(margin) : line)]
        .join('\n').replace(/\n{3,}/g, '\n\n').trim();
    const blocks = md.parse(text, {});
    if (!blocks.length || (3 === blocks.length && 'paragraph_open' === blocks[0].type))
        return quoteText(text);
    const fenced = new Set();
    for (const block of blocks)
        if (['fence', 'code_block'].includes(block.type)) {
            for (let line = block.map[0]; line < block.map[1]; line++)
                fenced.add(line);
        }
    return mark(text.split('\n').map((line, at) => {
        const body = fenced.has(at) ? (0, exports.html)(line).replace(/\{/g, '&#123;').replace(/\}/g, '&#125;')
            : /^\s*/.exec(line)[0] + withCode(line, PROSE_CODE);
        return '' === body.trim() ? '>' : '> ' + body;
    }).join('\n'));
}
const RESERVED_API_PAGES = new Set(['index']);
function entityPage(name) {
    const slug = encodeURIComponent(name);
    return RESERVED_API_PAGES.has(slug) ? slug + '-entity' : slug;
}
function fence(text, language = 'json') {
    const marker = '`'.repeat(Math.max(3, ...Array.from(text.matchAll(/`+/g), m => m[0].length + 1)));
    return '\n' + marker + language.replace(/[^\w+-]/g, '') + '\n' + text + '\n' + marker + '\n';
}
function rows(map) {
    return Object.keys(map ?? {}).sort().filter(n => !n.includes('$'))
        .map(name => ({ ...map[name], name: map[name]?.name || name }))
        .filter(item => item.active !== false);
}
function pick(items, selected = []) {
    for (const n of selected)
        if (!items.some(i => i.name === n))
            throw new Error('Unknown or inactive documentation selection: ' + n);
    return selected.length ? items.filter(i => selected.includes(i.name)) : items;
}
// The SDK's own repository. sdkgen's `repoInfo` is THE implementation of the
// `main: kit: repo` rule (explicit path, else `<origin>/<name>-sdk`); it
// already decides the go module path and every manifest URL, so the website
// must not re-derive it — a link that disagrees with the published
// `repository` URL is worse than no link.
function repoLinkFor(model) {
    const info = (0, sdkgen_1.repoInfo)(model);
    return { url: info.repoUrl, path: info.path };
}
// The OpenAPI definition this SDK is generated from, at its canonical place
// in the repository: apidef resolves `def` against `.sdk/def/`. Returns ''
// when the model carries no definition, so a hand-built model links nothing
// rather than linking a 404.
function specLink(model) {
    const def = model?.def;
    if (!def || 'string' !== typeof def)
        return '';
    const branch = model?.main?.kit?.doc?.ci?.branch || 'main';
    return repoLinkFor(model).url + '/blob/' + encodeURIComponent(branch) +
        '/.sdk/def/' + encodeURIComponent(def);
}
// The project's README wording over the spec's. An sdkgen without modelText
// predates main.kit.text, so its models carry none.
function readmeText(model) {
    return 'function' === typeof sdkgen_1.modelText ? (0, sdkgen_1.modelText)(model) : (model?.main?.kit?.info ?? {});
}
function view(model, edition, resolved, root) {
    const kit = model.main.kit;
    const entities = pick(rows(kit.entity), edition.filter?.entities);
    const targets = pick(rows(kit.target), edition.filter?.targets);
    const features = pick(rows(kit.feature), edition.filter?.features);
    entities.forEach(e => (0, jostraca_1.names)(e, e.name));
    const info = readmeText(model);
    // A summary the project wrote in main.kit.text words over the spec's own
    // description, as it does the README's.
    return { model, kit, edition, resolved, root, entities, targets, features, title: edition.title || info.title || model.name,
        description: kit.text?.summary || kit.info?.description || info.summary || '', info };
}
function surface(target, kit) {
    return kit.doc?.target?.[target.name]?.kind ||
        { 'go-mcp': 'mcp', 'go-cli': 'cli', 'py-data': 'data' }[target.origname || target.name] || 'sdk';
}
function installation(model, target) {
    return model.main.kit.doc?.target?.[target.name]?.install || ((0, sdkgen_1.isPublished)(model, target.name) ? (0, sdkgen_1.installCommand)(model, target.name) : 'Not published. Build from the ' + target.name + ' directory.');
}
function summary(v) {
    return quotedSummary(v).markdown;
}
function quotedSummary(v) {
    const sdks = v.targets.filter(t => surface(t, v.kit) === 'sdk');
    const tools = v.targets.filter(t => surface(t, v.kit) !== 'sdk');
    const routes = v.entities.flatMap(entity => rows(entity.op).flatMap(op => (op.points ?? []).filter((p) => p.a !== false).map((point) => ({ entity, op, point, facts: operationFacts(point, v.resolved) }))));
    const anonymous = (facts) => Array.isArray(facts.security) && (!facts.security.length || facts.security.some((s) => s && !Object.keys(s).length));
    const website = rows(v.kit.doc?.edition).find(e => e.kind === 'github-pages');
    const base = node_path_1.default.posix.dirname(v.edition.output?.path || 'SUMMARY.md');
    const link = (label, page, collection, name) => {
        const selected = website?.filter?.[collection || ''];
        if (!website || (selected?.length && !selected.includes(name)))
            return (0, exports.prose)(label);
        const href = node_path_1.default.posix.relative(base, website.output.path + '/' + page);
        return '[' + (0, exports.prose)(label) + '](' + href.split('/').map(encodeURIComponent).join('/') + ')';
    };
    const apiLink = (e) => link(e.Name, 'api/' + entityPage(e.name) + '.html', 'entities', e.name);
    const sdkLink = (t) => link(t.title || t.name, 'sdks/' + encodeURIComponent(t.name) + '.html', 'targets', t.name);
    const lines = ['# ' + (0, exports.prose)(v.title), '', quote(v.description), '', '## Start here', '',
        'This guide introduces the API, the client libraries, and the companion tools in this repository. Start with the API capabilities, choose a client for your application, and use the linked reference when you need exact request and response details.', '',
        'The selected API surface contains ' + v.entities.length + ' entities and ' + routes.length + ' HTTP routes. ' +
            (sdks.length ? 'There are ' + sdks.length + ' SDK targets' + (tools.length ? ' and ' + tools.length + ' companion tools' : '') + '.' : 'No SDK targets are selected.'), '',
        'An entity groups related API operations. An operation can have several routes with different inputs or authentication requirements. The SDK exposes the entity and its operations using the conventions of the selected language.', '',
        '## What the API provides', ''];
    if (v.kit.doc?.brand?.notice)
        lines.splice(4, 0, (0, exports.prose)(v.kit.doc.brand.notice), '');
    for (const entity of v.entities) {
        const entityRoutes = routes.filter(r => r.entity.name === entity.name);
        const results = [...new Set(entityRoutes.flatMap(r => Object.entries(r.facts.responses || {})
                .filter(([status]) => /^2\d\d$/.test(status)).map(([, response]) => response.description).filter(Boolean)))];
        const description = v.info.entity_desc?.[entity.name] || entity.desc || entity.short;
        lines.push('### ' + apiLink(entity), '');
        if (description)
            lines.push(quote(description), '');
        if (results.length)
            lines.push('Results: ' + results.map((r, at) => (0, exports.quoteInline)(at === results.length - 1 ? r.trim().replace(/[.]+$/, '') : r)).join('; ') + '.', '');
        lines.push('SDK operations: ' + rows(entity.op).map(o => (0, exports.code)(o.name)).join(', ') + '.', '');
        const descriptions = {};
        // Facts are a RESOLVED graph, not a tree: apidef returns the same object for
        // each reference and cuts only true back-edges, so one schema is reached from
        // many places and a self-referential one reaches itself. Without `seen` this
        // walk does not return, and it allocates nothing as it spins -- hubspot-cms
        // held 99% of a core with flat memory until it was killed.
        const seen = new Set();
        const describe = (schema) => {
            if (!schema || typeof schema !== 'object' || seen.has(schema))
                return;
            seen.add(schema);
            for (const [name, field] of Object.entries(schema.properties || {})) {
                if (field && field.description && !descriptions[name])
                    descriptions[name] = field.description;
            }
            Object.values(schema).forEach(value => { if (value && typeof value === 'object')
                describe(value); });
        };
        entityRoutes.forEach(r => describe(r.facts.responses));
        const fields = Object.values(entity.fields ?? {}).filter(f => f.a !== false && (f.sh || descriptions[f.n])).slice(0, 5);
        if (fields.length)
            lines.push('Key fields to recognise:', '', ...fields.map((f) => '- ' + (0, exports.code)(f.n) + ': ' + (0, exports.quoteInline)(descriptions[f.n] || f.sh)), '');
    }
    if (routes.length)
        lines.push('### Route map', '', 'Use this map to locate a capability. Consult the entity reference before supplying request data; routes for the same operation can require different fields.', '', '| Entity | SDK operation | HTTP route | Authentication |', '| --- | --- | --- | --- |', ...routes.map(r => '| ' + apiLink(r.entity) + ' | ' + (0, exports.code)(r.op.name) + ' | ' + (0, exports.code)(r.point.m.toUpperCase() + ' ' + r.point.o) + ' | ' +
            (Array.isArray(r.facts.security) ? (anonymous(r.facts) ? 'Not required' : 'Required') : 'See reference') + ' |'), '');
    lines.push('## Connect to the API', '');
    for (const server of v.info.servers || [])
        lines.push('- ' + (server.description ? (0, exports.quoteInline)(server.description) : 'API server') + ': ' + (0, exports.code)(server.url));
    lines.push('');
    const security = v.info.security || {};
    if (security.name)
        lines.push('The default credential is sent in the ' + (0, exports.code)(security.name) + ' ' + (0, exports.prose)(security.in || 'header') +
            (security.prefix ? ' with the ' + (0, exports.code)(security.prefix) + ' prefix' : '') + '.', '');
    const authDescriptions = [...new Set(routes.flatMap(r => Object.values(r.facts.securitySchemes || {}).map(s => s.description).filter(Boolean)))];
    lines.push(...authDescriptions.flatMap(s => [quote(s), '']));
    lines.push('Check authentication for the route you plan to call. A route that declares no authentication can be used without credentials; this does not change the requirements of other routes. Keep credentials in environment variables or a configured secret provider, and keep them out of source control and logs.', '', '## Make a first request', '', '1. Choose the API server and an operation that matches your task.', '2. Check the operation’s required input and authentication. Use values valid for your account and environment.', '3. Send one request and inspect the returned data before adding retries, concurrency, or a larger batch.', '');
    const first = routes.find(r => r.point.m.toUpperCase() === 'GET' && !/[{}]/.test(r.point.o) &&
        anonymous(r.facts) && !r.facts.requestBody &&
        !(r.facts.parameters || []).some((p) => p.required));
    const server = v.info.servers?.[0]?.url;
    if (first && server && !/[{}]/.test(server)) {
        const url = server.replace(/\/$/, '') + '/' + first.point.o.replace(/^\//, '');
        lines.push('A read request without required parameters or authentication is ' + (0, exports.code)(first.point.m + ' ' + first.point.o) + '. For example:', fence('curl --fail-with-body --silent --show-error ' + "'" + url.replace(/'/g, "'\\''") + "'", 'sh'), 'Inspect the response using the ' + apiLink(first.entity) + ' reference. This checks the public route; authenticated operations need their own credentials and request data.', '');
    }
    lines.push('For an SDK call, install or build the chosen client, create a client instance with its documented configuration, and call the required entity operation. Language references describe the argument shape, asynchronous behaviour, and returned values.', '', '## Choose an SDK', '', 'Choose the language already used by your application or service. The clients represent the same API model, while package setup, naming, and return types follow each language. Check the selected client’s reference and tests before integrating it into an existing application.', '');
    if (sdks.length)
        lines.push('| Client | Repository directory | Distribution |', '| --- | --- | --- |', ...sdks.map(t => '| ' + sdkLink(t) + ' | ' + (0, exports.code)(t.name + '/') + ' | ' + ((0, sdkgen_1.isPublished)(v.model, t.name) ? (0, exports.cell)(installation(v.model, t)) : 'Build from source') + ' |'), '', 'Build-from-source entries are not marked as published in the project model. Follow the build instructions in that target’s README, then consume the resulting package using your language’s local dependency mechanism. Published entries give the installation command recorded for that client.', '');
    if (tools.length) {
        lines.push('## Companion tools', '', 'These targets provide another way to use the API. Their available commands or tools can cover a smaller set of operations than the client libraries.', '');
        for (const target of tools) {
            const kind = surface(target, v.kit), detail = v.kit.doc?.target?.[target.name];
            lines.push('### ' + link(target.title || target.name, 'tools/' + encodeURIComponent(target.name) + '.html', 'targets', target.name), '', (0, exports.prose)(detail?.description || { cli: 'Use the command-line interface for shell-based tasks and scripts.', mcp: 'Use the MCP server to expose supported API operations to an MCP client.', data: 'Use the data integration for analysis and notebook workflows.' }[kind] || target.title), '', 'Repository directory: ' + (0, exports.code)(target.name + '/') + '. ' + (0, exports.prose)(installation(v.model, target)), '');
            if (kind === 'mcp')
                for (const tool of (0, sdk_reference_1.toolContracts)(v.model, target, v.entities)) {
                    lines.push('- ' + (0, exports.code)(tool.name) + ': ' + (0, exports.prose)(tool.description) + (tool.supportedEntities ?
                        (tool.supportedEntities.length ? ' Supported entities: ' + tool.supportedEntities.map(exports.code).join(', ') + '.' : ' No active entity supports this operation.') : ''));
                }
            lines.push('');
        }
    }
    if (v.features.length)
        lines.push('## Operational features', '', 'Features supply behaviour around API calls, such as request handling, diagnostics, or local testing. Inclusion in this project does not mean a feature is enabled at runtime. Check the selected SDK’s supported features and configuration defaults, then enable the behaviour your application needs.', '', ...v.features.map(f => '- ' + link((0, exports.code)(f.name), 'features/' + encodeURIComponent(f.name) + '.html', 'features', f.name) + ': ' + (0, exports.prose)(f.description || f.title || f.name)), '', 'Start with the default client configuration. Add request limits and diagnostics as needed, test error paths, and review retry behaviour before using operations that change data. A retry can repeat an operation unless the API provides a suitable guarantee.', '');
    lines.push('## Continue with the documentation', '', '- Follow the ' + link('first-call guide', 'guides/first-call.html') + ' for the setup sequence.', '- Read the ' + link('authentication guide', 'guides/authentication.html') + ' before using protected routes.', '- Use the ' + link('API reference', 'api/index.html') + ' for request schemas, response formats, and status codes.', '- Check the chosen SDK or companion tool reference for its configuration and supported operations.', '');
    return unmark(lines.join('\n') + '\n');
}
// A generated label joins a prefix to a field name, so Card_CardHolder reads Card Card Holder.
const label = (h) => String(h ?? '').replace(/\b(\w+)(\s+\1)+\b/gi, '$1');
function fieldsTable(fields) {
    return ['| Field | Type | Required | Description |', '| --- | --- | --- | --- |',
        ...Object.values(fields).filter(f => f.a !== false).map(f => '| ' + (0, exports.code)(f.n) + ' | ' + (0, exports.code)(String(f.t || 'any').replace(/[`$]/g, '').toLowerCase()) + ' | ' +
            (f.r ? 'Yes' : 'No') + ' | ' + (0, exports.cell)(f.sh || label(f.h)) + ' |')].join('\n');
}
function operationFacts(point, resolved) {
    return resolved?.operation?.(point?.m, point?.o) || {};
}
// How deep a nested schema is flattened before a row just names the type.
// A reference that unrolls a recursive schema forever is worse than one that
// says `object` and lets the linked specification answer the rest.
const SCHEMA_DEPTH = 4;
exports.METHODS = 'GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS';
// The slug the rendered heading will carry.
//
// EXPORTED because the markdown heading renderer computes the id and the
// sidebar computes the link, and a second copy of this rule is a broken
// anchor waiting to happen: the two must agree character for character.
function slugFor(text) {
    return String(text ?? '').toLowerCase()
        .replace(/[^\p{L}\p{N}_ -]/gu, '').replace(/ /g, '-');
}
// A readable type for one schema node.
function typeName(schema) {
    if (!schema || 'object' !== typeof schema)
        return 'any';
    if (Array.isArray(schema.enum) && schema.enum.length) {
        return 'enum: ' + schema.enum.slice(0, 6).map((v) => String(v)).join(', ') +
            (6 < schema.enum.length ? ', ...' : '');
    }
    if ('array' === schema.type)
        return 'array of ' + typeName(schema.items);
    for (const key of ['oneOf', 'anyOf', 'allOf']) {
        const composed = schema[key];
        if (Array.isArray(composed) && composed.length) {
            return composed.map(typeName).join('allOf' === key ? ' and ' : ' or ');
        }
    }
    if (schema.type)
        return String(schema.type) + (schema.format ? ' (' + schema.format + ')' : '');
    return schema.properties ? 'object' : 'any';
}
// One row per property: nested objects flatten to dotted paths and array
// items to `name[]`, so a single table carries a whole response shape.
function schemaRows(schema, prefix = '', depth = 0) {
    if (!schema || 'object' !== typeof schema || SCHEMA_DEPTH < depth)
        return [];
    if ('array' === schema.type)
        return schemaRows(schema.items, prefix + '[].', depth);
    const properties = schema.properties;
    if (!properties || 'object' !== typeof properties)
        return [];
    const required = Array.isArray(schema.required) ? schema.required : [];
    const out = [];
    // By name: the order is a decision here, not a consequence of how the
    // facts arrived. See docs/design/reference-order.md
    for (const [name, field] of Object.entries(properties).sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)) {
        const path = prefix + name;
        out.push({
            name: path,
            type: typeName(field),
            required: required.includes(name),
            description: field?.description || field?.title || '',
        });
        const array = 'array' === field?.type;
        const nested = array ? field.items : field;
        if (nested?.properties)
            out.push(...schemaRows(nested, path + (array ? '[]' : '') + '.', depth + 1));
    }
    return out;
}
function schemaTable(schema) {
    const rows = schemaRows(schema);
    if (!rows.length)
        return '';
    return ['| Property | Type | Required | Description |', '| --- | --- | --- | --- |',
        ...rows.map(r => '| ' + (0, exports.code)(r.name) + ' | ' + (0, exports.code)(r.type) + ' | ' +
            (r.required ? 'Yes' : 'No') + ' | ' + (0, exports.cell)(r.description) + ' |')].join('\n');
}
// A rendered example, keyed in name order for the same reason the tables
// are. See docs/design/reference-order.md
function stableJson(value, indent = 2) {
    const sort = (v) => {
        if (Array.isArray(v))
            return v.map(sort);
        if (!v || 'object' !== typeof v)
            return v;
        const out = {};
        for (const k of Object.keys(v).sort())
            out[k] = sort(v[k]);
        return out;
    };
    return JSON.stringify(sort(value), null, indent);
}
function bodyText(content, label) {
    const lines = [];
    for (const [mime, body] of Object.entries(content ?? {})) {
        lines.push((0, exports.code)(mime), '');
        const table = schemaTable(body?.schema);
        if (table)
            lines.push(table, '');
        else if (body?.schema)
            lines.push('The ' + label + ' is ' + (0, exports.code)(typeName(body.schema)) + '.', '');
        if (body?.example)
            lines.push('Example ' + label + ':', fence(stableJson(body.example)));
    }
    return lines;
}
// What a route needs, in words. The reference printed the raw `security`
// array, which tells a reader nothing they can act on.
function authText(c) {
    const security = c.security;
    if (!Array.isArray(security))
        return '';
    if (!security.length || security.some((s) => s && !Object.keys(s).length)) {
        return 'Authentication: not required.';
    }
    const schemes = c.securitySchemes || {};
    const named = [...new Set(security.flatMap((s) => Object.keys(s || {})))];
    if (!named.length)
        return 'Authentication: not required.';
    const describe = (name) => {
        const scheme = schemes[name] || {};
        const kind = 'http' === scheme.type && scheme.scheme ? String(scheme.scheme) + ' token' :
            'apiKey' === scheme.type ? 'API key in the ' + (scheme.in || 'header') :
                scheme.type ? String(scheme.type) : 'credential';
        return (0, exports.prose)(kind) + ' (' + (0, exports.code)(name) + ')';
    };
    return 'Authentication: ' + named.map(describe).join(' or ') + '.';
}
// What a route gives back on success. An OpenAPI operation need not carry a
// `summary`, and this one's do not, so an index column fed from `summary`
// was empty on every row. The 2xx response description is the fact the spec
// does record, and it answers the same question.
function succeeds(c) {
    for (const [status, response] of Object.entries(c?.responses ?? {})) {
        if (/^2\d\d$/.test(status))
            return String(response?.description || '').replace(/\.+$/, '');
    }
    return '';
}
function routesOf(entity, resolved) {
    return rows(entity.op).flatMap((op) => (op.points ?? []).filter((p) => p.a !== false).map((point) => {
        const method = String(point.m || '').toUpperCase();
        const path = String(point.o || '');
        const heading = (0, exports.code)(method) + ' ' + path;
        return { op, point, method, path, heading, id: slugFor(heading), c: operationFacts(point, resolved) };
    }));
}
// One code block per SDK target whose language sdkgen can phrase a call in.
// The block assumes the client the target's own page constructs.
function entityExamples(v, entity, setup) {
    const blocks = v.targets.filter(t => 'sdk' === surface(t, v.kit)).flatMap(target => {
        const language = (0, examples_1.exampleLanguage)(v, target), example = language ? (0, examples_1.entityExample)(entity, language) : '';
        if (!example)
            return [];
        const title = (0, exports.prose)(target.title || target.name), detail = v.kit.doc?.target?.[target.name] ?? {};
        const page = '../sdks/' + encodeURIComponent(target.name) + '.html' + (setup[target.name] ? '#set-up-the-client' : '');
        return ['### ' + title, '',
            'Construct ' + (0, exports.code)('client') + ' as shown in the [' + title + ' setup](' + page + '), then call the operations:',
            fence(example, detail.language || target.ext || target.name)];
    });
    if (!blocks.length)
        return '';
    return ['## Examples', '',
        'One example per SDK, generated from the API model. The argument names are the parameters and fields of this entity, and the values are placeholders. The examples are not compiled or executed.', '',
        ...blocks, ''].join('\n');
}
// One entity page: the routes it exposes, an example per SDK, its fields,
// then a reference section per route, each with its own anchor so the
// sidebar can link to it.
function entityReference(entity, resolved, examples) {
    const routes = routesOf(entity, resolved);
    const lines = [];
    if (routes.length) {
        lines.push('## Operations', '', 'Every route this entity exposes. Each route links to its own reference on this page.', '', '| Method | Route | SDK operation | Returns |', '| --- | --- | --- | --- |', ...routes.map(r => '| ' + (0, exports.code)(r.method) + ' | [' + (0, exports.code)(r.path) + '](#' + r.id + ') | ' +
            (0, exports.code)(r.op.name) + ' | ' + (0, exports.cell)(r.op.short || r.op.description || succeeds(r.c)) + ' |'), '');
    }
    if (examples)
        lines.push(examples);
    lines.push('## Fields', '', fieldsTable(entity.fields ?? {}), '');
    for (const op of rows(entity.op)) {
        lines.push('## ' + (0, exports.prose)(op.name), '', quote(op.short || op.description || ''), '');
        for (const r of routes.filter(x => x.op.name === op.name)) {
            lines.push('### ' + r.heading, '');
            if (r.c.operationId)
                lines.push('Operation ID: ' + (0, exports.code)(r.c.operationId) + '.', '');
            const auth = authText(r.c);
            if (auth)
                lines.push(auth, '');
            if (r.c.parameters?.length) {
                lines.push('#### Parameters', '', '| Parameter | In | Type | Required | Description |', '| --- | --- | --- | --- | --- |', ...r.c.parameters.map((p) => '| ' + (0, exports.code)(p.name) + ' | ' + (0, exports.code)(p.in || '') + ' | ' +
                    (0, exports.code)(typeName(p.schema)) + ' | ' + (p.required ? 'Yes' : 'No') + ' | ' +
                    (0, exports.cell)(p.description || '') + ' |'), '');
            }
            if (r.c.requestBody) {
                lines.push('#### Request body', '', ...bodyText(r.c.requestBody.content, 'request body'));
            }
            const responses = r.c.responses;
            if (responses && Object.keys(responses).length) {
                lines.push('#### Responses', '');
                for (const [status, response] of Object.entries(responses)) {
                    const described = String(response?.description || '').replace(/\.+$/, '');
                    lines.push('##### ' + (0, exports.prose)(status) + (described ? ': ' + (0, exports.quoteInline)(described) : ''), '');
                    lines.push(...bodyText(response?.content, 'response'));
                }
            }
        }
    }
    return {
        markdown: lines.join('\n'),
        sections: routes.map(r => ({ id: r.id, title: r.method + ' ' + r.path })),
    };
}
// What the setup fragment does with a credential, in the words the page and
// the deck share.
function setupText(c) {
    const pair = (a, b) => (0, exports.code)(a) + ' and ' + (0, exports.code)(b);
    if ('none' === c.shape)
        return c.takes
            ? 'The calls the quick start makes need no credential, so this setup fragment sets none. The client also accepts one, as the ' +
                (0, exports.code)(c.option) + ' option, for a call that needs it; read it from the ' + (0, exports.code)(c.env) + ' environment variable rather than from source.'
            : 'This API takes no credential, so this setup fragment passes no options.';
    const read = 'keyAndSecret' === c.shape
        ? 'This setup fragment reads the credential from the ' + pair(c.env, c.secretEnv) +
            ' environment variables and passes them as the ' + pair(c.option, c.secretOption) + ' options.'
        : 'This setup fragment reads the credential from the ' + (0, exports.code)(c.env) +
            ' environment variable and passes it as the ' + (0, exports.code)(c.option) + ' option.';
    const note = 'unspecified' === c.note
        ? ' The API definition does not record which calls need it, so the fragment sets it; without it, the client sends none.'
        : c.required ? ' This client refuses to start without it, except in test mode.' : '';
    return read + note;
}
// A prompt for a coding agent working in someone else's project: install this
// SDK, construct the client as the setup fragment does, and make one call.
function agentPrompt(v, target, setup, template) {
    const c = (0, credential_1.credential)(v.model), language = (0, examples_1.exampleLanguage)(v, target);
    const indent = (text) => text.split('\n').map(line => line ? '    ' + line : line).join('\n');
    const repo = repoLinkFor(v.model).url, branch = encodeURIComponent(v.kit.doc?.ci?.branch || 'main');
    const dir = String(target.fact?.dir ?? target.name);
    const folder = dir && '.' !== dir ? dir.split('/').map(encodeURIComponent).join('/') + '/' : '';
    const doc = (file) => repo + '/blob/' + branch + '/' + folder + file;
    const own = v.kit.doc?.target?.[target.name]?.install;
    const install = own || (0, sdkgen_1.isPublished)(v.model, target.name) ? 'Run: ' + installation(v.model, target)
        : 'It is not published to a package registry yet, so build it from the ' + (0, exports.code)(dir || '.') + ' directory of ' + repo + ', as its README describes.';
    const credentialText = 'key' === c.shape
        ? 'The client reads the API key from the ' + (0, exports.code)(c.env) + ' environment variable. Ask the user to set that variable, and never write the key into source, tests, or logs.'
        : 'keyAndSecret' === c.shape
            ? 'The client reads the API key from the ' + (0, exports.code)(c.env) + ' environment variable and the secret from ' + (0, exports.code)(c.secretEnv) +
                '. Ask the user to set both, and never write either value into source, tests, or logs.'
            : c.takes
                ? 'The first call below needs no credential, so the client is created without one. If a later call needs it, pass it as the ' +
                    (0, exports.code)(c.option) + ' option, read from the ' + (0, exports.code)(c.env) + ' environment variable, and never write it into source.'
                : 'This API takes no credential, so pass no credential option to the client.';
    const first = (0, examples_1.firstCall)(v.entities, v.kit.fact?.quick?.readme);
    const example = first && language ? (0, examples_1.opExample)(first.entity, language, first.op) : '';
    const call = !first ? 'Check the setup with one call, as the README\'s quick start shows.'
        : 'Check the setup with one call to ' + (0, exports.code)(first.op) + ' on the ' + first.entity.Name + ' entity' +
            (example ? ':\n\n' + indent(example) : ', as the README\'s quick start shows.');
    const values = {
        sdk: v.title, language: target.title || target.name, package: (0, exports.code)((0, sdkgen_1.packageName)(v.model, target.name)),
        install, setup: setup ? indent(setup) : 'Construct it as the README\'s quick start shows.',
        credential: credentialText, call, readme: doc('README.md'), reference: doc('REFERENCE.md'),
    };
    return template.replace(/\{\{(\w+)\}\}/g, (_, key) => {
        if (!(key in values))
            throw new Error('Unknown SDK prompt template slot: ' + key);
        return values[key];
    }).trim();
}
function pages(v, examples = {}, prompt = '') {
    const out = [];
    const add = (path, title, group, body) => {
        const { markdown, quotes } = unmark('# ' + (0, exports.prose)(title) + '\n\n' + body + '\n');
        out.push({ path, title, group, markdown, quotes });
    };
    add('index', v.title, 'Overview', quote(v.description));
    const servers = v.info.servers ?? [];
    const spec = specLink(v.model);
    add('api/index', 'API overview', 'API', [quote(v.info.summary || ''), '',
        ...servers.map((s) => '- ' + (0, exports.code)(s.url) + (s.description ? ': ' + (0, exports.quoteInline)(s.description) : '')),
        ...(spec ? ['', 'This documentation is generated from the [OpenAPI specification](' + spec + ') held in the SDK repository.'] : []),
        '', ...v.entities.map(e => '- [' + (0, exports.prose)(e.Name) + '](' + entityPage(e.name) + '.html)')].join('\n'));
    add('guides/authentication', 'Authentication', 'Guides', v.info.security && Object.keys(v.info.security).length ?
        'Configure credentials for the scheme described by the API model. Keep credentials outside source control.\n' +
            fence(stableJson(v.info.security)) : 'No authentication scheme is documented.');
    const first = v.entities.flatMap(e => rows(e.op).flatMap(op => (op.points || []).filter((p) => p.a !== false).map((p) => ({ e, op, p }))))[0];
    add('guides/first-call', 'Make your first API call', 'Guides', first ?
        '1. Choose an SDK from the SDK section and follow its installation instructions.\n' +
            ((0, credential_1.credential)(v.model).takes ? '2. Configure the API server and authentication settings.\n' : '2. Configure the API server settings.\n') +
            '3. Open the [' + (0, exports.prose)(first.e.Name) + ' reference](../api/' + entityPage(first.e.name) + '.html) and supply the parameters and request body it requires.\n' +
            '4. Call ' + (0, exports.code)(first.op.name) + ' and inspect the returned entity data.\n\n' +
            'The first endpoint is ' + (0, exports.code)(first.p.m + ' ' + first.p.o) + '. Request and response examples come from the API specification.' :
        'Add an active entity and operation to the API model to document a first call.');
    add('guides/errors', 'Handle errors', 'Guides', 'Check the status and error response documented for each operation. Handle authentication and validation failures before retrying a request.\n\n' +
        'Configure retry, timeout, and logging through the features present in the selected SDK. Review the feature reference for defaults and options.');
    add('guides/concepts', 'Entities, SDKs, and tools', 'Guides', 'The API model defines entities, operations, fields, and endpoints. The API specification supplies request and response details. SDK targets expose those operations in a programming language. Additional targets expose a command interface, an MCP server, or a data integration.\n\n' +
        'SDKs expose the API operations using each language’s conventions. Read the language reference for configuration and return values.');
    for (const entity of v.entities) {
        const reference = entityReference(entity, v.resolved, entityExamples(v, entity, examples));
        add('api/' + entityPage(entity.name), entity.Name, 'API', [quote(v.info.entity_desc?.[entity.name] || entity.desc || entity.short || ''), '',
            reference.markdown].join('\n'));
        out[out.length - 1].sections = reference.sections;
    }
    const auth = (0, credential_1.credential)(v.model);
    for (const target of v.targets) {
        const kind = surface(target, v.kit), detail = v.kit.doc?.target?.[target.name] ?? {};
        const applicable = new Set(Object.keys((0, sdkgen_1.targetFeatures)(v.model, target.name)));
        const features = v.features.filter(f => applicable.has(f.name));
        const text = [(0, exports.prose)(detail.description || target.title || target.name), '', '## Install', '',
            (0, exports.prose)(installation(v.model, target)), '', '## Package', '', (0, exports.code)((0, sdkgen_1.packageName)(v.model, target.name)), '',
            '## API reference', '', ...(kind === 'mcp' ? ['The API reference covers all entities. The tools section lists the operations this server exposes.', ''] : []), '| Entity | Operations |', '| --- | --- |', ...v.entities.map(e => '| [' + (0, exports.cell)(e.Name) + '](../api/' + entityPage(e.name) + '.html) | ' + rows(e.op).map(op => (0, exports.code)(op.name)).join(', ') + ' |'),
            '', '## Configuration', '', (auth.takes ? 'Set the server URL and credentials for your environment.' : 'Set the server URL for your environment.') + ' Enable only the features your application needs.',
            '', '## Features', '', ...features.map(f => '- [' + (0, exports.prose)(f.title || f.name) + '](../features/' + encodeURIComponent(f.name) + '.html)')];
        if (examples[target.name])
            text.push('', '## Set up the client', '', setupText(auth) + ' Use the API operation reference to supply input for each call.', '', fence(examples[target.name], detail.language || target.ext || target.name));
        if (kind === 'sdk' && prompt)
            text.push('', '## Set up with a coding agent', '', 'To add this SDK to a project with a coding agent, paste this prompt into the agent in that project. It installs the SDK package, not the generator that builds it.', fence(agentPrompt(v, target, examples[target.name] || '', prompt), 'text'));
        if (kind === 'sdk')
            text.push('', '## Client defaults', '', fence(JSON.stringify((0, sdk_reference_1.clientDefaults)(v.model, target), null, 2)));
        if (kind === 'mcp') {
            text.push('', '## Tools', '');
            const tools = (0, sdk_reference_1.toolContracts)(v.model, target, v.entities);
            if (tools.length)
                for (const tool of tools) {
                    text.push('### ' + (0, exports.code)(tool.name), '', (0, exports.prose)(tool.description), fence(JSON.stringify(tool.input || {}, null, 2)));
                    if (tool.supportedEntities)
                        text.push(tool.supportedEntities.length ?
                            'Supported entities: ' + tool.supportedEntities.map(exports.code).join(', ') + '.' :
                            'This tool is registered, but no active entity supports ' + (0, exports.code)(tool.operation) + '.', '');
                }
            else
                text.push('No tool contracts are recorded in this target’s documentation model.');
        }
        add((kind === 'sdk' ? 'sdks/' : 'tools/') + encodeURIComponent(target.name), target.title || target.name, kind === 'sdk' ? 'SDKs' : 'Tools', text.join('\n'));
    }
    for (const feature of v.features) {
        const stages = rows(feature.hook);
        const options = feature.config?.options ?? {};
        add('features/' + encodeURIComponent(feature.name), feature.title || feature.name, 'Features', [(0, exports.prose)(feature.description || feature.short || ''), '',
            'A feature adds behaviour around API calls without changing how you call the API.'
                + ' Being documented here does not mean it is switched on: features are off by'
                + ' default, and you enable the ones your application needs when you construct the'
                + ' client.', '',
            '## Options', '',
            ...(0 < Object.keys(options).length
                ? ['The settings this feature reads, with the defaults compiled into the SDK.'
                        + ' Pass replacements in the client configuration to change them; set'
                        + ' ' + (0, exports.code)('active') + ' to turn the feature on.', '',
                    fence(JSON.stringify(options, null, 2))]
                : ['This feature takes no configuration options.']),
            '', '## Pipeline stages', '',
            ...(0 < stages.length
                ? ['The points in the request lifecycle where this feature runs. The SDK calls'
                        + ' each stage in order as it prepares a request, sends it, and handles the'
                        + ' response.', '',
                    ...stages.map(h => '- ' + (0, exports.code)(h.name))]
                : ['No pipeline stages are enabled for this feature.'])].join('\n'));
    }
    return out;
}
function slideBodies(v, example = '') {
    return markedSlides(v, example).map(chunk => unmark(chunk).markdown);
}
function markedSlides(v, example = '') {
    const chunks = [];
    const group = (items, size) => Array.from({ length: Math.ceil(items.length / size) }, (_, i) => items.slice(i * size, i * size + size));
    const titled = (label, parts) => parts.forEach((part, i) => chunks.push(label + (1 < parts.length ? ' ' + (i + 1) + ' / ' + parts.length : '') + '\n\n' + part.join('\n')));
    const sdks = v.targets.filter(t => 'sdk' === surface(t, v.kit));
    const tools = v.targets.filter(t => 'sdk' !== surface(t, v.kit));
    const routes = v.entities.flatMap(e => rows(e.op).flatMap(op => (op.points ?? []).filter((p) => false !== p.active)));
    // The one operation the tutorial walks through. First entity, first
    // operation, first route: the same choice the first-call guide makes, so the
    // deck and the website teach the same call.
    const first = v.entities.flatMap(e => rows(e.op).flatMap(op => (op.points || []).filter((p) => p.a !== false).map((p) => ({ e, op, p }))))[0];
    const primary = sdks.find(t => 'ts' === (t.origname || t.name)) || sdks[0];
    // --- ACT ONE: what the SDK gives you --------------------------------------
    chunks.push((0, exports.prose)(v.title) + '\n\n' + quote(v.info.summary || v.description) +
        (v.kit.doc?.brand?.notice ? '\n\n' + (0, exports.prose)(v.kit.doc.brand.notice) : ''));
    const many = (n, one, more = one + 's') => n + ' ' + (1 === n ? one : more);
    const scale = [
        v.entities.length ? '- ' + many(v.entities.length, 'entity', 'entities') + ' across ' + many(routes.length, 'HTTP route') : '',
        sdks.length ? '- ' + many(sdks.length, 'language SDK') + (tools.length ? ' and ' + many(tools.length, 'companion tool') : '') : '',
        v.features.length ? '- ' + many(v.features.length, 'optional feature') + ' built in, all off until you enable them' : '',
    ].filter(Boolean);
    chunks.push('What this SDK gives you\n\n' + (scale.length ? scale.join('\n') + '\n\n' : '') +
        'An entity groups related operations, and each operation may cover several routes. ' +
        'The SDK exposes both using the conventions of your language, so you write ' +
        (first ? (0, exports.code)('client') + ' calls rather than HTTP requests.' : 'code rather than HTTP requests.'));
    if (v.entities.length) {
        const CAP = 3, PER = 6;
        const room = CAP * PER;
        const overflows = v.entities.length > room;
        const shown = v.entities.slice(0, overflows ? room - 1 : room);
        const lines = shown.map(e => '- ' + (0, exports.prose)(e.Name) + ': ' + rows(e.op).map(o => (0, exports.code)(o.name)).join(', '));
        if (overflows)
            lines.push('- and ' + (v.entities.length - shown.length) + ' more, in the API reference');
        titled('API capabilities', group(lines, PER));
    }
    const auth = (0, credential_1.credential)(v.model), scheme = v.info.security?.type;
    chunks.push('Authentication\n\n' + (!auth.takes
        ? 'The client takes no credential, so the constructor needs no options.'
        : (scheme ? 'The API uses ' + (0, exports.code)(scheme) + ' authentication. ' : '') + ('none' === auth.shape
            ? 'The first calls need no credential. For a call that does, pass the ' + (0, exports.code)(auth.option) + ' option when you construct the client, and read it from the environment rather than from source.'
            : 'Pass the credential when you construct the client, and read it from the environment rather than from source.')));
    if (v.features.length) {
        chunks.push('Features come with the SDK\n\n' +
            'Retries, caching, paging, logging and the rest are compiled in and switched off. ' +
            'You turn on the ones your application needs in the client configuration, and pay for nothing you leave alone.');
        titled('Built-in features', group(v.features.map(f => '- ' + (0, exports.prose)(f.title || f.name)), 8));
    }
    if (v.targets.length)
        titled('SDKs and tools', group(v.targets.map(t => '- ' + (0, exports.prose)(t.title || t.name) + ': ' +
            ((0, sdkgen_1.isPublished)(v.model, t.name) ? (0, exports.prose)(installation(v.model, t)) : 'build from ' + (0, exports.code)(t.name + '/'))), 5));
    // --- ACT TWO: the tutorial ------------------------------------------------
    if (primary && example) {
        const lang = primary.origname || primary.name;
        chunks.push('Tutorial: your first call\n\n' +
            'Five steps, in ' + (0, exports.prose)(primary.title || primary.name) + '. Every other language in this repository follows the same shape.\n\n' +
            '1. Install the SDK.\n2. Construct a client.\n3. Call an operation.\n4. Handle the failure.\n5. Turn on a feature.');
        chunks.push('Step 1: install\n\n' + ((0, sdkgen_1.isPublished)(v.model, primary.name)
            ? fence(installation(v.model, primary), 'sh').trim()
            : 'This target is not published yet. Build it from ' + (0, exports.code)(primary.name + '/') + ' in the repository.'));
        chunks.push('Step 2: construct a client\n\n' + example.trim() + '\n\n' + ('none' === auth.shape
            ? 'These calls need no credential, so the constructor takes no options and nothing secret reaches your source tree.'
            : 'The credential is read from the environment, so nothing secret reaches your source tree.'));
        if (first) {
            const call = ['ts', 'js'].includes(lang)
                ? fence('const result = await client.' + first.e.Name + '().' + first.op.name + '({\n  // the input this operation requires\n})', lang).trim()
                : 'Call ' + (0, exports.code)(first.op.name) + ' on the ' + (0, exports.prose)(first.e.Name) + ' entity.';
            chunks.push('Step 3: call an operation\n\n' + call + '\n\n' +
                'That reaches ' + (0, exports.code)(first.p.m + ' ' + first.p.o) + '. The reference page for ' +
                (0, exports.prose)(first.e.Name) + ' lists every field it expects.');
            chunks.push('Step 4: handle the failure\n\n' + (['ts', 'js'].includes(lang)
                ? fence('try {\n  const result = await client.' + first.e.Name + '().' + first.op.name + '({ /* input */ })\n} catch (err) {\n  // authentication, validation, or the API itself\n}', lang).trim()
                : 'Operations signal failure the way your language expects. Handle authentication and validation errors before retrying.') + '\n\n' +
                'Operations fail loudly rather than returning an empty result, so an error is never mistaken for no data.');
        }
        const retry = v.features.find(f => 'retry' === f.name) || v.features[0];
        if (retry)
            chunks.push('Step 5: turn on a feature\n\n' +
                fence('{ "' + retry.name + '": { "active": true } }').trim() + '\n\n' +
                'Pass that in the client configuration and ' + (0, exports.prose)(retry.title || retry.name).toLowerCase() +
                ' is live. The feature pages document every option and its default.');
    }
    // --- ACT THREE: extending it with sdkgen ----------------------------------
    const spec = specLink(v.model);
    chunks.push('This SDK is generated\n\n' +
        'Nothing here was written by hand. An API definition goes in, and every language, test suite and page of documentation comes out.\n\n' +
        'So the useful question is not how to patch it. It is what to regenerate, and what survives when you do.');
    chunks.push('Regenerate it\n\n' + fence('npm run generate', 'sh').trim() + '\n\n' +
        (spec ? 'Update the API definition in ' + (0, exports.code)('.sdk/def/') + ' and regenerate. ' : 'Update the API definition and regenerate. ') +
        'New routes, new fields and new entities reach every target at once.');
    chunks.push('Add a language\n\n' + fence('voxgig-sdkgen target add <language>', 'sh').trim() + '\n\n' +
        (1 < sdks.length ? 'This repository already builds ' + sdks.length + ' of them. ' : '') +
        'A target added today is generated from the same model as the ones already here, so it arrives complete rather than as a stub.');
    chunks.push('Add a feature\n\n' + fence('voxgig-sdkgen feature add <feature>', 'sh').trim() + '\n\n' +
        'A feature is behaviour around the call, not a change to it: retries, caching, audit trails, secret resolution. ' +
        'It lands in every target that supports it.');
    chunks.push('What survives a regeneration\n\n' +
        '- ' + (0, exports.code)('.sdk/model/project.aontu') + ' is yours. Settings belong there.\n' +
        '- Everything generated is overwritten, every time.\n\n' +
        'An edit to a generated file works until the next regeneration and then disappears without warning, which is the one failure mode worth knowing in advance.');
    const next = ['- Read the API reference for the operation you need.',
        '- Pick a language and follow its installation page.',
        v.features.length ? '- Review the feature pages before enabling anything in production.' : ''];
    chunks.push('Where to go next\n\n' + next.filter(Boolean).join('\n'));
    return chunks;
}
function slides(v, example = '') {
    return quotedSlides(v, example).markdown;
}
function quotedSlides(v, example = '') {
    return unmark(markedSlides(v, example).map(c => '# ' + c).join('\n\n---\n\n') + '\n');
}
//# sourceMappingURL=content.js.map