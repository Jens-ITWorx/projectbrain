export const PROJECTBRAIN_ANALYSIS_WIDGET_URI = "ui://projectbrain/analysis-job-v1.html";
export const PROJECTBRAIN_ANALYSIS_WIDGET_MIME_TYPE = "text/html;profile=mcp-app";

export const PROJECTBRAIN_ANALYSIS_WIDGET_HTML = `<!doctype html>
<html lang="nl">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <style>
    :root{color-scheme:light dark;font-family:ui-sans-serif,system-ui,sans-serif}body{margin:0;padding:14px;background:transparent;color:CanvasText}.card{border:1px solid color-mix(in srgb,CanvasText 18%,transparent);border-radius:14px;padding:14px;background:Canvas}.top{display:flex;align-items:flex-start;justify-content:space-between;gap:12px}h1{font-size:16px;margin:0 0 4px}.muted{opacity:.68;font-size:12px}.badge{font-size:11px;font-weight:700;padding:4px 8px;border-radius:999px;background:color-mix(in srgb,#2563eb 15%,Canvas)}.bar{height:7px;border-radius:999px;background:color-mix(in srgb,CanvasText 10%,transparent);overflow:hidden;margin:14px 0 8px}.fill{height:100%;background:#2563eb;width:0;transition:width .2s}.stats{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:12px 0}.stat{padding:8px;border-radius:10px;background:color-mix(in srgb,CanvasText 5%,transparent)}.stat strong{display:block;font-size:15px}.actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}button{border:1px solid color-mix(in srgb,CanvasText 20%,transparent);background:Canvas;border-radius:9px;padding:7px 10px;color:inherit;cursor:pointer}button:disabled{opacity:.5;cursor:default}.results{display:grid;gap:7px;margin-top:12px}.result{font-size:12px;padding:8px;border-radius:9px;background:color-mix(in srgb,CanvasText 5%,transparent)}
  </style>
</head>
<body>
  <main class="card">
    <div class="top"><div><h1>Repositoryanalyse</h1><div id="id" class="muted">Job laden…</div></div><span id="status" class="badge">—</span></div>
    <div class="bar"><div id="fill" class="fill"></div></div>
    <div id="progress" class="muted">Nog geen voortgang ontvangen.</div>
    <div class="stats"><div class="stat"><strong id="done">0</strong><span class="muted">Afgerond</span></div><div class="stat"><strong id="findings">0</strong><span class="muted">Bevindingen</span></div><div class="stat"><strong id="failed">0</strong><span class="muted">Mislukt</span></div></div>
    <div id="summary" class="muted">ProjectBrain bewaart resultaten buiten deze chat.</div>
    <div class="actions"><button id="refresh">Status vernieuwen</button><button id="results">Eerste resultaten</button></div>
    <section id="resultList" class="results"></section>
  </main>
  <script>
    const pending=new Map();let nextId=1;let jobId;
    const el=id=>document.getElementById(id);
    const dataOf=value=>value?.structuredContent??value?.result?.structuredContent??value;
    function render(value){const data=dataOf(value)||{};const job=data.job||data;if(!job?.id)return;jobId=job.id;const total=Number(job.progressTotal||0),done=Number(job.progressCurrent||0),summary=job.summaryJson||{};el('id').textContent='Job '+job.id;el('status').textContent=job.status||'—';el('fill').style.width=(total?Math.min(100,done/total*100):0)+'%';el('progress').textContent=done+' van '+total+' repositories verwerkt';el('done').textContent=done;el('findings').textContent=summary.findingCount??0;el('failed').textContent=summary.failed??0;el('summary').textContent=job.summaryText||'Analyse staat in de wachtrij.';}
    function call(name,args){if(window.openai?.callTool)return window.openai.callTool(name,args);const id=nextId++;window.parent.postMessage({jsonrpc:'2.0',id,method:'tools/call',params:{name,arguments:args}},'*');return new Promise((resolve,reject)=>pending.set(id,{resolve,reject}));}
    async function callCompatible(publicName,upstreamName,args){try{return await call(publicName,args);}catch{return call(upstreamName,args);}}
    window.addEventListener('message',event=>{if(event.source!==window.parent)return;const message=event.data;if(!message||message.jsonrpc!=='2.0')return;if(message.id!==undefined&&pending.has(message.id)){const waiter=pending.get(message.id);pending.delete(message.id);message.error?waiter.reject(message.error):waiter.resolve(message.result);return;}if(message.method==='ui/notifications/tool-result')render(message.params);if(message.method==='openai:set_globals')render(message.params?.globals?.toolOutput??message.params?.toolOutput);},{passive:true});
    el('refresh').onclick=async()=>{if(!jobId)return;el('refresh').disabled=true;try{const value=await callCompatible('projectbrain.analysis.status','get_analysis_job',{job_id:jobId});render(value);}finally{el('refresh').disabled=false;}};
    el('results').onclick=async()=>{if(!jobId)return;el('results').disabled=true;try{const value=dataOf(await callCompatible('projectbrain.analysis.results','get_analysis_job_results',{job_id:jobId,page_size:5,character_budget:12000}))||{};const items=value.items||[];el('resultList').replaceChildren(...items.map(item=>{const node=document.createElement('div');node.className='result';node.textContent=(item.repository||'Repository')+' — '+(item.summary||item.status||'onbekend');return node;}));}finally{el('results').disabled=false;}};
    let attempts=0;const hydrate=()=>{const output=window.openai?.toolOutput;if(output){render(output);return;}if(++attempts<50)setTimeout(hydrate,100);};hydrate();
  </script>
</body>
</html>`;
