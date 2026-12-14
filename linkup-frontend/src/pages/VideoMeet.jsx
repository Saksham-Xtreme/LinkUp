import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import io from "socket.io-client";
import {
  Alert, Avatar, Badge, Button, IconButton, Snackbar, TextField,
} from "@mui/material";
import VideocamIcon from "@mui/icons-material/Videocam";
import VideocamOffIcon from "@mui/icons-material/VideocamOff";
import MicIcon from "@mui/icons-material/Mic";
import MicOffIcon from "@mui/icons-material/MicOff";
import VolumeOffIcon from "@mui/icons-material/VolumeOff";
import CallEndIcon from "@mui/icons-material/CallEnd";
import ScreenShareIcon from "@mui/icons-material/ScreenShare";
import StopScreenShareIcon from "@mui/icons-material/StopScreenShare";
import ChatIcon from "@mui/icons-material/Chat";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import PictureInPictureAltIcon from "@mui/icons-material/PictureInPictureAlt";
import { Room, RoomEvent, Track, VideoPresets } from "livekit-client";
import styles from "../styles/videoComponent.module.css";
import { useAuth } from "../contexts/useAuth";

const backendUrl = (import.meta.env.VITE_BACKEND_URL || "http://localhost:8000").replace(/\/$/, "");

function getTokenName() {
  try {
    const token = localStorage.getItem("token");
    if (!token) return "";
    const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    return payload.name || payload.username || "";
  } catch {
    return "";
  }
}

function ParticipantTile({ participant, isLocal, onRefChange }) {
  const tracks = Array.from(participant.trackPublications.values())
    .map((publication) => ({ publication, track: publication.track }))
    .filter(({ track, publication }) => track && !publication.isMuted);
  const camera = tracks.find(({ track }) => track.kind === Track.Kind.Video && track.source === Track.Source.Camera);
  const screen = tracks.find(({ track }) => track.kind === Track.Kind.Video && track.source === Track.Source.ScreenShare);
  const audioTracks = tracks.filter(({ track }) => track.kind === Track.Kind.Audio && !isLocal);
  const cameraRef = useRef(null);
  const screenRef = useRef(null);

  useEffect(() => {
    const element = cameraRef.current;
    if (!camera?.track || !element) return undefined;
    camera.track.attach(element);
    element.muted = true;
    onRefChange(participant.identity, element);
    return () => {
      camera.track.detach(element);
      onRefChange(participant.identity, null);
    };
  }, [camera?.track, participant.identity, isLocal, onRefChange]);

  useEffect(() => {
    const element = screenRef.current;
    if (!screen?.track || !element) return undefined;
    screen.track.attach(element);
    return () => screen.track.detach(element);
  }, [screen?.track]);

  const cameraMuted = camera?.publication.isMuted || !camera;
  return (
    <article className={`${styles.tile} ${isLocal ? styles.localTile : styles.remoteTile} ${screen ? styles.tilePresenting : ""}`}>
      {screen && <video ref={screenRef} autoPlay playsInline className={styles.screenVideo} />}
      {camera && !cameraMuted && (!screen || isLocal) && <video ref={cameraRef} autoPlay playsInline className={`${styles.cameraVideo} ${screen ? styles.sharerCamera : ""}`} />}
      {cameraMuted && !screen && (
        <div className={styles.avatarStage}>
          <Avatar className={styles.participantAvatar}>{participant.name?.charAt(0)?.toUpperCase() || "?"}</Avatar>
        </div>
      )}
      {audioTracks.map(({ track, publication }) => (
        <AudioTrack key={publication.trackSid} track={track} isLocal={isLocal} />
      ))}
      <div className={styles.tileLabel}>
        <span>{participant.name || "Guest"}{isLocal ? " (you)" : ""}</span>
        {participant.isMicrophoneEnabled === false && <VolumeOffIcon className={styles.mutedMark} aria-label="Microphone muted" />}
        {participant.isSpeaking && <span className={styles.speakingMark} aria-label="Speaking" />}
      </div>
    </article>
  );
}

function AudioTrack({ track }) {
  const ref = useRef(null);
  useEffect(() => {
    const element = ref.current;
    if (!element) return undefined;
    track.attach(element);
    return () => track.detach(element);
  }, [track]);
  return <audio ref={ref} autoPlay />;
}

export default function VideoMeetComponent() {
  const { url: roomCode = "" } = useParams();
  const navigate = useNavigate();
  const { addToUserHistory, updateUserHistoryDuration } = useAuth();
  const roomRef = useRef(null);
  const socketRef = useRef(null);
  const previewRef = useRef(null);
  const previewStreamRef = useRef(null);
  const videoRefs = useRef({});
  const historyStartedRef = useRef(false);
  const [displayName, setDisplayName] = useState(getTokenName);
  const [previewStream, setPreviewStream] = useState(null);
  const [participants, setParticipants] = useState([]);
  const [joined, setJoined] = useState(false);
  const [callStartedAt, setCallStartedAt] = useState(null);
  const [callDuration, setCallDuration] = useState(0);
  const [historyTracked, setHistoryTracked] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [cameraOn, setCameraOn] = useState(false);
  const [micOn, setMicOn] = useState(false);
  const [screenOn, setScreenOn] = useState(false);
  const [connectionState, setConnectionState] = useState("Ready to join");
  const [connectionQuality, setConnectionQuality] = useState("unknown");
  const [error, setError] = useState("");
  const [chatOpen, setChatOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [chatPreview, setChatPreview] = useState(null);
  const [message, setMessage] = useState("");
  const [unread, setUnread] = useState(0);
  const [copied, setCopied] = useState(false);
  const [pipSupported, setPipSupported] = useState(false);

  useEffect(() => {
    setPipSupported(Boolean(document.pictureInPictureEnabled));
    return () => {
      previewStreamRef.current?.getTracks().forEach((track) => track.stop());
      roomRef.current?.disconnect(true);
      socketRef.current?.disconnect();
    };
  }, []);

  useEffect(() => {
    if (!previewStream || !previewRef.current) return;
    previewRef.current.srcObject = previewStream;
  }, [previewStream]);

  useEffect(() => {
    if (!callStartedAt) return undefined;
    const updateDuration = () => setCallDuration(Math.floor((Date.now() - callStartedAt) / 1000));
    updateDuration();
    const intervalId = window.setInterval(updateDuration, 1000);
    return () => window.clearInterval(intervalId);
  }, [callStartedAt]);

  const refreshParticipants = useCallback((room) => {
    if (!room) return;
    setParticipants([room.localParticipant, ...room.remoteParticipants.values()]);
  }, []);

  const finishHistory = useCallback(() => {
    if (!historyStartedRef.current) return;
    historyStartedRef.current = false;
    setHistoryTracked(false);
    updateUserHistoryDuration(roomCode, { complete: true, keepalive: true })
      .catch((historyError) => console.warn("Could not save final meeting duration.", historyError));
  }, [roomCode, updateUserHistoryDuration]);

  useEffect(() => {
    if (!joined || !historyTracked) return undefined;
    const heartbeat = window.setInterval(() => {
      updateUserHistoryDuration(roomCode).catch((historyError) => {
        console.warn("Could not update meeting duration.", historyError);
      });
    }, 15000);
    const onPageHide = () => finishHistory();
    window.addEventListener("pagehide", onPageHide);
    return () => {
      window.clearInterval(heartbeat);
      window.removeEventListener("pagehide", onPageHide);
    };
  }, [joined, historyTracked, roomCode, updateUserHistoryDuration, finishHistory]);

  const setVideoRef = useCallback((identity, element) => {
    if (element) videoRefs.current[identity] = element;
    else delete videoRefs.current[identity];
  }, []);

  const enablePreview = async () => {
    setError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      previewStreamRef.current = stream;
      setPreviewStream(stream);
    } catch {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        previewStreamRef.current = stream;
        setPreviewStream(stream);
      } catch {
        setError("Camera preview is unavailable. You can still join and connect audio later.");
      }
    }
  };

  const joinMeeting = async () => {
    if (!displayName.trim()) {
      setError("Enter your name to join the meeting.");
      return;
    }
    setConnecting(true);
    setError("");
    setConnectionState("Connecting to meeting…");
    try {
      const authToken = localStorage.getItem("token");
      const response = await fetch(`${backendUrl}/api/v1/meetings/token`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({ roomCode, displayName: displayName.trim() }),
      });
      const credentials = await response.json();
      if (!response.ok) throw new Error(credentials.message || "Could not join this meeting.");

      previewStreamRef.current?.getTracks().forEach((track) => track.stop());
      previewStreamRef.current = null;
      setPreviewStream(null);

      const room = new Room({
        adaptiveStream: true,
        dynacast: true,
        audioCaptureDefaults: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        videoCaptureDefaults: { resolution: VideoPresets.h720.resolution },
        disconnectOnPageLeave: true,
      });
      roomRef.current = room;

      const update = () => refreshParticipants(room);
      [RoomEvent.ParticipantConnected, RoomEvent.ParticipantDisconnected,
        RoomEvent.TrackPublished, RoomEvent.TrackUnpublished,
        RoomEvent.TrackSubscribed, RoomEvent.TrackUnsubscribed,
        RoomEvent.TrackMuted, RoomEvent.TrackUnmuted,
        RoomEvent.ActiveSpeakersChanged, RoomEvent.LocalTrackPublished,
        RoomEvent.LocalTrackUnpublished].forEach((event) => room.on(event, update));
      room.on(RoomEvent.Reconnecting, () => setConnectionState("Reconnecting…"));
      room.on(RoomEvent.Reconnected, () => setConnectionState("Connected"));
      room.on(RoomEvent.Disconnected, () => {
        setConnectionState("Disconnected");
        finishHistory();
      });
      room.on(RoomEvent.ConnectionQualityChanged, (quality, participant) => {
        if (participant.identity === room.localParticipant.identity) setConnectionQuality(quality);
      });

      await room.connect(credentials.serverUrl, credentials.participantToken, { autoSubscribe: true });
      setCallStartedAt(Date.now());
      refreshParticipants(room);
      setJoined(true);
      setDisplayName(credentials.participant.name);
      setConnectionState("Connected");

      try {
        await room.localParticipant.setMicrophoneEnabled(true);
        setMicOn(true);
      } catch {
        setMicOn(false);
      }
      try {
      await room.localParticipant.setCameraEnabled(true, { resolution: VideoPresets.h720.resolution });
        setCameraOn(true);
      } catch {
        setCameraOn(false);
      }

      const socket = io(backendUrl, { transports: ["websocket", "polling"] });
      socketRef.current = socket;
      socket.on("connect", () => socket.emit("join-call", roomCode));
      socket.on("chat-message", (data, sender, senderId) => {
        if (senderId === socket.id) return;
        const incoming = { sender: sender || "Guest", data };
        setMessages((current) => [...current, incoming]);
        setChatPreview(incoming);
        window.setTimeout(() => setChatPreview((current) => current === incoming ? null : current), 3000);
        setUnread((count) => count + 1);
      });
      try {
        if (localStorage.getItem("token")) {
          await addToUserHistory(roomCode);
          historyStartedRef.current = true;
          setHistoryTracked(true);
        }
      } catch (historyError) {
        console.warn("Meeting joined; history could not be saved.", historyError);
      }
    } catch (joinError) {
      roomRef.current?.disconnect(true);
      roomRef.current = null;
      setConnectionState("Unable to connect");
      setError(joinError.message || "Unable to connect to the meeting. Try again.");
    } finally {
      setConnecting(false);
    }
  };

  const toggleCamera = async () => {
    try {
      const next = !cameraOn;
      if (!roomRef.current) return;
      await roomRef.current.localParticipant.setCameraEnabled(next, next ? { resolution: VideoPresets.h720.resolution } : undefined);
      setCameraOn(next);
      refreshParticipants(roomRef.current);
    } catch { setError("Could not change the camera. Check browser permissions and try again."); }
  };

  const toggleMic = async () => {
    try {
      const next = !micOn;
      await roomRef.current?.localParticipant.setMicrophoneEnabled(next);
      setMicOn(next);
      refreshParticipants(roomRef.current);
    } catch { setError("Could not change the microphone. Check browser permissions and try again."); }
  };

  const toggleScreen = async () => {
    try {
      const next = !screenOn;
      await roomRef.current?.localParticipant.setScreenShareEnabled(next);
      setScreenOn(next);
      refreshParticipants(roomRef.current);
    } catch (shareError) {
      if (shareError.name !== "NotAllowedError") setError("Screen sharing could not start.");
    }
  };

  const leaveMeeting = () => {
    finishHistory();
    roomRef.current?.disconnect(true);
    roomRef.current = null;
    socketRef.current?.disconnect();
    socketRef.current = null;
    navigate("/home");
  };

  const sendMessage = () => {
    const cleanMessage = message.trim();
    if (!cleanMessage || !socketRef.current?.connected) return;
    socketRef.current.emit("chat-message", cleanMessage, displayName.trim());
    setMessages((current) => [...current, { sender: displayName.trim(), data: cleanMessage }]);
    setMessage("");
  };

  const copyInvite = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
    } catch { setError("Could not copy the meeting link. Copy it from the address bar."); }
  };

  const openPictureInPicture = async () => {
    const remote = participants.find((participant) => participant.identity !== roomRef.current?.localParticipant.identity);
    const video = (remote && videoRefs.current[remote.identity]) || videoRefs.current[roomRef.current?.localParticipant.identity];
    if (!video) {
      setError("Turn on a camera before opening picture-in-picture.");
      return;
    }
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else await video.requestPictureInPicture();
    } catch { setError("Picture-in-picture is not available in this browser."); }
  };

  const formattedDuration = [
    Math.floor(callDuration / 3600),
    Math.floor((callDuration % 3600) / 60),
    callDuration % 60,
  ].map((part) => String(part).padStart(2, "0")).join(":");

  if (!joined) {
    return (
      <main className={styles.prejoinPage}>
        <section className={styles.prejoinCard}>
          <div className={styles.brand}><img src="/Logo.png" alt="" /><span>LinkUp</span></div>
          <p className={styles.eyebrow}>READY WHEN YOU ARE</p>
          <h1>Join your meeting</h1>
          <p className={styles.roomCaption}>Meeting code <strong>{roomCode}</strong> · Up to 4 people</p>
          <div className={styles.previewBox}>
            {previewStream ? <video ref={previewRef} autoPlay muted playsInline /> : <div className={styles.previewEmpty}><VideocamOffIcon /><span>Camera preview is off</span></div>}
            <Button onClick={enablePreview} className={styles.previewButton}>{previewStream ? "Refresh preview" : "Check camera & microphone"}</Button>
          </div>
          <TextField label="Your name" value={displayName} onChange={(event) => setDisplayName(event.target.value)} fullWidth inputProps={{ maxLength: 48 }} />
          {error && <Alert severity="warning" className={styles.inlineAlert}>{error}</Alert>}
          <Button variant="contained" onClick={joinMeeting} disabled={connecting} className={styles.joinButton}>
            {connecting ? "Joining…" : "Join now"}
          </Button>
          <Button onClick={copyInvite} startIcon={<ContentCopyIcon />} className={styles.prejoinCopy}>Copy meeting link</Button>
        </section>
        <Snackbar open={copied} autoHideDuration={1800} onClose={() => setCopied(false)} message="Meeting link copied" />
      </main>
    );
  }

  return (
    <main className={styles.meetingPage}>
      <header className={styles.meetingHeader}>
        <div className={styles.brand}><img src="/Logo.png" alt="" /><span>LinkUp</span></div>
        <div className={styles.roomInfo}><span className={styles.liveDot} />{roomCode}<span className={styles.separator}>·</span>{participants.length} / 4 people<span className={styles.separator}>·</span><time className={styles.callDuration} aria-label={`Call duration ${formattedDuration}`}>{formattedDuration}</time></div>
        <div className={styles.networkStatus}><span className={`${styles.qualityDot} ${styles[`quality_${connectionQuality}`] || ""}`} />{connectionState}</div>
      </header>

      <section className={`${styles.meetingBody} ${chatOpen ? styles.withChat : ""}`}>
        <div className={`${styles.conferenceView} ${participants.some((participant) => participant.isScreenShareEnabled) ? styles.presenting : ""}`} data-count={participants.length}>
          {participants.map((participant) => (
            <ParticipantTile key={participant.identity} participant={participant}
              isLocal={participant.identity === roomRef.current?.localParticipant.identity}
              onRefChange={setVideoRef} />
          ))}
          {participants.length === 0 && <div className={styles.waitingCard}><div className={styles.waitingIcon}>+</div><h2>Waiting for others</h2><p>Share the meeting link to bring everyone in.</p><Button onClick={copyInvite} startIcon={<ContentCopyIcon />}>Copy link</Button></div>}
        </div>
        {chatOpen && (
          <aside className={styles.chatPanel}>
            <div className={styles.chatHeader}><div><h2>In-call messages</h2><p>Messages are visible to everyone</p></div><IconButton onClick={() => setChatOpen(false)} aria-label="Close chat">×</IconButton></div>
            <div className={styles.chatMessages}>
              {messages.length ? messages.map((item, index) => <div className={styles.chatMessage} key={`${index}-${item.sender}`}><strong>{item.sender}</strong><p>{item.data}</p></div>) : <p className={styles.chatEmpty}>No messages yet. Start the conversation.</p>}
            </div>
            <div className={styles.chatComposer}><TextField value={message} onChange={(event) => setMessage(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); sendMessage(); } }} placeholder="Send a message" size="small" fullWidth multiline maxRows={3} /><Button onClick={sendMessage} disabled={!message.trim()}>Send</Button></div>
          </aside>
        )}
        {chatPreview && !chatOpen && <div className={styles.chatPreview} role="status"><strong>{chatPreview.sender}</strong><span>{chatPreview.data}</span></div>}
      </section>

      <footer className={styles.controlDock}>
        <div className={styles.callControls}>
          <Button onClick={toggleMic} className={`${styles.control} ${!micOn ? styles.controlOff : ""}`} startIcon={micOn ? <MicIcon /> : <MicOffIcon />}>{micOn ? "Mute" : "Unmute"}</Button>
          <Button onClick={toggleCamera} className={`${styles.control} ${!cameraOn ? styles.controlOff : ""}`} startIcon={cameraOn ? <VideocamIcon /> : <VideocamOffIcon />}>{cameraOn ? "Stop video" : "Start video"}</Button>
          <Button onClick={toggleScreen} className={`${styles.control} ${screenOn ? styles.controlActive : ""}`} startIcon={screenOn ? <StopScreenShareIcon /> : <ScreenShareIcon />}>{screenOn ? "Stop sharing" : "Present"}</Button>
          {pipSupported && <Button onClick={openPictureInPicture} className={styles.control} startIcon={<PictureInPictureAltIcon />}>Picture-in-picture</Button>}
          <Button onClick={copyInvite} className={styles.control} startIcon={<ContentCopyIcon />}>Invite</Button>
          <Badge badgeContent={unread} color="error" className={styles.chatBadge}><Button onClick={() => { setChatOpen((open) => !open); setUnread(0); }} className={`${styles.control} ${chatOpen ? styles.controlActive : ""}`} startIcon={<ChatIcon />}>Chat</Button></Badge>
          <IconButton onClick={leaveMeeting} className={styles.leaveButton} aria-label="Leave meeting"><CallEndIcon /></IconButton>
        </div>
      </footer>
      <Snackbar open={Boolean(error)} autoHideDuration={5000} onClose={() => setError("")} anchorOrigin={{ vertical: "top", horizontal: "center" }}>
        <Alert severity="warning" onClose={() => setError("")}>{error}</Alert>
      </Snackbar>
      <Snackbar open={copied} autoHideDuration={1800} onClose={() => setCopied(false)} message="Meeting link copied" />
    </main>
  );
}
