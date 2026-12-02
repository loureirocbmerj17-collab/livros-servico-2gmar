import {parseBeachRows} from './beach-scale';
import { getDocumentProxy } from 'unpdf';
// Pasta do ano (ex.: ESCALAS 2026), com uma subpasta por mês (JANEIRO ... DEZEMBRO).
export const DEFAULT_FOLDER='1M-dFG30gP6a_HWn-vVLD8T5e50n_wnzH';
const months=['JANEIRO','FEVEREIRO','MARCO','ABRIL','MAIO','JUNHO','JULHO','AGOSTO','SETEMBRO','OUTUBRO','NOVEMBRO','DEZEMBRO'];
export const normalize=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/\s+/g,' ').trim();
export function folderId(s:string){const v=s.trim();const m=v.match(/^https:\/\/drive\.google\.com\/drive\/folders\/([A-Za-z0-9_-]+)(?:[/?#].*)?$/);const id=m?.[1]||v;if(!/^[A-Za-z0-9_-]{15,100}$/.test(id))throw Error('Informe o link de uma pasta do Google Drive.');return id;}
function decode(s:string){return s.replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>');}
// Decode the public Drive metadata string as data only; never execute page scripts.
export function driveFileTimes(html:string){const result=new Map<string,{modifiedAt:number,createdAt:number}>();try{const raw=html.match(/window\['_DRIVE_ivd'\]\s*=\s*'((?:\\.|[^'\\])*)'/)?.[1];if(!raw)return result;const decoded=raw.replace(/\\(x[0-9a-fA-F]{2}|u[0-9a-fA-F]{4}|[\\/'"bfnrt])/g,(_,v:string)=>v[0]==='x'||v[0]==='u'?String.fromCharCode(parseInt(v.slice(1),16)):({'\\':'\\',"'":"'",'"':'"','/':'/','b':'\b','f':'\f','n':'\n','r':'\r','t':'\t'} as Record<string,string>)[v]);const rows=JSON.parse(decoded)?.[0];if(Array.isArray(rows))for(const row of rows){if(Array.isArray(row)&&typeof row[0]==='string'&&Number.isSafeInteger(row[10])&&row[10]>0)result.set(row[0],{modifiedAt:row[10],createdAt:Number.isSafeInteger(row[9])?row[9]:0});}}catch{}return result;}
export function newestScale<T extends {id:string,modifiedAt?:number,createdAt?:number}>(files:T[]):T{if(files.length>1&&files.some(f=>!f.modifiedAt))throw Error('Não foi possível confirmar qual escala é a mais recente. Use o preenchimento manual.');return [...files].sort((a,b)=>(b.modifiedAt||0)-(a.modifiedAt||0)||(b.createdAt||0)-(a.createdAt||0)||a.id.localeCompare(b.id))[0];}
export function folderFiles(html:string){const files:{id:string,name:string,type:'pdf'|'doc',modifiedAt?:number,createdAt?:number}[]=[];for(const row of html.matchAll(/<tr\b[^>]*data-id="([A-Za-z0-9_-]+)"[^>]*>([\s\S]*?)<\/tr>/g)){const docName=row[2].match(/aria-label="([^"]+?) Google Docs(?: [^"]*)?"/)?.[1];const name=docName||row[2].match(/aria-label="([^"]*?\.pdf)(?:\s[^"<>]*)?"/i)?.[1];if(name&&!files.some(f=>f.id===row[1]))files.push({id:row[1],name:decode(name),type:docName?'doc':'pdf'});}const metadata=driveFileTimes(html);return files.map(f=>({...f,...metadata.get(f.id)}));}
// Subpastas da listagem pública (ex.: "NOVEMBRO Shared folder").
export function folderSubfolders(html:string){const out:{id:string,name:string}[]=[];for(const row of html.matchAll(/<tr\b[^>]*data-id="([A-Za-z0-9_-]+)"[^>]*>([\s\S]*?)<\/tr>/g)){const name=row[2].match(/aria-label="([^"]+?) (?:Shared folder|Google Drive Folder|Folder|Pasta compartilhada|Pasta do Google Drive|Pasta)"/)?.[1];if(name&&!out.some(f=>f.id===row[1]))out.push({id:row[1],name:decode(name)});}return out;}
const monthOf=(name:string)=>{const n=normalize(name);const found=months.map((m,i)=>new RegExp('(^|[^A-Z])(?:'+m+'|'+m.slice(0,3)+')(?=[^A-Z]|$)').test(n)?i:-1).filter(i=>i>=0);return found.length===1?found[0]:-1;};
// Escolhe a subpasta do mês do serviço. Retorna null quando a pasta não é organizada por meses.
export function monthFolder(subfolders:{id:string,name:string}[],date:string){const [year,month]=date.split('-').map(Number);const monthly=subfolders.filter(f=>monthOf(f.name)>=0);if(!monthly.length)return null;
 const matches=monthly.filter(f=>{if(monthOf(f.name)!==month-1)return false;const y=normalize(f.name).match(/(?:^|\D)(20\d{2})(?:\D|$)/)?.[1];return !y||Number(y)===year;});
 if(!matches.length)throw Error('Pasta do mês '+months[month-1].replace('MARCO','MARÇO')+' não encontrada na pasta de escalas. Preencha manualmente.');
 if(matches.length>1)throw Error('Mais de uma pasta para o mês '+months[month-1].replace('MARCO','MARÇO')+' na pasta de escalas. Preencha manualmente.');
 return matches[0];}
const folderYear=(html:string)=>Number(normalize(decode(html.match(/<title>([^<]*)<\/title>/i)?.[1]||'')).match(/(?:^|\D)(20\d{2})(?:\D|$)/)?.[1]||0);
export function matchesDay(name:string,date:string){const [year,month,day]=date.split('-').map(Number);const n=normalize(name);const named=new RegExp('(^|\\D)0?'+day+'\\s+(?:DE\\s+)?'+months[month-1]+'(?:\\s+(?:DE\\s+)?(20\\d{2}))?(?=\\D|$)').exec(n);if(named)return !named[2]||Number(named[2])===year;return new RegExp('(^|\\D)0?'+day+'[._ -]0?'+month+'[._ -]'+year+'(\\D|$)').test(n);}

// File titles are hints only; service headers remain authoritative.
export function candidateDay(name:string,date:string){return matchesDay(name,date)||new RegExp('^(?:ESCALA\\s+(?:DO\\s+DIA\\s+)?)?0?'+Number(date.slice(8))+'(?=\\D|$)').test(normalize(name));}
function monthNumber(raw:string){const token=normalize(raw).replace(/[^A-Z]/g,'');const exact=months.findIndex(m=>m===token||m.slice(0,3)===token);if(exact>=0)return exact+1;
 const near=months.map((m,i)=>({m,i})).filter(({m})=>{if(token.length<5)return false;const a=token,b=m;const d=Array.from({length:a.length+1},(_,i)=>Array.from({length:b.length+1},(_,j)=>i===0?j:j===0?i:0));for(let i=1;i<=a.length;i++)for(let j=1;j<=b.length;j++)d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+(a[i-1]===b[j-1]?0:1));return d[a.length][b.length]<=1;});return near.length===1?near[0].i+1:0;
}
export function serviceHeaderDate(text:string){const n=normalize(text),dates:string[]=[];
 // Aceita variações de digitação: "DIA 01 DE DEZEMBRO", "DIA DE 01 DEZEMBRO", "DIA 1º DE DEZEMBRO".
 for(const hit of n.matchAll(/SERVICO PARA O DIA\s*:?\s*(?:DE\s+)?(\d{1,2})[º°]?(?:\s+(?:DE\s+)?([A-Z ]+?)\s+(?:DE\s+)?(20\d{2})|[/.\-](\d{1,2})[/.\-](20\d{2}))/g)){const day=Number(hit[1]),month=hit[2]?monthNumber(hit[2]):Number(hit[4]),year=Number(hit[3]||hit[5]);const value=year+'-'+String(month).padStart(2,'0')+'-'+String(day).padStart(2,'0');if(!month||month>12||day<1||day>new Date(Date.UTC(year,month,0)).getUTCDate())return '';dates.push(value);}
 return dates.length&&new Set(dates).size===1?dates[0]:'';
}
// A missing day may be recovered only from the document title, never from observations.
export function documentServiceDate(text:string){
 const normalized=normalize(text),strict=serviceHeaderDate(normalized);
 if(strict)return strict;
 if(/SERVICO PARA O DIA\s*:?\s*\d/.test(normalized))return ''; // conflicting/invalid explicit date
 const headers=[...normalized.matchAll(/SERVICO PARA O DIA\s*:?\s*DE\s+([A-Z ]+?)\s+DE\s+(20\d{2})/g)];
 if(headers.length!==1)return '';
 const header=headers[0],month=monthNumber(header[1]),year=Number(header[2]);
 // Read only the leading title line; the unit name and later dates cannot provide a day.
 const first=normalize(text.split('\n').find(line=>line.trim())||'');
 const match=first.match(/^(\d{1,2})\s+(?:DE\s+)?([A-Z ]+?)(?:\s+DE\s+(20\d{2}))?$/);
 if(!match||!month||monthNumber(match[2])!==month||(match[3]&&Number(match[3])!==year))return '';
 const day=Number(match[1]);if(day<1||day>new Date(Date.UTC(year,month,0)).getUTCDate())return '';
 return year+'-'+String(month).padStart(2,'0')+'-'+String(day).padStart(2,'0');
}
type Row={y:number,items:{str:string,x:number,w:number}[]};
const rules:[number,RegExp][]=[
 [0,/^OF\.? CHEFE DE OPERACOES$/],[1,/^OF\.? (?:DE )?RAS (?:DO |[-–] ?)?2[º°O]? ?GMAR$/],[2,/^OF\.? (?:DE )?RAS (?:AOS DESTACAMENTOS|[-–] ?DBM)$/],
 [3,/^CMT DA GUARDA$/],[4,/^COMUNICACAO(?: \(24H\))?$/],[5,/^SUPERVISOR DE PRAIA$/],
 [6,/^CHEFE DA GUARNICAO ASE \d+$/],[7,/^GUARNICAO ASE \d+(?: \(24X72\))?$/],
 [8,/^MOTO AQUATICA(?: 0?1)? \(24H\)$/],[9,/^MOTO AQUATICA 0?2 \(24H\)$/],[10,/^MOTO AQUATICA AMA-E$/],[11,/^COMAT\s*\/\s*SOP$/], [12,/^MOT\.? ASE ?\d+$/], [13,/^(?:ENCARREGADO DE MOT\/)?MOT\.? AR[-– ]+SOS$/], [14,/^ENCARREGADO DE (?:MOTORISTAS|MOTORISTA|MOT\.?)$/]
];
type ScalePerson={rg:string,name:string,rank:string};
function namedMilitary(value:string){
 const text=normalize(value).replace(/[º°ª.]/g,'');
 const aliases:[string,string][]=[['TENENTE CORONEL','TC'],['TEN CEL','TC'],['CORONEL','CEL'],['CEL','CEL'],['MAJOR','MAJ'],['MAJ','MAJ'],['CAPITAO','CAP'],['CAP','CAP'],['SUBTENENTE','ST'],['SUBTEN','ST'],['ST','ST'],['1 TENENTE','1TEN'],['1 TEN','1TEN'],['2 TENENTE','2TEN'],['2 TEN','2TEN'],['1 SARGENTO','1SGT'],['1 SGT','1SGT'],['2 SARGENTO','2SGT'],['2 SGT','2SGT'],['3 SARGENTO','3SGT'],['3 SGT','3SGT'],['CABO','CB'],['CB','CB'],['SOLDADO','SD'],['SD','SD']];
 const alias=aliases.find(([label])=>text.startsWith(label+' '));if(!alias)return null;
 const name=text.slice(alias[0].length).trim().replace(/^BM\s+/,'');
 return /^[A-Z][A-Z '\-]+$/.test(name)?{rank:alias[1],name}:null;
}
export function resolveScaleName(value:string,people:ScalePerson[]=[]){
 if(/\b\d{4,8}\b/.test(value))return {value,resolved:false,named:false};
 const parsed=namedMilitary(value);if(!parsed)return {value,resolved:false,named:false};
 const matches=people.filter(p=>{const candidate=namedMilitary(p.rank+' '+p.name);return candidate?.rank===parsed.rank&&candidate.name===parsed.name&&/^\d{3,12}$/.test(p.rg);});
 return {value:matches.length===1?value+' RG '+matches[0].rg.replace(/^0+/,''):value,resolved:matches.length===1,named:true};
}
export async function parseScale(bytes:Uint8Array,expectedDate:string,people:ScalePerson[]=[]){
 if(bytes.length>5*1024*1024)throw Error('PDF acima do limite de 5 MB. Preencha manualmente.');
 if(new TextDecoder().decode(bytes.slice(0,5))!=='%PDF-')throw Error('O Drive não retornou um PDF acessível. Preencha manualmente.');
 const doc=await getDocumentProxy(bytes,{useSystemFonts:false});
 if(doc.numPages>10)throw Error('Escala com mais de 10 páginas: revisão manual necessária.');
 const page=await doc.getPage(1);const tc=await page.getTextContent();
 const items=tc.items.filter((x:any)=>typeof x.str==='string'&&x.str.trim()) as any[];
 const rows:Row[]=[];for(const item of items.sort((a,b)=>b.transform[5]-a.transform[5])){let row=rows.find(r=>Math.abs(r.y-item.transform[5])<2.7);if(!row){row={y:item.transform[5],items:[]};rows.push(row);}row.items.push({str:item.str,x:item.transform[4],w:item.width});}
 for(const r of rows)r.items.sort((a,b)=>a.x-b.x);
 const documentText=rows.map(r=>r.items.map(i=>i.str).join(' ')).join('\n');
 const text=normalize(documentText);
 const serviceDate=documentServiceDate(documentText);
 if(serviceDate!==expectedDate)throw Error('A data no conteúdo da escala não corresponde ao serviço selecionado. Nenhum dado foi importado.');
 let adjunto='',adjuntoCount=0;const serviceAssignments:{label:string,value:string,rawValue:string}[]=[];
 const dayCrew:string[]=[];const nauticalOperators:string[]=[];let nauticalRow=false;
 const crew=Array(14).fill('') as string[];const evidence:{index:number,label:string,value:string}[]=[];const warnings:string[]=serviceHeaderDate(text)?[]:['Dia ausente no cabeçalho: confirmado pelo título do documento e mês/ano do serviço.'];const seen=new Set<number>();
 let left=0,right=0;
 for(const r of rows){const joined=normalize(r.items.map(i=>i.str).join(' '));
 if(joined.startsWith('FUNCAO')&&joined.includes('MILITAR DE SERVICO')&&joined.includes('SOBREAVISO')){
 const a=r.items.find(i=>normalize(i.str)==='FUNCAO'),b=r.items.find(i=>normalize(i.str)==='MILITAR DE SERVICO'),c=r.items.find(i=>normalize(i.str).includes('SOBREAVISO'));
 if(a&&b&&c){left=(a.x+a.w/2+b.x+b.w/2)/2;right=(b.x+b.w/2+c.x+c.w/2)/2;}else{left=0;right=0;}continue;}
 if(!left||!right)continue;
 if(/^(SOCORRO NOTURNO|GRDMAR|GUARDA|PRAIA ALA)/.test(joined)){left=0;right=0;continue;}
 const rawServiceValue=r.items.filter(i=>i.x+i.w/2>=left&&i.x+i.w/2<right).map(i=>i.str).join(' ').trim();
 const identity=resolveScaleName(rawServiceValue,people),serviceValue=identity.value;if(serviceValue)dayCrew.push(serviceValue);
 const label=r.items.filter(i=>i.x+i.w/2<left).map(i=>i.str).join(' ').trim();if(label&&serviceValue){serviceAssignments.push({label,value:serviceValue,rawValue:rawServiceValue});if(/^ADJUNTO (?:AO |DO )?OF\.? (?:DE )?DIA$/.test(normalize(label))){adjuntoCount++;adjunto=adjuntoCount===1?serviceValue:'';}}const rule=rules.find(([,pattern])=>pattern.test(normalize(label)));if(!rule){if(!label&&nauticalRow&&serviceValue){nauticalOperators.push(serviceValue);serviceAssignments.push({label:'Náutica · continuação',value:serviceValue,rawValue:rawServiceValue});}else nauticalRow=false;continue;}
 nauticalRow=[8,9,10].includes(rule[0]);
 const value=serviceValue.replace(/\s+/g,' ').trim();
 if(!value){warnings.push(label+': campo vazio na coluna de serviço.');continue;}
 // Capture is independent of identification. Even an unregistered name,
 // unfamiliar rank abbreviation or service instruction must survive import.
 if(!/\b\d{4,8}\b/.test(value))warnings.push(label+': texto importado conforme a escala, sem RG vinculado.');
 if(identity.resolved)warnings.push(label+': RG identificado pelo nome e posto no cadastro; a escala informa somente o nome.');
 if(nauticalRow)nauticalOperators.push(value);
 if(seen.has(rule[0])){crew[rule[0]]='';const prior=evidence.findIndex(e=>e.index===rule[0]);if(prior>=0)evidence.splice(prior,1);warnings.push(label+': mais de uma linha encontrada; confira manualmente.');continue;}
 seen.add(rule[0]);crew[rule[0]]=value;evidence.push({index:rule[0],label,value});}
 if(!serviceAssignments.length)throw Error('O formato das colunas não foi reconhecido com segurança. Preencha a ala manualmente.');
 const beachRows=[...rows];
 for(let number=2;number<=doc.numPages;number++){const content=await (await doc.getPage(number)).getTextContent();const extra:Row[]=[];for(const item of (content.items as any[]).filter(x=>typeof x.str==='string'&&x.str.trim()).sort((a,b)=>b.transform[5]-a.transform[5])){let r=extra.find(r=>Math.abs(r.y-item.transform[5])<2.7);if(!r){r={y:item.transform[5],items:[]};extra.push(r);}r.items.push({str:item.str,x:item.transform[4],w:item.width});}for(const r of extra)r.items.sort((a,b)=>a.x-b.x);beachRows.push(...extra);}
 return {...parseBeachRows(beachRows),adjunto,serviceAssignments,serviceDate,crew,evidence,warnings,dayCrew,nauticalOperators:[...new Set(nauticalOperators)]};
}
async function publicRead(url:string,max:number,signal:AbortSignal){
 let current=url;for(let redirects=0;redirects<5;redirects++){
 const u=new URL(current);if(u.protocol!=='https:'||!(['drive.google.com','drive.usercontent.google.com','drive.googleusercontent.com','docs.google.com'].includes(u.hostname)||u.hostname.endsWith('.docs.googleusercontent.com')||/^doc-[a-z0-9-]+-docstext\.googleusercontent\.com$/.test(u.hostname)))throw Error('O Drive solicitou acesso autenticado ou um endereço não permitido.');
 const res=await fetch(current,{redirect:'manual',signal,headers:{Accept:'*/*'}});
 if(res.status>=300&&res.status<400){const loc=res.headers.get('location');if(!loc)throw Error('Redirecionamento inválido do Drive.');current=new URL(loc,current).href;continue;}
 if(!res.ok)throw Error('Não foi possível ler a pasta ou o PDF no Drive.');
 if(Number(res.headers.get('content-length')||0)>max)throw Error('Arquivo acima do limite permitido.');
 const reader=res.body?.getReader();if(!reader)throw Error('Resposta vazia do Drive.');const chunks:Uint8Array[]=[];let length=0;
 try{while(true){const {value,done}=await reader.read();if(done)break;length+=value.length;if(length>max)throw Error('Arquivo acima do limite permitido.');chunks.push(value);}}finally{await reader.cancel();}
 const out=new Uint8Array(length);let pos=0;for(const c of chunks){out.set(c,pos);pos+=c.length;}return out;
 }throw Error('O Drive excedeu o limite de redirecionamentos.');
}
export async function loadScale(folder:string,date:string,people:ScalePerson[]=[]){
 const signal=AbortSignal.timeout(25000);let html=new TextDecoder().decode(await publicRead(`https://drive.google.com/drive/folders/${folderId(folder)}`,4*1024*1024,signal));
 // Pasta do ano: confere o ano no nome e entra na subpasta do mês do serviço.
 const month=monthFolder(folderSubfolders(html),date);
 if(month){const year=folderYear(html);if(year&&year!==Number(date.slice(0,4)))throw Error('A pasta de escalas configurada é de '+year+'. Atualize a pasta do ano para buscar escalas de '+date.slice(0,4)+'.');
  folder=month.id;html=new TextDecoder().decode(await publicRead(`https://drive.google.com/drive/folders/${month.id}`,4*1024*1024,signal));}
 const files=folderFiles(html),candidates=files.filter(f=>candidateDay(f.name,date));
 if(!files.length)throw Error('A listagem pública da pasta não está disponível ou não contém Google Docs ou PDFs. O preenchimento manual continua disponível.');
 if(!candidates.length)throw Error('Escala não localizada para este dia na listagem pública da pasta. Preencha manualmente.');
 const file=newestScale(candidates);const bytes=await publicRead(file.type==='doc'?`https://docs.google.com/document/d/${file.id}/export?format=pdf`:`https://drive.google.com/uc?export=download&id=${file.id}`,5*1024*1024,signal);
 const result=await parseScale(bytes,date,people);if(!matchesDay(file.name,date))result.warnings.push('Data confirmada pelo conteúdo; nome do arquivo com divergência: '+file.name+'.');if(candidates.length>1)result.warnings.push('Foram encontradas '+candidates.length+' escalas para este dia. Importada a mais recentemente modificada: '+file.name+'.');return {...result,source:{id:file.id,name:file.name,type:file.type,modifiedAt:file.modifiedAt?new Date(file.modifiedAt).toISOString():null,url:file.type==='doc'?`https://docs.google.com/document/d/${file.id}/edit`:`https://drive.google.com/file/d/${file.id}/view`,folderUrl:`https://drive.google.com/drive/folders/${folder}`,checkedAt:new Date().toISOString()}};
}
