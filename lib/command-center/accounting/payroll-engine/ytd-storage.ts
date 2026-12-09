import {planLedgerAppend,replayLedger,type LedgerEvent} from "./ytd-ledger";
// Deliberately server-side by call site; never instantiate a service client here.
// The RPC binds an owner and worker, and replays + locks before an append.
// This adapter is staged; no write route is wired until independent validation.
type RpcResult={data:unknown;error:{message:string}|null};
export type HistoryRpc={rpc(name:string,args:Record<string,unknown>):PromiseLike<RpcResult>};
export async function readPayrollHistory(db:HistoryRpc,actor:string,worker:string,year:number){
 const r=await db.rpc("accounting_read_payroll_ytd",{p_actor:actor,p_worker:worker,p_year:year});
 if(r.error||!Array.isArray(r.data))throw Error("payroll_history_unavailable");
 const events=r.data as LedgerEvent[];
 return {events,state:replayLedger(worker,year,events)};
}
export async function appendReviewedHistory(db:HistoryRpc,actor:string,worker:string,year:number,expectedVersion:number,event:Omit<LedgerEvent,"sequence">){
 const before=await readPayrollHistory(db,actor,worker,year);
 const plan=planLedgerAppend(worker,year,before.events,expectedVersion,event);
 // Even idempotent requests go through the authoritative RPC.
 const r=await db.rpc("accounting_append_payroll_ytd",{p_actor:actor,p_worker:worker,p_year:year,p_expected:expectedVersion,p_event:plan.event});
 if(r.error)throw Error(["stale_ytd_version","idempotency_conflict"].includes(r.error.message)?r.error.message:"payroll_history_append_failed");
 const out=r.data as {event?:LedgerEvent;replayed?:boolean}|null;
 if(!out||typeof out.replayed!=="boolean"||!out.event||out.event.id!==plan.event.id||out.event.sequence!==plan.event.sequence||out.event.sourceHash!==plan.event.sourceHash)throw Error("payroll_history_unconfirmed");
 const after=await readPayrollHistory(db,actor,worker,year);
 if(!after.events.some(e=>e.id===out.event!.id&&e.sourceHash===out.event!.sourceHash))throw Error("payroll_history_unconfirmed");
 return {...after,replayed:out.replayed};
}
