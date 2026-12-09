export const MAX_ATTACHMENT_BYTES=3*1024*1024;
export type AttachmentMime="application/pdf"|"image/jpeg"|"image/png";
export function identifyAttachment(bytes:Uint8Array):AttachmentMime|null{
 if(bytes.length<8||bytes.length>MAX_ATTACHMENT_BYTES)return null;
 if(bytes[0]===37&&bytes[1]===80&&bytes[2]===68&&bytes[3]===70&&bytes[4]===45)return "application/pdf";
 if(bytes[0]===255&&bytes[1]===216&&bytes[2]===255)return "image/jpeg";
 if([137,80,78,71,13,10,26,10].every((b,i)=>bytes[i]===b))return "image/png";
 return null;
}
export function attachmentFilename(name:string){
 return name.replace(/[\\/\x00-\x1f\x7f]/g,"_").trim().slice(0,200)||"attachment";
}
