import {type JournalLine} from "./ledger";
export const journalTemplates=[
 {key:"expense",label:"Paid operating expense",debit:"6100",credit:"1010"},
 {key:"supplier_bill",label:"Unpaid supplier bill",debit:"6100",credit:"2010"},
 {key:"sales_invoice",label:"Earned engineering revenue on account",debit:"1100",credit:"4010"},
 {key:"customer_receipt",label:"Customer payment against receivable",debit:"1010",credit:"1100"},
 {key:"supplier_payment",label:"Payment against payable",debit:"2010",credit:"1010"},
 {key:"equipment",label:"Equipment purchase paid from bank",debit:"1510",credit:"1010"},
 {key:"cash_transfer",label:"Bank to cash transfer",debit:"1030",credit:"1010"},
 {key:"subscription",label:"Paid software subscription",debit:"6100",credit:"1010"}
] as const;
export function suggestJournal(key:string,amountCents:number,taxCents:number=0):JournalLine[]{
 const t=journalTemplates.find(x=>x.key===key);
 if(!t||!Number.isSafeInteger(amountCents)||amountCents<=0||!Number.isSafeInteger(taxCents)||taxCents<0||!Number.isSafeInteger(amountCents+taxCents))throw Error("invalid_template");
 const sales=key==="sales_invoice",purchase=["expense","supplier_bill","equipment","subscription"].includes(key);
 if(taxCents&&!sales&&!purchase)throw Error("tax_not_supported");
 const debit=(accountCode:string,debitCents:number)=>({accountCode,debitCents,creditCents:0});
 const credit=(accountCode:string,creditCents:number)=>({accountCode,debitCents:0,creditCents});
 if(sales&&taxCents)return [debit(t.debit,amountCents+taxCents),credit(t.credit,amountCents),credit("2200",taxCents)];
 if(purchase&&taxCents)return [debit(t.debit,amountCents),debit("1200",taxCents),credit(t.credit,amountCents+taxCents)];
 return [debit(t.debit,amountCents),credit(t.credit,amountCents)];
}

export function suggestConfiguredJournal(debitCode:string,creditCode:string,taxMode:"none"|"collected"|"recoverable",amountCents:number,taxCents=0):JournalLine[]{
 if(!/^\d{4,12}$/.test(debitCode)||!/^\d{4,12}$/.test(creditCode)||debitCode===creditCode||!["none","collected","recoverable"].includes(taxMode)||!Number.isSafeInteger(amountCents)||amountCents<=0||!Number.isSafeInteger(taxCents)||taxCents<0||!Number.isSafeInteger(amountCents+taxCents)||(taxMode==="none"&&taxCents))throw Error("invalid_template");
 const d=(accountCode:string,debitCents:number)=>({accountCode,debitCents,creditCents:0});
 const c=(accountCode:string,creditCents:number)=>({accountCode,debitCents:0,creditCents});
 if(taxMode==="collected"&&taxCents)return [d(debitCode,amountCents+taxCents),c(creditCode,amountCents),c("2200",taxCents)];
 if(taxMode==="recoverable"&&taxCents)return [d(debitCode,amountCents),d("1200",taxCents),c(creditCode,amountCents+taxCents)];
 return [d(debitCode,amountCents),c(creditCode,amountCents)];
}
