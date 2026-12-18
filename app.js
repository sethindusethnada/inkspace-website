import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js';
import { getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword, sendEmailVerification, sendPasswordResetEmail, signOut, onAuthStateChanged, updateProfile } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';

// Replace these values with your Firebase Web App configuration.

const firebaseConfig = {
  apiKey: "AIzaSyBMv1t3WxCyQu2ECL3_CI2-GvvvPP61A7Q",
  authDomain: "inkspace-blog-9bb07.firebaseapp.com",
  projectId: "inkspace-blog-9bb07",
  storageBucket: "inkspace-blog-9bb07.firebasestorage.app",
  messagingSenderId: "1015104444635",
  appId: "1:1015104444635:web:7a09b48883a465d7ee54fe",
  measurementId: "G-SM0B3FPLY4"
};
eplace this after deploying the Cloudflare Worker.
const API_BASE = 'https://YOUR-WORKER-NAME.YOUR-SUBDOMAIN.workers.dev';

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const $ = (id) => document.getElementById(id);
let authMode = 'login';
let posts = [];
let selectedPost = null;
let editingSlug = null;

function show(id){ $(id).classList.remove('hidden'); }
function hide(id){ $(id).classList.add('hidden'); }
function message(id,text,type=''){ $(id).textContent=text; $(id).className=`form-message ${type}`; }
function escapeHTML(value=''){return String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function dateLabel(value){const d=new Date(value);return Number.isNaN(d.getTime())?'':d.toLocaleDateString(undefined,{year:'numeric',month:'short',day:'numeric'});}
function slugify(s){return s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,55)||'article';}
function excerpt(s){return s.length>145?s.slice(0,145)+'…':s;}

async function api(path, options={}){
  const headers={...(options.headers||{})};
  if(options.auth){const user=auth.currentUser;if(!user)throw new Error('Please sign in first.');headers.Authorization=`Bearer ${await user.getIdToken(true)}`;}
  if(options.body){headers['Content-Type']='application/json';}
  const response=await fetch(`${API_BASE}${path}`,{...options,headers});
  const data=await response.json().catch(()=>({error:'The server returned an invalid response.'}));
  if(!response.ok)throw new Error(data.error||`Request failed (${response.status}).`);
  return data;
}

async function loadPosts(){
  $('status').textContent='Loading articles…';
  try{const data=await api('/api/posts');posts=data.posts||[];renderPosts();$('status').textContent=posts.length?'':'No articles yet. Sign in and publish the first one!';}
  catch(e){$('status').textContent=`Could not load articles: ${e.message}`;$('status').className='notice error';}
}
function renderPosts(){
  $('posts-grid').innerHTML=posts.map(p=>`<article class="post-card" data-slug="${escapeHTML(p.slug)}"><span class="post-meta">${escapeHTML(p.author||'InkSpace member')} · ${escapeHTML(dateLabel(p.createdAt))}</span><h3>${escapeHTML(p.title)}</h3><p>${escapeHTML(excerpt(p.body||''))}</p><span class="post-meta">READ ARTICLE →</span></article>`).join('');
  document.querySelectorAll('.post-card').forEach(card=>card.addEventListener('click',()=>openPost(card.dataset.slug)));
}
function openPost(slug){const post=posts.find(p=>p.slug===slug);if(!post)return;selectedPost=post;$('read-meta').textContent=`${post.author||'InkSpace member'} · ${dateLabel(post.createdAt)}`;$('read-title').textContent=post.title;$('read-body').textContent=post.body;const mine=auth.currentUser&&auth.currentUser.uid===post.authorUid;$('read-owner-actions').classList.toggle('hidden',!mine);show('read-modal');}

$('login-open').addEventListener('click',()=>{authMode='login';updateAuthForm();show('auth-modal');});
$('auth-switch').addEventListener('click',()=>{authMode=authMode==='login'?'register':'login';updateAuthForm();});
function updateAuthForm(){const reg=authMode==='register';$('auth-title').textContent=reg?'Create your account':'Welcome back';$('auth-submit').textContent=reg?'Register':'Login';$('auth-switch').textContent=reg?'Already registered? Login':'Need an account? Register';$('name-label').classList.toggle('hidden',!reg);$('display-name').required=reg;$('password').autocomplete=reg?'new-password':'current-password';message('auth-message','');}
$('auth-form').addEventListener('submit',async e=>{e.preventDefault();const email=$('email').value.trim(),password=$('password').value;const button=$('auth-submit');button.disabled=true;try{
  if(authMode==='register'){const name=$('display-name').value.trim();if(!name)throw new Error('Enter a display name.');const cred=await createUserWithEmailAndPassword(auth,email,password);await updateProfile(cred.user,{displayName:name});await sendEmailVerification(cred.user);await signOut(auth);message('auth-message','Account created! Check your email and verify your address, then log in.','success');$('auth-form').reset();}
  else{const cred=await signInWithEmailAndPassword(auth,email,password);await cred.user.reload();if(!cred.user.emailVerified){await signOut(auth);throw new Error('Please verify your email before publishing. Check your inbox for the verification link.');}hide('auth-modal');}
}catch(err){message('auth-message',friendlyError(err));}finally{button.disabled=false;}});
function friendlyError(e){const map={'auth/email-already-in-use':'That email already has an account.','auth/invalid-email':'Enter a valid email address.','auth/weak-password':'Choose a stronger password (at least 6 characters).','auth/invalid-credential':'Email or password is incorrect.','auth/too-many-requests':'Too many attempts. Please try again later.'};return map[e.code]||e.message||'Something went wrong.';}
$('logout-button').addEventListener('click',()=>signOut(auth));
onAuthStateChanged(auth,user=>{const verified=user&&user.emailVerified;$('user-label').textContent=verified?(user.displayName||user.email):'Guest';$('login-open').classList.toggle('hidden',!!user);$('logout-button').classList.toggle('hidden',!user);$('write-open').classList.toggle('hidden',!verified);});
$('write-open').addEventListener('click',()=>{editingSlug=null;$('post-form').reset();$('editor-title').textContent='Write an article';$('publish-button').textContent='Publish article';message('post-message','');show('editor-modal');});
$('post-form').addEventListener('submit',async e=>{e.preventDefault();const user=auth.currentUser;if(!user)return message('post-message','Please log in first.','error');if(!user.emailVerified)return message('post-message','Verify your email before publishing.','error');const title=$('post-title').value.trim(),body=$('post-body').value.trim();if(!title||!body)return message('post-message','Please complete both fields.','error');const button=$('publish-button');button.disabled=true;try{const payload={title,body};if(editingSlug){await api(`/api/posts/${encodeURIComponent(editingSlug)}`,{method:'PUT',auth:true,body:JSON.stringify(payload)});}else{const slug=`${slugify(title)}-${crypto.randomUUID().slice(0,8)}`;await api('/api/posts',{method:'POST',auth:true,body:JSON.stringify({...payload,slug})});}hide('editor-modal');await loadPosts();}catch(err){message('post-message',err.message,'error');}finally{button.disabled=false;}});
$('edit-post').addEventListener('click',()=>{if(!selectedPost)return;editingSlug=selectedPost.slug;$('post-title').value=selectedPost.title;$('post-body').value=selectedPost.body;$('editor-title').textContent='Edit article';$('publish-button').textContent='Save changes';message('post-message','');hide('read-modal');show('editor-modal');});
$('delete-post').addEventListener('click',async()=>{if(!selectedPost||!confirm('Delete this article permanently?'))return;try{await api(`/api/posts/${encodeURIComponent(selectedPost.slug)}`,{method:'DELETE',auth:true});hide('read-modal');await loadPosts();}catch(e){alert(e.message);}});
document.querySelectorAll('[data-close]').forEach(b=>b.addEventListener('click',()=>hide(b.dataset.close)));
document.querySelectorAll('.modal').forEach(m=>m.addEventListener('click',e=>{if(e.target===m)hide(m.id);}));
loadPosts();
