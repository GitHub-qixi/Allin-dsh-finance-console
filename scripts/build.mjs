import { build } from 'esbuild'
import { readFile, writeFile } from 'node:fs/promises'

// DSH loads a single module factory and supplies its own copy of React.
const license = await readFile('node_modules/lucide-react/LICENSE', 'utf8')
const { outputFiles } = await build({
  entryPoints: ['src/index.jsx'], bundle: true, format: 'cjs', external: ['react'],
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
  banner: { js: `/* Generated from src/ by npm run build. Includes icons from lucide-react.
${license.trim()}
*/
window.__ModuleLoader__.load({id:'dsh-finance-console',factory(require){
const module={exports:{}}, React=require('react');` },
  footer: { js: 'return module.exports;\n}});' },
})
const content = outputFiles[0].text.replaceAll('\r\n', '\n')
if (process.argv.includes('--check')) {
  if ((await readFile('client.js', 'utf8')).replaceAll('\r\n', '\n') !== content) {
    throw new Error('client.js 已过期，请运行 npm run build')
  }
} else await writeFile('client.js', content)
