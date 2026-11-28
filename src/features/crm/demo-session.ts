"use client";
import { useSyncExternalStore } from "react";
import { initial } from "./templates";
import { sampleDeals } from "./samples";

const key = "saints-demo-crm";
const defaults = {model:initial,deals:sampleDeals};
let previous:string|null|undefined;
let snapshot = defaults;
const subscribers = new Set<()=>void>();

function read() {
  try {
    const raw = sessionStorage.getItem(key);
    if(raw!==previous) {
      previous=raw;
      snapshot=raw?JSON.parse(raw):defaults;
    }
  } catch {}
  return snapshot;
}

export function setDemoSession(change:(value:typeof defaults)=>typeof defaults) {
  snapshot=change(read());
  try {
    previous=JSON.stringify(snapshot);
    sessionStorage.setItem(key,previous);
  } catch {}
  subscribers.forEach(notify=>notify());
}

function subscribe(notify:()=>void) {
  subscribers.add(notify);
  return ()=>{subscribers.delete(notify);};
}

export function useDemoSession() {
  return useSyncExternalStore(subscribe,read,()=>defaults);
}
