import {NextRequest,NextResponse} from 'next/server';
import {commandCenterAccess,operationTools,grantLevel} from '@/lib/command-center/access';
import {commandCenterError} from '@/lib/command-center/server';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store',Vary:'Authorization'};
export async function GET(request:NextRequest){
 try{
  const access=await commandCenterAccess(request.headers.get('authorization'));
  const tools=operationTools.filter(tool=>access.owner||grantLevel(access.grants,'operations',tool.tool)>0).map(tool=>tool.tool);
  if(!access.owner&&!tools.length)throw Error('forbidden');
  return NextResponse.json({role:access.owner?'owner':'employee',permissions:access.owner?['access_manager.manage']:['operations.view'],tools},{headers});
 }catch(error){const result=commandCenterError(error);return NextResponse.json({error:result.error},{status:result.status,headers});}
}
