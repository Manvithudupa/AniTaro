import { useEffect, useRef, useState } from "react";
import Artplayer from "artplayer";
import Hls from "hls.js";
import { getStreamUrl, selectPlayableSource, type Subtitle, type SourcesData } from "@/lib/api";

interface VideoPlayerProps {
  sources: SourcesData;
  onTimeUpdate?: (currentTime: number) => void;
  initialTime?: number;
  autoplay?: boolean;
  autoSkipIntro?: boolean;
  autoNext?: boolean;
  onEnded?: () => void;
  onSourceError?: (message: string) => void;
}

export default function VideoPlayer({
  sources,
  onTimeUpdate,
  initialTime = 0,
  autoplay = false,
  autoSkipIntro = false,
  autoNext = false,
  onEnded,
  onSourceError,
}: VideoPlayerProps) {
  const artRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<Artplayer | null>(null);
  const [isReady, setIsReady] = useState(false);
  const introSkippedRef = useRef(false);

  useEffect(() => {
    if (!artRef.current) return;
    const playable = selectPlayableSource(sources);
    if (!playable) return;

    introSkippedRef.current = false;
    setIsReady(false);

    const isHls = playable.type === "hls";
    const playUrl = getStreamUrl(playable.url);

    const subtitleType = (file: string): string => {
      if (/\.srt(\?|$)/i.test(file)) return "srt";
      if (/\.ass(\?|$)/i.test(file)) return "ass";
      return "vtt";
    };

    const subtitleTracks = (sources.subtitles ?? []).map((sub: Subtitle) => ({
      html: sub.label,
      url: getStreamUrl(sub.file),
      default: sub.default === true,
      type: subtitleType(sub.file),
    }));

    const settings = subtitleTracks.length
      ? [
          {
            width: 220,
            html: "Subtitle",
            tooltip: subtitleTracks.find((track) => track.default)?.html ?? "Off",
            selector: [{ html: "Off", url: "" }, ...subtitleTracks],
            onSelect: function (item: { html?: string; url?: string; type?: string }) {
              const label = item?.html ?? "Off";
              if (item?.url) {
                art.subtitle.switch(item.url, { name: label, type: item.type ?? "vtt" });
              } else {
                art.subtitle.show = false;
              }
              return label;
            },
          },
        ]
      : [];

    const playHls = (video: HTMLVideoElement, url: string, art: Artplayer) => {
      if (Hls.isSupported()) {
        const hls = new Hls({ maxBufferLength: 30, maxMaxBufferLength: 60 });
        let recoveries = 0;
        hls.loadSource(url);
        hls.attachMedia(video);
        art.on("destroy", () => hls.destroy());

        hls.on(Hls.Events.MANIFEST_PARSED, () => {
          setIsReady(true);
          if (initialTime > 0) video.currentTime = initialTime;
          if (autoplay) video.play().catch(() => undefined);
        });

        hls.on(Hls.Events.ERROR, (_event, data) => {
          if (!data.fatal) return;
          if (data.type === Hls.ErrorTypes.NETWORK_ERROR && recoveries < 2) {
            recoveries += 1;
            hls.startLoad();
            return;
          }
          if (data.type === Hls.ErrorTypes.MEDIA_ERROR && recoveries < 2) {
            recoveries += 1;
            hls.recoverMediaError();
            return;
          }
          onSourceError?.("This source failed to load. Try another server or version.");
        });
      } else if (video.canPlayType("application/vnd.apple.mpegurl")) {
        video.src = url;
        setIsReady(true);
      } else {
        onSourceError?.("HLS playback is not supported in this browser.");
      }
    };

    const intro = sources.intro;
    const outro = sources.outro;

    const art = new Artplayer({
      container: artRef.current,
      url: playUrl,
      type: isHls ? "m3u8" : undefined,
      customType: isHls ? { m3u8: playHls } : undefined,
      poster: "",
      volume: 0.8,
      isLive: false,
      muted: false,
      autoplay,
      pip: true,
      autoSize: false,
      autoMini: true,
      screenshot: true,
      setting: true,
      loop: false,
      flip: true,
      playbackRate: true,
      aspectRatio: true,
      fullscreen: true,
      fullscreenWeb: true,
      subtitleOffset: true,
      miniProgressBar: true,
      mutex: true,
      backdrop: true,
      playsInline: true,
      autoPlayback: true,
      airplay: true,
      theme: "#00d4ff",
      subtitle: subtitleTracks.length
                  ? {
              url: subtitleTracks.find((track) => track.default)?.url ?? subtitleTracks[0].url,
              type: (subtitleTracks.find((track) => track.default) ?? subtitleTracks[0]).type,
            style: {
              color: "#fff",
              fontSize: "20px",
              textShadow: "0 2px 4px rgba(0,0,0,0.8)",
            },
            encoding: "utf-8",
          }
        : undefined,
      settings,
    });

    art.on("ready", () => setIsReady(true));

    if (intro) {
      art.controls.add({
        name: "skip-intro",
        position: "right",
        html: "Skip Intro",
        click: () => {
          art.currentTime = intro.end;
        },
      });
    }

    art.on("video:timeupdate", () => {
      const currentTime = art.currentTime;
      onTimeUpdate?.(currentTime);

      if (
        autoSkipIntro &&
        !introSkippedRef.current &&
        intro &&
        currentTime >= intro.start &&
        currentTime < intro.end
      ) {
        introSkippedRef.current = true;
        art.currentTime = intro.end;
      }
    });

    art.on("video:ended", () => {
      if (autoNext && onEnded) {
        onEnded();
      } else if (outro?.end) {
        onTimeUpdate?.(art.duration || 0);
      }
    });

    art.on("video:error", () => {
      onSourceError?.("This source failed to load. Try another server or version.");
    });

    playerRef.current = art;

    return () => {
      if (playerRef.current) {
        playerRef.current.destroy(false);
        playerRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sources, initialTime, autoplay, autoSkipIntro, autoNext]);

  return (
    <div className="relative w-full aspect-video bg-black rounded-xl overflow-hidden">
      <div ref={artRef} className="w-full h-full" />
      {!isReady && (
        <div className="absolute inset-0 flex items-center justify-center bg-background/80 pointer-events-none">
          <div className="flex flex-col items-center gap-4">
            <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin" />
            <p className="text-muted-foreground">Loading video...</p>
          </div>
        </div>
      )}
    </div>
  );
}
