import {mkdirSync,readFileSync,appendFileSync,existsSync,writeFileSync,unlinkSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {setTimeout as wait} from 'node:timers/promises'
import {execFileSync} from 'node:child_process'
import {execute,atomic} from './control.mjs'
import {readGate} from './gate.mjs'

const now=()=>new Date().toISOString()
const load=file=>JSON.parse(readFileSync(file,'utf8'))
const revision=()=>execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8',windowsHide:true}).trim()
const [mode='demo',given]=process.argv.slice(2)
if(!['demo','night','resume'].includes(mode)||mode==='resume'&&!given) throw new Error('Use demo, night, or resume RUN_ID')
const id=given||mode+'-'+now().replace(/\D/g,'')
if(!/^[a-zA-Z0-9_-]{1,64}$/.test(id))throw new Error('Invalid run ID')
const root=resolve('runs',id)
mkdirSync(root,{recursive:true})
const file=join(root,'manifest.json')
const lock=join(root,'runner.pid')
function log(event,details={}){
  const line=JSON.stringify({at:now(),event,...details})
  appendFileSync(join(root,'events.jsonl'),line+'\n',{flush:true})
  console.log(line)
}
function acquire(){
  if(existsSync(lock)){
    const pid=Number(readFileSync(lock,'utf8'))
    try {process.kill(pid,0);throw new Error('Run already active')}
    catch(e){if(e.code!=='ESRCH') throw e}
    unlinkSync(lock)
  }
  writeFileSync(lock,String(process.pid),{flag:'wx'})
}
function plan(){
  if(mode==='resume')return load(file)
  if(existsSync(file))throw new Error('ID exists. Use resume.')
  const queue=Array.from({length:mode==='night'?38:1},(_,i)=>({
    id:'C'+String(i+1).padStart(3,'0'),count:mode==='demo'?25:16+(i*23)%71,
    seed:i+1,format:i%2===0?'A4':'Letter'
  }))
  const m={id,mode,started:now(),revision:revision(),queue,gate:'PENDING'}
  atomic(file,m)
  return m
}
async function processCase(m,job,index){
  const dir=join(root,job.id)
  const done=join(dir,'done.json')
  if(existsSync(done))return
  const due=Date.parse(m.started)+index*600000
  if(due>Date.now()){
    log('scheduled',{caseId:job.id,due:new Date(due).toISOString()})
    await wait(Math.max(0,due-Date.now()))
  }
  if(m.revision!==revision())throw new Error('Source revision changed')
  mkdirSync(dir,{recursive:true})
  const event=(name,fields)=>log(name,{caseId:job.id,...fields})
  const gate=await readGate(m.revision)
  m.gate=gate.status
  atomic(file,m)
  atomic(join(dir,'gate.json'),gate)
  event('sonar.checked',{status:gate.status,revision:gate.revision,issues:gate.issues?.length})
  const inputFile=join(dir,'input.json')
  const input=existsSync(inputFile)?load(inputFile):{...job,gate:gate.status}
  atomic(inputFile,input)
  await execute(dir,input,event)
  const after=load(join(dir,'after.json'))
  const holdout=load(join(dir,'holdout.json'))
  const verified=after.pass&&holdout.pass
  const result={at:now(),verified,found:after.found,expected:after.expected,decision:verified&&gate.status==='OK'?'REVIEW':'HOLD'}
  atomic(done,result)
  event('case.done',result)
}
async function run(){
  const m=plan()
  if(m.completed)throw new Error('This run already finished.')
  log(mode==='resume'?'run.resume':'run.start',{id,mode:m.mode,revision:m.revision,pid:process.pid})
  for(const [index,job] of m.queue.entries()){
    try{await processCase(m,job,index)}
    catch(err){
      log('case.failed',{caseId:job.id,message:err.message.slice(0,450)})
      if(m.mode==='demo'||m.revision!==revision())throw err
    }
  }
  m.completed=now()
  m.finished=m.queue.filter(j=>existsSync(join(root,j.id,'done.json'))).length
  atomic(file,m)
  log('run.end',{finished:m.finished,planned:m.queue.length,elapsedMs:Date.parse(m.completed)-Date.parse(m.started)})
}
acquire()
try{await run()}finally{unlinkSync(lock)}
