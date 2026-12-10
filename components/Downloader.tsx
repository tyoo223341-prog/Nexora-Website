"use client";

import { useMemo, useState } from "react";
import { ArrowDownToLine, ArrowUpRight, CheckCircle2, Clock3, ExternalLink, FileVideo2, Instagram, Link2, Play, Search, ShieldCheck, Sparkles, Trash2, Youtube } from "lucide-react";

type Platform = "TikTok" | "Facebook" | "Instagram" | "YouTube";
type Analysis = { platform: Platform; url: string; embedUrl?: string; title: string; note: string; checkedAt: string };

const platforms: { id: Platform; label: string; hint: string; color: string }[] = [
  { id: "TikTok", label: "TikTok", hint: "Video publik", color: "#f3f4f6" },
  { id: "Facebook", label: "Facebook", hint: "Video publik", color: "#75a7ff" },
  { id: "Instagram", label: "Instagram", hint: "Reels & post", color: "#e7a0d4" },
  { id: "YouTube", label: "YouTube", hint: "Video & Shorts", color: "#ff7777" },
];

function identify(url: string): { platform: Platform; embedUrl?: string } | null {
  let parsed: URL;
  try { parsed = new URL(url); } catch { return null; }
  const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
  if (host === "tiktok.com" || host.endsWith(".tiktok.com")) {
    const id = parsed.pathname.match(/\/video\/(\d+)/)?.[1];
    return { platform: "TikTok", embedUrl: id ? `https://www.tiktok.com/embed/v2/${id}` : undefined };
  }
  if (["facebook.com", "fb.watch", "m.facebook.com", "web.facebook.com"].includes(host) || host.endsWith(".facebook.com")) {
    return { platform: "Facebook", embedUrl: `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(url)}&show_text=false` };
  }
  if (host === "instagram.com" || host.endsWith(".instagram.com")) {
    const match = parsed.pathname.match(/^\/(?:reel|reels|p|tv)\/([\w-]+)/);
    return { platform: "Instagram", embedUrl: match ? `https://www.instagram.com/${parsed.pathname.split("/").filter(Boolean)[0]}/${match[1]}/embed` : undefined };
  }
  if (["youtube.com", "m.youtube.com", "youtu.be", "youtube-nocookie.com"].includes(host) || host.endsWith(".youtube.com")) {
    const id = host === "youtu.be" ? parsed.pathname.split("/").filter(Boolean)[0] : parsed.searchParams.get("v") || parsed.pathname.match(/\/(?:shorts|embed|live)\/([^/?]+)/)?.[1];
    return { platform: "YouTube", embedUrl: id ? `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}` : undefined };
  }
  return null;
}

function PlatformIcon({ platform, size = 18 }: { platform: Platform; size?: number }) {
  if (platform === "YouTube") return <Youtube size={size} />;
  if (platform === "Instagram") return <Instagram size={size} />;
  if (platform === "Facebook") return <span className="downloader-fb-icon" style={{ width: size, height: size, fontSize: size - 2 }}>f</span>;
  return <span className="downloader-tt-icon" style={{ width: size, height: size, fontSize: size - 3 }}>♪</span>;
}

function officialNote(platform: Platform) {
  if (platform === "TikTok") return "Jika kreator mengizinkan, buka video di TikTok lalu gunakan Bagikan → Simpan video. Opsi ini mungkin tidak tersedia untuk semua video.";
  if (platform === "Instagram") return "Untuk Reels yang mengizinkan unduhan, buka di aplikasi Instagram lalu gunakan menu Bagikan/Unduh. Ketersediaannya bergantung pada pengaturan kreator dan wilayah.";
  if (platform === "Facebook") return "Gunakan opsi unduh yang disediakan Facebook untuk video milikmu atau konten yang memang diberi izin oleh pemiliknya.";
  return "YouTube menyediakan unduhan offline melalui YouTube Premium di aplikasi untuk video yang memenuhi syarat. File video tidak dapat diekspor melalui fitur tersebut.";
}

export default function Downloader() {
  const [platform, setPlatform] = useState<Platform>("TikTok");
  const [url, setUrl] = useState("");
  const [result, setResult] = useState<Analysis | null>(null);
  const [error, setError] = useState("");
  const [history, setHistory] = useState<Analysis[]>([]);
  const [showHelp, setShowHelp] = useState(false);
  const selected = useMemo(() => platforms.find(p => p.id === platform)!, [platform]);

  function analyze() {
    setError(""); setResult(null);
    const trimmed = url.trim();
    if (!trimmed) { setError("Tempel tautan video terlebih dahulu."); return; }
    const found = identify(trimmed);
    if (!found) { setError("Link belum dikenali. Pastikan tautan berasal dari TikTok, Facebook, Instagram, atau YouTube."); return; }
    if (found.platform !== platform) { setError(`Link ini terdeteksi sebagai ${found.platform}. Pilih tab ${found.platform} untuk melanjutkan.`); return; }
    const item: Analysis = { platform, url: trimmed, embedUrl: found.embedUrl, title: `${platform} video`, note: officialNote(platform), checkedAt: new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }) };
    setResult(item);
    setHistory(prev => [item, ...prev.filter(h => h.url !== trimmed)].slice(0, 5));
  }

  function openOriginal(target: string) { window.open(target, "_blank", "noopener,noreferrer"); }

  return <div className="content downloader-page">
    <div className="downloader-hero">
      <div className="downloader-hero-copy"><p className="eyebrow">NEXORA MEDIA TOOLS</p><h1>Downloader <span>Center</span></h1><p>Kelola tautan video dari platform favoritmu dalam satu tempat.</p><div className="downloader-trust"><ShieldCheck size={14}/> Tautan publik · Tetap hormati hak cipta dan izin kreator</div></div>
      <div className="downloader-hero-art"><div className="downloader-art-ring ring-one"/><div className="downloader-art-ring ring-two"/><div className="downloader-art-core"><ArrowDownToLine size={38}/></div><Sparkles className="downloader-sparkle" size={19}/></div>
    </div>

    <div className="downloader-layout">
      <section className="downloader-main-card">
        <div className="downloader-section-head"><div><p className="eyebrow">PILIH PLATFORM</p><h2>Mulai dari tautan</h2></div><span className="downloader-live"><i/> READY</span></div>
        <div className="downloader-platforms">
          {platforms.map(item => <button key={item.id} className={`downloader-platform ${platform === item.id ? "active" : ""}`} onClick={() => { setPlatform(item.id); setResult(null); setError(""); }}>
            <span className={`downloader-platform-icon ${item.id.toLowerCase()}`}><PlatformIcon platform={item.id} size={21}/></span><span className="downloader-platform-copy"><b>{item.label}</b><small>{item.hint}</small></span>{platform === item.id && <CheckCircle2 size={17} className="downloader-selected-check"/>}
          </button>)}
        </div>
        <div className="downloader-input-area"><label htmlFor="downloader-url">LINK VIDEO</label><div className="downloader-input-wrap"><Link2 size={17}/><input id="downloader-url" value={url} onChange={e => { setUrl(e.target.value); setError(""); }} onKeyDown={e => { if (e.key === "Enter") analyze(); }} placeholder={`Tempel link ${platform} di sini...`} /><button onClick={() => { setUrl(""); setResult(null); setError(""); }} title="Hapus tautan">×</button></div><div className="downloader-input-foot"><span>Contoh: tautan video atau Reels publik</span><button onClick={() => setShowHelp(v => !v)}>Cara menggunakan</button></div>{error && <p className="downloader-error">{error}</p>}<button className="primary downloader-analyze" onClick={analyze}><Search size={17}/> Analyze URL</button></div>

        {result && <div className="downloader-result"><div className="downloader-result-heading"><div><span className="downloader-result-check"><CheckCircle2 size={16}/></span><div><b>Link berhasil dikenali</b><small>{result.platform} · diperiksa pukul {result.checkedAt}</small></div></div><button onClick={() => openOriginal(result.url)}><ExternalLink size={14}/> Buka link</button></div>
          <div className="downloader-preview">{result.embedUrl ? <iframe src={result.embedUrl} title={`${result.platform} video preview`} loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" /> : <div className="downloader-preview-fallback"><Play size={30}/><b>Preview tidak tersedia untuk tautan ini</b><span>Buka tautan asli untuk melihat kontennya.</span><button onClick={() => openOriginal(result.url)}>Buka video <ArrowUpRight size={14}/></button></div>}</div>
          <div className="downloader-permission"><ShieldCheck size={18}/><div><b>Opsi simpan resmi</b><p>{result.note}</p></div></div>
          <button className="downloader-open-platform" onClick={() => openOriginal(result.url)}><ExternalLink size={16}/> Buka di {result.platform}</button>
        </div>}
        {showHelp && <div className="downloader-help"><b>Cara menggunakan</b><ol><li>Pilih tab platform sesuai tautan.</li><li>Tempel URL video publik, lalu tekan Analyze URL.</li><li>Jika preview tersedia, video akan ditampilkan di sini.</li><li>Gunakan opsi simpan resmi dari platform dan pastikan kamu memiliki izin.</li></ol></div>}
      </section>

      <aside className="downloader-side-card"><div className="downloader-side-title"><div className="downloader-side-icon"><FileVideo2 size={19}/></div><div><b>Riwayat analisis</b><small>Terakhir diperiksa di sesi ini</small></div></div>
        {history.length ? <div className="downloader-history">{history.map((item, index) => <button key={`${item.url}-${index}`} className="downloader-history-item" onClick={() => { setPlatform(item.platform); setUrl(item.url); setResult(item); setError(""); }}><span className={`downloader-history-icon ${item.platform.toLowerCase()}`}><PlatformIcon platform={item.platform} size={15}/></span><span><b>{item.platform}</b><small>{item.url.replace(/^https?:\/\//, "").slice(0, 34)}</small></span><ArrowUpRight size={14}/></button>)}<button className="downloader-clear-history" onClick={() => setHistory([])}><Trash2 size={13}/> Hapus riwayat</button></div> : <div className="downloader-history-empty"><Clock3 size={24}/><b>Belum ada riwayat</b><span>Tautan yang kamu analisis akan muncul di sini selama sesi ini.</span></div>}
        <div className="downloader-side-tip"><Sparkles size={15}/><span>Tips: gunakan tautan langsung dari tombol Bagikan pada aplikasi platform.</span></div>
      </aside>
    </div>
    <div className="downloader-footnote"><ShieldCheck size={14}/> NEXORA tidak melewati akun privat, paywall, DRM, atau pembatasan unduhan. Unduh hanya konten yang kamu miliki atau diizinkan pemiliknya.</div>
  </div>;
}
