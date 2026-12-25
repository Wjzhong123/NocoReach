import { describe, expect, it } from 'vitest';

import {
  assertPublicLinkUrl,
  isPrivateIp,
} from '../../server/services/link-fetch.js';

describe('link-fetch SSRF guard', () => {
  it('blocks private and special-purpose IP addresses', () => {
    for (const ip of [
      '127.0.0.1',
      '0.0.0.0',
      '10.0.0.1',
      '172.16.0.1',
      '192.168.1.210',
      '169.254.169.254',
      '100.64.0.1',
      '::1',
      'fc00::1',
      'fd00::1',
      'fe80::1',
      '::ffff:127.0.0.1',
    ]) {
      expect(isPrivateIp(ip)).toBe(true);
    }
    expect(isPrivateIp('8.8.8.8')).toBe(false);
  });

  it('rejects localhost, private IPs and unsupported schemes', async () => {
    await expect(assertPublicLinkUrl('http://localhost')).rejects.toThrow(
      'PRIVATE_URL',
    );
    await expect(assertPublicLinkUrl('http://192.168.1.210')).rejects.toThrow(
      'PRIVATE_URL',
    );
    await expect(
      assertPublicLinkUrl('http://169.254.169.254/latest/meta-data/'),
    ).rejects.toThrow('PRIVATE_URL');
    await expect(assertPublicLinkUrl('file:///etc/passwd')).rejects.toThrow(
      'INVALID_URL',
    );
    await expect(
      assertPublicLinkUrl('http://user:pass@example.com/'),
    ).rejects.toThrow('INVALID_URL');
  });
});
