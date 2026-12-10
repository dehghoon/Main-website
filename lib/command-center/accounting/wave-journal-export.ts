// Manual-entry export only. Never represent this as a Wave import or successful sync.
export type JournalLine={code:string;name:string;debitCents:number;creditCents:number;waveAccountId:string|null};
export function waveJournalCsv(journal:{id:string;date:string;description:string;lines:JournalLine[]}){
 const rows=journal.lines;
 if(rows.length<2||rows.some(l=>!Number.isSafeInteger(l.debitCents)||!Number.isSafeInteger(l.creditCents)||l.debitCents<0||l.creditCents<0||(l.debitCents>0)===(l.creditCents>0)))throw Error("invalid_journal_lines");
 const debit=rows.reduce((n,l)=>n+l.debitCents,0),credit=rows.reduce((n,l)=>n+l.creditCents,0);
 if(!Number.isSafeInteger(debit)||debit!==credit||debit<=0)throw Error("unbalanced_journal");
 const quote=(v:string)=>'"'+(/^[=+\-@\t\r]/.test(v)?"'"+v:v).replaceAll('"','""')+'"';
 const csv=[["Journal ID","Date","Description","Local account code","Local account name","Debit CAD","Credit CAD","Wave account ID (mapping; verify name)","Transfer status"],...rows.map(l=>[journal.id,journal.date,journal.description,l.code,l.name,(l.debitCents/100).toFixed(2),(l.creditCents/100).toFixed(2),l.waveAccountId??"UNMAPPED","NOT TRANSFERRED — manual entry worksheet"])].map(r=>r.map(quote).join(",")).join("\r\n")+"\r\n";
 return {csv,debitCents:debit,creditCents:credit,unmapped:rows.filter(l=>!l.waveAccountId).map(l=>l.code)};
}
