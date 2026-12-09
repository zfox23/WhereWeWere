import { describe, expect, it } from 'vitest';
import { normalizeServiceUrl } from '../../src/services/serviceUrl';
import { safeImageType } from '../../src/services/immich';

describe('normalizeServiceUrl', () => {
  it('keeps plain http(s) bases, LAN ones included, without a trailing slash', () => {
    expect(normalizeServiceUrl('https://photos.example.com/')).toBe('https://photos.example.com');
    expect(normalizeServiceUrl(' http://192.168.1.20:2283 ')).toBe('http://192.168.1.20:2283');
    expect(normalizeServiceUrl('http://immich:2283')).toBe('http://immich:2283');
    expect(normalizeServiceUrl('https://example.com/immich/')).toBe('https://example.com/immich');
    expect(normalizeServiceUrl('HTTPS://Example.COM/x')).toBe('https://example.com/x');
  });

  it('refuses anything that could steer the appended API path, or isn’t http(s)', () => {
    for (const bad of [
      'http://internal-host/admin?x=',
      'http://internal-host/admin?',
      'http://host/#frag',
      'http://user:pass@host',
      'http://user@host',
      'javascript:alert(1)',
      'file:///etc/passwd',
      'ftp://host',
      'host-without-scheme',
      'http://exa mple.com',
      '',
      '   ',
      null,
      42,
    ]) {
      expect(normalizeServiceUrl(bad), String(bad)).toBeNull();
    }
  });
});

describe('safeImageType', () => {
  it('passes plain raster types and drops parameters', () => {
    expect(safeImageType('image/jpeg')).toBe('image/jpeg');
    expect(safeImageType('Image/WEBP; charset=binary')).toBe('image/webp');
  });

  it('refuses SVG, HTML and anything missing', () => {
    for (const bad of ['image/svg+xml', 'text/html', 'application/octet-stream', '', null, undefined]) {
      expect(safeImageType(bad), String(bad)).toBeNull();
    }
  });
});
