import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';


const PUBLIC_DIR = path.join(process.cwd(), 'public');
const RUNS_DIR = path.join(process.cwd(), 'runs');

const ALLOWED_FILES = new Set(['/index.html','/styles.css', '/dashboard.js']);

const MIME = {
  '.html':'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'application/javascript',
  '.json': 'application/json',
  '.png': 'image/png',
  '.pdf': 'application/pdf'
};


await fs.mkdir(RUNS_DIR,{recursive:true})
const read=async file=>JSON.parse(await fs.readFile(file,'utf8'))
async function caseData(dir,id,job){
  const folder=path.join(dir,job.id)
  const result={id:job.id,path:'/runs/'+id+'/'+job.id}
  for(const k of ['input','before','after','holdout','patch','review','done']){
    result[k]=await read(path.join(folder,k+'.json')).catch(()=>null)
    if(result[k]?.rows)delete result[k].rows
  }
  return result
}
async function getRun(id){
  const dir=path.join(RUNS_DIR,id)
  const m=await read(path.join(dir,'manifest.json'))
  const lines=await fs.readFile(path.join(dir,'events.jsonl'),'utf8')
  m.events=lines.trim().split('\n').slice(-30).map(l=>JSON.parse(l))
  m.cases=(await Promise.all(m.queue.map(j=>caseData(dir,id,j)))).filter(c=>c.input)
  return m
}
async function sendFile(res,file){
  const data=await fs.readFile(file)
  res.writeHead(200,{'Content-Type':MIME[path.extname(file)]})
  res.end(data)
}
const server = http.createServer(async (req, res) => {

  try{
    res.setHeader('Cache-Control','no-store')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Content-Security-Policy',"default-src 'self'; object-src 'none'; frame-ancestors 'none'")
    const url=new URL(req.url,'http://127.0.0.1:48125')
    const route=url.pathname==='/'?'/index.html':url.pathname
    if(ALLOWED_FILES.has(route))return await sendFile(res,path.join(PUBLIC_DIR,route))
    if(route==='/api/runs'){
      const dirs=await fs.readdir(RUNS_DIR)
      const runs=(await Promise.all(dirs.map(d=>getRun(d).catch(()=>null)))).filter(Boolean)
      runs.sort((a,b)=>new Date(b.started)-new Date(a.started))
      res.writeHead(200,{'Content-Type':'application/json'})
      return res.end(JSON.stringify(runs))
    }
    if(/^\/runs\/[\w-]+\/C\d{3}\/(before|after|holdout)\/(page-\d+\.png|screen\.png|print\.pdf|order\.json)$/.test(route)){
      return await sendFile(res,path.join(process.cwd(),route))
    }
  }catch(err){if(err.code!=='ENOENT')console.error(err.message)}
  res.writeHead(404)
  res.end()
})
server.listen(48125,'127.0.0.1',()=>console.log('Foldline http://127.0.0.1:48125'))

