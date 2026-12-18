export const serviceBooks=[{id:'supervisor',name:'Supervisor'},{id:'adjunto',name:'Adjunto'},{id:'nautica',name:'Náutica'},{id:'ssmt',name:'SSMT'}];
export function normalizeRg(value:unknown){return String(value??'').replace(/\D/g,'').replace(/^0+/,'');}
// Display/archive the source text independently of any user-account lookup.
export function captureScale(scale:any){return {date:scale.serviceDate||'',source:scale.source||null,assignments:[...(scale.serviceAssignments||[]).map((a:any)=>({label:a.label,text:a.rawValue??a.value})),...(scale.beachCaptures||[]).map((a:any)=>({label:a.post,text:a.text}))].filter(a=>a.text)};}
export function assignmentRg(value:string){const numbers=String(value||'').match(/\b\d{4,8}\b/g)||[];return numbers.length===1?normalizeRg(numbers[0]):'';}
export function nauticalAssignments(rows:string[]){return rows.flatMap(row=>row.split(/\s*\/\s*/)).map(v=>v.trim()).filter(v=>assignmentRg(v));}
export function canSignAssigned(type:string,crew:string[],rg:string,adjuntosDaEscala:string[]=[]){if(type==='adjunto')return adjuntosDaEscala.some(value=>assignmentRg(value)===normalizeRg(rg));if(type==='nautica')return nauticalAssignments(crew.slice(8,11)).some(value=>assignmentRg(value)===normalizeRg(rg));const indexes=type==='officer'?[0]:type==='supervisor'?[5]:type==='nautica'?[8,9,10]:type==='ssmt'?[12,13]:[];return indexes.some(i=>assignmentRg(crew[i])===normalizeRg(rg));}
export function dependencies(rows:any[],officer:string){
 return serviceBooks.map(book=>{
  const row=rows.find(r=>r.book_type===book.id);
  const requiresChief=book.id==='nautica'||book.id==='ssmt';
  const officerComplete=!!(officer&&row?.signature&&row?.officer_signature&&row.officer_rg===officer);
  let chiefComplete=false;
  if(requiresChief&&row?.signature){
   try{chiefComplete=!!JSON.parse(row.officer_signature||'{}')?.chief?.attestation;}catch{}
  }
  return {...book,officerComplete,chiefComplete,requiresChief,complete:officerComplete&&(!requiresChief||chiefComplete),version:row?.version||null};
 });
}

type ServiceDependency=ReturnType<typeof dependencies>[number];

export function dependencyStatus(book:ServiceDependency){
 const officer=book.officerComplete?'Visto do Oficial de Dia registrado':'Visto do Oficial de Dia pendente';
 if(!book.requiresChief)return officer;
 return officer+(book.chiefComplete?' · Conferência da chefia registrada':' · Conferência da chefia pendente');
}

export function dependencySummary(books:ServiceDependency[]){
 return books.map(book=>book.name+': '+dependencyStatus(book)).join('\n');
}
