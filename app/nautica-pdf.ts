import {drawAttachments} from './attachments-pdf';
import {PDFDocument,rgb,PDFPage,PDFFont} from 'pdf-lib';
import {stockEnd} from './nautica-model';
import fontkit from '@pdf-lib/fontkit';
import * as fonts from './pdf-fonts';
import {nauticalLogo as timaoPng} from './nautica-brand';
import {readDrawing} from './handwriting';
const C={navy:rgb(.055,.16,.29),red:rgb(.73,.055,.11),gold:rgb(.94,.73,.12),ink:rgb(.10,.15,.22),muted:rgb(.36,.41,.47),line:rgb(.79,.82,.86),pale:rgb(.95,.96,.98),white:rgb(1,1,1)};
const W=595.28,H=841.89,M=36,CW=W-M*2;
const clean=(v:unknown)=>String(v??'').replace(/[–—]/g,'-').replace(/[“”]/g,'"').replace(/[’]/g,"'").replace(/[^\x20-\x7E\xA0-\xFF\n]/g,' ').trim();
const value=(v:unknown)=>clean(v)||'Não informado';
const dateBR=(s:string)=>s?.split('-').reverse().join('/')||'-';
export async function makeNauticalPdf(book:any){
 const d=typeof book.data==='string'?JSON.parse(book.data):book.data;
 const doc=await PDFDocument.create();doc.setTitle(`Livro da Náutica - ${dateBR(book.date)} - 2º GMAR`);doc.setAuthor('2º Grupamento Marítimo');doc.setSubject('Registro de serviço e passagem de operações');
 doc.registerFontkit(fontkit);
 const regular=await doc.embedFont(fonts.sans,{subset:true}),bold=await doc.embedFont(fonts.bold,{subset:true}),serif=await doc.embedFont(fonts.serif,{subset:true});
 const logo=await doc.embedPng(timaoPng);let page!:PDFPage;let y=0;
 function text(s:unknown,x:number,top:number,size=9,font:PDFFont=regular,color=C.ink){page.drawText(clean(s),{x,y:H-top-size,size,font,color});}
 function line(x:number,top:number,x2:number,color=C.line){page.drawLine({start:{x,y:H-top},end:{x:x2,y:H-top},thickness:.5,color});}
 function rect(x:number,top:number,w:number,h:number,color=C.white,border?:ReturnType<typeof rgb>){page.drawRectangle({x,y:H-top-h,width:w,height:h,color,...(border?{borderColor:border,borderWidth:.5}:{})});}
 function wrap(s:unknown,width:number,font:PDFFont=regular,size=9){const out:string[]=[];for(const paragraph of value(s).split('\n')){let row='';for(let word of paragraph.split(/\s+/)){while(font.widthOfTextAtSize(word,size)>width){if(row){out.push(row);row='';}let n=word.length;while(n>1&&font.widthOfTextAtSize(word.slice(0,n),size)>width)n--;out.push(word.slice(0,n));word=word.slice(n);}if(!word)continue;const next=row?row+' '+word:word;if(font.widthOfTextAtSize(next,size)>width){out.push(row);row=word;}else row=next;}out.push(row);}return out;}
 function newPage(subtitle:string){page=doc.addPage([W,H]);rect(M,24,CW,64,C.navy);rect(M,88,CW,3,C.gold);rect(M,91,95,3,C.red);rect(M+7,29,57,54);const dim=logo.scaleToFit(53,51);page.drawImage(logo,{x:M+9+(53-dim.width)/2,y:H-30-dim.height,width:dim.width,height:dim.height});text('CBMERJ  /  2º GRUPAMENTO MARÍTIMO',M+77,34,9,bold,C.white);text('LIVRO DA NÁUTICA',M+77,49,17,bold,C.white);text(subtitle,M+77,72,8,regular,C.white);y=107;}
 function ensure(h:number,label='Continuação do registro'){if(y+h>785)newPage(label);}
 function section(number:string,title:string){ensure(48);rect(M,y,4,22,C.red);rect(M+4,y,CW-4,22,C.pale);text(number,M+12,y+5,10,bold,C.red);text(title,M+Math.max(42,bold.widthOfTextAtSize(clean(number),10)+21),y+5,10,bold,C.navy);y+=28;}
 function table(headers:string[],rows:unknown[][],widths:number[],size=8.3){
 const head=()=>{rect(M,y,CW,22,C.navy);let x=M;headers.forEach((s,i)=>{text(s,x+7,y+6,7.6,bold,C.white);x+=widths[i];});y+=22;};ensure(50);head();
 rows.forEach((row,index)=>{const parts=row.map((s,i)=>wrap(s,widths[i]-14,regular,size));let offset=0;const count=Math.max(...parts.map(p=>p.length));while(offset<count){const remaining=Math.floor((785-y-12)/(size+3));if(remaining<1){newPage('Continuação da tabela');head();continue;}const take=Math.min(count-offset,remaining),rh=Math.max(24,take*(size+3)+12);if(y+rh>785){newPage('Continuação da tabela');head();continue;}let x=M;parts.forEach((p,i)=>{rect(x,y,widths[i],rh,index%2?C.white:C.pale,C.line);p.slice(offset,offset+take).forEach((s,j)=>text(s,x+7,y+6+j*(size+3),size));x+=widths[i];});y+=rh;offset+=take;}});y+=10;
 }
 function block(number:string,title:string,content:unknown,min=65){section(number,title);const lines=wrap(content,CW-22,serif,10.5);let at=0;while(at<lines.length){if(y+42>785)newPage(title+' - continuação');const available=Math.floor((785-y-16)/15);const chunk=lines.slice(at,at+available);const height=Math.max(at===0?Math.min(min,785-y):0,chunk.length*15+16);rect(M,y,CW,height,C.white,C.line);for(let i=0;i<Math.floor((height-10)/15);i++)line(M+10,y+18+i*15,M+CW-10,C.pale);chunk.forEach((s,i)=>text(s,M+11,y+8+i*15,10.5,serif));y+=height+12;at+=chunk.length;}}
 const eq=(id:string)=>d.inventory.find((e:any)=>e.id===id)?.prefix||id||'Não informado';
 const person=(rg:string)=>(d.personnel?.find((p:any)=>p.rg===rg)?.name||d.operators.find((p:any)=>p.rg===rg)?.name||'Militar')+' / RG '+rg;
 newPage('Barra da Tijuca | Serviço de 24 horas');
 const review=book.review?JSON.parse(book.review):null;
 const status=book.status==='Assinado'&&review?.rg?'Assinado · Visto do Oficial de Dia registrado':book.status;
 table(['SERVIÇO','PASSAGEM','SITUAÇÃO / VERSÃO'],[[dateBR(book.date),dateBR(d.endDate),`${status} / v${book.version}`]],[160,160,CW-320]);
 section('01','MILITARES DA NÁUTICA');
 table(['MILITAR','RG','FUNÇÃO / JORNADA'],d.operators.map((p:any)=>[p.name,p.rg,p.rg===d.responsible?'Responsável / 24h':'Operador / 24h']),[270,80,CW-350]);
 if(d.carryDate)block('BASE','CONTINUIDADE DO SERVIÇO',`Condições e pendências recuperadas de ${dateBR(d.carryDate)}. Revisão pelo responsável: ${d.confirmed?'confirmada':'pendente'}.`,35);
 section('02','INVENTÁRIO OPERACIONAL');
 table(['EQUIPAMENTO','SITUAÇÃO','HORÍMETRO','LOCAL / OBSERVAÇÃO'],d.inventory.map((e:any)=>[`${e.prefix} (${e.kind})`,e.condition||'Pendente',e.unavailable?'Indisponível: '+e.unavailableReason:e.hours,[e.location,e.note,'SISGEO: '+(e.sisgeo===true?'Conferido':e.sisgeo===false?'Não conferido':'Não informado')].filter(Boolean).join('\n')]),[105,62,115,CW-282]);
 section('03','ATIVAÇÕES E GUARNIÇÕES');
 table(['EQUIPAMENTO / POSTO','INÍCIO / FIM','GUARNIÇÃO'],d.activations.length?d.activations.map((a:any)=>[eq(a.equipment)+' / '+a.post,a.start+' / '+(a.end||'Não informado'),a.crew.map(person).join('\n')]):[['Sem ativações registradas.','-','-']],[180,90,CW-270]);
 section('04','ABASTECIMENTOS DO SERVIÇO');
 table(['EQUIPAMENTO / HORA','COMBUSTÍVEL / LITROS','ORIGEM / RESPONSÁVEL'],d.refuels.length?d.refuels.map((a:any)=>[eq(a.equipment)+' / '+a.time,a.fuel+' / '+a.liters+' L',a.origin+' / '+person(a.responsible)]):[['Sem abastecimentos.','-','-']],[155,150,CW-305]);
 block('TOTAL','ABASTECIDO NO SERVIÇO',d.refuels.reduce((n:number,r:any)=>n+Number(r.liters),0).toLocaleString('pt-BR')+' L',30);
 section('05','COMPRAS DO MÊS ATÉ ESTE SERVIÇO');
 table(['DIA / EQUIPAMENTO','COMBUSTÍVEL','LITROS / COMPROVANTE'],d.monthPurchases?.length?d.monthPurchases.map((p:any)=>[dateBR(p.date)+' / '+(p.prefix||eq(p.equipment)),p.fuel,p.liters+' L / '+(p.receipt||'Não informado')]):[['Sem compras registradas.','-','-']],[185,145,CW-330]);
 block('TOTAL','COMPRADO NO MÊS ATÉ ESTE SERVIÇO',(d.monthPurchases||[]).reduce((n:number,p:any)=>n+Number(p.liters),0).toLocaleString('pt-BR')+' L',30);
 section('06','ESTOQUE DE COMBUSTÍVEL (L)');
 table(['COMBUSTÍVEL','INICIAL','ENTRADAS','SAÍDAS','FINAL'],d.stock.map((s:any)=>[s.fuel,s.initial,s.incoming,s.outgoing,String(stockEnd(s))]),[CW-280,70,70,70,70]);
 block('07','ALTERAÇÕES E MANUTENÇÕES',d.changes.length?d.changes.map((r:any)=>`${eq(r.equipment)} | ${r.status} desde ${dateBR(r.since)} | OS: ${r.order||'Não informada'}\n${r.description}`).join('\n\n'):'Sem alterações registradas.',40);
 block('08','OCORRÊNCIAS OPERACIONAIS',d.occurrences.length?d.occurrences.map((r:any)=>`${r.time} | Evento: ${r.event||'Não gerado'} | ${eq(r.equipment)}${r.cancelled?' | CANCELADO':''}\n${r.description}\nQuesito: ${r.questio}${r.reason?' | '+r.reason:''}`).join('\n\n'):'Sem ocorrências registradas.',40);
 block('09','PASSAGEM DE SERVIÇO',`SISGEO: ${d.sisgeoChecklist||'Pendente'} | Responsável: ${d.sisgeoResponsible?person(d.sisgeoResponsible):'Não informado'}\nRádios: ${d.radios} | Carregadores: ${d.chargers} | Capas: ${d.covers}\nCartões no claviculário: ${d.fuelCards?'Sim':'Não'} | Chaves no claviculário: ${d.keys?'Sim':'Não'}\nDesativação: ${d.deactivation||'Não informada'}\n${d.observations}`,50);
 if(d.assignmentAudit)block('AUDIT','RETIFICAÇÃO DA RESPONSABILIDADE',d.assignmentAudit,40);

 if(review?.assignmentAudit)block('AUDIT','RETIFICAÇÃO DO OFICIAL DE DIA',review.assignmentAudit,40);
 ensure(330,'Assinaturas e encerramento');await drawAttachments({doc,regular,bold,page:()=>page,y:()=>y,setY:v=>{y=v;},ensure,section},book,'nautica');
 section('10','ASSINATURAS E CONFERÊNCIA');
 function signature(title:string,name:string,raw:string,proof:string){ensure(150,'Assinaturas e encerramento');text(title,M,y,10,bold,C.navy);y+=20;const drawing=readDrawing(raw);if(drawing){const scale=.30,x=M+165,top=y;for(const s of drawing.strokes)for(let i=1;i<s.length;i++)page.drawLine({start:{x:x+s[i-1][0]*scale,y:H-top-s[i-1][1]*scale},end:{x:x+s[i][0]*scale,y:H-top-s[i][1]*scale},thickness:1.1,color:C.ink});}else text('Assinatura pendente.',M+15,y+20,9,regular,C.muted);y+=58;line(M+50,y,M+CW-50);y+=6;for(const s of wrap(name,CW,regular,9)){text(s,M,y,9,bold);y+=12;}for(const s of wrap(proof||'Confirmação por senha pendente.',CW,regular,7)){ensure(12);text(s,M,y,7,regular,C.muted);y+=10;}y+=18;}
 signature('OPERADOR RESPONSÁVEL',book.author_name+' / RG '+book.author,book.signature?d.signatureDrawing:'',book.signature);
 if(review?.chief)signature('CONFERÊNCIA DO CHEFE DE NÁUTICA',review.chief.name+' / RG '+review.chief.rg,review.chief.drawing,review.chief.attestation);
 signature('VISTO DO OFICIAL DE DIA',review?.rg?review.name+' / RG '+review.rg:'Oficial de Dia do respectivo serviço',review?.drawing||'',review?.attestation||'');
 const pages=doc.getPages();pages.forEach((p,i)=>{page=p;line(M,804,W-M);text(`2º GMAR | Náutica | ${dateBR(book.date)} | v${book.version} | ${book.status}`,M,813,7,regular,C.muted);text(`Folha ${i+1} de ${pages.length}`,W-M-62,813,7,bold,C.navy);});return doc.saveAsBase64();
}
