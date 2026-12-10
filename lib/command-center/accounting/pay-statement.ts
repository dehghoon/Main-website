import {PDFDocument,StandardFonts,rgb} from "pdf-lib";
import {readFileSync} from "node:fs";
import {join} from "node:path";
export type PayStatementInput={employeeName:string;period:string;payDate:string;employment:string;basis:string;rateCents:number;approvedMinutes:number;grossCents:number;incomeTaxCents:number;cppCents:number;cpp2Cents:number;eiCents:number;employerCppCents:number;employerCpp2Cents:number;employerEiCents:number;netCents:number;reference:string;review:string};
const brandAsset="public/linkoteq-engineering-technology-20261126.svg";
// The site SVG contains the original PNG. Embed that same brand asset without an external HTTP request.
export async function renderPayrollStatement(d:PayStatementInput){
 const doc=await PDFDocument.create(),page=doc.addPage([612,792]);
 doc.setTitle("Linkoteq | Pay statement draft");doc.setAuthor("Linkoteq");
 const font=await doc.embedFont(StandardFonts.Helvetica),bold=await doc.embedFont(StandardFonts.HelveticaBold);
 const navy=rgb(.04,.15,.23),teal=rgb(.05,.36,.42),muted=rgb(.29,.36,.41),line=rgb(.87,.91,.92),pale=rgb(.95,.97,.98),white=rgb(1,1,1);
 const safe=(s:string)=>s.normalize("NFKD").replace(/[\u0300-\u036f]/g,"").replace(/[^\x20-\x7e]/g,"?");
 const fit=(s:string,max:number,size:number,heavy=false)=>{const f=heavy?bold:font;let v=safe(s);if(f.widthOfTextAtSize(v,size)<=max)return v;while(v&&f.widthOfTextAtSize(v+"...",size)>max)v=v.slice(0,-1);return v+"..."};
 const txt=(s:string,x:number,y:number,size=10,heavy=false,color=navy,max=510)=>page.drawText(fit(s,max,size,heavy),{x,y,size,font:heavy?bold:font,color});
 const right=(s:string,x:number,y:number,size=10,heavy=false,color=navy)=>{const f=heavy?bold:font;const v=safe(s);txt(v,x-f.widthOfTextAtSize(v,size),y,size,heavy,color)};
 const rect=(x:number,y:number,width:number,height:number,color=white)=>page.drawRectangle({x,y,width,height,color});
 const rule=(y:number)=>rect(42,y,528,.7,line);
 const money=(c:number)=>new Intl.NumberFormat("en-CA",{style:"currency",currency:"CAD",currencyDisplay:"narrowSymbol",minimumFractionDigits:2}).format(c/100);
 const svg=readFileSync(join(process.cwd(),brandAsset),"utf8"),m=svg.match(/data:image\/png;base64,([A-Za-z0-9+/=]+)"/);
 if(!m)throw Error("payroll_brand_asset_unavailable");
 const logo=await doc.embedPng(Buffer.from(m[1],"base64"));const scaled=logo.scaleToFit(240,80);
 page.drawImage(logo,{x:36,y:699,width:scaled.width,height:scaled.height});
 txt("PAY STATEMENT",345,746,20,true,navy,225);txt("DRAFT / NOT ISSUED",345,727,10,true,teal);
 txt("CONFIDENTIAL  |  CAD",345,711,9,false,muted);
 rule(691);
 txt("EMPLOYEE",42,669,9,true,muted);txt(d.employeeName,42,650,14,true,navy,250);
 txt(d.employment,42,632,10,false,muted,250);
 txt("WORK PERIOD",328,669,9,true,muted);txt(d.period,328,650,13,true);txt("Proposed payday: "+d.payDate,328,632,10,false,muted);
 rect(42,556,528,57,pale);
 txt("GROSS EARNINGS",54,591,9,true,muted);txt(money(d.grossCents),54,569,17,true);
 txt("TOTAL DEDUCTIONS",226,591,9,true,muted);txt(money(d.grossCents-d.netCents),226,569,17,true);
 rect(392,556,178,57,navy);txt("NET DRAFT PAY",404,591,9,true,white);txt(money(d.netCents),404,569,17,true,white);
 txt("EARNINGS & DEDUCTIONS",42,531,12,true);right("CURRENT PERIOD",570,531,9,true,muted);rule(520);
 let y=503;const row=(label:string,amount:number,heavy=false)=>{txt(label,48,y,10,heavy,navy,370);right(money(amount),564,y,10,heavy);rule(y-8);y-=24};
 row("Regular gross earnings",d.grossCents,true);row("Income tax (federal + Ontario)",d.incomeTaxCents);row("CPP",d.cppCents);row("CPP2",d.cpp2Cents);row("EI",d.eiCents);row("Net draft pay",d.netCents,true);
 txt("EMPLOYER CONTRIBUTIONS  |  NOT DEDUCTED FROM NET PAY",42,340,9,true,teal);rule(331);
 let ey=314;for(const [label,value] of [["CPP",d.employerCppCents],["CPP2",d.employerCpp2Cents],["EI",d.employerEiCents]] as const){txt(label,48,ey,10);right(money(value),564,ey);ey-=18}
 rule(266);txt("Total employer contributions",48,251,10,true);right(money(d.employerCppCents+d.employerCpp2Cents+d.employerEiCents),564,251,10,true);
 rect(42,164,528,71,pale);txt("PAY BASIS & REVIEW",54,217,9,true,teal);txt(d.basis+": "+money(d.rateCents)+"  |  Approved hours: "+(d.approvedMinutes/60).toFixed(2),54,201,10,false,navy,500);txt(d.review,54,185,9,false,muted,500);txt("Reference: "+d.reference,54,172,8,false,muted,500);
 txt("Draft only - not an issued statutory wage statement.",42,139,10,true,teal);txt("Base earnings only; excludes overtime, vacation, leave and special adjustments.",42,122,9,false,muted);
 txt("No payment, journal posting or CRA / Wave transfer has been initiated.",42,107,9,false,muted);
 rule(75);txt("LINKOTEQ ENGINEERING TECHNOLOGY",42,56,9,true,navy);right("linkoteq.com  |  1 / 1",570,56,9,false,muted);
 return doc.save();
}
