// The viewer owns its geometry. Only offsets, source keys and archive state
// are stored in the shared settings; guests receive the same read-only view.
const atlasLayout=(()=>{
  const sources=new Map();
  function splitRacks(){
    const keys=houseZones.racks;
    const at=groups.findIndex(g=>g[0]===keys[0]);
    if(at<0||groups.some(g=>g[0]===keys[1]))return;
    const [,glass,start,count]=groups[at];
    const bins=[[],[],[],[]], old=new Set();
    for(let i=start;i<start+count;i+=3){
      const j=I[i]*4,x=V[j],y=V[j+1];
      // The four disjoint footprints are separated by clear aisles.
      const bin=bins[x<1620?2:y>-1200?3:x<2840?1:0];
      for(let k=i;k<i+3;k++){bin.push(I[k]);old.add(I[k])}
    }
    const verts=[...old].sort((a,b)=>a-b),first=verts[0];
    if(verts.at(-1)-first+1!==verts.length||bins.some(b=>!b.length)||
       bins.reduce((n,b)=>n+new Set(b).size,0)!==verts.length)return;
    // The native transform updates contiguous vertex ranges, not just faces.
    const v=V.slice(first*4,(verts.at(-1)+1)*4),c=C.slice(first*4,(verts.at(-1)+1)*4);
    let next=first,index=start;
    const parts=bins.map((bin,i)=>{
      const map=new Map(),part=[keys[i],glass,index,bin.length];
      for(const j of bin){
        if(!map.has(j)){
          const offset=(j-first)*4;
          V.set(v.subarray(offset,offset+4),next*4);
          C.set(c.subarray(offset,offset+4),next*4);
          map.set(j,next++);
        }
        I[index++]=map.get(j);
      }
      return part;
    });
    groups.splice(at,1,...parts);
  }
  function prepare(){
    if(!isLab)splitRacks();
    const copies=window.frameElement?.atlasLayout?.filter(r=>r.source)||[];
    if(!copies.length)return;
    const pending=[];
    let vertices=V.length/4,indices=I.length;
    const known=new Set(groups.map(g=>g[0]));
    for(const copy of copies){
      const {key,source}=copy;
      if(known.has(key)||!key.startsWith(source+" 복사본 ")||/^(B |Ground|Porch|Rear|Plinth|Wall |Trim |Door |Services|Roof|Shell)/.test(source))continue;
      const paths=groups.filter(g=>g[0]===source).map(([,glass,start,n])=>{
        let l=Infinity,u=0;
        for(let j=start;j<start+n;j++){l=Math.min(l,I[j]);u=Math.max(u,I[j])}
        return {key,glass,start,n,l,size:u-l+1};
      });
      if(!paths.length)continue;
      const add=paths.reduce((sum,p)=>sum+p.size,0),count=paths.reduce((sum,p)=>sum+p.n,0);
      if(vertices+add>V.length/4+1000000||indices+count>I.length+3000000)continue;
      sources.set(key,source);known.add(key);
      (isLab?labBenches:houseZones).registerCopy(copy);
      pending.push(...paths);vertices+=add;indices+=count;
    }
    if(!pending.length)return;
    const v=new V.constructor(vertices*4),c=new Uint8Array(vertices*4),idx=new Uint32Array(indices);
    v.set(V);c.set(C);idx.set(I);
    let base=V.length/4,offset=I.length;
    for(const {key,glass,start,n,l,size} of pending){
      v.set(V.subarray(l*4,(l+size)*4),base*4);
      c.set(C.subarray(l*4,(l+size)*4),base*4);
      for(let i=0;i<n;i++)idx[offset+i]=I[start+i]-l+base;
      groups.push([key,glass,offset,n]);base+=size;offset+=n;
    }
    V=v;C=c;I=idx;groups.sort((a,b)=>a[1]-b[1]);
  }
  function applyRecords(records){
    const props=Object.create(null);
    for(const r of records)props[r.key]=[r.x||0,r.y||0,r.z||0,0,+!!r.archived];
    apply(JSON.stringify(props));
  }
  function family(key){
    const owner=items.get(isLab?labBenches.parent(key):key);
    if(!owner||owner.del)return [];
    const group=new Set([owner,...children(owner)]);
    if(!isLab){
      const zone=houseZones.byKey.get(key);
      const members=zone?.front?.members||zone?.members||[];
      for(const k of members)if(items.has(k)&&!isGone(k))group.add(items.get(k));
      if(key==="사무실 · 보조대와 3단 서랍")group.add(items.get("사무실 · 보조대 덮개와 빈 트레이"));
    }
    return [...group].filter(o=>o&&!o.del);
  }
  function offsets(key){
    return family(key).map(o=>({key:o.k,x:o.x,y:o.y,z:o.z,...(sources.has(o.k)?{source:sources.get(o.k)}:{})}));
  }
  function preview(key,right,up){
    const members=family(key);
    if(!members.length||mode!=="plan")return [];
    const {R,U}=camera(view.clientWidth,view.clientHeight);
    let dx=right*R[0]+up*U[0],dy=right*R[1]+up*U[1];
    const [left,bottom,end,top]=isLab?[-3.62,.06,8.4,8.04]:[-5.96,-8.95,22.96,38.15];
    for(const o of members){
      const [x,y,X,Y]=bounds(o);
      dx=lim(dx,left-x,end-X);dy=lim(dy,bottom-y,top-Y);
    }
    for(const o of members){
      o.x=round4(o.x+dx);o.y=round4(o.y+dy);
      transform(o);
    }
    dirty();
    return offsets(key);
  }
  return {prepare,applyRecords,sources,preview,offsets};
})();
