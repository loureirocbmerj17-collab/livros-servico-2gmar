import ts from 'typescript';import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';import {pathToFileURL} from 'node:url';import {PGlite} from '@electric-sql/pglite';import {PDFDocument} from 'pdf-lib';
const qa=path.resolve('.qa');fs.mkdirSync(qa,{recursive:true});
function compile(source,dest){source=source.replace("import {database} from '../lib/database';","const database={prepare:(...args)=>globalThis.testDb.prepare(...args),batch:(...args)=>globalThis.testDb.batch(...args)};");fs.writeFileSync(path.join(qa,dest+'.mjs'),ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ES2022,target:ts.ScriptTarget.ES2022}}).outputText.replace(/from '\.\/([^']+)'/g,"from './$1.mjs'"))}
for(const n of ['attachment-model','attachment-server','drive-server','attachments-pdf','personnel-events','sisgeo-fleet','fleet-inventory','mail-service','account-server','manual-personnel','notifications','book-model','brand','handwriting','pdf-fonts','pdf','scale','sisgeo','monthly-pdf','service-policy','person-label','nautica-model','nautica-brand','nautica-pdf','nautica-server','ssmt-model','ssmt-pdf','ssmt-server','supervisor-model','supervisor-weather','supervisor-pdf','supervisor-server','beach-scale','adjunto-model','adjunto-server','adjunto-pdf','signature-import','saved-signature'])compile(fs.readFileSync('app/'+n+'.ts','utf8'),n);
compile(fs.readFileSync('lib/database.ts','utf8'),'database');compile(fs.readFileSync('lib/storage.ts','utf8'),'storage');
const {folderFiles,matchesDay,newestScale,driveFileTimes,folderSubfolders,monthFolder}=await import(pathToFileURL(path.join(qa,'scale.mjs')));
const {resolveScaleName,parseScale}=await import(pathToFileURL(path.join(qa,'scale.mjs')));
const namedPeople=[{rg:'12345',rank:'CAPITÃO',name:'ALFA FERREIRA'},{rg:'23456',rank:'CAPITÃO',name:'BETA COSTA'}];
assert.equal(resolveScaleName('CAP ALFA FERREIRA',namedPeople).value,'CAP ALFA FERREIRA RG 12345');
assert.equal(resolveScaleName('CAP ALFA FERREIRA',[]).resolved,false);
assert.equal(resolveScaleName('CAP ALFA FERREIRA',[...namedPeople,{...namedPeople[0],rg:'34567'}]).resolved,false);
assert.equal(resolveScaleName('CAP ALFA FERREIRA',[{...namedPeople[0],rank:'MAJOR'}]).resolved,false);
assert.equal(resolveScaleName('CAP ALFA',namedPeople).resolved,false);
assert.equal(resolveScaleName('A CRITÉRIO DO OF DE OPERAÇÕES.',namedPeople).named,false);
assert.equal(resolveScaleName('CAP RG 99998 ALFA FERREIRA',namedPeople).value,'CAP RG 99998 ALFA FERREIRA');
const scalePdf=await PDFDocument.create(),scalePage=scalePdf.addPage([620,800]);
for(const [text,x,y] of [['SERVICO PARA O DIA 05 DE NOVEMBRO DE 2035',40,760],['FUNCAO',40,720],['MILITAR DE SERVICO',240,720],['SOBREAVISO',460,720],['OF. CHEFE DE OPERACOES',40,695],['CAP ALFA FERREIRA',240,695],['CAP OUTRO MILITAR',460,695],['CHEFE DA GUARNICAO ASE 999',40,670],['CAP BETA COSTA',240,670],['CAP ALFA FERREIRA',460,670]])scalePage.drawText(text,{x,y,size:9});
const scaleBytes=await scalePdf.save();
const parsedNamed=await parseScale(scaleBytes.slice(),'2035-11-05',namedPeople);assert.equal(parsedNamed.crew[0],'CAP ALFA FERREIRA RG 12345');assert.equal(parsedNamed.crew[6],'CAP BETA COSTA RG 23456');assert.ok(!parsedNamed.crew.join(' ').includes('OUTRO'));
const parsedUnknown=await parseScale(scaleBytes.slice(),'2035-11-05');assert.equal(parsedUnknown.crew[0],'CAP ALFA FERREIRA');assert.match(parsedUnknown.warnings.join(' '),/sem RG vinculado/);
const freePdf=await PDFDocument.create(),freePage=freePdf.addPage([620,800]);
for(const [text,x,y] of [['SERVICO PARA O DIA 05 DE NOVEMBRO DE 2035',40,760],['FUNCAO',40,720],['MILITAR DE SERVICO',240,720],['SOBREAVISO',460,720],['OF. CHEFE DE OPERACOES',40,695],['ALFA FERREIRA',240,695],['CAP SOBREAVISO',460,695],['CHEFE DA GUARNICAO ASE 999',40,670],['ASP BETA COSTA',240,670],['MOTO AQUATICA AMA-E',40,645],['A CRITERIO DO OF DE OPERACOES',240,645]])freePage.drawText(text,{x,y,size:9});
const parsedFree=await parseScale(await freePdf.save(),'2035-11-05');
assert.equal(parsedFree.crew[0],'ALFA FERREIRA');assert.equal(parsedFree.crew[6],'ASP BETA COSTA');
assert.ok(parsedFree.nauticalOperators.includes('A CRITERIO DO OF DE OPERACOES'));
const {captureScale}=await import(pathToFileURL(path.join(qa,'service-policy.mjs')));
const captured=captureScale(parsedFree);assert.equal(captured.date,'2035-11-05');assert.ok(captured.assignments.some(a=>a.text==='ALFA FERREIRA'));assert.ok(!JSON.stringify(captured).includes('CAP SOBREAVISO'));
assert.equal(captureScale(parsedNamed).assignments[0].text,'CAP ALFA FERREIRA');
const {applySisgeoData,blank:statsBlank}=await import(pathToFileURL(path.join(qa,'book-model.mjs')));
const beforeStats={...statsBlank('2035-11-05'),prevention:['99','88','',''],rescues:['9','8','',''],deactivation:'18:05'};
const statsResult={found:true,date:'2035-11-05',patch:{prevention:['7','','',''],rescues:['0','','','']},source:{queriedAt:'2035-11-05T21:00:00Z'}};
const importedStats=applySisgeoData(beforeStats,statsResult,'2035-11-05');assert.deepEqual(importedStats.prevention,['7','88','','']);assert.equal(importedStats.deactivation,'18:05');assert.equal(beforeStats.prevention[0],'99');assert.equal(applySisgeoData(beforeStats,{found:false},'2035-11-05'),beforeStats);assert.equal(applySisgeoData(beforeStats,statsResult,'2035-11-06'),beforeStats);
assert.deepEqual(folderFiles('<tr data-id="doc123"><td aria-label="27 DE OUTUBRO Google Docs Shared"></td></tr><tr data-id="pdf123"><td aria-label="28 DE OUTUBRO.pdf Shared"></td></tr>'),[{id:'doc123',name:'27 DE OUTUBRO',type:'doc'},{id:'pdf123',name:'28 DE OUTUBRO.pdf',type:'pdf'}]);
assert.equal(matchesDay('13 OUTUBRO','2026-10-13'),true);
const yearHtml='<tr data-id="outId123456789012"><td aria-label="OUTUBRO Shared folder"></td></tr><tr data-id="novId123456789012"><td aria-label="NOVEMBRO Shared folder"></td></tr><tr data-id="marId123456789012"><td aria-label="MARÇO Shared folder"></td></tr><tr data-id="docxx"><td aria-label="montagem de escala Google Docs Shared"></td></tr>';
assert.deepEqual(folderSubfolders(yearHtml).map(f=>f.name),['OUTUBRO','NOVEMBRO','MARÇO']);
assert.equal(monthFolder(folderSubfolders(yearHtml),'2026-11-01').id,'novId123456789012');
assert.equal(monthFolder(folderSubfolders(yearHtml),'2026-10-31').id,'outId123456789012');
assert.equal(monthFolder(folderSubfolders(yearHtml),'2026-03-05').id,'marId123456789012');
assert.throws(()=>monthFolder(folderSubfolders(yearHtml),'2026-12-01'),/DEZEMBRO não encontrada/);
assert.throws(()=>monthFolder([{id:'a',name:'NOVEMBRO 2025'}],'2026-11-01'),/NOVEMBRO não encontrada/);
assert.equal(monthFolder(folderSubfolders('<tr data-id="x"><td aria-label="27 DE OUTUBRO Google Docs Shared"></td></tr>'),'2026-10-27'),null);
assert.deepEqual(folderFiles(yearHtml).map(f=>f.name),['montagem de escala']);
assert.equal(matchesDay('27 DE OUTUBRO','2026-10-27'),true);
assert.equal(matchesDay('27 DE OUTUBRO DE 2025','2026-10-27'),false);
assert.equal(matchesDay('28 DE OUTUBRO.pdf','2026-10-27'),false);
assert.equal(newestScale([{id:'old',modifiedAt:10},{id:'new',modifiedAt:20}]).id,'new');
assert.equal(newestScale([{id:'old',modifiedAt:20,createdAt:10},{id:'new',modifiedAt:20,createdAt:15}]).id,'new');
assert.throws(()=>newestScale([{id:'unknown'},{id:'new',modifiedAt:20}]),/mais recente/);
const driveMetadata=JSON.stringify([[['file-id',[],'25 DE OUTUBRO','application/pdf',0,null,0,0,0,1700000000000,1800000000000]]]).replace(/./g,c=>'\\x'+c.charCodeAt(0).toString(16).padStart(2,'0'));
assert.equal(driveFileTimes("window['_DRIVE_ivd'] = '"+driveMetadata+"';").get('file-id').modifiedAt,1800000000000);


const sql=new PGlite();await sql.exec(fs.readFileSync('supabase/schema.sql','utf8'));
await sql.exec(fs.readFileSync('supabase/access-rules.sql','utf8'));
await sql.exec(fs.readFileSync('supabase/nautica.sql','utf8'));await sql.exec(fs.readFileSync('supabase/ssmt.sql','utf8'));
await sql.exec(fs.readFileSync('supabase/migrations/20261031011506_supervisor_book.sql','utf8'));
await sql.exec(fs.readFileSync('supabase/migrations/20261031180758_account_mail_notifications.sql','utf8').replace(',anon,authenticated',''));
await sql.exec(fs.readFileSync('supabase/migrations/20261127160737_private_book_attachments.sql','utf8').replace(',anon,authenticated',''));
const {createDatabase}=await import(pathToFileURL(path.join(qa,'database.mjs')));
const client={async query(q,values){const r=await sql.query(q,values);return {rows:r.rows,rowCount:r.affectedRows??r.rows.length}},release(){}};
globalThis.testDb=createDatabase(()=>({...client,async connect(){return client}}));

globalThis.scaleCrew=['CAP RG 99998 TESTE'];
compile(fs.readFileSync('app/api/service/route.ts','utf8').replace("import { DEFAULT_FOLDER, folderId, loadScale } from '../../scale';","import { DEFAULT_FOLDER, folderId } from '../../scale'; const loadScale=async()=>{if(!globalThis.scaleCrew)throw Error('Indisponível');return {crew:globalThis.scaleCrew,adjunto:globalThis.scaleAdjunto||''}};").replace("import { database } from '../../../lib/database';","const database=globalThis.testDb;").replace("from '../../../lib/storage'","from './storage'").replace(/from '\.\.\/\.\.\/([^']+)'/g,"from './$1'"),'route');
const {POST,GET}=await import(pathToFileURL(path.join(qa,'route.mjs')));const {blank}=await import(pathToFileURL(path.join(qa,'book-model.mjs')));
let cookie='';const password='Test-password-42!',setupToken='TEST-ONLY-INITIAL-SETUP-CODE-32-CHARS';process.env.SETUP_TOKEN=setupToken;
async function post(op,data={},status=200){const r=await POST(new Request('https://test.local/api/service',{method:'POST',headers:{origin:'https://test.local',cookie},body:JSON.stringify({op,...data})}));const v=await r.json();assert.equal(r.status,status,JSON.stringify(v));if(r.headers.get('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0];if(status===200&&op==='user'&&data.email===undefined)await sql.query("UPDATE livros.users SET email=rg||'@example.test' WHERE rg=$1",[String(data.rg)]);return v}
async function get(params,session=cookie){
 const response=await GET(new Request('https://test.local/api/service?'+params,{headers:{cookie:session}}));
 if(response.ok&&response.headers.get('content-type')?.includes('application/pdf')){
  const {extractText}=await import('unpdf');const {text}=await extractText(new Uint8Array(await response.clone().arrayBuffer()),{mergePages:true});
  assert.doesNotMatch(text,/\b(?:undefined|null)\b/,'PDF sem identificação inválida: '+params);
  assert.match(text,/RG\s+9999[0-9]/,'PDF mantém RG do signatário: '+params);
 }
 return response;
}
assert.equal((await get('op=monthPdf&month=2026-10','')).status,401);
await post('setup',{rg:'99999',name:'TESTE ADMIN',password},403);
await post('setup',{rg:'99999',name:'TESTE ADMIN',password,setupToken});
assert.equal((await get('op=list')).status,428);
await post('profile',{rg:'99999',current:password,password,email:'admin@example.test'});
await post('setup',{rg:'88888',name:'OUTRO ADMIN',password,setupToken},409);
await post('user',{rg:'99998',name:'TESTE OFICIAL',role:'officer',active:true,password});await post('user',{rg:'99997',name:'TESTE SUBCMT',role:'reviewer',active:true,password});
// Admin edits email without resetting an existing account's first access state.
await post('user',{rg:'99998',name:'TESTE OFICIAL',role:'officer',active:true,email:'INVALID'},400);
await post('user',{rg:'99998',name:'TESTE OFICIAL',role:'officer',active:true,email:'  Official@Example.test '});
let listedUsers=await (await get('op=users')).json();
assert.equal(listedUsers.find(p=>p.rg==='99998').email,'official@example.test');
assert.ok(!('password' in listedUsers[0]));
await sql.query("INSERT INTO livros.password_resets(token_hash,rg,password_hash,email,expires_at) SELECT 'admin-email-test',rg,password,email,now()+interval '30 minutes' FROM livros.users WHERE rg='99998'");
await post('user',{rg:'99998',name:'TESTE OFICIAL',role:'officer',active:true,email:'corrected@example.test'});
assert.equal((await sql.query("SELECT count(*) n FROM livros.password_resets WHERE token_hash='admin-email-test'")).rows[0].n,0);
await post('user',{rg:'99996',name:'TESTE PRACA',role:'enlisted',active:true,password});await post('login',{rg:'0099996',password});for(const op of ['list','book','pdf','monthPdf','history','users','personnelDirectory','dependencies'])assert.equal((await get('op='+op+'&date=2026-10-23')).status,403);await post('save',{},403);await post('resolveAssignment',{},403);
await post('login',{rg:'99998',password:'wrong'},401);await post('login',{rg:'99998',password});
const drawing=JSON.stringify({width:600,height:180,strokes:[[[10,80],[50,40],[80,90],[100,30],[130,70],[200,60],[300,80],[500,50]]]});
assert.equal((await get('op=monthPdf&type=supervisor&month=2026-10')).status,404);
const data=blank('2026-10-23');assert.equal(data.divers,'Não');assert.equal(data.riders,'Não');assert.deepEqual(data.support,Array(8).fill('0'));Object.assign(data,{crew:['OFICIAL DE TESTE RG 99998',...Array(11).fill(''),'MOTORISTA TESTE ASE','MOTORISTA TESTE AR'],activation:'07:00',deactivation:'18:05',prevention:['96','45','20','1'],rescues:Array(4).fill('0'),physical:Array(4).fill(''),forms:Array(4).fill('')});const date=data.date;
data.personnelEvents=[{id:'test-event',kind:'delay',military:{rg:'12345',name:'TESTE',rank:'CB'},replacement:{rg:'',name:'',rank:''},situation:'',duration:'',reason:'Trânsito',time:'08:35',notes:''}];
data.personnelManual='Relato anterior';data.absencesManual='Observação anterior';
await post('save',{date,version:0,data});
assert.match((await (await get('op=book&date='+date)).json()).data.absences,/08:35/);await post('sign',{date,version:1,data,password},400);await post('sign',{date,version:1,data:{...data,crew:['OUTRO RG 99997',...data.crew.slice(1)]},password,drawing},403);globalThis.scaleCrew=null;await post('sign',{date,version:1,data,password,drawing},403);await post('resolveAssignment',{date,password,reason:'Permuta autorizada para assumir este serviço.'});await post('sign',{date,version:1,data,password,drawing});assert.match((await sql.query('SELECT data FROM livros.books WHERE date=$1',[date])).rows[0].data,/Permuta autorizada/);await assert.rejects(sql.query('DELETE FROM livros.assignment_events'));
await post('save',{date,version:1,data},409);await post('save',{date,version:2,data});await post('sign',{date,version:3,data,password,drawing});
await post('login',{rg:'99997',password});
await post('save',{date,version:4,data},403);
await post('review',{date,version:4,password},409);
for(const type of ['supervisor','adjunto','nautica','ssmt']){
 const officerReview=JSON.stringify({rg:'99998',attestation:'test-officer'});
 await sql.query('INSERT INTO livros.service_attestations VALUES($1,$2,1,$3,$4,$3,$4)',[date,type,'99998',officerReview]);
}
const recordedVistos=await (await get('op=dependencies&date='+date)).json();
assert.deepEqual(recordedVistos.map(d=>[d.id,d.officerComplete,d.complete]),[
 ['supervisor',true,true],['adjunto',true,true],['nautica',true,false],['ssmt',true,false]
]);
const {extractText}=await import('unpdf');
const pdfText=async query=>{
 const response=await get(query);
 assert.equal(response.status,200);
 return (await extractText(new Uint8Array(await response.arrayBuffer()),{mergePages:true})).text;
};
for(const query of ['op=pdf&date='+date,'op=monthPdf&month=2026-10']){
 const text=await pdfText(query);
 assert.match(text,/SITUAÇÃO NA EMISSÃO DO PDF/);
 assert.match(text,/SSMT: Visto do Oficial de Dia registrado.*Conferência da chefia pendente/);
 assert.match(text,/Náutica: Visto do Oficial de Dia registrado.*Conferência da chefia pendente/);
 assert.match(text,/Adjunto: Visto do Oficial de Dia registrado/);
}
assert.doesNotMatch(await pdfText('op=pdf&date='+date+'&version=4'),/SITUAÇÃO NA EMISSÃO DO PDF/);
await post('review',{date,version:4,password},409);
await sql.query("UPDATE livros.service_attestations SET officer_signature=$1 WHERE date=$2 AND book_type IN ('nautica','ssmt')",[JSON.stringify({chief:{attestation:'test-chief'},rg:'99998',attestation:'test-officer'}),date]);
await post('review',{date,version:4,password});
await post('login',{rg:'99998',password});await post('save',{date,version:5,data},409);
await assert.rejects(sql.query("UPDATE livros.books SET status='Rascunho'"));await assert.rejects(sql.query('DELETE FROM livros.books'));await assert.rejects(sql.query("UPDATE livros.revisions SET status='Rascunho'"));await assert.rejects(sql.query('DELETE FROM livros.revisions'));
const rev=(await sql.query('SELECT * FROM livros.revisions ORDER BY version')).rows;assert.equal(rev.length,5);assert.equal(JSON.parse(rev[1].data).signatureDrawing,drawing);assert.equal(rev[2].signature,null);
const before=(await sql.query('SELECT * FROM livros.books')).rows[0];assert.equal(before.pdf,'');const original=Buffer.from(await (await get('op=pdf&date='+date)).arrayBuffer()).toString('base64');fs.writeFileSync(path.join(qa,'daily.pdf'),Buffer.from(original,'base64'));
const data2={...data,date:'2026-10-24'};await post('save',{date:data2.date,version:0,data:data2});
// Texto lido da escala (objeto enviado pela tela) não impede salvar e não é gravado; outros objetos continuam recusados.
{const cap=d=>({date:d,source:{name:'21 DE FEVEREIRO'},assignments:[{label:'OF. DE DIA',text:'CAP BM TESTE 99997'}]});const d3={...data,date:'2027-02-21',scaleCapture:cap('2027-02-21')};await post('save',{date:d3.date,version:0,data:d3});const saved=await (await get('op=book&date='+d3.date)).json();assert.equal(saved.data.scaleCapture,undefined,'texto da escala não compõe o livro');assert.deepEqual(saved.data.crew,data.crew);
 await post('save',{date:'2027-02-19',version:0,data:{...data,date:'2027-02-19',extra:{a:1}}},400);}
assert.equal((await get('op=monthPdf&month=2026-13')).status,400);assert.equal((await get('op=monthPdf&month=2026-09')).status,404);
const month=await get('op=monthPdf&month=2026-10');assert.equal(month.status,200);assert.match(month.headers.get('content-type'),/application\/pdf/);assert.equal(month.headers.get('cache-control'),'private, no-store');
const monthly=new Uint8Array(await month.arrayBuffer());fs.writeFileSync(path.join(qa,'monthly.pdf'),monthly);
const dailyDoc=await PDFDocument.load(original),monthDoc=await PDFDocument.load(monthly);const draftPdf=await (await get('op=pdf&date='+data2.date)).arrayBuffer();assert.equal(monthDoc.getPageCount(),1+dailyDoc.getPageCount()+(await PDFDocument.load(draftPdf)).getPageCount());
assert.equal((await sql.query('SELECT pdf FROM livros.books WHERE date=$1',[date])).rows[0].pdf,'');
const single=await get('op=pdf&date='+date+'&version=2');assert.equal(single.status,200);assert.ok((await single.arrayBuffer()).byteLength>1000);
// Legacy 12-slot book must retain exactly the same data and signature through review.
const legacy={...data,date:'2026-10-22',crew:data.crew.slice(0,12),signatureDrawing:drawing};
await sql.query('INSERT INTO livros.books VALUES($1,$2,$3,1,$4,$5,$6,NULL,$2,$7,$8)',[legacy.date,'99998','TESTE OFICIAL','Assinado',JSON.stringify(legacy),'legacy-attestation',new Date().toISOString(),original]);
for(const type of ['supervisor','adjunto','nautica','ssmt'])await sql.query('INSERT INTO livros.service_attestations VALUES($1,$2,1,$3,$4,$3,$4)',[legacy.date,type,'99998',JSON.stringify({chief:{attestation:'test-chief'},rg:'99998',attestation:'test-officer'})]);await post('login',{rg:'99997',password});await post('review',{date:legacy.date,version:1,password});const kept=(await sql.query('SELECT data,signature FROM livros.books WHERE date=$1',[legacy.date])).rows[0];assert.equal(kept.data,JSON.stringify(legacy));assert.equal(kept.signature,'legacy-attestation');
// Batch must roll back all writes when one fails.
await assert.rejects(globalThis.testDb.batch([globalThis.testDb.prepare('INSERT INTO settings VALUES(?,?)').bind('rollback','x'),globalThis.testDb.prepare('INSERT INTO users(rg) VALUES(?)').bind('bad')]));assert.equal((await sql.query("SELECT * FROM livros.settings WHERE key='rollback'")).rows.length,0);
await import('./nautica-cases.mjs').then(m=>m.run({post,get,sql,drawing,password,qa}));
console.log('PASS PostgreSQL: setup protection; login; author/reviewer permissions; signature; retification versions; immutable reviewed books and history; monthly auth/date/missing month/page count; signed download; legacy signature preservation; atomic rollback.');

await import('./ssmt-cases.mjs').then(m=>m.run({post,get,sql,drawing,password,qa}));

const tables=['books','revisions','nautical_books','nautical_revisions','ssmt_books','ssmt_revisions'];
const snapshots={};for(const table of tables)snapshots[table]=(await sql.query(`SELECT to_jsonb(t)-'pdf' d FROM livros.${table} t ORDER BY date,version`)).rows;
await sql.exec(fs.readFileSync('supabase/migrations/20261030172746_pdf_on_demand.sql','utf8'));
for(const table of tables){assert.deepEqual((await sql.query(`SELECT to_jsonb(t)-'pdf' d FROM livros.${table} t ORDER BY date,version`)).rows,snapshots[table]);assert.equal((await sql.query(`SELECT count(*) n FROM livros.${table} WHERE pdf<>''`)).rows[0].n,0);}
await post('login',{rg:'99998',password});
for(const [type,day] of [['pdf','2026-10-23'],['nauticalPdf','2026-11-02'],['ssmtPdf','2026-12-12']]){const r=await get('op='+type+'&date='+day+'&version=1');assert.equal(r.status,200);assert.ok((await r.arrayBuffer()).byteLength>1000);}
await assert.rejects(sql.query("UPDATE livros.revisions SET pdf='payload'"));
console.log('PASS data-only migration: exact preservation of all data/signatures/history; zero PDF bytes; downloads from stored data.');
await import('./supervisor-cases.mjs').then(m=>m.run({post,get,sql,drawing,password,qa}));
await sql.exec(fs.readFileSync('supabase/migrations/20261031091146_adjunto_book.sql','utf8'));
await import('./adjunto-cases.mjs').then(m=>m.run({post,get,sql,drawing,password,qa}));
await import('./independent-reviews.mjs').then(m=>m.run({post,sql,password,drawing}));
await import('./review-queue.mjs').then(m=>m.run({post,get,sql,password}));
await import('./form-audit.mjs').then(m=>m.run({post,get,sql,password,drawing}));
await import('./account-notifications.mjs').then(m=>m.run({post,get,sql,password,qa}));
await import('./fleet-cases.mjs').then(m=>m.run({sql,get,post,password}));
await import('./attachment-cases.mjs').then(m=>m.run({sql,get,post,password}));
await import('./attachment-http.mjs').then(m=>m.run({sql}));
// The three books share the POST route and use the same upstream payload.
{
 const previous=globalThis.fetch;
 const queries=[];
 globalThis.fetch=async(_url,options)=>{
  queries.push(JSON.parse(options.body));
  return Response.json([{Grupamento:'2GMAR',Posto:'TESTE',CodigoParcial:1,PrevencaoTotal:8,ResgateTotal:2,PerdidoTotal:1,ApoioTotal:0,OutroTotal:0}]);
 };
 try{
  const date='2026-11-27';
  await post('login',{rg:'99998',password});
  const officer=await post('sisgeo',{date});
  await post('login',{rg:'99996',password});
  await post('sisgeo',{date},403);
  const supervisor=await post('sisgeo',{date,book:'supervisor'});
  const adjunto=await post('sisgeo',{date,book:'adjunto'});
  assert.deepEqual(queries.map(q=>q.grupamento),Array(3).fill('2GMAR,D3/M,D4/M,D5/M'));
  assert.ok(queries.every(q=>q.dataInicio===date+' 00:00:00'&&q.dataFim===date+' 23:59:59'));
  assert.deepEqual(officer.patch.prevention,['8','','','']);
  assert.deepEqual(supervisor.stats,{preventions:'8',rescues:'2',lost:'1'});
  assert.deepEqual(adjunto.stats,{preventions:'8',rescues:'2'});
 }finally{globalThis.fetch=previous;}
}

await sql.exec(fs.readFileSync('supabase/migrations/20261129143500_discard_officer_draft.sql','utf8'));
{
 const day='2026-11-29', data=blank(day);
 await post('login',{rg:'99998',password});
 await post('discardOfficerDraft',{date,version:5},409);
 data.notes='Versão de teste descartada';
 const first=await post('save',{date:day,version:0,data});
 await post('discardOfficerDraft',{date:day,version:first.version+1},409);
 await post('login',{rg:'99997',password});
 await post('discardOfficerDraft',{date:day,version:first.version},403);
 await post('login',{rg:'99998',password});
 await post('discardOfficerDraft',{date:day,version:first.version});
 assert.equal(await (await get('op=book&date='+day)).json(),null);
 assert.equal((await (await get('op=history&date='+day)).json()).length,1);
 await post('save',{date:day,version:first.version,data},409);
 await post('login',{rg:'99997',password});
 const second=await post('save',{date:day,version:0,data:blank(day)});
 assert.equal(second.version,first.version+1);
 assert.equal((await (await get('op=book&date='+day)).json()).author,'99997');
 assert.equal((await get('op=pdf&date='+day+'&version='+first.version)).status,200);
}
await sql.exec(fs.readFileSync('supabase/migrations/20261129150000_discard_all_book_drafts.sql','utf8'));
{
 const day='2026-11-28', owner='99996';
 const entries=[['nautica','nautical','nautical'],['ssmt','ssmt','ssmt'],['supervisor','supervisor','supervisor'],['adjunto','adjunto','adjunto']];
 await post('login',{rg:owner,password});
 for(const [kind,table,op] of entries){
  const existing=(await sql.query(`SELECT data FROM livros.${table}_books LIMIT 1`)).rows[0];
  const payload=JSON.stringify({...JSON.parse(existing.data),date:day,
   ...(table==='nautical'?{purchases:[{id:'draft-fuel',equipment:'AMA',fuel:'Gasolina',liters:5,receipt:''}]}:{})});
  const create=rg=>sql.query(`INSERT INTO livros.${table}_books(date,author,author_name,version,status,data,actor,updated,pdf)
   VALUES($1,$2,'Teste',1,'Rascunho',$3,$2,'2026-11-28T20:00:00Z','') RETURNING version`,[day,rg,payload]);
  assert.equal((await create(owner)).rows[0].version,1);
  assert.equal((await (await get(`op=${op}Book&date=${day}`)).json()).discardable,true);
  await post('discardBookDraft',{kind,date:day,version:2},409);
  await post('discardBookDraft',{kind,date:day,version:1});
  assert.equal(await (await get(`op=${op}Book&date=${day}`)).json(),null);
  if(table==='nautical') assert.equal((await sql.query('SELECT id FROM livros.nautical_purchases WHERE date=$1',[day])).rows.length,0);
  assert.equal((await create('99998')).rows[0].version,2);
  await post('discardBookDraft',{kind,date:day,version:2},403);
  const history=await (await get(`op=${op}History&date=${day}`)).json();
  assert.equal(history.find(row=>row.version===1).actor,owner);
  assert.equal((await get(`op=${op}Pdf&date=${day}&version=1`)).status,200);
 }
}
await sql.close();

await import('./personnel-events.mjs');

{
 const {candidateDay,serviceHeaderDate,documentServiceDate}=await import('../.qa/scale.mjs');
 for(const title of ['18 DE NOVEMBRO','18 DE NOVEMBRRO'])assert.equal(documentServiceDate(title+'\n2° GMAR\nSERVIÇO PARA O DIA DE NOVEMBRO DE 2026 (FEIRA)'),'2026-11-18');
 assert.equal(documentServiceDate('18 DE OUTUBRO\nSERVICO PARA O DIA DE NOVEMBRO DE 2026'),'');
 assert.equal(documentServiceDate('18 DE NOVEMBRO\nSERVICO PARA O DIA 17 DE NOVEMBRO DE 2026'),'2026-11-17');
 assert.equal(documentServiceDate('2° GMAR\nSERVICO PARA O DIA DE NOVEMBRO DE 2026\n18 DE NOVEMBRO'),'');
 assert.equal(documentServiceDate('31 DE NOVEMBRO\nSERVICO PARA O DIA DE NOVEMBRO DE 2026'),'');
 assert.equal(candidateDay('13 DE NOVEMBRRO','2026-11-13'),true);
 assert.equal(candidateDay('12 DE NOVEMBRO','2026-11-13'),false);
 for(const title of ['13 DE NOVEMBRRO DE 2026','13 DE NOVEM BRO DE 2026','13 DE NOV DE 2026','13/11/2026'])
  assert.equal(serviceHeaderDate('SERVICO PARA O DIA '+title),'2026-11-13');
 assert.equal(serviceHeaderDate('SERVICO PARA O DIA 31/11/2026'),'');
 // Escala real de 01/12/2026: palavras trocadas no cabeçalho.
 for(const h of ['SERVIÇO PARA O DIA DE 01 DEZEMBRO DE 2026 (TERÇA - FEIRA)','SERVICO PARA O DIA 01 DEZEMBRO 2026','SERVICO PARA O DIA 1º DE DEZEMBRO DE 2026','SERVICO PARA O DIA 01 DE DEZEMBRO DE 2026'])assert.equal(serviceHeaderDate(h),'2026-12-01',h);
 assert.equal(documentServiceDate('01 DE DEZEMBRO\nSERVIÇO PARA O DIA DE 01 DEZEMBRO DE 2026 (TERÇA - FEIRA)\nEm, 01 De Dezembro De 2026'),'2026-12-01');
 assert.equal(serviceHeaderDate('SERVICO PARA O DIA DE 02 DEZEMBRO DE 2026'),'2026-12-02');
 assert.equal(serviceHeaderDate('SERVICO PARA O DIA DE 31 NOVEMBRO DE 2026'),'','data impossível continua recusada');
 assert.equal(serviceHeaderDate('SERVICO PARA O DIA 01 OUTUBRO DE 2026'),'2026-10-01');
 assert.equal(serviceHeaderDate('OBSERVACAO 13/11/2026'),'');
 assert.equal(serviceHeaderDate('SERVICO PARA O DIA 13/11/2026 SERVICO PARA O DIA 12/11/2026'),'');
 assert.equal(serviceHeaderDate('SERVICO PARA O DIA 12/11/2026'),'2026-11-12');
 console.log('PASS scale dates: typo, split month, abbreviation, numeric header, invalid dates and conflicts.');
}

// SisGeO stats transport regressions: recover transient failure, report persistent failure, preserve auth boundary.
{
 const {loadSisgeo}=await import('../.qa/sisgeo.mjs');
 const previous=globalThis.fetch, warn=console.warn;
 const date='2026-11-26';
 const rows=[{Grupamento:'2GMAR',Posto:'TESTE',CodigoParcial:1,PrevencaoTotal:3,ResgateTotal:0,PerdidoTotal:0,ApoioTotal:0,OutroTotal:0}];
 let attempts=0;
 try{
  console.warn=()=>{};
  globalThis.fetch=async()=>{if(++attempts===1)throw new TypeError('fetch failed',{cause:{code:'ECONNRESET'}});return Response.json(rows);};
  assert.equal((await loadSisgeo(date)).patch.prevention[0],'3');assert.equal(attempts,2);
  attempts=0;
  globalThis.fetch=async()=>{attempts++;throw new TypeError('fetch failed',{cause:{code:'UND_ERR_CONNECT_TIMEOUT'}});};
  const recovered=await loadSisgeo(date,async body=>{
   assert.equal(JSON.parse(body).dataInicio,date+' 00:00:00');
   return Response.json(rows);
  });
  assert.equal(recovered.patch.prevention[0],'3');assert.equal(attempts,1);
  attempts=0;globalThis.fetch=async()=>{attempts++;throw new TypeError('fetch failed');};
  await assert.rejects(loadSisgeo(date),{message:/Não foi possível conectar/,status:503});assert.equal(attempts,2);
  attempts=0;globalThis.fetch=async()=>{attempts++;return new Response(null,{status:302,headers:{Location:'/Sisgeo/Entrar'}});};
  await assert.rejects(loadSisgeo(date),/restringiu o acesso/);assert.equal(attempts,1);
  // Servidor temporário (Vercel Sandbox): caminho padrão em produção.
  attempts=0;globalThis.fetch=async()=>{attempts++;throw new TypeError('fetch failed');};
  let sent;const viaSandbox=await loadSisgeo(date,undefined,async body=>{sent=JSON.parse(body);return Response.json(rows);});
  assert.equal(viaSandbox.patch.prevention[0],'3');assert.equal(attempts,0);
  assert.deepEqual(sent,{grupamento:'2GMAR,D3/M,D4/M,D5/M',dataInicio:date+' 00:00:00',dataFim:date+' 23:59:59',agrupado:false,evesp:'',somenteFechadas:false});
  await assert.rejects(loadSisgeo(date,undefined,async()=>{throw Object.assign(new Error('payment_required'),{status:402});}),{message:/cota mensal gratuita/,status:503});assert.equal(attempts,0);
  globalThis.fetch=async()=>{attempts++;return Response.json(rows);};
  await assert.rejects(loadSisgeo(date,undefined,async()=>{throw new Error('sandbox caiu');}),{message:/preencha manualmente ou cole a mensagem/,status:503});assert.equal(attempts,0,'falha do servidor temporário não espera a conexão direta bloqueada');
  await assert.rejects(loadSisgeo(date,undefined,async()=>new Response(null,{status:504})),/não retornou as estatísticas/);assert.equal(attempts,0);
  await assert.rejects(loadSisgeo(date,undefined,async()=>new Response(null,{status:302})),/restringiu o acesso/);
 }finally{globalThis.fetch=previous;console.warn=warn;}
}
