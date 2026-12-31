/** @jest-environment jsdom */
import { act, render } from '@testing-library/react';
import { PeerCall } from '@/components/calls/PeerCall';
import { createClient } from '@/utils/supabase/client';

jest.mock('@/utils/supabase/client', () => ({createClient:jest.fn()}));

test('brief signaling outages preserve media, but a prolonged peer disconnect releases devices', async () => {
  const oldFetch = global.fetch;
  const oldPeer = global.RTCPeerConnection;
  const oldDevices = Object.getOwnPropertyDescriptor(navigator, 'mediaDevices');
  jest.useFakeTimers();
  try {
    const stop = jest.fn();
    const stream = {getTracks:()=>[{stop}]};
    Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getUserMedia:async()=>stream}});
    const peer = {connectionState:'new',onconnectionstatechange:()=>{},addTrack:jest.fn(),close:jest.fn()};
    global.RTCPeerConnection = jest.fn(()=>peer) as unknown as typeof RTCPeerConnection;
    global.fetch = jest.fn().mockResolvedValue({ok:true,json:async()=>({
      room:'test', host:true, expires:Date.now()+300000, iceServers:[],
    })});
    let signal!: (status:string)=>void;
    const channel = {
      on:jest.fn().mockReturnThis(), send:jest.fn().mockResolvedValue('ok'),
      subscribe:(cb: typeof signal)=>{ signal=cb; },
    };
    (createClient as jest.Mock).mockReturnValue({channel:()=>channel,removeChannel:jest.fn()});
    const view = render(<PeerCall id="test" leave={jest.fn()}/>);
    await act(async()=>{});
    act(()=>{
      signal('SUBSCRIBED');
      peer.connectionState='connected';
      peer.onconnectionstatechange();
      signal('CHANNEL_ERROR');
      jest.advanceTimersByTime(31000);
    });
    expect(view.getByRole('status').textContent).toBe('Connected');
    expect(stop).not.toHaveBeenCalled();
    act(()=>{
      signal('SUBSCRIBED');
      peer.connectionState='disconnected';
      peer.onconnectionstatechange();
      jest.advanceTimersByTime(31000);
    });
    expect(stop).toHaveBeenCalledTimes(1);
    expect(peer.close).toHaveBeenCalledTimes(1);
    view.unmount();
  } finally {
    global.fetch=oldFetch;
    global.RTCPeerConnection=oldPeer;
    if(oldDevices) Object.defineProperty(navigator,'mediaDevices',oldDevices);
    else Reflect.deleteProperty(navigator,'mediaDevices');
    jest.useRealTimers();
  }
});
