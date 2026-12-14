import { useEffect, useRef, useState } from "react";
import Artplayer from "artplayer";
import Hls from "hls.js";
import { AlertTriangle, Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getStreamUrl, selectPlayableSource, type SourcesData, type Subtitle } from "@/lib/api";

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

const LOAD_TIMEOUT_MS = 15_000;
const SOURCE_ERROR = "This source could not be played. Try another server or version.";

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
  const callbacksRef = useRef({ onTimeUpdate, onEnded, onSourceError });
  const [isReady, setIsReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    callbacksRef.current = { onTimeUpdate, onEnded, onSourceError };
  }, [onTimeUpdate, onEnded, onSourceError]);

  useEffect(() => {
    const container = artRef.current;
    if (!container) return;

    const playable = selectPlayableSource(sources);
    setIsReady(false);
    setError(null);

    if (!playable) {
      const message = "No playable source was returned for this episode.";
      setError(message);
      callbacksRef.current.onSourceError?.(message);
      return;
    }

    let disposed = false;
    let ready = false;
    let hls: Hls | null = null;
    let timeoutId: number | undefined;
    const introSkippedRef = { current: false };

    const clearTimeoutId = () => {
      if (timeoutId !== undefined) {
        window.clearTimeout(timeoutId);
        timeoutId = undefined;
      }
    };

    const markReady = () => {
      if (disposed || ready) return;
      ready = true;
      clearTimeoutId();
      setIsReady(true);
      setError(null);
    };

    const reportFailure = (message: string) => {
      if (disposed) return;
      clearTimeoutId();
      setIsReady(false);
      setError(message);
      callbacksRef.current.onSourceError?.(message);
    };

    timeoutId = window.setTimeout(() => {
      if (!ready) reportFailure("The stream is taking too long to load. Try another server.");
    }, LOAD_TIMEOUT_MS);

    const playUrl = getStreamUrl(playable.url);
    const isHls = playable.type === "hls";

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

    const playHls = (video: HTMLVideoElement, url: string) => {
      if (Hls.isSupported()) {
        hls = new Hls({ maxBufferLength: 30, maxMaxBufferLength: 60 });
        let recoveries = 0;
        hls.loadSource(url);
        hls.attachMedia(video);

        hls.on(Hls.Events.MANIFEST_PARSED, () => {
          if (initialTime > 0) video.currentTime = initialTime;
          if (autoplay) video.play().catch((): void => undefined);
          markReady();
        });

        hls.on(Hls.Events.ERROR, (_event, data) => {
          if (!data.fatal) return;
          if (data.type === Hls.ErrorTypes.NETWORK_ERROR && recoveries < 2) {
            recoveries += 1;
            hls?.startLoad();
            return;
          }
          if (data.type === Hls.ErrorTypes.MEDIA_ERROR && recoveries < 2) {
            recoveries += 1;
            hls?.recoverMediaError();
            return;
          }
          reportFailure(SOURCE_ERROR);
        });
      } else if (video.canPlayType("application/vnd.apple.mpegurl")) {
        video.src = url;
        markReady();
      } else {
        reportFailure("HLS playback is not supported in this browser.");
      }
    };

    const settings = subtitleTracks.length
      ? [
          {
            width: 220,
            html: "Subtitle",
            tooltip: subtitleTracks.find((track) => track.default)?.html ?? "Off",
            selector: [{ html: "Off", url: "" }, ...subtitleTracks],
            onSelect: (item: { html?: string; url?: string; type?: string }) => {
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

    const art = new Artplayer({
      container,
      url: playUrl,
      type: isHls ? "m3u8" : undefined,
      customType: isHls ? { m3u8: playHls } : undefined,
      poster: "",
      volume: 0.8,
      isLive: false,
      muted: false,
      autoplay,
      // Keep the mobile control bar inside the player: advanced options live in
      // the settings menu instead of extra icons.
      pip: false,
      autoSize: false,
      autoMini: true,
      screenshot: false,
      setting: true,
      loop: false,
      flip: false,
      playbackRate: true,
      aspectRatio: false,
      fullscreen: true,
      fullscreenWeb: false,
      subtitleOffset: true,
      miniProgressBar: true,
      mutex: true,
      backdrop: true,
      playsInline: true,
      autoPlayback: true,
      airplay: false,
      theme: "#f5f5f5",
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

    art.on("ready", markReady);
    art.on("video:canplay", markReady);
    art.on("video:error", () => reportFailure(SOURCE_ERROR));

    if (sources.intro) {
      art.controls.add({
        name: "skip-intro",
        position: "right",
        html: "Skip intro",
        click: () => {
          if (sources.intro) art.currentTime = sources.intro.end;
        },
      });
    }

    art.on("video:timeupdate", () => {
      const currentTime = art.currentTime;
      callbacksRef.current.onTimeUpdate?.(currentTime);

      if (
        autoSkipIntro &&
        !introSkippedRef.current &&
        sources.intro &&
        currentTime >= sources.intro.start &&
        currentTime < sources.intro.end
      ) {
        introSkippedRef.current = true;
        art.currentTime = sources.intro.end;
      }
    });

    art.on("video:ended", () => {
      if (autoNext && callbacksRef.current.onEnded) {
        callbacksRef.current.onEnded();
      }
    });

    return () => {
      disposed = true;
      clearTimeoutId();
      if (hls) {
        hls.destroy();
        hls = null;
      }
      art.destroy(false);
    };
  }, [sources, initialTime, autoplay, autoSkipIntro, autoNext, reloadKey]);

  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-lg border border-border/60 bg-black">
      <div
        ref={artRef}
        className={(!isReady || error) ? "invisible h-full w-full" : "h-full w-full"}
      />

      {!isReady && !error && (
        <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-black">
          <Loader2 className="h-6 w-6 animate-spin text-foreground" aria-hidden="true" />
          <p className="text-sm text-muted-foreground" role="status">
            Loading stream…
          </p>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-black px-6 text-center"
        >
          <AlertTriangle className="h-6 w-6 text-muted-foreground" aria-hidden="true" />
          <p className="max-w-sm text-sm text-muted-foreground">{error}</p>
          <Button
            variant="outline"
            size="sm"
            className="gap-2"
            onClick={() => {
              setIsReady(false);
              setError(null);
              setReloadKey((key) => key + 1);
            }}
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Retry
          </Button>
        </div>
      )}
    </div>
  );
}

