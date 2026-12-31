'use client';

import { useEffect, useRef, useState } from 'react';
import { createClient } from '@/utils/supabase/client';

export function PeerCall({id,leave}:{id:string;leave:()=>void}) {
  const local = useRef<HTMLVideoElement>(null);
  const remote = useRef<HTMLVideoElement>(null);
  const media = useRef<MediaStream | null>(null);
  const peer = useRef<RTCPeerConnection | null>(null);
  const display = useRef<MediaStream | null>(null);
  const [message,setMessage] = useState('Checking your appointment…');
  const [directOnly,setDirectOnly] = useState(false);
  const [audio,setAudio] = useState(true);
  const [video,setVideo] = useState(true);
  const [sharing,setSharing] = useState(false);
  const [ready,setReady] = useState(false);

  useEffect(()=>{
    const db = createClient();
    let stopped = false;
    let channel: ReturnType<typeof db.channel> | undefined;
    let timer: number, expiry: number;
    let signalingTimeout: number | undefined;
    let disconnectTimeout: number | undefined;
    const send = (kind:string, value?:unknown) => channel?.send({type:'broadcast',event:'signal',payload:{kind,value}});
    function stop(reason?:string) {
      if(stopped) return;
      stopped = true;
      clearInterval(timer);
      clearTimeout(expiry);
      clearTimeout(signalingTimeout);
      clearTimeout(disconnectTimeout);
      peer.current?.close();
      peer.current = null;
      for(const ref of [media,display]) {
        ref.current?.getTracks().forEach(t=>t.stop());
        ref.current = null;
      }
      const active = channel;
      if(active) void send('leave')?.finally(()=>db.removeChannel(active));
      if(reason) { setMessage(reason); setReady(false); }
    }

    async function start(){
      const response = await fetch('/api/calls/join',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id})});
      const {room,host,expires,iceServers,error} = await response.json();
      if(stopped) return;
      if(!response.ok) return stop(error || 'Could not join.');
      if(!navigator.mediaDevices?.getUserMedia || !window.RTCPeerConnection) return stop('Use a browser with camera and microphone support.');
      setMessage('Allow microphone and camera access to continue.');
      const stream = await navigator.mediaDevices.getUserMedia({video:true,audio:true});
      if(stopped) { stream.getTracks().forEach(t=>t.stop()); return; }
      media.current = stream;
      if(local.current) local.current.srcObject=stream;
      setDirectOnly(!iceServers?.some((s:RTCIceServer) => [s.urls].flat().some(url=>/^turns?:/.test(url))));
      const pc = new RTCPeerConnection({iceServers});
      peer.current=pc;
      stream.getTracks().forEach(t=>pc.addTrack(t,stream));
      const waiting: RTCIceCandidateInit[]=[];
      pc.onicecandidate = ({candidate})=>{ if(candidate) void send('ice',candidate.toJSON()); };
      pc.ontrack = e=>{ if(remote.current) remote.current.srcObject=e.streams[0]; };
      pc.onconnectionstatechange=()=>{
        if(stopped) return;
        if(pc.connectionState==='failed') stop('Connection failed. Try another network and rejoin.');
        else if(pc.connectionState==='connected') {
          clearInterval(timer);
          clearTimeout(disconnectTimeout);
          disconnectTimeout = undefined;
          setMessage('Connected');
        } else if(pc.connectionState==='disconnected') {
          setMessage('Connection interrupted. Reconnecting…');
          disconnectTimeout ??= window.setTimeout(() => {
            if (pc.connectionState !== 'connected') stop('Connection lost. Please rejoin.');
          }, 30000);
        }
      };
      let offering=false;
      async function receive({kind,value}:{kind:string;value:any}){
        if(stopped) return;
        if(kind==='leave') return stop('The other participant left.');
        if(kind==='ready' && host && offering && !pc.remoteDescription && pc.localDescription) {
          // Resend the offer, including candidates gathered while offline.
          await send('offer',pc.localDescription);
        } else if(kind==='ready' && host && !offering){
          offering=true;
          await pc.setLocalDescription(await pc.createOffer());
          await send('offer',pc.localDescription);
        } else if(kind==='ice'){
          if(pc.remoteDescription) await pc.addIceCandidate(value);
          else waiting.push(value);
        } else if((kind==='offer' && !host) || (kind==='answer' && host)){
          if (pc.remoteDescription || pc.signalingState === 'have-remote-offer') return;
          await pc.setRemoteDescription(value);
          for(const candidate of waiting.splice(0)) await pc.addIceCandidate(candidate);
          if(!host) {
            await pc.setLocalDescription(await pc.createAnswer());
            await send('answer',pc.localDescription);
          }
        }
      }
      expiry=window.setTimeout(()=>stop('Consultation window closed.'),Math.max(0,expires-Date.now()));
      setMessage('Waiting for the other participant to join this appointment…');
      setReady(true);
      channel=db.channel('consultation-'+room,{config:{broadcast:{self:false}}});
      channel.on('broadcast',{event:'signal'},({payload})=>{
        void receive(payload).catch(()=>stop('Connection interrupted. Leave and rejoin.'));
      }).subscribe(status=>{
        if(stopped) return;
        if(status==='SUBSCRIBED'){
          clearTimeout(signalingTimeout);
          signalingTimeout = undefined;
          if (pc.connectionState === 'connected') return;
          if (!host && pc.localDescription?.type === 'answer') {
            void send('answer',pc.localDescription);
          } else if (!host && !pc.remoteDescription) {
            clearInterval(timer);
            void send('ready');
            timer=window.setInterval(()=>{if(!pc.remoteDescription) void send('ready');},3000);
          }
        }
        // Realtime automatically rejoins its signaling channel. Media already
        // flows over WebRTC, so losing the socket need not end a healthy call.
        if(status==='CHANNEL_ERROR'||status==='TIMED_OUT'){
          signalingTimeout ??= window.setTimeout(() => {
            signalingTimeout = undefined;
            if (pc.connectionState !== 'connected') stop('Unable to reach the calling service. Try again.');
          }, 30000);
        }
      });
    }
    void start().catch(e=>stop(e.name==='NotAllowedError'?'Allow camera and microphone access in your browser and rejoin.':'Unable to start. Check your camera, microphone and network.'));
    return ()=>stop();
  },[id]);

  async function share(){
    const sender=peer.current?.getSenders().find(s=>s.track?.kind==='video');
    const camera=media.current;
    if(!sender || !camera) return;
    async function restore(){
      display.current?.getTracks().forEach(t=>t.stop());
      display.current=null;
      setSharing(false);
      if(local.current) local.current.srcObject=camera;
      if(peer.current && camera) await sender?.replaceTrack(camera.getVideoTracks()[0]);
    }
    if(display.current) return restore();
    try {
      const capture=await navigator.mediaDevices.getDisplayMedia({video:true});
      if(!peer.current){capture.getTracks().forEach(t=>t.stop());return;}
      display.current=capture;
      const track=capture.getVideoTracks()[0];
      track.onended=()=>void restore();
      await sender.replaceTrack(track);
      if(local.current) local.current.srcObject=capture;
      setSharing(true);
    } catch { await restore(); setMessage('Screen sharing unavailable or cancelled.'); }
  }
  return <section className="rounded-2xl border border-border bg-card p-4 space-y-4 text-foreground">
    <h1 className="text-xl font-semibold">Video consultation</h1>
    <p role="status">{message}</p>
    {directOnly && message !== 'Connected' && <p className="text-sm text-amber-600 dark:text-amber-400">
      The video relay is unavailable. Direct calls can still connect. If the call stalls, try a different network or rejoin later.
    </p>}
    <div className="relative aspect-video overflow-hidden rounded-xl bg-black">
      <video controls autoPlay playsInline ref={remote} className="h-full w-full object-contain"/>
      <video muted autoPlay playsInline ref={local} className="absolute right-3 top-3 w-1/4 rounded-lg"/>
    </div>
    <div className="flex flex-wrap gap-3 [&>button]:rounded-lg [&>button]:px-4 [&>button]:py-2">
      {ready && <>
        <button className="bg-muted" onClick={()=>{media.current?.getAudioTracks().forEach(t=>t.enabled=!audio);setAudio(!audio)}}>{audio?'Mute':'Unmute'}</button>
        <button disabled={sharing} className="bg-muted" onClick={()=>{media.current?.getVideoTracks().forEach(t=>t.enabled=!video);setVideo(!video)}}>{video?'Camera off':'Camera on'}</button>
        <button className="bg-emerald-700 text-white" onClick={share}>{sharing?'Stop sharing':'Share screen'}</button>
      </>}
      <button className="bg-red-600 text-white" onClick={leave}>Leave</button>
    </div>
  </section>
}
