export const makeId = () => Math.random().toString(36).slice(2,10);
export const defaultGrade = {zoom:1, brightness:0, contrast:1, saturation:1};
export const clipGrade = s => ({...defaultGrade,...(s?.grade||{})});
export const timelineLength = p => Math.max(
  p.segments.reduce((n,s)=>n+s.out-s.in,0),
  ...(p.texts||[]).map(t=>t.end),
  ...(p.videoLayers||[]).map(c=>c.start+c.duration),
  ...(Array.isArray(p.audioClips)?p.audioClips.map(c=>c.start+c.duration):[]),0
);
export function audioClips(p) {
  if (Array.isArray(p.audioClips)) return p.audioClips;
  let start=0;
  return p.segments.flatMap(s=>{
    if(s.gap){start+=s.out-s.in;return [];}
    const clip={id:'a-'+s.id, fileId:p.fileId||null, source:p.source, name:'Source audio',
      sourceIn:s.in, sourceDuration:p.sourceDuration||p.duration, start, duration:s.out-s.in, volume:s.volume??100};
    start+=clip.duration;
    return [clip];
  });
}
export function videoPositions(p) {
  let start=0;
  return p.segments.map(s=>{const item={...s,start,duration:s.out-s.in};start+=item.duration;return item;});
}
export function splitItem(p, selection, time) {
  const videos=videoPositions(p);
  const kind=selection?.kind||'video';
  if (kind==='video') {
    const s=videos.find(v=>!v.gap&&time>v.start+.08 && time<v.start+v.duration-.08);
    if (!s) return null;
    const cut=s.in+time-s.start;
    return {...p,segments:p.segments.flatMap(v=>v.id===s.id?[
      {...v,out:cut,fadeOut:0,fadeIn:Math.min(v.fadeIn||0,cut-v.in)},
      {...v,id:makeId(),in:cut,fadeIn:0,fadeOut:Math.min(v.fadeOut||0,v.out-cut)}
    ]:[v])};
  }
  if (kind==='audio') {
    const clips=audioClips(p), c=clips.find(v=>v.id===selection.id);
    if (!c || time<=c.start+.08 || time>=c.start+c.duration-.08) return null;
    const d=time-c.start;
    return {...p,audioClips:clips.flatMap(v=>v.id===c.id?[{...v,duration:d},{...v,id:makeId(),start:time,sourceIn:v.sourceIn+d,duration:v.duration-d}]:[v])};
  }
  if (kind==='overlay') {
    const c=(p.videoLayers||[]).find(v=>v.id===selection.id);
    if(!c||time<=c.start+.08||time>=c.start+c.duration-.08)return null;
    const d=time-c.start;
    return {...p,videoLayers:p.videoLayers.flatMap(v=>v.id===c.id?[{...v,duration:d},{...v,id:makeId(),start:time,sourceIn:v.sourceIn+d,duration:v.duration-d}]:[v])};
  }
  const t=p.texts.find(v=>v.id===selection?.id);
  if (!t || time<=t.start+.08 || time>=t.end-.08) return null;
  return {...p,texts:p.texts.flatMap(v=>v.id===t.id?[{...v,end:time},{...v,id:makeId(),start:time}]:[v])};
}
export function moveVideo(p,id,start) {
  const positions=videoPositions(p).filter(v=>!v.gap);
  const item=positions.find(v=>v.id===id);
  if(!item)return p;
  const others=positions.filter(v=>v.id!==id).sort((a,b)=>a.start-b.start);
  const desired=Math.max(0,start), slots=[];
  let cursor=0;
  for(const v of others){
    if(v.start-cursor>=item.duration-.001)slots.push(clampPosition(desired,cursor,v.start-item.duration));
    cursor=Math.max(cursor,v.start+v.duration);
  }
  slots.push(Math.max(cursor,desired));
  const nearest=slots.reduce((a,b)=>Math.abs(a-desired)<=Math.abs(b-desired)?a:b);
  const arranged=[...others,{...item,start:nearest}].sort((a,b)=>a.start-b.start);
  const segments=[];cursor=0;
  for(const v of arranged){
    if(v.start-cursor>.001)segments.push({id:'gap-'+segments.length,gap:true,in:0,out:v.start-cursor});
    const {start:unusedStart,duration:unusedDuration,...segment}=v;
    segments.push(segment);cursor=v.start+v.duration;
  }
  return {...p,segments};
}
export function liftVideo(p,id) {
  const clip=p.segments.find(s=>s.id===id&&!s.gap);
  if(!clip)return null;
  const segments=p.segments.map(s=>s.id===id?{id:makeId(),gap:true,in:0,out:s.out-s.in}:s);
  while(segments.at(-1)?.gap)segments.pop();
  return {...p,segments};
}
const clampPosition=(v,a,b)=>Math.max(a,Math.min(b,v));
export function deleteItem(p, selection) {
  if (!selection) return null;
  if (selection.kind==='video') {
    if (!p.segments.some(s=>s.id===selection.id&&!s.gap)) return null;
    const segments=p.segments.filter(s=>s.id!==selection.id);
    while(segments.at(-1)?.gap)segments.pop();
    return {...p,segments};
  }
  if (selection.kind==='audio') return {...p,audioClips:audioClips(p).filter(s=>s.id!==selection.id)};
  if (selection.kind==='overlay') return {...p,videoLayers:(p.videoLayers||[]).filter(s=>s.id!==selection.id)};
  return {...p,texts:p.texts.filter(s=>s.id!==selection.id)};
}
export function duplicateItem(p, selection) {
  if (!selection) return null;
  const id=makeId(), duration=timelineLength(p);
  if (selection.kind==='video') {
    const c=p.segments.find(s=>s.id===selection.id);
    if (!c) return null;
    const segments=p.segments.flatMap(s=>s.id===c.id?[s,{...s,id}]:[s]);
    return {project:{...p,segments},selection:{kind:'video',id}};
  }
  if (selection.kind==='audio') {
    const clips=audioClips(p), c=clips.find(s=>s.id===selection.id);
    if (!c) return null;
    const start=Math.min(duration-c.duration,c.start+.5);
    return {project:{...p,audioClips:[...clips,{...c,id,start}]},selection:{kind:'audio',id}};
  }
  if (selection.kind==='overlay') {
    const c=(p.videoLayers||[]).find(s=>s.id===selection.id);
    if(!c)return null;
    return {project:{...p,videoLayers:[...p.videoLayers,{...c,id,start:c.start+c.duration}]},selection:{kind:'overlay',id}};
  }
  const t=p.texts.find(s=>s.id===selection.id);
  if (!t) return null;
  const d=t.end-t.start, start=Math.max(0,Math.min(duration-d,t.start+.5));
  return {project:{...p,texts:[...p.texts,{...t,id,start,end:start+d}]},selection:{kind:selection.kind,id}};
}
