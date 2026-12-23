import { test } from 'node:test'
import Assert from 'node:assert/strict'
import Fs from 'node:fs'
import Os from 'node:os'
import Path from 'node:path'
import { spawnSync } from 'node:child_process'
import { generate, scaffoldDefaults, checkText, proseText, prepareProject, styleFor, withFacts } from '../dist/docgen'
import { compileLanguages } from './language'
const PACKAGE = Path.resolve(__dirname, '..')
const definitions = new WeakMap<any, any>()
function model() {
  const m = { name:'petstore', def:'petstore.json', origin:'acme', main:{ kit:{
    info:{title:'Pet API',summary:'Store and retrieve pet records.',security:{type:'http',scheme:'bearer'},servers:[{url:'https://api.example.test'}]},
    target:{ts:{name:'ts',title:'TypeScript',active:true,ext:'ts',module:{name:'petstore'},publish:{registry:{active:false,state:'pending'}}},
      'go-mcp':{name:'go-mcp',title:'MCP server',active:true,module:{name:'petstore'}}},
    entity: { pet: { name: 'pet', active: true,
      fields: { id: { n: 'id', h: 'Id', t: 'number', r: true } },
      op: { load: { name: 'load', points: [{ m: 'GET', o: '/pets/{id}', s: [{lit:'pets'},{var:'id'}] }] } }
    } },
    feature:{retry:{name:'retry',title:'Retry',active:true,config:{options:{active:false}},hook:{PreFetch:{active:true}}}},
    doc:{edition:{summary:{kind:'summary',active:true,output:{path:'SUMMARY.md'}},'github-pages':{kind:'github-pages',active:true,output:{path:'docs'}}},
      target:{'go-mcp':{kind:'mcp',tool:{petstore_load:{description:'Load a pet.',input:{type:'object',properties:{id:{type:'integer'}}}}}}}}
  }}}
  definitions.set(m, { openapi:'3.0.3', info:{title:'Pet API',version:'1'}, paths:{
    '/pets/{id}':{get:{
      parameters:[{name:'id',in:'path',required:true,schema:{type:'integer'}}],
      responses:{'200':{description:'Pet record',content:{'application/json':{schema:{type:'object'}}}}},
    }},
  }})
  return m
}
function fixture(m: any = model()) {
  const root=Fs.mkdtempSync(Path.join(Os.tmpdir(),'docgen-editions-'))
  const write=(p:string,s:string)=>{const dest=Path.join(root,p);Fs.mkdirSync(Path.dirname(dest),{recursive:true});Fs.writeFileSync(dest,s)}
  for (const [p,s] of Object.entries(scaffoldDefaults())) write('.sdk/'+p,s)
  write('.sdk/package.json','{}')
  write('.sdk/def/'+m.def,JSON.stringify(definitions.get(m)))
  const apidef=Path.dirname(require.resolve('@voxgig/apidef/package.json'))
  Fs.mkdirSync(Path.join(root,'.sdk/node_modules/@voxgig'),{recursive:true})
  Fs.symlinkSync(apidef,Path.join(root,'.sdk/node_modules/@voxgig/apidef'),'dir')
  compileLanguages(root)
  for(const [name,e] of Object.entries<any>(m.main.kit.doc.edition)) {
    const from=Path.join(PACKAGE,'project/.sdk/tm/edition',e.kind)
    Fs.cpSync(from,Path.join(root,'.sdk/tm/edition',name),{recursive:true})
    write('.sdk/dist/cmp/edition/'+name+'/Main_'+name+'.js','exports.Main=require('+JSON.stringify(Path.join(PACKAGE,'dist/docgen.js'))+').renderEdition')
  }
  return {root,m,write,read:(p:string)=>Fs.readFileSync(Path.join(root,p),'utf8'),clean:()=>Fs.rmSync(root,{recursive:true,force:true})}
}
test('a feature page explains itself to a reader who knows none of this',async()=>{
  const m=model()
  const f=fixture(m)
  try {
    await generate({folder:f.root,model:m})
    const page=f.read('docs/features/retry.html')
    Assert.match(page,/adds behaviour around API calls/)
    Assert.match(page,/features are off by\s*\n?\s*default/)
    Assert.match(page,/defaults compiled into the SDK/)
    Assert.match(page,/points in the request lifecycle/)
    // The model content is still there — the prose is an addition, not a
    // replacement.
    Assert.match(page,/PreFetch/)
  } finally { f.clean() }
})
test('a feature page never renders a heading with nothing under it',async()=>{
  const m=model()
  ;(m.main.kit.feature as any).proxy={name:'proxy',title:'Outbound proxy',active:true,
    config:{options:{}},
    hook:{PreFetch:{active:false},PostFetch:{active:false}}}
  const f=fixture(m)
  try {
    await generate({folder:f.root,model:m})
    const page=f.read('docs/features/proxy.html')
    // Both sections still appear — a reader asking whether proxy hooks into the
    // pipeline should get an answer, not a missing section.
    Assert.match(page,/Pipeline stages/)
    Assert.match(page,/No pipeline stages are enabled for this feature/)
    Assert.match(page,/This feature takes no configuration options/)
    // And a feature that DOES have active stages still lists them.
    const test=f.read('docs/features/retry.html')
    Assert.match(test,/PreFetch/)
    Assert.ok(!/No pipeline stages are enabled/.test(test))
  } finally { f.clean() }
})
test('an entity named index does not collide with the API landing page',async()=>{
  const m=model()
  ;(m.main.kit.entity as any).index={name:'index',active:true,fields:{id:{n:'id',h:'Id',t:'string',r:true}},
    op:{list:{name:'list',points:[{m:'GET',o:'/index',s:[{lit:'index'}]}]}}}
  const f=fixture(m)
  try {
    await generate({folder:f.root,model:m})
    // Both pages exist, and they are different pages.
    const overview=f.read('docs/api/index.html')
    const entity=f.read('docs/api/index-entity.html')
    // Both exist and are genuinely different pages. Not "the entity page lacks
    // the words API overview" — every page renders the nav, which links to it.
    Assert.match(overview,/API overview/)
    Assert.notEqual(overview,entity)
    Assert.match(entity,/<h1[^>]*>Index<\/h1>/)
    // And the overview LINKS to the moved page, not to itself — a page that
    // moves without its links is worse than the collision.
    Assert.match(overview,/index-entity\.html/)
  } finally { f.clean() }
})
test('default scaffold contains summary and Pages, without Slidev',()=>{
  const files=scaffoldDefaults();Assert.ok(files['model/edition/summary.aontu']);Assert.ok(files['model/edition/github-pages.aontu']);Assert.ok(!Object.keys(files).some(p=>p.includes('presentation')))
})
test('the scaffolded Pages edition is off until the project turns it on',()=>{
  const {Aontu}=require('aontu')
  const path=Path.join(PACKAGE,'model/docgen.aontu')
  const schema=Fs.readFileSync(path,'utf8')
  const pages=scaffoldDefaults()['model/edition/github-pages.aontu'].replace(/^@.*\r?\n/,'')
  Assert.equal(new Aontu().generate(schema+'\n'+pages,{path}).main.kit.doc.edition['github-pages'].active,false)
  const on=schema+'\n'+pages+"\nmain: kit: doc: edition: 'github-pages': active: true"
  Assert.equal(new Aontu().generate(on,{path}).main.kit.doc.edition['github-pages'].active,true)
})
test('all editions render model content; site links resolve and output is deterministic',async()=>{
  const m=model();(m.main.kit.doc.edition as any).presentation={kind:'presentation',active:true,output:{path:'presentation'}}
  const f=fixture(m)
  try {
    f.write('.sdk/doc/content/start.md','# Start\n\nRead the [details](nested/details.md).\n')
    f.write('.sdk/doc/content/nested/details.md','# Details\n\nRead the [start](../start.md).\n')
    const first=await generate({folder:f.root,model:m})
    Assert.equal(first.editions.length,3)
    Assert.match(f.read('SUMMARY.md'),/TypeScript/)
    Assert.match(f.read('docs/api/pet.html'),/Parameters/)
    Assert.match(f.read('docs/api/pet.html'),/Responses/)
    Assert.match(f.read('docs/tools/go-mcp.html'),/petstore_load/)
    Assert.match(f.read('docs/features/retry.html'),/PreFetch/)
    Assert.match(f.read('presentation/slides.md'),/provider: none/)
    for(const p of first.files.filter(p=>p.endsWith('.html'))) {
      const html=f.read(p)
      for(const match of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
        const url=match[1].split('#')[0]
        if(!url||/^[a-z]+:/i.test(url))continue
        Assert.ok(Fs.existsSync(Path.resolve(f.root,Path.dirname(p),url)),p+' broken link '+url)
      }
    }
    const before=f.read('docs/index.html');await generate({folder:f.root,model:m});Assert.equal(f.read('docs/index.html'),before)
    const qa=JSON.parse(f.read('.sdk/doc/qa-manifest.json'))
    Assert.ok(qa.files.includes('presentation/slides.md'));Assert.ok(qa.files.includes('SUMMARY.md'));Assert.ok(qa.files.includes('docs/additional/start.html'))
    Assert.match(f.read('.github/workflows/docgen.yml'),/needs: check/)
    Assert.match(f.read('.github/workflows/docgen.yml'),/voxgig-docgen generate \.\./)
    Assert.doesNotMatch(f.read('.github/workflows/docgen.yml'),/npm run generate|voxgig-model/)
  } finally {f.clean()}
})
test('filters, aliases, and per-edition styles are independent',async()=>{
  const m:any=model();m.main.kit.doc.style={color:{primary:'#123456'},font:'Arial'}
  m.main.kit.doc.edition.summary.filter={targets:['ts']}
  m.main.kit.doc.edition.portal={kind:'github-pages',active:true,output:{path:'portal'},style:{color:{primary:'#abcdef'}}}
  m.main.kit.doc.ci={active:false}
  const f=fixture(m)
  try {await generate({folder:f.root,model:m});Assert.doesNotMatch(f.read('SUMMARY.md'),/MCP server/);Assert.match(f.read('docs/assets/style.css'),/#123456/);Assert.match(f.read('portal/assets/style.css'),/#abcdef/);Assert.match(f.read('portal/assets/style.css'),/Arial/)}finally{f.clean()}
})
test('preflight refuses unsafe and overlapping output paths',async()=>{
  for(const path of ['../escape','.sdk','.git','.github','.sdk/model','ts','docs']) {
    const m:any=model();m.main.kit.doc.edition.summary.output.path=path;const f=fixture(m)
    try {await Assert.rejects(generate({folder:f.root,model:m}));Assert.ok(!Fs.existsSync(Path.join(f.root,'docs/index.html')))}finally{f.clean()}
  }
})
test('dry run writes nothing and stale owned pages are removed',async()=>{
  const f=fixture()
  try {
    await generate({folder:f.root,model:f.m,control:{dryrun:true}});Assert.ok(!Fs.existsSync(Path.join(f.root,'docs')))
    await generate({folder:f.root,model:f.m});f.write('docs/handwritten.txt','keep')
    f.m.main.kit.entity.pet.active=false;await generate({folder:f.root,model:f.m})
    Assert.ok(!Fs.existsSync(Path.join(f.root,'docs/api/pet.html')));Assert.equal(f.read('docs/handwritten.txt'),'keep')
  }finally{f.clean()}
})
test('the prose gate reads what docgen wrote, not what the definition said', () => {
  const { authored, proseText } = require('../dist/qa')
  const { prose } = require('../dist/content')

  const page = '<p>Docgen wrote this.</p><table><tr><td>remvoed amound wehn</td></tr></table>'
  Assert.match(authored(page, 'html'), /Docgen wrote this/)
  Assert.doesNotMatch(authored(page, 'html'), /remvoed|amound|wehn/)
  Assert.match(proseText(page, 'html'), /remvoed/)

  const markdown = 'Docgen wrote this.\n\n| Field | Note |\n| --- | --- |\n| id | remvoed |\n'
  Assert.match(authored(markdown, 'md'), /Docgen wrote this/)
  Assert.doesNotMatch(authored(markdown, 'md'), /remvoed/)

  Assert.equal(
    prose('Bearer scheme.<br/>\r\n          Enter your token.'),
    'Bearer scheme. Enter your token.')

  // Escaping still happens after the unwrapping, so no markup survives.
  Assert.equal(prose('<script>alert(1)</script>'), '&lt;script&gt;alert(1)&lt;/script&gt;')
}, )

test('the Vale pass reads the table cells, not only the authored prose', () => {
  const { valeText, authored } = require('../dist/qa')
  const page = '<p>Docgen wrote this.</p><table><tr><td>Vendor described this.</td></tr></table>'

  Assert.match(valeText(page, 'html'), /Docgen wrote this/)
  Assert.match(valeText(page, 'html'), /Vendor described this/)
  // The narrower text still exists, and the house-style rules still use it.
  Assert.doesNotMatch(authored(page, 'html'), /Vendor described this/)
}, )

test('house style reads docgen prose; a defect reads everything rendered', () => {
  const { checkText } = require('../dist/qa')
  const voice = 'Use neutral or second-person prose'
  const banned = 'Avoid: leverag(?:e|es|ed|ing)'
  const cell = (body: string) => '<table><tr><td>' + body + '</td></tr></table>'
  const row = (body: string) => '| Field | Note |\n| --- | --- |\n| id | ' + body + ' |'

  Assert.ok(checkText('<p>We built this for you.</p>', 'html').includes(voice))
  Assert.ok(checkText('We built this for you.', 'md').includes(voice))
  Assert.ok(!checkText(cell('returned for us'), 'html').includes(voice))
  Assert.ok(!checkText(row('returned for us'), 'md').includes(voice))

  // The banned vocabulary is house style too: it says how THIS project
  // writes. In a table cell the words are a vendor's, and the SDK author
  // cannot edit the specification they came from.
  Assert.ok(checkText('<p>Leverage the API.</p>', 'html').includes(banned))
  Assert.ok(checkText('Leverage the API.', 'md').includes(banned))
  Assert.ok(!checkText(cell('Leverage the API.'), 'html').includes(banned))
  Assert.ok(!checkText(row('Leverage the API.'), 'md').includes(banned))

  // Tone is house style: a vendor's exclamation mark is theirs to keep.
  const exclaim = 'Use statements without exclamation marks'
  Assert.ok(checkText('<p>Fast! Really fast!</p>', 'html').includes(exclaim))
  Assert.ok(!checkText(cell('Fast! Really fast!'), 'html').includes(exclaim))
  const emoji = 'Do not use emoji in documentation'
  Assert.ok(checkText('<p>Done ✨</p>', 'html').includes(emoji))
  Assert.ok(!checkText(cell('Deletes every result. ⚠️'), 'html').includes(emoji))

  // A defect is a defect wherever it appears, cells included.
  Assert.ok(checkText(cell('the the repeated word'), 'html').length > 0)
  // Words either side of code are not repeated: "ignores the `reference_id` the SDK sends".
  Assert.ok(!checkText('<p>ignores the <code>reference_id</code> the SDK sends</p>', 'html').includes('Remove the repeated word'))
  Assert.ok(!checkText('ignores the `reference_id` the SDK sends', 'md').includes('Remove the repeated word'))
  Assert.ok(checkText(cell('an em — dash'), 'html').length > 0)

  Assert.ok(!checkText('<p>See https://docs.microsoft.com/en-us/dotnet/standard</p>', 'html').includes(voice))
  // A route path is not a pronoun.
  Assert.ok(!checkText('<h3><code>GET</code> /me</h3><p>Read /users/me/our or /us.</p>', 'html').includes(voice))
  Assert.ok(checkText('<p>Read it for me.</p>', 'html').includes(voice))
}, )

test('a qualified name in vendor prose renders as code, so it is not linted as two sentences', () => {
  const { cell, quoteInline, unmark } = require('../dist/content')

  Assert.equal(cell('See NoFrixion.MoneyMoov.Models.Payout.Amount.'), 'See `NoFrixion.MoneyMoov.Models.Payout.Amount`.')
  Assert.match(unmark(quoteInline('In Models.Payout.Currency, as recorded')).markdown, /In `Models\.Payout\.Currency`, as recorded/)
  Assert.equal(cell('Sorted, e.g. by date. Then paged.'), 'Sorted, for example by date. Then paged.')
  Assert.equal(cell('Version 1.2.3 of the spec.'), 'Version 1.2.3 of the spec.')
  Assert.equal(cell('Read https://docs.example.com/a.b.c now'), 'Read https://docs.example.com/a.b.c now')
}, )

test('a relative link in vendor text keeps its label, since it points into the vendor site', () => {
  const { cell, quote, quoteInline, unmark } = require('../dist/content')

  Assert.equal(cell('[Where to find my workspace ID?](../how-to#how-to-find-my-workspaceid)'), 'Where to find my workspace ID?')
  Assert.equal(unmark(quoteInline('See [the guide](guide.md) and [#top](#top)')).markdown, 'See the guide and #top')
  Assert.equal(unmark(quote('See [the guide](additional/guide.md).')).markdown, 'See [the guide](additional/guide.md).')
  Assert.equal(cell('[Docs](https://docs.example.com/a) and [mail](mailto:a@b.c)'), '[Docs](https://docs.example.com/a) and [mail](mailto:a@b.c)')
}, )

test('Vale reads everything for defects and only docgen text for house style', () => {
  const Fs = require('node:fs'), Path = require('node:path')
  const { VALE_ALL, VALE_OWN } = require('../dist/qa')
  const ini = Fs.readFileSync(Path.join(__dirname, '../qa/vale.ini'), 'utf8').replace(/\r\n/g, '\n')
  const section = (glob: string) => ini.split('\n[' + glob + ']\n')[1].split('\n[')[0]

  Assert.match(section('*' + VALE_ALL), /^BasedOnStyles = Vale$/m)
  Assert.match(section('*' + VALE_ALL), /^Vale\.Spelling = error$/m)
  Assert.match(section('*' + VALE_OWN), /^BasedOnStyles = Vale, Google, Docgen$/m)
  Assert.doesNotMatch(ini, /^\[\*\.txt\]$/m)
}, )

test('upstream spec prose is normalised before it reaches the gate', () => {
  const { prose } = require('../dist/content')

  Assert.match(prose('Its 1 based. i.e firstpage is 1'), /that is firstpage/)
  Assert.match(prose('e.g a value'), /for example a value/)
  Assert.match(prose('i.e., the thing'), /that is, the thing/)

  // A DOUBLED WORD, from the same spec: "get the the FX held rates for".
  Assert.equal(prose('get the the FX held rates for'), 'get the FX held rates for')

  // But only where repetition is never correct. English has genuine doublings,
  // and tidying a typo must not rewrite meaning.
  Assert.equal(prose('he had had enough'), 'he had had enough')
  Assert.equal(prose('that that is fine'), 'that that is fine')
}, )

test('an identifier in a vendor description is rendered as code, not prose', () => {
  const { cell, prose } = require('../dist/content')
  const { proseText } = require('../dist/qa')

  // Both shapes come from real specifications, and both are what made the
  // gate report a spelling mistake and a missing space against text nobody
  // in this project wrote.
  Assert.equal(cell('Supports none, legitimate_interest, or explicit_consent.'),
    'Supports none, `legitimate_interest`, or `explicit_consent`.')
  Assert.equal(cell('visible under {{ contact.NAME }}. Note this.'),
    'visible under `{{ contact.NAME }}`. Note this.')

  // The extraction the gate reads ignores code, which is the whole mechanism.
  const table = (body: string) => '| Field | Note |\n| --- | --- |\n| id | ' + body + ' |\n'
  Assert.doesNotMatch(proseText(table(cell('a legitimate_interest value')), 'md'), /legitimate_interest/)
  Assert.match(proseText(table(cell('a legitimate_interest value')), 'md'), /value/)

  // A code span that fuses to the words either side of it is unreadable, and
  // prose() trims, so every fragment boundary has to put the space back.
  Assert.equal(cell('a default_group name'), 'a `default_group` name')
  Assert.equal(cell('default_group'), '`default_group`')
  Assert.equal(cell(''), '')
  Assert.equal(cell(null), '')

  // Ordinary prose is untouched, and a pipe is still escaped.
  Assert.equal(cell('A plain sentence.'), 'A plain sentence.')
  Assert.equal(cell('one | two and a_b_c'), 'one \\| two and `a_b_c`')

  // prose() itself must NOT do this: it feeds the deck, where Slidev
  // interpolates `{{ }}` inside a code span as readily as outside one.
  Assert.doesNotMatch(prose('under {{ contact.NAME }}'), /`/)
}, )

test('the first-person rule reads the pronoun, not the country or a hyphenated code', () => {
  const voice = 'Use neutral or second-person prose'
  for (const text of ['Amounts are in US dollars.', 'Deploy to us-east-1 or me-central-1.', 'Send en-us as the locale.']) {
    Assert.ok(!checkText(text).includes(voice), text)
  }
  for (const text of ['Contact us for access.', 'We send the request.', 'Our API returns records.', 'Tell me more.']) {
    Assert.ok(checkText(text).includes(voice), text)
  }
})

test('an entity named Me is an identifier, not the first person, on every page', async () => {
  const voice = 'Use neutral or second-person prose'
  const { runQA } = require('../dist/docgen')
  const m: any = model()
  m.main.kit.entity.me = { name: 'me', active: true,
    fields: { id: { n: 'id', h: 'Id', t: 'string', r: true } },
    op: { load: { name: 'load', points: [{ m: 'GET', o: '/me', s: [{ lit: 'me' }] }] } } }
  definitions.get(m).paths['/me'] = { get: { responses: { '200': { description: 'Who is signed in',
    content: { 'application/json': { schema: { type: 'object' } } } } } } }
  const f = fixture(m)
  try {
    await generate({ folder: f.root, model: m })
    Assert.deepEqual(JSON.parse(f.read('.sdk/doc/qa-manifest.json')).identifiers, ['Me', 'Pet'])
    Assert.match(f.read('SUMMARY.md'), /^### .*\bMe\b/m)
    Assert.match(f.read('docs/api/me.html'), /\bMe\b/)
    Assert.deepEqual(runQA('.sdk/doc/qa-manifest.json', f.root, false).errors.filter((e: string) => e.includes(voice)), [])
  } finally { f.clean() }

  // Only the name is left out: the pronoun in prose is still caught.
  Assert.ok(checkText('Tell me more about Me.', 'md', undefined, [], ['Me']).includes(voice))
  Assert.ok(!checkText('### Me\n\nThe calling token.', 'md', undefined, [], ['Me']).includes(voice))
  Assert.ok(checkText('### Me\n\nThe calling token.', 'md').includes(voice))
})

test('an identifier that starts or ends with an underscore is code; emphasis, code and links are kept', () => {
  const { cell } = require('../dist/content')
  Assert.equal(cell('Prefixed drv_ or drvrun_, keyed by _id.'), 'Prefixed `drv_` or `drvrun_`, keyed by `_id`.')
  Assert.equal(cell('An _important_ note.'), 'An _important_ note.')
  Assert.equal(cell('Use `asset_id` as the key.'), 'Use `asset_id` as the key.')
  Assert.equal(cell('See https://example.test/rate_limits for limits.'), 'See https://example.test/rate_limits for limits.')
  Assert.equal(cell('Read asset_id<br>next'), 'Read `asset_id` next')
  Assert.equal(cell('See [limits](https://example.test/rate_limits) or [details](https://example.test/#rate_limits).'), 'See [limits](https://example.test/rate_limits) or [details](https://example.test/#rate_limits).')
  Assert.equal(cell('Read [rate_limits](https://example.test/rate_limits.md).'), 'Read [`rate_limits`](https://example.test/rate_limits.md).')
  const { quoteInline, unmark } = require('../dist/content')
  Assert.equal(unmark(quoteInline('See [details](https://example.test/#rate_limits).')).markdown, 'See [details](https://example.test/#rate_limits).')
})

test('identifiers in vendor prose outside tables are code, and slots stay out of code', async () => {
  const { quote, quoteInline } = require('../dist/content')
  Assert.doesNotMatch(quote('under {{ contact.NAME }}'), /`/)
  Assert.doesNotMatch(quoteInline('under {{ contact.NAME }}'), /`/)

  const m: any = model()
  m.main.kit.info.description = 'Records carry an asset_id, keyed by _id.'
  m.main.kit.entity.pet.desc = 'A pet, found by its pet_id.'
  m.main.kit.entity.pet.fields.id.sh = 'Prefixed with drv_.'
  const f = fixture(m)
  try {
    await generate({ folder: f.root, model: m })
    const summary = f.read('SUMMARY.md')
    Assert.match(summary, /an `asset_id`, keyed by `_id`\./)
    Assert.match(summary, /found by its `pet_id`\./)
    Assert.match(summary, /Prefixed with `drv_`\./)
    for (const [file, format] of [['SUMMARY.md', 'md'], ['docs/index.html', 'html'], ['docs/api/pet.html', 'html']]) {
      Assert.doesNotMatch(proseText(f.read(file), format), /asset_id|\b_id|pet_id|drv_/, file)
    }
  } finally { f.clean() }
})

test('house style skips vendor text wherever it is rendered, and still reads the project', async () => {
  const { authored } = require('../dist/qa')
  const page = 'Docgen wrote this.\n\n- `url`: The url to which we should POST reports.\n'
  const quoted = ['The url to which we should POST reports.']
  Assert.match(authored(page, 'md', quoted), /Docgen wrote this/)
  Assert.doesNotMatch(authored(page, 'md', quoted), /POST reports/)

  // A vendor description with a table in it: the page drops the cells, so the
  // quote is matched block by block and the prose after the table still goes.
  const vendor = 'Rate limits apply.\n\n| Header | Meaning |\n| --- | --- |\n| X-Limit | The quota that binds |\n\nClients must be robust to that. We throttle.'
  const html = '<h1>Overview</h1><blockquote><p>Rate limits apply.</p><table><tr><th>Header</th><th>Meaning</th></tr><tr><td>X-Limit</td><td>The quota that binds</td></tr></table><p>Clients must be robust to that. We throttle.</p></blockquote><p>Docgen wrote this.</p>'
  Assert.match(authored(html, 'html', [vendor]), /Docgen wrote this/)
  Assert.doesNotMatch(authored(html, 'html', [vendor]), /robust|throttle|Rate limits/)
  Assert.match(authored(page, 'md'), /POST reports/)

  const { runQA } = require('../dist/docgen')
  const voice = (root: string) => runQA('.sdk/doc/qa-manifest.json', root, false).errors
    .filter((e: string) => e.includes('Use neutral or second-person prose'))
  const m: any = model()
  m.main.kit.info.description = 'Our API is designed for pets. Refer to our documentation.'
  m.main.kit.info.servers[0].description = 'Our production server'
  m.main.kit.entity.pet.fields.id.sh = 'The url to which we should POST delivery reports.'
  definitions.get(m).paths['/pets/{id}'].get.responses['200'].description = 'The pet we found'
  const f = fixture(m)
  try {
    await generate({ folder: f.root, model: m })
    Assert.deepEqual(voice(f.root), [])
    m.main.kit.doc.brand = { notice: 'We are not affiliated with the API provider.' }
    await generate({ folder: f.root, model: m })
    Assert.ok(voice(f.root).some((e: string) => e.startsWith('SUMMARY.md')))
  } finally { f.clean() }
})

test('a vendor description written in blocks keeps them, as a quotation', async () => {
  const m: any = model()
  m.main.kit.info.description = 'Send SMS messages.\n\n### Authorization\nAuthorization at SMSAPI uses OAuth 2 tokens.\n\n' +
    '### URL addresses\nAPI URL addresses:\n* `https://api.smsapi.com/` - for secure connections\n* `http://api.smsapi.com/` - for plain connections\n'
  m.main.kit.entity.pet.desc = 'A pet record.\n  It wraps onto a second line.'
  const f = fixture(m)
  try {
    await generate({ folder: f.root, model: m })
    const summary = f.read('SUMMARY.md')
    Assert.match(summary, /^> ### Authorization\n> Authorization at SMSAPI uses OAuth 2 tokens\.$/m)
    Assert.match(summary, /^> \* `https:\/\/api\.smsapi\.com\/` - for secure connections$/m)
    Assert.match(summary, /^A pet record\. It wraps onto a second line\.$/m)
    const index = f.read('docs/index.html')
    Assert.match(index, /<blockquote>[\s\S]*<h3[^>]*>Authorization<\/h3>[\s\S]*<li><code>https:\/\/api\.smsapi\.com\/<\/code> - for secure connections<\/li>[\s\S]*<\/blockquote>/)
    for (const [text, format] of [[summary, 'md'], [index, 'html']]) {
      Assert.ok(!checkText(text, format).includes('Remove the repeated word'), format)
    }
  } finally { f.clean() }
})

test('the project README wording in main.kit.text words over the spec info', async () => {
  const m: any = model()
  m.main.kit.info.entity_desc = { pet: 'Spec wording for a pet.' }
  m.main.kit.info.description = 'Spec description of the pet service.'
  m.main.kit.text = { title: 'Quokkadex', summary: 'Catalogues zanzibarian pets.', tagline: '',
    entity_desc: { pet: 'A marsupialish pet record.' } }
  const f = fixture(m)
  try {
    await generate({ folder: f.root, model: m })
    const summary = f.read('SUMMARY.md')
    Assert.match(summary, /^# Quokkadex$/m)
    Assert.match(summary, /Catalogues zanzibarian pets\./)
    Assert.match(summary, /A marsupialish pet record\./)
    Assert.match(f.read('docs/api/index.html'), /Catalogues zanzibarian pets\./)
    const entity = f.read('docs/api/pet.html')
    Assert.match(entity, /A marsupialish pet record\./)
    Assert.match(f.read('docs/index.html'), /Catalogues zanzibarian pets\./)
    for (const page of [summary, f.read('docs/index.html'), f.read('docs/api/index.html'), entity]) {
      Assert.doesNotMatch(page, /Store and retrieve pet records|Spec wording for a pet|Spec description of the pet service/)
    }
    const vocabulary = f.read('.sdk/doc/qa/styles/config/vocabularies/Docgen/accept.txt').split('\n')
    const accepts = (word: string) => vocabulary.some(line => line && new RegExp('^' + line + '$').test(word))
    for (const word of ['Quokkadex', 'zanzibarian', 'marsupialish']) Assert.ok(accepts(word), 'not accepted: ' + word)
  } finally { f.clean() }
})

test('model prose cannot execute HTML or Vue expressions',async()=>{
  const m:any=model();m.main.kit.info.summary='<script>alert(1)</script> {{ execute() }}'
  m.main.kit.doc.edition.presentation={kind:'presentation',active:true,output:{path:'presentation'}}
  const f=fixture(m)
  try{await generate({folder:f.root,model:m});Assert.doesNotMatch(f.read('docs/index.html'),/<script>alert/);Assert.doesNotMatch(f.read('presentation/slides.md'),/\{\{ execute/)}finally{f.clean()}
})
test('text QA gates Markdown, rendered HTML, and Slidev prose but excludes code',()=>{
  Assert.ok(checkText('A seamless\nintegration.').length)
  Assert.ok(checkText('<main>A seamless integration.</main>','html').length)
  Assert.ok(checkText('---\ntheme: none\n---\n# A seamless integration').length)
  Assert.equal(checkText('Use `seamless` as an identifier.\n```ts\nconst seamless = true\n```').length,0)
  Assert.equal(checkText('<main>Use the identifier.<pre>seamless</pre></main>','html').length,0)
  Assert.ok(checkText('We make requests.').length)
  Assert.ok(checkText('One — two.').length)
  Assert.equal(proseText('<p>A &amp; B</p>','html'),'A & B')
})
test('model schema compiles with all three editions and shared style overrides',()=>{
  const {Aontu}=require('aontu')
  const source=Fs.readFileSync(Path.join(PACKAGE,'model/docgen.aontu'),'utf8')+'\nmain: kit: doc: style: color: primary: "#123456"\nmain: kit: doc: edition: summary: {kind: "summary", active:true, output:path:"SUMMARY.md"}'
  const all=source+'\nmain: kit: doc: edition: {presentation: {kind: \"presentation\", output:path:\"presentation\"}, \"github-pages\": {kind:\"github-pages\", output:path:\"docs\"}}'
  const out=new Aontu().generate(all,{path:Path.join(PACKAGE,'model/docgen.aontu')})
  Assert.equal(out.main.kit.doc.edition.summary.output.path,'SUMMARY.md');Assert.equal(out.main.kit.doc.style.color.primary,'#123456')
  Assert.equal(Object.keys(out.main.kit.doc.edition).length,3)
  Assert.throws(()=>new Aontu().generate(all+'\nmain: kit: doc: edition: invalid: {kind: \"summary\", active: \"wrong type\", output:path:\"invalid.md\"}',{path:Path.join(PACKAGE,'model/docgen.aontu')}))
})
test('package manifest and shipped edition trees agree',()=>{
  const manifest=require('../project/sdkgen-package.json')
  Assert.deepEqual(manifest.provides.edition,['summary','github-pages','presentation'])
  for(const name of manifest.provides.edition)Assert.ok(Fs.existsSync(Path.join(PACKAGE,'project/.sdk/src/cmp/edition',name,'Main_'+name+'.ts')))
  const packed=spawnSync('npm',['pack','--dry-run','--json','--ignore-scripts'],{cwd:PACKAGE,shell:process.platform==='win32',encoding:'utf8',env:{...process.env,npm_config_cache:Path.join(Os.tmpdir(),'docgen-npm-cache')}})
  Assert.equal(packed.status,0,packed.stderr)
  const json=JSON.parse(packed.stdout),entry=Array.isArray(json)?json[0]:Object.values<any>(json)[0]
  const paths=entry.files.map((f:any)=>f.path)
  Assert.ok(!paths.some((path:string)=>path.startsWith('.sdk/') || path === 'sdkgen-package.json'))
  Assert.equal(manifest.version,require('../package.json').version)
  for(const path of ['qa/vale.ini','qa/styles/config/vocabularies/Docgen/reject.txt','model/docgen.aontu','bin/voxgig-docgen','README.md','LICENSE','project/sdkgen-package.json','project/.sdk/tm/edition/github-pages/page.html','assets/nunito.woff2','assets/nunito.woff2.license.txt','admin/setup-github-pages.sh','dist/admin/github-pages.js'])Assert.ok(paths.includes(path),path)
})

test('project bootstrap installs defaults once and preserves customised templates', () => {
  const root = Fs.mkdtempSync(Path.join(Os.tmpdir(), 'docgen-bootstrap-'))
  try {
    Fs.mkdirSync(Path.join(root,'.sdk/model'),{recursive:true})
    Fs.writeFileSync(Path.join(root,'.sdk/model/sdk.aontu'),'main: kit: {}\n')
    prepareProject(root)
    const file = Path.join(root,'.sdk/tm/edition/github-pages/page.html')
    Assert.ok(Fs.existsSync(file))
    Assert.ok(!Fs.existsSync(Path.join(root,'.sdk/model/edition/presentation.aontu')))
    Fs.writeFileSync(file,'custom page')
    prepareProject(root)
    Assert.equal(Fs.readFileSync(file,'utf8'),'custom page')
    Assert.equal(Fs.readFileSync(Path.join(root,'.sdk/model/sdk.aontu'),'utf8').split('edition-index.aontu').length,2)

    // A LATER DOCGEN THAT ADDS A TEMPLATE FILE STILL REACHES THIS PROJECT.
    // Deleting one stands in for a file the package has and the project has
    // not: the next prepareProject restores it, WITHOUT reverting the
    // customised template beside it, and without introducing an edition the
    // project never asked for.
    const added = Path.join(root,'.sdk/tm/edition/github-pages/search.js')
    Assert.ok(Fs.existsSync(added))
    Fs.rmSync(added)
    prepareProject(root)
    Assert.ok(Fs.existsSync(added))
    Assert.equal(Fs.readFileSync(file,'utf8'),'custom page')
    Assert.ok(!Fs.existsSync(Path.join(root,'.sdk/tm/edition/presentation')))
  } finally { Fs.rmSync(root,{recursive:true,force:true}) }
})
const RETIRED_SETUP = Fs.readFileSync(Path.join(PACKAGE, 'test/fixture/sdk-setup-0.30.json'), 'utf8')
test('an unedited setup template from before 0.31 is replaced, and an edited one kept', () => {
  const root = Fs.mkdtempSync(Path.join(Os.tmpdir(), 'docgen-setup-'))
  try {
    Fs.mkdirSync(Path.join(root,'.sdk/model'),{recursive:true})
    Fs.writeFileSync(Path.join(root,'.sdk/model/sdk.aontu'),'main: kit: {}\n')
    prepareProject(root)
    const file = Path.join(root,'.sdk/tm/edition/github-pages/sdk-setup.json')
    const shipped = Fs.readFileSync(Path.join(PACKAGE,'project/.sdk/tm/edition/github-pages/sdk-setup.json'),'utf8')
    Fs.writeFileSync(file, RETIRED_SETUP)
    prepareProject(root)
    Assert.equal(Fs.readFileSync(file,'utf8'), shipped)
    Fs.writeFileSync(file, RETIRED_SETUP.replace(/\r?\n/g, '\r\n'))
    prepareProject(root)
    Assert.equal(Fs.readFileSync(file,'utf8'), shipped)
    const edited = RETIRED_SETUP.replace('process.env', 'process.env ')
    Fs.writeFileSync(file, edited)
    prepareProject(root)
    Assert.equal(Fs.readFileSync(file,'utf8'), edited)
  } finally { Fs.rmSync(root,{recursive:true,force:true}) }
})
test('a page generated from an unedited 0.30 setup template follows the credential, not the old fragment', async () => {
  const m = model()
  delete (m.main.kit.info as any).security
  // As apidef marks a definition that declares no security.
  ;(m.main.kit.info as any).auth = false
  const f = fixture(m)
  try {
    f.write('.sdk/tm/edition/github-pages/sdk-setup.json', RETIRED_SETUP)
    await generate({ folder: f.root, model: m })
    const page = f.read('docs/sdks/ts.html')
    Assert.match(page, /new PetstoreSDK\(\)/)
    Assert.doesNotMatch(page, /apikey|PETSTORE_APIKEY/)
    Assert.match(page, /This API takes no credential/)
  } finally { f.clean() }
})
test('an SDK page carries the agent prompt and every code block a copy button, even in a project installed before either', async () => {
  const m = model()
  const f = fixture(m)
  try {
    for (const file of ['sdk-prompt.md', 'copy.js']) Fs.rmSync(Path.join(f.root, '.sdk/tm/edition/github-pages', file))
    await generate({ folder: f.root, model: m })
    const page = f.read('docs/sdks/ts.html')
    Assert.match(page, /<h2 id="set-up-with-a-coding-agent">Set up with a coding agent<\/h2>/)
    Assert.match(page, /Add the Pet API SDK for TypeScript to this project/)
    Assert.match(page, /PETSTORE_APIKEY/)
    Assert.doesNotMatch(f.read('docs/tools/go-mcp.html'), /coding agent/)
    Assert.match(f.read('docs/assets/search.js'), /className='copy'/)
    Assert.match(page, /assets\/search\.js/)
  } finally { f.clean() }
})
test('the entry gains the .aontu edition index once, whatever the .aon one says', () => {
  for (const [entry, before] of [
    ['sdk.aon', 'main: kit: {}\n@"edition/edition-index.aon"\n'],
    ['sdk.aontu', 'main: kit: {}\n@"edition/edition-index.aontu"\n'],
  ]) {
    const root = Fs.mkdtempSync(Path.join(Os.tmpdir(), 'docgen-entry-'))
    try {
      Fs.mkdirSync(Path.join(root,'.sdk/model/edition'),{recursive:true})
      Fs.writeFileSync(Path.join(root,'.sdk/model',entry),before)
      Fs.writeFileSync(Path.join(root,'.sdk/model/edition/edition-index.aon'),'# Populated by docgen.\n')
      prepareProject(root)
      const after = Fs.readFileSync(Path.join(root,'.sdk/model',entry),'utf8')
      Assert.equal(after.split('edition-index.aontu').length,2,entry)
      Assert.ok(!after.includes('edition-index.aon"'),entry)
      Assert.match(after,/^@"edition\/edition-index\.aontu"$/m,entry)
      Assert.match(Fs.readFileSync(Path.join(root,'.sdk/model/edition/edition-index.aontu'),'utf8'),/^@"\.\/summary\.aontu"$/m,entry)
    } finally { Fs.rmSync(root,{recursive:true,force:true}) }
  }
})
test('a bootstrapped project has its legacy index include repaired, and nothing added', () => {
  const setup = (entry: string, index: boolean) => {
    const root = Fs.mkdtempSync(Path.join(Os.tmpdir(), 'docgen-repair-'))
    Fs.mkdirSync(Path.join(root,'.sdk/model/edition'),{recursive:true})
    Fs.mkdirSync(Path.join(root,'.sdk/doc'),{recursive:true})
    Fs.writeFileSync(Path.join(root,'.sdk/doc/setup.json'),'{"version":1}\n')
    Fs.writeFileSync(Path.join(root,'.sdk/model/sdk.aontu'),entry)
    if (index) Fs.writeFileSync(Path.join(root,'.sdk/model/edition/edition-index.aontu'),'@"./summary.aontu"\n')
    return root
  }
  const cases: [string, boolean, string][] = [
    ['x: 1\n@"edition/edition-index.aon"\n', true, 'x: 1\n@"edition/edition-index.aontu"\n'],
    ['@"./edition/edition-index.aontu"\n@"edition/edition-index.aon"\n', true, '@"./edition/edition-index.aontu"\n'],
    ['x: 1\n@"edition/edition-index.aon"\n', false, 'x: 1\n@"edition/edition-index.aon"\n'],
    ['x: 1\n', true, 'x: 1\n'],
  ]
  for (const [before, index, expected] of cases) {
    const root = setup(before, index)
    try {
      prepareProject(root)
      Assert.equal(Fs.readFileSync(Path.join(root,'.sdk/model/sdk.aontu'),'utf8'), expected, JSON.stringify(before))
    } finally { Fs.rmSync(root,{recursive:true,force:true}) }
  }
})
test('an untouched Pages edition file from before the default changed takes the current default', () => {
  // Byte for byte what docgen installed from the .aontu rename until the Pages default changed.
  const installed = '@"@voxgig/docgen/model/docgen.aontu"\n' +
    "main: kit: doc: edition: 'github-pages': {\n" +
    "  kind: 'github-pages'\n" +
    '  active: *true | boolean\n' +
    "  base: 'node_modules/@voxgig/docgen/project/.sdk'\n" +
    "  package: '@voxgig/docgen'\n" +
    "  output: path: *'docs' | string\n" +
    '}\n'
  const current = scaffoldDefaults()['model/edition/github-pages.aontu']
  const edited = installed.replace("*'docs'", "*'site'")
  const run = (text: string, bootstrapped: boolean, published = false) => {
    const root = Fs.mkdtempSync(Path.join(Os.tmpdir(), 'docgen-retired-'))
    try {
      const write = (p: string, s: string) => { Fs.mkdirSync(Path.dirname(Path.join(root, p)), { recursive: true }); Fs.writeFileSync(Path.join(root, p), s) }
      write('.sdk/model/sdk.aontu', 'main: kit: {}\n@"./edition/edition-index.aontu"\n')
      write('.sdk/model/edition/edition-index.aontu', '@"./summary.aontu"\n@"./github-pages.aontu"\n')
      write('.sdk/model/edition/github-pages.aontu', text)
      if (bootstrapped) write('.sdk/doc/setup.json', '{"version":1}\n')
      if (published) write('.sdk/model/sdk.json', JSON.stringify({ main: { kit: { doc: { edition: { 'github-pages': { published: true } } } } } }))
      prepareProject(root)
      return Fs.readFileSync(Path.join(root, '.sdk/model/edition/github-pages.aontu'), 'utf8')
    } finally { Fs.rmSync(root, { recursive: true, force: true }) }
  }
  Assert.match(current, /active: \*false/)
  Assert.equal(run(installed, true), current)
  Assert.equal(run(installed, false), current)
  Assert.equal(run(current, true), current)
  Assert.equal(run(edited, true), edited)
  // A project that recorded its site as served relies on the edition being on.
  Assert.equal(run(installed, true, true), installed)
})
test('local branding assets retain their bytes in the website and presentation', async () => {
  const m:any = model()
  m.main.kit.doc.style={logo:'logo.png',fontFile:'brand.woff2'}
  m.main.kit.doc.edition.presentation={kind:'presentation',active:true,output:{path:'presentation'}}
  const f=fixture(m), bytes=Buffer.from([0,1,127,128,255])
  try {
    Fs.mkdirSync(Path.join(f.root,'.sdk/doc/assets'),{recursive:true})
    for(const file of ['logo.png','brand.woff2'])Fs.writeFileSync(Path.join(f.root,'.sdk/doc/assets',file),bytes)
    await generate({folder:f.root,model:m})
    Assert.deepEqual(Fs.readFileSync(Path.join(f.root,'docs/assets/logo.png')),bytes)
    Assert.deepEqual(Fs.readFileSync(Path.join(f.root,'presentation/assets/font.woff2')),bytes)
    Assert.match(f.read('presentation/global-top.vue'),/logo.png/)
    Assert.match(f.read('docs/assets/style.css'),/DocgenLocal/)
  } finally {f.clean()}
})

test('SDK defaults and MCP capability limits reflect the model', async () => {
  const m:any=model();delete m.main.kit.doc.target['go-mcp'].tool
  const f=fixture(m)
  try {
    await generate({folder:f.root,model:m})
    Assert.match(f.read('docs/sdks/ts.html'),/https:\/\/api.example.test/)
    Assert.match(f.read('docs/sdks/ts.html'),/Bearer/)
    const mcp=f.read('docs/tools/go-mcp.html')
    Assert.match(mcp,/no active entity supports <code>list<\/code>/)
    Assert.match(mcp,/Supported entities: <code>pet<\/code>/)
    Assert.doesNotMatch(mcp,/&quot;enum&quot;: \[\]/)
    Assert.match(mcp,/<details open><summary>Tools<\/summary>/)
    Assert.equal(checkText(f.read('docs/index.html'),'html').length,0)
  } finally { f.clean() }
})

test('Pages staging excludes project-owned notes and stale output', async () => {
  const {stageSite}=require('../dist/docgen')
  const f=fixture();let artifact=''
  try {
    await generate({folder:f.root,model:f.m})
    f.write('.sdk/model/sdk.json',JSON.stringify(f.m))
    f.write('docs/reviews/private-note.md','Internal review')
    f.write('docs/old.html','Retired page')
    artifact=stageSite(f.root,'github-pages')
    Assert.ok(Fs.existsSync(Path.join(artifact,'index.html')))
    Assert.ok(Fs.existsSync(Path.join(artifact,'.nojekyll')))
    Assert.ok(!Fs.existsSync(Path.join(artifact,'reviews')))
    Assert.ok(!Fs.existsSync(Path.join(artifact,'old.html')))
    Assert.match(f.read('.github/workflows/docgen.yml'),/steps.site.outputs.path/)
    Fs.unlinkSync(Path.join(f.root,'docs/api/pet.html'))
    Assert.throws(()=>stageSite(f.root,'github-pages'))
  } finally { f.clean();if(artifact)Fs.rmSync(artifact,{recursive:true,force:true}) }
})

test('summary orients readers and links from a nested output location', async () => {
  const m:any=model()
  m.main.kit.info.description='Store pet records and retrieve the current catalogue.'
  m.main.kit.entity.pet.op.list={name:'list',points:[{m:'GET',o:'/pets',s:[{lit:'pets'}]}]}
  definitions.get(m).paths['/pets']={get:{security:[],responses:{200:{description:'Pet records'}}}}
  m.main.kit.doc.edition.summary.output.path='overview/SUMMARY.md'
  const f=fixture(m)
  try {
    await generate({folder:f.root,model:m})
    const text=f.read('overview/SUMMARY.md')
    Assert.match(text,/Store pet records and retrieve the current catalogue/)
    Assert.match(text,/curl --fail-with-body --silent --show-error 'https:\/\/api.example.test\/pets'/)
    Assert.match(text,/\.\.\/docs\/api\/pet.html/)
    Assert.match(text,/Choose an SDK/)
    Assert.match(text,/Operational features/)
    Assert.doesNotMatch(text,/curl[^\n]*\{id\}/)
  } finally {f.clean()}
})

test('summary does not invent anonymous examples or reference an inactive site', async () => {
  const m:any=model();m.main.kit.doc.edition['github-pages'].active=false
  const f=fixture(m)
  try {
    await generate({folder:f.root,model:m})
    Assert.doesNotMatch(f.read('SUMMARY.md'),/curl --|\]\(docs\//)
  } finally {f.clean()}
})

test('the API reference is structured by entity, route and status',async()=>{
  const m:any=model()
  m.main.kit.entity.pet.fields.Card_CardHolder={n:'Card_CardHolder',h:'Card Card Holder',t:'`$STRING`',r:false}
  definitions.get(m).paths['/pets/{id}'].get={
    operationId:'loadPet',
    parameters:[{name:'id',in:'path',required:true,schema:{type:'integer'},description:'Pet identifier.'}],
    security:[{bearerAuth:[]}],
    securitySchemes:{bearerAuth:{type:'http',scheme:'bearer'}},
    requestBody:{content:{'application/json':{schema:{type:'object',required:['tag'],
      properties:{tag:{type:'string',description:'Short label.'}}}}}},
    responses:{'200':{description:'Pet record',content:{'application/json':{schema:{
      type:'object',required:['data'],properties:{
        data:{type:'object',required:['name'],properties:{
          name:{type:'string',description:'Display name.'},
          tags:{type:'array',items:{type:'string'}}}},
        ok:{type:'boolean'}}}}}},
      '404':{description:'No such pet'}}}
  definitions.get(m).components={securitySchemes:{bearerAuth:{type:'http',scheme:'bearer'}}}
  const f=fixture(m)
  try {
    await generate({folder:f.root,model:m})
    const page=f.read('docs/api/pet.html')

    // An index of every route, each link resolving to a heading on the page.
    Assert.match(page,/Operations/)
    Assert.match(page,/href="#get-petsid"/)
    Assert.match(page,/<h3 id="get-petsid" class="operation" data-method="get">/)
    // The index reports what the route returns, from the 2xx description.
    Assert.match(page,/Pet record/)

    // Responses are classed by status family so each is recognisable.
    Assert.match(page,/<h5 id="200-pet-record" class="status" data-status="2xx">/)
    Assert.match(page,/data-status="4xx"/)

    // Authentication in words, not the raw `security` array.
    Assert.match(page,/Authentication: bearer token/)
    Assert.match(page,/loadPet/)

    // Parameters, with where each one goes.
    Assert.match(page,/Parameters/)
    Assert.match(page,/<td>Pet identifier\.<\/td>/)
    Assert.doesNotMatch(page,/\| Parameter \| In/)
    // A generated label does not repeat the word its prefix shares with the name.
    Assert.match(page,/<td>Card Holder<\/td>/)

    // Schemas render as property tables: nested objects flatten to dotted
    // paths, arrays name their element type, and `required` is a column.
    Assert.match(page,/data\.name/)
    Assert.match(page,/array of string/)
    Assert.match(page,/Display name/)
    // ... and the JSON Schema dump they replace is gone.
    Assert.doesNotMatch(page,/&quot;properties&quot;/)

    // The sidebar reaches individual routes, but only for the page being
    // read: every entity page would otherwise list every other page's.
    Assert.match(page,/class="nav-section" href="#get-petsid"/)
    Assert.doesNotMatch(f.read('docs/index.html'),/class="nav-section"/)

    // Operation ids appear in generated prose (specs cross-reference them),
    // so the generated spelling vocabulary has to carry them.
    Assert.match(f.read('.sdk/doc/qa/styles/config/vocabularies/Docgen/accept.txt'),/\[Ll\]\[Oo\]\[Aa\]\[Dd\]\[Pp\]\[Ee\]\[Tt\]/)
  } finally {f.clean()}
})

test('an entity page shows a call example per SDK target, phrased for its language',async()=>{
  const m:any=model()
  m.main.kit.target.go={name:'go',title:'Go',active:true,ext:'go',module:{name:'petstore'}}
  m.main.kit.target.java={name:'java',title:'Java',active:true,ext:'java',module:{name:'petstore'}}
  m.main.kit.entity.pet.op.list={name:'list',points:[{m:'GET',o:'/pets',s:[{lit:'pets'}]}]}
  ;(m.main.kit.entity.pet.op.load.points[0] as any).g={params:[{k:'param',n:'id',r:true,t:'number'}]}
  definitions.get(m).paths['/pets']={get:{responses:{200:{description:'Pet records'}}}}
  const f=fixture(m)
  try {
    await generate({folder:f.root,model:m})
    const page=f.read('docs/api/pet.html')
    Assert.match(page,/<h2 id="examples">Examples<\/h2>/)
    // Before the fields and the per-route reference: a reader who wants to
    // call the entity sees how before what it carries.
    Assert.ok(page.indexOf('id="examples"')<page.indexOf('id="fields"'))
    // TypeScript, with the id key the model declares, and Go with its own
    // spelling of the same call.
    Assert.match(page,/<h3 id="typescript">TypeScript<\/h3>/)
    Assert.match(page,/<code class="language-ts">const pets = await client\.Pet\(\)\.list\(\)\nconst pet = await client\.Pet\(\)\.load\(\{ id: 1 \}\)\n<\/code>/)
    Assert.match(page,/<h3 id="go">Go<\/h3>/)
    Assert.match(page,/<code class="language-go">pets, err := client\.Pet\(nil\)\.List\(nil, nil\)/)
    Assert.match(page,/pet, err := client\.Pet\(nil\)\.Load\(map\[string\]any\{&quot;id&quot;: 1\}, nil\)/)
    // Each block points at the page that constructs the client it assumes.
    Assert.match(page,/href="\.\.\/sdks\/ts\.html#set-up-the-client"/)
    Assert.match(f.read('docs/sdks/ts.html'),/id="set-up-the-client"/)
    // A tool is not an SDK, and a language sdkgen cannot phrase gets no
    // guessed example.
    Assert.doesNotMatch(page,/<h3 id="mcp-server">/)
    Assert.doesNotMatch(page,/<h3 id="java">/)
    // The code is not prose: the text gate reads none of it.
    Assert.deepEqual(checkText(page,'html'),[])
    Assert.doesNotMatch(proseText(page,'html'),/client\.Pet/)
  } finally {f.clean()}
})

test('the website links back to the SDK repository, declared or derived',async()=>{
  // Derived: no `repo` declared, so `<origin>/<name>-sdk` under github.com —
  // the same rule sdkgen uses for go.mod and the package manifests.
  const m:any=model()
  m.def='petstore.json'
  const f=fixture(m)
  try {
    await generate({folder:f.root,model:m})
    Assert.match(f.read('docs/index.html'),/class="repo-link" href="https:\/\/github.com\/acme\/petstore-sdk">acme\/petstore-sdk<\/a>/)
    // Every page carries it, not just the index — a reader deep in the
    // reference must be able to get back to the source.
    Assert.match(f.read('docs/api/index.html'),/class="repo-link" href="https:\/\/github.com\/acme\/petstore-sdk"/)
    // The API overview links the OpenAPI definition it was generated from,
    // at the path apidef resolves `def` against.
    Assert.match(f.read('docs/api/index.html'),/href="https:\/\/github.com\/acme\/petstore-sdk\/blob\/main\/.sdk\/def\/petstore.json">OpenAPI specification<\/a>/)
  } finally {f.clean()}

  // Declared: a repo that is not `<origin>/<name>-sdk` says so, and the link
  // follows. This is the case the derivation gets wrong on its own.
  const m2:any=model()
  m2.main.kit.repo={path:'acme/legacy-client-sdk',host:'gitlab.example'}
  const f2=fixture(m2)
  try {
    await generate({folder:f2.root,model:m2})
    Assert.match(f2.read('docs/index.html'),/class="repo-link" href="https:\/\/gitlab.example\/acme\/legacy-client-sdk">acme\/legacy-client-sdk<\/a>/)
    Assert.doesNotMatch(f2.read('docs/index.html'),/petstore-sdk/)
  } finally {f2.clean()}

  // No definition in the model -> no spec link at all. Linking
  // `.sdk/def/undefined` would be a guaranteed 404 on every generated site.
  const m3:any=model(); delete m3.def
  const f3=fixture(m3)
  try {
    await generate({folder:f3.root,model:m3})
    Assert.doesNotMatch(f3.read('docs/api/index.html'),/OpenAPI specification|\.sdk\/def\//)
  } finally {f3.clean()}
})

test('branding, local typography, and a logo-free slide frame survive generation',async()=>{
  const m:any=model()
  m.main.kit.doc.brand={url:'https://example.test',label:'example.test',notice:'Unofficial SDK. Generated by [Voxgig](https://voxgig.com/). No affiliation with the API provider.',shortNotice:'Unofficial SDK. {{ literal }}'}
  m.main.kit.doc.style={mode:'dark',color:{primary:'#49d49e',darkBackground:'#0e1615',darkText:'#f3f0ec'},fontFile:'body.woff2',headingFontFile:'heading.woff2',monoFile:'mono.woff2'}
  m.main.kit.doc.edition.presentation={kind:'presentation',active:true,output:{path:'presentation'}}
  const f=fixture(m)
  try {
    for(const name of ['body','heading','mono']) {f.write('.sdk/doc/assets/'+name+'.woff2','font fixture');f.write('.sdk/doc/assets/'+name+'.woff2.license.txt','Font license')}
    await generate({folder:f.root,model:m})
    Assert.match(f.read('docs/index.html'),/class="provider-link" href="https:\/\/example.test"/)
    Assert.match(f.read('docs/index.html'),/Unofficial SDK/)
    Assert.match(f.read('docs/index.html'),/Generated by <a href="https:\/\/voxgig.com\/">Voxgig<\/a>/)
    Assert.match(f.read('SUMMARY.md'),/Unofficial SDK/)
    Assert.match(f.read('presentation/slides.md'),/colorSchema: dark/)
    Assert.match(f.read('presentation/global-top.vue'),/docgen-frame/)
    Assert.match(f.read('presentation/global-top.vue'),/\$page/)
    Assert.match(f.read('presentation/global-top.vue'),/v-pre>Unofficial SDK. \{\{ literal \}\}/)
    Assert.doesNotMatch(f.read('presentation/global-top.vue'),/<img/)
    Assert.match(f.read('presentation/assets/style.css'),/DocgenHeading/)
    Assert.equal(f.read('docs/assets/heading-font.woff2.license.txt'),'Font license')
    Assert.equal(f.read('presentation/public/assets/heading-font.woff2.license.txt'),'Font license')
    Assert.ok(JSON.parse(f.read('.sdk/doc/qa-manifest.json')).files.includes('presentation/global-top.vue'))
    Assert.ok(checkText('<template><footer>This is seamless.</footer></template>','vue').length)
    m.main.kit.doc.brand.url='javascript:alert(1)'
    await Assert.rejects(generate({folder:f.root,model:m}),/must use HTTP/)
  }finally{f.clean()}
})


test('Voxgig defaults and project themes are independent in all visual editions',async()=>{
  const m:any=model()
  m.main.kit.doc.edition.presentation={kind:'presentation',active:true,output:{path:'presentation'}}
  const f=fixture(m)
  try {
    const defaults=styleFor(m,{})
    Assert.equal(defaults.mode,'light')
    Assert.equal(defaults.color.primary,'#e70042')
    const {Aontu}=require('aontu')
    const schema=new Aontu().generate(Fs.readFileSync(Path.join(PACKAGE,'model/docgen.aontu'),'utf8'))
    Assert.deepEqual(schema.main.kit.doc.style.color,defaults.color)
    Assert.equal(schema.main.kit.doc.style.font,defaults.font)
    Assert.equal(schema.main.kit.doc.style.mode,defaults.mode)
    await generate({folder:f.root,model:m})
    for(const prefix of ['docs','presentation']) {
      Assert.match(f.read(prefix+'/assets/style.css'),/--primary:#e70042;--accent:#00c6d8;--background:#f5f5f9;--text:#0a0a0a/)
      Assert.match(f.read(prefix+'/assets/style.css'),/font-family:Nunito/)
      Assert.ok(Fs.existsSync(Path.join(f.root,prefix,'assets/nunito.woff2')))
    }
    Assert.ok(Fs.existsSync(Path.join(f.root,'presentation/public/assets/nunito.woff2.license.txt')))
    Assert.doesNotMatch(f.read('docs/index.html'),/univec.ai/)
    m.main.kit.doc.style={mode:'dark',font:'Arial',headingFont:'Arial',color:{primary:'#49d4a1',accent:'#f7bc45',darkBackground:'#0e1615',darkText:'#f3f1ec'}}
    await generate({folder:f.root,model:m})
    for(const prefix of ['docs','presentation']) {
      Assert.match(f.read(prefix+'/assets/style.css'),/--primary:#49d4a1/)
      Assert.match(f.read(prefix+'/assets/style.css'),/--background:#0e1615;--text:#f3f1ec/)
      Assert.doesNotMatch(f.read(prefix+'/assets/style.css'),/Nunito|#e70042/)
      Assert.ok(!Fs.existsSync(Path.join(f.root,prefix,'assets/nunito.woff2')))
    }
    Assert.equal(styleFor(model(),{}).color.primary,'#e70042')
    Assert.equal(styleFor(m,{style:{color:{primary:'#123456'}}}).color.primary,'#123456')
  }finally{f.clean()}
})


test('Pages admin script and deploy job are generated for an active Pages edition and removed when it is disabled',async()=>{
  const m:any=model(), f=fixture(m)
  try {
    await generate({folder:f.root,model:m,control:{dryrun:true}})
    Assert.ok(!Fs.existsSync(Path.join(f.root,'.sdk/admin/setup-github-pages.sh')))
    await generate({folder:f.root,model:m})
    const file=Path.join(f.root,'.sdk/admin/setup-github-pages.sh')
    Assert.match(f.read('.sdk/admin/setup-github-pages.sh'),/docgen\/dist\/admin\/github-pages.js/)
    if(process.platform!=='win32')Assert.ok(Fs.statSync(file).mode&0o111)
    Assert.match(f.read('.github/workflows/docgen.yml'),/actions\/deploy-pages/)
    f.write('.sdk/admin/status.sh','# status belongs to the scaffold\n')
    f.write('.sdk/admin/custom.sh','# project script\n')
    m.main.kit.doc.edition['github-pages'].active=false
    await generate({folder:f.root,model:m})
    Assert.ok(!Fs.existsSync(file))
    Assert.doesNotMatch(f.read('.github/workflows/docgen.yml'),/deploy-pages|pages: write/)
    Assert.ok(Fs.existsSync(Path.join(f.root,'.sdk/admin/status.sh')))
    Assert.ok(Fs.existsSync(Path.join(f.root,'.sdk/admin/custom.sh')))
  }finally{f.clean()}
})

// The `run` block of a workflow step, as the runner's shell receives it.
function stepScript(workflow: string, name: string): string {
  const lines = workflow.split('\n'), indent = (line: string) => /^ */.exec(line)![0].length
  const at = lines.findIndex(line => line.trim() === '- name: ' + name)
  const run = lines.findIndex((line, i) => at < i && /^ +run: \|$/.test(line))
  Assert.ok(0 <= at && at < run, 'no run block for ' + name)
  const body: string[] = []
  for (const line of lines.slice(run + 1)) {
    if (line.trim() && indent(line) <= indent(lines[run])) break
    body.push(line)
  }
  const margin = Math.min(...body.filter(line => line.trim()).map(indent))
  return body.map(line => line.slice(margin)).join('\n')
}

test('the Pages deploy skips a repository with no Pages site, with a notice, and never enables one', async () => {
  const f = fixture()
  try {
    await generate({ folder: f.root, model: f.m })
    const workflow = f.read('.github/workflows/docgen.yml').replace(/\r\n/g, '\n')
    Assert.doesNotMatch(workflow, /enablement/)
    Assert.match(workflow, /\n  pages:\n(?:    .*\n)*    permissions:\n      pages: read\n/)
    Assert.match(workflow, /\n  deploy:\n    needs: pages\n    if: needs\.pages\.outputs\.site == 'true'\n/)
    Assert.ok(workflow.indexOf('  pages:') < workflow.indexOf('actions/configure-pages'))
    if (process.platform === 'win32') return

    const script = stepScript(workflow, 'Look for the GitHub Pages site')
    const stub = Path.join(f.root, 'stub'), calls = Path.join(f.root, 'curl-calls')
    Fs.mkdirSync(stub)
    Fs.writeFileSync(Path.join(stub, 'curl'), '#!/bin/sh\necho "$@" >> "$CURL_CALLS"\nprintf %s "$CURL_STATUS"\nexit "$CURL_EXIT"\n', { mode: 0o755 })
    const run = (status: string, exit = '0') => {
      const output = Path.join(f.root, 'output-' + status)
      Fs.writeFileSync(output, '')
      const result = spawnSync('bash', ['-e', '-c', script], { encoding: 'utf8', env: { ...process.env,
        PATH: stub + Path.delimiter + process.env.PATH, CURL_STATUS: status, CURL_EXIT: exit, CURL_CALLS: calls,
        GITHUB_OUTPUT: output, GITHUB_API_URL: 'https://api.github.test', GITHUB_REPOSITORY: 'acme/petstore-sdk', GITHUB_TOKEN: 'token' } })
      return { status: result.status, stdout: result.stdout, output: Fs.readFileSync(output, 'utf8') }
    }

    const missing = run('404')
    Assert.equal(missing.status, 0)
    Assert.equal(missing.output.trim(), 'site=false')
    Assert.match(missing.stdout, /^::notice title=GitHub Pages is not enabled::/m)
    Assert.match(missing.stdout, /setup-github-pages\.sh/)
    Assert.match(missing.stdout, /main: kit: doc: edition: 'github-pages': active: false/)

    const present = run('200')
    Assert.equal(present.status, 0)
    Assert.equal(present.output.trim(), 'site=true')
    Assert.doesNotMatch(present.stdout, /::notice/)

    // A refusal or an unreachable API is not evidence that no site exists.
    for (const [status, exit] of [['403', '0'], ['500', '0'], ['000', '7']]) {
      const failed = run(status, exit)
      Assert.notEqual(failed.status, 0, status)
      Assert.equal(failed.output, '', status)
    }
    for (const call of Fs.readFileSync(calls, 'utf8').trim().split('\n')) {
      Assert.match(call, /https:\/\/api\.github\.test\/repos\/acme\/petstore-sdk\/pages$/)
      Assert.doesNotMatch(call, /--request|-X |POST|PUT/)
    }
  } finally { f.clean() }
})


test('the deck teaches capabilities, then a tutorial, then extending with sdkgen', async () => {
  const m: any = model()
  m.main.kit.doc.edition.deck = { kind: 'presentation', output: { path: 'docs/slidev' } }
  const f = fixture(m)
  try {
    await generate({ folder: f.root, model: m })
    const deck = f.read('docs/slidev/slides.md')
    const at = (heading: string) => deck.indexOf('# ' + heading)

    Assert.ok(-1 < at('API capabilities'))
    Assert.ok(at('API capabilities') < at('Tutorial: your first call'))
    Assert.ok(at('Tutorial: your first call') < at('This SDK is generated'))

    const capabilitySlides = (deck.match(/# API capabilities/g) || []).length
    Assert.ok(4 > capabilitySlides, 'capabilities capped at three slides, got ' + capabilitySlides)

    const many: any = model()
    many.main.kit.doc.edition.deck = { kind: 'presentation', output: { path: 'docs/slidev' } }
    const pet = many.main.kit.entity.pet
    for (let i = 0; 40 > i; i++) {
      const clone = JSON.parse(JSON.stringify(pet))
      clone.name = 'pet' + i
      delete clone.Name
      many.main.kit.entity['pet' + i] = clone
    }
    const big = fixture(many)
    try {
      await generate({ folder: big.root, model: many })
      const bigDeck = big.read('docs/slidev/slides.md')
      Assert.equal((bigDeck.match(/# API capabilities/g) || []).length, 3)
      Assert.match(bigDeck, /and \d+ more, in the API reference/)
    } finally { big.clean() }

    // Act one states what comes with the SDK, features included. They were
    // absent from the deck entirely, though they are half of what it offers.
    Assert.match(deck, /Built-in features/)
    Assert.match(deck, /Authentication/)

    Assert.match(deck, /Step 1: install/)
    Assert.match(deck, /Step 3: call an operation/)
    Assert.match(deck, /await client\.Pet\(\)\.load\(/)
    Assert.match(deck, /Step 4: handle the failure/)
    Assert.match(deck, /catch/)

    // Act three is about the generator, and names the one rule that decides
    // whether a customisation survives.
    Assert.match(deck, /voxgig-sdkgen target add/)
    Assert.match(deck, /voxgig-sdkgen feature add/)
    Assert.match(deck, /project\.aontu/)

  } finally { f.clean() }
})

test('nested Slidev presentation stages built assets without its source or dependencies', async () => {
  const { stageSite, runQA } = require('../dist/docgen')
  const m: any = model()
  m.main.kit.doc.edition.deck = { kind: 'presentation', output: { path: 'docs/slidev' } }
  const f = fixture(m)
  let artifact = ''
  try {
    await generate({ folder: f.root, model: m })
    f.write('.sdk/model/sdk.json', JSON.stringify(m))
    Assert.match(f.read('docs/index.html'), /href="slidev\/index.html"/)
    Assert.match(f.read('docs/api/pet.html'), /href="..\/slidev\/index.html"/)
    Assert.ok(Fs.existsSync(Path.join(f.root, 'docs/slidev/uno.config.ts')))
    Assert.throws(() => stageSite(f.root, 'github-pages'), /Build presentation deck/)
    Assert.ok(runQA('.sdk/doc/qa-manifest.json', f.root, false).errors.some((error: string) => error.includes('broken local link')))
    f.write('docs/slidev/dist/index.html', '<h1>Built slides</h1>')
    f.write('docs/slidev/dist/assets/deck.js', 'console.log("deck")')
    Assert.deepEqual(runQA('.sdk/doc/qa-manifest.json', f.root, false).errors, [])
    f.write('docs/slidev/node_modules/private.txt', 'dependency')
    f.write('docs/reviews/notes.md', 'review notes')
    artifact = stageSite(f.root, 'github-pages')
    Assert.equal(Fs.readFileSync(Path.join(artifact, 'slidev/index.html'), 'utf8'), '<h1>Built slides</h1>')
    Assert.ok(Fs.existsSync(Path.join(artifact, 'slidev/assets/deck.js')))
    for (const name of ['slides.md', 'package.json', 'uno.config.ts', 'node_modules', 'dist']) {
      Assert.ok(!Fs.existsSync(Path.join(artifact, 'slidev', name)), name + ' leaked into Pages')
    }
    Assert.ok(!Fs.existsSync(Path.join(artifact, 'reviews')))
    Fs.rmSync(artifact, { recursive: true }); artifact = ''
    m.main.kit.doc.edition.deck.site = { active: false }
    await generate({ folder: f.root, model: m })
    f.write('.sdk/model/sdk.json', JSON.stringify(m))
    Assert.doesNotMatch(f.read('docs/index.html'), /class="presentation-link"/)
    artifact = stageSite(f.root, 'github-pages')
    Assert.ok(!Fs.existsSync(Path.join(artifact, 'slidev')))
  } finally { f.clean(); if (artifact) Fs.rmSync(artifact, { recursive: true, force: true }) }
})

test('nested edition paths still reject file and directory collisions', async () => {
  const m: any = model()
  m.main.kit.doc.edition.presentation = { kind: 'presentation', output: { path: 'docs/api/index.html' } }
  const f = fixture(m)
  try {
    await Assert.rejects(generate({ folder: f.root, model: m }), /overlaps presentation|Duplicate edition output/)
    Assert.ok(!Fs.existsSync(Path.join(f.root, 'docs/index.html')))
  } finally { f.clean() }
})

test('build facts supply reference content and QA vocabulary without reading the spec again', async () => {
  const f=fixture()
  try {
    Fs.unlinkSync(Path.join(f.root,'.sdk/def/'+f.m.def))
    const calls: string[]=[]
    await generate({folder:f.root,model:f.m,meta:{apidef:{operation:(method:string,path:string)=>{
      calls.push(method+' '+path)
      return {operationId:'astrochronometryLookup',responses:{200:{description:'Astrochronometry records'}}}
    }}}})
    Assert.ok(calls.every(key=>key==='GET /pets/{id}'))
    Assert.match(f.read('docs/api/pet.html'),/Astrochronometry records/)
    const vocabulary=f.read('.sdk/doc/qa/styles/config/vocabularies/Docgen/accept.txt')
    Assert.ok(vocabulary.split('\n').some(line=>line && new RegExp('^'+line+'$').test('astrochronometryLookup')))
    Assert.ok(vocabulary.split('\n').some(line=>line && new RegExp('^'+line+'$').test('Astrochronometry')))
    await Assert.rejects(generate({folder:f.root,model:f.m}),/ENOENT/)
  } finally {f.clean()}
})

test('QA vocabulary keeps snake_case identifiers from the specification whole', async () => {
  const f=fixture()
  try {
    await generate({folder:f.root,model:f.m,meta:{apidef:{operation:()=>
      ({operationId:'listPets',responses:{200:{description:'Deprecated. Use segment_id or ORDER_STATUS instead.'}}})}}})
    const vocabulary=f.read('.sdk/doc/qa/styles/config/vocabularies/Docgen/accept.txt').split('\n')
    const accepts=(word:string)=>vocabulary.some(line=>line && new RegExp('^'+line+'$').test(word))
    for (const word of ['segment_id','ORDER_STATUS','segment','Deprecated']) Assert.ok(accepts(word),'not accepted: '+word)
  } finally {f.clean()}
})

test('standalone CLI reads the local specification with compact model points', () => {
  const f=fixture()
  try {
    f.write('.sdk/model/sdk.json',JSON.stringify(f.m))
    const result=spawnSync(process.execPath,[Path.join(PACKAGE,'bin/voxgig-docgen'),'generate',f.root],{encoding:'utf8'})
    Assert.equal(result.status,0,result.stderr)
    Assert.match(f.read('docs/api/pet.html'),/Pet record/)
    Assert.match(f.read('docs/api/pet.html'),/Parameters/)
  } finally {f.clean()}
})

// The guide's contract security, which the definition does not declare.
const GUIDE = "guide: entity: pet: path: '/pets/{id}': op: load: {\n  method: 'GET'\n  contract: security: [{ keyAuth: [] }]\n}\n"
function guarded() {
  const m = model()
  const def = definitions.get(m)
  def.components = { securitySchemes: { keyAuth: { type: 'apiKey', in: 'header', name: 'X-Key' } } }
  const f = fixture(m)
  f.write('.sdk/model/guide/guide.aontu', GUIDE)
  const aontu = Path.dirname(require.resolve('aontu/package.json'))
  Fs.symlinkSync(aontu, Path.join(f.root, '.sdk/node_modules/aontu'), 'dir')
  return f
}
const siteOf = (root: string) => Object.fromEntries(walkFiles(Path.join(root, 'docs')).map(p => [p, Fs.readFileSync(Path.join(root, 'docs', p), 'utf8')]))
function walkFiles(dir: string, at = ''): string[] {
  return Fs.readdirSync(dir).sort().flatMap(n => Fs.statSync(Path.join(dir, n)).isDirectory() ? walkFiles(Path.join(dir, n), at + n + '/') : [at + n])
}
test('standalone generation reads the guide, as an SDK build does', async () => {
  const built = guarded(), standalone = guarded()
  try {
    // What apidef publishes during an SDK build: the parsed definition, with
    // the guide that build unifies from guide.aontu.
    const { parse } = require('@voxgig/apidef')
    const { makeResolved } = require('@voxgig/apidef/dist/resolved')
    const { Aontu } = require('aontu')
    const guidePath = Path.join(built.root, '.sdk/model/guide/guide.aontu')
    const guide = new Aontu().generate(GUIDE, { path: guidePath }).guide
    const def = await parse('OpenAPI', built.read('.sdk/def/' + built.m.def), {})
    await generate({ folder: built.root, model: built.m, meta: { apidef: makeResolved('openapi3', def, () => guide) } })

    standalone.write('.sdk/model/sdk.json', JSON.stringify(standalone.m))
    const result = spawnSync(process.execPath, [Path.join(PACKAGE, 'bin/voxgig-docgen'), 'generate', standalone.root], { encoding: 'utf8' })
    Assert.equal(result.status, 0, result.stderr)

    const page = built.read('docs/api/pet.html')
    Assert.match(page, /Authentication: API key in the header \(<code>keyAuth<\/code>\)/)
    Assert.deepEqual(siteOf(standalone.root), siteOf(built.root))

    // Without the guide the definition alone says nothing about the route.
    Fs.rmSync(Path.join(standalone.root, '.sdk/model/guide/guide.aontu'))
    Assert.equal(spawnSync(process.execPath, [Path.join(PACKAGE, 'bin/voxgig-docgen'), 'generate', standalone.root], { encoding: 'utf8' }).status, 0)
    Assert.doesNotMatch(standalone.read('docs/api/pet.html'), /Authentication: API key/)
  } finally { built.clean(); standalone.clean() }
})
test('a guide that does not compile stops standalone generation and names the file', () => {
  const f = guarded()
  try {
    f.write('.sdk/model/guide/guide.aontu', 'guide: x: 1\nguide: x: 2\n')
    f.write('.sdk/model/sdk.json', JSON.stringify(f.m))
    const result = spawnSync(process.execPath, [Path.join(PACKAGE, 'bin/voxgig-docgen'), 'generate', f.root], { encoding: 'utf8' })
    Assert.notEqual(result.status, 0)
    Assert.match(result.stderr, /Unable to read the guide \.sdk\/model\/guide\/guide\.aontu/)
  } finally { f.clean() }
})

test('inactive editions do not require a specification', async () => {
  const f=fixture()
  try {
    Fs.unlinkSync(Path.join(f.root,'.sdk/def/'+f.m.def))
    for (const edition of Object.values<any>(f.m.main.kit.doc.edition)) edition.active=false
    Assert.deepEqual(await generate({folder:f.root,model:f.m}),
      {editions:[],files:[],prune:{files:[],folders:[],refused:[]}})
  } finally {f.clean()}
})

// The set of generated files is a function of the model, so a shrinking model
// has to shrink the output tree. Removal authority is the ledger and nothing
// else: see ts/src/ledger.ts.
function twoEntities() {
  const m:any=model()
  m.main.kit.entity.order={name:'order',active:true,
    fields:{id:{n:'id',h:'Id',t:'string',r:true}},
    op:{list:{name:'list',points:[{m:'GET',o:'/orders',s:[{lit:'orders'}]}]}}}
  return m
}
function ledgerOf(f:any) { return JSON.parse(f.read('.sdk/doc/generated.json')) }

test('a removed entity takes its own page and nothing else',async()=>{
  const m=twoEntities();const f=fixture(m)
  try {
    await generate({folder:f.root,model:m})
    Assert.ok(Fs.existsSync(Path.join(f.root,'docs/api/order.html')))
    Assert.ok(ledgerOf(f).files.includes('docs/api/order.html'))
    f.write('docs/api/hand-written.md','A writer added this beside the generated pages.')
    delete m.main.kit.entity.order
    const result=await generate({folder:f.root,model:m})
    Assert.ok(!Fs.existsSync(Path.join(f.root,'docs/api/order.html')))
    Assert.deepEqual(result.prune.files,['docs/api/order.html'])
    Assert.deepEqual(result.prune.refused,[])
    // Everything else in the same directory is untouched, generated or not.
    Assert.match(f.read('docs/api/pet.html'),/<h1[^>]*>Pet<\/h1>/)
    Assert.equal(f.read('docs/api/hand-written.md'),'A writer added this beside the generated pages.')
    Assert.ok(!ledgerOf(f).files.includes('docs/api/order.html'))
  } finally { f.clean() }
})

test('a retired edition leaves no empty directory serving a 404',async()=>{
  const m:any=model()
  m.main.kit.doc.edition.presentation={kind:'presentation',active:true,output:{path:'deck'}}
  const f=fixture(m)
  try {
    await generate({folder:f.root,model:m})
    Assert.ok(Fs.existsSync(Path.join(f.root,'deck/assets/style.css')))
    Assert.ok(Fs.existsSync(Path.join(f.root,'deck/public/assets')))
    m.main.kit.doc.edition.presentation.active=false
    const result=await generate({folder:f.root,model:m})
    Assert.ok(!Fs.existsSync(Path.join(f.root,'deck')))
    // Deepest first, and the edition's own root is the shallowest it reaches.
    Assert.deepEqual(result.prune.folders,['deck/public/assets','deck/assets','deck/public','deck'])
    Assert.ok(Fs.existsSync(Path.join(f.root,'docs/index.html')))
  } finally { f.clean() }
})

test('a hand-added file keeps the directory its generated neighbours leave',async()=>{
  const f=fixture()
  try {
    f.write('.sdk/doc/content/nested/only.md','# Only\n\nA nested authored page.\n')
    await generate({folder:f.root,model:f.m})
    Assert.ok(Fs.existsSync(Path.join(f.root,'docs/additional/nested/only.html')))
    f.write('docs/additional/nested/diagram.svg','<svg xmlns="http://www.w3.org/2000/svg"/>')
    Fs.rmSync(Path.join(f.root,'.sdk/doc/content/nested'),{recursive:true})
    const result=await generate({folder:f.root,model:f.m})
    Assert.ok(!Fs.existsSync(Path.join(f.root,'docs/additional/nested/only.html')))
    Assert.ok(Fs.existsSync(Path.join(f.root,'docs/additional/nested/diagram.svg')))
    Assert.deepEqual(result.prune.folders,[])
  } finally { f.clean() }
})

test('a ledger entry outside the recorded roots is refused, never deleted',async()=>{
  const f=fixture()
  try {
    f.write('.sdk/doc/content/start.md','# Start\n\nAuthored, not generated.\n')
    f.write('.github/workflows/release.yml','name: Release\n')
    await generate({folder:f.root,model:f.m})
    const outside=Fs.mkdtempSync(Path.join(Os.tmpdir(),'docgen-outside-'))
    Fs.writeFileSync(Path.join(outside,'secret.html'),'Not docgen output')
    Fs.symlinkSync(outside,Path.join(f.root,'docs/away'),'dir')
    const hostile=['../escaped.html','/etc/pwned','.sdk/doc/content/start.md',
      '.github/workflows/release.yml','docs/away/secret.html']
    const ledger=ledgerOf(f);ledger.files.push(...hostile)
    f.write('.sdk/doc/generated.json',JSON.stringify(ledger))
    const result=await generate({folder:f.root,model:f.m})
    Assert.deepEqual(result.prune.files,[])
    for (const entry of hostile) Assert.ok(result.prune.refused.includes(entry),entry)
    Assert.equal(f.read('.sdk/doc/content/start.md'),'# Start\n\nAuthored, not generated.\n')
    Assert.equal(f.read('.github/workflows/release.yml'),'name: Release\n')
    Assert.ok(Fs.existsSync(Path.join(outside,'secret.html')))
    Fs.rmSync(outside,{recursive:true,force:true})
  } finally { f.clean() }
})

test('an unreadable ledger prunes nothing and says so',async()=>{
  const m=twoEntities();const f=fixture(m)
  try {
    await generate({folder:f.root,model:m})
    delete m.main.kit.entity.order
    for (const [text,note] of [['{ not json','<unreadable'],['{"files":"nope"}','<files is not a list>'],
      ['{"files":[42],"roots":["docs"]}','42']]) {
      f.write('.sdk/doc/generated.json',text)
      const result=await generate({folder:f.root,model:m})
      Assert.deepEqual(result.prune.files,[])
      Assert.ok(result.prune.refused.some((r:string)=>r.includes(note)),text)
      Assert.ok(Fs.existsSync(Path.join(f.root,'docs/api/order.html')))
    }
  } finally { f.clean() }
})

test('a missing ledger is no licence to delete',async()=>{
  const m=twoEntities();const f=fixture(m)
  try {
    await generate({folder:f.root,model:m})
    Fs.unlinkSync(Path.join(f.root,'.sdk/doc/generated.json'))
    delete m.main.kit.entity.order
    const result=await generate({folder:f.root,model:m})
    Assert.deepEqual(result.prune,{files:[],folders:[],refused:[]})
    Assert.ok(Fs.existsSync(Path.join(f.root,'docs/api/order.html')))
    // And the run that found none writes one, so the next run can prune.
    Assert.ok(ledgerOf(f).roots.includes('docs'))
  } finally { f.clean() }
})

test('a dry run deletes nothing and reports what it would delete',async()=>{
  const m=twoEntities();const f=fixture(m)
  try {
    await generate({folder:f.root,model:m})
    const before=f.read('.sdk/doc/generated.json')
    delete m.main.kit.entity.order
    const result=await generate({folder:f.root,model:m,control:{dryrun:true}})
    Assert.deepEqual(result.prune.files,['docs/api/order.html'])
    Assert.ok(Fs.existsSync(Path.join(f.root,'docs/api/order.html')))
    Assert.equal(f.read('.sdk/doc/generated.json'),before)
    f.write('.sdk/model/sdk.json',JSON.stringify(m))
    const reported=spawnSync(process.execPath,[Path.join(PACKAGE,'bin/voxgig-docgen'),'generate',f.root,'--dry-run'],{encoding:'utf8'})
    Assert.equal(reported.status,0,reported.stderr)
    Assert.match(reported.stdout,/would remove docs\/api\/order\.html/)
    Assert.ok(Fs.existsSync(Path.join(f.root,'docs/api/order.html')))
  } finally { f.clean() }
})

test('a stored record without roots still retires its own files',async()=>{
  const m:any=model()
  m.main.kit.doc.edition.presentation={kind:'presentation',active:true,output:{path:'deck'}}
  const f=fixture(m)
  try {
    await generate({folder:f.root,model:m})
    f.write('.sdk/doc/generated.json',JSON.stringify({files:ledgerOf(f).files}))
    m.main.kit.doc.edition.presentation.active=false
    const result=await generate({folder:f.root,model:m})
    Assert.ok(result.prune.files.includes('deck/slides.md'))
    Assert.ok(!Fs.existsSync(Path.join(f.root,'deck/slides.md')))
    // Directory removal needs a root to stop at, so it waits for the rewrite.
    Assert.deepEqual(result.prune.folders,[])
    Assert.ok(Fs.existsSync(Path.join(f.root,'deck')))
    const after=await generate({folder:f.root,model:m})
    Assert.deepEqual(after.prune,{files:[],folders:[],refused:[]})
  } finally { f.clean() }
})

// A self-referential response schema must not stall the guide's field walk.
// Unguarded, it holds a core at 99% with flat memory and writes nothing, so the
// timeout fails the case here rather than hanging the suite.
test('a recursive response schema does not stall the summary', { timeout: 20000 }, () => {
  const { summary } = require('../dist/content')

  const selfRef: any = {
    type: 'object',
    properties: { name: { type: 'string', description: 'The thing name.' } },
  }
  selfRef.properties.child = selfRef
  const shared = { type: 'object', properties: { ref: selfRef } }

  const facts = {
    responses: {
      '200': {
        description: 'OK',
        content: { 'application/json': { schema: selfRef } },
        extra: shared,
      },
    },
  }

  const v: any = {
    title: 'T', description: 'D', targets: [], kit: { doc: {} }, info: {},
    features: [], edition: { output: { path: 'SUMMARY.md' } },
    resolved: { operation: () => facts },
    entities: [{
      name: 'thing', Name: 'Thing', short: 'A thing',
      fields: { name: { n: 'name', sh: 'fallback' } },
      op: { load: { name: 'load', points: [{ m: 'GET', o: '/thing' }] } },
    }],
  }

  const md = summary(v)
  Assert.match(md, /Thing/)
  // The walk still collected the description it was there to find.
  Assert.match(md, /The thing name\./)
})

// Resolved facts are a graph, so a schema reached from many places is harvested
// once per path unless identity stops it. Unguarded, the collected text outgrows
// the longest string V8 allocates and generation dies in Array.join.
test('a shared response graph does not outgrow the QA vocabulary join', { timeout: 60000 }, async () => {
  const f = fixture()
  try {
    Fs.unlinkSync(Path.join(f.root, '.sdk/def/' + f.m.def))

    // Wide sharing at every level: small as a graph, vast as a tree.
    let node: any = { type: 'string', description: 'Leaf description text.' }
    for (let d = 0; d < 12; d++) {
      const parent: any = { type: 'object', description: 'Level ' + d + ' description.', properties: {} }
      for (let i = 0; i < 8; i++) parent.properties['p' + i] = node
      node = parent
    }
    const facts = {
      operationId: 'sharedGraphLookup',
      responses: { 200: { description: 'Shared graph records', content: { 'application/json': { schema: node } } } },
    }

    await generate({ folder: f.root, model: f.m, meta: { apidef: { operation: () => facts } } })

    const vocabulary = f.read('.sdk/doc/qa/styles/config/vocabularies/Docgen/accept.txt')
    Assert.ok(vocabulary.split('\n').some(line => line && new RegExp('^' + line + '$').test('sharedGraphLookup')),
      'the operation id did not reach the vocabulary')
    // Bounded: the cap is on unique words, not on how many paths reach them.
    Assert.ok(vocabulary.split('\n').length < 40000, 'vocabulary is unbounded: ' + vocabulary.split('\n').length)
  } finally { f.clean() }
})


// A recent sdkgen's helpers throw on a model whose facts were never applied,
// as one read from sdk.json is.
test('a model without facts takes them from the installed sdkgen, once', () => {
  let calls = 0
  const sdkgen = { applyFacts: (m: any) => { calls++; m.main.kit.fact = {} } }
  const bare = { main: { kit: { target: {} } } }
  Assert.equal(withFacts(bare, sdkgen), bare)
  Assert.deepEqual(bare.main.kit, { target: {}, fact: {} })
  withFacts(bare, sdkgen)
  Assert.equal(calls, 1)
  Assert.doesNotThrow(() => withFacts({ main: { kit: {} } }, {}))
})
