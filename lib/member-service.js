"use strict";
const {randomUUID}=require("node:crypto");
const {matchMember,sameName,anniversary,nextMidnight}=require("./member");
const ids=new Set(["lab","greenhouse","greenhouse-storage","office","lab-storage","instrument","second-floor","etc"]);
const validKey=s=>typeof s==="string"&&s.length>0&&s.length<=160&&!/[.#$\[\]\/\u0000-\u001f\u007f]/.test(s)&&!(s in Object.prototype);
const text=(s,n)=>typeof s==="string"&&s.length<=n&&!!s.trim();
const only=(obj,fields)=>!!obj&&typeof obj==="object"&&!Array.isArray(obj)&&Object.keys(obj).every(k=>fields.includes(k));
const image=s=>text(s,1900000)&&/^data:image\/(?:jpeg|png|webp);base64,[a-zA-Z0-9+/]+=*$/.test(s);
function validSave(b){
  const i=b.item;
  return only(b,["action","source","version","item"])&&
    (b.source===null||(typeof b.source==="string"&&b.source.split("/").length===2&&b.source.split("/").every(validKey)))&&
    typeof b.version==="string"&&b.version.length<=100&&
    only(i,["name","locationId","loc","qty","usage","project","categories","img"])&&
    validKey(i.locationId)&&text(i.name,160)&&Number.isFinite(i.qty)&&i.qty>=0&&i.qty<=1e9&&
    typeof i.loc==="string"&&i.loc.length<=512&&typeof i.usage==="string"&&i.usage.length<=8000&&
    ["none","field","greenhouse","both"].includes(i.project)&&
    Array.isArray(i.categories)&&i.categories.length>0&&i.categories.length<=64&&i.categories.every(s=>text(s,100))&&
    (b.source&&i.img==null||image(i.img));
}
function validEntry(p){
  return only(p,["given","family","email"])&&text(p.given,80)&&text(p.family,80)&&
    (p.email===undefined||p.email===""||text(p.email,254));
}

function createHandler({verify,roster,read,write,bind,clock=Date.now}){
  return async (req,res)=>{
    res.setHeader("Cache-Control","private, no-store");
    const fail=(code,error="unavailable")=>res.status(code).json({error});
    if(req.method!=="POST")return fail(405);
    if(!/^application\/json(?:\s*;|$)/i.test(req.headers["content-type"]||""))return fail(415);
    if(Number(req.headers["content-length"])>2100000)return fail(413);
    const token=/^Bearer ([A-Za-z0-9_.-]{1,8192})$/i.exec(req.headers.authorization||"")?.[1];
    if(!token)return fail(401);
    let b;
    try{b=req.body}catch{return fail(400)}
    const login=b?.action==="access";
    if(login?(!only(b,["action","entry"])||b.entry!==undefined&&!validEntry(b.entry)):
      b?.action!=="save"||!validSave(b))return fail(400,"invalid");
    try{
      const p=await verify(token);
      if(!p||!validKey(p.uid)||!Number.isSafeInteger(p.authTime)||!p.mail&&(!text(p.email,254)||!text(p.name,160)))return fail(401);
      const now=clock(),freshExpiry=anniversary(p.authTime);
      if(freshExpiry<=now||p.authTime>now+60000)return fail(401,"renew");
      const key="memberAccess/"+p.uid;
      const [prior,rows]=await Promise.all([read(key),roster()]);
      if(p.mail){
        const m=rows.find(r=>r.id===p.memberId&&p.matchesEmail(r.email));
        if(!m){if(prior)await write({[key]:null});return fail(403,"mismatch")}
        p.email=m.email;
        p.name=m.name;
      }
      const member=matchMember(rows,p);
      if(!member){
        if(prior)await write({[key]:null});
        return fail(403,"mismatch");
      }
      const expired=prior&&prior.expires<=now;
      if(expired&&(!b.entry||p.authTime<prior.expires))return fail(401,"renew");
      if(b.entry){
        const name=b.entry.family+" "+b.entry.given;
        if(now-p.authTime>300000||(b.entry.email&&b.entry.email.trim().toLowerCase()!==p.email.toLowerCase())||
          ![member.name,member.nameKr,member.nameEn].some(s=>sameName(s,name)))return fail(403,"mismatch");
      }else if(!prior||prior.memberId!==member.id||prior.authTime!==p.authTime)return fail(401,"renew");
      const expires=prior?.memberId===member.id&&!expired?Math.min(freshExpiry,prior.expires):freshExpiry;
      if(!Number.isFinite(expires))return fail(401,"renew");
      if(!p.mail){
        if(!validKey(member.id)||!await bind("memberLinks/"+member.id,{uid:p.uid,expires}))return fail(403,"linked");
      }
      const until=Math.min(expires,nextMidnight(now));
      const grant={authTime:p.authTime,memberId:member.id,until,expires,method:p.mail?"custom":"google.com"};
      if(login){
        await write({[key]:grant});
        return res.status(200).json({name:member.name,until,expires});
      }
      if(!(prior.until>now))return fail(401,"recheck");
      return await save(b,{read,write,now},res,fail);
    }catch{return fail(503)}
  };
}
async function save({item,source,version},{read,write,now},res,fail){
  const {locationId}=item;
  const [bucket,id]=source?source.split("/"):[null,randomUUID()];
  const oldKey=source&&"inventory/"+source;
  const previous=source?await read(oldKey):null;
  if(source&&(!previous||String(previous.updatedAt||previous.createdAt||"")!==version))return fail(409,"changed");
  const target=previous?.locationId===locationId?bucket:locationId;
  const newKey="inventory/"+target+"/"+id;
  if(newKey!==oldKey){
    if(!ids.has(locationId)&&!await read("settings/locations/"+locationId))return fail(400,"location");
    if(await read("settings/hiddenLocations/"+locationId))return fail(400,"location");
    if(await read(newKey))return fail(409,"changed");
  }
  const stamp=new Date(now).toISOString();
  const data={...previous,...item,cat:item.categories[0],createdAt:previous?.createdAt||stamp,
    updatedAt:stamp,updatedBy:"일반 구성원"};
  if(previous&&"detailLocation" in previous)data.detailLocation=item.loc;
  if(previous&&"image" in previous&&"img" in item)data.image=item.img;
  // A move is the only operation that can clear the source. Always pair it
  // with the destination copy, carrying the same identifier and legacy data.
  const updates={[newKey]:data};
  if(oldKey&&oldKey!==newKey)updates[oldKey]=null;
  await write(updates);
  return res.status(200).json({ref:target+"/"+id});
}
// Only remove expired Atlas metadata. Do not delete Firebase Auth accounts.
async function cleanup(read,transact,now=Date.now()){
  for(const path of ["memberAccess","memberLinks","mailChallenges"]){
    const records=await read(path);
    const expired=row=>path==="mailChallenges"?row?.sent+3600000<=now:row?.expires<=now;
    for(const [id,row] of Object.entries(records||{})){
      if(validKey(id)&&expired(row)){
        await transact(path+"/"+id,current=>expired(current)?null:undefined);
      }
    }
  }
}
module.exports={createHandler,cleanup};
