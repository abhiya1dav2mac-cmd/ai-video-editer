'use client';
import React, {useEffect, useRef, useState} from 'react';
import {Icon} from './icons';
import {audioClips, videoPositions, timelineLength, moveVideo} from './timeline-tools';

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const fmt=t=>String(Math.floor(Math.max(0,t)/60)).padStart(2,'0')+':'+String(Math.floor(Math.max(0,t)%60)).padStart(2,'0');
const waveCache=new Map();
function useWave(fileId,source) {
  const [wave,setWave]=useState(null);
  useEffect(()=>{
    const url=fileId?'/api/waveforms/'+fileId:source==='/demo.mp4'?'/demo-wave.json':null;
    if (!url) {setWave(null);return;}
    let live=true;
    if (!waveCache.has(url)) waveCache.set(url,fetch(url).then(r=>r.ok?r.json():null).catch(()=>null));
    waveCache.get(url).then(w=>{if(live)setWave(w);});
    return ()=>{live=false;};
  },[fileId,source]);
  return wave;
}
function Waveform({wave, start, duration}) {
  if (!wave?.peaks?.length || !wave.duration) return <div className="wave-empty"/>;
  const peaks=wave.peaks, count=100;
  const bars=Array.from({length:count},(_,i)=>{
    const a=clamp(Math.floor((start+duration*i/count)/wave.duration*peaks.length),0,peaks.length-1);
    const b=clamp(Math.ceil((start+duration*(i+1)/count)/wave.duration*peaks.length),a+1,peaks.length);
    return Math.max(...peaks.slice(a,b),0);
  });
  return <svg className="real-wave" viewBox="0 0 500 32" preserveAspectRatio="none" aria-hidden="true">{bars.map((v,i)=>
    <path key={i} d={`M${i*5+2} ${16-Math.max(1,v*14)}v${Math.max(2,v*28)}`} stroke="currentColor" strokeWidth="2.1" strokeLinecap="round"/>)}</svg>;
}
const frameCache=new Map();
function useFrames(source,start,duration,count) {
  const [frames,setFrames]=useState([]);
  const roundedStart=Math.round(start*2)/2, roundedDuration=Math.max(.1,Math.round(duration*2)/2);
  useEffect(()=>{
    if (source==='/demo.mp4') {setFrames([]);return;}
    if (!source) return;
    let stopped=false,v=null;
    const timer=setTimeout(()=>{
      v=document.createElement('video');
      const canvas=document.createElement('canvas');
      canvas.width=180;canvas.height=80;v.muted=true;v.preload='metadata';v.playsInline=true;
      const shots=[];
      const sampleTime=i=>Math.min(Math.max(0,v.duration-.05),roundedStart+roundedDuration*(i+.5)/count);
      const key=i=>source+'@'+sampleTime(i).toFixed(2);
      const next=()=>{
        if(stopped)return;
        while(shots.length<count && frameCache.has(key(shots.length)))shots.push(frameCache.get(key(shots.length)));
        if(shots.length)setFrames([...shots]);
        if(shots.length<count)v.currentTime=sampleTime(shots.length);
      };
      v.onseeked=()=>{
        if(stopped)return;
        try {
          const ctx=canvas.getContext('2d'), ratio=180/80, vw=v.videoWidth, vh=v.videoHeight;
          const sw=Math.min(vw,vh*ratio), sh=sw/ratio;
          ctx.drawImage(v,(vw-sw)/2,(vh-sh)/2,sw,sh,0,0,180,80);
          const frame=canvas.toDataURL('image/jpeg',.65);
          frameCache.set(key(shots.length),frame);shots.push(frame);setFrames([...shots]);next();
        } catch {}
      };
      v.onloadedmetadata=next;v.src=source;
    },250);
    return ()=>{stopped=true;clearTimeout(timer);if(v){v.onseeked=null;v.onloadedmetadata=null;v.removeAttribute('src');v.load();}};
  },[source,roundedStart,roundedDuration,count]);
  return frames;
}
function Filmstrip({source,start,duration}) {
  const ref=useRef(null),[count,setCount]=useState(5);
  useEffect(()=>{
    const el=ref.current;if(!el)return;
    const observer=new ResizeObserver(()=>setCount(clamp(Math.ceil(el.clientWidth/120),1,20)));
    observer.observe(el);return ()=>observer.disconnect();
  },[]);
  const frames=useFrames(source,start,duration,count);
  return <div className="filmstrip" ref={ref}>{Array.from({length:count},(_,i)=>{
    const frame=source==='/demo.mp4'?'/demo-scene.jpg':frames[i];
    return <span key={i} style={frame?{backgroundImage:`url("${frame}")`}:{}}/>;
  })}</div>;
}
function stack(items) {
  const ends=[];
  return items.map(item=>{
    let row=ends.findIndex(end=>end<=item.start+.001);
    if(row<0) row=ends.length;
    ends[row]=item.end;
    return {...item,row};
  });
}

export default function Timeline({project,change,time,seek,selection,onSelect,scale,setScale,onSplit,onDelete,onDuplicate,onAddAudio,onLift,snapEnabled,setSnapEnabled}) {
  const [draft,setDraft]=useState(null);
  const gesture=useRef(null), content=useRef(null);
  const duration=timelineLength(project), view=draft||project;
  const visualDuration=Math.max(duration*1.25,timelineLength(view),duration?0:10);
  const pct=t=>clamp(t/visualDuration*100,0,100);
  const wave=useWave(project.fileId,project.source);
  const audios=audioClips(view);
  const extraWaves=useAudioWaves(audios,project,wave);
  const laneRect=()=>content.current?.querySelector('.video-lane')?.getBoundingClientRect();
  const at=(x,rect)=>clamp((x-rect.left)/rect.width*visualDuration,0,duration);
  const snap=(v,e,exclude)=>{
    const frame=t=>Math.round(t*30)/30;
    if(e.shiftKey||!snapEnabled)return frame(v);
    const points=[0,duration,time,...videoPositions(project).filter(s=>s.id!==exclude).flatMap(s=>[s.start,s.start+s.duration]),
      ...(project.videoLayers||[]).filter(s=>s.id!==exclude).flatMap(s=>[s.start,s.start+s.duration]),
      ...audioClips(project).filter(s=>s.id!==exclude).flatMap(s=>[s.start,s.start+s.duration]),
      ...project.texts.filter(t=>t.id!==exclude).flatMap(t=>[t.start,t.end])];
    const threshold=duration/Math.max(1,laneRect()?.width||1000)*7;
    const near=points.reduce((best,n)=>Math.abs(n-v)<Math.abs(best-v)?n:best,Infinity);
    return Math.abs(near-v)<threshold?near:frame(v);
  };
  const begin=(e,kind,id,edge='move')=>{
    if(e.button!==0)return;
    e.preventDefault();e.stopPropagation();
    const rect=laneRect();if(!rect)return;
    onSelect({kind,id});
    gesture.current={kind,id,edge,x:e.clientX,span:visualDuration,rect:{left:rect.left,width:rect.width},base:project,moved:false,next:project};
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move=e=>{
    const g=gesture.current;if(!g)return;
    const dx=e.clientX-g.x;
    if(!g.moved&&Math.abs(dx)<3)return;
    g.moved=true;
    const delta=dx/g.rect.width*g.span, p=g.base, min=.12;
    let next=p;
    if(g.kind==='video') {
      const pos=videoPositions(p), s=pos.find(v=>v.id===g.id);
      if(!s||s.gap)return;
      if(g.edge==='left'||g.edge==='right') {
        const edge=g.edge==='left'?s.start:s.start+s.duration;
        const d=snap(edge+delta,e,g.id)-edge;
        const patch=g.edge==='left'?{in:clamp(s.in+d,0,s.out-min)}:
          {out:clamp(s.out+d,s.in+min,p.sourceDuration||p.duration)};
        next={...p,segments:p.segments.map(v=>v.id===s.id?{...v,...patch}:v)};
      } else {
        next=moveVideo(p,s.id,Math.max(0,snap(s.start+delta,e,g.id)));
      }
    } else if(g.kind==='audio'||g.kind==='overlay') {
      const clips=g.kind==='audio'?audioClips(p):(p.videoLayers||[]), c=clips.find(v=>v.id===g.id);if(!c)return;
      let patch;
      if(g.edge==='left') {
        const d=clamp(snap(c.start+delta,e,c.id)-c.start,Math.max(-c.start,-c.sourceIn),c.duration-min);
        patch={start:c.start+d,sourceIn:c.sourceIn+d,duration:c.duration-d};
      } else if(g.edge==='right') {
        const end=clamp(snap(c.start+c.duration+delta,e,c.id),c.start+min,
          c.start+(c.sourceDuration||Infinity)-c.sourceIn);
        patch={duration:end-c.start};
      } else patch={start:Math.max(0,snap(c.start+delta,e,c.id))};
      const field=g.kind==='audio'?'audioClips':'videoLayers';
      next={...p,[field]:clips.map(v=>v.id===c.id?{...v,...patch}:v)};
    } else {
      const t=p.texts.find(v=>v.id===g.id);if(!t)return;
      const d=t.end-t.start;
      let patch;
      if(g.edge==='left')patch={start:clamp(snap(t.start+delta,e,t.id),0,t.end-min)};
      else if(g.edge==='right')patch={end:clamp(snap(t.end+delta,e,t.id),t.start+min,duration)};
      else {const start=clamp(snap(t.start+delta,e,t.id),0,Math.max(0,duration-d));patch={start,end:start+d};}
      next={...p,texts:p.texts.map(v=>v.id===t.id?{...v,...patch}:v)};
    }
    g.next=next;setDraft(next);
  };
  const finish=e=>{
    const g=gesture.current;if(!g)return;
    gesture.current=null;setDraft(null);
    if(e.type!=='pointercancel'&&g.moved&&g.next!==g.base)change(g.next);
  };
  const scrub=e=>{
    const rect=laneRect();if(!rect)return;
    seek(at(e.clientX,rect));
  };
  const scrubStart=e=>{e.preventDefault();e.stopPropagation();e.currentTarget.setPointerCapture(e.pointerId);scrub(e);};
  const scrubMove=e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))scrub(e);};
  const handles=<><i className="trim-handle left" data-edge="left"/><i className="trim-handle right" data-edge="right"/></>;
  const clipEvents=(kind,id)=>({
    onPointerDown:e=>begin(e,kind,id,e.target.dataset.edge||'move'),
    onPointerMove:move,onPointerUp:finish,onPointerCancel:finish,
    onKeyDown:e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onSelect({kind,id});}}
  });
  const selected=(kind,id)=>selection?.kind===kind&&selection?.id===id;
  const textRows=kind=>stack(view.texts.filter(t=>t.kind===kind).sort((a,b)=>a.start-b.start).map(t=>({...t})));
  const audioRows=stack([...audios].sort((a,b)=>a.start-b.start).map(c=>({...c,end:c.start+c.duration})));
  const overlayRows=stack([...(view.videoLayers||[])].sort((a,b)=>a.start-b.start).map(c=>({...c,end:c.start+c.duration})));
  const rows=(kind,label,icon,items,render)=> {
    const count=Math.max(1,...items.map(t=>t.row+1));
    return Array.from({length:count},(_,row)=><div className="track-row" key={kind+row}>
      <div className="track-label"><Icon name={icon} size={15}/> {row?label+' '+(row+1):label}</div>
      <div className={'track-lane '+(kind==='video'?'video-lane':'')} onPointerDown={scrubStart} onPointerMove={scrubMove}>{items.filter(t=>t.row===row).map(render)}</div>
    </div>);
  };
  const renderText=t=><button key={t.id} className={`clip-block ${t.kind==='title'?'text-block':'caption-block'} ${selected(t.kind,t.id)?'block-selected':''}`}
    style={{left:pct(t.start)+'%',width:Math.max(.4,pct(t.end)-pct(t.start))+'%'}} {...clipEvents(t.kind,t.id)}>
    <Icon name={t.kind==='title'?'text':'captions'} size={14}/><span>{t.text}</span>{handles}</button>;
  const videos=videoPositions(view).filter(v=>!v.gap).map(v=>({...v,row:0}));
  return <section className="timeline-panel interactive-timeline">
    <div className="timeline-toolbar">
      <div className="timeline-title"><Icon name="layers" size={17}/> Timeline</div>
      <div className="timeline-actions">
        <button title="Split at playhead (S)" aria-label="Split at playhead" onClick={onSplit}><Icon name="split" size={17}/></button>
        <button title="Duplicate selected clip" aria-label="Duplicate selected clip" onClick={onDuplicate}><Icon name="copy" size={17}/></button>
        {selection?.kind==='video'&&<button title="Lift video without closing the gap" aria-label="Lift video" onClick={onLift}><Icon name="minus" size={17}/></button>}
        <button className={selection?.kind==='video'?'delete-clip':''} title="Delete selected clip" aria-label="Delete selected clip" disabled={!selection} onClick={onDelete}><Icon name="trash" size={17}/>{selection?.kind==='video'&&'Delete video'}</button>
        <button className="add-audio" title="Add audio track" onClick={onAddAudio}><Icon name="plus" size={14}/> Audio</button>
      </div>
      <div className="timeline-zoom">
        <button className={'snap-toggle '+(snapEnabled?'is-on':'')} title="Toggle snapping" aria-label="Toggle snapping" aria-pressed={snapEnabled} onClick={()=>setSnapEnabled(v=>!v)}><Icon name="link" size={15}/> Snap</button>
        <button title="Zoom out" onClick={()=>setScale(s=>Math.max(100,s-25))}><Icon name="minus" size={16}/></button><span>{scale}%</span>
        <button title="Zoom in" onClick={()=>setScale(s=>Math.min(400,s+25))}><Icon name="plus" size={16}/></button>
        <button title="Fit timeline" onClick={()=>setScale(100)}><Icon name="fit" size={16}/></button>
      </div>
    </div>
    <div className="timeline-scroll">
      <div className="timeline-content" ref={content} style={{width:scale+'%'}}>
        <div className="ruler-row"><div className="track-label">TIME</div>
          <div className="ruler" onPointerDown={scrubStart} onPointerMove={scrubMove}>{Array.from({length:11},(_,i)=><span key={i}>{fmt(visualDuration*i/10)}</span>)}</div>
        </div>
        <div className="tracks-body">
          {rows('title','Text','text',textRows('title'),renderText)}
          {overlayRows.length>0&&rows('overlay','Overlay','layers',overlayRows,c=><button key={c.id} className={'film-block overlay-block '+(selected('overlay',c.id)?'block-selected':'')}
            style={{left:pct(c.start)+'%',width:pct(c.duration)+'%'}} {...clipEvents('overlay',c.id)}>
            <Filmstrip source={c.source||project.source} start={c.sourceIn} duration={c.duration}/><span className="block-name"><Icon name="layers" size={13}/> {c.name}</span>{handles}</button>)}
          {rows('video','Video','video',videos,v=><button key={v.id} className={'film-block '+(selected('video',v.id)?'block-selected':'')}
            style={{left:pct(v.start)+'%',width:pct(v.duration)+'%'}} {...clipEvents('video',v.id)}>
            <Filmstrip source={project.source} start={v.in} duration={v.duration}/>
            <span className="block-name"><Icon name="video" size={13}/> {project.name}</span>{handles}</button>)}
          {rows('audio','Audio','audio',audioRows,c=><button key={c.id} className={'audio-block '+(selected('audio',c.id)?'block-selected':'')}
            style={{left:pct(c.start)+'%',width:pct(c.duration)+'%'}} {...clipEvents('audio',c.id)}>
            <span className="block-name"><Icon name="audio" size={14}/> {c.name}</span>
            <Waveform wave={extraWaves[c.fileId||c.source]||wave} start={c.sourceIn} duration={c.duration}/>{handles}</button>)}
          {rows('caption','Captions','captions',textRows('caption'),renderText)}
          <div className="playhead" style={{left:`calc(76px + (100% - 76px) * ${clamp(time/visualDuration,0,1)})`}}>
            <i onPointerDown={scrubStart} onPointerMove={scrubMove}/></div>
        </div>
      </div>
    </div>
    <div className="timeline-footer"><span><i/> Drag edges to trim · Shift disables snapping</span><span>30 fps · {fmt(duration)}</span></div>
  </section>;
}
function useAudioWaves(clips,project,mainWave) {
  const [waves,setWaves]=useState({});
  const keys=[...new Set(clips.filter(c=>c.fileId&&c.fileId!==project.fileId).map(c=>c.fileId))].join(',');
  useEffect(()=>{
    let live=true;
    for(const id of keys.split(',').filter(Boolean)) {
      const url='/api/waveforms/'+id;
      if(!waveCache.has(url))waveCache.set(url,fetch(url).then(r=>r.ok?r.json():null).catch(()=>null));
      waveCache.get(url).then(w=>{if(live)setWaves(p=>({...p,[id]:w}));});
    }
    return ()=>{live=false;};
  },[keys]);
  return {...waves,[project.fileId||project.source]:mainWave};
}
