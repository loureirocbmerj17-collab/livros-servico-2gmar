// Assinatura salva no perfil: somente o próprio militar lê, grava ou remove a sua.
import {readDrawing} from './handwriting';
const fail=(s:string,status=400):never=>{throw Object.assign(Error(s),{status})};
export async function savedSignature(db:any,u:any){
 const row=await db.prepare('SELECT drawing,updated_at FROM livros.saved_signatures WHERE rg=?').bind(u.rg).first();
 return row&&readDrawing(row.drawing)?{drawing:row.drawing,updated:row.updated_at}:{drawing:null};
}
export async function saveSignature(db:any,u:any,drawing:unknown){
 if(!readDrawing(drawing))fail('Assinatura inválida. Desenhe ou importe novamente antes de salvar.');
 await db.prepare('INSERT INTO livros.saved_signatures(rg,drawing,updated_at) VALUES(?,?,now()) ON CONFLICT(rg) DO UPDATE SET drawing=excluded.drawing,updated_at=now()').bind(u.rg,drawing).run();
 return {ok:true,message:'Assinatura salva no seu perfil.'};
}
export async function removeSavedSignature(db:any,u:any){
 await db.prepare('DELETE FROM livros.saved_signatures WHERE rg=?').bind(u.rg).run();
 return {ok:true,message:'Assinatura removida do seu perfil.'};
}
