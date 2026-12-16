import Link from "next/link";
import "@/styles/workspace.css";
import { Signature } from "./Signature";
import type { ReactNode } from "react";
export function PublicFrame({title,children,as:Element="main"}:{title:string;children:ReactNode;as?:"main"|"section"}){
 return <Element className="public-frame"><Link prefetch={false} href="/" aria-label="Saints, início"><Signature/></Link><h1>{title}</h1>{children}</Element>;
}
