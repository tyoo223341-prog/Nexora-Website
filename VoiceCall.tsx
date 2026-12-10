
"use client";
import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Mic, MicOff, PhoneOff, Volume2 } from "lucide-react";

type Props = {
  roomId: string;
  roomName: string;
  uid: string;
  username: string;
  onLeave: () => void;
};

type Signal = {
  from: string;
  to: string;
  kind: "offer" | "answer" | "ice";
  sdp?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
};

type Member = { id: string; name: string };

export default function VoiceCall({
  roomId,
  roomName,
  uid,
  username,
  onLeave,
}: Props) {
  const [muted, setMuted] = useState(false);
  const [members, setMembers] = useState<Member[]>([
    { id: uid, name: username },
  ]);
  const [speaking, setSpeaking] = useState<string[]>([]);
  const [status, setStatus] = useState("Menyiapkan koneksi voice...");

  const local = useRef<MediaStream | null>(null);
  const peers = useRef<Map<string, RTCPeerConnection>>(new Map());
  const audioEls = useRef<Map<string, HTMLAudioElement>>(new Map());
  const pendingIce = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const analyzers = useRef<Map<string, AnalyserNode>>(new Map());
  const audioContext = useRef<AudioContext | null>(null);
  const raf = useRef<number>(0);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    const db = createClient();

    const voiceCh = db.channel(`nexora-voice-${roomId}`, {
      config: {
        private: false,
        presence: { key: uid },
        broadcast: { self: false, ack: true },
      },
    });

    const send = async (payload: Signal) => {
      const result = await voiceCh.send({
        type: "broadcast",
        event: "signal",
        payload,
      });

      if (result !== "ok") {
        console.warn("Voice signal send status:", result);
      }
    };

    const addAnalyzer = (id: string, stream: MediaStream) => {
      try {
        const ctx =
          audioContext.current ||
          (audioContext.current = new AudioContext());

        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();

        analyser.fftSize = 512;
        source.connect(analyser);
        analyzers.current.set(id, analyser);
      } catch (e) {
        console.warn("Voice analyzer unavailable", e);
      }
    };

    const createPeer = (peerId: string) => {
      const old = peers.current.get(peerId);
      if (old) return old;

      const pc = new RTCPeerConnection({
        iceServers: [
          { urls: "stun:stun.l.google.com:19302" },
          { urls: "stun:stun1.l.google.com:19302" },
        ],
      });

      peers.current.set(peerId, pc);

      local.current?.getTracks().forEach((track) => {
        pc.addTrack(track, local.current!);
      });

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          void send({
            from: uid,
            to: peerId,
            kind: "ice",
            candidate: event.candidate.toJSON(),
          });
        }
      };

      pc.ontrack = (event) => {
        const stream = event.streams[0];
        let audio = audioEls.current.get(peerId);

        if (!audio) {
          audio = document.createElement("audio");
          audio.autoplay = true;
          audio.style.display = "none";
          document.body.appendChild(audio);
          audioEls.current.set(peerId, audio);
        }

        audio.srcObject = stream;
        void audio.play().catch(() => {
          setStatus("Klik layar sekali untuk mengaktifkan audio browser.");
        });

        addAnalyzer(peerId, stream);
      };

      pc.onconnectionstatechange = () => {
        if (!alive.current) return;

        if (pc.connectionState === "failed") {
          setStatus("Koneksi audio gagal. Jaringan mungkin membutuhkan TURN server.");
        } else if (pc.connectionState === "disconnected") {
          setStatus("Menghubungkan ulang audio...");
        } else if (pc.connectionState === "connected") {
          setStatus("Terhubung · voice aktif");
        }
      };

      return pc;
    };

    voiceCh.on("broadcast", { event: "signal" }, async ({ payload }: { payload: Signal }) => {
      if (!payload || payload.to !== uid || payload.from === uid) return;

      const pc = createPeer(payload.from);

      try {
        if (payload.kind === "offer" && payload.sdp) {
          await pc.setRemoteDescription(payload.sdp);

          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);

          await send({
            from: uid,
            to: payload.from,
            kind: "answer",
            sdp: answer.toJSON(),
          });
        } else if (payload.kind === "answer" && payload.sdp) {
          if (pc.signalingState === "have-local-offer") {
            await pc.setRemoteDescription(payload.sdp);
          }
        } else if (payload.kind === "ice" && payload.candidate) {
          if (pc.remoteDescription) {
            await pc.addIceCandidate(payload.candidate);
          } else {
            pendingIce.current.set(payload.from, [
              ...(pendingIce.current.get(payload.from) || []),
              payload.candidate,
            ]);
          }
        }

        if (payload.kind === "answer" || payload.kind === "offer") {
          const queued = pendingIce.current.get(payload.from) || [];

          for (const candidate of queued) {
            try {
              await pc.addIceCandidate(candidate);
            } catch {
              // Candidate tidak valid dilewati.
            }
          }

          pendingIce.current.delete(payload.from);
        }
      } catch (e) {
        console.error("Voice signaling error", e);
        setStatus("Negosiasi audio gagal. Coba keluar lalu masuk lagi.");
      }
    });

    voiceCh.on("presence", { event: "sync" }, async () => {
      const state = voiceCh.presenceState() as Record<string, any[]>;

      const others = Object.entries(state).flatMap(([, values]) =>
        values
          .filter((value) => value.user_id && value.user_id !== uid)
          .map((value) => ({
            id: String(value.user_id),
            name: String(value.username || "Pengguna"),
          }))
      );

      setMembers([{ id: uid, name: username }, ...others]);

      for (const peer of others) {
        if (uid.localeCompare(peer.id) < 0) {
          const pc = createPeer(peer.id);

          if (pc.signalingState === "stable" && !pc.localDescription) {
            try {
              const offer = await pc.createOffer();
              await pc.setLocalDescription(offer);

              await send({
                from: uid,
                to: peer.id,
                kind: "offer",
                sdp: offer.toJSON(),
              });
            } catch (e) {
              console.error("Voice offer error", e);
            }
          }
        }
      }
    });

    let channelReady = false;
    let micReady = false;
    let tracked = false;

    const ready = () => {
      if (!channelReady || !micReady || tracked) return;

      tracked = true;

      void voiceCh
        .track({
          user_id: uid,
          username,
          joined_at: new Date().toISOString(),
        })
        .then((result) => {
          if (result === "ok") {
            setStatus("Terhubung · mikrofon aktif");
          } else {
            tracked = false;
            console.error("Voice presence track result:", result);
            setStatus(`Gagal mendaftarkan peserta (${String(result)}).`);
          }
        })
        .catch((error) => {
          tracked = false;
          console.error("Voice presence track error", error);
          setStatus(
            `Gagal mendaftarkan peserta: ${
              error instanceof Error
                ? error.message
                : "periksa koneksi Supabase Realtime"
            }`
          );
        });
    };

    voiceCh.subscribe((state, err) => {
      if (state === "SUBSCRIBED") {
        channelReady = true;
        setStatus("Realtime tersambung · menyiapkan mikrofon...");
        ready();
      } else if (
        state === "CHANNEL_ERROR" ||
        state === "TIMED_OUT" ||
        state === "CLOSED"
      ) {
        channelReady = false;

        const detail =
          err?.message ||
          (err ? JSON.stringify(err) : "Tidak ada detail dari Supabase");

        console.warn("Voice Realtime channel status:", state, detail);
        setStatus(
          `Supabase Realtime gagal (${state}): ${detail}. Periksa Realtime di Supabase Dashboard dan koneksi project.`
        );
      }
    });

    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error(
            "Browser tidak menyediakan akses mikrofon. Buka NEXORA lewat HTTPS atau localhost, lalu izinkan mikrofon."
          );
        }

        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
          video: false,
        });

        if (!alive.current) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        local.current = stream;
        addAnalyzer(uid, stream);
        micReady = true;
        ready();

        for (const pc of peers.current.values()) {
          stream.getTracks().forEach((track) => {
            pc.addTrack(track, stream);
          });
        }

        if (audioContext.current?.state === "suspended") {
          await audioContext.current.resume();
        }

        setStatus("Mikrofon aktif · menghubungkan ke room...");
      } catch (e: any) {
        console.error("Microphone error", e);
        setStatus(e?.message || "Izin mikrofon ditolak.");
      }
    })();

    const detect = () => {
      if (!alive.current) return;

      const active: string[] = [];

      for (const [id, analyser] of analyzers.current) {
        const data = new Uint8Array(analyser.fftSize);
        analyser.getByteTimeDomainData(data);

        let sum = 0;

        for (const value of data) {
          const n = (value - 128) / 128;
          sum += n * n;
        }

        const rms = Math.sqrt(sum / data.length);

        if (rms > 0.035) active.push(id);
      }

      setSpeaking(active);
      raf.current = requestAnimationFrame(detect);
    };

    raf.current = requestAnimationFrame(detect);

    return () => {
      alive.current = false;
      cancelAnimationFrame(raf.current);

      local.current?.getTracks().forEach((track) => track.stop());
      local.current = null;

      peers.current.forEach((pc) => pc.close());
      peers.current.clear();

      audioEls.current.forEach((audio) => {
        audio.pause();
        audio.srcObject = null;
        audio.remove();
      });
      audioEls.current.clear();

      analyzers.current.clear();
      void audioContext.current?.close();
      audioContext.current = null;

      void db.removeChannel(voiceCh);
    };
  }, [roomId, uid, username]);

  function toggleMute() {
    const next = !muted;
    local.current?.getAudioTracks().forEach((track) => {
      track.enabled = !next;
    });
    setMuted(next);
  }

  return (
    <div className="nexora-voice-stage">
      <div className="nexora-stage-heading">
        <div>
          <span className="online-dot" />
          <div>
            <b>{roomName}</b>
            <small>{status}</small>
          </div>
        </div>
        <span>{members.length} peserta</span>
      </div>

      <div className="nexora-stage-members">
        {members.map((member) => (
          <article
            key={member.id}
            className={`nexora-stage-member ${
              speaking.includes(member.id) ? "is-speaking" : ""
            }`}
          >
            <div className="nexora-stage-avatar">
              {member.name.slice(0, 1).toUpperCase()}
            </div>
            <b>{member.name}</b>
            <small>
              {member.id === uid
                ? muted
                  ? "Mikrofon mati"
                  : "Kamu"
                : "Terhubung"}
            </small>
          </article>
        ))}
      </div>

      <div className="nexora-stage-controls">
        <span>
          <Volume2 size={16} />
          {status.startsWith("Terhubung") ? "Voice tersambung" : "Voice"}
        </span>

        <button
          onClick={toggleMute}
          title={muted ? "Aktifkan mikrofon" : "Matikan mikrofon"}
        >
          {muted ? <MicOff size={17} /> : <Mic size={17} />}
          {muted ? "Unmute" : "Mute"}
        </button>

        <button className="leave" onClick={onLeave}>
          <PhoneOff size={17} />
          Keluar
        </button>
      </div>
    </div>
  );
}
