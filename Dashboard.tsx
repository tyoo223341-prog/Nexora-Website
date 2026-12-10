"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Home, Music2, Sparkles, Radio, Cloud, Settings, LogOut, Flame, Menu, X, ChevronRight, Clock3, Users } from "lucide-react";
import MusicPlayer from "@/components/MusicPlayer";
import FriendsChat from "@/components/FriendsChat";
import VoiceRooms from "@/components/VoiceRooms";
import CloudStorage from "@/components/CloudStorage";

const nav = [
  {label:"Home",icon:Home,desc:"Ringkasan aktivitasmu"},
  {label:"Music Player",icon:Music2,desc:"Playlist dan pemutar musik"},
  {label:"AI Tools",icon:Sparkles,desc:"Asisten dan alat produktivitas"},
  {label:"Voice Rooms",icon:Radio,desc:"Ruang obrolan suara global & privat"},
  {label:"Friends & Chat",icon:Users,desc:"Cari teman dan kirim pesan pribadi"},
  {label:"NEXORA Cloud",icon:Cloud,desc:"Penyimpanan file pribadi dan sinkronisasi perangkat"}
];
const STREAK_MILESTONES = [25,45,65,85,100,125,145,165,185,200];
function getStreakMilestone(streak:number) {
  const milestones = [...STREAK_MILESTONES];
  while (milestones[milestones.length-1] <= streak) {
    const last = milestones[milestones.length-1];
    // Repeat the same milestone rhythm every 100 days: 225, 245, ... 300, 325...
    milestones.push(last % 100 === 85 ? last + 15 : last % 100 === 0 ? last + 25 : last + 20);
  }
  const reached = milestones.filter(value => value <= streak);
  const next = milestones.find(value => value > streak) ?? milestones[milestones.length-1];
  const colors = ["red", "purple", "green", "blue"];
  const color = reached.length ? colors[(reached.length-1) % colors.length] : "orange";
  const nextSize = (Math.floor(Math.max(0, streak) / 10) + 1) * 10;
  return { next, color, nextSize, sizeLevel: Math.min(20, Math.floor(Math.max(0, streak) / 10)) };
}

export default function Dashboard({email,username,streak}:{email:string;username:string;streak:number}) {
  const [active,setActive] = useState("Home"); const [mobile,setMobile] = useState(false); const [liveStreak,setLiveStreak] = useState(streak); const [now,setNow] = useState("");
  const router = useRouter();
  useEffect(()=>{ createClient().rpc("record_daily_login").then(({data,error})=>{if(!error && data?.[0]) setLiveStreak(data[0].new_streak);}); },[]);
  useEffect(()=>{ const tick=()=>{const d=new Date();setNow(d.toLocaleTimeString("id-ID",{hour:"2-digit",minute:"2-digit",second:"2-digit",timeZone:"Asia/Jakarta"}));}; tick(); const t=setInterval(tick,1000); return ()=>clearInterval(t); },[]);
  async function logout(){await createClient().auth.signOut();router.refresh();}
  const current=nav.find(n=>n.label===active) ?? nav[0];
  return <main className="app-shell">
    <aside className={`sidebar ${mobile?"show":""}`}><div className="side-brand"><div className="brand-mark small">N</div><span>NEXORA</span><button className="mobile-close" onClick={()=>setMobile(false)}><X size={18}/></button></div>
      <p className="side-label">WORKSPACE</p><nav>{nav.map(item=><button key={item.label} onClick={()=>{setActive(item.label);setMobile(false);}} className={`nav-item ${active===item.label?"selected":""}`}><item.icon size={18}/><span>{item.label}</span></button>)}</nav>
      <div className="side-bottom"><button className="nav-item" onClick={()=>setActive("Settings")}><Settings size={18}/>Settings</button><div className="user-mini"><div className="avatar">{username.slice(0,1).toUpperCase()}</div><div className="user-copy"><b>{username}</b><small>{email}</small></div><button title="Logout" onClick={logout}><LogOut size={17}/></button></div></div>
    </aside>
    <section className="main-area"><header className="topbar"><button className="mobile-menu" onClick={()=>setMobile(true)}><Menu/></button><div><span className="eyebrow">SUNDAY, YOUR SPACE</span><h2>{active==="Home"?"Dashboard":active}</h2></div><div className="top-right"><span className="online-dot"/> Semua sistem siap <span className="clock"><Clock3 size={14}/>{now} WIB</span></div></header>
      {active==="Home"? <div className="content"><div className="welcome"><div><p className="eyebrow">WELCOME BACK</p><h1>Halo, {username} <span>✦</span></h1><p className="muted">Satu tempat untuk musik, AI, komunitas, dan aktivitas digitalmu.</p></div><div className="welcome-orb">N</div></div>
        <div className="stats-grid"><article className="stat-card streak" data-streak-color={getStreakMilestone(liveStreak).color} data-streak-size={getStreakMilestone(liveStreak).sizeLevel}>
          <div className="streak-topline"><div className="stat-icon streak-flame"><Flame size={20 + Math.min(28,Math.floor(liveStreak/10)*2)}/></div><span className="streak-rank">{liveStreak >= 200 ? "MYTHIC STREAK" : liveStreak >= 100 ? "ELITE STREAK" : liveStreak >= 25 ? "HOT STREAK" : "DAILY STREAK"}</span></div>
          <p>Login streak</p><strong>{liveStreak} <small>hari</small></strong>
          <span>{liveStreak > 0 ? `Api membesar di ${getStreakMilestone(liveStreak).nextSize} hari · warna baru di ${getStreakMilestone(liveStreak).next} hari` : "Login setiap hari untuk menyalakan streak!"}</span>
          <div className="streak-progress-track"><i style={{width:`${liveStreak === 0 ? 0 : ((liveStreak % 10) || 10) * 10}%`}}/></div>
         </article><article className="stat-card"><div className="stat-icon"><Clock3 size={20}/></div><p>Waktu lokal</p><strong>{now || "--:--:--"}</strong><span>Asia/Jakarta · WIB</span></article><article className="stat-card"><div className="stat-icon"><Sparkles size={20}/></div><p>Digital workspace</p><strong>5 <small>fitur</small></strong><span>Ruang untuk mulai berkreasi</span></article></div>
        <div className="section-heading"><div><p className="eyebrow">EXPLORE</p><h3>Mulai dari mana hari ini?</h3></div></div><div className="feature-grid">{nav.slice(1).map(item=><button className="feature-card" key={item.label} onClick={()=>setActive(item.label)}><div className="feature-icon"><item.icon size={21}/></div><h4>{item.label}</h4><p>{item.desc}</p><span className="feature-arrow"><ChevronRight size={18}/></span></button>)}</div>
      </div>:active!=="Music Player" && active!=="Friends & Chat" && active!=="Voice Rooms" && active!=="NEXORA Cloud"?<div className="content"><div className="placeholder"><div className="feature-icon large"><current.icon size={28}/></div><p className="eyebrow">NEXORA WORKSPACE</p><h1>{active}</h1><p>{current.desc}</p><span className="coming">Modul ini masuk tahap pengembangan berikutnya.</span></div></div>:null}
      {active==="Friends & Chat" && <FriendsChat/>}
      {active==="NEXORA Cloud" && <CloudStorage/>}
      {active==="Voice Rooms" && <VoiceRooms username={username}/>}
      <MusicPlayer visible={active==="Music Player"}/>
      {active!=="Music Player" && <footer>© 2026 NEXORA <span>Built for your everyday digital life.</span></footer>}
    </section>
  </main>;
}