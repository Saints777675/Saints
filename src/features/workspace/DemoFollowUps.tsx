"use client";
import { useSyncExternalStore } from "react";
import { useDemoSession } from "@/features/crm/demo-session";
import { workspaceDate } from "@/features/crm/follow-ups";
import { FollowUps } from "./FollowUps";

const subscribe = () => () => {};
const serverDate = () => "";

export function DemoFollowUps() {
  const {model,deals}=useDemoSession();
  const today=useSyncExternalStore(subscribe,workspaceDate,serverDate);
  const yesterday=today?workspaceDate(undefined,new Date(Date.parse(today+"T12:00:00Z")-86400000)):"";
  return <FollowUps demo items={today?deals.filter(item=>!item.outcome).map(item=>({...item,today,stage:model.stages[item.stage],
    next_contact:item.nextContact===undefined?(item.id==="a"?today:item.id==="b"?yesterday:null):item.nextContact||null,
    href:"/demo/crm#oportunidade-"+item.id,
  })):[]}/>;
}
