import {invoke} from '@tauri-apps/api/core'
import React,{useEffect,useState} from 'react'
import {compare,Point,report,Run,summarize,watts} from './compare'
const date=(t:number)=>new Date(t*1000).toLocaleString()
export function History({time,page}:{time:number,page:number}){
const [points,set]=useState<Point[]>([]),[days,retain]=useState(7),[error,fail]=useState(''),[before,older]=useState<number>(),[runs,save]=useState<Run[]>(JSON.parse(localStorage.runs||'[]')),[start,begin]=useState<number>(+localStorage.start||0)
async function load(days?:number){try{const r=await invoke<{entries:string[],days:number}>('history',{days,before});set(r.entries.map(s=>JSON.parse(s)));retain(r.days)}catch(e){fail(String(e))}}
useEffect(()=>{load()},[time,before])
useEffect(()=>{if(start&&points.length&&points[0].time>=start+300){
const batch=points.filter(x=>x.time>=start).reverse()
const next=[summarize(batch),...runs].slice(0,40);localStorage.runs=JSON.stringify(next);save(next);localStorage.start=0;begin(0)
}},[points,start])
if(error)return <p>{error}</p>
if(page===9)return <section>History retention <select value={days} onChange={e=>load(+e.target.value)}>{[1,3,7,30].map(n=><option key={n} value={n}>{n} days</option>)}</select><p>Up to 60,000 samples. Cleanup runs at the next scan. Experiment summaries are kept separately.</p></section>
if(page===7)return <>
<p>Unplug and hold brightness and workload steady. Keep this view open for five minutes. Change one thing manually before recording the second run.</p>
<button onClick={()=>{const t=start?0:Math.ceil(Date.now()/1000);localStorage.start=t;begin(t)}}>{start?'Cancel · '+Math.max(0,start+300-time)+' s remaining':runs.length%2?'Record after change':'Record baseline'}</button>
{!start&&<button onClick={()=>{save([]);localStorage.runs='[]'}}>Clear saved runs</button>}
{runs.map((b,i)=>{const a=runs[i+1];const pair=(runs.length-i)%2===0;return <section key={b.start}><small>{pair?'After':'Baseline'} · {date(b.start)} · {b.duration}s</small>
<h2>{b.power??'—'} W · {b.cpu??'—'}% CPU</h2>
{Object.entries(b.gpu).map(([k,v])=><p key={k}>{k.replace('State','active')} {v??'—'}%</p>)}
{pair&&a&&<><p>{compare(a,b).comparable?'Matched by basic checks':'Weak comparison · check charging, duration, sampling gaps, brightness and workload'} · Δ {compare(a,b).changeW??'—'} W · estimated Δ {compare(a,b).hoursDifference??'—'} h. Association only.</p>
{['md','csv','json'].map(f=><button key={f} onClick={()=>invoke('export_report',{content:report(a,b,f),format:f}).then(v=>alert(String(v))).catch(e=>fail(String(e)))}>Save .{f}</button>)}</>}</section>})}</>
const list=page===4?points.filter(x=>Object.keys(x).some(k=>k.startsWith('Sleep'))):points
return <><p>{page===4?'Detected sleep intervals in this history page':'Most recent first · discharge and CPU · expand for battery and graphics events'}</p>
<button disabled={!before} onClick={()=>older(undefined)}>Latest</button><button disabled={points.length<600} onClick={()=>older(points.at(-1)?.time)}>Older samples</button>
{!list.length&&<p>No recorded intervals on this page.</p>}
{list.map(p=><details key={p.time}><summary>{date(p.time)} <b>{watts(p)?.toFixed(2)??'—'} W · {p.cpu??'—'}% CPU</b></summary>{Object.entries(p).map(([k,v])=><div key={k}>{k}　{v}</div>)}</details>)}</>}
