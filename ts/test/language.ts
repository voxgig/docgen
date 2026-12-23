import Fs from 'node:fs'
import Os from 'node:os'
import Path from 'node:path'
import { transformSync } from 'esbuild'

const SDKGEN = Path.dirname(require.resolve('@voxgig/sdkgen/package.json'))
const CMP = Path.join(SDKGEN, 'project', '.sdk', 'src', 'cmp')

// The language module of each target sdkgen ships, compiled into `root` as a
// project holds its own copies: `.sdk/dist/cmp/<target>/Language_<target>.js`.
export function compileLanguages(root: string): void {
  for (const name of Fs.readdirSync(CMP)) {
    const source = Path.join(CMP, name, 'Language_' + name + '.ts')
    if (!Fs.existsSync(source)) continue
    const out = Path.join(root, '.sdk', 'dist', 'cmp', name, 'Language_' + name + '.js')
    Fs.mkdirSync(Path.dirname(out), { recursive: true })
    Fs.writeFileSync(out, transformSync(Fs.readFileSync(source, 'utf8'), { loader: 'ts', format: 'cjs' }).code)
  }
  for (const name of ['@voxgig/sdkgen', '@voxgig/apidef']) {
    const link = Path.join(root, '.sdk', 'node_modules', name)
    if (Fs.existsSync(link)) continue
    Fs.mkdirSync(Path.dirname(link), { recursive: true })
    Fs.symlinkSync(Path.dirname(require.resolve(name + '/package.json')), link, 'dir')
  }
}

// As `target add <origin>~<alias>` installs it: the origin's module, renamed.
export function aliasLanguage(root: string, origin: string, alias: string): void {
  const dist = Path.join(root, '.sdk', 'dist', 'cmp')
  Fs.mkdirSync(Path.join(dist, alias), { recursive: true })
  Fs.copyFileSync(Path.join(dist, origin, 'Language_' + origin + '.js'), Path.join(dist, alias, 'Language_' + alias + '.js'))
}

export function languageRoot(): string {
  const root = Fs.mkdtempSync(Path.join(Os.tmpdir(), 'docgen-languages-'))
  compileLanguages(root)
  return root
}
