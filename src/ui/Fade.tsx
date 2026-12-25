import { useLayoutEffect, useRef } from 'react';
import { placeView } from '../interiors/view';

/**
 * The warm dark at a door. It follows the game's own clock, not a CSS transition, so it rests with a pause and
 * stays with reduced motion. Written straight to the element, as it changes every frame.
 */
export function Fade() {
  const box = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const show = (amount: number) => {
      const { current } = box;
      if (!current) return;
      current.style.opacity = String(amount);
      current.style.visibility = amount > 0 ? 'visible' : 'hidden';
    };
    show(placeView.getState().fade);
    return placeView.subscribe((state, before) => {
      if (state.fade !== before.fade) show(state.fade);
    });
  }, []);

  return <div ref={box} className="fl-fade" aria-hidden="true" />;
}
