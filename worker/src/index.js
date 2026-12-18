import { createRemoteJWKSet, jwtVerify } from 'jose';

const GITHUB_API = 'https://api.github.com';
const jwks = createRemoteJWKSet(new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'));
const cors = {'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'GET,POST,PUT,DELETE,OPTIONS','Access-Control-Allow-Headers':'Authorization,Content-Type','Access-Control-Max-Age':'86400'};
const json = (data,status=200)=>new Response(JSON.stringify(data),{status,headers:{...cors,'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}});

async function verifyUser(request,env){
  const auth=request.headers.get('Authorization')||'';
  if(!auth.startsWith('Bearer '))throw new Error('Sign in is required.');
  const token=auth.slice(7);
  const {payload}=await jwtVerify(token,jwks,{issuer:`https://securetoken.google.com/${env.FIREBASE_PROJECT_ID}`,audience:env.FIREBASE_PROJECT_ID});
  if(!payload.sub||!payload.email||payload.email_verified!==true)throw new Error('A verified email account is required to publish.');
  return {uid:payload.sub,email:payload.email,name:payload.name||payload.email};
}
function githubHeaders(env){return {'Accept':'application/vnd.github+json','Authorization':`Bearer ${env.GITHUB_TOKEN}`,'X-GitHub-Api-Version':'2022-11-28','User-Agent':'InkSpace-Blog'};}
function apiUrl(env,path){return `${GITHUB_API}/repos/${env.GITHUB_OWNER}/${env.GITHUB_REPO}/contents/${path}`;}
async function githubGet(env,path){const r=await fetch(`${apiUrl(env,path)}?ref=${encodeURIComponent(env.GITHUB_BRANCH)}`,{headers:githubHeaders(env)});if(!r.ok){if(r.status===404)return null;throw new Error(`GitHub read failed (${r.status}).`);}return r.json();}
function decodeBase64(text){const binary=atob(text.replace(/\n/g,''));const bytes=Uint8Array.from(binary,c=>c.charCodeAt(0));return new TextDecoder().decode(bytes);}
function encodeBase64(text){const bytes=new TextEncoder().encode(text);let binary='';for(let i=0;i<bytes.length;i+=0x8000)binary+=String.fromCharCode(...bytes.subarray(i,i+0x8000));return btoa(binary);}
async function saveFile(env,path,content,message,sha){const r=await fetch(apiUrl(env,path),{method:'PUT',headers:githubHeaders(env),body:JSON.stringify({message,content:encodeBase64(content),branch:env.GITHUB_BRANCH,...(sha?{sha}:{})})});const data=await r.json();if(!r.ok)throw new Error(data.message||`GitHub save failed (${r.status}).`);return data;}
async function readPost(env,slug){const file=await githubGet(env,`posts/${slug}.json`);if(!file)return null;return {file,post:JSON.parse(decodeBase64(file.content))};}
async function listPosts(env){const r=await fetch(`${apiUrl(env,'posts')}?ref=${encodeURIComponent(env.GITHUB_BRANCH)}`,{headers:githubHeaders(env)});if(r.status===404)return [];if(!r.ok)throw new Error(`GitHub list failed (${r.status}).`);const files=await r.json();const posts=[];for(const f of files.filter(x=>x.type==='file'&&x.name.endsWith('.json')).slice(0,100)){try{const full=await fetch(f.download_url);if(!full.ok)continue;const p=await full.json();posts.push(p);}catch{}}return posts.sort((a,b)=>new Date(b.createdAt)-new Date(a.createdAt));}
async function handle(request,env){const url=new URL(request.url);if(request.method==='OPTIONS')return new Response(null,{status:204,headers:cors});if(url.pathname==='/api/health')return json({ok:true,service:'InkSpace API'});
  if(url.pathname==='/api/posts'&&request.method==='GET'){const posts=await listPosts(env);return json({posts});}
  if(url.pathname==='/api/posts'&&request.method==='POST'){
    const user=await verifyUser(request,env);const body=await request.json();const title=String(body.title||'').trim(),content=String(body.body||'').trim(),slug=String(body.slug||'');
    if(!/^[a-z0-9-]{3,80}$/.test(slug))return json({error:'Invalid article ID.'},400);if(!title||title.length>120||!content||content.length>15000)return json({error:'Title or article content is empty or too long.'},400);
    const path=`posts/${slug}.json`;if(await githubGet(env,path))return json({error:'An article with this ID already exists. Please try again.'},409);
    const now=new Date().toISOString();const post={slug,title,body:content,author:user.name,authorEmail:user.email,authorUid:user.uid,createdAt:now,updatedAt:now};await saveFile(env,path,JSON.stringify(post,null,2),`Add blog post: ${title}`);return json({ok:true,post},201);
  }
  const match=url.pathname.match(/^\/api\/posts\/([a-z0-9-]{3,80})$/);
  if(match){const slug=match[1];if(request.method==='PUT'||request.method==='DELETE'){const user=await verifyUser(request,env);const found=await readPost(env,slug);if(!found)return json({error:'Article not found.'},404);if(found.post.authorUid!==user.uid)return json({error:'You can only change your own articles.'},403);
      if(request.method==='DELETE'){const r=await fetch(apiUrl(env,`posts/${slug}.json`),{method:'DELETE',headers:githubHeaders(env),body:JSON.stringify({message:`Delete blog post: ${found.post.title}`,sha:found.file.sha,branch:env.GITHUB_BRANCH})});if(!r.ok)return json({error:'GitHub could not delete this article.'},502);return json({ok:true});}
      const body=await request.json();const title=String(body.title||'').trim(),content=String(body.body||'').trim();if(!title||title.length>120||!content||content.length>15000)return json({error:'Title or article content is empty or too long.'},400);const post={...found.post,title,body:content,updatedAt:new Date().toISOString()};await saveFile(env,`posts/${slug}.json`,JSON.stringify(post,null,2),`Update blog post: ${title}`,found.file.sha);return json({ok:true,post});
    }}
  return json({error:'Not found.'},404);
}
export default {async fetch(request,env){try{return await handle(request,env);}catch(e){const status=e.message==='Sign in is required.'||e.message.includes('verified email')?401:500;return json({error:e.message||'Server error.'},status);}}};
