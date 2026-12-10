"use client";
import { useEffect, useState } from "react";
export default function StartupGate({children}:{children:React.ReactNode}) {
  const [ready,setReady]=useState(false);
  useEffect(()=>{const t=window.setTimeout(()=>setReady(true),3000);return()=>window.clearTimeout(t);},[]);
  if(!ready) return <main className="startup"><div className="startup-logo">N</div><div className="startup-name">NEXORA</div><div className="startup-track"><i/></div><small>Preparing your digital space…</small></main>;
  return <>{children}</>;
}