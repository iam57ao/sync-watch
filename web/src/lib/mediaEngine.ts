import Hls from 'hls.js';
import mpegts from 'mpegts.js';
import type { PlayInfo } from '../types';

export interface MediaEngineCallbacks {
  onReady: () => void;
  onError: (message: string) => void;
}

export interface MediaEngine {
  attach(video: HTMLVideoElement, url: string, callbacks: MediaEngineCallbacks): void;
  destroy(): void;
}

class NativeVideoEngine implements MediaEngine {
  private video: HTMLVideoElement | null = null;
  private onReadyHandler: (() => void) | null = null;

  attach(video: HTMLVideoElement, url: string, callbacks: MediaEngineCallbacks): void {
    this.video = video;
    this.onReadyHandler = () => callbacks.onReady();
    video.src = url;
    video.addEventListener('loadedmetadata', this.onReadyHandler, { once: true });
  }

  destroy(): void {
    if (this.video && this.onReadyHandler) {
      this.video.removeEventListener('loadedmetadata', this.onReadyHandler);
    }
    this.video = null;
    this.onReadyHandler = null;
  }
}

class HlsMediaEngine implements MediaEngine {
  private hls: Hls | null = null;
  private fallbackNative: NativeVideoEngine | null = null;

  attach(video: HTMLVideoElement, url: string, callbacks: MediaEngineCallbacks): void {
    if (Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: false,
        maxBufferLength: 30,
      });
      this.hls = hls;
      hls.loadSource(url);
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, () => callbacks.onReady());
      hls.on(Hls.Events.ERROR, (_e, data) => {
        if (data.fatal) {
          callbacks.onError(`HLS 播放错误: ${data.details}`);
        }
      });
      return;
    }

    if (video.canPlayType('application/vnd.apple.mpegurl')) {
      this.fallbackNative = new NativeVideoEngine();
      this.fallbackNative.attach(video, url, callbacks);
      return;
    }

    callbacks.onError('当前浏览器不支持 HLS 播放');
  }

  destroy(): void {
    this.hls?.destroy();
    this.hls = null;
    this.fallbackNative?.destroy();
    this.fallbackNative = null;
  }
}

class FlvMediaEngine implements MediaEngine {
  private player: mpegts.Player | null = null;
  private video: HTMLVideoElement | null = null;
  private onReadyHandler: (() => void) | null = null;

  attach(video: HTMLVideoElement, url: string, callbacks: MediaEngineCallbacks): void {
    if (!mpegts.getFeatureList().mseLivePlayback) {
      callbacks.onError('当前浏览器不支持 FLV 播放');
      return;
    }
    this.video = video;
    this.onReadyHandler = () => callbacks.onReady();
    const player = mpegts.createPlayer({
      type: 'flv',
      url,
      isLive: false,
    });
    this.player = player;
    player.attachMediaElement(video);
    player.load();
    video.addEventListener('loadedmetadata', this.onReadyHandler, { once: true });
  }

  destroy(): void {
    if (this.video && this.onReadyHandler) {
      this.video.removeEventListener('loadedmetadata', this.onReadyHandler);
    }
    this.player?.destroy();
    this.player = null;
    this.video = null;
    this.onReadyHandler = null;
  }
}

export function createMediaEngine(mode: PlayInfo['mode']): MediaEngine {
  if (mode === 'hls' || mode === 'remux-hls') {
    return new HlsMediaEngine();
  }
  if (mode === 'flv') {
    return new FlvMediaEngine();
  }
  return new NativeVideoEngine();
}
