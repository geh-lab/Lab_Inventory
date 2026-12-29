"use strict";
const {initializeApp,cert}=require("firebase-admin/app");
const {getAuth}=require("firebase-admin/auth");
const {getDatabase}=require("firebase-admin/database");
const {digest,createEmail}=require("../lib/email");
const {createHandler,cleanup}=require("../lib/member-service");
const project="lab-inventory-b7a6b";
const directory="https://firestore.googleapis.com/v1/projects/cnu-geh-lab/databases/(default)/documents/members";
const database="https://lab-inventory-b7a6b-default-rtdb.firebaseio.com/";
const opts=()=>({signal:AbortSignal.timeout(7000),cache:"no-store",redirect:"error"});

async function roster(){
  const fields=["name","nameKr","nameEn","email","status","group","deleted"];
  const url=new URL(directory);
  url.searchParams.set("pageSize","300");
  for(const f of fields)url.searchParams.append("mask.fieldPaths",f);
  const rows=[];
  for(let page=0;page<5;page++){
    const response=await fetch(url,opts());
    if(!response.ok)throw Error("directory");
    const {documents,nextPageToken}=await response.json();
    if(!Array.isArray(documents)||!documents.length)throw Error("directory");
    for(const {name,fields:f} of documents){
      if(!f||f.deleted&&f.deleted.booleanValue!==false)continue;
      const member={id:name.split("/").at(-1)};
      for(const key of fields)member[key]=f[key]?.stringValue||"";
      if(member.id&&member.name)rows.push(member);
    }
    if(!nextPageToken)return rows;
    url.searchParams.set("pageToken",nextPageToken);
  }
  throw Error("directory size");
}

async function verify(token){
  let claims;
  try{claims=await getAuth(admin()).verifyIdToken(token,true)}
  catch(err){if(err.code?.startsWith("auth/"))return null;throw err}
  const base={uid:claims.uid,authTime:claims.auth_time*1000};
  if(claims.firebase?.sign_in_provider==="custom"&&claims.atlasMail&&claims.uid==="mail-"+claims.atlasMail){
    return {...base,mail:true,memberId:claims.atlasMember,matchesEmail:email=>
      !!email&&digest(process.env.ATLAS_CODE_SECRET,email.trim().toLowerCase())===claims.atlasMail};
  }
  if(claims.firebase?.sign_in_provider!=="google.com"||!claims.email_verified||claims.email==="envlab1315@gmail.com")return null;
  const user=await getAuth(admin()).getUser(claims.uid);
  const google=user.providerData.find(i=>i.providerId==="google.com"&&i.email===claims.email);
  if(!google?.displayName||user.disabled||user.email!==claims.email||!user.emailVerified)return null;
  return {...base,name:google.displayName,email:claims.email};
}

let app;
function admin(){
  if(!app){
    const config=JSON.parse(process.env.ATLAS_DATABASE_SERVICE_ACCOUNT||"{}");
    if(config.type!=="service_account"||config.project_id!==project||!config.client_email||!config.private_key)throw Error("database config");
    app=initializeApp({credential:cert(config),databaseURL:database,projectId:project},"atlas");
  }
  return app;
}
const ref=path=>getDatabase(admin()).ref(path);
async function transact(key,update){
  // Keep the snapshot cached until commit; a cold transaction sees null first.
  const db=ref(key);
  const keep=()=>{};
  db.on("value",keep);
  try{
    await db.once("value");
    return (await db.transaction(update,undefined,false)).committed;
  }finally{db.off("value",keep)}
}
async function bind(key,grant){
  return transact(key,old=>{
    if(!old||old.expires<=Date.now()||old.uid===grant.uid)return grant;
  });
}
async function deliver(to,pin){
  const {ATLAS_SMTP_HOST:host,ATLAS_SMTP_USER:user,ATLAS_SMTP_PASSWORD:pass,ATLAS_SMTP_FROM:from}=process.env;
  if(!host||!user||!pass||!from)throw Error("mail config");
  const port=Number(process.env.ATLAS_SMTP_PORT||465);
  const mail=require("nodemailer").createTransport({host,port,secure:port===465,requireTLS:true,
    auth:{user,pass},connectionTimeout:8000,greetingTimeout:8000,socketTimeout:10000});
  await mail.sendMail({to,from,subject:"GEH Lab Atlas 로그인 인증번호",
    text:"인증번호는 "+pin+"입니다. 2분 안에 입력하세요. 직접 요청하지 않았다면 이 메일을 무시하세요."});
}
async function issue(member,hash){
  const token=await getAuth(admin()).createCustomToken("mail-"+hash,{atlasMail:hash,atlasMember:member.id});
  return {token};
}
const read=async path=>(await ref(path).get()).val();
const access=createHandler({verify,roster,read,write:data=>ref("/").update(data),bind});
module.exports=async (req,res)=>{
  if(req.method==="GET"){
    res.setHeader("Cache-Control","private, no-store");
    const secret=process.env.CRON_SECRET;
    if(!secret||secret.length<32||req.headers.authorization!=="Bearer "+secret)return res.status(401).end();
    try{await cleanup(read,transact);return res.status(204).end()}
    catch{return res.status(503).end()}
  }
  if(req.query?.mode!=="email")return access(req,res);
  res.setHeader("Cache-Control","private, no-store");
  if(req.method!=="POST"||!/^application\/json(?:\s*;|$)/i.test(req.headers["content-type"]||"")||Number(req.headers["content-length"])>2048)
    return res.status(400).json({error:"invalid"});
  try{
    const email=createEmail({roster,secret:process.env.ATLAS_CODE_SECRET,transact,deliver,issue});
    const result=await email(req.body);
    return res.status(result.error?400:200).json(result);
  }catch{return res.status(503).json({error:"unavailable"})}
};
