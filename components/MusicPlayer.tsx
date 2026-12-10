"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Search, Plus, Music2, Play, Pause, SkipBack, SkipForward, Repeat, Repeat1,
  Shuffle, Trash2, Pencil, Image as ImageIcon, ListMusic, X, GripVertical, Square,
  Volume2, ExternalLink, AlertCircle, Disc3, MoreHorizontal
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Playlist = { id: string; title: string; cover_url: string | null; created_at: string };
type Track = { id: string; playlist_id: string; title: string; artist: string | null; source: string; source_url: string; position: number };
type SearchResult = { id: string; title: string; artist: string; url: string; image?: string; source: string };

function sourceFor(url: string) {
  if (/youtu\.be|youtube\.com/i.test(url)) return "youtube";
  if (/spotify\.com/i.test(url)) return "spotify";
  if (/soundcloud\.com/i.test(url)) return "soundcloud";
  return "audio";
}
function youtubeId(url: string) {
  try {
    const u = new URL(url);
    if (u.hostname.includes("youtu.be")) return u.pathname.slice(1);
    if (u.pathname.startsWith("/embed/")) return u.pathname.split("/")[2];
    return u.searchParams.get("v");
  } catch { return null; }
}
function embedUrl(track: Track) {
  if (track.source === "youtube") {
    const id = youtubeId(track.source_url);
    return id ? `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&enablejsapi=1&origin=${typeof window !== "undefined" ? window.location.origin : ""}` : "";
  }
  if (track.source === "spotify") {
    const match = track.source_url.match(/open\.spotify\.com\/(track|album|playlist)\/([A-Za-z0-9]+)/);
    return match ? `https://open.spotify.com/embed/${match[1]}/${match[2]}` : "";
  }
  if (track.source === "soundcloud") return `https://w.soundcloud.com/player/?url=${encodeURIComponent(track.source_url)}&auto_play=true&visual=true`;
  return "";
}

export default function MusicPlayer({ visible }: { visible: boolean }) {
  const supabase = useMemo(() => createClient(), []);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [current, setCurrent] = useState<Track | null>(null);
  const [playing, setPlaying] = useState(false);
  const [repeat, setRepeat] = useState<"off" | "all" | "one">("off");
  const [shuffle, setShuffle] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [notice, setNotice] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newArtist, setNewArtist] = useState("");
  const [newUrl, setNewUrl] = useState("");
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editCover, setEditCover] = useState("");
  const [volume, setVolume] = useState(80);
  const [dragId, setDragId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const audioRef = useRef<HTMLAudioElement>(null);
  const providerFrameRef = useRef<HTMLIFrameElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const loadPlaylists = useCallback(async () => {
    const { data, error } = await supabase.from("music_playlists").select("*").order("created_at", { ascending: true });
    if (error) { setNotice("Database musik belum disiapkan. Jalankan supabase/music-schema.sql di SQL Editor."); return; }
    const rows = (data ?? []) as Playlist[];
    setPlaylists(rows);
    setSelected((old) => old && rows.some(p => p.id === old) ? old : rows[0]?.id ?? null);
  }, [supabase]);

  const loadTracks = useCallback(async (playlistId: string) => {
    const { data, error } = await supabase.from("music_tracks").select("*").eq("playlist_id", playlistId).order("position", { ascending: true });
    if (error) { setNotice("Tidak bisa memuat lagu: " + error.message); return; }
    setTracks((data ?? []) as Track[]);
  }, [supabase]);

  useEffect(() => { loadPlaylists(); }, [loadPlaylists]);
  useEffect(() => { if (selected) loadTracks(selected); else setTracks([]); }, [selected, loadTracks]);
  useEffect(() => { if (audioRef.current) audioRef.current.volume = volume / 100; }, [volume]);
  useEffect(() => {
    const audio = audioRef.current;
    if (audio) {
      if (playing) audio.play().catch(() => setNotice("Browser menolak autoplay. Tekan play lagi atau periksa izin audio browser."));
      else audio.pause();
    }
    // YouTube's official iframe player accepts these documented postMessage commands.
    if (current?.source === "youtube") {
      providerFrameRef.current?.contentWindow?.postMessage(JSON.stringify({
        event: "command", func: playing ? "playVideo" : "pauseVideo", args: []
      }), "https://www.youtube-nocookie.com");
    }
  }, [playing, current?.id, current?.source]);

  const activeIndex = current ? tracks.findIndex(t => t.id === current.id) : -1;
  const selectTrack = (track: Track) => { setCurrent(track); setPlaying(true); };
  const next = () => {
    if (!tracks.length) return;
    if (shuffle) {
      const choices = tracks.filter(t => t.id !== current?.id);
      selectTrack(choices[Math.floor(Math.random() * choices.length)] ?? tracks[0]);
      return;
    }
    const nextIndex = activeIndex + 1;
    if (nextIndex < tracks.length) selectTrack(tracks[nextIndex]);
    else if (repeat === "all") selectTrack(tracks[0]);
    else setPlaying(false);
  };
  const previous = () => {
    if (!tracks.length) return;
    if (activeIndex > 0) selectTrack(tracks[activeIndex - 1]);
    else if (repeat === "all") selectTrack(tracks[tracks.length - 1]);
  };
  const stop = () => {
    setPlaying(false);
    if (audioRef.current) audioRef.current.currentTime = 0;
    if (current?.source === "youtube") {
      providerFrameRef.current?.contentWindow?.postMessage(JSON.stringify({ event: "command", func: "stopVideo", args: [] }), "https://www.youtube-nocookie.com");
    } else if (current && current.source !== "audio") {
      // Spotify/SoundCloud embeds do not expose a common transport API here;
      // unmounting their iframe is the reliable stop operation.
      setCurrent(null);
    }
  };

  async function createPlaylist() {
    const title = window.prompt("Nama playlist baru?");
    if (!title?.trim()) return;
    setBusy(true);
    const { data, error } = await supabase.from("music_playlists").insert({ title: title.trim() }).select().single();
    if (error) setNotice("Gagal membuat playlist: " + error.message);
    else { await loadPlaylists(); setSelected(data.id); setNotice("Playlist berhasil dibuat."); }
    setBusy(false);
  }
  async function deletePlaylist() {
    if (!selected || !window.confirm("Hapus playlist ini beserta daftar lagunya?")) return;
    const { error } = await supabase.from("music_playlists").delete().eq("id", selected);
    if (error) setNotice(error.message); else { if (current?.playlist_id === selected) { setCurrent(null); setPlaying(false); } await loadPlaylists(); setNotice("Playlist dihapus."); }
  }
  async function savePlaylistDetails(e: React.FormEvent) {
    e.preventDefault(); if (!selected) return;
    const { error } = await supabase.from("music_playlists").update({ title: editTitle.trim(), cover_url: editCover.trim() || null }).eq("id", selected);
    if (error) setNotice(error.message); else { setEditing(false); await loadPlaylists(); setNotice("Playlist diperbarui."); }
  }
  async function addTrack(e: React.FormEvent) {
    e.preventDefault(); if (!selected) { setNotice("Buat atau pilih playlist terlebih dahulu."); return; }
    if (!/^https?:\/\//i.test(newUrl.trim())) { setNotice("Masukkan URL HTTPS/HTTP yang valid."); return; }
    const source = sourceFor(newUrl);
    const { error } = await supabase.from("music_tracks").insert({
      playlist_id: selected, title: newTitle.trim(), artist: newArtist.trim() || "Unknown artist",
      source, source_url: newUrl.trim(), position: tracks.length
    });
    if (error) setNotice("Gagal menambah lagu: " + error.message);
    else { setNewTitle(""); setNewArtist(""); setNewUrl(""); setShowAdd(false); await loadTracks(selected); setNotice("Lagu ditambahkan."); }
  }
  async function removeTrack(id: string) {
    const { error } = await supabase.from("music_tracks").delete().eq("id", id);
    if (error) setNotice(error.message); else { if (current?.id === id) { setCurrent(null); setPlaying(false); } if (selected) await loadTracks(selected); }
  }
  async function reorder(fromId: string, toId: string) {
    if (!selected || fromId === toId) return;
    const ordered = [...tracks];
    const from = ordered.findIndex(t => t.id === fromId), to = ordered.findIndex(t => t.id === toId);
    if (from < 0 || to < 0) return;
    const [moved] = ordered.splice(from, 1); ordered.splice(to, 0, moved);
    setTracks(ordered);
    const updates = ordered.map((t, i) => supabase.from("music_tracks").update({ position: i }).eq("id", t.id));
    const settled = await Promise.all(updates);
    if (settled.some(r => r.error)) { setNotice("Urutan gagal disimpan. Coba lagi."); await loadTracks(selected); }
  }
  async function searchMusic(e: React.FormEvent) {
    e.preventDefault();
    if (!query.trim()) return;
    setSearching(true); setNotice(""); setResults([]);
    try {
      // iTunes Search API is public and does not require an API key. Results provide
      // licensed 30-second previews; full-track playback remains with the provider.
      const res = await fetch(`/api/music-search?q=${encodeURIComponent(query.trim())}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error ?? "Pencarian musik gagal.");
      const found: SearchResult[] = (json.results ?? []).map((item: any) => ({
        id: String(item.trackId), title: item.trackName, artist: item.artistName,
        url: item.previewUrl, image: item.artworkUrl100, source: "audio"
      })).filter((item: SearchResult) => item.url);
      setResults(found);
      if (!found.length) setNotice("Tidak ada hasil atau preview resmi untuk kata kunci tersebut. Coba judul/artis lain.");
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Pencarian musik gagal.");
    } finally { setSearching(false); }
  }
  async function addSearchResult(result: SearchResult) {
    if (!selected) { setNotice("Buat atau pilih playlist dulu."); return; }
    const { error } = await supabase.from("music_tracks").insert({ playlist_id: selected, title: result.title, artist: result.artist, source: result.source, source_url: result.url, position: tracks.length });
    if (error) setNotice(error.message); else { await loadTracks(selected); setNotice("Preview lagu ditambahkan ke playlist. Preview resmi biasanya berdurasi sekitar 30 detik."); }
  }
  async function uploadCover(file?: File) {
    if (!file || !selected) return;
    if (!file.type.startsWith("image/")) { setNotice("Pilih file gambar."); return; }
    const ext = file.name.split(".").pop() || "jpg";
    const path = `${selected}/${Date.now()}.${ext}`;
    const { error: uploadError } = await supabase.storage.from("playlist-covers").upload(path, file, { upsert: true });
    if (uploadError) { setNotice("Upload cover gagal. Pastikan bucket playlist-covers sudah dibuat dan policy storage aktif. " + uploadError.message); return; }
    const { data } = supabase.storage.from("playlist-covers").getPublicUrl(path);
    setEditCover(data.publicUrl);
    setNotice("Cover terunggah. Klik Simpan perubahan.");
  }

  const selectedPlaylist = playlists.find(p => p.id === selected);
  const currentEmbed = current ? embedUrl(current) : "";
  const isAudio = current?.source === "audio";
  const coverStyle = selectedPlaylist?.cover_url ? { backgroundImage: `linear-gradient(0deg,#090d18dd,#090d1833),url("${selectedPlaylist.cover_url}")`, backgroundSize: "cover", backgroundPosition: "center" } : undefined;

  return <div className={`music-root ${visible ? "music-visible" : "music-hidden"}`}>
    {visible && <div className="music-content">
      <div className="music-heading"><div><p className="eyebrow">YOUR SOUNDSPACE</p><h1>Music <span>Library</span></h1><p className="muted">Simpan dan atur musik dari sumber yang kamu gunakan.</p></div><button className="music-primary" onClick={createPlaylist} disabled={busy}><Plus size={17}/> Playlist baru</button></div>
      {notice && <div className="music-notice"><AlertCircle size={16}/><span>{notice}</span><button onClick={()=>setNotice("")}><X size={15}/></button></div>}
      <div className="music-layout">
        <aside className="playlist-panel">
          <div className="music-panel-title"><span>PLAYLIST KAMU</span><button title="Tambah playlist" onClick={createPlaylist}><Plus size={17}/></button></div>
          {playlists.length === 0 && <p className="music-empty-small">Belum ada playlist. Buat playlist pertamamu.</p>}
          {playlists.map(p=><button key={p.id} className={`playlist-row ${selected===p.id?"chosen":""}`} onClick={()=>setSelected(p.id)}>
            <span className="playlist-thumb">{p.cover_url ? <img src={p.cover_url} alt=""/> : <Music2 size={19}/>}</span><span className="playlist-row-copy"><b>{p.title}</b><small>{p.id===selected?tracks.length:""} lagu</small></span>
          </button>)}
        </aside>
        <section className="music-main-panel">
          {selectedPlaylist ? <>
            <div className="playlist-hero" style={coverStyle}>
              <div className="playlist-cover-big">{selectedPlaylist.cover_url ? <img src={selectedPlaylist.cover_url} alt=""/> : <Disc3 size={45}/>}</div>
              <div className="playlist-hero-copy"><p className="eyebrow">PLAYLIST</p><h2>{selectedPlaylist.title}</h2><p>{tracks.length} tracks · Personal collection</p>
                <div className="playlist-actions"><button className="music-primary" onClick={()=>tracks[0]&&selectTrack(tracks[0])} disabled={!tracks.length}><Play size={15} fill="currentColor"/> Putar</button><button className="music-icon-btn" title="Edit playlist" onClick={()=>{setEditTitle(selectedPlaylist.title);setEditCover(selectedPlaylist.cover_url??"");setEditing(true);}}><Pencil size={16}/></button><button className="music-icon-btn danger" title="Hapus playlist" onClick={deletePlaylist}><Trash2 size={16}/></button></div>
              </div>
            </div>
            {editing && <form className="music-edit-form" onSubmit={savePlaylistDetails}>
              <label>Nama playlist<input value={editTitle} onChange={e=>setEditTitle(e.target.value)} required maxLength={60}/></label>
              <label>URL cover/banner<input value={editCover} onChange={e=>setEditCover(e.target.value)} placeholder="https://..."/></label>
              <div className="edit-actions"><input ref={fileRef} type="file" accept="image/*" hidden onChange={e=>uploadCover(e.target.files?.[0])}/><button type="button" className="music-secondary" onClick={()=>fileRef.current?.click()}><ImageIcon size={15}/> Upload cover</button><button className="music-primary">Simpan perubahan</button><button type="button" className="music-secondary" onClick={()=>setEditing(false)}>Batal</button></div>
            </form>}
            <div className="music-search-block">
              <form className="music-search" onSubmit={searchMusic}><Search size={18}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Cari judul lagu atau nama artis..." required/><button disabled={searching}>{searching?"Mencari…":"Cari"}</button></form>
              <button className="music-secondary add-track-btn" onClick={()=>setShowAdd(v=>!v)}><Plus size={15}/> Tambah dari URL</button>
            </div>
            {showAdd && <form className="music-add-form" onSubmit={addTrack}>
              <label>Judul lagu<input value={newTitle} onChange={e=>setNewTitle(e.target.value)} placeholder="Judul lagu" required/></label>
              <label>Artis / channel<input value={newArtist} onChange={e=>setNewArtist(e.target.value)} placeholder="Nama artis"/></label>
              <label>URL sumber<input type="url" value={newUrl} onChange={e=>setNewUrl(e.target.value)} placeholder="YouTube, Spotify, SoundCloud, atau direct audio URL" required/></label>
              <button className="music-primary"><Plus size={15}/> Tambahkan lagu</button>
            </form>}
            {results.length>0 && <div className="search-results"><div className="music-panel-title"><span>HASIL PENCARIAN LAGU · PREVIEW RESMI</span><button onClick={()=>setResults([])}><X size={15}/></button></div>{results.map(r=><div className="search-result" key={r.id}>{r.image&&<img src={r.image} alt=""/>}<div><b>{r.title}</b><small>{r.artist} · Preview 30 detik</small></div><button className="music-icon-btn" title="Tambah preview ke playlist" onClick={()=>addSearchResult(r)}><Plus size={17}/></button></div>)}</div>}
            <div className="track-heading"><div><p className="eyebrow">YOUR TRACKS</p><h3>Daftar lagu</h3></div><span>Tarik ☰ untuk mengatur urutan</span></div>
            <div className="track-list">
              <div className="track-list-head"><span>#</span><span>JUDUL</span><span>SUMBER</span><span></span></div>
              {tracks.map((t,i)=><div className={`track-row ${current?.id===t.id?"track-active":""}`} key={t.id} draggable onDragStart={()=>setDragId(t.id)} onDragOver={e=>e.preventDefault()} onDrop={()=>{if(dragId)reorder(dragId,t.id);setDragId(null);}} onDragEnd={()=>setDragId(null)}>
                <span className="track-number"><GripVertical size={14}/>{i+1}</span><button className="track-title" onClick={()=>selectTrack(t)}><b>{t.title}</b><small>{t.artist||"Unknown artist"}</small></button><span className="source-tag">{t.source}</span><button className="music-icon-btn danger" title="Hapus lagu" onClick={()=>removeTrack(t.id)}><Trash2 size={15}/></button>
              </div>)}
              {!tracks.length&&<div className="music-empty">Playlist ini masih kosong. Cari lagu atau tambahkan URL untuk memulai.</div>}
            </div>
          </> : <div className="music-empty create-first"><ListMusic size={38}/><h2>Mulai koleksi musikmu</h2><p>Buat playlist pertama untuk menyimpan lagu favorit.</p><button className="music-primary" onClick={createPlaylist}><Plus size={16}/> Buat playlist</button></div>}
        </section>
      </div>
    </div>}
    {current && <div className={`music-player-bar ${visible?"":"mini-only"}`}>
      <div className="now-playing"><div className="now-cover"><Music2 size={18}/></div><div><b>{current.title}</b><small>{current.artist} · {current.source}</small></div></div>
      <div className="player-center"><div className="player-buttons"><button title="Shuffle" className={shuffle?"control-on":""} onClick={()=>setShuffle(v=>!v)}><Shuffle size={16}/></button><button title="Sebelumnya" onClick={previous}><SkipBack size={19} fill="currentColor"/></button><button className="play-main" title={playing?"Pause":"Play"} disabled={!isAudio && current?.source!=="youtube"} onClick={()=>setPlaying(v=>!v)}>{playing?<Pause size={18} fill="currentColor"/>:<Play size={18} fill="currentColor"/>}</button><button title="Stop" onClick={stop}><Square size={14} fill="currentColor"/></button><button title="Berikutnya" onClick={next}><SkipForward size={19} fill="currentColor"/></button><button title="Repeat" className={repeat!=="off"?"control-on":""} onClick={()=>{setRepeat(v=>v==="off"?"all":v==="all"?"one":"off");if(current && current.source!=="audio")setNotice("Repeat otomatis NEXORA bekerja pada preview/audio langsung. Untuk Spotify dan SoundCloud, gunakan kontrol repeat dari player layanan tersebut.");}}>{repeat==="one"?<Repeat1 size={16}/>:<Repeat size={16}/>}</button></div><div className="player-progress"><span>{isAudio ? "Audio dapat dikontrol NEXORA" : current.source === "youtube" ? "Kontrol Play/Pause tersedia" : "Kontrol tambahan di player sumber"}</span><span>{repeat==="off"?"Repeat off":repeat==="all"?"Repeat playlist":"Repeat track"}</span></div></div>
      <div className="player-volume">{isAudio ? <><Volume2 size={16}/><input type="range" min="0" max="100" value={volume} onChange={e=>setVolume(Number(e.target.value))}/></> : <span className="provider-volume-note">Volume di player sumber</span>}<button title="Tutup pemutar" onClick={()=>{setCurrent(null);setPlaying(false);}}><X size={16}/></button></div>
      {isAudio && <audio ref={audioRef} src={current.source_url} autoPlay={playing} loop={repeat==="one"} onEnded={next} onPlay={()=>setPlaying(true)} onPause={()=>setPlaying(false)} />}
    </div>}
    {current && !isAudio && currentEmbed && <div className={`provider-stage ${visible?"":"provider-stage-hidden"}`}><iframe ref={providerFrameRef} src={currentEmbed} allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" title={`Player ${current.source}`} /></div>}
    {current && !isAudio && !currentEmbed && <div className="provider-warning-float">URL sumber tidak valid untuk embed. <a href={current.source_url} target="_blank" rel="noreferrer">Buka sumber <ExternalLink size={12}/></a></div>}
  </div>;
}
