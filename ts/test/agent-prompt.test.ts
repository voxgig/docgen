/* Copyright (c) 2024-2026 Voxgig Ltd, MIT License */

import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import Fs from 'node:fs'
import Path from 'node:path'
import { packageName } from '@voxgig/sdkgen'
import { view, pages } from '../dist/content'
import { setupExample } from '../dist/sdk-reference'
import { checkText } from '../dist/docgen'
import { withShape } from './shape'
import { languageRoot } from './language'

const PACKAGE = Path.resolve(__dirname, '..')
const TM = Path.join(PACKAGE, 'project/.sdk/tm/edition/github-pages')
const SETUP = JSON.parse(Fs.readFileSync(Path.join(TM, 'sdk-setup.json'), 'utf8'))
const PROMPT = Fs.readFileSync(Path.join(TM, 'sdk-prompt.md'), 'utf8')
const LANGS = Object.keys(SETUP)
const EDITION = { name: 'github-pages', kind: 'github-pages', output: { path: 'docs' } }
const ROOT = languageRoot()
after(() => Fs.rmSync(ROOT, { recursive: true, force: true }))

const AUTH: Record<string, any> = {
  none: { auth: { apikey: false, needs: [], secret: false }, quick: { readme: { key: false, note: '' } } },
  optional: { auth: { apikey: true, needs: ['apikey'], secret: false }, quick: { readme: { key: false, note: 'optional' } } },
  required: { auth: { apikey: true, needs: ['apikey'], secret: false }, quick: { readme: { key: true, note: '' } } },
  basic: { auth: { apikey: true, needs: ['apikey', 'secret'], secret: true }, quick: { readme: { key: true, note: '' } } },
}

function model(shape: string): any {
  const target: any = {}
  for (const name of LANGS) target[name] = { name, title: 'Lang ' + name, active: true, module: { name: 'demo' } }
  target['go-mcp'] = { name: 'go-mcp', title: 'MCP server', active: true, module: { name: 'demo' } }
  return withShape({ name: 'demo', origin: 'acme', main: { kit: {
    info: { title: 'Demo' },
    entity: { pet: { name: 'pet', active: true, fields: { id: { n: 'id', t: '`$STRING`', r: true } },
      op: { list: { name: 'list', points: [{ m: 'GET', o: '/pets' }] }, load: { name: 'load', points: [{ m: 'GET', o: '/pets/{id}' }] } } } },
    target, feature: {}, doc: {},
  } } }, { ...AUTH[shape], env: { apikey: 'DEMO_APIKEY', secret: 'DEMO_SECRET' } })
}
function sitePages(m: any) {
  const examples = Object.fromEntries(Object.values<any>(m.main.kit.target).map(t => [t.name, setupExample(m, t, SETUP)]))
  return pages(view(m, EDITION, undefined, ROOT), examples, PROMPT)
}
const promptOf = (markdown: string) => {
  const at = markdown.indexOf('## Set up with a coding agent')
  if (at < 0) return ''
  const rest = markdown.slice(at)
  const open = rest.indexOf('````text') >= 0 ? '````text\n' : '```text\n'
  const start = rest.indexOf(open) + open.length
  return rest.slice(start, rest.indexOf('\n' + open.slice(0, -5) + '\n', start))
}

test('every SDK page carries an agent prompt naming its package and its credential', () => {
  for (const shape of Object.keys(AUTH)) {
    const m = model(shape), all = sitePages(m)
    for (const lang of LANGS) {
      const page = all.find(p => p.path === 'sdks/' + lang)!.markdown
      const prompt = promptOf(page)
      const where = shape + ' ' + lang
      assert.ok(prompt, where)
      assert.ok(prompt.includes('`' + packageName(m, lang) + '`'), where)
      assert.match(prompt, /Do not install or run the SDK generator/, where)
      assert.match(prompt, /README\.md/, where)
      assert.match(prompt, /REFERENCE\.md/, where)
      assert.match(prompt, /`list` on the Pet entity/, where)
      if ('none' === shape) {
        assert.doesNotMatch(prompt, /apikey|DEMO_APIKEY|secret/i, where)
        assert.match(prompt, /This API takes no credential, so pass no credential option to the client\./, where)
      }
      if ('optional' === shape) assert.match(prompt, /created without one\. If a later call needs it, pass it as the `apikey` option, read from the `DEMO_APIKEY` environment variable/, where)
      if ('required' === shape) assert.match(prompt, /reads the API key from the `DEMO_APIKEY` environment variable\. Ask the user to set that variable/, where)
      if ('basic' === shape) assert.match(prompt, /`DEMO_APIKEY` environment variable and the secret from `DEMO_SECRET`/, where)
      // The setup fragment in the prompt is the one the page shows.
      assert.ok(prompt.includes(setupExample(m, m.main.kit.target[lang], SETUP).split('\n').pop()!.trim()), where)
    }
    const mcp = all.find(p => p.path === 'tools/go-mcp')!.markdown
    assert.doesNotMatch(mcp, /coding agent/)
  }
})

test('the prompt shows the first call in the languages docgen can phrase one in', () => {
  const all = sitePages(model('required'))
  assert.match(promptOf(all.find(p => p.path === 'sdks/ts')!.markdown), /    const pets = await client\.Pet\(\)\.list\(/)
  assert.match(promptOf(all.find(p => p.path === 'sdks/py')!.markdown), /    pets = client\.Pet\(\)\.list\(/)
  assert.match(promptOf(all.find(p => p.path === 'sdks/java')!.markdown), /`list` on the Pet entity, as the README's quick start shows\./)
})

test('the prompt wording passes the house style', () => {
  for (const shape of Object.keys(AUTH)) for (const lang of ['ts', 'java']) {
    const prompt = promptOf(sitePages(model(shape)).find(p => p.path === 'sdks/' + lang)!.markdown)
    const words = prompt.split('\n').filter(line => !/^ {4}/.test(line)).join('\n')
    assert.deepEqual(checkText(words, 'prompt.md'), [], shape + ' ' + lang)
  }
})
