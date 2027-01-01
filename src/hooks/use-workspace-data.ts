'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from './UnifiedAuthContext';
import { useWorkspaceRefresh } from './use-workspace-refresh';

export function useWorkspaceData<T>(url:string, tables:string[]) {
  const {user}=useAuth();
  const key=user?.id ? user.id + ':' + url : '';
  const [snapshot,setSnapshot]=useState<{key:string;data:T;at:number}>();
  const [failed,setFailed]=useState('');
  const [refreshing,setRefreshing]=useState(false);
  const request=useRef<AbortController|null>(null);
  const refresh=useCallback(async()=>{
    if (!key) return;
    request.current?.abort();
    const controller=new AbortController();
    request.current=controller;
    const timeout=setTimeout(()=>controller.abort(),20000);
    setRefreshing(true);
    try {
      const response=await fetch(url,{cache:'no-store',signal:controller.signal});
      if (!response.ok) throw Error();
      const data=await response.json();
      if (request.current===controller) {
        setSnapshot({key,data,at:Date.now()});
        setFailed('');
      }
    } catch {
      if(request.current===controller) setFailed(key);
    } finally {
      clearTimeout(timeout);
      if(request.current===controller) setRefreshing(false);
    }
  },[key,url]);
  useEffect(()=>{
    void refresh();
    return ()=>{request.current?.abort(); request.current=null;};
  },[refresh]);
  useWorkspaceRefresh(tables,refresh,Boolean(key),60000);
  const current=snapshot?.key===key?snapshot:undefined;
  return {data:current?.data,at:current?.at,failed:!!key&&failed===key,refresh,refreshing};
}
