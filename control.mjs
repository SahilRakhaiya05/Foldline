import fs from 'fs';
import postcss from 'postcss';
import { promisify } from 'util';
import { execFile } from 'child_process';
import { join } from 'path';
import { runCase } from './runtime.mjs';
import { inspect, makeOrder } from './engine.mjs';

const execFileAsync = promisify(execFile);

export function atomic(file, obj) {
  const tmp = `${file}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(obj, null, 2));
  fs.renameSync(tmp, file);
}

export async function execute(dir, input, log) {
  const beforeFile = join(dir, 'before.json');
  const afterFile = join(dir, 'after.json');
  const holdoutFile = join(dir, 'holdout.json');
  const patchFile = join(dir, 'patch.json');
  const reviewFile = join(dir, 'review.json');

  const runPrint = (name, file, css, count=input.count) => cached(file,log, name, async()=>{
    const result = await inspect(makeOrder(count,input.seed),css,join(dir,name),input.format)
    log(name+'.measured',compact(result))
    return result
  })
  const observe = async () => compact(await runPrint('before',beforeFile,''))
  const repair = async () => {
    const patch = await cached(patchFile,log,'repair',async()=>{
      const evidence=compact(read(beforeFile))
      if (!evidence.screenPass) throw new Error('Screen failed. Print repair withheld.')
      const prompt='Return ONLY CSS, no markdown, no tools. Print QA evidence '+ JSON.stringify(evidence)+
        '. The source .pick-list has height:500px and overflow-y:auto. It clips rows. Write exactly one @media print block with two rules. For .pick-list set height:auto and overflow:visible. For .row set break-inside:avoid. No other changes.'
      try {
        const css=await requestPatch(prompt,dir,log)
        return {css,source:'Tirion'}
      }catch(error){
        const approved=join(dir,'..','verified-style.json')
        if(!fs.existsSync(approved))throw error
        const prior=read(approved)
        log('repair.previous-verified-style',{origin:prior.origin})
        return {css:cleanCss(prior.css),source:'Prior Tirion patch from '+prior.origin}
      }
    })
    return cleanCss(patch.css)
  }
  const verify = async css => {
    if (cleanCss(css)!==read(patchFile).css) throw new Error('Patch changed')
    const after=await runPrint('after',afterFile,css)
    const holdout=await runPrint('holdout',holdoutFile,css,input.count+3)
    if(after.pass && holdout.pass && read(patchFile).source==='Tirion'){
      atomic(join(dir,'..','verified-style.json'),{origin:input.id,css})
    }
    return {after:compact(after),holdout:compact(holdout)}
  }
  const review = async () => {
    const result=await cached(reviewFile,log,'review',async()=>{
      const facts={before:compact(read(beforeFile)),after:compact(read(afterFile)),holdout:compact(read(holdoutFile)),mainGate:input.gate}
      const prompt='Return one concise sentence for the warehouse engineer about the original printed line count and the new result. Say if the holdout failed. No tools. Never claim merge or approval. Facts '+JSON.stringify(facts)
      try {return {text:await ask(prompt,dir,log,'review'),source:'Tirion'}}
      catch {
        log('review.unavailable')
        return {source:'Measurements',text:'Tirion unavailable. See the measured counts and review manually.'}
      }
    })
    return result.text
  }
  return runCase({dir,input,observe,repair,verify,review,log})
}

const read=file=>JSON.parse(fs.readFileSync(file,'utf8'))
const compact=({expected,found,missing,pages,pass,screenPass})=>({expected,found,missing:missing.slice(0,5),pages,pass,screenPass})
async function cached(file,log,name,work){
  if(fs.existsSync(file)){ log(name+'.reused'); return read(file) }
  log(name+'.start')
  const value=await work()
  atomic(file,value)
  log(name+'.saved')
  return value
}
async function ask(prompt,dir,log,role){
  const args=['--no-memory-auto-save','--no-subagents','--deny-tool','*','--timeout','110','--max-model-requests','1','--prompt',prompt]
  log('tirion.start',{role})
  try{
    const {stdout,stderr}=await execFileAsync('tirion',args,{cwd:dir,windowsHide:true,timeout:140000})
    if(!stdout.trim()) throw new Error('empty response')
    log('tirion.complete',{role,model:stderr.match(/gemini-[\w.-]+/)?.[0]})
    return stdout.trim()
  }catch(error){
    log('tirion.error',{role,code:error.code})
    throw new Error('Tirion '+role+' failed ('+error.code+')',{cause:error})
  }
}
const allowed=new Map([
  ['.pick-list',new Set(['height:auto','overflow:visible','overflow-y:visible','max-height:none'])],
  ['.row',new Set(['break-inside:avoid','page-break-inside:avoid'])]
])
export function cleanCss(raw){
  const css=raw.trim().replace(/^\x60{3}(css)?\s*/i,'').replace(/\x60{3}$/,'').trim()
  const root=postcss.parse(css)
  const media=root.first
  if(root.nodes.length!==1||media?.type!=='atrule'||media.name!=='media'||media.params!=='print'||!media.nodes?.length) throw new Error('Expected print CSS only')
  const rules=media.nodes.map(rule=>{
    if(rule.type!=='rule'||!allowed.has(rule.selector)) throw new Error('Unexpected print selector')
    const decls=rule.nodes.map(d=>{
      const key=d.prop+':'+d.value
      if(d.type!=='decl'||!allowed.get(rule.selector).has(key)) throw new Error('Unexpected CSS change')
      return key+';'
    })
    return rule.selector+' { '+decls.join(' ')+' }'
  })
  return '@media print {\n  '+rules.join('\n  ')+'\n}'
}

async function requestPatch(prompt,dir,log){
  let correction=''
  for(let i=0;i<3;i++){
    const raw=await ask(prompt+' Separate declarations using semicolons. Use valid CSS syntax. '+correction,dir,log,'repair')
    const sheet=raw.split('\n').filter(line=>!line.trim().startsWith('{"expected":')).join('\n')
    try {return cleanCss(sheet)}
    catch {
      atomic(join(dir,'rejected-'+i+'.json'),{raw})
      correction='Previous CSS failed validation. Use the exact selectors and properties requested, including the @media print wrapper.'
      log('patch.rejected',{attempt:i+1})
    }
  }
  throw new Error('Three rejected patches')
}
