/* Copyright (c) 2024-2026 Voxgig Ltd, MIT License */

import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import Fs from 'node:fs'
import Path from 'node:path'
import { view, pages, slides, setupText } from '../dist/content'
import { setupExample } from '../dist/sdk-reference'
import { credential } from '../dist/credential'
import { checkText } from '../dist/docgen'
import { withShape } from './shape'
import { languageRoot } from './language'

const PACKAGE = Path.resolve(__dirname, '..')
const TEMPLATES: Record<string, any> = Object.fromEntries(['github-pages', 'presentation'].map(name =>
  [name, JSON.parse(Fs.readFileSync(Path.join(PACKAGE, 'project/.sdk/tm/edition', name, 'sdk-setup.json'), 'utf8'))]))
const LANGS = Object.keys(TEMPLATES['github-pages'])
const EDITION = { name: 'github-pages', kind: 'github-pages', output: { path: 'docs' } }
const ROOT = languageRoot()
after(() => Fs.rmSync(ROOT, { recursive: true, force: true }))

// The facts applyFacts writes for each shape, as measured on a recent sdkgen.
const FACTS: Record<string, any> = {
  none: { auth: { apikey: false, needs: [], secret: false, required: false }, quick: { readme: { key: false, note: '' } } },
  optional: { auth: { apikey: true, needs: ['apikey'], secret: false, required: false }, quick: { readme: { key: false, note: 'optional' } } },
  required: { auth: { apikey: true, needs: ['apikey'], secret: false, required: true }, quick: { readme: { key: true, note: '' } } },
  basic: { auth: { apikey: true, basic: true, needs: ['apikey', 'secret'], secret: true, required: false }, quick: { readme: { key: true, note: '' } } },
}
const SECURITY: Record<string, any> = {
  none: undefined,
  optional: { type: 'apiKey', in: 'header', name: 'X-Api-Key' },
  required: { type: 'apiKey', in: 'header', name: 'X-Api-Key' },
  basic: { type: 'http', scheme: 'basic' },
}

function model(shape: string, facts = true): any {
  const target: any = {}
  for (const name of LANGS) target[name] = { name, title: name, active: true, ext: name, module: { name: 'demo' } }
  const kit: any = {
    info: { title: 'Demo', ...(SECURITY[shape] ? { security: SECURITY[shape] } : {}) },
    entity: { pet: { name: 'pet', active: true, fields: {}, op: { list: { name: 'list', points: [{ m: 'GET', o: '/pets' }] } } } },
    target, feature: {}, doc: {},
  }
  const m = { name: 'demo', main: { kit } }
  if (facts) withShape(m, { ...FACTS[shape], env: { apikey: 'DEMO_APIKEY', secret: 'DEMO_SECRET', prefix: 'DEMO' } })
  return m
}
const sdkPage = (m: any, lang: string, edition = 'github-pages') => {
  const examples = Object.fromEntries(LANGS.map(l => [l, setupExample(m, m.main.kit.target[l], TEMPLATES[edition])]))
  return pages(view(m, EDITION, undefined, ROOT), examples).find(p => p.path === 'sdks/' + lang)!.markdown
}

test('the setup fragment and its sentence follow the credential the model records', () => {
  for (const lang of ['ts', 'py', 'go', 'java']) {
    const none = sdkPage(model('none'), lang)
    assert.doesNotMatch(none, /apikey|DEMO_APIKEY/, lang)
    assert.match(none, /This API takes no credential, so this setup fragment passes no options\./)
    assert.match(none, /Set the server URL for your environment\./)

    const optional = sdkPage(model('optional'), lang)
    const fragment = optional.slice(optional.indexOf('## Set up the client'))
    assert.match(fragment, /The calls the quick start makes need no credential, so this setup fragment sets none\. The client also accepts one, as the `apikey` option, for a call that needs it; read it from the `DEMO_APIKEY` environment variable/)
    assert.doesNotMatch(fragment.slice(fragment.indexOf('```')), /apikey|DEMO_APIKEY/, lang)

    const required = sdkPage(model('required'), lang)
    assert.match(required, /reads the credential from the `DEMO_APIKEY` environment variable and passes it as the `apikey` option\. This client refuses to start without it, except in test mode\./)
    assert.match(required, /DEMO_APIKEY"?\)?/)
    assert.match(required, /Set the server URL and credentials for your environment\./)

    const basic = sdkPage(model('basic'), lang)
    assert.match(basic, /from the `DEMO_APIKEY` and `DEMO_SECRET` environment variables and passes them as the `apikey` and `secret` options\./)
    const code = basic.slice(basic.indexOf('## Set up the client'))
    assert.match(code, /"secret"|secret:/)
    assert.match(code, /DEMO_SECRET/)
  }
  assert.match(sdkPage(model('none'), 'ts'), /new DemoSDK\(\)/)
  assert.match(sdkPage(model('required'), 'ts'), /new DemoSDK\(\{ apikey: process\.env\.DEMO_APIKEY \}\)/)
  assert.match(sdkPage(model('none'), 'go'), /client, err := sdk\.New\(\)/)
  assert.match(sdkPage(model('none'), 'java'), /DemoSDK client = new DemoSDK\(\);/)
})

test('every language template has a fragment for every credential shape, in both editions', () => {
  assert.equal(LANGS.length, 23)
  for (const edition of ['github-pages', 'presentation']) {
    assert.deepEqual(Object.keys(TEMPLATES[edition]).sort(), [...LANGS].sort())
    for (const shape of Object.keys(FACTS)) for (const lang of LANGS) {
      const m = model(shape)
      const text = setupExample(m, m.main.kit.target[lang], TEMPLATES[edition])
      const where = edition + ' ' + lang + ' ' + shape
      assert.ok(text.trim(), where)
      assert.doesNotMatch(text, /\{\{|\}\}/, where)
      if ('none' === shape || 'optional' === shape) assert.doesNotMatch(text, /apikey|DEMO_APIKEY|DEMO_SECRET/, where)
      if ('required' === shape) { assert.match(text, /"?apikey"?/, where); assert.match(text, /DEMO_APIKEY/, where); assert.doesNotMatch(text, /DEMO_SECRET/, where) }
      if ('basic' === shape) { assert.match(text, /DEMO_APIKEY/, where); assert.match(text, /DEMO_SECRET/, where); assert.match(text, /secret/, where) }
    }
  }
})

test('without facts, the declared scheme decides and the fragment matches it', () => {
  assert.equal(credential(model('none', false)).shape, 'none')
  assert.equal(credential(model('required', false)).shape, 'key')
  assert.equal(credential(model('basic', false)).shape, 'keyAndSecret')
  // Computed exactly as before facts existed, so an older project keeps its names.
  assert.equal(credential(model('required', false)).env, 'DEMO_APIKEY')
  assert.match(sdkPage(model('none', false), 'ts'), /new DemoSDK\(\)/)
  assert.match(sdkPage(model('basic', false), 'py'), /"secret": os\.environ\.get\("DEMO_SECRET"\)/)
})

test('a legacy single-string template still renders, whatever the shape', () => {
  const m = model('none')
  assert.equal(setupExample(m, m.main.kit.target.ts, { ts: 'x({{env}})' }), 'x(DEMO_APIKEY)')
  assert.match(setupExample(m, m.main.kit.target.py, { ts: 'x' }, TEMPLATES['github-pages']), /DemoSDK\(\)/)
})

test('the deck tells the same story as the page', () => {
  const deck = (shape: string) => {
    const m = model(shape)
    return slides(view(m, EDITION, undefined, ROOT), '\n```ts\n' + setupExample(m, m.main.kit.target.ts, TEMPLATES.presentation) + '\n```\n')
  }
  assert.match(deck('none'), /The client takes no credential, so the constructor needs no options\./)
  assert.match(deck('none'), /These calls need no credential/)
  assert.doesNotMatch(deck('none'), /apikey/)
  assert.match(deck('optional'), /The first calls need no credential\. For a call that does, pass the `apikey` option/)
  assert.match(deck('required'), /Pass the credential when you construct the client/)
  assert.match(deck('required'), /The credential is read from the environment/)
  assert.match(deck('basic'), /DEMO_SECRET/)
})

test('every setup sentence passes the house style', () => {
  for (const shape of Object.keys(FACTS)) for (const unspecified of [false, true]) {
    const c = credential(model(shape))
    if (unspecified) c.note = 'unspecified'
    assert.deepEqual(checkText(setupText(c), 'setup.md'), [], shape)
  }
})
