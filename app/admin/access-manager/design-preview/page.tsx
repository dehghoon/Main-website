'use client';
import { useState } from 'react';
import AccessRequestsPanel, { type AccessRequest, type CatalogPermission } from '@/app/owner/access-requests/AccessRequestsPanel';
import EmployeeScopedAccess from '../EmployeeScopedAccess';
import OperationsWorkspace from '../OperationsWorkspace';
import snapshot from '@/lib/command-center/repository-snapshot.json';
import styles from '../operations.module.css';
const catalog:CatalogPermission[]=[
  {permission:'blog.edit',area:'وبلاگ',label:'ویرایش محتوا',description:'تهیه و ویرایش محتوا؛ انتشار مطابق مجوز جداگانه.'},
  {permission:'timesheet.view_own',area:'ساعت کاری',label:'مشاهدهٔ ساعت کاری',description:'مشاهدهٔ ساعت کاری خود کارمند.'},
  {permission:'engineering_tools_internal',area:'ابزارها',label:'All Engineering Tools',description:'دسترسی داخلی به ابزارهای مهندسی؛ مستقل از مدیریت GitHub.'},
  {permission:'blog.create',area:'وبلاگ',label:'ایجاد محتوا',description:null},
  {permission:'blog.publish',area:'وبلاگ',label:'انتشار محتوا',description:null},
  {permission:'timesheet.submit_own',area:'ساعت کاری',label:'ثبت ساعت کاری',description:null},
  {permission:'timesheet.review_team',area:'ساعت کاری',label:'بازبینی ساعت کاری تیم',description:null},
  ...['workspace','upload','annotate','submit'].map((key,index)=>({permission:`labeling.${key}`,area:'لیبلینگ',label:['ورود به محیط لیبلینگ','آپلود','ثبت برچسب','ارسال برای بازبینی'][index],description:null})),
];
const initial:AccessRequest[]=[
  {request_id:'demo-1',user_id:'demo-1',employee_email:'engineer@example.com',status:'pending',requested_at:'2026-12-01T18:00:00Z',reviewed_at:null,review_note:null,permissions:[]},
  {request_id:'demo-2',user_id:'demo-2',employee_email:'designer@example.com',status:'pending',requested_at:'2026-12-01T17:00:00Z',reviewed_at:null,review_note:null,permissions:[]},
  {request_id:'demo-3',user_id:'demo-3',employee_email:'reviewer@example.com',status:'approved',requested_at:'2026-11-29T17:00:00Z',reviewed_at:'2026-11-30T17:00:00Z',review_note:null,permissions:['blog.edit']},
];
export default function DesignPreview(){
 const [view,setView]=useState('operations');
 return <main dir="rtl" lang="fa" style={{maxWidth:1120,margin:'32px auto',padding:'0 16px',fontSize:16,lineHeight:1.8}}>
   <p role="note" style={{padding:16,background:'#e6f1fb',borderRadius:12}}>پیش‌نمایش اصلاح‌شده · همان چیدمان و کارت‌های قبلی حفظ شده‌اند؛ فقط خوانایی و بازوبسته‌شدن جزئیات بهتر شده است. کارکنان نمونه‌اند و هیچ مجوز واقعی تغییر نمی‌کند.</p>
   <p><a href="/admin/access-manager">نسخهٔ کامل کامند سنتر با همهٔ بخش‌ها · نیازمند ورود مالک</a></p>
   <nav className={styles.mainNav} aria-label="بخش‌های پیش‌نمایش">{[['requests','تأیید دسترسی'],['operations','توسعه و هماهنگی'],['employee','نمای کارمند'],['manage','دسترسی کارکنان تأییدشده']].map(([id,title])=><button key={id} aria-pressed={view===id} onClick={()=>setView(id)}>{title}</button>)}</nav>
   {view==='requests'?<AccessRequestsPanel preview={{requests:initial,catalog}}/>:view==='manage'?<EmployeeScopedAccess token="" preview={{employees:[{email:'reviewer@example.com',userId:'demo-3',grants:[]}],repositories:['Linko-teq/linkoteq-drawing-reconstruction','Linko-teq/linkoteq-structural-detection'],tools:[...new Set([...snapshot.tools.map(t=>t.tool),'Structural Labeling','PDF to Model'])],nativeConfigured:false,catalog,permissions:['blog.edit','labeling.workspace']}}/>:<OperationsWorkspace key={view} token="" employee={view==='employee'} previewSnapshot={{...snapshot,tools:snapshot.tools}}/>}
 </main>;
}
