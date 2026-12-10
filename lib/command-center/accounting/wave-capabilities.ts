import {LINKOTEQ_WAVE_BUSINESS_ID,waveRequest} from "./wave";
const typeRef="kind name ofType{kind name ofType{kind name ofType{kind name ofType{kind name}}}}";
const fieldRef="name description args{name description defaultValue type{"+typeRef+"}} type{"+typeRef+"}";
type Requester=(query:string,variables?:Record<string,unknown>)=>Promise<any>;
const candidate=(n:string)=>/journal|moneyTransaction|payroll|accountingTransaction|ledger|^transaction(?:Create|Update|Add|Post|Delete)|^bill(?:Create|Update|Approve)|^invoiceCreate/i.test(n);
export async function inspectWaveAccountingCapabilities(request:Requester=waveRequest){
 const data=await request("query LinkoteqWaveSchema{business(id:\""+LINKOTEQ_WAVE_BUSINESS_ID+"\"){id name} __schema{mutationType{name fields(includeDeprecated:true){"+fieldRef+"}}}}");
 if(data?.business?.id!==LINKOTEQ_WAVE_BUSINESS_ID||data.business.name!=="Linkoteq")throw Error("wave_business_mismatch");
 const fields=data?.__schema?.mutationType?.fields;
 if(!Array.isArray(fields)||fields.length===0||!fields.every((f:any)=>typeof f?.name==="string"&&Array.isArray(f.args)))throw Error("wave_schema_unavailable");
 const names=fields.map((f:any)=>f.name).sort();
 const relevant=fields.filter((f:any)=>candidate(f.name));
 const pending:string[]=[];
 function collect(t:any){for(let n=0;t&&n<8;n++,t=t.ofType){if((t.kind==="INPUT_OBJECT"||t.kind==="ENUM")&&typeof t.name==="string"&&!pending.includes(t.name))pending.push(t.name)}}
 for(const f of relevant)for(const a of f.args)collect(a.type);
 const inputTypes:any[]=[];
 for(let i=0;i<pending.length&&i<40;i++){
  const v=await request("query LinkoteqWaveInput($name:String!){__type(name:$name){name kind description inputFields{name description defaultValue type{"+typeRef+"}} enumValues(includeDeprecated:true){name description}}}",{name:pending[i]});
  const t=v?.__type;if(t?.name!==pending[i]||!["INPUT_OBJECT","ENUM"].includes(t.kind))throw Error("wave_schema_unavailable");
  inputTypes.push(t);for(const f of t.inputFields??[])collect(f.type);
 }
 let isClassicAccounting:boolean|null=null;
 try{const x=await request("query LinkoteqWaveAccountingMode($id:ID!){business(id:$id){id name isClassicAccounting}}",{id:LINKOTEQ_WAVE_BUSINESS_ID});if(x?.business?.id===LINKOTEQ_WAVE_BUSINESS_ID&&x.business.name==="Linkoteq"&&typeof x.business.isClassicAccounting==="boolean")isClassicAccounting=x.business.isClassicAccounting}catch{/* Field may be unavailable. No assumption. */}
 return {businessName:"Linkoteq",isClassicAccounting,checkedAt:new Date().toISOString(),mutationNames:names,relevantMutations:relevant,inputTypes,completeInputTraversal:pending.length===inputTypes.length,verification:"SCHEMA_ONLY_NOT_WRITE_TEST",financialWrites:0,invoiceCreatePresent:names.includes("invoiceCreate"),moneyTransactionCreatePresent:names.includes("moneyTransactionCreate"),journalCandidates:names.filter((n:string)=>/journal|ledger|accountingTransaction/i.test(n)),payrollCandidates:names.filter((n:string)=>/payroll/i.test(n))};
}
