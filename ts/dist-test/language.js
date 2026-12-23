"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.compileLanguages = compileLanguages;
exports.aliasLanguage = aliasLanguage;
exports.languageRoot = languageRoot;
const node_fs_1 = __importDefault(require("node:fs"));
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
const esbuild_1 = require("esbuild");
const SDKGEN = node_path_1.default.dirname(require.resolve('@voxgig/sdkgen/package.json'));
const CMP = node_path_1.default.join(SDKGEN, 'project', '.sdk', 'src', 'cmp');
// The language module of each target sdkgen ships, compiled into `root` as a
// project holds its own copies: `.sdk/dist/cmp/<target>/Language_<target>.js`.
function compileLanguages(root) {
    for (const name of node_fs_1.default.readdirSync(CMP)) {
        const source = node_path_1.default.join(CMP, name, 'Language_' + name + '.ts');
        if (!node_fs_1.default.existsSync(source))
            continue;
        const out = node_path_1.default.join(root, '.sdk', 'dist', 'cmp', name, 'Language_' + name + '.js');
        node_fs_1.default.mkdirSync(node_path_1.default.dirname(out), { recursive: true });
        node_fs_1.default.writeFileSync(out, (0, esbuild_1.transformSync)(node_fs_1.default.readFileSync(source, 'utf8'), { loader: 'ts', format: 'cjs' }).code);
    }
    for (const name of ['@voxgig/sdkgen', '@voxgig/apidef']) {
        const link = node_path_1.default.join(root, '.sdk', 'node_modules', name);
        if (node_fs_1.default.existsSync(link))
            continue;
        node_fs_1.default.mkdirSync(node_path_1.default.dirname(link), { recursive: true });
        node_fs_1.default.symlinkSync(node_path_1.default.dirname(require.resolve(name + '/package.json')), link, 'dir');
    }
}
// As `target add <origin>~<alias>` installs it: the origin's module, renamed.
function aliasLanguage(root, origin, alias) {
    const dist = node_path_1.default.join(root, '.sdk', 'dist', 'cmp');
    node_fs_1.default.mkdirSync(node_path_1.default.join(dist, alias), { recursive: true });
    node_fs_1.default.copyFileSync(node_path_1.default.join(dist, origin, 'Language_' + origin + '.js'), node_path_1.default.join(dist, alias, 'Language_' + alias + '.js'));
}
function languageRoot() {
    const root = node_fs_1.default.mkdtempSync(node_path_1.default.join(node_os_1.default.tmpdir(), 'docgen-languages-'));
    compileLanguages(root);
    return root;
}
//# sourceMappingURL=language.js.map