// Turns the Expo web export into a folder the artifact host can serve:
// no "_" folders, every URL relative to wherever the page is mounted.
import fs from 'node:fs';
import path from 'node:path';

const src = new URL('../dist', import.meta.url).pathname;
const out = new URL('../artifact', import.meta.url).pathname;
fs.rmSync(out, { recursive: true, force: true });
fs.cpSync(src, out, { recursive: true });
fs.renameSync(path.join(out, '_expo'), path.join(out, 'app'));
fs.rmSync(path.join(out, 'metadata.json'), { force: true });

const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
for (const f of walk(path.join(out, 'app')).filter((f) => f.endsWith('.js'))) {
  let s = fs.readFileSync(f, 'utf8');
  const before = (s.match(/"\/assets\//g) || []).length;
  s = s.replaceAll('"/assets/', '(self.__VB||"/")+"assets/');
  s = s.replaceAll('"/_expo/', '(self.__VB||"/")+"app/');
  fs.writeFileSync(f, s);
  console.log(path.basename(f), 'asset urls rewritten:', before);
}

let html = fs.readFileSync(path.join(out, 'index.html'), 'utf8');
html = html
  .replace('<html lang="en">', '<html lang="es">')
  .replace('<meta httpEquiv="X-UA-Compatible" content="IE=edge" />', '')
  .replace('<title>VILTRUM</title>', `<title>VILTRUM</title>
    <meta name="claude:search" content="VILTRUM es una app de entrenamiento personal con estilo neomorfista: planificación semanal, registro de fuerza con series y descansos, temporizador de boxeo, HIIT, cardio, recuperación, progreso e historial. Es la versión web de vista previa de una app de iPhone, con superficies blancas en relieve y acentos en rojo.">
    <script>self.__VB = location.pathname.replace(/[^/]*$/, '');</script>
    <style>*{scrollbar-width:none}*::-webkit-scrollbar{width:0;height:0}body{background:#F4F4F5}</style>`)
  .replace('<link rel="icon" href="/favicon.ico"/>', '')
  .replace(/src="\/_expo\//, 'src="./app/')
  .replaceAll('href="/_expo/', 'href="./app/');
fs.writeFileSync(path.join(out, 'index.html'), html);
const files = walk(out);
console.log('files', files.length, 'bytes', files.reduce((a, f) => a + fs.statSync(f).size, 0));
console.log(files.filter((f) => /\/_|\/\./.test(f.replace(out, ''))));
