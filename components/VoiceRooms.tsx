"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import VoiceCall from "@/components/VoiceCall";
import { Radio, Plus, Users, Link2, Settings, Copy, DoorOpen, Lock, Globe, RefreshCw, Inbox, Check, X, Hash, Headphones, ChevronDown, Search, Server, Bell, ArrowLeft, Send, Trash2 } from "lucide-react";

type ServerRow={id:string;name:string;description:string|null;owner_id:string;invite_code:string};
type Room={id:string;name:string;scope:"global"|"private";server_id:string|null;owner_id:string;created_at:string};
type Invite={id:string;server_id:string;inviter_id:string;invited_user_id:string;status:string;created_at:string;server?:{name:string};inviter?:{username:string}};
type RoomMember={id:string;name:string};

export default function VoiceRooms({username}:{username:string}){
 const db=useMemo(()=>createClient(),[]);
 const [uid,setUid]=useState(""); const [servers,setServers]=useState<ServerRow[]>([]); const [rooms,setRooms]=useState<Room[]>([]); const [privateRooms,setPrivateRooms]=useState<Room[]>([]);
 const [selected,setSelected]=useState<ServerRow|null>(null); const [view,setView]=useState<"global"|"server"|"inbox">("global");
 const [serverName,setServerName]=useState(""); const [roomName,setRoomName]=useState(""); const [inviteLink,setInviteLink]=useState(""); const [inviteUsername,setInviteUsername]=useState(""); const [invitations,setInvitations]=useState<Invite[]>([]);
 const [notice,setNotice]=useState(""); const [busy,setBusy]=useState(false); const [joined,setJoined]=useState<Room|null>(null); const [showCreate,setShowCreate]=useState(false); const [showServerModal,setShowServerModal]=useState(false); const [showJoin,setShowJoin]=useState(false); const [showSettings,setShowSettings]=useState(false); const [search,setSearch]=useState("");
 const [roomMembers,setRoomMembers]=useState<Record<string,RoomMember[]>>({}); const [showMemberNames,setShowMemberNames]=useState(true);
 const load=useCallback(async()=>{const {data:u}=await db.auth.getUser();if(!u.user)return;setUid(u.user.id);
  const [{data:s,error:se},{data:r,error:re}]=await Promise.all([db.from("private_servers").select("id,name,description,owner_id,invite_code").order("created_at",{ascending:false}),db.from("voice_rooms").select("id,name,scope,server_id,owner_id,created_at").eq("scope","global").order("created_at",{ascending:false})]);
  if(se||re){setNotice(se?.message||re?.message||"Gagal memuat voice rooms.");return;} const list=(s||[]) as ServerRow[];setServers(list);setRooms((r||[]) as Room[]);setSelected(old=>old?list.find(x=>x.id===old.id)||null:null);
  const {data:iv,error:ie}=await db.from("server_invites").select("id,server_id,inviter_id,invited_user_id,status,created_at").eq("invited_user_id",u.user.id).eq("status","pending").order("created_at",{ascending:false});
  if(!ie){const raw=(iv||[]) as Invite[];const serverIds=[...new Set(raw.map(x=>x.server_id))];const inviterIds=[...new Set(raw.map(x=>x.inviter_id))];const [{data:ss},{data:pp}]=await Promise.all([serverIds.length?db.from("private_servers").select("id,name").in("id",serverIds):Promise.resolve({data:[] as any[]}),inviterIds.length?db.from("profiles").select("id,username").in("id",inviterIds):Promise.resolve({data:[] as any[]})]);const sm=new Map((ss||[]).map((x:any)=>[x.id,x.name]));const pm=new Map((pp||[]).map((x:any)=>[x.id,x.username]));setInvitations(raw.map(x=>({...x,server:{name:sm.get(x.server_id)||"Private Server"},inviter:{username:pm.get(x.inviter_id)||"member"}})));}
 },[db]);
 useEffect(()=>{load();const code=new URLSearchParams(window.location.search).get("invite");if(code){setInviteLink(code);setShowJoin(true);}setShowMemberNames(localStorage.getItem("nexora-show-voice-names")!=="false");},[load]);
 useEffect(()=>{const list=[...rooms,...privateRooms].filter(r=>r.id!==joined?.id);if(!list.length){setRoomMembers({});return;}let active=true;const channels=list.map(room=>{const ch=db.channel(`nexora-presence-${room.id}`);ch.on("presence",{event:"sync"},()=>{const state=ch.presenceState() as Record<string,any[]>;const people=Object.entries(state).flatMap(([key,values])=>values.map(v=>({id:String(v.user_id||key),name:String(v.username||"Pengguna")})));if(active)setRoomMembers(prev=>({...prev,[room.id]:people}));});ch.subscribe((status:string,err?:Error)=>{if(status==="CHANNEL_ERROR"||status==="TIMED_OUT")console.warn("Room presence preview:",room.id,status,err);});return ch;});return()=>{active=false;channels.forEach(ch=>void db.removeChannel(ch));};},[db,rooms,privateRooms,joined?.id]);
 function toggleMemberNames(){setShowMemberNames(v=>{localStorage.setItem("nexora-show-voice-names",String(!v));return !v;});}
 useEffect(()=>{if(!selected){setPrivateRooms([]);return;}db.from("voice_rooms").select("id,name,scope,server_id,owner_id,created_at").eq("scope","private").eq("server_id",selected.id).order("created_at",{ascending:false}).then(({data,error})=>{if(error)setNotice(error.message);else setPrivateRooms((data||[]) as Room[])});},[db,selected]);
 async function createServer(){if(!serverName.trim())return;setBusy(true);const {data,error}=await db.from("private_servers").insert({name:serverName.trim(),owner_id:uid}).select("id,name,description,owner_id,invite_code").single();setBusy(false);if(error){setNotice(error.message);return;}setServers(v=>[data as ServerRow,...v]);setSelected(data as ServerRow);setView("server");setServerName("");setShowCreate(false);setShowServerModal(false);setNotice("Server berhasil dibuat.");}
 async function createRoom(scope:"global"|"private"){if(!roomName.trim())return;if(scope==="private"&&!selected)return;setBusy(true);const {data,error}=await db.from("voice_rooms").insert({name:roomName.trim(),scope,server_id:scope==="private"?selected!.id:null,owner_id:uid}).select("id,name,scope,server_id,owner_id,created_at").single();setBusy(false);if(error){setNotice(error.message);return;}if(scope==="global")setRooms(v=>[data as Room,...v]);else setPrivateRooms(v=>[data as Room,...v]);setRoomName("");setNotice("Voice room berhasil dibuat.");}
 async function joinServer(){const code=inviteLink.trim().split("invite=").pop()?.split("/").pop();if(!code)return;setBusy(true);const {error}=await db.rpc("join_private_server_by_invite",{invite_code_input:code});setBusy(false);if(error){setNotice(error.message);return;}setNotice("Berhasil bergabung ke server!");setInviteLink("");setShowJoin(false);await load();}
 async function inviteByUsername(){if(!selected||!inviteUsername.trim())return;setBusy(true);const {error}=await db.rpc("send_private_server_invite",{server_id_input:selected.id,username_input:inviteUsername.trim()});setBusy(false);if(error){setNotice(error.message);return;}setInviteUsername("");setNotice("Undangan dikirim ke inbox pengguna.");}
 async function respondInvite(id:string,accept:boolean){setBusy(true);const {error}=await db.rpc(accept?"accept_private_server_invite":"decline_private_server_invite",{invite_id_input:id});setBusy(false);if(error){setNotice(error.message);return;}setNotice(accept?"Undangan diterima. Kamu sudah bergabung!":"Undangan ditolak.");await load();}
 async function renameServer(){if(!selected||!serverName.trim())return;const {error}=await db.from("private_servers").update({name:serverName.trim()}).eq("id",selected.id);if(error){setNotice(error.message);return;}const next={...selected,name:serverName.trim()};setSelected(next);setServers(v=>v.map(s=>s.id===selected.id?next:s));setServerName("");setNotice("Nama server diperbarui.");}
 async function deleteRoom(room:Room){if(!confirm(`Hapus room ${room.name}?`))return;const {error}=await db.from("voice_rooms").delete().eq("id",room.id);if(error){setNotice(error.message);return;}if(room.scope==="global")setRooms(v=>v.filter(x=>x.id!==room.id));else setPrivateRooms(v=>v.filter(x=>x.id!==room.id));if(joined?.id===room.id)setJoined(null);}
 async function copyInvite(s:ServerRow){
  const url=`${window.location.origin}/?invite=${encodeURIComponent(s.invite_code)}`;
  try{
    if(navigator.clipboard?.writeText && window.isSecureContext){
      await navigator.clipboard.writeText(url);
      setNotice("Invite link disalin.");
      return;
    }
  }catch{}
  try{
    const field=document.createElement("textarea");
    field.value=url;
    field.setAttribute("readonly","");
    field.style.position="fixed";
    field.style.opacity="0";
    document.body.appendChild(field);
    field.select();
    const copied=document.execCommand("copy");
    field.remove();
    setNotice(copied ? "Invite link disalin." : `Salin link ini secara manual: ${url}`);
  }catch{
    setNotice(`Salin link ini secara manual: ${url}`);
  }
}
 const visibleRooms=rooms.filter(r=>r.name.toLowerCase().includes(search.toLowerCase()));
 const inviteCount=invitations.length;
 return <div className="discord-shell">
  <aside className="discord-rail" aria-label="Server list">
   <button className={`discord-home ${view==="global"?"active":""}`} title="Global Voice" onClick={()=>{setView("global");setSelected(null);}}><Globe size={22}/></button>
   <div className="discord-rail-divider"/>
   {servers.map(s=><button key={s.id} title={s.name} className={`discord-server-icon ${selected?.id===s.id&&view==="server"?"active":""}`} onClick={()=>{setSelected(s);setView("server");setShowSettings(false);}}>{s.name.slice(0,2).toUpperCase()}</button>)}
   <button className="discord-add-server" title="Tambah atau join server" onClick={()=>{setShowServerModal(true);setShowJoin(false);}}><Plus size={23}/></button>
  </aside>
  <aside className="discord-channelbar">
   <div className="discord-workspace-head"><b>{view==="global"?"Global Voice":view==="inbox"?"Inbox":selected?.name||"Server"}</b><ChevronDown size={16}/></div>
   {view==="global"?<>
    <div className="discord-channel-label">VOICE CHANNELS <button title="Buat global room" onClick={()=>setShowCreate(v=>!v)}><Plus size={15}/></button></div>
    <button className="discord-channel selected"><Globe size={17}/> Semua Room Global</button>
    <div className="discord-channel-hint">Room publik yang bisa dimasuki semua pengguna NEXORA.</div>
    <button className="discord-channel-action" onClick={()=>setShowCreate(true)}><Plus size={16}/> Buat room global</button>
   </>:view==="server"&&selected?<>
    <div className="discord-server-intro"><span className="discord-server-big">{selected.name.slice(0,1).toUpperCase()}</span><div><b>{selected.name}</b><small>{selected.owner_id===uid?"Server milikmu":"Server komunitas"}</small></div></div>
    <div className="discord-channel-label">VOICE CHANNELS <button title="Tambah voice room" onClick={()=>setShowCreate(true)}><Plus size={15}/></button></div>
    {privateRooms.map(r=><button key={r.id} className={`discord-channel ${joined?.id===r.id?"selected":""}`} onClick={()=>setJoined(r)}><Headphones size={17}/>{r.name}</button>)}
    {!privateRooms.length&&<p className="discord-channel-hint">Belum ada voice room. Tambahkan room pertama.</p>}
    <button className="discord-channel-action" onClick={()=>setShowCreate(true)}><Plus size={16}/> Buat voice room</button>
    <div className="discord-channel-spacer"/>
    <button className={`discord-channel ${showSettings?"selected":""}`} onClick={()=>setShowSettings(v=>!v)}><Settings size={16}/> Server Settings</button>
   </>:view==="inbox"?<>
    <div className="discord-channel-label">NOTIFIKASI</div><button className="discord-channel selected"><Inbox size={17}/> Undangan Server {inviteCount>0&&<span className="discord-count">{inviteCount}</span>}</button>
   </>:null}
   <div className="discord-self"><span className="discord-self-avatar">{username.slice(0,1).toUpperCase()}</span><div><b>{username}</b><small>Online</small></div><button title="Refresh" onClick={load}><RefreshCw size={15}/></button></div>
  </aside>
  <section className="discord-main">
   <header className="discord-topbar"><div>{view==="global"?<><Globe size={19}/><b>Global Voice Rooms</b></>:view==="inbox"?<><Inbox size={19}/><b>Inbox Undangan</b></>:<><Hash size={19}/><b>{showSettings?"Pengaturan Server":joined?.name||selected?.name||"Server"}</b></>}</div><div className="discord-top-actions"><button onClick={load} title="Refresh"><RefreshCw size={16}/></button>{view==="server"&&selected&&<button onClick={()=>copyInvite(selected)} title="Salin invite link"><Link2 size={16}/></button>}<button className="discord-inbox-top" onClick={()=>setView("inbox")} title="Inbox"><Inbox size={17}/>{inviteCount>0&&<i>{inviteCount}</i>}</button></div></header>
   {view==="global"&&<div className="discord-content"><div className="discord-page-title"><div><p className="eyebrow">NEXORA COMMUNITY</p><h1>Temukan teman ngobrol.</h1><p>Masuk ke room global atau buat ruang baru untuk komunitas.</p></div><div className="discord-title-icon"><Radio size={28}/></div></div>
    {showCreate&&<div className="discord-modal-card"><div className="discord-modal-head"><b>Buat voice room global</b><button onClick={()=>setShowCreate(false)}><X size={16}/></button></div><div className="voice-create"><input value={roomName} onChange={e=>setRoomName(e.target.value)} placeholder="Nama room global..."/><button onClick={()=>createRoom("global")} disabled={busy||!roomName.trim()}><Plus size={15}/> Buat room</button></div></div>}
    <div className="discord-list-heading"><div><h3>Room Global</h3><span>{visibleRooms.length} room tersedia</span><button className="discord-name-toggle" onClick={toggleMemberNames}>{showMemberNames?"Sembunyikan nama":"Tampilkan nama"}</button></div><div className="discord-search"><Search size={15}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Cari room..."/></div></div>
    <div className="discord-room-grid">{visibleRooms.map(r=><article className={`discord-room-card ${joined?.id===r.id?"playing":""}`} key={r.id}><div className="discord-room-card-icon"><Radio size={22}/></div><div className="discord-room-card-info"><b>{r.name}</b><small><span className="online-dot"/> Global voice · {roomMembers[r.id]?.length||0} di dalam</small><div className="discord-room-occupants">{(roomMembers[r.id]||[]).slice(0,8).map(m=><span className="discord-occupant" key={m.id} title={showMemberNames?m.name:"Nama disembunyikan"}><i>{m.name.slice(0,1).toUpperCase()}</i>{showMemberNames&&<em>{m.name}</em>}</span>)}</div></div><button onClick={()=>setJoined(r)}><DoorOpen size={15}/> Gabung</button>{r.owner_id===uid&&<button className="discord-icon-button" title="Hapus room" onClick={()=>deleteRoom(r)}><Trash2 size={14}/></button>}</article>)}{!visibleRooms.length&&<div className="discord-empty"><Radio size={28}/><b>Belum ada room global</b><span>Buat room pertama atau coba kata pencarian lain.</span></div>}</div>
   </div>}
   {view==="server"&&selected&&!showSettings&&<div className="discord-content"><div className="discord-page-title compact"><div><p className="eyebrow">PRIVATE COMMUNITY</p><h1>{selected.name}</h1><p>Voice room khusus anggota server ini.</p></div><div className="discord-title-icon"><Server size={27}/></div></div>
    {showCreate&&<div className="discord-modal-card"><div className="discord-modal-head"><b>Buat voice room privat</b><button onClick={()=>setShowCreate(false)}><X size={16}/></button></div><div className="voice-create"><input value={roomName} onChange={e=>setRoomName(e.target.value)} placeholder="Nama voice room..."/><button onClick={()=>createRoom("private")} disabled={busy||!roomName.trim()}><Plus size={15}/> Buat room</button></div></div>}
    {joined&&joined.scope==="private"&&joined.server_id===selected.id?<div className="discord-active-call"><div className="discord-call-orb"><Headphones size={30}/></div><h2>{joined.name}</h2><p>Voice room aktif. Kontrol mikrofon tersedia di panel panggilan.</p></div>:<><div className="discord-name-setting"><span>Tampilkan nama anggota di daftar voice</span><button className="discord-name-toggle" onClick={toggleMemberNames}>{showMemberNames?"Nama terlihat":"Nama disembunyikan"}</button></div><div className="discord-room-grid">{privateRooms.map(r=><article className="discord-room-card" key={r.id}><div className="discord-room-card-icon"><Headphones size={22}/></div><div className="discord-room-card-info"><b>{r.name}</b><small><Lock size={11}/> Private voice · {roomMembers[r.id]?.length||0} di dalam</small><div className="discord-room-occupants">{(roomMembers[r.id]||[]).slice(0,8).map(m=><span className="discord-occupant" key={m.id} title={showMemberNames?m.name:"Nama disembunyikan"}><i>{m.name.slice(0,1).toUpperCase()}</i>{showMemberNames&&<em>{m.name}</em>}</span>)}</div></div><button onClick={()=>setJoined(r)}><DoorOpen size={15}/> Gabung</button>{r.owner_id===uid&&<button className="discord-icon-button" onClick={()=>deleteRoom(r)} title="Hapus room"><Trash2 size={14}/></button>}</article>)}{!privateRooms.length&&<div className="discord-empty"><Headphones size={28}/><b>Server masih kosong</b><span>Buat voice room untuk mulai ngobrol.</span><button onClick={()=>setShowCreate(true)}><Plus size={15}/> Buat voice room</button></div>}</div></>}
   </div>}
   {view==="server"&&selected&&showSettings&&<div className="discord-content"><div className="discord-page-title compact"><div><p className="eyebrow">SERVER SETTINGS</p><h1>Pengaturan Server</h1><p>Kelola identitas server dan undang teman.</p></div></div><div className="discord-settings-grid"><section className="discord-settings-card"><h3>Informasi server</h3><label>Nama server<input value={serverName} onChange={e=>setServerName(e.target.value)} placeholder={selected.name}/></label><button onClick={renameServer} disabled={!serverName.trim()}><Check size={15}/> Simpan perubahan</button><div className="discord-invite-link"><b>Invite link</b><code>{typeof window!=="undefined"?`${window.location.origin}/?invite=${selected.invite_code}`:""}</code><button onClick={()=>copyInvite(selected)}><Copy size={14}/> Salin link</button></div></section><section className="discord-settings-card"><h3><Users size={17}/> Undang teman ke server</h3><p>Cari username teman, lalu undangan akan muncul di inbox mereka.</p><div className="voice-create"><input value={inviteUsername} onChange={e=>setInviteUsername(e.target.value)} placeholder="Username teman..."/><button onClick={inviteByUsername} disabled={busy||!inviteUsername.trim()}><Send size={14}/> Undang</button></div><small className="discord-settings-note">Pengguna harus menerima undangan sebelum menjadi anggota.</small></section></div></div>}
   {view==="inbox"&&<div className="discord-content"><div className="discord-page-title compact"><div><p className="eyebrow">YOUR NOTIFICATIONS</p><h1>Inbox Undangan</h1><p>Terima undangan server dari teman untuk langsung bergabung.</p></div><div className="discord-title-icon"><Bell size={26}/></div></div><div className="discord-invite-list">{invitations.map(iv=><article className="discord-invite-card" key={iv.id}><div className="discord-room-card-icon"><Server size={21}/></div><div><b>{iv.server?.name||"Private Server"}</b><small>Undangan dari @{iv.inviter?.username||"member"}</small></div><div className="discord-invite-actions"><button onClick={()=>respondInvite(iv.id,true)} disabled={busy}><Check size={15}/> Terima</button><button className="discord-decline" onClick={()=>respondInvite(iv.id,false)} disabled={busy}><X size={15}/> Tolak</button></div></article>)}{!invitations.length&&<div className="discord-empty"><Inbox size={28}/><b>Inbox masih kosong</b><span>Undangan server dari teman akan muncul di sini.</span></div>}</div></div>}
   {showServerModal&&<div className="discord-floating-modal"><div className="discord-modal-card"><div className="discord-modal-head"><b>Tambah server</b><button onClick={()=>setShowServerModal(false)}><X size={16}/></button></div><p>Buat ruang komunitas sendiri atau gabung server teman.</p><div className="voice-create"><input value={serverName} onChange={e=>setServerName(e.target.value)} placeholder="Nama server baru..."/><button onClick={createServer} disabled={busy||!serverName.trim()}><Plus size={15}/> Buat server</button></div><button className="discord-secondary-action" onClick={()=>{setShowServerModal(false);setShowJoin(true);}}><Link2 size={15}/> Gabung pakai invite link</button></div></div>}
   {showJoin&&<div className="discord-floating-modal"><div className="discord-modal-card"><div className="discord-modal-head"><b>Gabung server teman</b><button onClick={()=>setShowJoin(false)}><X size={16}/></button></div><div className="voice-create"><input value={inviteLink} onChange={e=>setInviteLink(e.target.value)} placeholder="Tempel invite link atau kode..."/><button onClick={joinServer} disabled={busy||!inviteLink.trim()}>Join server</button></div></div></div>}
   {joined&&uid&&<VoiceCall roomId={joined.id} roomName={joined.name} uid={uid} username={username} onLeave={()=>setJoined(null)}/>}
   {notice&&<div className="discord-toast" role="status">{notice}<button onClick={()=>setNotice("")}><X size={14}/></button></div>}
  </section>
 </div>;
}
