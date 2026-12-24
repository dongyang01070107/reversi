import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
const files = new Map([
  ['/', ['index.html','text/html; charset=utf-8']],
  ['/index.html', ['index.html','text/html; charset=utf-8']],
  ['/style.css', ['style.css','text/css; charset=utf-8']],
  ['/ui.js', ['ui.js','text/javascript; charset=utf-8']],
  ['/game.js', ['game.js','text/javascript; charset=utf-8']],
  ['/net.js', ['net.js','text/javascript; charset=utf-8']]
]);
createServer(async (req,res) => {
  const entry = files.get(new URL(req.url,'http://localhost').pathname);
  if (!entry) { res.writeHead(404).end(); return; }
  try {
    const data = await readFile(new URL(entry[0],import.meta.url));
    res.writeHead(200,{'Content-Type':entry[1]}).end(data);
  } catch { res.writeHead(500).end(); }
}).listen(Number(process.env.PORT || 4173),'127.0.0.1', () => console.log('Preview: http://127.0.0.1:' + (process.env.PORT || 4173)));
