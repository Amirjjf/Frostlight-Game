import { describe, expect, test } from 'vitest';
import { letterEnd, letterTitle } from './art/lettering';
import { playedFor } from './playedFor';

test('the closing screen letters "The End" and puts the time played in words', () => {
  expect(letterEnd().path).not.toContain('NaN');
  expect(letterEnd().width).toBeGreaterThan(250);
  expect([20, 125, 4380].map(playedFor)).toEqual(['under a minute', '2 min', '1 h 13 min']);
});
import { escapeAction } from './layers';

test('Esc closes the top layer first', () => {
  expect(escapeAction('paused', 'settings')).toBe('close');
  expect(escapeAction('menu', 'confirm')).toBe('close');
  expect(escapeAction('paused', null)).toBe('resume');
  expect(escapeAction('playing', null)).toBe('pause');
  expect(escapeAction('menu', null)).toBe('none');
  expect(escapeAction('cinematic', null)).toBe('none');
});

test('the title lettering is complete and repeatable', () => {
  const { path, dot, width } = letterTitle();
  expect(path).not.toContain('NaN');
  expect(path).toBe(letterTitle().path);
  expect(width).toBeGreaterThan(300);
  expect(dot[0]).toBeGreaterThan(0);
  expect(dot[0]).toBeLessThan(width);
});

/** WCAG relative luminance of an sRGB colour. */
function luminance([r, g, b]: readonly number[]): number {
  const linear = (v: number) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
  return 0.2126 * linear(r!) + 0.7152 * linear(g!) + 0.0722 * linear(b!);
}

const rgb = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));

function contrast(a: readonly number[], b: readonly number[]): number {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high! + 0.05) / (low! + 0.05);
}

/** A translucent ink wash over the brightest thing the scene can show behind it. */
const over = (ink: string, alpha: number, behind: string) => rgb(ink).map((v, k) => v * alpha + rgb(behind)[k]! * (1 - alpha));

describe('text contrast of at least 4.5:1, with the colours in styles.css', () => {
  const litSnow = '#e9f0fa';

  test.each([
    ['ink on the darkest paper', '#131c42', '#e8d8b4'],
    ['soft ink on the darkest paper', '#3b4366', '#e8d8b4'],
    ['red on the darkest paper', '#9a1f27', '#e8d8b4'],
    ['chosen quality', '#fbf4e2', '#131c42'],
  ])('%s', (_name, text, back) => {
    expect(contrast(rgb(text), rgb(back))).toBeGreaterThanOrEqual(4.5);
  });

  // The thinnest alpha that lies under text in each wash.
  test.each([
    ['menu lines over the vignette', '#f4ead3', '#0a0f2a', 0.72],
    ['hint line over the vignette', '#cfd3e6', '#0a0f2a', 0.72],
    ['objective text', '#f4ead3', '#090d28', 0.76],
    ['objective title', '#f2d98d', '#090d28', 0.76],
    ['counters', '#f4ead3', '#090d28', 0.76],
  ])('%s over lit snow', (_name, text, ink, alpha) => {
    expect(contrast(rgb(text), over(ink, alpha, litSnow))).toBeGreaterThanOrEqual(4.5);
  });
});
