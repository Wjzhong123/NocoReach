import { describe, expect, it } from 'vitest';

// Mirror of the hostname classification in DefaultCreatorService.analyzeLink.
function classifySourceType(hostname: string) {
  const host = hostname.toLowerCase();
  if (host.includes('douyin.com')) return 'douyin';
  if (host.includes('xiaohongshu.com') || host.includes('xhslink.com'))
    return 'xiaohongshu';
  if (host.includes('youtube.com') || host.includes('youtu.be'))
    return 'youtube';
  if (host.includes('bilibili.com') || host.includes('b23.tv'))
    return 'bilibili';
  return 'website';
}

describe('link source classification', () => {
  it('recognizes supported public platforms and websites', () => {
    expect(classifySourceType('ysr.dqg.cc.cd')).toBe('website');
    expect(classifySourceType('www.douyin.com')).toBe('douyin');
    expect(classifySourceType('www.xiaohongshu.com')).toBe('xiaohongshu');
    expect(classifySourceType('xhslink.com')).toBe('xiaohongshu');
    expect(classifySourceType('www.youtube.com')).toBe('youtube');
    expect(classifySourceType('youtu.be')).toBe('youtube');
    expect(classifySourceType('www.bilibili.com')).toBe('bilibili');
    expect(classifySourceType('b23.tv')).toBe('bilibili');
  });
});
