import {timingSafeEqual} from 'node:crypto';
import {syncDesignProofs} from '@/lib/design-proofs';
import {syncOrderStatuses} from '@/lib/order-status-sync';
export const maxDuration=300;
export const dynamic='force-dynamic';
export async function GET(request:Request){
 const secret=process.env.CRON_SECRET;const actual=Buffer.from(request.headers.get('authorization')??'');const expected=Buffer.from(`Bearer ${secret}`);
 if(!secret||actual.length!==expected.length||!timingSafeEqual(actual,expected))return Response.json({error:'Unauthorized'},{status:401});
 const statuses=await syncOrderStatuses(15);
 const proofs=await syncDesignProofs();
 return Response.json({...statuses,proofs});
}
