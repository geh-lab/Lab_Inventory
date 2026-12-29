"use strict";

function parts(value){
  if(typeof value!=="string"||value.length>160)return [];
  const name=value.normalize("NFKC").toLowerCase().trim();
  if(!name||!/^[\p{L}\p{M}\s'’.,‐‑-]+$/u.test(name))return [];
  return name.split(/[\s'’.,‐‑-]+/u).filter(Boolean);
}

// Segment the roster spelling, not arbitrary letters. The Google spelling can
// omit spaces entirely. Match each segment once, even for repeated names.
function sameName(roster,google){
  const tokens=parts(roster), target=parts(google).join("");
  const full=tokens.join("");
  if(!full||full.length!==target.length)return false;
  if(full===target)return true;
  if(/^[가-힣]{2,5}$/.test(full)){
    const n=full.length>=4&&/^(남궁|황보|선우|제갈|독고|사공|서문|동방)/.test(full)?2:1;
    return full.slice(n)+full.slice(0,n)===target;
  }
  if(tokens.length>10)return false;
  const seen=new Set();
  function match(index,used){
    if(index===target.length)return true;
    if(seen.has(used))return false;
    seen.add(used);
    return tokens.some((t,i)=>!(used&(1<<i))&&target.startsWith(t,index)&&match(index+t.length,used|(1<<i)));
  }
  return match(0,0);
}

function anniversary(start){
  const date=new Date(start);
  const month=date.getUTCMonth();
  date.setUTCFullYear(date.getUTCFullYear()+1);
  if(date.getUTCMonth()!==month)date.setUTCDate(0);
  return date.getTime();
}

function matchMember(rows,profile){
  const matched=rows.filter(m=>!m.deleted&&m.status==="enrolled"&&
    ["pi","researchProfessor","graduateStudent","studentResearcher"].includes(m.group)&&
    [m.name,m.nameKr,m.nameEn].some(name=>sameName(name,profile.name)));
  const verified=matched.filter(m=>m.email&&m.email.trim().toLowerCase()===profile.email.toLowerCase());
  if(matched.length===1&&!profile.mail)return matched[0];
  return verified.length===1?verified[0]:null;
}
function nextMidnight(time){
  const day=86400000,offset=9*3600000;
  return (Math.floor((time+offset)/day)+1)*day-offset;
}
module.exports={sameName,matchMember,anniversary,nextMidnight};
