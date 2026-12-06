#!/usr/bin/env node
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import {spawn} from 'node:child_process';

const API=(process.env.EVEREST_HOSTING_API||'https://hosting.everestai.cloud').replace(/\/$/,'');
const TOKEN=process.env.EVEREST_AGENT_TOKEN||'';
const NODE_ID=process.env.EVEREST_NODE_ID||'';
const ROOT=path.resolve(process.env.EVEREST_WORKLOADS_DIR||'./workloads');
const MANIFEST=path.resolve(process.env.EVEREST_WORKLOADS_FILE||'./workloads.json');
const STATE=path.resolve(process.env.EVEREST_AGENT_STATE||'./agent-state.json');
const AGENT_ID=process.env.EVEREST_AGENT_ID||os.hostname();
const VERSION='0.1.1';
if(!TOKEN||!/^evh_[A-Za-z0-9_-]{40,}$/.test(TOKEN)){console.error('EVEREST_AGENT_TOKEN is missing or invalid');process.exit(1);}
if(!NODE_ID){console.error('EVEREST_NODE_ID is required');process.exit(1);}

function readJson(file,fallback){try{return JSON.parse(fs.readFileSync(file,'utf8'));}catch{return fallback;}}
function writeJson(file,value){const temp=file+'.tmp';fs.writeFileSync(temp,JSON.stringify(value,null,2),{mode:0o600});fs.renameSync(temp,file);}
function loadManifest(){
 const raw=readJson(MANIFEST,{});
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw new Error('Workload manifest must be a JSON object');
 return raw;
}
function safeWorkload(id){
 const item=loadManifest()[id];
 if(!item||!['nodejs','python'].includes(item.runtime))throw new Error('Instance is not installed on this host');
 const cwd=path.resolve(ROOT,String(item.directory||''));
 if(cwd!==ROOT&&!cwd.startsWith(ROOT+path.sep))throw new Error('Workload directory escapes the configured root');
 const entry=path.resolve(cwd,String(item.entrypoint||''));
 if(!entry.startsWith(cwd+path.sep)||!fs.existsSync(entry))throw new Error('Workload entrypoint is missing or outside its directory');
 if(!fs.statSync(entry).isFile())throw new Error('Workload entrypoint is not a file');
 const envFile=item.env_file?path.resolve(cwd,String(item.env_file)):null;
 if(envFile&&!envFile.startsWith(cwd+path.sep))throw new Error('Environment file escapes workload directory');
 return {id,runtime:item.runtime,cwd,entry,envFile};
}
function readEnv(file){
 if(!file)return {};
 if(!fs.existsSync(file))throw new Error('Workload environment file is unavailable');
 const result={};
 for(const line of fs.readFileSync(file,'utf8').split(/\r?\n/)){
  const trimmed=line.trim();if(!trimmed||trimmed.startsWith('#'))continue;
  const index=trimmed.indexOf('=');if(index<1)continue;
  const key=trimmed.slice(0,index).trim(),value=trimmed.slice(index+1).trim();
  if(!/^[A-Z_][A-Z0-9_]{0,63}$/.test(key)||['PATH','HOME','NODE_OPTIONS','LD_PRELOAD','LD_LIBRARY_PATH','EVEREST_AGENT_TOKEN'].includes(key))continue;
  result[key]=value.replace(/^(['"])(.*)\1$/,'$2');
 }
 return result;
}
function state(){return readJson(STATE,{});}
function saveState(next){writeJson(STATE,next);}
function processMatches(pid,entry){
 try{const cmd=fs.readFileSync('/proc/'+pid+'/cmdline','utf8').replaceAll('\0',' ');return cmd.includes(entry);}catch{return false;}
}
function isRunning(pid,entry){return Number.isInteger(pid)&&pid>1&&processMatches(pid,entry);}
async function stopWorkload(id){
 const current=state(),record=current[id];if(!record)return;
 const workload=safeWorkload(id);
 if(isRunning(record.pid,workload.entry)){
  try{process.kill(record.pid,'SIGTERM');}catch{}
  const until=Date.now()+8000;
  while(Date.now()<until&&isRunning(record.pid,workload.entry))await new Promise(r=>setTimeout(r,250));
  if(isRunning(record.pid,workload.entry)){try{process.kill(record.pid,'SIGKILL');}catch{}}
 }
 delete current[id];saveState(current);
}
async function startWorkload(id){
 const workload=safeWorkload(id),current=state(),existing=current[id];
 if(existing&&isRunning(existing.pid,workload.entry))return;
 if(existing){delete current[id];saveState(current);}
 fs.mkdirSync(path.join(workload.cwd,'logs'),{recursive:true,mode:0o700});
 const out=fs.openSync(path.join(workload.cwd,'logs','stdout.log'),'a',0o600);
 const err=fs.openSync(path.join(workload.cwd,'logs','stderr.log'),'a',0o600);
 const executable=workload.runtime==='nodejs'?process.execPath:(process.env.EVEREST_PYTHON_BIN||'python3');
 const childEnv={...process.env,...readEnv(workload.envFile)};
 for(const key of Object.keys(childEnv))if(key.startsWith('EVEREST_AGENT_')||key.startsWith('EVEREST_HOSTING_')||key.startsWith('EVEREST_WORKLOADS_'))delete childEnv[key];
 const child=spawn(executable,[workload.entry],{cwd:workload.cwd,env:childEnv,stdio:['ignore',out,err],detached:true});
 fs.closeSync(out);fs.closeSync(err);
 await new Promise((resolve,reject)=>{child.once('spawn',resolve);child.once('error',reject);});
 child.unref();
 current[id]={pid:child.pid,entry:workload.entry,runtime:workload.runtime,started_at:new Date().toISOString()};
 saveState(current);
 child.once('exit',()=>{const latest=state();if(latest[id]?.pid===child.pid){delete latest[id];saveState(latest);}});
}
async function execute(command){
 const id=String(command.instance_id||'');if(!/^[0-9a-f-]{36}$/i.test(id))throw new Error('Invalid instance ID');
 if(command.command==='deploy'||command.command==='start')return startWorkload(id);
 if(command.command==='stop')return stopWorkload(id);
 if(command.command==='restart'){await stopWorkload(id);return startWorkload(id);}
 if(command.command==='collect_logs')throw new Error('Log collection is not enabled on this agent version');
 throw new Error('Unsupported command');
}
async function api(route,body){
 const response=await fetch(API+route,{method:'POST',headers:{Authorization:'Bearer '+TOKEN,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(12000)});
 if(!response.ok)throw new Error('Control plane request failed: HTTP '+response.status);
 return response.json();
}
let previousCpu=os.cpus().map(c=>({...c.times}));
function cpuPercent(){
 const current=os.cpus().map(c=>c.times);let idle=0,total=0;
 for(let i=0;i<current.length;i++){const now=current[i],old=previousCpu[i]||now;idle+=now.idle-(old.idle||0);for(const key of Object.keys(now))total+=now[key]-(old[key]||0);}
 previousCpu=current.map(c=>({...c}));
 return total>0?Math.max(0,Math.min(100,Math.round((1-idle/total)*10000)/100)):0;
}
function readTemperatureC(){
 // Android/Linux thermal sysfs commonly exposes millidegrees Celsius.
 // Some devices deny access or expose vendor-specific values; report null then.
 const roots=['/sys/class/thermal','/sys/devices/virtual/thermal'];
 const readings=[];
 for(const root of roots){
  let entries;try{entries=fs.readdirSync(root);}catch{continue;}
  for(const name of entries){
   if(!/^thermal_zone\d+$/.test(name))continue;
   for(const filename of ['temp']){
    try{
     const raw=fs.readFileSync(path.join(root,name,filename),'utf8').trim();
     if(!/^-?\d+(?:\.\d+)?$/.test(raw))continue;
     const value=Number(raw),celsius=Math.abs(value)>1000?value/1000:value;
     if(Number.isFinite(celsius)&&celsius>=-20&&celsius<=120)readings.push(celsius);
    }catch{}
   }
  }
 }
 return readings.length?Math.round(Math.max(...readings)*10)/10:null;
}
async function heartbeat(){
 const total=os.totalmem(),free=os.freemem(),current=state(),workloads=[];
 for(const id of Object.keys(loadManifest())){
  try{const workload=safeWorkload(id),record=current[id],running=Boolean(record&&isRunning(record.pid,workload.entry));workloads.push({instance_id:id,status:running?'running':'stopped'});if(record&&!running)delete current[id];}
  catch(error){console.error('Manifest entry skipped',id,error.message);}
 }
 saveState(current);
 return api('/api/agent/v1/heartbeat',{agent_instance_id:AGENT_ID,agent_version:VERSION,cpu_percent:cpuPercent(),memory_total_mb:Math.floor(total/1048576),memory_used_mb:Math.floor((total-free)/1048576),temperature_c:readTemperatureC(),active_instances:workloads.filter(x=>x.status==='running').length,workloads});
}
async function pollCommands(){
 const result=await api('/api/agent/v1/commands',{});
 for(const command of result.commands||[]){
  let success=true,error=null;
  try{await execute(command);}catch(e){success=false;error=String(e?.message||'Command failed').slice(0,1000);console.error('Command failed',command.id,error);}
  try{await api('/api/agent/v1/commands/'+encodeURIComponent(command.id)+'/complete',{success,error});}
  catch(e){console.error('Could not acknowledge command',command.id,e.message);}
 }
}
async function loop(){
 try{await heartbeat();}catch(e){console.error('Heartbeat:',e.message);}
 try{await pollCommands();}catch(e){console.error('Command poll:',e.message);}
}
console.log('Everest Host Agent '+VERSION+' starting for node '+NODE_ID);
await loop();
setInterval(loop,10000);
