import {unzipSync} from 'fflate';
import {jpegDimensions} from './policy';

const MAX_JPEG_BYTES=8*1024*1024;
const MAX_ZIP_BYTES=60*1024*1024;

// Slots 0–4 are the Instagram carousel (ordered by filename); slot 5 is the collage.
export function parseNewsImageZip(zip:Uint8Array):Uint8Array[]{
 let count=0,total=0,invalid=false;
 let entries:Record<string,Uint8Array>;
 try{
  entries=unzipSync(zip,{filter(entry){
   const path=entry.name.replace(/\\/g,'/'),parts=path.split('/');
   if(path.startsWith('/')||parts.includes('..')||parts.some(part=>part.includes(':'))){invalid=true;return false;}
   if(parts.some(part=>part.startsWith('.')||part==='__MACOSX'))return false;
   if(!/\.jpe?g$/i.test(path))return false;
   count++;total+=entry.originalSize;
   if(count>6||entry.originalSize<10||entry.originalSize>MAX_JPEG_BYTES||total>6*MAX_JPEG_BYTES){invalid=true;return false;}
   return true;
  }});
 }catch{throw Error('invalid_news_zip');}
 if(invalid||Object.keys(entries).length!==6)throw Error('zip_requires_six_jpegs');
 const squares:{name:string;data:Uint8Array}[]=[];
 let collage:Uint8Array|undefined;
 for(const [name,data] of Object.entries(entries)){
  if(data.length>MAX_JPEG_BYTES||data.length<10)throw Error('zip_invalid_jpeg');
  let dimensions:{width:number;height:number};
  try{dimensions=jpegDimensions(data);}catch{throw Error('zip_invalid_jpeg');}
  if(dimensions.width===1200&&dimensions.height===1200)squares.push({name,data});
  else if(dimensions.width===1600&&dimensions.height===1200&&!collage)collage=data;
  else throw Error('zip_image_dimensions_invalid');
 }
 if(squares.length!==5||!collage)throw Error('zip_image_dimensions_invalid');
 squares.sort((a,b)=>a.name.localeCompare(b.name,'en',{numeric:true,sensitivity:'base'}));
 return [...squares.map(x=>x.data),collage];
}

export async function newsImagesFromZip(file:File):Promise<File[]>{
 if(!/\.zip$/i.test(file.name)||file.size<22||file.size>MAX_ZIP_BYTES)throw Error('invalid_news_zip');
 const images=parseNewsImageZip(new Uint8Array(await file.arrayBuffer()));
 return images.map((data,slot)=>{
  const copy=new Uint8Array(data.length);copy.set(data);
  return new File([copy.buffer as ArrayBuffer],slot===5?'collage-final.jpg':'slide-0'+(slot+1)+'.jpg',{type:'image/jpeg'});
 });
}
