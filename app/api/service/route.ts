import {attachmentKind} from '../../attachment-model';
import {bookTables,canonicalAttachments} from '../../attachment-server';
import {personalDrafts} from '../../notifications';
import {applyPersonnelEvents} from '../../personnel-events';
import {captureScale} from '../../service-policy';
import {accountAction,needsProfile} from '../../account-server';
import {savedSignature,saveSignature,removeSavedSignature} from '../../saved-signature';
import {mailReady,mailProvider} from '../../mail-service';
import {adjuntoGet,adjuntoPost} from '../../adjunto-server';
import {supervisorGet,supervisorPost} from '../../supervisor-server';
import {ssmtGet,ssmtPost} from '../../ssmt-server';
import {nauticalGet,nauticalPost} from '../../nautica-server';
import {personLabel} from '../../person-label';
import {normalizeRg,assignmentRg,canSignAssigned,dependencies,dependencyStatus,dependencySummary} from '../../service-policy';
import { makeMonthlyPdf } from '../../monthly-pdf';
import { loadSisgeo } from '../../sisgeo';
import { database } from '../../../lib/database';
import {makeNauticalPdf} from '../../nautica-pdf';
import {makeSsmtPdf} from '../../ssmt-pdf';
import { downloadPdf, removeLegacyPdfs } from '../../../lib/storage';
import { timingSafeEqual } from 'node:crypto';
export const runtime='nodejs';
export const maxDuration=60;
import { blank, validateBook, roles } from '../../book-model';
import { makePdf } from '../../pdf';
import { readDrawing } from '../../handwriting';
import { DEFAULT_FOLDER, folderId, loadScale } from '../../scale';
export const dynamic='force-dynamic';
const db=()=>database;
async function loadUnitScale(date:string){const [folder,people]=await Promise.all([db().prepare('SELECT value FROM settings WHERE key=?').bind('scaleFolder').first<any>(),db().prepare('SELECT rg,name,rank FROM users WHERE active=1').all()]);return loadScale(folder?.value||DEFAULT_FOLDER,date,people.results);}
async function officerBookWithCurrentVistos(book:any){
 const rows=(await db().prepare('SELECT * FROM livros.service_attestations WHERE date=?').bind(book.date).all()).results;
 return {...book,currentDependencySummary:dependencySummary(dependencies(rows,book.author))};
}
const nauticalContext=()=>({db:db(),check,hash,downloadPdf,scale:loadUnitScale});
const clean=(u:any)=>({rg:u.rg,name:u.name,role:u.role,active:u.active,rank:u.rank,firstLogin:u.first_login,email:u.email||'',needsProfile:needsProfile(u),nauticaChief:!!u.nautica_chief,ssmtChief:!!u.ssmt_chief});
const json=(v:any,status=200,extra:any={})=>v instanceof Response?v:Response.json(v,{status,headers:{'Cache-Control':'no-store',...extra}});
const hash=async(s:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))).map(b=>b.toString(16).padStart(2,'0')).join('');
async function password(p:string,salt=crypto.randomUUID()){const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(p),'PBKDF2',false,['deriveBits']);const bits=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:new TextEncoder().encode(salt),iterations:100000},key,256);return salt+':'+Array.from(new Uint8Array(bits)).map(x=>x.toString(16).padStart(2,'0')).join('');}
async function check(p:string,stored:string){return await password(p,stored.split(':')[0])===stored;}
async function me(req:Request){const cookie=req.headers.get('cookie')?.match(/(?:^|;\s*)gmar_session=([^;]+)/)?.[1];if(!cookie)return null;return await db().prepare("SELECT u.*,(u.rg=(SELECT value FROM livros.settings WHERE key='nauticalChief')) AS nautica_chief,(u.rg=(SELECT value FROM livros.settings WHERE key='ssmtChief')) AS ssmt_chief FROM users u JOIN sessions s ON s.rg=u.rg WHERE s.id=? AND s.expires>? AND u.active=1").bind(await hash(cookie),Date.now()).first<any>();}
async function issue(rg:string){const token=crypto.randomUUID()+crypto.randomUUID();await db().prepare('INSERT INTO sessions VALUES(?,?,?)').bind(await hash(token),rg,Date.now()+8*3600000).run();return {'Set-Cookie':`gmar_session=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=28800`};}
function fail(msg:string,status=400):never{throw Object.assign(new Error(msg),{status});}
export async function GET(req:Request){try{
 const url=new URL(req.url),op=url.searchParams.get('op');const u=await me(req);
 if(op==='me'){const count=await db().prepare('SELECT count(*) n FROM users').first<any>();return json({user:u?clean(u):null,setup:Number(count.n)===0});}
 if(!u)fail('Entre com seu RG e senha.',401);
 if(needsProfile(u))fail('Atualize seu cadastro e crie uma senha pessoal para continuar.',428);
 if(op==='myDrafts')return json(await personalDrafts(db(),u));
 if(op==='savedSignature')return json(await savedSignature(db(),u));
 if(op==='dayPersonnel'){const date=url.searchParams.get('date')||'';if(!/^\d{4}-\d{2}-\d{2}$/.test(date))fail('Data inválida.');try{const scale=await nauticalContext().scale(date);const text=JSON.stringify([scale.crew,scale.adjunto,scale.beachPosts,scale.serviceAssignments]);const rgs=new Set((text.match(/\b\d{3,12}\b/g)||[]).map(normalizeRg));const people=(await db().prepare('SELECT rg,name,rank FROM users WHERE active=1 ORDER BY name').all()).results;return json({found:true,capture:captureScale(scale),people:people.filter((p:any)=>rgs.has(p.rg)),source:scale.source});}catch{return json({found:false,people:[],message:'Escala indisponível. Adicione os militares manualmente.'});}}
 if(op==='mailStatus'){if(u.role!=='admin')fail('Acesso restrito.',403);return json({configured:mailReady(),provider:mailProvider(),cronConfigured:!!process.env.CRON_SECRET,logs:(await db().prepare("SELECT m.id,m.kind,m.rg,coalesce(u.name,'') AS name,m.recipient,m.service_date,m.book_type,m.status,m.attempts,m.detail,m.created_at,m.updated_at FROM livros.mail_log m LEFT JOIN livros.users u ON u.rg=m.rg WHERE m.created_at>now()-interval '45 days' ORDER BY m.updated_at DESC LIMIT 600").all()).results});}
 if(op==='operationalOverview'){const row=await db().prepare('SELECT date,status,data FROM livros.nautical_books ORDER BY date DESC LIMIT 1').first<any>();const vehicle=await db().prepare('SELECT date,status,data FROM livros.ssmt_books ORDER BY date DESC LIMIT 1').first<any>();return json({ssmt:vehicle?{date:vehicle.date,status:vehicle.status,inventory:JSON.parse(vehicle.data).inventory}:null,nautica:row?{date:row.date,status:row.status,inventory:JSON.parse(row.data).inventory}:null});}
 if(op?.startsWith('adjunto'))return json(await adjuntoGet(op,u,url,nauticalContext()));
 if(op==='monthPdf'&&url.searchParams.get('type')==='adjunto')return json(await adjuntoGet('adjuntoMonthPdf',u,url,nauticalContext()));
 if(op?.startsWith('supervisor'))return json(await supervisorGet(op,u,url,nauticalContext()));
 if(op==='monthPdf'&&url.searchParams.get('type')==='supervisor')return json(await supervisorGet('supervisorMonthPdf',u,url,nauticalContext()));
 if(op?.startsWith('ssmt'))return json(await ssmtGet(op,u,url,nauticalContext()));
 if(op==='monthPdf'&&url.searchParams.get('type')==='ssmt')return json(await ssmtGet('ssmtMonthPdf',u,url,nauticalContext()));
 if(op?.startsWith('nautical'))return json(await nauticalGet(op,u,url,nauticalContext()));
 if(op==='monthPdf'&&url.searchParams.get('type')==='nautica')return json(await nauticalGet('nauticalMonthPdf',u,url,nauticalContext()));
 if(u.role==='enlisted')fail('Este acesso é restrito aos oficiais.',403);
 if(op==='personnelDirectory')return json((await db().prepare('SELECT rg,name,rank FROM users WHERE active=1 ORDER BY name').all()).results);
 if(op==='dependencies'){const book=await db().prepare('SELECT author FROM books WHERE date=?').bind(url.searchParams.get('date')).first<any>();const rows=(await db().prepare('SELECT * FROM livros.service_attestations WHERE date=?').bind(url.searchParams.get('date')).all()).results;return json(dependencies(rows,book?.author||u.rg));}
 if(op==='scaleConfig'){const row=await db().prepare('SELECT value FROM settings WHERE key=?').bind('scaleFolder').first<any>();return json({folder:row?.value||DEFAULT_FOLDER});}
 if(op==='users'){if(u.role!=='admin')fail('Acesso restrito à administração.',403);return json((await db().prepare('SELECT rg,name,rank,role,active,email FROM users ORDER BY name').all()).results);}
 if(op==='reviewQueue'){
  if(!['reviewer','admin'].includes(u.role))fail('Acesso restrito ao subcomandante e à administração.',403);
  const month=url.searchParams.get('month')||'';
  if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))fail('Mês inválido.');
  const books=(await db().prepare('SELECT date,author,author_name,version,status,updated,review FROM books WHERE date LIKE ? ORDER BY date').bind(month+'-%').all()).results;
  const attestations=(await db().prepare('SELECT * FROM livros.service_attestations WHERE date LIKE ?').bind(month+'-%').all()).results;
  return json(books.map((book:any)=>{
   const deps=dependencies(attestations.filter((a:any)=>a.date===book.date),book.author);
   const reasons=[...(book.status==='Rascunho'?['Aguardando assinatura do Oficial de Dia.']:[]),...(book.author===u.rg?['Outro subcomandante deve conferir este livro.']:[]),...deps.filter(d=>!d.complete).map(d=>d.name+': '+dependencyStatus(d))];
   return {...book,dependencies:deps,reasons:book.status==='Conferido'?[]:reasons,group:book.status==='Conferido'?'reviewed':book.status==='Assinado'&&!reasons.length?'ready':'pending'};
  }));
 }
 if(op==='list')return json((await db().prepare('SELECT date,author,author_name,version,status,updated FROM books ORDER BY date DESC').all()).results);
 const date=url.searchParams.get('date');
 if(op==='monthPdf'){if((url.searchParams.get('type')||'officer')!=='officer')fail('Este tipo de livro ainda não está disponível.',400);const month=url.searchParams.get('month')||'';if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))fail('Mês inválido.');const records=(await db().prepare('SELECT date,author,author_name,status,version,data,signature,review,updated FROM books WHERE date LIKE ? ORDER BY date').bind(month+'-%').all()).results;if(!records.length)fail('Nenhum livro salvo neste mês.',404);const attestations=(await db().prepare('SELECT * FROM livros.service_attestations WHERE date LIKE ?').bind(month+'-%').all()).results;const books=records.map((book:any)=>({...book,currentDependencySummary:dependencySummary(dependencies(attestations.filter((row:any)=>row.date===book.date),book.author))}));const bytes=await makeMonthlyPdf(month,books,undefined,makePdf);return downloadPdf(bytes,`Livro-Oficial-${month}.pdf`);}
 if(op==='book'){const book=await db().prepare("SELECT b.date,b.author,b.author_name,b.version,b.status,b.data,b.signature,b.review,b.updated,(b.status='Rascunho' AND b.signature IS NULL AND b.review IS NULL AND NOT EXISTS (SELECT 1 FROM livros.revisions r WHERE r.date=b.date AND (r.status<>'Rascunho' OR r.signature IS NOT NULL OR r.review IS NOT NULL))) AS discardable FROM books b WHERE b.date=?").bind(date).first<any>();return json(book?{...book,data:JSON.parse(book.data)}:null);}
 if(op==='history')return json((await db().prepare('SELECT version,actor,updated,status,data,signature,review FROM revisions WHERE date=? ORDER BY version DESC').bind(date).all()).results);
 if(op==='pdf'){const version=url.searchParams.get('version');const b=await db().prepare(version?"SELECT r.*, CASE WHEN r.status='Rascunho' THEN r.actor ELSE b.author END AS author, CASE WHEN r.status='Rascunho' AND b.author IS DISTINCT FROM r.actor THEN trim(concat_ws(' ',u.rank,u.name)) ELSE b.author_name END AS author_name FROM revisions r LEFT JOIN books b ON b.date=r.date LEFT JOIN users u ON u.rg=r.actor WHERE r.date=? AND r.version=?":'SELECT * FROM books WHERE date=?').bind(...(version?[date,Number(version)]:[date])).first<any>();if(!b)fail('PDF não encontrado.',404);const bytes=Uint8Array.from(atob(await makePdf(version?b:await officerBookWithCurrentVistos(b))),c=>c.charCodeAt(0));return downloadPdf(bytes,`Livro-Oficial-${date}${version?'-v'+Number(version):''}.pdf`);}
 fail('Operação desconhecida.',404);
 }catch(e:any){if(!e.status)console.error('service_failure',{code:typeof e.code==='string'&&/^[A-Z0-9_]{1,60}$/.test(e.code)?e.code:'UNKNOWN'});return json({error:e.status?e.message:'Não foi possível concluir a operação. Tente novamente ou contate a administração.'},e.status||500);}}
export async function POST(req:Request){try{
 if(req.headers.get('origin')!==new URL(req.url).origin)fail('Origem inválida.',403);
 const input=await req.text();if(input.length>250000)fail('Conteúdo muito extenso. Reduza o texto ou simplifique a assinatura.');const b=JSON.parse(input);const op=b.op;let u=await me(req);
 if(['profile','forgotPassword','resetPassword'].includes(op)){const result=await accountAction(op,b,u,{db:db(),password,check});return json({ok:true,message:result.message},200,result.renewSession?await issue(result.renewSession):{});}
 if(op==='setup'||op==='login'){
 const rg=normalizeRg(b.rg);if(!/^\d{3,12}$/.test(rg)||typeof b.password!=='string')fail('Informe RG e senha.');
 if(op==='setup'){
 const expected=process.env.SETUP_TOKEN||'';const supplied=typeof b.setupToken==='string'?b.setupToken:'';if(expected.length<32||supplied.length>256||!timingSafeEqual(Buffer.from(await hash(expected)),Buffer.from(await hash(supplied))))fail('Código de configuração inicial inválido.',403);
 if(b.password.length<8)fail('Use uma senha com pelo menos 8 caracteres.');if(!String(b.name||'').trim())fail('Informe nome e posto.');
 const results=await db().batch([db().prepare("SELECT pg_advisory_xact_lock(2042026)"),db().prepare("INSERT INTO users(rg,name,role,password) SELECT ?,?,'admin',? WHERE NOT EXISTS(SELECT 1 FROM users)").bind(rg,String(b.name).slice(0,150),await password(b.password))]);const r=results[1];if(!r.meta.changes)fail('A configuração inicial já foi realizada.',409);
 }else{
 const key='rg:'+rg;const a=await db().prepare('SELECT * FROM attempts WHERE key=?').bind(key).first<any>();if(a&&a.expires>Date.now()&&a.count>=8)fail('Muitas tentativas. Aguarde 15 minutos.',429);
 await db().prepare('INSERT INTO attempts VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET count=CASE WHEN attempts.expires<? THEN 1 ELSE attempts.count+1 END,expires=CASE WHEN attempts.expires<? THEN excluded.expires ELSE attempts.expires END').bind(key,Date.now()+900000,Date.now(),Date.now()).run();
 const found=await db().prepare('SELECT * FROM users WHERE rg=? AND active=1').bind(rg).first<any>();if(!found||!await check(b.password,found.password))fail('RG ou senha incorretos.',401);await db().prepare('DELETE FROM attempts WHERE key=?').bind(key).run();
 }
 return json({ok:true},200,await issue(rg));}
 if(!u)fail('Sessão encerrada. Entre novamente.',401);
 if(needsProfile(u)&&op!=='logout')fail('Atualize seu cadastro e crie uma senha pessoal para continuar.',428);
 if(op==='saveSignature')return json(await saveSignature(db(),u,b.drawing));
 if(op==='removeSavedSignature')return json(await removeSavedSignature(db(),u));
 if(op==='sisgeo'){
  const book = b.book ?? 'officer';
  if (!['officer','supervisor','adjunto'].includes(book)) fail('Livro inválido.');
  if (book==='officer' && u.role==='enlisted') fail('Este acesso é restrito aos oficiais.',403);
  if (book!=='officer') {
   const url=new URL(req.url);
   url.searchParams.set('date',typeof b.date==='string'?b.date:'');
   const context=nauticalContext();
   return json(book==='supervisor'
    ? await supervisorGet('supervisorStats',u,url,context)
    : await adjuntoGet('adjuntoStats',u,url,context));
  }
  try { return json({found:true,...await loadSisgeo(b.date)}); }
  catch(e:any) { return json({found:false,message:e.message}); }
 }
 if(op==='discardOfficerDraft'||op==='discardBookDraft'){
  const kind=op==='discardOfficerDraft'?'officer':attachmentKind(b.kind);
  if(kind==='officer'&&u.role==='enlisted')fail('Este acesso é restrito aos oficiais.',403);
  if(typeof b.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(b.date)||!Number.isSafeInteger(b.version)||b.version<1)fail('Data ou versão de rascunho inválida.');
  const [table,revisions]=bookTables[kind];
  const old=await db().prepare(`SELECT author,version FROM livros.${table} WHERE date=?`).bind(b.date).first<{author:string,version:number}>();
  if(!old || old.version!==b.version) fail('O livro mudou. Reabra o serviço para ver a versão atual.',409);
  if(old.author!==u.rg && u.role!=='admin') fail('Somente o autor ou a administração pode descartar o rascunho.',403);
  const discarded=await db().prepare(`
   WITH removed AS (
    DELETE FROM livros.${table} AS book
    WHERE date=? AND version=? AND author=? AND status='Rascunho'
      AND signature IS NULL AND review IS NULL
      AND NOT EXISTS (SELECT 1 FROM livros.${revisions} r WHERE r.date=book.date
                      AND (r.status<>'Rascunho' OR r.signature IS NOT NULL OR r.review IS NOT NULL))
    RETURNING date,author,version
   )
   INSERT INTO admin_log(actor,action,updated)
   SELECT ?, 'Rascunho descartado (' || ? || '): ' || date ||
             ' · autor RG ' || author || ' · v' || version ||
             ' · motivo: não sou o responsável', ?
   FROM removed RETURNING id
  `).bind(b.date,b.version,old.author,u.rg,kind,new Date().toISOString()).first();
  if(!discarded) fail('Só é possível descartar um rascunho sem assinatura, conferência ou versão anterior assinada.',409);
  return json({ok:true});
 }
 if(typeof op==='string'&&op.startsWith('adjunto'))return json(await adjuntoPost(op,u,b,nauticalContext()));
 if(typeof op==='string'&&op.startsWith('supervisor'))return json(await supervisorPost(op,u,b,nauticalContext()));
 if(typeof op==='string'&&op.startsWith('ssmt'))return json(await ssmtPost(op,u,b,nauticalContext()));
 if(typeof op==='string'&&op.startsWith('nautical'))return json(await nauticalPost(op,u,b,nauticalContext()));
 if(u.role==='enlisted'&&!['logout','password'].includes(op))fail('Este acesso é restrito aos oficiais.',403);
 if(op==='cleanupLegacyPdfs'){
 if(u.role!=='admin')fail('Acesso restrito à administração.',403);
 for(const [table,revisions,render] of [['books','revisions',makePdf],['nautical_books','nautical_revisions',makeNauticalPdf],['ssmt_books','ssmt_revisions',makeSsmtPdf]] as const){
 const rows=(await db().prepare(`SELECT r.*,b.author,b.author_name FROM livros.${revisions} r JOIN livros.${table} b ON b.date=r.date`).all()).results;
 for(const row of rows){if(row.pdf)fail('Aplique a migração de PDFs antes da limpeza.',409);await render(row);}
 }
 const files=(await db().prepare("SELECT name FROM storage.objects WHERE bucket_id='livros-pdf' ORDER BY name").all()).results;
 await removeLegacyPdfs(files.map((f:any)=>f.name));
 await db().prepare('INSERT INTO admin_log(actor,action,updated) VALUES(?,?,?)').bind(u.rg,`PDFs legados removidos do armazenamento: ${files.length}; dados e assinaturas preservados.`,new Date().toISOString()).run();
 return json({ok:true,removed:files.length});
 }
 if(op==='resolveAssignment'){if(!/^\d{4}-\d{2}-\d{2}$/.test(b.date)||isNaN(Date.parse(b.date)))fail('Data inválida.');const reason=String(b.reason||'').trim();if(reason.length<20||reason.length>1500)fail('Descreva o motivo da substituição com 20 a 1500 caracteres.');const old=await db().prepare('SELECT author,status FROM books WHERE date=?').bind(b.date).first<any>();if(old&&(old.author!==u.rg||old.status==='Conferido'))fail('Este livro não permite alteração de responsabilidade.',403);if(!await check(String(b.password||''),u.password))fail('Confirme sua senha para registrar a substituição.',401);let previous='Escala indisponível';try{const folder=await db().prepare('SELECT value FROM settings WHERE key=?').bind('scaleFolder').first<any>();previous=(await loadUnitScale(b.date)).crew[0]||'Oficial não identificado na escala';}catch{}const replacement=`${u.rank||''} ${u.name} RG ${u.rg}`.trim();await db().prepare('INSERT INTO livros.assignment_events(date,book_type,actor,previous_assignment,replacement,reason,created_at) VALUES(?,?,?,?,?,?,?)').bind(b.date,'officer',u.rg,previous,replacement,reason,new Date().toISOString()).run();return json({replacement});}
 if(op==='scaleConfig'){if(u.role!=='admin')fail('Apenas a administração pode alterar a pasta.',403);const id=folderId(String(b.folder||''));await db().batch([db().prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').bind('scaleFolder',id),db().prepare('INSERT INTO admin_log(actor,action,updated) VALUES(?,?,?)').bind(u.rg,'Pasta de escalas alterada para '+id,new Date().toISOString())]);return json({folder:id});}
 if(op==='scale'){if(!/^\d{4}-\d{2}-\d{2}$/.test(b.date)||isNaN(Date.parse(b.date)))fail('Data inválida.');const row=await db().prepare('SELECT value FROM settings WHERE key=?').bind('scaleFolder').first<any>();try{const scale=await loadUnitScale(b.date);return json({found:true,...scale,capture:captureScale(scale)});}catch(e:any){return json({found:false,message:e.name==='TimeoutError'?'O Drive demorou a responder. Tente novamente ou preencha manualmente.':e.message});}}
 if(op==='logout'){const token=req.headers.get('cookie')?.match(/(?:^|;\s*)gmar_session=([^;]+)/)?.[1];if(token)await db().prepare('DELETE FROM sessions WHERE id=?').bind(await hash(token)).run();return json({ok:true},200,{'Set-Cookie':'gmar_session=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0'});}
 if(op==='password'){if(!await check(b.current,u.password))fail('Senha atual incorreta.');if(String(b.password).length<8)fail('A nova senha deve ter pelo menos 8 caracteres.');await db().batch([db().prepare('UPDATE users SET password=?,first_login=false WHERE rg=?').bind(await password(b.password),u.rg),db().prepare('DELETE FROM sessions WHERE rg=?').bind(u.rg)]);return json({ok:true},200,await issue(u.rg));}
 if(op==='user'){
 if(u.role!=='admin')fail('Somente a administração pode cadastrar usuários.',403);const rg=normalizeRg(b.rg);if(!/^\d{3,12}$/.test(rg)||!String(b.name).trim()||!['officer','reviewer','admin','enlisted'].includes(b.role))fail('Dados do usuário inválidos.');if(rg===u.rg&&(b.role!=='admin'||!b.active))fail('Você não pode remover seu próprio acesso administrativo.');
 const old=await db().prepare('SELECT * FROM users WHERE rg=?').bind(rg).first<any>();const chosen=String(b.password||(!old?rg:''));if(chosen&&chosen!==rg&&chosen.length<8)fail('Use pelo menos 8 caracteres ou o RG para acesso inicial.');const pw=chosen?await password(chosen):old.password;
 const email=String(b.email===undefined?old?.email||'':b.email).trim().toLowerCase();
 if(email&&(email.length>254||!/^\S+@[^\s@]+\.[^\s@]+$/.test(email)))fail('Informe um e-mail válido.');
 const emailChanged=email!==(old?.email||'');
 await db().batch([db().prepare('INSERT INTO users(rg,name,role,password,active,rank,first_login,email) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(rg) DO UPDATE SET name=excluded.name,role=excluded.role,password=excluded.password,active=excluded.active,rank=excluded.rank,first_login=excluded.first_login,email=excluded.email').bind(rg,String(b.name).slice(0,150),b.role,pw,b.active?1:0,String(b.rank??old?.rank??'').slice(0,60),chosen===rg?true:old?.first_login||false,email),...(emailChanged?[db().prepare('DELETE FROM livros.password_resets WHERE rg=?').bind(rg)]:[]),db().prepare('DELETE FROM sessions WHERE rg=?').bind(rg),db().prepare('INSERT INTO admin_log(actor,action,updated) VALUES(?,?,?)').bind(u.rg,`Usuário ${rg}: perfil ${b.role}; ativo ${!!b.active}; senha alterada ${!!b.password}; e-mail alterado ${emailChanged}`,new Date().toISOString())]);return json({ok:true});}
 if(!['save','sign','review'].includes(op))fail('Operação desconhecida.');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(b.date)||isNaN(Date.parse(b.date))||new Date(b.date).toISOString().slice(0,10)!==b.date)fail('Data inválida.');
 const old=await db().prepare('SELECT * FROM books WHERE date=?').bind(b.date).first<any>();
 if(!old && b.version!==0) fail('Este rascunho foi descartado. Reabra o serviço para começar novamente.',409);
 if(old?.status==='Conferido')fail('O livro já foi conferido e está bloqueado.',409);
 if(old&&old.version!==b.version)fail('Outra alteração foi salva. Reabra o livro para carregar a versão atual.',409);
 if(op!=='review'&&old&&old.author!==u.rg)fail('Apenas o autor pode editar este livro.',403);
 if(op==='review'&&(u.role!=='reviewer'||!old||old.status!=='Assinado'))fail('A conferência exige perfil de subcomandante e livro assinado.',403);
 if(op==='review'&&old.author===u.rg)fail('Outro subcomandante deve conferir o livro que você confeccionou.',403);
 const data=op==='review'?JSON.parse(old.data):b.data;
 if(!data||typeof data!=='object'||data.date!==b.date)fail('Conteúdo ou data inválidos.');if(op!=='review'&&(data.attachments!==undefined||JSON.parse(old?.data||'{}').attachments))data.attachments=await canonicalAttachments(db(),u,'officer',b.date,data.attachments,old);
 for(const key of ['crew','support','prevention','rescues','physical','forms'])if(!Array.isArray(data[key])||data[key].some((v:any)=>typeof v!=='string'))fail('Campos inválidos.');
 if(data.crew.length===12&&op!=='review')data.crew=[...data.crew,'',''];
 if(![12,roles.length].includes(data.crew.length)||data.support.length!==8||['prevention','rescues','physical','forms'].some(k=>data[k].length!==4))fail('Quantidades de campos inválidas.');
 // O texto lido da escala só é exibido durante o preenchimento; não compõe o livro e não é gravado.
 if(op!=='review'){delete data.scaleCapture;try{Object.assign(data,applyPersonnelEvents(data));}catch(e:any){fail(e.message);}}
 for(const [k,v] of Object.entries(data))if(!Array.isArray(v)&&typeof v!=='string')fail('Conteúdo inválido no campo '+k+'.');
 const events=(await db().prepare('SELECT * FROM livros.assignment_events WHERE date=? AND book_type=? AND actor=? ORDER BY id').bind(b.date,'officer',u.rg).all()).results;
 if(op!=='review'){delete data.assignmentAudit;delete data.dependencySummary;if(events.length)data.assignmentAudit=events.map((e:any)=>`${e.created_at} | RG ${e.actor} | Anterior: ${e.previous_assignment} | Responsável: ${e.replacement} | Motivo: ${e.reason}`).join('\n');}
 if(op==='sign'){
 if(assignmentRg(data.crew[0])!==u.rg)fail('O RG do Oficial de Dia no livro deve ser o mesmo do usuário. Use Solucionar responsabilidade para registrar uma substituição.',403);
 let assigned=false;try{const folder=await db().prepare('SELECT value FROM settings WHERE key=?').bind('scaleFolder').first<any>();assigned=canSignAssigned('officer',(await loadUnitScale(b.date)).crew,u.rg);}catch{}
 if(!assigned&&!events.length)fail('Não foi possível confirmar seu RG como Oficial de Dia na escala. Use Solucionar responsabilidade e registre a justificativa.',403);
 const deps=dependencies((await db().prepare('SELECT * FROM livros.service_attestations WHERE date=?').bind(b.date).all()).results,u.rg);data.dependencySummary=dependencySummary(deps);
 }
 if(op==='review'){const deps=dependencies((await db().prepare('SELECT * FROM livros.service_attestations WHERE date=?').bind(b.date).all()).results,old.author);if(deps.some(d=>!d.complete))fail('Conferência bloqueada. '+deps.filter(d=>!d.complete).map(d=>d.name+': '+dependencyStatus(d)).join('. '),409);}
 if(op==='sign'){if(!readDrawing(b.drawing))fail('Desenhe sua assinatura antes de confirmar.');data.signatureDrawing=b.drawing;const issues=validateBook(data);if(issues.length)fail(issues.join(' '));}
 if(op==='sign'||op==='review'){if(!b.password||!await check(b.password,u.password))fail('Confirme sua senha para assinar.',401);}
 const now=new Date().toISOString(),digest=await hash(JSON.stringify(data));
 const attestation=`${personLabel(u)} - RG ${u.rg} | ${now} | SHA-256 ${digest}${op==='review'?' | Supervisor, Adjunto, Náutica e SSMT: assinados e conferidos pelo Oficial de Dia.':''}`;
 let version=(old?.version||0)+1;
 const next:any={date:b.date,author:old?.author||u.rg,author_name:old?.author_name||personLabel(u),version,status:op==='review'?'Conferido':op==='sign'?'Assinado':'Rascunho',data:JSON.stringify(data),signature:op==='review'?old.signature:op==='sign'?attestation:null,review:op==='review'?attestation:null,actor:u.rg,updated:now};next.pdf='';
 if(old){const r=await db().prepare('UPDATE books SET version=?,status=?,data=?,signature=?,review=?,actor=?,updated=?,pdf=? WHERE date=? AND version=? AND status<>?').bind(version,next.status,next.data,next.signature,next.review,u.rg,now,next.pdf,b.date,b.version,'Conferido').run();if(!r.meta.changes)fail('A versão mudou. Reabra o livro.',409);}else{try{const inserted=await db().prepare('INSERT INTO books VALUES(?,?,?,?,?,?,?,?,?,?,?) RETURNING version').bind(next.date,next.author,next.author_name,version,next.status,next.data,next.signature,next.review,u.rg,now,next.pdf).first<{version:number}>();version=inserted!.version;}catch{fail('Já existe livro nesta data. Consulte o acervo.',409);}}
 return json({ok:true,version,status:next.status});
 }catch(e:any){if(!e.status)console.error('service_failure',{code:typeof e.code==='string'&&/^[A-Z0-9_]{1,60}$/.test(e.code)?e.code:'UNKNOWN'});return json({error:e.status?e.message:'Não foi possível concluir a operação. Tente novamente ou contate a administração.'},e.status||500);}}
