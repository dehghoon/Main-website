'use client';
import { useState } from 'react';
import { RequestsView, type AccessRequest, type CatalogPermission } from '@/app/owner/access-requests/AccessRequestsPanel';
import OperationsWorkspace from '../OperationsWorkspace';
import snapshot from '@/lib/command-center/repository-snapshot.json';
import styles from '../operations.module.css';
const catalog:CatalogPermission[]=[
  {permission:'blog.edit',area:'وبلاگ',label:'ویرایش محتوا',description:'تهیه و ویرایش محتوا؛ انتشار مطابق مجوز جداگانه.'},
  {permission:'timesheet.view_own',area:'ساعت کاری',label:'مشاهدهٔ ساعت کاری',description:'مشاهدهٔ ساعت کاری خود کارمند.'},
  {permission:'engineering.all',area:'ابزارها',label:'All Engineering Tools',description:'دسترسی داخلی به ابزارهای مهندسی؛ مستقل از مدیریت GitHub.'},
];
const initial:AccessRequest[]=[
  {request_id:'demo-1',user_id:'demo-1',employee_email:'engineer@example.com',status:'pending',requested_at:'2026-12-01T18:00:00Z',reviewed_at:null,review_note:null,permissions:[],requested_permissions:['blog.edit','timesheet.view_own']},
  {request_id:'demo-2',user_id:'demo-2',employee_email:'designer@example.com',status:'pending',requested_at:'2026-12-01T17:00:00Z',reviewed_at:null,review_note:null,permissions:[]},
  {request_id:'demo-3',user_id:'demo-3',employee_email:'reviewer@example.com',status:'approved',requested_at:'2026-11-29T17:00:00Z',reviewed_at:'2026-11-30T17:00:00Z',review_note:null,permissions:['blog.edit']},
];
export default function DesignPreview(){
 const [view,setView]=useState('requests'),[requests,setRequests]=useState(initial),[message,setMessage]=useState('');
 return <main dir="rtl" lang="fa" style={{maxWidth:1120,margin:'32px auto',padding:'0 16px',fontSize:16,lineHeight:1.8}}>
   <p role="note" style={{padding:16,background:'#e6f1fb',borderRadius:12}}>پیش‌نمایش تعاملی طراحی · اطلاعات کارکنان نمونه است؛ هیچ مجوز یا تغییری در حساب واقعی ثبت نمی‌شود. سوابق ابزارها از نمای ثبت‌شدهٔ مخزن هستند.</p>
   <nav className={styles.mainNav} aria-label="بخش‌های پیش‌نمایش">{[['requests','تأیید دسترسی'],['operations','توسعه و هماهنگی'],['employee','نمای کارمند']].map(([id,title])=><button key={id} aria-pressed={view===id} onClick={()=>setView(id)}>{title}</button>)}</nav>
   {view==='requests'?<RequestsView requests={requests} catalog={catalog} busy={null} message={message} onReview={async(id,permissions,note)=>{setRequests(all=>all.map(r=>r.request_id===id?{...r,status:permissions.length?'approved':'rejected',permissions,review_note:note}:r));setMessage('نتیجه فقط در این پیش‌نمایش ثبت شد.');}}/>:<OperationsWorkspace key={view} token="" employee={view==='employee'} previewSnapshot={{...snapshot,tools:view==='employee'?snapshot.tools.slice(0,2):snapshot.tools}}/>}
 </main>;
}
