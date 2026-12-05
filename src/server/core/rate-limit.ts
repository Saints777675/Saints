import "server-only";
import { ApiError } from "./api";

export function minuteLimit(maximum:number) {
  const windows = new Map<string,{until:number;count:number}>();
  return (user:string) => {
    const now=Date.now();
    if(windows.size>=1000) for(const [id,state] of windows) if(state.until<=now) windows.delete(id);
    const active=windows.get(user);
    if(active && active.until>now) {
      if(active.count>=maximum) throw new ApiError("rate_limited");
      active.count++;
      return;
    }
    if(windows.size>=1000&&!active) throw new ApiError("rate_limited");
    windows.set(user,{until:now+60_000,count:1});
  };
}
