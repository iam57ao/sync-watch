import { useEffect, useState, type RefObject } from 'react';

export function useFullscreen(
  wrapperRef: RefObject<HTMLDivElement | null>,
  videoRef: RefObject<HTMLVideoElement | null>
) {
  const [isNativeFullscreen, setIsNativeFullscreen] = useState(false);
  const [isWebFullscreen, setIsWebFullscreen] = useState(false);
  const [supportsIosNativeFs, setSupportsIosNativeFs] = useState(false);

  useEffect(() => {
    const video = videoRef.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null;
    if (video && typeof video.webkitEnterFullscreen === 'function') {
      setSupportsIosNativeFs(true);
    }
  }, [videoRef]);

  useEffect(() => {
    if (!isWebFullscreen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [isWebFullscreen]);

  useEffect(() => {
    const onFsChange = () => {
      const doc = document as Document & { webkitFullscreenElement?: Element | null };
      setIsNativeFullscreen(Boolean(document.fullscreenElement || doc.webkitFullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('webkitfullscreenchange', onFsChange);
    };
  }, []);

  const toggleFullscreen = async () => {
    if (isWebFullscreen) {
      setIsWebFullscreen(false);
      return;
    }

    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    const el = wrapperRef.current as (HTMLDivElement & { webkitRequestFullscreen?: () => Promise<void> | void }) | null;
    if (!el) return;

    if (document.fullscreenElement || doc.webkitFullscreenElement) {
      try {
        if (document.exitFullscreen) await document.exitFullscreen();
        else if (doc.webkitExitFullscreen) await doc.webkitExitFullscreen();
      } catch {
        setIsNativeFullscreen(false);
      }
      return;
    }

    try {
      if (el.requestFullscreen) {
        await el.requestFullscreen();
        return;
      }
      if (el.webkitRequestFullscreen) {
        await el.webkitRequestFullscreen();
        return;
      }
    } catch {
      // Fallback to CSS immersive fullscreen on iOS Safari / restricted webviews
    }
    setIsWebFullscreen(true);
  };

  const openIosNativeFullscreen = () => {
    const video = videoRef.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null;
    try {
      video?.webkitEnterFullscreen?.();
    } catch {
      // ignore
    }
  };

  return {
    isFullscreen: isNativeFullscreen || isWebFullscreen,
    isWebFullscreen,
    setIsWebFullscreen,
    supportsIosNativeFs,
    toggleFullscreen,
    openIosNativeFullscreen,
  };
}
