"use client";
import { useEffect, useRef, useState } from "react";
export function SpeakingRecorder({prompt,disabled,onClip}:{prompt:{seconds:number;prep:number};disabled:boolean;onClip:(clip:Blob|null)=>void}) {
 const [phase,setPhase]=useState("Ready"),[remaining,setRemaining]=useState(0),[preview,setPreview]=useState(""),[error,setError]=useState("");
 const stream=useRef<MediaStream|null>(null),recorder=useRef<MediaRecorder|null>(null),timer=useRef<ReturnType<typeof setInterval>|null>(null),alive=useRef(true);
 function stopTimer(){if(timer.current)clearInterval(timer.current);}
 function release(){stream.current?.getTracks().forEach(track=>track.stop());stream.current=null;}
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;stopTimer();if(recorder.current?.state==="recording")recorder.current.stop();release();};},[]);
 useEffect(()=>()=>{if(preview)URL.revokeObjectURL(preview);},[preview]);
 function countdown(seconds:number,done:()=>void){stopTimer();const end=Date.now()+seconds*1000;setRemaining(seconds);timer.current=setInterval(()=>{const left=Math.max(0,Math.ceil((end-Date.now())/1000));setRemaining(left);if(!left){stopTimer();done();}},150);}
 async function prepare(){setPhase("Checking microphone");setError("");try{
  const mic=await navigator.mediaDevices.getUserMedia({audio:true});if(!alive.current){mic.getTracks().forEach(t=>t.stop());return;}stream.current=mic;
  const mime=["audio/webm;codecs=opus","audio/mp4"].find(type=>MediaRecorder.isTypeSupported(type));
  if(!mime)throw Error("This browser cannot record a supported audio format.");
  const rec=new MediaRecorder(mic,{mimeType:mime});recorder.current=rec;
  const chunks:BlobPart[]=[];rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
  rec.onstop=()=>{stopTimer();release();if(!alive.current)return;const blob=new Blob(chunks,{type:mime});setPhase("Ready");if(!blob.size||blob.size>10485760){setError("Record again. The file must be under 10 MB.");return;}onClip(blob);setPreview(URL.createObjectURL(blob));};
  onClip(null);setPreview("");setPhase("Preparing");
  countdown(prompt.prep,()=>{try{rec.start();setPhase("Recording");countdown(prompt.seconds,()=>{if(rec.state==="recording")rec.stop();});}catch{release();setPhase("Ready");setError("Recording could not start.");}});
 }catch(e){release();if(alive.current){setPhase("Ready");setError((e as Error).name==="NotAllowedError"?"Allow microphone access in your browser and try again.":(e as Error).message);}}}
 return <div><p>{prompt.prep}s preparation · {prompt.seconds}s response</p><button disabled={disabled||phase!=="Ready"} onClick={prepare}>{preview?"Record again":"Check microphone and start"}</button>
 {phase==="Recording"&&<button onClick={()=>recorder.current?.stop()}>Stop recording</button>}<span role="status">{phase}{phase==="Recording"||phase==="Preparing"?" · "+remaining+"s":""}</span>
 {preview&&<audio controls src={preview}/>}<p role="alert">{error}</p></div>;
}
