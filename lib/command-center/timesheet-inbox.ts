export type ReviewSnapshot={id:string;work_date:string;start_time:string;end_time:string;duration_minutes:number;description:string};
export type ReviewEvent={action:string;snapshot?:ReviewSnapshot[]};
export function managerReviewStatus(entries:ReviewSnapshot[],events:ReviewEvent[]){
 if(events.some(e=>e.action==="approve"))return "Approved";
 const last=events.at(-1);
 if(!last||!Array.isArray(last.snapshot))return "Pending";
 const normalize=(rows:ReviewSnapshot[])=>rows.map(e=>[e.id,e.work_date,e.start_time,e.end_time,e.duration_minutes,e.description]).sort((a,b)=>String(a[0]).localeCompare(String(b[0])));
 if(JSON.stringify(normalize(entries))!==JSON.stringify(normalize(last.snapshot)))return "Pending";
 return last.action==="reject"?"Rejected":last.action==="comment"?"Commented":"Pending";
}
