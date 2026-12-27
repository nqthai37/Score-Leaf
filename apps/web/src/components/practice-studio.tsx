"use client";
import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import catalog from "@/lib/productive/catalog.json";
import { PageHeading } from "./page-heading";
import { SpeakingRecorder } from "./speaking-recorder";
import { LocalGrade } from "./local-grade";
type Prompt = typeof catalog.prompts[number];
type Grade = {total:number; criteria:{criterionId:string;score:number;reason:string;evidence:string}[];strengths:string[];nextSteps:string[];exampleRevision:string};
type Row = {id:string;prompt_id:string;status:string;created_at:string;audio_path:string|null;audio_deleted:boolean;body:string|null;transcript:string|null;result:Grade|null};
const titles:Record<string,string>={email:"Email reply",essay:"Opinion essay",question:"Respond to a question",opinion:"Express an opinion"};
export function PracticeStudio({owner,skill,grading}:{owner:string;grading:boolean;skill:"writing"|"speaking"}) {
 const [db]=useState(createClient), prompts=catalog.prompts.filter(p=>p.skill===skill);
 const [selected,select]=useState(prompts[0]),[session,start]=useState(0),[rows,setRows]=useState<Row[]>([]),[notice,setNotice]=useState("");
 const [active,setActive]=useState<string|null>(null),[play,setPlay]=useState("");
 useEffect(()=>{if (!grading) return;
 let alive=true; async function load(){
   const {data,error}=await db.from("productive_submissions").select("id,prompt_id,status,created_at,body,transcript,audio_path,audio_deleted,result").in("prompt_id",prompts.map(p=>p.id)).order("created_at",{ascending:false}).limit(100);
   if(alive){if(error)setNotice(error.message);else setRows(data as Row[]);}
 } void load(); const timer=setInterval(load,4000);return()=>{alive=false;clearInterval(timer);};
 },[db,skill,session,grading]);
 const row=rows.find(r=>r.id===active);
 return <section className="studio">
 <PageHeading
   eyebrow="Practice studio"
   title={skill === "writing" ? "Writing practice" : "Speaking practice"}
   description={skill === "writing"
     ? "Choose a prompt. The timer starts when you begin writing."
     : "Choose a prompt, record your response and listen back."}
 />
 <label>Practice prompt<select value={selected.id} onChange={e=>{select(prompts.find(p=>p.id===e.target.value)!);start(session+1);}}>{prompts.map(p=><option key={p.id} value={p.id}>{titles[p.kind]} · {p.id.split("-")[1]}</option>)}</select></label>
 <Exercise grading={grading} key={selected.id+session} prompt={selected} owner={owner} onSaved={id=>{setNotice("Submitted for grading.");setActive(id);setPlay("");start(session+1);}}/>
 {grading && <>
 <p role="status">{notice}</p><h2>Submission history</h2>
 {rows.length===0 && <p>No submissions yet.</p>}
 {rows.map(r=><button key={r.id} onClick={()=>{setActive(r.id);setPlay("");}}>{titles[catalog.prompts.find(p=>p.id===r.prompt_id)!.kind]} · {new Date(r.created_at).toLocaleString()} · {r.status}</button>)}
 {row && <article><h2>{row.status}</h2><p>{catalog.prompts.find(p=>p.id===row.prompt_id)?.prompt}</p><p>{row.body??row.transcript}</p>
 {row.audio_path&&!row.audio_deleted && <button onClick={async()=>{const {data,error}=await db.storage.from("productive-audio").createSignedUrl(row.audio_path!,120);if(error)setNotice(error.message);else setPlay(data.signedUrl);}}>Listen to recording</button>}{play&&<audio controls src={play}/>}
 {row.result && <><h3>ScoreLeaf practice score · {row.result.total}/100</h3>{row.result.criteria.map(c=><p key={c.criterionId}><strong>{c.criterionId} · {c.score}/4</strong><br/>{c.reason} <q>{c.evidence}</q></p>)}<h3>Strengths</h3><ul>{row.result.strengths.map((s,i)=><li key={i}>{s}</li>)}</ul><h3>Next steps</h3><ul>{row.result.nextSteps.map((s,i)=><li key={i}>{s}</li>)}</ul><p>{row.result.exampleRevision}</p></>}
 {skill==="speaking"&&<p>Pronunciation, stress and intonation: Not assessed.</p>}
 <button onClick={()=>{select(prompts.find(p=>p.id===row.prompt_id)!);start(session+1);window.scrollTo(0,0);}}>Try again</button>
 <button onClick={async()=>{if(!confirm("Delete this submission and its recording?"))return;const {error}=await db.rpc("delete_productive",{p_id:row.id});setNotice(error?.message??"Deletion requested.");setActive(null);setPlay("");}}>Delete submission</button></article>}
 </>}
 </section>;
}
function Exercise({owner,prompt,onSaved,grading}:{owner:string;grading:boolean;prompt:Prompt;onSaved:(id:string)=>void}) {
 const [db]=useState(createClient), [body,setBody]=useState(""),[clip,setClip]=useState<Blob|null>(null),[busy,setBusy]=useState(false),[error,report]=useState("");
 const key="scoreleaf-draft-"+owner+"-"+prompt.id, id=useRef(""),uploaded=useRef(false);
 const [deadline,setDeadline]=useState(0),[seconds,setSeconds]=useState(prompt.seconds);
 useEffect(()=>{if(prompt.skill==="writing") {setBody(localStorage.getItem(key)??"");const saved=Number(localStorage.getItem(key+"-end"));if(saved>0)setDeadline(saved);}},[key,prompt]);
 useEffect(()=>{if(!deadline)return;const tick=()=>setSeconds(Math.max(0,Math.ceil((deadline-Date.now())/1000)));tick();const t=setInterval(tick,500);return()=>clearInterval(t);},[deadline]);
 const count=body.trim()?body.trim().split(/\s+/).length:0;
 async function submit(){
  if (!grading || busy) return;
  setBusy(true);report("");
  try{
   if(!id.current)id.current=crypto.randomUUID();
   if(clip&&!uploaded.current){
    const {error}=await db.storage.from("productive-audio").upload(owner+"/"+id.current,clip,{contentType:clip.type.split(";")[0],upsert:false});
    if(error && String((error as {statusCode?:string}).statusCode)!=="409")throw error;uploaded.current=true;
   }
   const {error}=await db.rpc("submit_productive",{p_id:id.current,p_prompt:prompt.id,p_body:prompt.skill==="writing"?body:null});
   if(error)throw error;
   localStorage.removeItem(key);localStorage.removeItem(key+"-end");onSaved(id.current);
  }catch(e){report((e as Error).message);}finally{setBusy(false);}
 }
 return <article><h2>{titles[prompt.kind]}</h2><p>{prompt.prompt}</p>
 {prompt.skill==="writing"?<><label>Your response<textarea rows={10} maxLength={30000} value={body} disabled={busy} onChange={e=>{setBody(e.target.value);localStorage.setItem(key,e.target.value);if(!deadline){const end=Date.now()+prompt.seconds*1000;setDeadline(end);localStorage.setItem(key+"-end",String(end));}}}/></label><small>{count} / 1500 words · {seconds?Math.floor(seconds/60)+"m "+seconds%60+"s":"Time is up"}</small></>:<SpeakingRecorder prompt={prompt} disabled={busy} onClip={value=>{setClip(value);id.current="";uploaded.current=false;}}/>}
 <LocalGrade owner={owner} prompt={prompt} body={body} clip={clip} locked={busy}/>
 <details>
   <summary>Review your response</summary>
   {catalog.rubric[prompt.kind as keyof typeof catalog.rubric].map(([name, weight]) => (
     <p key={name}><strong>{name} ({weight}%)</strong><br />
       {catalog.anchors[name as keyof typeof catalog.anchors]}
     </p>
   ))}
 </details>
 {!grading && (prompt.skill === "writing" ? <>
   <p>Your draft is saved in this browser. Review it against the criteria above.</p>
   <button disabled={!body && !deadline} onClick={() => {
     if (body && !confirm("Clear your draft and restart the timer?")) return;
     localStorage.removeItem(key);
     localStorage.removeItem(key+"-end");
     setBody("");
     setDeadline(0);
     setSeconds(prompt.seconds);
   }}>Start over</button>
 </> : <p>Listen back before switching prompts. The recording stays on this page.</p>)}
 {grading && <>
 <p>{prompt.skill==="speaking"?"Your recording is private for up to 90 days. Its transcript is sent for AI grading.":"Your response is sent for AI grading."}</p>
 <button disabled={busy||(prompt.skill==="writing"?count===0||count>1500:!clip)} onClick={submit}>{busy?"Submitting…":"Submit for grading"}</button><p role="alert">{error}</p></>}</article>;
}
