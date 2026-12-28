'use client';

import React, {useEffect, useId, useRef, useState} from 'react';
import {Icon, Mark} from './icons';
import Timeline from './Timeline';
import {audioClips, splitItem, deleteItem, duplicateItem, makeId, timelineLength, liftVideo, clipGrade} from './timeline-tools';

const uid = () => Math.random().toString(36).slice(2, 10);
const initialStyle = {font:'Arial', weight:600, size:42, color:'#ffffff', background:'transparent', outline:0, shadow:0, x:6, y:9, align:'left', animation:'None'};
const demo = {
  name:'Kitchen Stories', source:'/demo.mp4', fileId:null, duration:18, sourceDuration:18,
  segments:[{id:'v1', in:0, out:18}],
  texts:[
    {id:'t1', text:'Pasta Picasso', start:0, end:18, kind:'title', style:{...initialStyle}},
    {id:'t2', text:'A dash of deliciousness and a whole lot of fun.', start:4, end:13, kind:'caption', style:{...initialStyle, font:'Arial', weight:500, size:32, x:50, y:87, align:'center', background:'#15171c'}}
  ], zoom:1, volume:100, ratio:'16:7'
};
const presets = {
  'Hype':{font:'Arial Black', weight:900, size:54, color:'#ffffff', background:'#6e42d5', animation:'Pop'},
  'Clean':{font:'Arial', weight:600, size:36, color:'#ffffff', background:'#15171c', animation:'None'},
  'Cinema':{font:'Georgia', weight:400, size:42, color:'#f4e6cf', background:'transparent', animation:'Fade'},
  'Neon':{font:'Arial', weight:800, size:44, color:'#67e8f9', background:'#16202d', animation:'Pop'}
};
const clock = (n, precise=false) => {
  const s = Math.max(0, n || 0), m = Math.floor(s/60), sec = Math.floor(s%60);
  return String(m).padStart(2,'0')+':'+String(sec).padStart(2,'0')+(precise ? '.'+String(Math.floor((s%1)*100)).padStart(2,'0') : '');
};
const length = timelineLength;
const FPS=30;
const timecode=t=>{
  const frames=Math.max(0,Math.floor(t*FPS+.0001));
  return String(Math.floor(frames/(FPS*60))).padStart(2,'0')+':'+String(Math.floor(frames/FPS)%60).padStart(2,'0')+':'+String(frames%FPS).padStart(2,'0');
};
function TimecodeInput({time,seek}) {
  const [editing,setEditing]=useState(false),[value,setValue]=useState('');
  const cancelled=useRef(false);
  const commit=()=>{
    const parts=value.trim().split(':').map(Number);
    if(!cancelled.current&&parts.length===3&&parts.every(n=>Number.isInteger(n)&&n>=0)&&parts[1]<60&&parts[2]<FPS)
      seek(parts[0]*60+parts[1]+parts[2]/FPS);
    cancelled.current=false;setEditing(false);
  };
  return <input className="timecode-input" aria-label="Go to timecode minutes seconds frames" value={editing?value:timecode(time)}
    onFocus={e=>{setValue(timecode(time));setEditing(true);e.target.select();}} onChange={e=>setValue(e.target.value)}
    onBlur={commit} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();if(e.key==='Escape'){cancelled.current=true;e.currentTarget.blur();}}}/>;
}
function locate(p, t) {
  let cursor=0;
  for (const s of p.segments) {
    const d=s.out-s.in;
    if (t < cursor+d) return {segment:s, source:s.in+Math.min(d,Math.max(0,t-cursor)), offset:cursor};
    cursor+=d;
  }
  const tail=Math.max(0,length(p)-cursor);
  if(tail>0||!p.segments.length)return {segment:{id:'empty-tail',gap:true,in:0,out:tail},source:0,offset:cursor};
  const last=p.segments[p.segments.length-1];
  return {segment:last,source:last.out,offset:cursor-(last.out-last.in)};
}
async function api(path, options={}) {
  const res=await fetch('/api'+path,options);
  if (!res.ok) {
    let message='Backend unavailable. Start the API and MongoDB to continue.';
    try { const body=await res.json(); if (typeof body.detail==='string') message=body.detail; } catch {}
    throw Error(message);
  }
  if (!(res.headers.get('content-type')||'').includes('application/json')) throw Error('Backend unavailable. Start the API and MongoDB to continue.');
  return res.json();
}
const json = data => ({method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
async function readJob(id) {
  for(let attempt=0;;attempt++) {
    try{return await api('/jobs/'+id);}
    catch(error){if(attempt>=4)throw error;await new Promise(r=>setTimeout(r,1000*(attempt+1)));}
  }
}
function IconButton({icon, label, onClick, active=false, disabled=false, children}) {
  return <button type="button" className={'icon-button '+(active?'active':'')} title={label} aria-label={label} onClick={onClick} disabled={disabled}><Icon name={icon}/>{children}</button>;
}
function Field({label,children}) {
  const id=useId();
  return <div className="field"><label htmlFor={id}>{label}</label>{React.isValidElement(children)?React.cloneElement(children,{id}):children}</div>;
}
function AudioPlayback({clip,time,playing,master}) {
  const ref=useRef(null);
  useEffect(()=>{
    const el=ref.current;if(!el)return;
    const active=time>=clip.start&&time<clip.start+clip.duration;
    el.volume=Math.max(0,Math.min(1,master/100*(clip.volume??100)/100));
    const target=clip.sourceIn+Math.max(0,time-clip.start);
    if(active&&Math.abs(el.currentTime-target)>.18) {try{el.currentTime=target;}catch{}}
    if(playing&&active) {if(el.paused)el.play().catch(()=>{});}
    else if(!el.paused)el.pause();
  },[clip,time,playing,master]);
  return <audio ref={ref} src={clip.source||('/api/files/'+clip.fileId)} preload="auto"/>;
}
function OverlayPlayback({clip,time,playing,selected,onSelect}) {
  const ref=useRef(null);
  const sync=()=>{
    const el=ref.current;if(!el||el.readyState<1)return;
    const target=clip.sourceIn+Math.max(0,time-clip.start);
    if(Math.abs(el.currentTime-target)>.18){try{el.currentTime=target;}catch{}}
    if(playing){if(el.paused)el.play().catch(()=>{});}else if(!el.paused)el.pause();
  };
  useEffect(sync,[clip,time,playing]);
  return <div className={'video-overlay '+(selected?'overlay-selected':'')} onPointerDown={e=>{e.stopPropagation();onSelect();}}
    style={{left:(clip.x??72)+'%',top:(clip.y??30)+'%',width:(clip.size??45)+'%',opacity:(clip.opacity??100)/100}}>
    <video ref={ref} src={clip.source} muted playsInline preload="auto" onLoadedMetadata={sync}/>
  </div>;
}

export default function Studio() {
  const [project,setProject]=useState(demo);
  const [selected,setSelected]=useState('t1');
  const [tab,setTab]=useState('Text');
  const [time,setTime]=useState(7);
  const [playing,setPlaying]=useState(false);
  const [modal,setModal]=useState('');
  const [toast,setToast]=useState('');
  const [ready,setReady]=useState(false);
  const [cursor,setCursor]=useState(null);
  const [aiRunning,setAiRunning]=useState(false);
  const [busy,setBusy]=useState(false);
  const [link,setLink]=useState('');
  const [importError,setImportError]=useState('');
  const [permission,setPermission]=useState(false);
  const [highlights,setHighlights]=useState([]);
  const [highlightJobId,setHighlightJobId]=useState('');
  const [job,setJob]=useState(null);
  const [exportUrl,setExportUrl]=useState('');
  const [history,setHistory]=useState([]);
  const [future,setFuture]=useState([]);
  const [scale,setScale]=useState(100);
  const [snapEnabled,setSnapEnabled]=useState(true);
  const [projects,setProjects]=useState([]);
  const [recentJobs,setRecentJobs]=useState([]);
  const [customPresets,setCustomPresets]=useState({});
  const [segmentId,setSegmentId]=useState('');
  const [trackSelection,setTrackSelection]=useState({kind:'title',id:'t1'});
  const [canvasWidth,setCanvasWidth]=useState(null);
  const video=useRef(null), file=useRef(null), audioFile=useRef(null), overlayFile=useRef(null), activeSegment=useRef(0), canvas=useRef(null), canvasWrap=useRef(null), dragging=useRef(null), timer=useRef(null);
  const duration=length(project);
  const current=project.texts.find(t=>t.id===selected);
  const style=current?.style || initialStyle;
  const selectedAudio=trackSelection?.kind==='audio'?audioClips(project).find(c=>c.id===trackSelection.id):null;
  const selectedOverlay=trackSelection?.kind==='overlay'?(project.videoLayers||[]).find(c=>c.id===trackSelection.id):null;
  const playLocation=locate(project,time), playSegment=playLocation.segment;
  const inGap=!!playSegment?.gap;
  const grade=clipGrade(playSegment);
  const clipDuration=Math.max(0,playSegment.out-playSegment.in);
  const elapsed=Math.max(0,time-playLocation.offset);
  const videoOpacity=Math.max(0,Math.min(1,playSegment.fadeIn?elapsed/playSegment.fadeIn:1,
    playSegment.fadeOut?(clipDuration-elapsed)/playSegment.fadeOut:1));
  const selectedVideo=trackSelection?.kind==='video'?project.segments.find(s=>s.id===trackSelection.id&&!s.gap):null;
  const updateVideo=patch=>{
    if(selectedVideo)change({...project,segments:project.segments.map(s=>s.id===selectedVideo.id?{...s,...patch}:s)});
  };
  const notify = msg => {setToast(msg); clearTimeout(timer.current); timer.current=setTimeout(()=>setToast(''),3500);};
  useEffect(()=>{
    try {
      const saved=JSON.parse(localStorage.getItem('hypecut-project')||'null');
      if (Array.isArray(saved?.segments) && saved?.texts) {
        setProject(saved);setTime(saved.source==='/demo.mp4'?Math.min(7,length(saved)):0);setSelected(saved.texts[0]?.id||'');
        const first=saved.texts[0];
        if(first){setTrackSelection({kind:first.kind,id:first.id});setTab(first.kind==='caption'?'Subtitles':'Text');}
        else {setTrackSelection({kind:'video',id:saved.segments.find(s=>!s.gap)?.id});setTab('Videos');}
      }
      setCustomPresets(JSON.parse(localStorage.getItem('hypecut-presets')||'{}'));
    } catch {}
    api('/presets').then(r=>setCustomPresets(p=>({...p,...r.presets}))).catch(()=>{});
    setReady(true);
  },[]);
  useEffect(()=>{
    const el=canvasWrap.current;
    if (!el) return;
    const observer=new ResizeObserver(()=>{
      const css=getComputedStyle(el);
      const w=el.clientWidth-parseFloat(css.paddingLeft)-parseFloat(css.paddingRight);
      const h=el.clientHeight-parseFloat(css.paddingTop)-parseFloat(css.paddingBottom);
      if (w>0 && h>0) setCanvasWidth(Math.min(w,h*16/7));
    });
    observer.observe(el);
    return ()=>observer.disconnect();
  },[]);
  useEffect(()=>{
    if (!ready) return;
    localStorage.setItem('hypecut-project',JSON.stringify(project));
    if (project.id) {
      const handle=setTimeout(()=>api('/projects/'+project.id,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(project)}).catch(()=>{}),700);
      return ()=>clearTimeout(handle);
    }
  },[project,ready]);
  const change = next => {
    setHistory(h=>[...h.slice(-49),project]); setFuture([]);
    setProject(typeof next==='function'?next(project):next); setExportUrl('');
  };
  const updateText = patch => {
    if (!current) return;
    change({...project,texts:project.texts.map(t=>t.id===selected?{...t,...patch}:t)});
  };
  const updateStyle = patch => updateText({style:{...style,...patch}});
  const undo = () => {
    if (!history.length) return;
    setFuture(f=>[project,...f]); setProject(history[history.length-1]); setHistory(h=>h.slice(0,-1)); setExportUrl('');
  };
  const redo = () => {
    if (!future.length) return;
    setHistory(h=>[...h,project]); setProject(future[0]); setFuture(f=>f.slice(1)); setExportUrl('');
  };
  const seek = t => {
    const n=Math.min(duration,Math.max(0,t)); setTime(n);
    const loc=locate(project,n);activeSegment.current=Math.max(0,project.segments.indexOf(loc.segment));
    if(video.current&&!loc.segment?.gap) video.current.currentTime=loc.source;
  };
  const togglePlay = () => {
    if (!video.current) return;
    if(duration<=0){notify('Add a clip to the timeline first.');return;}
    if (playing) {video.current.pause();setPlaying(false);}
    else {
      if (time>=duration-.05) seek(0);
      if(locate(project,time>=duration-.05?0:time).segment?.gap){setPlaying(true);return;}
      video.current.volume=project.volume/100*(playSegment.volume??100)/100;
      video.current.play().then(()=>setPlaying(true)).catch(()=>notify('Video could not be played.'));
    }
  };
  const stepFrame=n=>{video.current?.pause();setPlaying(false);seek((Math.round(time*FPS)+n)/FPS);};
  const advanceSegment = i => {
    const next=i+1;
    const offset=project.segments.slice(0,next).reduce((n,s)=>n+s.out-s.in,0);
    if(next>=project.segments.length){
      video.current?.pause();setTime(Math.min(offset,duration));
      if(offset>=duration-.001)setPlaying(false);
      return;
    }
    activeSegment.current=next;setTime(offset);
    if(project.segments[next].gap)video.current?.pause();
    else if(video.current){
      video.current.currentTime=project.segments[next].in;
      if(video.current.paused&&playing)video.current.play().catch(()=>setPlaying(false));
    }
  };
  const onVideoTime = () => {
    if (!playing || !video.current) return;
    const i=activeSegment.current,s=project.segments[i],t=video.current.currentTime;
    if(!s||s.gap)return;
    const offset=project.segments.slice(0,i).reduce((n,v)=>n+v.out-v.in,0);
    if(t<s.out-.025){setTime(offset+Math.max(0,t-s.in));return;}
    advanceSegment(i);
  };
  useEffect(()=>{
    const el=video.current;
    if(!playing||!el)return;
    if(!inGap){
      if(el.paused){el.currentTime=locate(project,time).source;el.play().catch(()=>setPlaying(false));}
      return;
    }
    el.pause();
    const loc=locate(project,time), start=time, began=performance.now();
    const end=loc.offset+loc.segment.out-loc.segment.in;
    let frame;
    const tick=()=>{
      const t=start+(performance.now()-began)/1000;
      if(t>=end){
        const index=project.segments.indexOf(loc.segment);
        if(index<0){setTime(duration);setPlaying(false);}
        else advanceSegment(index);
        return;
      }
      setTime(t);frame=requestAnimationFrame(tick);
    };
    frame=requestAnimationFrame(tick);
    return ()=>cancelAnimationFrame(frame);
  },[playing,inGap,project.segments]);
  const addText = (kind='title') => {
    const id=uid(), caption=kind==='caption';
    change({...project,texts:[...project.texts,{id,kind,text:caption?'New caption':'New title',start:time,end:Math.min(duration,time+5),style:{...initialStyle,y:caption?87:15,x:caption?50:8,align:caption?'center':'left',size:caption?32:42}}]});
    setSelected(id);setTrackSelection({kind,id});setTab(caption?'Subtitles':'Text');setModal('');
  };
  const remove = () => {
    const next=deleteItem(project,trackSelection);
    if(!next)return notify('Select a clip to delete.');
    change(next);setTrackSelection(null);setSelected('');
    notify('Clip deleted. Undo is available.');
  };
  const liftSelected=()=>{
    if(trackSelection?.kind!=='video')return;
    const next=liftVideo(project,trackSelection.id);
    if(next){change(next);setTrackSelection(null);notify('Video lifted. Timeline position preserved.');}
  };
  const selectTrack = s => {
    setTrackSelection(s);
    if(s.kind==='title'||s.kind==='caption'){setSelected(s.id);setTab(s.kind==='title'?'Text':'Subtitles');}
    else if(s.kind==='video'){setSegmentId(s.id);setTab('Videos');}
    else if(s.kind==='audio')setTab('Audio');
    else if(s.kind==='overlay')setTab('Videos');
  };
  const addOverlay=(media=null)=>{
    const source=media?.source||project.source;
    const sourceDuration=media?.duration||project.sourceDuration||project.duration;
    const loc=locate(project,time);
    const sourceIn=media?0:loc.segment?.gap?0:Math.min(loc.source,Math.max(0,sourceDuration-.12));
    const id=makeId(), clip={id,source,fileId:media?.fileId||project.fileId||null,name:media?.name||project.name,
      sourceIn,sourceDuration,start:time,duration:Math.min(8,sourceDuration-sourceIn),size:45,x:72,y:30,opacity:100};
    if(clip.duration<=0)return;
    change({...project,videoLayers:[...(project.videoLayers||[]),clip]});selectTrack({kind:'overlay',id});notify('Video overlay added.');
  };
  const uploadOverlay=async upload=>{
    if(!upload)return;
    setBusy(true);
    try{const form=new FormData();form.append('file',upload);addOverlay(await api('/media',{method:'POST',body:form}));}
    catch(e){notify(e.message);}finally{setBusy(false);}
  };
  const updateOverlay=patch=>{
    if(selectedOverlay)change({...project,videoLayers:project.videoLayers.map(c=>c.id===selectedOverlay.id?{...c,...patch}:c)});
  };
  const reorderOverlay=direction=>{
    const layers=[...(project.videoLayers||[])],i=layers.findIndex(c=>c.id===selectedOverlay?.id),j=i+direction;
    if(i<0||j<0||j>=layers.length)return;
    [layers[i],layers[j]]=[layers[j],layers[i]];change({...project,videoLayers:layers});
  };
  const splitSelected = () => {
    const next=splitItem(project,trackSelection,time);
    if(!next)return notify('Place the playhead inside the selected clip.');
    change(next);notify('Clip split at playhead.');
  };
  const duplicateSelected = () => {
    const result=duplicateItem(project,trackSelection);
    if(!result)return notify('Select a clip to duplicate.');
    change(result.project);selectTrack(result.selection);
  };
  const addAudio = async upload => {
    if(!upload)return;
    setBusy(true);
    try {
      const form=new FormData();form.append('file',upload);
      const a=await api('/audio',{method:'POST',body:form});
      const start=Math.min(time,Math.max(0,duration-.12));
      const clip={id:makeId(),fileId:a.fileId,source:a.source,name:a.name,sourceIn:0,sourceDuration:a.duration,
        start,duration:Math.min(a.duration,duration-start),volume:100};
      change({...project,audioClips:[...audioClips(project),clip]});
      selectTrack({kind:'audio',id:clip.id});setModal('');notify('Audio added at the playhead.');
    } catch(e){notify(e.message);}
    finally{setBusy(false);}
  };
  const updateAudio = patch => {
    if(!selectedAudio)return;
    change({...project,audioClips:audioClips(project).map(c=>c.id===selectedAudio.id?{...c,...patch}:c)});
  };
  useEffect(()=>{
    const loc=locate(project,Math.min(time,length(project)));
    activeSegment.current=Math.max(0,project.segments.indexOf(loc.segment));
    if(video.current&&video.current.readyState>=1)video.current.currentTime=loc.source;
    // A changed cut list needs a fresh playback position.
  },[project.segments,project.source]);
  useEffect(()=>{
    if(video.current)video.current.volume=Math.max(0,Math.min(1,project.volume/100*(playSegment?.volume??100)/100));
  },[project.volume,playSegment?.id,playSegment?.volume]);
  useEffect(()=>{
    const key=e=>{
      if (['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName) || modal) return;
      if (e.code==='Space'&&e.target.closest('button')) return;
      if (e.code==='Space') {e.preventDefault();togglePlay();}
      if (e.key==='ArrowLeft'||e.key==='ArrowRight') {
        e.preventDefault();video.current?.pause();setPlaying(false);
        seek((Math.round(time*FPS)+(e.key==='ArrowRight'?1:-1)*(e.shiftKey?10:1))/FPS);
      }
      if ((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='z') {e.preventDefault();e.shiftKey?redo():undo();}
      if ((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='y') {e.preventDefault();redo();}
      if (!e.metaKey&&!e.ctrlKey&&e.key.toLowerCase()==='s') {e.preventDefault();splitSelected();}
      if (e.key==='Delete'||e.key==='Backspace') {e.preventDefault();remove();}
    };
    window.addEventListener('keydown',key);return ()=>window.removeEventListener('keydown',key);
  });
  const openTab = name => {
    if (name==='Uploads') {setModal('import');return;}
    if (name==='AI Edit') {setModal('ai');return;}
    setTab(name);
    if (name==='Text'||name==='Subtitles') {
      const t=project.texts.find(t=>t.kind===(name==='Text'?'title':'caption'));
      setSelected(t?.id||'');setTrackSelection(t?{kind:t.kind,id:t.id}:null);
    }
    if(name==='Audio'){const c=audioClips(project)[0];setTrackSelection(c?{kind:'audio',id:c.id}:null);}
    if(name==='Videos'){const s=project.segments.find(v=>!v.gap);if(s){setSegmentId(s.id);setTrackSelection({kind:'video',id:s.id});}}
  };
  const applyPreset = name => {
    const p={...presets,...customPresets}[name];
    if (current && p) {updateStyle(p);notify(name+' style applied.');}
  };
  const savePreset = () => {
    const name=window.prompt('Preset name');
    if (!name?.trim() || !current) return;
    const p={...customPresets,[name.trim()]:style};
    setCustomPresets(p);localStorage.setItem('hypecut-presets',JSON.stringify(p));
    api('/presets',json({name:name.trim(),style})).catch(()=>{});notify('Style preset saved.');
  };
  const aiEdit = async () => {
    setModal('');setAiRunning(true);setPlaying(false);video.current?.pause();
    let plan={captionStyle:'Hype',titleStyle:'Hype',zoom:1.06,mode:'Preset'};
    try {plan=await api('/edit-plan',json(project));} catch {}
    const target=project.texts.find(t=>t.kind==='caption') || project.texts[0];
    const steps=[
      ['Canvas','Set 16:7 canvas',p=>({...p,ratio:'16:7'})],
      ['Subtitles','Style captions',p=>({...p,texts:p.texts.map(t=>t.kind==='caption'?{...t,style:{...t.style,...(presets[plan.captionStyle]||presets.Hype),size:36,x:50,y:87,align:'center'}}:t)})],
      ['Text','Style title',p=>({...p,texts:p.texts.map(t=>t.kind==='title'?{...t,style:{...t.style,...(presets[plan.titleStyle]||presets.Hype),background:'transparent',size:44}}:t)})],
      ['Effects','Add subtle zoom',p=>({...p,zoom:plan.zoom})]
    ];
    let next=project;
    setHistory(h=>[...h.slice(-49),project]);setFuture([]);
    for (const [panel,message,fn] of steps) {
      setTab(panel);
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      const target={Canvas:'.preview-head',Subtitles:'.caption-block',Text:'.panel-section .field',Effects:'.properties'}[panel];
      const rect=document.querySelector(target)?.getBoundingClientRect() || document.querySelector('.properties')?.getBoundingClientRect();
      setCursor({message,x:(rect?.left||70)+20,y:(rect?.top||64)+12});
      if (panel==='Subtitles'&&target) setSelected(target.id);
      next=fn(next);setProject(next);
      await new Promise(r=>setTimeout(r,700));
    }
    const title=next.texts.find(t=>t.kind==='title');
    setCursor(null);setAiRunning(false);setTab('Text');setSelected(title?.id||'');
    setTrackSelection(title?{kind:'title',id:title.id}:null);notify('AI edits applied. All settings are editable.');
  };
  const loadProject = data => {
    video.current?.pause();setProject(data);setHistory([]);setFuture([]);setTime(0);setPlaying(false);setSelected(data.texts[0]?.id||'');
    setTrackSelection(data.texts[0]?{kind:data.texts[0].kind,id:data.texts[0].id}:null);
    setTab(data.texts[0]?.kind==='caption'?'Subtitles':'Text');setExportUrl('');setModal('');
  };
  const watchImport=async (result,upload=false)=>{
      setJob(result);setModal('analysis');
      let status=result;
      while (status.status!=='done' && status.status!=='failed') {
        await new Promise(r=>setTimeout(r,1300));status=await readJob(result.id);setJob(status);
      }
      if(status.status==='failed') throw Error(status.error||'Analysis failed.');
      const found=status.highlights||[];
      setHighlights(found);setHighlightJobId(status.id);setJob(status);
      if(!upload&&found.length){
        try {
          const best=found[0];
          const p=await api('/jobs/'+status.id+'/project',json({start:best.start,end:best.end}));
          loadProject(p);notify('Best highlight opened. More clips are available in Highlights.');
        } catch {
          setModal('highlights');
        }
      } else setModal('highlights');
  };
  const importVideo = async (upload) => {
    setBusy(true);setJob(null);setHighlights([]);setImportError('');
    try {
      let result;
      if (upload) {
        const form=new FormData();form.append('file',upload);
        result=await api('/upload',{method:'POST',body:form});
      } else {
        if (!permission) throw Error('Confirm you have permission to process this video.');
        result=await api('/import',json({url:link.trim(),authorized:true}));
      }
      await watchImport(result,!!upload);
    } catch(e) {setImportError(e.message||'Import failed. Please try again.');setModal('import');}
    finally {setBusy(false);}
  };
  const showRecent=async()=>{
    try{const result=await api('/recent-imports');setRecentJobs(result.jobs||[]);setModal('recent');}
    catch(e){notify(e.message);}
  };
  const resumeImport=async id=>{
    setBusy(true);setHighlights([]);
    try{await watchImport(await readJob(id));}
    catch(e){setImportError(e.message);setModal('import');}
    finally{setBusy(false);}
  };
  const chooseHighlight = async h => {
    try {
      const p=await api('/jobs/'+highlightJobId+'/project',json({start:h.start,end:h.end}));
      loadProject(p);notify('Highlight opened in the editor.');
    } catch(e) {notify(e.message);}
  };
  const exportClip = async () => {
    setBusy(true);setJob(null);
    try {
      let p=project;
      if (!p.fileId) {
        const blob=await (await fetch(p.source)).blob();
        const form=new FormData();form.append('file',blob,'kitchen-stories.mp4');
        const imported=await api('/upload?analyze=false',{method:'POST',body:form});
        p={...p,fileId:imported.fileId,id:imported.projectId,source:'/api/files/'+imported.fileId};
      }
      const result=await api('/render',json(p));
      let status=result;setJob(result);
      while (status.status!=='done'&&status.status!=='failed') {
        await new Promise(r=>setTimeout(r,1200));status=await readJob(result.id);setJob(status);
      }
      if(status.status==='failed') throw Error(status.error||'Render failed.');
      setExportUrl('/api/files/'+status.fileId+'?download=1');notify('Export is ready.');
    } catch(e) {notify(e.message);}
    finally {setBusy(false);}
  };
  const showProjects = async () => {
    setModal('projects');
    try {const r=await api('/projects');setProjects(r.projects||[]);} catch {setProjects([]);}
  };
  const loadSaved = async id => {
    try {loadProject(await api('/projects/'+id));notify('Project opened.');}catch(e){notify(e.message);}
  };
  const moveText = e => {
    if (!dragging.current || !current || !canvas.current) return;
    const rect=canvas.current.getBoundingClientRect();
    if (dragging.current.mode==='resize') {
      const d=dragging.current;
      const size=Math.max(12,Math.min(160,Math.round(d.size+(e.clientX-d.x)*1920/rect.width/Math.max(2,current.text.length*.5))));
      setProject(p=>({...p,texts:p.texts.map(t=>t.id===selected?{...t,style:{...t.style,size}}:t)}));
      return;
    }
    const x=Math.max(0,Math.min(100,(e.clientX-rect.left)/rect.width*100));
    const y=Math.max(0,Math.min(100,(e.clientY-rect.top)/rect.height*100));
    setProject(p=>({...p,texts:p.texts.map(t=>t.id===selected?{...t,style:{...t.style,x,y}}:t)}));
  };
  const beginDrag = e => {
    e.stopPropagation();dragging.current={mode:'move'};setHistory(h=>[...h.slice(-49),project]);setFuture([]);e.currentTarget.setPointerCapture(e.pointerId);
  };
  const beginResize = e => {
    e.stopPropagation();dragging.current={mode:'resize',x:e.clientX,size:style.size};
    setHistory(h=>[...h.slice(-49),project]);setFuture([]);e.currentTarget.setPointerCapture(e.pointerId);
  };
  const stopDrag = () => {dragging.current=null;};
  const rail=[['Uploads','upload'],['Canvas','canvas'],['Text','text'],['Videos','video'],['Audio','audio'],['Subtitles','captions'],['AI Edit','spark']];
  const pct = t => Math.max(0,Math.min(100,t/Math.max(duration,.01)*100));
  const timelineSeek = e => {
    const r=e.currentTarget.getBoundingClientRect();seek((e.clientX-r.left)/r.width*duration);
  };
  return <main className="studio">
    <header className="topbar">
      <div className="brand"><Mark/><span>HypeCut <b>Studio</b></span></div>
      <div className="divider"/>
      <button className="project-switch" onClick={showProjects}><span className="project-name">{project.name}</span><Icon name="chevron" size={15}/></button>
      <div className="top-tools">
        <IconButton icon="pointer" label="Selection tool" active onClick={()=>setTab('Text')}/>
        <div className="divider"/>
        <IconButton icon="undo" label="Undo" onClick={undo} disabled={!history.length}/>
        <IconButton icon="redo" label="Redo" onClick={redo} disabled={!future.length}/>
      </div>
      <div className="top-actions">
        {highlights.length>0 && <button className="ai-button" onClick={()=>setModal('highlights')}><Icon name="layers" size={16}/>Highlights</button>}
        <button className="ai-button" onClick={()=>setModal('ai')} disabled={aiRunning}><Icon name="spark" size={17}/>{aiRunning?'AI editing…':'AI Edit'}</button>
        <button className="export-button" disabled={duration<=0} onClick={()=>setModal('export')}><Icon name="upload" size={17}/>Export</button>
      </div>
    </header>
    <div className="workspace">
      <nav className="rail" aria-label="Editor tools">
        <button className="add-button" title="Import video" onClick={()=>setModal('import')}><Icon name="plus" size={22}/></button>
        {rail.map(([name,icon])=><button key={name} className={'rail-item '+(tab===name?'selected':'')} onClick={()=>openTab(name)}><Icon name={icon} size={21}/><span>{name}</span></button>)}
        <button className="rail-bottom" onClick={showProjects} title="Projects"><Icon name="folder" size={21}/><span>Projects</span></button>
      </nav>
      <aside className="properties">
        <div className="panel-heading"><div><span className="eyebrow">PROPERTIES</span><h2>{tab}</h2></div><Icon name={tab==='Text'?'text':tab==='Subtitles'?'captions':'settings'} size={19}/></div>
        {(tab==='Text'||tab==='Subtitles') && <>
          <div className="panel-section">
            <div className="section-title">Layer <button className="tiny-button" onClick={()=>addText(tab==='Text'?'title':'caption')}><Icon name="plus" size={14}/> Add</button></div>
            <select value={current?.id||''} onChange={e=>{
              const t=project.texts.find(v=>v.id===e.target.value);
              setSelected(e.target.value);setTrackSelection(t?{kind:t.kind,id:t.id}:null);
            }}>
              <option value="">Select a layer</option>
              {project.texts.filter(t=>t.kind===(tab==='Text'?'title':'caption')).map(t=><option key={t.id} value={t.id}>{t.text.slice(0,30)}</option>)}
            </select>
          </div>
          {current && <><div className="panel-section">
            <div className="section-title">Text content</div>
            <textarea value={current.text} onChange={e=>updateText({text:e.target.value})} rows={2}/>
            <div className="field-grid timing-fields"><Field label="Start (sec)"><input type="number" min="0" max={current.end} step=".1" value={current.start} onChange={e=>updateText({start:Math.max(0,Math.min(current.end,+e.target.value))})}/></Field>
            <Field label="End (sec)"><input type="number" min={current.start} max={duration} step=".1" value={current.end} onChange={e=>updateText({end:Math.max(current.start,Math.min(duration,+e.target.value))})}/></Field></div>
          </div>
          <div className="panel-section">
            <div className="section-title">Typography</div>
            <Field label="Font family"><select value={style.font} onChange={e=>updateStyle({font:e.target.value})}>{['Arial','Arial Black','Georgia','Verdana','Trebuchet MS','Courier New'].map(f=><option key={f}>{f}</option>)}</select></Field>
            <div className="field-grid"><Field label="Weight"><select value={style.weight} onChange={e=>updateStyle({weight:+e.target.value})}><option value="400">Regular</option><option value="500">Medium</option><option value="600">Semibold</option><option value="700">Bold</option><option value="900">Heavy</option></select></Field>
            <Field label="Size"><input type="number" min="12" max="160" value={style.size} onChange={e=>updateStyle({size:+e.target.value})}/></Field></div>
            <div className="align-buttons">{[['left','alignL'],['center','alignC'],['right','alignR']].map(([a,i])=><IconButton key={a} icon={i} label={'Align '+a} active={style.align===a} onClick={()=>updateStyle({align:a,x:a==='left'?6:a==='center'?50:94})}/>)}
              <button className={'icon-button '+(style.italic?'active':'')} title="Italic" aria-label="Italic" onClick={()=>updateStyle({italic:!style.italic})}><i>I</i></button>
            </div>
          </div>
          <div className="panel-section">
            <div className="section-title">Appearance</div>
            <div className="color-row"><span>Text color</span><label className="color-control"><input type="color" value={style.color} onChange={e=>updateStyle({color:e.target.value})}/>{style.color.toUpperCase()}</label></div>
            <div className="color-row"><span>Fill</span><label className="color-control"><input type="color" value={style.background==='transparent'?'#15171c':style.background} onChange={e=>updateStyle({background:e.target.value})}/>{style.background==='transparent'?'None':style.background.toUpperCase()}</label></div>
            <Field label="Outline"><input type="range" min="0" max="8" value={style.outline} onChange={e=>updateStyle({outline:+e.target.value})}/></Field>
            <Field label="Shadow"><input type="range" min="0" max="12" value={style.shadow||0} onChange={e=>updateStyle({shadow:+e.target.value})}/></Field>
          </div>
          <div className="panel-section">
            <div className="section-title">Position</div>
            <div className="field-grid"><Field label="X %"><input type="number" min="0" max="100" value={Math.round(style.x)} onChange={e=>updateStyle({x:+e.target.value})}/></Field>
            <Field label="Y %"><input type="number" min="0" max="100" value={Math.round(style.y)} onChange={e=>updateStyle({y:+e.target.value})}/></Field></div>
          </div>
          <div className="panel-section">
            <div className="section-title">Style presets</div>
            <div className="preset-grid">{Object.keys({...presets,...customPresets}).map(n=><button key={n} onClick={()=>applyPreset(n)}><b style={{fontFamily:({...presets,...customPresets})[n].font}}>Aa</b><span>{n}</span></button>)}</div>
            <Field label="Animation"><select value={style.animation} onChange={e=>updateStyle({animation:e.target.value})}>{['None','Pop','Fade'].map(a=><option key={a}>{a}</option>)}</select></Field>
            <button className="secondary full" onClick={savePreset}>Save as preset</button>
          </div></>}
        </>}
        {tab==='Canvas' && <div className="panel-section"><div className="section-title">Aspect ratio</div><div className="ratio-card">16:7 <Icon name="check" size={16}/></div><p className="muted">1920 × 840 export canvas</p><Field label="Crop zoom"><input type="range" min="1" max="1.8" step=".01" value={project.zoom} onChange={e=>change({...project,zoom:+e.target.value})}/></Field></div>}
        {tab==='Videos' && <div className="panel-section"><div className="section-title">Source video</div><div className="source-card"><Icon name="video"/>{project.name}</div>
          {project.segments.filter(s=>!s.gap).map((s,i)=><div className="segment-settings" key={s.id}>
            <button className={'segment-select '+(segmentId===s.id?'active':'')} onClick={()=>selectTrack({kind:'video',id:s.id})}>Segment {i+1}</button>
            <div className="field-grid"><Field label="In (sec)"><input type="number" min="0" step=".1" value={s.in} onChange={e=>{const n=Math.max(0,Math.min(s.out-.1,+e.target.value));change({...project,segments:project.segments.map(v=>v.id===s.id?{...v,in:n}:v)});}}/></Field>
            <Field label="Out (sec)"><input type="number" min={s.in} max={project.sourceDuration} step=".1" value={s.out} onChange={e=>{const n=Math.min(project.sourceDuration||Infinity,Math.max(s.in+.1,+e.target.value));change({...project,segments:project.segments.map(v=>v.id===s.id?{...v,out:n}:v)});}}/></Field></div>
            <div className="segment-actions">
              {project.segments.filter(v=>!v.gap).length>1 && <button className="secondary" disabled={!i} onClick={()=>{const a=[...project.segments],real=a.filter(v=>!v.gap);const x=a.findIndex(v=>v.id===s.id),y=a.findIndex(v=>v.id===real[i-1].id);[a[x],a[y]]=[a[y],a[x]];change({...project,segments:a});}}>Move left</button>}
              <button className="secondary" onClick={()=>{const next=deleteItem(project,{kind:'video',id:s.id});if(next){change(next);setTrackSelection(null);setSegmentId('');notify('Video clip deleted.');}}}>Remove</button>
            </div>
          </div>)}
          {!project.segments.some(s=>!s.gap) && <button className="secondary full" onClick={()=>{const id=makeId();change({...project,segments:[{id,in:0,out:project.sourceDuration||project.duration||18}]});selectTrack({kind:'video',id});}}>Add source to timeline</button>}
          {selectedVideo && <div className="clip-grade"><div className="section-title">Clip adjustments <button className="tiny-button" onClick={()=>updateVideo({grade:{zoom:1,brightness:0,contrast:1,saturation:1},volume:100})}>Reset</button></div>
            <Field label={'Scale · '+Math.round(clipGrade(selectedVideo).zoom*100)+'%'}><input type="range" min="1" max="1.8" step=".01" value={clipGrade(selectedVideo).zoom} onChange={e=>updateVideo({grade:{...clipGrade(selectedVideo),zoom:+e.target.value}})}/></Field>
            {[['brightness','Brightness',-.5,.5,.01],['contrast','Contrast',.5,1.5,.01],['saturation','Saturation',0,2,.01]].map(([key,label,min,max,step])=><Field key={key} label={label+' · '+Math.round(clipGrade(selectedVideo)[key]*100)+'%'}><input type="range" min={min} max={max} step={step} value={clipGrade(selectedVideo)[key]} onChange={e=>updateVideo({grade:{...clipGrade(selectedVideo),[key]:+e.target.value}})}/></Field>)}
            <Field label={'Linked audio · '+(selectedVideo.volume??100)+'%'}><input type="range" min="0" max="100" disabled={Array.isArray(project.audioClips)} value={selectedVideo.volume??100} onChange={e=>updateVideo({volume:+e.target.value})}/></Field>
            <div className="field-grid">{[['fadeIn','Fade in'],['fadeOut','Fade out']].map(([key,label])=><Field key={key} label={label+' (sec)'}><input type="number" min="0" step=".1" max={(selectedVideo.out-selectedVideo.in)/2} value={selectedVideo[key]||0} onChange={e=>updateVideo({[key]:Math.max(0,Math.min((selectedVideo.out-selectedVideo.in)/2,+e.target.value))})}/></Field>)}</div>
          </div>}
          <div className="clip-grade"><div className="section-title">Video overlays</div>
            <Field label="Selected layer"><select value={selectedOverlay?.id||''} onChange={e=>{if(e.target.value)selectTrack({kind:'overlay',id:e.target.value});}}>
              <option value="">Select an overlay</option>{(project.videoLayers||[]).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
            {selectedOverlay && <>
              <div className="field-grid"><Field label="Start (sec)"><input type="number" min="0" step=".1" value={+selectedOverlay.start.toFixed(2)} onChange={e=>updateOverlay({start:Math.max(0,+e.target.value)})}/></Field>
              <Field label="Duration"><input type="number" min=".1" step=".1" value={+selectedOverlay.duration.toFixed(2)} onChange={e=>updateOverlay({duration:Math.max(.1,Math.min(selectedOverlay.sourceDuration-selectedOverlay.sourceIn,+e.target.value))})}/></Field></div>
              <Field label="Source in (sec)"><input type="number" min="0" step=".1" value={+selectedOverlay.sourceIn.toFixed(2)} onChange={e=>{const sourceIn=Math.max(0,Math.min(selectedOverlay.sourceDuration-.1,+e.target.value));updateOverlay({sourceIn,duration:Math.min(selectedOverlay.duration,selectedOverlay.sourceDuration-sourceIn)});}}/></Field>
              {[['size','Size',10,100],['x','Horizontal position',0,100],['y','Vertical position',0,100],['opacity','Opacity',0,100]].map(([key,label,min,max])=><Field key={key} label={label+' · '+(selectedOverlay[key]??({size:45,x:72,y:30,opacity:100}[key]))+'%'}><input type="range" min={min} max={max} value={selectedOverlay[key]??({size:45,x:72,y:30,opacity:100}[key])} onChange={e=>updateOverlay({[key]:+e.target.value})}/></Field>)}
              <div className="segment-actions"><button className="secondary" onClick={()=>reorderOverlay(-1)}>Send backward</button><button className="secondary" onClick={()=>reorderOverlay(1)}>Bring forward</button></div>
            </>}
            <button className="secondary full" onClick={()=>addOverlay()}>Add source as overlay</button>
            <button className="secondary full timing-fields" disabled={busy} onClick={()=>overlayFile.current?.click()}>Upload overlay video</button>
            <p className="muted">Overlay video is muted. Add its audio separately if needed.</p>
          </div>
          <button className="secondary full" onClick={()=>setModal('import')}>Import another video</button></div>}
        {tab==='Audio' && <div className="panel-section"><div className="section-title">Audio clips</div>
          <Field label="Selected clip"><select value={selectedAudio?.id||''} onChange={e=>selectTrack({kind:'audio',id:e.target.value})}>
            <option value="">Select audio</option>{audioClips(project).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
          {selectedAudio && <>
            <Field label={'Clip volume · '+selectedAudio.volume+'%'}><input type="range" min="0" max="100" value={selectedAudio.volume} onChange={e=>updateAudio({volume:+e.target.value})}/></Field>
            <div className="field-grid"><Field label="Start (sec)"><input type="number" min="0" step=".1" value={+selectedAudio.start.toFixed(2)} onChange={e=>updateAudio({start:Math.max(0,Math.min(duration-selectedAudio.duration,+e.target.value))})}/></Field>
            <Field label="Duration"><input type="number" min=".1" step=".1" value={+selectedAudio.duration.toFixed(2)} onChange={e=>updateAudio({duration:Math.max(.1,Math.min(duration-selectedAudio.start,(selectedAudio.sourceDuration||Infinity)-selectedAudio.sourceIn,+e.target.value))})}/></Field></div>
            <button className="secondary full" onClick={()=>updateAudio({volume:selectedAudio.volume?0:100})}>{selectedAudio.volume?'Mute clip':'Unmute clip'}</button>
          </>}
          <Field label={'Master volume · '+project.volume+'%'}><input type="range" min="0" max="100" value={project.volume} onChange={e=>{change({...project,volume:+e.target.value});if(video.current)video.current.volume=+e.target.value/100;}}/></Field>
          <button className="secondary full" onClick={()=>setModal('audio')}>Add audio file</button>
          {Array.isArray(project.audioClips)&&<button className="secondary full timing-fields" onClick={()=>{change({...project,audioClips:null});setTrackSelection(null);}}>Restore linked source audio</button>}
        </div>}
        {tab==='Effects' && <div className="panel-section"><div className="section-title">Video effects</div><Field label={'Zoom · '+Math.round(project.zoom*100)+'%'}><input type="range" min="1" max="1.8" step=".01" value={project.zoom} onChange={e=>change({...project,zoom:+e.target.value})}/></Field></div>}
        <div className="panel-foot"><Icon name="check" size={14}/> Autosave enabled</div>
      </aside>
      <section className="editing-area">
        <div className="preview-panel">
          <div className="preview-head"><div className="preview-label"><span className="live-dot"/> Preview</div><div className="canvas-badge"><Icon name="canvas" size={14}/> 16:7 <span>·</span> 1920 × 840</div></div>
          <div className="canvas-wrap" ref={canvasWrap}>
            <div className="canvas" ref={canvas} style={{width:canvasWidth?canvasWidth+'px':'100%'}} onPointerMove={moveText} onPointerUp={stopDrag} onPointerCancel={stopDrag}>
              <video ref={video} src={project.source} muted={Array.isArray(project.audioClips)} poster={project.source==='/demo.mp4'?'/demo-scene.jpg':undefined} playsInline preload="auto" onTimeUpdate={onVideoTime}
                onLoadedMetadata={()=>{if(video.current&&!inGap)video.current.currentTime=locate(project,time).source;}}
                onEnded={()=>{if(playing)advanceSegment(activeSegment.current);else setPlaying(false);}}
                style={{transform:'scale('+(project.zoom*grade.zoom)+')',filter:`brightness(${1+grade.brightness}) contrast(${grade.contrast}) saturate(${grade.saturation})`,opacity:videoOpacity,visibility:inGap?'hidden':'visible'}}/>
              {(project.videoLayers||[]).filter(c=>time>=c.start&&time<c.start+c.duration).map(c=><OverlayPlayback key={c.id} clip={c} time={time} playing={playing} selected={selectedOverlay?.id===c.id} onSelect={()=>selectTrack({kind:'overlay',id:c.id})}/>)}
              {project.texts.filter(t=>time>=t.start&&time<=t.end).map(t=><div key={t.id} className={'canvas-text '+(selected===t.id?'chosen':'')+' '+(t.kind==='caption'?'caption':'')} onPointerDown={e=>{if(selected!==t.id)selectTrack({kind:t.kind,id:t.id});}}
                style={{left:t.style.x+'%',top:t.style.y+'%',transform:'translate('+(t.style.align==='center'?'-50%':t.style.align==='right'?'-100%':'0')+',-50%) scale('+(t.style.animation==='Pop'?0.9+0.1*Math.min(1,Math.max(0,(time-t.start)/.25)):1)+')',opacity:t.style.animation==='Fade'?Math.min(1,Math.max(0,(time-t.start)/.35)):1,fontFamily:t.style.font,fontWeight:t.style.weight,fontStyle:t.style.italic?'italic':'normal',fontSize:'clamp(12px, '+(t.style.size/19.2)+'cqw, 90px)',color:t.style.color,background:t.style.background,textAlign:t.style.align,textShadow:t.style.shadow?'0 2px '+t.style.shadow+'px #000':'none',WebkitTextStroke:t.style.outline ? (t.style.outline/2)+'px #111':'0'}}>
                <span className="drag-zone" onPointerDown={e=>{if(selected===t.id)beginDrag(e);}}>{t.text}</span>
                {selected===t.id && <><i className="handle tl"/><i className="handle tr"/><i className="handle bl"/><i className="handle br" onPointerDown={beginResize}/></>}
              </div>)}
            </div>
          </div>
          <div className="transport">
            <div className="time-readout"><TimecodeInput time={time} seek={t=>{video.current?.pause();setPlaying(false);seek(t);}}/> <span>/ {timecode(duration)}</span></div>
            <div className="play-controls"><IconButton icon="prev" label="Back to start" onClick={()=>{video.current?.pause();setPlaying(false);seek(0);}}/><button className="frame-step" title="Previous frame (Left arrow)" onClick={()=>stepFrame(-1)}>‹</button><button className="play-button" onClick={togglePlay} aria-label={playing?'Pause':'Play'}><Icon name={playing?'pause':'play'} size={21}/></button><button className="frame-step" title="Next frame (Right arrow)" onClick={()=>stepFrame(1)}>›</button><IconButton icon="next" label="Go to end" onClick={()=>{video.current?.pause();setPlaying(false);seek(duration);}}/></div>
            <IconButton icon="expand" label="Fullscreen preview" onClick={()=>canvas.current?.requestFullscreen?.()}/>
          </div>
        </div>
        <Timeline project={project} change={change} time={time} seek={seek}
          selection={trackSelection} onSelect={selectTrack} scale={scale} setScale={setScale}
          onSplit={splitSelected} onDelete={remove} onDuplicate={duplicateSelected}
          onAddAudio={()=>setModal('audio')} onLift={liftSelected} snapEnabled={snapEnabled} setSnapEnabled={setSnapEnabled}/>
      </section>
    </div>
    {cursor && <div className="ai-cursor" style={{left:cursor.x,top:cursor.y}}><Icon name="pointer" size={22}/><span>AI Editor · {cursor.message}</span></div>}
    {Array.isArray(project.audioClips)&&project.audioClips.map(c=><AudioPlayback key={c.id} clip={c} time={time} playing={playing} master={project.volume}/>)}
    <input ref={audioFile} type="file" accept="audio/*,.wav,.mp3,.m4a,.aac,.ogg" hidden onChange={e=>{addAudio(e.target.files?.[0]);e.target.value='';}}/>
    <input ref={overlayFile} type="file" accept="video/*" hidden onChange={e=>{uploadOverlay(e.target.files?.[0]);e.target.value='';}}/>
    <input ref={file} type="file" accept="video/*" hidden onChange={e=>{const f=e.target.files?.[0];if(f)importVideo(f);e.target.value='';}}/>
    {toast && <div className="toast" role="status">{toast}</div>}
    {modal && <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget&&(!busy||modal==='export'))setModal('');}}>
      <div className="modal" role="dialog" aria-modal="true">
        <div className="modal-head"><div><span className="eyebrow">HYPECUT STUDIO</span><h2>{{import:'Import video',audio:'Add audio',ai:'AI editing',export:'Export clip',analysis:'Analyzing video',highlights:'Suggested highlights',projects:'Projects',recent:'Recent imports'}[modal]}</h2></div><button className="close" onClick={()=>{if(!busy||modal==='export')setModal('');}} aria-label="Close">×</button></div>
        {modal==='audio' && <><p>Add an audio file at the current playhead position.</p><button className="upload-drop" disabled={busy} onClick={()=>audioFile.current?.click()}><Icon name="audio" size={25}/><b>Choose audio file</b><span>MP3, WAV, M4A, OGG</span></button></>}
        {modal==='import' && <><p>Paste a YouTube video or Short. The studio will analyze it and suggest clips.</p>
          <Field label="YouTube link"><input type="url" value={link} onChange={e=>{setLink(e.target.value);setImportError('');}} placeholder="https://youtube.com/watch?v=…"/></Field>
          <label className="check-row"><input type="checkbox" checked={permission} onChange={e=>setPermission(e.target.checked)}/> I have permission to process this video.</label>
          {importError && <div className="import-error" role="alert">{importError}</div>}
          <button className="primary full" disabled={busy||!link.trim()||!permission} onClick={()=>importVideo(null)}>{busy?'Importing…':'Analyze YouTube video'}</button>
          <button className="secondary full timing-fields" disabled={busy} onClick={showRecent}>Recent imports</button>
          <details className="upload-alternative"><summary>Upload a video file</summary>
            <button className="upload-drop" onClick={()=>file.current?.click()} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();const f=e.dataTransfer.files?.[0];if(f&&!busy)importVideo(f);}} disabled={busy}><Icon name="upload" size={22}/><b>Choose or drop video file</b><span>MP4, MOV, WebM</span></button>
          </details></>}
        {modal==='recent' && <div className="highlight-list">{recentJobs.length?recentJobs.map(j=><button key={j.id} disabled={busy} onClick={()=>resumeImport(j.id)}><b>{j.name||'YouTube import'}</b><span>{j.status} · {j.stage||'Queued'} · {j.progress||0}%</span></button>):<p>No recent imports.</p>}<button onClick={showRecent}>Refresh list</button></div>}
        {modal==='ai' && <><p>Apply a suggested caption style, title treatment, and subtle zoom. Watch each edit appear in the studio, then adjust any setting. A default preset is used when no AI model is configured.</p><div className="suggestions">{['Set the 16:7 canvas','Style captions and title','Add subtle zoom'].map(s=><div key={s}><Icon name="spark" size={16}/>{s}</div>)}</div><button className="primary full" onClick={aiEdit}>Run AI Edit</button></>}
        {modal==='export' && <><p>Render your current timeline with text and effects.</p><div className="export-details"><span>Format <b>MP4 · H.264</b></span><span>Canvas <b>1920 × 840</b></span><span>Duration <b>{clock(duration)}</b></span></div>
          {busy && <><div className="progress"><i style={{width:(job?.progress||5)+'%'}}/></div><p className="muted" role="status">{job?.stage||'Preparing export'} · {job?.progress||5}%</p><button className="secondary full" onClick={()=>setModal('')}>Continue in background</button></>}
          {exportUrl?<a className="primary full" href={exportUrl} download>Download MP4</a>:<button className="primary full" disabled={busy} onClick={exportClip}>{busy?'Rendering video…':'Render & export'}</button>}</>}
        {modal==='analysis' && <><div className="loader"/><p role="status">{job?.stage||'Analyzing scenes, audio energy and speech.'}</p><div className="progress"><i style={{width:(job?.progress||5)+'%'}}/></div><p className="muted">{job?.progress||5}% complete · Long videos may take several minutes to prepare and transcribe.</p></>}
        {modal==='highlights' && <div className="highlight-list">{highlights.length?highlights.map((h,i)=><button key={i} onClick={()=>chooseHighlight(h)}><b>Highlight {i+1} · {h.score}/100</b><span>{clock(h.start)} – {clock(h.end)} · {h.reason}</span></button>):<p>No highlights found.</p>}</div>}
        {modal==='projects' && <><button className="project-entry" onClick={()=>loadProject(demo)}><Icon name="video"/> Kitchen Stories <span>Demo</span></button>{projects.map(p=><button className="project-entry" key={p.id} onClick={()=>loadSaved(p.id)}><Icon name="folder"/> {p.name}</button>)}<button className="primary full" onClick={()=>setModal('import')}>New project</button></>}
      </div>
    </div>}
  </main>;
}
