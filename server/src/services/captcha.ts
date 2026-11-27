import crypto from 'node:crypto';
import { TtlCache } from '../utils/cache.js';

export interface CaptchaChallenge {
  captchaId: string;
  svg: string;
}

const captchaStore = new TtlCache<string>(3 * 60 * 1000);

const PALETTE = ['#be185d', '#9d174d', '#0369a1', '#6d28d9', '#0f766e', '#b45309'];

function randInt(min: number, max: number): number {
  return crypto.randomInt(min, max + 1);
}

function buildSvg(expression: string): string {
  const width = 136;
  const height = 44;

  const lines: string[] = [];
  for (let i = 0; i < 4; i++) {
    const x1 = randInt(0, 25);
    const y1 = randInt(4, height - 4);
    const cx = randInt(35, width - 35);
    const cy = randInt(2, height - 2);
    const x2 = randInt(width - 25, width);
    const y2 = randInt(4, height - 4);
    const stroke = PALETTE[randInt(0, PALETTE.length - 1)];
    lines.push(
      `<path d="M${x1},${y1} Q${cx},${cy} ${x2},${y2}" fill="none" stroke="${stroke}" stroke-opacity="0.28" stroke-width="1.3"/>`
    );
  }

  const dots: string[] = [];
  for (let i = 0; i < 18; i++) {
    const cx = randInt(4, width - 4);
    const cy = randInt(4, height - 4);
    const r = (randInt(8, 16) / 10).toFixed(1);
    const fill = PALETTE[randInt(0, PALETTE.length - 1)];
    dots.push(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" fill-opacity="0.28"/>`);
  }

  const tokens = expression.split('');
  const step = Math.floor((width - 20) / tokens.length);
  const chars = tokens
    .map((ch, idx) => {
      const x = 12 + idx * step + randInt(-1, 2);
      const y = 29 + randInt(-3, 3);
      const deg = randInt(-12, 12);
      const color = ch === '=' || ch === '?' ? '#64748b' : PALETTE[randInt(0, PALETTE.length - 1)];
      return `<text x="${x}" y="${y}" fill="${color}" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="20" font-weight="700" transform="rotate(${deg} ${x} ${y})">${ch}</text>`;
    })
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <rect width="100%" height="100%" rx="10" fill="#fdf2f8"/>
  ${lines.join('')}
  ${dots.join('')}
  ${chars}
</svg>`;
}

export function createCaptcha(): CaptchaChallenge {
  const isAdd = crypto.randomInt(0, 2) === 0;
  let a: number;
  let b: number;
  let answer: number;
  let op: string;

  if (isAdd) {
    a = randInt(3, 25);
    b = randInt(2, 19);
    answer = a + b;
    op = '+';
  } else {
    a = randInt(10, 30);
    b = randInt(1, a - 1);
    answer = a - b;
    op = '-';
  }

  const expression = `${a}${op}${b}=?`;
  const captchaId = crypto.randomUUID();
  captchaStore.set(captchaId, String(answer));

  return {
    captchaId,
    svg: buildSvg(expression),
  };
}

export function verifyCaptcha(captchaId: string | undefined, answer: string | number | undefined): boolean {
  if (!captchaId || answer === undefined || answer === null) {
    return false;
  }
  const expected = captchaStore.get(captchaId);
  // One-time consumption regardless of match outcome to prevent replay
  captchaStore.delete(captchaId);
  if (!expected) {
    return false;
  }
  const normalized = String(answer).trim();
  return normalized.length > 0 && normalized === expected;
}
