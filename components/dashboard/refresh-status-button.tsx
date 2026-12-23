'use client';
import {useEffect,useTransition} from 'react';
import {useRouter} from 'next/navigation';
import {Button} from '@/components/ui/button';
export function RefreshStatusButton({active=true}:{active?:boolean}){
 const router=useRouter();const [pending,startTransition]=useTransition();
 useEffect(()=>{
  if(!active)return;
  const timer=setInterval(()=>{if(document.visibilityState==='visible')router.refresh()},60000);
  return()=>clearInterval(timer);
 },[router,active]);
 return <Button variant="outline" onClick={()=>startTransition(()=>router.refresh())} disabled={pending}>{pending?'Refreshing…':'Refresh status'}</Button>;
}
