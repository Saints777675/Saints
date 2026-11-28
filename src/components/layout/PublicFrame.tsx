import Link from "next/link";
import "@/styles/workspace.css";
import { Signature } from "./Signature";
import type { ReactNode } from "react";
export function PublicFrame({title,children}:{title:string;children:ReactNode}){
 return <main className="public-frame"><Link prefetch={false} href="/" aria-label="Saints, início"><Signature/></Link><h1>{title}</h1>{children}</main>;
}
