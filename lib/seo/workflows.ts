/** Owner-only SEO workflow validation. Never accept arbitrary external URLs or cross-site canonical paths. */
export type SeoPlatform='linkedin'|'facebook'|'instagram'|'youtube'|'reddit'|'x'|'other';
export const seoPlatforms=['linkedin','facebook','instagram','youtube','reddit','x','other'] as const;
const hosts:Record<SeoPlatform,string[]>={linkedin:['linkedin.com','lnkd.in'],facebook:['facebook.com','fb.watch'],instagram:['instagram.com'],youtube:['youtube.com','youtu.be'],reddit:['reddit.com','redd.it'],x:['x.com','twitter.com'],other:[]};
export function seoPath(value:unknown):string|null {
 if(typeof value!=='string'||value.length>300||!/^\/[a-zA-Z0-9/_-]*$/.test(value)||value.includes('//')||value.includes('..'))return null;
 return value.length>1?value.replace(/\/+$/,''):value;
}
export function searchConsolePath(value:unknown):string|null {
 if(typeof value!=='string')return null;
 try { const u=new URL(value);
  if(u.protocol!=='https:'||!['linkoteq.com','www.linkoteq.com'].includes(u.hostname)||u.port||u.username||u.password||u.search||u.hash)return null;
  return seoPath(u.pathname);
 }catch{return null;}
}
export function publicSocialUrl(value:unknown,platform:unknown):string|null {
 if(typeof value!=='string'||value.length>1200||!seoPlatforms.includes(platform as SeoPlatform))return null;
 try {const u=new URL(value);
  if(u.protocol!=='https:'||u.username||u.password||u.port||u.hash)return null;
  const accepted=hosts[platform as SeoPlatform];
  if(!accepted.length||!accepted.some(host=>u.hostname===host||u.hostname.endsWith('.'+host)))return null;
  return u.href;
 }catch{return null;}
}
export function seoChoice<T extends string>(value:unknown,allowed:readonly T[]):T|null {
 return typeof value==='string'&&allowed.includes(value as T)?value as T:null;
}
export function shortText(value:unknown,max:number):string|null{
 return typeof value==='string'&&value.length<=max?value.trim():null;
}
