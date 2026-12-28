import { build } from 'esbuild'
import { readFile, readdir, writeFile } from 'node:fs/promises'

// DSH loads a single module factory and supplies its own copy of React.
const { outputFiles, metafile } = await build({
  entryPoints: ['src/index.jsx'], bundle: true, format: 'cjs', external: ['react','react-dom'],
  metafile:true, define: { 'process.env.NODE_ENV': '"production"' },
  target: 'es2020', charset: 'utf8', minify: true, write: false, legalComments: 'none',
  jsxFactory: 'React.createElement', jsxFragment: 'React.Fragment',
  // Normalize before esbuild escapes CR characters inside the stylesheet string.
  plugins: [{
    name: 'stylesheet',
    setup(builder) {
      builder.onLoad({ filter: /\.css$/ }, async ({ path }) => ({
        contents: (await readFile(path, 'utf8')).replaceAll('\r\n', '\n'), loader: 'text',
      }))
    },
  }],
  banner: { js: `/* Generated from src/ by npm run build. Third-party licenses in THIRD-PARTY-NOTICES.txt. */
window.__ModuleLoader__.load({id:'dsh-finance-console',factory(require){
const module={exports:{}}, React=require('react');` },
  footer: { js: 'return module.exports;\n}});' },
})
// Include only libraries that contributed bytes to the browser module.
const inputs = Object.values(metafile.outputs)[0].inputs
const packages = new Set()
for (const [file, stats] of Object.entries(inputs)) {
  const dir = file.match(/^(.*node_modules\/(?:@[^/]+\/)?[^/]+)\//)?.[1]
  if (dir && stats.bytesInOutput) packages.add(dir)
}
const notices = new Map()
for (const dir of [...packages].sort()) {
  const name = (await readdir(dir)).find(f => /^licen[cs]e(\..+)?$/i.test(f))
  if (!name) throw new Error('Missing license in ' + dir)
  const license = (await readFile(dir + '/' + name, 'utf8')).trim().replaceAll('\r\n','\n')
  const names = notices.get(license) || []
  names.push(dir.split('node_modules/').at(-1))
  notices.set(license,names)
}
const docs = [...notices].map(([license,names]) => names.join(', ') + '\n\n' + license).join('\n\n---\n\n') + '\n'
// The bundled scroll-lock stylesheet contains space-only lines.
const client = outputFiles[0].text.replaceAll('\r\n','\n').replace(/^[ \t]+$/gm,'')
for (const [file, content] of [['client.js',client],['THIRD-PARTY-NOTICES.txt',docs]]) {
  if (process.argv.includes('--check')) {
    if ((await readFile(file, 'utf8')).replaceAll('\r\n', '\n') !== content) throw new Error(file + ' 已过期，请运行 npm run build')
  } else {
    await writeFile(file,content)
  }
}
