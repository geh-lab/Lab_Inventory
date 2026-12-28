// World coordinates (metres) for the 1동 floor plan and the fronts of storage units.
// Each key is also the stable location stored with an item, including after renaming.
const houseZones=(()=>{
  const rooms={
    0:[3.05,10.55,5.9,12.9], 4:[0,6.7,4.2,11.77],
    30:[4.2,0,7.84,4],32:[0,0,4.2,6.7],
    52:[.72,-3.35,5.85,0],53:[-.1,29.31,7.91,31.83]
  };
  const zones=[];
  function add(stop,key,box,eye,members=[],front){
    const area=zones.filter(z=>z.stop===stop).length+1;
    const z={key,stop,box,eye,members:[key,...members],area};
    if(front){
      const [x,y,z0,angle,width,height,regions]=front;
      z.front={key,x,y,z:z0,angle,width,height,regions,parts:regions.map(r=>r[0]),members:z.members};
    }
    zones.push(z);
  }
  const white="복도 · 공구 걸이",pink="복도 · 9번방 옆 분홍 공구판";
  add(0,white,[3.27,10.89,4.13,11.66],[4.34,12.02,1.36,-139,0,70]);
  add(0,pink,[4.8,11.8,5.65,12.55],[4.56,11.42,1.42,41,0,74]);

  const shelf="사무실 · 용기 선반",sink="사무실 · 세척대",drawers="사무실 · 미니 냉장고와 부품 서랍장";
  // Front rectangles: name, left, top, right, bottom as fractions of the face.
  add(4,shelf,[1.91,11.05,2.91,11.71],[2.41,9.68,1.29,0,0,91],
    ["사무실 · 탁상용 서큘레이터","사무실 · 전기주전자와 컵 보관대","사무실 · 아래 선반 바구니와 상자"],
    [2.41,11.35,1.17,0,.99,2.24,[
      ["상단 · 선풍기",0,0,1,.26],["중상단 · 주전자와 컵",0,.26,1,.51],
      ["중하단 · 용기",0,.51,1,.75],["하단 · 바구니와 상자",0,.75,1,1]]]);
  add(4,sink,[.02,11.19,1.82,11.7],[.92,9.96,1.12,0,0,87],
    ["사무실 · 세척대 상부 정리함과 계량컵","사무실 · 2단 식기건조대와 컵","사무실 · 싱크 하부 바구니와 용기"],
    [.92,11.4,1.04,0,1.8,1.88,[
      ["상부 선반",0,-.16,1,.11],["식기건조대",.66,.38,1,.65],["싱크대 아래",.04,.67,1,1]]]);
  add(4,"사무실 · 공유기와 케이블 선반",[2.35,6.79,4.13,7.29],[3.24,8.82,1.5,180,0,62],["사무실 · 작업대"]);
  add(4,"사무실 · 보조대와 3단 서랍",[.02,8.09,.57,8.64],[1.38,8.37,.66,-90,-14,61]);
  add(4,drawers,[3.37,10.44,3.98,11.05],[3.08,10.06,.96,41,-5,49],[],
    [3.615,10.673,.868,41,.389,.31,Array.from({length:15},(_,i)=>{
      const r=Math.floor(i/3),c=i%3;
      return [(r+1)+"단 "+(c+1)+"칸",c/3,r/5,(c+1)/3,(r+1)/5];
    })]);
  add(4,"사무실 · 작업 테이블",[3.47,8.57,4.08,9.01],[2.48,8.78,.45,90,-7,56]);
  add(4,"사무실 · 벽걸이 도구",[.03,9.9,.27,11.08],[1.05,10.49,1.45,-90,0,62]);
  add(4,"사무실 · 보조대 덮개와 빈 트레이",[.02,8.68,.66,10.27],[1.56,9.48,.44,-90,-6,66]);
  for(let i=7;i>=4;i--){
    const y=i-1.3;
    add(32,"창고 · 오단 선반 0"+i,[3.35,y,4.15,y+1],[2.08,y+.5,1.27,90,-3,94]);
  }
  add(32,"창고 · 오단 선반 01",[2.91,0,4.15,.8],[3.52,2.1,1.23,180,-4,94]);
  add(32,"창고 · 창가 차광포와 단열판 더미",[.91,.02,2.91,.79],[1.93,2.37,1.61,180,-19,74]);
  add(32,"창고 · 오단 선반 02",[.04,.06,.9,2.23],[2.27,1.14,1.27,-90,-4,95],["창고 · 탱크 앞 철제 받침대와 흰 상자"]);
  add(32,"창고 · 급수 탱크 상부 철제 선반",[.03,2.25,1.56,6.56],[2.74,4.4,1.74,-90,0,99]);
  add(30,"현관 · 오단 선반 03",[6.9,.01,7.8,1.56],[5.58,.76,1.26,90,-4,94]);
  const names={
    [white]:"복도 · 흰색 공구판",[pink]:"복도 · 9번방 옆 공구판",
    [drawers]:"사무실 · 부품 서랍장","사무실 · 공유기와 케이블 선반":"사무실 · 모니터 위 선반",
    "사무실 · 작업 테이블":"사무실 · 작업 테이블 아래 서랍","사무실 · 벽걸이 도구":"사무실 · 벽걸이 계량컵",
    "사무실 · 보조대와 3단 서랍":"사무실 · 3단 서랍","사무실 · 보조대 덮개와 빈 트레이":"사무실 · 보조대 아래 수납공간",
    "창고 · 오단 선반 02":"창고 · 오단 선반 02와 흰 상자"
  };
  const label=k=>names[k]||k;
  const annex=k=>/^(Porch|Rear|야외 · 1동 (앞 외부 창고|접이식 의자|쓰레받기|노란 운반차|삽과|포개진|종이 상자|앞 검정|앞 적벽돌|외부 자재))/.test(k)?52:
    /^야외 · (뒤창고|1동 (뒤편|접이식 사다리|손수레))/.test(k)?53:0;
  const byKey=new Map(zones.map(z=>[z.key,z]));
  const byMesh=new Map(zones.flatMap(z=>z.members.map(k=>[k,z])));
  // Project a 3D hit into the same local coordinates as the front-view buttons.
  function hitLocation(key,hit){
    const zone=byMesh.get(key);
    if(!zone || (key==="사무실 · 작업대"&&hit.z<1.37))return;
    const {front,stop}=zone;
    let part;
    if(front){
      const angle=front.angle*Math.PI/180;
      const u=.5+((hit.x-front.x)*Math.cos(angle)-(hit.y-front.y)*Math.sin(angle))/front.width;
      const v=.5-(hit.z-front.z)/front.height;
      part=front.regions.find(([,l,t,r,b])=>u>=l&&u<=r&&v>=t&&v<=b)?.[0];
    }
    return {key:zone.key,stop,part};
  }
  const places=zones.flatMap(({key,stop,front})=>["",...front?.parts||[]].map(part=>({key,stop,part})));
  const norm=s=>String(s||"").normalize("NFKC").replace(/[\s·]/g,"");
  const lookup=new Map();
  for(const p of places)for(const k of [p.key,label(p.key)])lookup.set(norm(k+p.part),p);
  for(const [alias,key,part] of [
    ["사무실 컴퓨터 선반","사무실 · 공유기와 케이블 선반"],
    ["사무실 싱크대 밑",sink,"싱크대 아래"],["사무실 싱크대 아래",sink,"싱크대 아래"],
    ["사무실 싱크대 옆",shelf],["사무실 냉장고 위",drawers]
  ])lookup.set(norm(alias),{key,stop:4,part});
  const resolve=s=>lookup.get(norm(s).replace(/^(온실)?(1동)?/,""));
  const explicit=i=>/^온실/.test(norm(i.loc))&&resolve(i.loc);
  function match(i){
    return resolve(i.loc)||resolve(i.location.label);
  }
  return {rooms,zones,byKey,byMesh,annex,label,places,match,explicit,hitLocation};
})();
