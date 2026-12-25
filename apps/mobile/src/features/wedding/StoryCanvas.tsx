import { useEffect, useRef } from 'react';
import {
  drawStory,
  loadStoryFont,
  STORY_H,
  STORY_W,
  type Story,
} from './story-draw';

/** La historia dibujada. Con `onImage`, a tamaño real y lista para compartir. */
export function StoryCanvas({
  story,
  width = STORY_W,
  label,
  onImage,
}: {
  story: Story;
  /** Píxeles del lienzo; en pantalla ocupa el ancho que le den. */
  width?: number;
  /** Lo que se lee en voz alta; sin él, es decoración. */
  label?: string;
  onImage?: (blob: Blob | null) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let alive = true;
    void loadStoryFont().then(() => {
      const el = canvas.current;
      if (!alive || !el) return;
      drawStory(el, story);
      if (onImage) el.toBlob((b) => alive && onImage(b), 'image/jpeg', 0.92);
    });
    return () => {
      alive = false;
    };
  }, [story, onImage]);

  return (
    <canvas
      ref={canvas}
      className="bodas-story__canvas"
      width={width}
      height={Math.round((width * STORY_H) / STORY_W)}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    />
  );
}
