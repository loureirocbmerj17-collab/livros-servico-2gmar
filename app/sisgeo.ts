import { request } from 'node:https';

export const SISGEO_URL='https://sisgeo.cbmerj.rj.gov.br/Sisgeo/Mar/GetConsultaParciaisMaritimo';
const codes=['2GMAR','D3/M','D4/M','D5/M'];
const metrics=['PrevencaoTotal','ResgateTotal','PerdidoTotal','ApoioTotal','OutroTotal'];
export function parseSisgeo(rows:any,date:string){
 if(!Array.isArray(rows)||!rows.length||rows.length>10000)throw new Error('O SisGeO não retornou registros válidos para este dia.');
 const sums=codes.map(()=>metrics.map(()=>0)),seen=codes.map(()=>false),posts=new Map<string,any>();
 for(const r of rows){
  const i=codes.indexOf(r?.Grupamento);if(i<0)continue;
  if(typeof r.Posto!=='string'||metrics.some(k=>typeof r[k]!=='number'||!Number.isSafeInteger(r[k])||r[k]<0))throw new Error('O formato das estatísticas do SisGeO mudou. Use a mensagem ou preencha manualmente.');
  // Empty catalogue entries are not proof of a reported zero for the service.
  if(!(Number(r.CodigoParcial)>0||metrics.some(k=>r[k]>0)))continue;
  seen[i]=true;metrics.forEach((k,j)=>{sums[i][j]+=r[k];if(!Number.isSafeInteger(sums[i][j]))throw new Error('Quantitativo inválido.');});
  const name=r.Posto.trim(),key=r.Grupamento+'|'+name;const p=posts.get(key)||{unit:r.Grupamento,post:name,prevention:0,rescues:0};p.prevention+=r.PrevencaoTotal;p.rescues+=r.ResgateTotal;posts.set(key,p);
 }
 if(!seen.some(Boolean))throw Object.assign(new Error('Não há lançamentos identificados para este dia. Campos mantidos; ausência de lançamento não significa zero.'), {status: 422});
 const patch:any={prevention:sums.map((s,i)=>seen[i]?String(s[0]):''),rescues:sums.map((s,i)=>seen[i]?String(s[1]):'')};
 if(seen.every(Boolean))for(const [key,metric] of [['topPrevention','prevention'],['topRescue','rescues']]){const max=Math.max(...Array.from(posts.values()).map(p=>p[metric]));patch[key]=max?Array.from(posts.values()).filter(p=>p[metric]===max).map(p=>`${p.post} (${p.unit})`).join('; '):'NÃO HOUVE';patch[key+'Count']=String(max);}
 return {date,patch,units:codes.map((code,i)=>({code,reported:seen[i],prevention:sums[i][0],rescues:sums[i][1],lost:sums[i][2],aid:sums[i][3],other:sums[i][4]})),warnings:[...seen.flatMap((v,i)=>v?[]:[`Sem lançamento identificado em ${codes[i]}; os campos desta unidade serão preservados.`]),'Consulta inclui registros em andamento. Confira os quantitativos antes de assinar.'],source:{provider:'SisGeO',date,queriedAt:new Date().toISOString(),onlyClosed:false}};
}
const sisgeoUnavailable = (message: string) => Object.assign(new Error(message), {status: 503});
const retryableStatus = new Set([502, 503, 504]);
const safeCode = (value: unknown) => typeof value === 'string' && /^[A-Z][A-Z0-9_]{0,63}$/.test(value) ? value : undefined;
const waitBeforeRetry = () => new Promise<void>(resolve => setTimeout(resolve, 350));

const jsonHeaders = {'Content-Type': 'application/json', Accept: 'application/json'};

function queryWithFreshConnection(body: string, signal: AbortSignal): Promise<Response> {
 return new Promise((resolve, reject) => {
  const req = request(SISGEO_URL, {
   method: 'POST',
   headers: {...jsonHeaders, 'Content-Length': Buffer.byteLength(body)},
   agent: false,
   signal,
  }, res => {
   const status = res.statusCode ?? 502;
   const type = res.headers['content-type'] ?? '';
   if (status < 200 || status >= 300 || !type.includes('application/json') || status === 204 || status === 205) {
    res.destroy();
    resolve(new Response(null, {status, headers: {'Content-Type': type}}));
    return;
   }
   const chunks: Buffer[] = [];
   let bytes = 0;
   res.on('error', reject);
   res.on('data', (chunk: Buffer) => {
    bytes += chunk.length;
    if (bytes > 4000000) {
     req.destroy(new Error('Resposta do SisGeO excedeu o limite.'));
     return;
    }
    chunks.push(chunk);
   });
   res.on('end', () => resolve(new Response(Buffer.concat(chunks).toString('utf8'), {
    status, headers: {'Content-Type': type},
   })));
  });
  req.on('error', reject);
  req.end(body);
 });
}

// Desde 20/12/2026 as Functions de produção (gru1) não conseguem abrir conexão com o SisGeO
// (UND_ERR_CONNECT_TIMEOUT/ETIMEDOUT), mas uma Vercel Sandbox temporária na mesma região consegue.
// A consulta é a mesma do site (Relatório Marítimo): POST JSON sem autenticação.
const SISGEO_HOST = 'sisgeo.cbmerj.rj.gov.br';
const SANDBOX_SCRIPT = `const r=await fetch(process.env.SISGEO_URL,{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json'},body:process.env.SISGEO_BODY,redirect:'manual',signal:AbortSignal.timeout(25000)});const t=r.ok?await r.text():'';process.stdout.write(JSON.stringify({status:r.status,type:r.headers.get('content-type')||'',body:t}));`;
export type SandboxQuery = (body: string) => Promise<Response>;

export async function queryInTemporarySandbox(body: string): Promise<Response> {
 const {Sandbox} = await import('@vercel/sandbox');
 const sandbox = await Sandbox.create({
  region: 'gru1',
  timeout: 90000,
  persistent: false,
  resources: {vcpus: 1},
  networkPolicy: {allow: [SISGEO_HOST]},
  tags: {uso: 'sisgeo-estatisticas'},
  signal: AbortSignal.timeout(45000),
 });
 try {
  const done = await sandbox.runCommand({
   cmd: 'node', args: ['--input-type=module', '-e', SANDBOX_SCRIPT],
   env: {SISGEO_URL, SISGEO_BODY: body},
   signal: AbortSignal.timeout(40000),
  });
  const out = await done.stdout();
  if (done.exitCode !== 0 || !out) {
   const err = (await done.stderr().catch(() => '')).slice(0, 300);
   throw Object.assign(new Error('sandbox_command_failed'), {code: 'SANDBOX_COMMAND_FAILED', detail: err});
  }
  if (out.length > 4500000) throw sisgeoUnavailable('Resposta do SisGeO excedeu o limite.');
  const result = JSON.parse(out) as {status: number, type: string, body: string};
  return new Response(result.body || null, {status: result.status, headers: {'Content-Type': result.type}});
 } finally {
  await sandbox.stop().catch(() => {});
  await sandbox.delete().catch(() => {});
 }
}

// Em produção a consulta sempre passa pela sandbox temporária; localmente e nos testes, conexão direta.
const defaultSandboxQuery = (): SandboxQuery | undefined =>
 process.env.VERCEL && process.env.SISGEO_SANDBOX !== 'off' ? queryInTemporarySandbox : undefined;

const quotaReached = (error: any) => error?.response?.status === 402 || error?.status === 402 || /payment_required|402/.test(String(error?.message ?? ''));

export async function loadSisgeo(date: string, freshConnection = queryWithFreshConnection, sandboxQuery: SandboxQuery | undefined = defaultSandboxQuery()){
 if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date)||isNaN(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)throw new Error('Data inválida.');
 const body = JSON.stringify({grupamento:codes.join(','),dataInicio:date+' 00:00:00',dataFim:date+' 23:59:59',agrupado:false,evesp:'',somenteFechadas:false});
 if (sandboxQuery) {
  let response: Response;
  try { response = await sandboxQuery(body); }
  catch (error) {
   const failure = error as {code?: unknown, detail?: unknown, message?: unknown};
   console.warn('sisgeo_stats_sandbox_failure', {date, quota: quotaReached(error), code: safeCode(failure?.code) ?? 'UNKNOWN', detail: typeof failure?.detail === 'string' ? failure.detail : String(failure?.message ?? '').slice(0, 200)});
   if (quotaReached(error)) throw sisgeoUnavailable('A cota mensal gratuita do servidor temporário de consulta ao SisGeO acabou. Preencha manualmente ou cole a mensagem; a importação volta no próximo ciclo.');
   throw sisgeoUnavailable('Não foi possível consultar o SisGeO agora. Tente novamente, preencha manualmente ou cole a mensagem.');
  }
  const type = response.headers.get('content-type') ?? '';
  if (response.ok && type.includes('application/json')) {
   let rows: unknown;
   try { rows = JSON.parse(await response.text()); }
   catch { throw sisgeoUnavailable('O SisGeO retornou uma resposta inválida. Preencha manualmente ou cole a mensagem.'); }
   return parseSisgeo(rows, date);
  }
  await response.body?.cancel().catch(() => {});
  console.warn('sisgeo_stats_sandbox_status', {date, status: response.status});
  if ([401, 403].includes(response.status) || (response.status >= 300 && response.status < 400)) throw sisgeoUnavailable('O SisGeO restringiu o acesso à consulta. Preencha manualmente ou cole a mensagem.');
  throw sisgeoUnavailable('O SisGeO não retornou as estatísticas. Tente novamente, preencha manualmente ou cole a mensagem.');
 }
 // Sem servidor temporário (desenvolvimento, testes ou SISGEO_SANDBOX=off): conexão direta.
 // The upstream POST only reads statistics. Retry a transport failure or temporary gateway response once.
 let useFreshConnection = false;
 for (let attempt = 1; attempt <= 2; attempt++) {
  let response: Response;
  let payload: string | undefined;
  const signal = AbortSignal.timeout(attempt === 1 ? 18000 : 23000);
  try {
   response = useFreshConnection
    ? await freshConnection(body, signal)
    : await fetch(SISGEO_URL,{method:'POST',headers:jsonHeaders,body,redirect:'manual',signal});
   if(response.ok && response.headers.get('content-type')?.includes('application/json')) payload = await response.text();
   else await response.body?.cancel().catch(()=>{});
  } catch(error) {
   const failure = error as {code?:unknown,cause?:{code?:unknown}};
   const code = safeCode(failure?.cause?.code) ?? safeCode(failure?.code) ?? 'UNKNOWN';
   console.warn('sisgeo_stats_transport_failure',{date,attempt,timeout:signal.aborted,code,transport:useFreshConnection?'https':'fetch'});
   if(attempt===1){
    useFreshConnection = code === 'UND_ERR_CONNECT_TIMEOUT';
    await waitBeforeRetry();
    continue;
   }
   throw sisgeoUnavailable(signal.aborted
    ? 'O SisGeO demorou a responder. Tente novamente ou preencha manualmente.'
    : 'Não foi possível conectar ao SisGeO. Tente novamente ou preencha manualmente.');
  }
  if(retryableStatus.has(response.status)){
   console.warn('sisgeo_stats_gateway_failure',{date,attempt,status:response.status});
   if(attempt===1){await waitBeforeRetry();continue;}
  }
  if(payload===undefined){
   if([401,403].includes(response.status)||(response.status>=300&&response.status<400)){
    throw sisgeoUnavailable('O SisGeO restringiu o acesso à consulta. Preencha manualmente.');
   }
   throw sisgeoUnavailable('O SisGeO não retornou as estatísticas. Tente novamente ou preencha manualmente.');
  }
  if(payload.length>4000000)throw sisgeoUnavailable('Resposta do SisGeO excedeu o limite.');
  let rows: unknown;
  try { rows = JSON.parse(payload); }
  catch { throw sisgeoUnavailable('O SisGeO retornou uma resposta inválida. Preencha manualmente.'); }
  return parseSisgeo(rows,date);
 }
 throw sisgeoUnavailable('O SisGeO está indisponível. Preencha manualmente.');
}

export async function loadSisgeoUnitStats(date: string) {
 const result = await loadSisgeo(date);
 const unit = result.units.find(entry => entry.code === '2GMAR' && entry.reported);
 if (!unit) throw Object.assign(new Error('SisGeO sem dados confirmados para o 2º GMAR. Preencha manualmente.'), {status: 422});
 return {
  stats: {rescues: String(unit.rescues), preventions: String(unit.prevention)},
  lost: String(unit.lost),
  source: result.source,
 };
}
