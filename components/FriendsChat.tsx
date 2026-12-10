"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Search, UserPlus, MessageCircle, Check, X, Send, Users } from "lucide-react";

type Profile={id:string;username:string};
type Request={id:string;sender_id:string;receiver_id:string;status:string;sender?:Profile};
type Msg={id:string;sender_id:string;recipient_id:string;body:string;created_at:string};

export default function FriendsChat(){
 const db=useMemo(()=>createClient(),[]);
 const [uid,setUid]=useState(""); const [authReady,setAuthReady]=useState(false);
 const [term,setTerm]=useState(""); const [results,setResults]=useState<Profile[]>([]);
 const [requests,setRequests]=useState<Request[]>([]); const [friends,setFriends]=useState<Profile[]>([]);
 const [active,setActive]=useState<Profile|null>(null); const [messages,setMessages]=useState<Msg[]>([]);
 const [draft,setDraft]=useState(""); const [notice,setNotice]=useState(""); const [busy,setBusy]=useState(false);

 const load=useCallback(async()=>{
  const {data:{user},error:authError}=await db.auth.getUser();
  if(authError||!user){setUid("");setFriends([]);setRequests([]);setAuthReady(true);return;}
  const me=user.id; setUid(me); setAuthReady(true);
  const {data:r,error}=await db.from("friend_requests").select("id,sender_id,receiver_id,status").or(`sender_id.eq.${me},receiver_id.eq.${me}`).order("created_at",{ascending:false});
  if(error){setNotice(error.message);return;}
  const rows=(r||[]) as Request[];
  const incoming=rows.filter(x=>x.status==="pending"&&x.receiver_id===me);
  const accepted=rows.filter(x=>x.status==="accepted");
  const ids=[...new Set(accepted.map(x=>x.sender_id===me?x.receiver_id:x.sender_id).filter(id=>id!==me))];
  const incomingIds=[...new Set(incoming.map(x=>x.sender_id).filter(id=>id!==me))];
  const allIds=[...new Set([...ids,...incomingIds])];
  if(allIds.length){
   const {data:p,error:profileError}=await db.from("profiles").select("id,username").in("id",allIds);
   if(profileError){setNotice(profileError.message);return;}
   const profiles=(p||[]) as Profile[]; const byId=new Map(profiles.map(x=>[x.id,x]));
   setFriends(ids.map(id=>byId.get(id)).filter((x):x is Profile=>!!x));
   setRequests(incoming.map(x=>({...x,sender:byId.get(x.sender_id)})));
  }else{setFriends([]);setRequests(incoming);}
 },[db]);

 useEffect(()=>{void load();},[load]);

 async function search(){
  setNotice(""); const {data:{user},error:authError}=await db.auth.getUser();
  if(authError||!user){setNotice("Sesi login tidak ditemukan. Silakan login ulang.");return;}
  const me=user.id; setUid(me); setAuthReady(true);
  if(term.trim().length<2){setNotice("Masukkan minimal 2 karakter username.");return;}
  const {data,error}=await db.from("profiles").select("id,username").ilike("username",`%${term.trim()}%`).neq("id",me).limit(12);
  if(error){setNotice(error.message);return;}
  const known=new Set([...friends.map(x=>x.id),...requests.flatMap(x=>[x.sender_id,x.receiver_id]),me]);
  setResults(((data||[]) as Profile[]).filter(x=>x.id!==me&&!known.has(x.id)));
  if(!(data||[]).length)setNotice("Username tidak ditemukan.");
 }

 async function addFriend(id:string){
  if(!uid||id===uid){setNotice("Kamu tidak bisa menambahkan akun sendiri.");return;}
  setBusy(true);const {data,error}=await db.rpc("send_friend_request",{target_user_id:id});setBusy(false);
  if(error){setNotice(error.message);return;}
  setNotice(typeof data==="string"?data:(data as any)?.message||"Permintaan pertemanan terkirim.");
  setResults(v=>v.filter(x=>x.id!==id));await load();
 }
 async function respond(id:string,status:"accepted"|"declined"){
  const {error}=await db.from("friend_requests").update({status}).eq("id",id);
  if(error)setNotice(error.message);else{setNotice(status==="accepted"?"Permintaan diterima.":"Permintaan ditolak.");await load();}
 }

 const loadMessages=useCallback(async(peer:Profile)=>{
  if(!uid||peer.id===uid){setMessages([]);return;}
  const {data,error}=await db.from("direct_messages").select("id,sender_id,recipient_id,body,created_at").or(`and(sender_id.eq.${uid},recipient_id.eq.${peer.id}),and(sender_id.eq.${peer.id},recipient_id.eq.${uid})`).order("created_at",{ascending:true}).limit(150);
  if(error){setNotice(error.message);return;} setMessages((data||[]) as Msg[]);
 },[db,uid]);

 useEffect(()=>{
  if(!active||!uid||active.id===uid)return;
  void loadMessages(active);
  const channel=db.channel(`dm-${[uid,active.id].sort().join("-")}`).on("postgres_changes",{event:"INSERT",schema:"public",table:"direct_messages"},(payload)=>{
   const m=payload.new as Msg;
   if((m.sender_id===uid&&m.recipient_id===active.id)||(m.sender_id===active.id&&m.recipient_id===uid))
    setMessages(v=>v.some(x=>x.id===m.id)?v:[...v,m].sort((a,b)=>a.created_at.localeCompare(b.created_at)));
  }).subscribe();
  return()=>{void db.removeChannel(channel);};
 },[active,uid,db,loadMessages]);

 async function send(){
  if(!active||!uid||active.id===uid||!draft.trim())return;
  const body=draft.trim();setDraft("");
  const {error}=await db.from("direct_messages").insert({sender_id:uid,recipient_id:active.id,body});
  if(error){setNotice(error.message);setDraft(body);}
 }

 return <div className="social-page">
  <div className="social-head"><div><p className="eyebrow">NEXORA SOCIAL</p><h1>Friends & Chat</h1><p className="muted">Tambah teman, terima permintaan, lalu ngobrol secara pribadi.</p></div><div className="social-count"><Users size={17}/>{friends.length} teman</div></div>
  <div className="social-grid">
   <section className="social-panel"><h3><UserPlus size={17}/> Cari teman</h3>
    <div className="social-search"><input value={term} onChange={e=>setTerm(e.target.value)} onKeyDown={e=>e.key==="Enter"&&search()} placeholder="Cari username..."/><button onClick={search} disabled={!authReady}><Search size={16}/>Cari</button></div>
    {results.map(p=><div className="social-person" key={p.id}><span className="social-avatar">{p.username.slice(0,1).toUpperCase()}</span><b>{p.username}</b><button disabled={busy||p.id===uid} onClick={()=>addFriend(p.id)}><UserPlus size={14}/> Add</button></div>)}
    <h3 className="social-subtitle">Permintaan masuk <span>{requests.length}</span></h3>
    {requests.map(r=><div className="social-person" key={r.id}><span className="social-avatar">{(r.sender?.username||"?").slice(0,1).toUpperCase()}</span><b>{r.sender?.username||"Pengguna"}</b><button onClick={()=>respond(r.id,"accepted")}><Check size={14}/> Terima</button><button className="social-decline" onClick={()=>respond(r.id,"declined")}><X size={14}/></button></div>)}
    {!requests.length&&<p className="social-empty">Belum ada permintaan masuk.</p>}
   </section>
   <section className="social-panel"><h3><MessageCircle size={17}/> Pesan pribadi</h3>
    <div className="social-chat-layout"><div className="social-friend-list">
     {friends.filter(p=>p.id!==uid).map(p=><button key={p.id} className={`social-friend ${active?.id===p.id?"active":""}`} onClick={()=>setActive(p)}><span className="social-avatar">{p.username.slice(0,1).toUpperCase()}</span>{p.username}</button>)}
     {!friends.length&&<p className="social-empty">Belum ada teman. Cari username untuk mulai.</p>}
    </div>
    <div className="social-chat">{active&&active.id!==uid?<><div className="social-chat-title"><span className="social-avatar">{active.username.slice(0,1).toUpperCase()}</span><b>{active.username}</b></div>
     <div className="social-messages">{messages.map(m=>{const mine=m.sender_id===uid;return <div key={m.id} className={`social-message-row ${mine?"mine":"theirs"}`}><div className={`social-bubble ${mine?"mine":"theirs"}`}><span className="social-message-author">{mine?"Kamu":active.username}</span>{m.body}<small>{new Date(m.created_at).toLocaleTimeString("id-ID",{hour:"2-digit",minute:"2-digit"})}</small></div></div>;})}</div>
     <div className="social-compose"><input value={draft} onChange={e=>setDraft(e.target.value)} onKeyDown={e=>e.key==="Enter"&&send()} placeholder="Tulis pesan..."/><button onClick={send} disabled={!draft.trim()}><Send size={16}/></button></div>
    </>:<div className="social-no-chat"><MessageCircle size={28}/><p>Pilih teman untuk mulai chat.</p></div>}</div></div>
   </section>
  </div>{notice&&<p className="social-notice">{notice}</p>}
 </div>;
}
