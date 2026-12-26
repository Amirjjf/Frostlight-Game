import { useLayoutEffect, useRef } from 'react';
import { placeView } from '../interiors/view';

/**
 * What lies over the picture at a door: the last view from the other side, melting away, and warm gold; or, for
 * those who ask for less movement, a plain warm dark. All follow the game's own clock, not a CSS transition, so
 * they rest with a pause. Written straight to the elements, as they change every frame.
 */
export function Fade() {
  const dark = useRef<HTMLDivElement>(null);
  const gold = useRef<HTMLDivElement>(null);
  const still = useRef<HTMLCanvasElement>(null);

  useLayoutEffect(() => {
    const show = (element: HTMLElement | null, amount: number) => {
      if (!element) return;
      element.style.opacity = String(amount);
      element.style.visibility = amount > 0 ? 'visible' : 'hidden';
    };
    const paint = () => {
      const state = placeView.getState();
      show(dark.current, state.fade);
      show(gold.current, state.glow);
      show(still.current, state.still);
    };
    placeView.setState({ canvas: still.current });
    paint();
    const off = placeView.subscribe((state, before) => {
      if (state.fade !== before.fade || state.glow !== before.glow || state.still !== before.still) paint();
    });
    return () => {
      off();
      placeView.setState({ canvas: null });
    };
  }, []);

  return (
    <>
      <canvas ref={still} className="fl-melt" aria-hidden="true" />
      <div ref={gold} className="fl-gold" aria-hidden="true" />
      <div ref={dark} className="fl-fade" aria-hidden="true" />
    </>
  );
}
