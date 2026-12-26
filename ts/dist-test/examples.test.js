"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = require("node:test");
const strict_1 = __importDefault(require("node:assert/strict"));
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const sdkgen_1 = require("@voxgig/sdkgen");
const examples_1 = require("../dist/examples");
const language_1 = require("./language");
const ROOT = (0, language_1.languageRoot)();
(0, node_test_1.after)(() => node_fs_1.default.rmSync(ROOT, { recursive: true, force: true }));
const MODEL = { main: { kit: { target: {} } } };
// The targets whose language module says how a statement keeps a call's result.
const BINDING = ['go', 'js', 'lua', 'php', 'py', 'rb', 'ts'];
const named = (name) => (0, examples_1.exampleLanguage)({ model: MODEL, root: ROOT }, { name });
function lang(name) {
    const language = named(name);
    if (!language)
        throw new Error(name + ': its module says nothing of how a statement keeps a result');
    return language;
}
// An sdkgen that generates a patch method keys it in OP_SUFFIX; an older one
// does not, and its SDKs have no patch method to call.
const PATCH = Object.prototype.hasOwnProperty.call(sdkgen_1.OP_SUFFIX, 'patch');
// The lines a block renders, the patch call after the update when there is one.
function ops(lines, patch) {
    const at = lines.findIndex(line => /\b(?:remove|Remove)\(/.test(line));
    return (PATCH ? [...lines.slice(0, at), patch, ...lines.slice(at)] : lines).join('\n');
}
// Each item route declares its identifier, as apidef emits it.
function pet() {
    const item = (m) => ({ m, o: '/pets/{id}', g: { params: [{ k: 'param', n: 'id', r: true, t: 'number' }] } });
    return { name: 'pet', Name: 'Pet',
        fields: { id: { n: 'id', h: 'Id', t: 'number', r: true }, name: { n: 'name', t: '`$STRING`', r: true }, tags: { n: 'tags', t: '`$ARRAY`', r: false } },
        op: {
            load: { name: 'load', points: [item('GET')] },
            list: { name: 'list', points: [{ m: 'GET', o: '/pets' }] },
            create: { name: 'create', points: [{ m: 'POST', o: '/pets' }] },
            update: { name: 'update', points: [item('PUT')] },
            remove: { name: 'remove', points: [item('DELETE')] },
            // apidef emits `patch` for an item route declaring both PUT and PATCH.
            patch: { name: 'patch', points: [item('PATCH')] },
            hidden: { name: 'hidden', active: false, points: [{ m: 'GET', o: '/pets/hidden' }] },
        } };
}
// A list under a parent: the parent key is a required point parameter.
function boardList() {
    const param = (n) => ({ n, t: '`$STRING`', r: true });
    return { name: 'list', Name: 'List',
        fields: { id: { n: 'id', t: '`$STRING`', r: true }, name: { n: 'name', t: '`$STRING`', r: true } },
        op: {
            load: { name: 'load', points: [{ m: 'GET', o: '/boards/{board_id}/lists/{id}', g: { params: [param('board_id'), param('id')] } }] },
            list: { name: 'list', points: [{ m: 'GET', o: '/boards/{board_id}/lists', g: { params: [param('board_id')] } }] },
        } };
}
// Shaped as apidef emits: each item point carries the id in `g.params`, where
// it is required, and PATCH becomes its own op beside PUT.
function planet() {
    const idParam = { k: 'param', n: 'id', or: 'planet_id', r: true, t: '`$STRING`' };
    const item = (m) => ({ m, o: '/api/planet/{planet_id}', g: { params: [idParam] } });
    return { name: 'planet', Name: 'Planet', id: { field: 'id', name: 'id' },
        fields: {
            diameter: { n: 'diameter', h: 'Diameter', t: '`$NUMBER`', r: true },
            id: { n: 'id', h: 'Id', t: '`$STRING`', r: true },
            kind: { n: 'kind', h: 'Kind', t: '`$STRING`', r: true },
            name: { n: 'name', h: 'Name', t: '`$STRING`', r: true },
        },
        op: {
            list: { name: 'list', points: [{ m: 'GET', o: '/api/planet' }] },
            load: { name: 'load', points: [item('GET')] },
            create: { name: 'create', points: [{ m: 'POST', o: '/api/planet' }] },
            update: { name: 'update', points: [item('PUT')] },
            patch: { name: 'patch', points: [item('PATCH')] },
            remove: { name: 'remove', points: [item('DELETE')] },
        } };
}
(0, node_test_1.test)('a target gets an example when its own module says how to keep a result', () => {
    const shipped = node_fs_1.default.readdirSync(node_path_1.default.join(ROOT, '.sdk/dist/cmp')).sort();
    strict_1.default.deepEqual(shipped.filter(name => named(name)), BINDING);
    strict_1.default.equal(named('ts')?.name, 'ts');
    // An alias reads the module `target add` copied for it.
    (0, language_1.aliasLanguage)(ROOT, 'ts', 'partner-ts');
    strict_1.default.equal(named('partner-ts')?.name, 'ts');
    strict_1.default.equal(named('go-mcp'), undefined);
    strict_1.default.equal(named('java'), undefined);
    // A name every object inherits is not a language.
    strict_1.default.equal(named('constructor'), undefined);
    strict_1.default.equal(named('toString'), undefined);
    strict_1.default.equal((0, examples_1.exampleLanguage)({ model: MODEL }, { name: 'ts' }), undefined);
});
(0, node_test_1.test)('only the operations sdkgen generates a method for render, in canonical order', () => {
    strict_1.default.equal((0, examples_1.entityExample)(pet(), lang('ts')), ops([
        'const pets = await client.Pet().list()',
        'const pet = await client.Pet().load({ id: 1 })',
        'const created = await client.Pet().create({ id: 1, name: "example" })',
        'const updated = await client.Pet().update({ id: 1, name: "example", tags: [] })',
        'await client.Pet().remove({ id: 1 })',
    ], 'const patched = await client.Pet().patch({ id: 1, name: "example", tags: [] })'));
    strict_1.default.equal((0, examples_1.entityExample)(pet(), lang('js')), (0, examples_1.entityExample)(pet(), lang('ts')));
    strict_1.default.equal((0, examples_1.entityExample)(pet(), lang('py')), ops([
        'pets = client.Pet().list()',
        'pet = client.Pet().load({"id": 1})',
        'created = client.Pet().create({ "id": 1, "name": "example" })',
        'updated = client.Pet().update({"id": 1, "name": "example", "tags": []})',
        'client.Pet().remove({"id": 1})',
    ], 'patched = client.Pet().patch({"id": 1, "name": "example", "tags": []})'));
    strict_1.default.equal((0, examples_1.entityExample)(pet(), lang('rb')), ops([
        'pets = client.Pet.list()',
        'pet = client.Pet.load({ "id" => 1 })',
        'created = client.Pet.create({ "id" => 1, "name" => "example" })',
        'updated = client.Pet.update({ "id" => 1, "name" => "example", "tags" => [] })',
        'client.Pet.remove({ "id" => 1 })',
    ], 'patched = client.Pet.patch({ "id" => 1, "name" => "example", "tags" => [] })'));
    strict_1.default.equal((0, examples_1.entityExample)(pet(), lang('php')), ops([
        '$pets = $client->Pet()->list();',
        '$pet = $client->Pet()->load(["id" => 1]);',
        '$created = $client->Pet()->create(["id" => 1, "name" => "example"]);',
        '$updated = $client->Pet()->update(["id" => 1, "name" => "example", "tags" => []]);',
        '$client->Pet()->remove(["id" => 1]);',
    ], '$patched = $client->Pet()->patch(["id" => 1, "name" => "example", "tags" => []]);'));
    strict_1.default.equal((0, examples_1.entityExample)(pet(), lang('lua')), ops([
        'local pets, err = client:Pet():list()',
        'local pet, err = client:Pet():load({ id = 1 })',
        'local created, err = client:Pet():create({ id = 1, name = "example" })',
        'local updated, err = client:Pet():update({ id = 1, name = "example", tags = {} })',
        'local removed, err = client:Pet():remove({ id = 1 })',
    ], 'local patched, err = client:Pet():patch({ id = 1, name = "example", tags = {} })'));
    const check = 'if err != nil {\n    panic(err)\n}\n';
    strict_1.default.equal((0, examples_1.entityExample)(pet(), lang('go')), ops([
        'pets, err := client.Pet(nil).List(nil, nil)\n' + check + 'fmt.Println(pets)',
        'pet, err := client.Pet(nil).Load(map[string]any{"id": 1}, nil)\n' + check + 'fmt.Println(pet)',
        'created, err := client.Pet(nil).Create(map[string]any{"id": 1, "name": "example"}, nil)\n' + check + 'fmt.Println(created)',
        'updated, err := client.Pet(nil).Update(map[string]any{"id": 1, "name": "example", "tags": []any{}}, nil)\n' + check + 'fmt.Println(updated)',
        'removed, err := client.Pet(nil).Remove(map[string]any{"id": 1}, nil)\n' + check + 'fmt.Println(removed)',
    ], 'patched, err := client.Pet(nil).Patch(map[string]any{"id": 1, "name": "example", "tags": []any{}}, nil)\n' + check + 'fmt.Println(patched)'));
    // An inactive op has no generated method, and every call binds a name.
    for (const name of BINDING) {
        strict_1.default.doesNotMatch((0, examples_1.entityExample)(pet(), lang(name)), /hidden/);
        strict_1.default.doesNotMatch((0, examples_1.entityExample)(pet(), lang(name)), /\bundefined\b/);
        if (!PATCH)
            strict_1.default.doesNotMatch((0, examples_1.entityExample)(pet(), lang(name)), /[Pp]atch/);
    }
});
(0, node_test_1.test)('an update and a patch carry the identifier and writable fields on an apidef model', () => {
    strict_1.default.equal((0, examples_1.entityExample)(planet(), lang('ts')), ops([
        'const planets = await client.Planet().list()',
        'const planet = await client.Planet().load({ id: "example_id" })',
        'const created = await client.Planet().create({ diameter: 1, id: "example", kind: "example", name: "example" })',
        'const updated = await client.Planet().update({ id: "example_id", diameter: 1, kind: "example" })',
        'await client.Planet().remove({ id: "example_id" })',
    ], 'const patched = await client.Planet().patch({ id: "example_id", diameter: 1, kind: "example" })'));
    strict_1.default.equal((0, examples_1.entityExample)(planet(), lang('py')), ops([
        'planets = client.Planet().list()',
        'planet = client.Planet().load({"id": "example_id"})',
        'created = client.Planet().create({ "diameter": 1, "id": "example", "kind": "example", "name": "example" })',
        'updated = client.Planet().update({"id": "example_id", "diameter": 1, "kind": "example"})',
        'client.Planet().remove({"id": "example_id"})',
    ], 'patched = client.Planet().patch({"id": "example_id", "diameter": 1, "kind": "example"})'));
    const check = 'if err != nil {\n    panic(err)\n}\n';
    strict_1.default.equal((0, examples_1.entityExample)(planet(), lang('go')), ops([
        'planets, err := client.Planet(nil).List(nil, nil)\n' + check + 'fmt.Println(planets)',
        'planet, err := client.Planet(nil).Load(map[string]any{"id": "example_id"}, nil)\n' + check + 'fmt.Println(planet)',
        'created, err := client.Planet(nil).Create(map[string]any{"diameter": 1, "id": "example", "kind": "example", "name": "example"}, nil)\n' + check + 'fmt.Println(created)',
        'updated, err := client.Planet(nil).Update(map[string]any{"id": "example_id", "diameter": 1, "kind": "example"}, nil)\n' + check + 'fmt.Println(updated)',
        'removed, err := client.Planet(nil).Remove(map[string]any{"id": "example_id"}, nil)\n' + check + 'fmt.Println(removed)',
    ], 'patched, err := client.Planet(nil).Patch(map[string]any{"id": "example_id", "diameter": 1, "kind": "example"}, nil)\n' + check + 'fmt.Println(patched)'));
    // With no patch method, a real shape's patch op renders no call.
    if (!PATCH)
        for (const name of BINDING)
            strict_1.default.doesNotMatch((0, examples_1.entityExample)(planet(), lang(name)), /[Pp]atch/);
});
// A header the definition requires is an argument of the call, and one it only
// offers is not. A described body whose fields no name lists shows none of them.
(0, node_test_1.test)('an update and a patch pass the headers their definition requires', () => {
    const thing = () => {
        const entity = planet();
        const header = (n, or, r) => ({ k: 'header', n, or, r, t: '`$STRING`' });
        for (const op of ['update', 'patch']) {
            const point = entity.op[op].points[0];
            point.g.header = [header('idempotency_key', 'Idempotency-Key', true), header('trace_id', 'X-Trace-Id', false)];
            point.bf = ['name'];
        }
        return entity;
    };
    const line = (name, word) => (0, examples_1.entityExample)(thing(), lang(name)).split('\n').find(text => text.includes(word));
    strict_1.default.equal(line('ts', '.update('), 'const updated = await client.Planet().update({ id: "example_id", idempotency_key: "example", name: "example" })');
    strict_1.default.equal(line('py', '.update('), 'updated = client.Planet().update({"id": "example_id", "idempotency_key": "example", "name": "example"})');
    strict_1.default.equal(line('go', '.Update('), 'updated, err := client.Planet(nil).Update(map[string]any{"id": "example_id", "idempotency_key": "example", "name": "example"}, nil)');
    if (PATCH)
        strict_1.default.equal(line('ts', '.patch('), 'const patched = await client.Planet().patch({ id: "example_id", idempotency_key: "example", name: "example" })');
    for (const name of BINDING)
        strict_1.default.doesNotMatch((0, examples_1.entityExample)(thing(), lang(name)), /trace_id/);
    const unnamed = thing(), point = unnamed.op.update.points[0];
    delete point.bf;
    point.rb = { kind: 'json' };
    strict_1.default.match((0, examples_1.entityExample)(unnamed, lang('ts')), /^const updated = await client\.Planet\(\)\.update\({ id: "example_id", idempotency_key: "example" }\)$/m);
});
(0, node_test_1.test)('an sdkgen without the example helpers names the version docgen needs', () => {
    const sdkgenPath = require.resolve('@voxgig/sdkgen'), examplesPath = require.resolve('../dist/examples');
    const mod = require.cache[sdkgenPath], real = mod.exports, ts = lang('ts');
    const older = {};
    for (const key of Object.keys(real))
        if ('primaryOpCall' !== key)
            older[key] = real[key];
    mod.exports = older;
    delete require.cache[examplesPath];
    try {
        strict_1.default.throws(() => require(examplesPath).entityExample(pet(), ts), /entity examples need @voxgig\/sdkgen >=4\.81\.0, which exports primaryOpCall/);
    }
    finally {
        mod.exports = real;
        delete require.cache[examplesPath];
    }
});
(0, node_test_1.test)('a nested entity lists and loads with its parent key', () => {
    strict_1.default.equal((0, examples_1.entityExample)(boardList(), lang('ts')), [
        'const lists = await client.List().list({ board_id: "example" })',
        'const list = await client.List().load({ board_id: "example", id: "example_id" })',
    ].join('\n'));
    strict_1.default.equal((0, examples_1.entityExample)(boardList(), lang('go')), [
        'lists, err := client.List(nil).List(map[string]any{"board_id": "example"}, nil)\nif err != nil {\n    panic(err)\n}\nfmt.Println(lists)',
        'list, err := client.List(nil).Load(map[string]any{"board_id": "example", "id": "example_id"}, nil)\nif err != nil {\n    panic(err)\n}\nfmt.Println(list)',
    ].join('\n'));
    strict_1.default.equal((0, examples_1.entityExample)({ name: 'empty', Name: 'Empty', fields: {}, op: {} }, lang('ts')), '');
});
//# sourceMappingURL=examples.test.js.map