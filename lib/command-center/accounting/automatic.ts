import {type JournalLine} from "./ledger";
export const journalTemplates=[
 {key:"expense",label:"Paid operating expense",debit:"6100",credit:"1010"},
 {key:"supplier_bill",label:"Unpaid supplier bill",debit:"6100",credit:"2010"},
 {key:"sales_invoice",label:"Earned engineering revenue on account",debit:"1100",credit:"4010"},
 {key:"customer_receipt",label:"Customer payment against receivable",debit:"1010",credit:"1100"},
 {key:"supplier_payment",label:"Payment against payable",debit:"2010",credit:"1010"},
 {key:"equipment",label:"Equipment purchase paid from bank",debit:"1510",credit:"1010"},
 {key:"cash_transfer",label:"Bank to cash transfer",debit:"1030",credit:"1010"},
 {key:"subscription",label:"Paid software subscription",debit:"6100",credit:"1010"},
 {key:"hosting",label:"Hosting and cloud services",debit:"6110",credit:"1010"},
 {key:"ai_api",label:"AI and API usage",debit:"6120",credit:"1010"},
 {key:"marketing",label:"Marketing and advertising",debit:"6130",credit:"1010"},
 {key:"professional",label:"Professional fees",debit:"6140",credit:"1010"},
 {key:"office",label:"Office and supplies",debit:"6160",credit:"1010"},
 {key:"telecom",label:"Telecommunications",debit:"6180",credit:"1010"},
 {key:"training",label:"Training and professional dues",debit:"6190",credit:"1010"},
 {key:"bank_fees",label:"Bank and processing fees",debit:"6210",credit:"1010"},
 {key:"hosting_card",label:"Hosting and cloud — credit card",debit:"6110",credit:"2020"},
 {key:"ai_api_card",label:"AI and API — credit card",debit:"6120",credit:"2020"},
 {key:"software_card",label:"Software subscription — credit card",debit:"6100",credit:"2020"},
 {key:"credit_card_payment",label:"Pay credit card balance from bank",debit:"2020",credit:"1010"}
] as const;
export function suggestJournal(key:string,amountCents:number,taxCents:number=0):JournalLine[]{
 const t=journalTemplates.find(x=>x.key===key);
 if(!t||!Number.isSafeInteger(amountCents)||amountCents<=0||!Number.isSafeInteger(taxCents)||taxCents<0||!Number.isSafeInteger(amountCents+taxCents))throw Error("invalid_template");
 const sales=key==="sales_invoice",purchase=["expense","supplier_bill","equipment","subscription","hosting","ai_api","marketing","professional","office","telecom","training","hosting_card","ai_api_card","software_card"].includes(key);
 if(taxCents&&!sales&&!purchase)throw Error("tax_not_supported");
 const debit=(accountCode:string,debitCents:number)=>({accountCode,debitCents,creditCents:0});
 const credit=(accountCode:string,creditCents:number)=>({accountCode,debitCents:0,creditCents});
 if(sales&&taxCents)return [debit(t.debit,amountCents+taxCents),credit(t.credit,amountCents),credit("2200",taxCents)];
 if(purchase&&taxCents)return [debit(t.debit,amountCents),debit("1200",taxCents),credit(t.credit,amountCents+taxCents)];
 return [debit(t.debit,amountCents),credit(t.credit,amountCents)];
}
