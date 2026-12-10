"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, MicOff, PhoneOff, Volume2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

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

type Member = {
  id: string;
  name: string;
};

type PresenceMember = {
  user_id?: string;
  username?: string;
};

function serializeDescription(
  description: RTCSessionDescriptionInit
): RTCSessionDescriptionInit {
  // RTCSessionDescriptionInit is already a plain serializable object.
  // Do not call toJSON() on createOffer()/createAnswer() results.
  return {
    type: description.type,
    sdp: description.sdp,
  };
}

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

  useEffect(() => {
    let disposed = false;
    let channelReady = false;
    let micReady = false;
    let tracked = false;
    const makingOffer = new Set<string>();

    const db = createClient();
    const voiceCh = db.channel(`nexora-voice-${roomId}`, {
      config: {
        private: false,
        presence: { key: uid },
        broadcast: { self: false, ack: true },
      },
    });

    const send = async (payload: Signal) => {
      if (disposed) return;

      try {
        const result = await voiceCh.send({
          type: "broadcast",
          event: "signal",
          payload,
        });

        if (result !== "ok") {
          console.warn("Voice signal send status:", result);
        }
      } catch (error) {
        console.error("Voice signal send error:", error);
      }
    };

    const addAnalyzer = (id: string, stream: MediaStream) => {
      try {
        const context =
          audioContext.current || (audioContext.current = new AudioContext());

        const source = context.createMediaStreamSource(stream);
        const analyser = context.createAnalyser();

        analyser.fftSize = 512;
        source.connect(analyser);
        analyzers.current.set(id, analyser);
      } catch (error) {
        console.warn("Voice analyzer unavailable:", error);
      }
    };

    const createPeer = (peerId: string) => {
      const existing = peers.current.get(peerId);
      if (existing) return existing;

      const pc = new RTCPeerConnection({
        iceServers: [
          { urls: "stun:stun.l.google.com:19302" },
          { urls: "stun:stun1.l.google.com:19302" },
        ],
      });

      peers.current.set(peerId, pc);

      // If the microphone is already ready, attach its tracks immediately.
      const localStream = local.current;
      if (localStream) {
        localStream.getTracks().forEach((track) => {
          pc.addTrack(track, localStream);
        });
      }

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
        if (disposed) return;

        const stream =
          event.streams[0] || new MediaStream([event.track]);

        let audio = audioEls.current.get(peerId);

        if (!audio) {
          audio = document.createElement("audio");
          audio.autoplay = true;
          audio.setAttribute("playsinline", "true");
          audio.style.display = "none";
          document.body.appendChild(audio);
          audioEls.current.set(peerId, audio);
        }

        audio.srcObject = stream;
        void audio.play().catch(() => {
          if (!disposed) {
            setStatus(
              "Audio otomatis diblokir browser. Klik tombol mikrofon sekali untuk mengaktifkan audio."
            );
          }
        });

        addAnalyzer(peerId, stream);
      };

      pc.onconnectionstatechange = () => {
        if (disposed) return;

        if (pc.connectionState === "failed") {
          setStatus(
            "Koneksi audio gagal. Jaringan mungkin membutuhkan TURN server."
          );
        } else if (pc.connectionState === "disconnected") {
          setStatus("Menghubungkan ulang audio...");
        } else if (pc.connectionState === "connected") {
          setStatus("Terhubung · voice aktif");
        }
      };

      return pc;
    };

    const flushPendingIce = async (peerId: string, pc: RTCPeerConnection) => {
      const queued = pendingIce.current.get(peerId) || [];

      for (const candidate of queued) {
        try {
          await pc.addIceCandidate(candidate);
        } catch (error) {
          console.warn("ICE candidate dilewati:", error);
        }
      }

      pendingIce.current.delete(peerId);
    };

    const registerPresence = () => {
      if (!channelReady || tracked || disposed) return;

      tracked = true;

      void voiceCh
        .track({
          user_id: uid,
          username,
          joined_at: new Date().toISOString(),
        })
        .then((result) => {
          if (disposed) return;

          if (result === "ok") {
            setStatus(
              micReady
                ? "Terhubung · mikrofon aktif"
                : "Room tersambung · menunggu mikrofon"
            );
          } else {
            tracked = false;
            console.error("Voice presence track result:", result);
            setStatus(`Gagal mendaftarkan peserta (${String(result)}).`);
          }
        })
        .catch((error) => {
          if (disposed) return;

          tracked = false;
          console.error("Voice presence track error:", error);
          setStatus(
            `Gagal mendaftarkan peserta: ${
              error instanceof Error
                ? error.message
                : "periksa koneksi Supabase Realtime"
            }`
          );
        });
    };

    voiceCh.on(
      "broadcast",
      { event: "signal" },
      async ({ payload }: { payload: Signal }) => {
        if (
          disposed ||
          !payload ||
          payload.to !== uid ||
          payload.from === uid
        ) {
          return;
        }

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
              sdp: serializeDescription(answer),
            });

            await flushPendingIce(payload.from, pc);
          } else if (payload.kind === "answer" && payload.sdp) {
            if (pc.signalingState === "have-local-offer") {
              await pc.setRemoteDescription(payload.sdp);
              await flushPendingIce(payload.from, pc);
            }
          } else if (payload.kind === "ice" && payload.candidate) {
            if (pc.remoteDescription) {
              await pc.addIceCandidate(payload.candidate);
            } else {
              const current = pendingIce.current.get(payload.from) || [];
              pendingIce.current.set(payload.from, [
                ...current,
                payload.candidate,
              ]);
            }
          }
        } catch (error) {
          console.error("Voice signaling error:", error);

          if (!disposed) {
            setStatus(
              "Negosiasi audio gagal. Coba keluar lalu masuk lagi."
            );
          }
        }
      }
    );

    voiceCh.on("presence", { event: "sync" }, async () => {
      if (disposed) return;

      const state = voiceCh.presenceState() as Record<
        string,
        PresenceMember[]
      >;

      // Deduplicate users in case one account has multiple presence entries.
      const uniqueMembers = new Map<string, Member>();
      uniqueMembers.set(uid, { id: uid, name: username });

      for (const values of Object.values(state)) {
        for (const value of values) {
          if (!value.user_id || value.user_id === uid) continue;

          const id = String(value.user_id);
          uniqueMembers.set(id, {
            id,
            name: String(value.username || "Pengguna"),
          });
        }
      }

      const others = [...uniqueMembers.values()].filter(
        (member) => member.id !== uid
      );

      setMembers([...uniqueMembers.values()]);

      // Only the lexicographically smaller user starts the offer.
      // This prevents both clients from creating offers simultaneously.
      for (const peer of others) {
        if (disposed || uid.localeCompare(peer.id) >= 0) continue;

        const pc = createPeer(peer.id);

        if (
          pc.signalingState === "stable" &&
          !pc.localDescription &&
          !makingOffer.has(peer.id)
        ) {
          makingOffer.add(peer.id);

          try {
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);

            await send({
              from: uid,
              to: peer.id,
              kind: "offer",
              sdp: serializeDescription(offer),
            });
          } catch (error) {
            console.error("Voice offer error:", error);
          } finally {
            makingOffer.delete(peer.id);
          }
        }
      }
    });

    voiceCh.subscribe((state, error) => {
      if (disposed) return;

      if (state === "SUBSCRIBED") {
        channelReady = true;
        setStatus("Realtime tersambung · menyiapkan mikrofon...");
        registerPresence();
      } else if (
        state === "CHANNEL_ERROR" ||
        state === "TIMED_OUT" ||
        state === "CLOSED"
      ) {
        channelReady = false;

        const detail =
          error?.message ||
          (error ? JSON.stringify(error) : "Tidak ada detail dari Supabase");

        console.warn("Voice Realtime channel status:", state, detail);
        setStatus(
          `Supabase Realtime gagal (${state}): ${detail}. Periksa koneksi project dan pengaturan Realtime Supabase.`
        );
      }
    });

    // Request microphone permission independently from room presence.
    // A user can still appear in the room even if microphone permission fails.
    void (async () => {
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

        if (disposed) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        local.current = stream;
        addAnalyzer(uid, stream);
        micReady = true;

        // Attach microphone tracks to peers that appeared before permission
        // was granted. Peers created later attach tracks in createPeer().
        for (const pc of peers.current.values()) {
          stream.getTracks().forEach((track) => {
            pc.addTrack(track, stream);
          });
        }

        if (audioContext.current?.state === "suspended") {
          await audioContext.current.resume();
        }

        if (!disposed) {
          setStatus("Mikrofon aktif · menghubungkan ke room...");
        }
      } catch (error) {
        console.error("Microphone error:", error);

        if (!disposed) {
          setStatus(
            error instanceof Error
              ? error.message
              : "Izin mikrofon ditolak."
          );
        }
      }
    })();

    const detectSpeaking = () => {
      if (disposed) return;

      const active: string[] = [];

      for (const [id, analyser] of analyzers.current) {
        const data = new Uint8Array(analyser.fftSize);
        analyser.getByteTimeDomainData(data);

        let sum = 0;

        for (const value of data) {
          const sample = (value - 128) / 128;
          sum += sample * sample;
        }

        const rms = Math.sqrt(sum / data.length);

        if (rms > 0.035) {
          active.push(id);
        }
      }

      setSpeaking(active);
      raf.current = requestAnimationFrame(detectSpeaking);
    };

    raf.current = requestAnimationFrame(detectSpeaking);

    return () => {
      disposed = true;
      cancelAnimationFrame(raf.current);

      local.current?.getTracks().forEach((track) => track.stop());
      local.current = null;

      peers.current.forEach((pc) => {
        pc.onicecandidate = null;
        pc.ontrack = null;
        pc.onconnectionstatechange = null;
        pc.close();
      });
      peers.current.clear();

      audioEls.current.forEach((audio) => {
        audio.pause();
        audio.srcObject = null;
        audio.remove();
      });
      audioEls.current.clear();

      analyzers.current.clear();
      pendingIce.current.clear();

      if (audioContext.current) {
        void audioContext.current.close();
        audioContext.current = null;
      }

      void db.removeChannel(voiceCh);
    };
  }, [roomId, uid, username]);

  function toggleMute() {
    const nextMuted = !muted;

    local.current?.getAudioTracks().forEach((track) => {
      track.enabled = !nextMuted;
    });

    setMuted(nextMuted);

    // A user click can also unlock browser audio playback.
    if (audioContext.current?.state === "suspended") {
      void audioContext.current.resume();
    }

    audioEls.current.forEach((audio) => {
      void audio.play().catch(() => {
        setStatus("Browser masih memblokir audio. Periksa izin suara situs.");
      });
    });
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
          type="button"
          onClick={toggleMute}
          title={muted ? "Aktifkan mikrofon" : "Matikan mikrofon"}
        >
          {muted ? <MicOff size={17} /> : <Mic size={17} />}
          {muted ? "Unmute" : "Mute"}
        </button>

        <button type="button" className="leave" onClick={onLeave}>
          <PhoneOff size={17} />
          Keluar
        </button>
      </div>
    </div>
  );
}
