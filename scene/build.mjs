import {build} from 'esbuild'
import fs from 'node:fs'
fs.mkdirSync('dist/assets/library',{recursive:true})
await build({entryPoints:['src/main.tsx'],bundle:true,jsx:'automatic',target:'es2022',format:'iife',outfile:'dist/app.js',define:{'import.meta.env.BASE_URL':'"/"','import.meta.env.DEV':'false','process.env.NODE_ENV':'"production"'},legalComments:'inline'})
for(const f of ['index.html','brand.svg'])fs.copyFileSync('src/'+f,'dist/'+f)
const css=['node_modules/@xyflow/react/dist/style.css','src/style.css','src/flat.css','src/flow.css','src/ifx/studio.css','src/still/still.css','pilot.css']
fs.writeFileSync('dist/style.css',css.map(p=>fs.readFileSync(p,'utf8')).join('\n'))
for(const [file,data] of Object.entries({'assets/library/manifest.json':{version:1,categories:[],themes:[],images:[],tilesets:[],maps:[]},'silhouettes.json':[],'strokes.json':{}}))
 fs.writeFileSync('dist/'+file,JSON.stringify(data))

await build({entryPoints:['generate.mjs'],bundle:true,platform:'node',format:'esm',outfile:'dist/generate.mjs'})
await import('./dist/generate.mjs')
