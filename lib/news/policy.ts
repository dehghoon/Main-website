export const platforms = ['instagram','facebook','linkedin','youtube'] as const;
export type Platform = typeof platforms[number];
export type MediaKind = 'image'|'video';
export function captionParts(description: string, hashtags: string) {
 const tags=[...new Set(hashtags.match(/#[\p{L}\p{N}_]+/gu)??[])];
 return [description.replace(/\\n/g,'\n').trim(),tags.join(' ')].filter(Boolean).join('\n\n');
}
export function captionLimit(platform: Platform) {return {instagram:2200,facebook:63206,linkedin:3000,youtube:5000}[platform];}
export function validateCopy(platform: Platform, description: string, hashtags: string) {
 const caption=captionParts(description,hashtags);
 if(description.trim().length<40||caption.length>captionLimit(platform))throw Error('description_length_invalid');
 return caption;
}
export function publicNewsMedia(url: string, root: string) {
 const u=new URL(url), base=new URL(root);
 return u.origin===base.origin&&u.pathname.startsWith('/storage/v1/object/public/blog-media/news-command-center/')&&!u.search&&!u.hash&&!u.username&&!u.password;
}
export function externalPublicationUrl(platform: Platform, value: string) {
 try {const u=new URL(value);if(u.protocol!=='https:'||u.username||u.password||u.hash)return false;
 const hosts={instagram:['instagram.com','www.instagram.com'],facebook:['facebook.com','www.facebook.com','m.facebook.com'],linkedin:['linkedin.com','www.linkedin.com'],youtube:['youtube.com','www.youtube.com','youtu.be']};
 const paths={instagram:/^\/(p|reel|tv)\/[^/]+/,facebook:/^\/([^/]+\/(posts|videos)\/[^/]+|reel\/[^/]+|photo(?:\.php)?$|permalink\.php$|watch\/?$)/,linkedin:/^\/(feed\/update\/urn:li:(activity|share|ugcPost):\d+|posts\/[^/]+activity-\d+)/,youtube:/^\/(watch|shorts\/[^/]+)$/};
 return !u.port&&hosts[platform].includes(u.hostname)&&(platform==='youtube'&&u.hostname==='youtu.be'?/^\/[a-zA-Z0-9_-]{11}$/.test(u.pathname):paths[platform].test(u.pathname))&&(platform!=='facebook'||!/^\/(photo|permalink|watch)/.test(u.pathname)||u.searchParams.has('fbid')||u.searchParams.has('story_fbid')||u.searchParams.has('v'));

 }catch{return false;}
}
export function jpegDimensions(bytes: Uint8Array): {width:number;height:number} {
 if(bytes[0]!==255||bytes[1]!==216||bytes.at(-2)!==255||bytes.at(-1)!==217)throw Error('real_jpeg_required');
 let i=2;while(i+8<bytes.length){if(bytes[i++]!==255)continue;let marker=bytes[i++];while(marker===255)marker=bytes[i++];if(marker===217||marker===218)break;if(marker===0||marker===1||marker>=208&&marker<=215)continue;const n=(bytes[i]<<8)|bytes[i+1];if(n<2||i+n>bytes.length)break;if([192,193,194,195,197,198,199,201,202,203,205,206,207].includes(marker)){const height=(bytes[i+3]<<8)|bytes[i+4],width=(bytes[i+5]<<8)|bytes[i+6];if(width<256||height<256||width>4096||height>4096)throw Error('image_dimensions_invalid');return {width,height};}i+=n;}throw Error('jpeg_dimensions_missing');
}
export function videoSignature(bytes: Uint8Array) {return bytes.length>12&&String.fromCharCode(...bytes.slice(4,8))==='ftyp';}
