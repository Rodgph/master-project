import { useEffect, useRef, useState } from "react";
import { DirectMessageAudioMuteButton } from "../buttons/DirectMessageAudioMuteButton";
import { DirectMessageAudioPlayButton } from "../buttons/DirectMessageAudioPlayButton";
import "./DirectMessageAudioPlayer.css";

type DirectMessageAudioPlayerProps = {
  onCanPlay?: () => void;
  onError?: () => void;
  src?: string;
};

function formatAudioTime(totalSeconds: number) {
  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) {
    return "0:00";
  }

  const seconds = Math.floor(totalSeconds);
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return `${minutes}:${String(remainder).padStart(2, "0")}`;
}

export function DirectMessageAudioPlayer({
  onCanPlay,
  onError,
  src,
}: DirectMessageAudioPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  useEffect(() => {
    const element = audioRef.current;
    if (!element) {
      return;
    }

    element.pause();
    element.currentTime = 0;
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
  }, [src]);

  function togglePlayPause() {
    const element = audioRef.current;
    if (!element) {
      return;
    }

    if (isPlaying) {
      element.pause();
      return;
    }

    void element.play().catch(() => {
      setIsPlaying(false);
    });
  }

  function toggleMute() {
    const element = audioRef.current;
    if (!element) {
      return;
    }

    const nextMuted = !isMuted;
    element.muted = nextMuted;
    setIsMuted(nextMuted);
  }

  return (
    <div className="direct-message-audio-player">
      <audio
        onCanPlay={onCanPlay}
        onEnded={() => setIsPlaying(false)}
        onError={onError}
        onLoadedMetadata={(event) => {
          setDuration(event.currentTarget.duration || 0);
        }}
        onPause={() => setIsPlaying(false)}
        onPlay={() => setIsPlaying(true)}
        onTimeUpdate={(event) => {
          setCurrentTime(event.currentTarget.currentTime || 0);
        }}
        ref={audioRef}
        src={src}
      />
      <DirectMessageAudioPlayButton isPlaying={isPlaying} onClick={togglePlayPause} />
      <div className="direct-message-audio-timeline">
        <input
          className="direct-message-audio-progress"
          max={duration || 0}
          min={0}
          onChange={(event) => {
            const element = audioRef.current;
            if (!element) {
              return;
            }

            const nextTime = Number(event.target.value);
            element.currentTime = nextTime;
            setCurrentTime(nextTime);
          }}
          step={0.01}
          type="range"
          value={duration > 0 ? currentTime : 0}
        />
        <span className="direct-message-audio-time">
          {formatAudioTime(currentTime)} / {formatAudioTime(duration)}
        </span>
      </div>
      <DirectMessageAudioMuteButton isMuted={isMuted} onClick={toggleMute} />
    </div>
  );
}

