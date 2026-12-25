import { createHash } from 'node:crypto';

export type StoryboardScene = {
  index: number;
  heading: string;
  durationSec: number;
  visual: string;
  narration: string;
  onScreenText: string;
  captionText: string;
  emphasisWords: string[];
  motionHint: string;
  sourceLine: string;
};

export type CaptionSegment = {
  index: number;
  startSec: number;
  endSec: number;
  text: string;
  emphasisWords: string[];
  kind: 'hook' | 'body' | 'cta';
};

export type MotionLayer = {
  sceneIndex: number;
  layerKind:
    | 'title-card'
    | 'quote-card'
    | 'kinetic-text'
    | 'counter-card'
    | 'closing-card';
  text: string;
  emphasisWords: string[];
  startSec: number;
  durationSec: number;
  transition: 'fade-up' | 'slide-in' | 'count-up' | 'typewriter';
  easing: 'spring' | 'ease-out';
  backgroundStyle: string;
  safeArea: string;
};

const CJK_CHARS = /[\u4e00-\u9fff]/;

export function computeScriptHash(script: string): string {
  return createHash('sha256').update(script, 'utf8').digest('hex');
}

export function cleanInline(text: string): string {
  return text
    .replace(/^#+\s*/, '')
    .replace(/^[-*+]\s+/, '')
    .replace(/^\d+[.)]\s+/, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[*_`~]/g, '')
    .trim();
}

export function extractEmphasis(text: string, limit = 3): string[] {
  const candidates: string[] = [];
  for (const match of text.matchAll(/\d+(?:\.\d+)?%?|[￥¥]\s?\d+/g)) {
    candidates.push(match[0]);
  }
  const bracketed =
    text.match(/「[^」]{2,12}」|“[^”]{2,12}”|「[^」]{2,12}」/g) || [];
  for (const item of bracketed) candidates.push(item.replace(/[「」“”]/g, ''));
  const tokens = text
    .replace(/[^\u4e00-\u9fffA-Za-z0-9]+/g, ' ')
    .split(' ')
    .filter(
      (token) =>
        token.length >= (CJK_CHARS.test(token) ? 2 : 4) && token.length <= 8,
    );
  for (const token of tokens) {
    if (!candidates.includes(token)) candidates.push(token);
  }
  return candidates.slice(0, limit);
}

function splitSourceLines(
  script: string,
): Array<{ heading: string; line: string }> {
  const lines = script
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const result: Array<{ heading: string; line: string }> = [];
  let heading = '';
  for (const line of lines) {
    if (/^#{1,3}\s/.test(line)) {
      heading = cleanInline(line);
      continue;
    }
    const cleaned = cleanInline(line);
    if (cleaned) result.push({ heading, line: cleaned });
  }
  return result.slice(0, 24);
}

function inferMotion(heading: string, line: string): MotionLayer['layerKind'] {
  const combined = heading + ' ' + line;
  if (/数据|数字|增长|百分|%|元|销量|转化|成本|客单/.test(combined)) {
    return 'counter-card';
  }
  if (/金句|观点|认知|记住|真相|核心|一句/.test(combined)) {
    return 'quote-card';
  }
  if (/结尾|行动|关注|下单|私信|预约|CTA|领取/.test(combined)) {
    return 'closing-card';
  }
  if (/开场|钩子|痛点|别|为什么|竟然/.test(combined)) {
    return 'title-card';
  }
  return 'kinetic-text';
}

export function buildStoryboardFromScript(
  script: string,
  durationSec: number,
  ratio: string,
): StoryboardScene[] {
  const total = Math.max(15, Math.min(1800, Math.round(durationSec || 60)));
  const items = splitSourceLines(script);
  const fallback = cleanInline(script) || '未命名视频主题';
  const source = items.length
    ? items
    : [{ heading: fallback, line: fallback }].slice(0, 12);
  const weights = source.map((item) => Math.max(12, item.line.length));
  const weightSum = weights.reduce((sum, w) => sum + w, 0);
  const rawDurations = weights.map((w) => (w / weightSum) * total);
  const durations = rawDurations.map((d) => Math.max(3, Math.round(d)));
  const diff = total - durations.reduce((sum, d) => sum + d, 0);
  durations[0] = Math.max(3, durations[0] + diff);

  return source.map((item, idx) => {
    const kind = inferMotion(item.heading, item.line);
    const sceneDuration = durations[idx];
    const onScreenText =
      item.heading && item.heading !== item.line
        ? item.heading.slice(0, 32)
        : item.line.slice(0, 24);
    const motionHint =
      kind === 'counter-card'
        ? 'Remotion-style spring count-up for numeric tokens; hold final value for 1.5s.'
        : kind === 'quote-card'
          ? 'Remotion-style oversized quote card, emphasis words highlighted in accent color.'
          : kind === 'closing-card'
            ? 'Centered call-to-action card with subtle pulse and clean fade-out.'
            : kind === 'title-card'
              ? 'HyperFrames-style scene frame with fast fade-up title and kinetic subtitle.'
              : 'HyperFrames-style scene frame with staggered line reveal; re-render only this scene on edit.';
    return {
      index: idx + 1,
      heading: item.heading || '开场钩子',
      durationSec: sceneDuration,
      visual:
        ratio === '16:9'
          ? 'Horizontal brand backdrop with left-aligned typography and product cutout area.'
          : 'Vertical 9:16 safe-area layout with top hook banner and lower-third caption zone.',
      narration: item.line,
      onScreenText,
      captionText: item.line,
      emphasisWords: extractEmphasis(item.line),
      motionHint,
      sourceLine: item.line,
    };
  });
}

export function buildCaptionsFromScenes(
  scenes: StoryboardScene[],
  durationSec: number,
): CaptionSegment[] {
  let cursor = 0;
  return scenes.map((scene, idx) => {
    const startSec = cursor;
    cursor =
      idx === scenes.length - 1
        ? durationSec
        : Math.min(durationSec, cursor + scene.durationSec);
    return {
      index: idx + 1,
      startSec,
      endSec: Math.max(startSec + 1, cursor),
      text: scene.captionText || scene.narration,
      emphasisWords: scene.emphasisWords,
      kind: idx === 0 ? 'hook' : idx === scenes.length - 1 ? 'cta' : 'body',
    };
  });
}

export function buildMotionFromScenes(
  scenes: StoryboardScene[],
): MotionLayer[] {
  let cursor = 0;
  return scenes.map((scene) => {
    const kind = inferMotion(scene.heading, scene.narration);
    const layer: MotionLayer = {
      sceneIndex: scene.index,
      layerKind: kind,
      text: scene.onScreenText || scene.narration,
      emphasisWords: scene.emphasisWords,
      startSec: cursor,
      durationSec: scene.durationSec,
      transition:
        kind === 'counter-card'
          ? 'count-up'
          : kind === 'quote-card'
            ? 'fade-up'
            : kind === 'closing-card'
              ? 'fade-up'
              : 'slide-in',
      easing: kind === 'counter-card' ? 'ease-out' : 'spring',
      backgroundStyle: 'brand-clean-light-card with high-contrast dark text',
      safeArea: '9:16 safe area (top 14%, bottom 22% reserved for platform UI)',
    };
    cursor += scene.durationSec;
    return layer;
  });
}

export function parseJsonArray<T>(value: string | null): T[] {
  if (!value) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}
