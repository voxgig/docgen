import { after, test } from 'node:test'
import Assert from 'node:assert/strict'
import Fs from 'node:fs'
import Path from 'node:path'
import { OP_SUFFIX } from '@voxgig/sdkgen'
import { entityExample, exampleLanguage } from '../dist/examples'
import { aliasLanguage, languageRoot } from './language'

const ROOT = languageRoot()
after(() => Fs.rmSync(ROOT, { recursive: true, force: true }))
const MODEL = { main: { kit: { target: {} } } }

// The targets whose language module says how a statement keeps a call's result.
const BINDING = ['go', 'js', 'lua', 'php', 'py', 'rb', 'ts']

const named = (name: string) => exampleLanguage({ model: MODEL, root: ROOT }, { name })

function lang(name: string) {
  const language = named(name)
  if (!language) throw new Error(name + ': its module says nothing of how a statement keeps a result')
  return language
}

// An sdkgen that generates a patch method keys it in OP_SUFFIX; an older one
// does not, and its SDKs have no patch method to call.
const PATCH = Object.prototype.hasOwnProperty.call(OP_SUFFIX, 'patch')

// The lines a block renders, the patch call after the update when there is one.
function ops(lines: string[], patch: string): string {
  const at = lines.findIndex(line => /\b(?:remove|Remove)\(/.test(line))
  return (PATCH ? [...lines.slice(0, at), patch, ...lines.slice(at)] : lines).join('\n')
}

// Each item route declares its identifier, as apidef emits it.
function pet() {
  const item = (m: string) => ({ m, o: '/pets/{id}', g: { params: [{ k: 'param', n: 'id', r: true, t: 'number' }] } })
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
    } }
}

// A list under a parent: the parent key is a required point parameter.
function boardList() {
  const param = (n: string) => ({ n, t: '`$STRING`', r: true })
  return { name: 'list', Name: 'List',
    fields: { id: { n: 'id', t: '`$STRING`', r: true }, name: { n: 'name', t: '`$STRING`', r: true } },
    op: {
      load: { name: 'load', points: [{ m: 'GET', o: '/boards/{board_id}/lists/{id}', g: { params: [param('board_id'), param('id')] } }] },
      list: { name: 'list', points: [{ m: 'GET', o: '/boards/{board_id}/lists', g: { params: [param('board_id')] } }] },
    } }
}

// Shaped as apidef emits: each item point carries the id in `g.params`, where
// it is required, and PATCH becomes its own op beside PUT.
function planet() {
  const idParam = { k: 'param', n: 'id', or: 'planet_id', r: true, t: '`$STRING`' }
  const item = (m: string) => ({ m, o: '/api/planet/{planet_id}', g: { params: [idParam] } })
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
    } }
}

test('a target gets an example when its own module says how to keep a result', () => {
  const shipped = Fs.readdirSync(Path.join(ROOT, '.sdk/dist/cmp')).sort()
  Assert.deepEqual(shipped.filter(name => named(name)), BINDING)
  Assert.equal(named('ts')?.name, 'ts')
  // An alias reads the module `target add` copied for it.
  aliasLanguage(ROOT, 'ts', 'partner-ts')
  Assert.equal(named('partner-ts')?.name, 'ts')
  Assert.equal(named('go-mcp'), undefined)
  Assert.equal(named('java'), undefined)
  // A name every object inherits is not a language.
  Assert.equal(named('constructor'), undefined)
  Assert.equal(named('toString'), undefined)
  Assert.equal(exampleLanguage({ model: MODEL }, { name: 'ts' }), undefined)
})

test('only the operations sdkgen generates a method for render, in canonical order', () => {
  Assert.equal(entityExample(pet(), lang('ts')), ops([
    'const pets = await client.Pet().list()',
    'const pet = await client.Pet().load({ id: 1 })',
    'const created = await client.Pet().create({ id: 1, name: "example" })',
    'const updated = await client.Pet().update({ id: 1, name: "example", tags: [] })',
    'await client.Pet().remove({ id: 1 })',
  ], 'const patched = await client.Pet().patch({ id: 1, name: "example", tags: [] })'))
  Assert.equal(entityExample(pet(), lang('js')), entityExample(pet(), lang('ts')))
  Assert.equal(entityExample(pet(), lang('py')), ops([
    'pets = client.Pet().list()',
    'pet = client.Pet().load({"id": 1})',
    'created = client.Pet().create({ "id": 1, "name": "example" })',
    'updated = client.Pet().update({"id": 1, "name": "example", "tags": []})',
    'client.Pet().remove({"id": 1})',
  ], 'patched = client.Pet().patch({"id": 1, "name": "example", "tags": []})'))
  Assert.equal(entityExample(pet(), lang('rb')), ops([
    'pets = client.Pet.list()',
    'pet = client.Pet.load({ "id" => 1 })',
    'created = client.Pet.create({ "id" => 1, "name" => "example" })',
    'updated = client.Pet.update({ "id" => 1, "name" => "example", "tags" => [] })',
    'client.Pet.remove({ "id" => 1 })',
  ], 'patched = client.Pet.patch({ "id" => 1, "name" => "example", "tags" => [] })'))
  Assert.equal(entityExample(pet(), lang('php')), ops([
    '$pets = $client->Pet()->list();',
    '$pet = $client->Pet()->load(["id" => 1]);',
    '$created = $client->Pet()->create(["id" => 1, "name" => "example"]);',
    '$updated = $client->Pet()->update(["id" => 1, "name" => "example", "tags" => []]);',
    '$client->Pet()->remove(["id" => 1]);',
  ], '$patched = $client->Pet()->patch(["id" => 1, "name" => "example", "tags" => []]);'))
  Assert.equal(entityExample(pet(), lang('lua')), ops([
    'local pets, err = client:Pet():list()',
    'local pet, err = client:Pet():load({ id = 1 })',
    'local created, err = client:Pet():create({ id = 1, name = "example" })',
    'local updated, err = client:Pet():update({ id = 1, name = "example", tags = {} })',
    'local removed, err = client:Pet():remove({ id = 1 })',
  ], 'local patched, err = client:Pet():patch({ id = 1, name = "example", tags = {} })'))
  const check = 'if err != nil {\n    panic(err)\n}\n'
  Assert.equal(entityExample(pet(), lang('go')), ops([
    'pets, err := client.Pet(nil).List(nil, nil)\n' + check + 'fmt.Println(pets)',
    'pet, err := client.Pet(nil).Load(map[string]any{"id": 1}, nil)\n' + check + 'fmt.Println(pet)',
    'created, err := client.Pet(nil).Create(map[string]any{"id": 1, "name": "example"}, nil)\n' + check + 'fmt.Println(created)',
    'updated, err := client.Pet(nil).Update(map[string]any{"id": 1, "name": "example", "tags": []any{}}, nil)\n' + check + 'fmt.Println(updated)',
    'removed, err := client.Pet(nil).Remove(map[string]any{"id": 1}, nil)\n' + check + 'fmt.Println(removed)',
  ], 'patched, err := client.Pet(nil).Patch(map[string]any{"id": 1, "name": "example", "tags": []any{}}, nil)\n' + check + 'fmt.Println(patched)'))
  // An inactive op has no generated method, and every call binds a name.
  for (const name of BINDING) {
    Assert.doesNotMatch(entityExample(pet(), lang(name)), /hidden/)
    Assert.doesNotMatch(entityExample(pet(), lang(name)), /\bundefined\b/)
    if (!PATCH) Assert.doesNotMatch(entityExample(pet(), lang(name)), /[Pp]atch/)
  }
})

test('an update and a patch carry the identifier and writable fields on an apidef model', () => {
  Assert.equal(entityExample(planet(), lang('ts')), ops([
    'const planets = await client.Planet().list()',
    'const planet = await client.Planet().load({ id: "example_id" })',
    'const created = await client.Planet().create({ diameter: 1, id: "example", kind: "example", name: "example" })',
    'const updated = await client.Planet().update({ id: "example_id", diameter: 1, kind: "example" })',
    'await client.Planet().remove({ id: "example_id" })',
  ], 'const patched = await client.Planet().patch({ id: "example_id", diameter: 1, kind: "example" })'))
  Assert.equal(entityExample(planet(), lang('py')), ops([
    'planets = client.Planet().list()',
    'planet = client.Planet().load({"id": "example_id"})',
    'created = client.Planet().create({ "diameter": 1, "id": "example", "kind": "example", "name": "example" })',
    'updated = client.Planet().update({"id": "example_id", "diameter": 1, "kind": "example"})',
    'client.Planet().remove({"id": "example_id"})',
  ], 'patched = client.Planet().patch({"id": "example_id", "diameter": 1, "kind": "example"})'))
  const check = 'if err != nil {\n    panic(err)\n}\n'
  Assert.equal(entityExample(planet(), lang('go')), ops([
    'planets, err := client.Planet(nil).List(nil, nil)\n' + check + 'fmt.Println(planets)',
    'planet, err := client.Planet(nil).Load(map[string]any{"id": "example_id"}, nil)\n' + check + 'fmt.Println(planet)',
    'created, err := client.Planet(nil).Create(map[string]any{"diameter": 1, "id": "example", "kind": "example", "name": "example"}, nil)\n' + check + 'fmt.Println(created)',
    'updated, err := client.Planet(nil).Update(map[string]any{"id": "example_id", "diameter": 1, "kind": "example"}, nil)\n' + check + 'fmt.Println(updated)',
    'removed, err := client.Planet(nil).Remove(map[string]any{"id": "example_id"}, nil)\n' + check + 'fmt.Println(removed)',
  ], 'patched, err := client.Planet(nil).Patch(map[string]any{"id": "example_id", "diameter": 1, "kind": "example"}, nil)\n' + check + 'fmt.Println(patched)'))
  // With no patch method, a real shape's patch op renders no call.
  if (!PATCH) for (const name of BINDING) Assert.doesNotMatch(entityExample(planet(), lang(name)), /[Pp]atch/)
})

// A header the definition requires is an argument of the call, and one it only
// offers is not. A described body whose fields no name lists shows none of them.
test('an update and a patch pass the headers their definition requires', () => {
  const thing = () => {
    const entity: any = planet()
    const header = (n: string, or: string, r: boolean) => ({ k: 'header', n, or, r, t: '`$STRING`' })
    for (const op of ['update', 'patch']) {
      const point = entity.op[op].points[0]
      point.g.header = [header('idempotency_key', 'Idempotency-Key', true), header('trace_id', 'X-Trace-Id', false)]
      point.bf = ['name']
    }
    return entity
  }
  const line = (name: string, word: string) => entityExample(thing(), lang(name)).split('\n').find(text => text.includes(word))
  Assert.equal(line('ts', '.update('),
    'const updated = await client.Planet().update({ id: "example_id", idempotency_key: "example", name: "example" })')
  Assert.equal(line('py', '.update('),
    'updated = client.Planet().update({"id": "example_id", "idempotency_key": "example", "name": "example"})')
  Assert.equal(line('go', '.Update('),
    'updated, err := client.Planet(nil).Update(map[string]any{"id": "example_id", "idempotency_key": "example", "name": "example"}, nil)')
  if (PATCH) Assert.equal(line('ts', '.patch('),
    'const patched = await client.Planet().patch({ id: "example_id", idempotency_key: "example", name: "example" })')
  for (const name of BINDING) Assert.doesNotMatch(entityExample(thing(), lang(name)), /trace_id/)

  const unnamed: any = thing(), point = unnamed.op.update.points[0]
  delete point.bf
  point.rb = { kind: 'json' }
  Assert.match(entityExample(unnamed, lang('ts')),
    /^const updated = await client\.Planet\(\)\.update\({ id: "example_id", idempotency_key: "example" }\)$/m)
})

test('an sdkgen without the example helpers names the version docgen needs', () => {
  const sdkgenPath = require.resolve('@voxgig/sdkgen'), examplesPath = require.resolve('../dist/examples')
  const mod = require.cache[sdkgenPath] as NodeModule, real = mod.exports, ts = lang('ts')
  const older: any = {}
  for (const key of Object.keys(real)) if ('primaryOpCall' !== key) older[key] = real[key]
  mod.exports = older
  delete require.cache[examplesPath]
  try {
    Assert.throws(() => require(examplesPath).entityExample(pet(), ts),
      /entity examples need @voxgig\/sdkgen >=4\.81\.0, which exports primaryOpCall/)
  } finally {
    mod.exports = real
    delete require.cache[examplesPath]
  }
})

test('a nested entity lists and loads with its parent key', () => {
  Assert.equal(entityExample(boardList(), lang('ts')), [
    'const lists = await client.List().list({ board_id: "example" })',
    'const list = await client.List().load({ board_id: "example", id: "example_id" })',
  ].join('\n'))
  Assert.equal(entityExample(boardList(), lang('go')), [
    'lists, err := client.List(nil).List(map[string]any{"board_id": "example"}, nil)\nif err != nil {\n    panic(err)\n}\nfmt.Println(lists)',
    'list, err := client.List(nil).Load(map[string]any{"board_id": "example", "id": "example_id"}, nil)\nif err != nil {\n    panic(err)\n}\nfmt.Println(list)',
  ].join('\n'))
  Assert.equal(entityExample({ name: 'empty', Name: 'Empty', fields: {}, op: {} }, lang('ts')), '')
})
