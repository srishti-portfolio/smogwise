import { describe, expect, it } from 'vitest';
import { loadConfig } from './config.js';

describe('loadConfig', () => {
  it('provides safe development defaults', () => {
    const config = loadConfig({});
    expect(config.isProd).toBe(false);
    expect(config.port).toBe(4000);
    expect(config.clientOrigins).toEqual(['http://localhost:5173']);
    expect(config.geminiModel).toBe('gemini-3.5-flash');
    expect(config.geminiFallbackModel).toBe('gemini-3.1-flash-lite');
    expect(Object.isFrozen(config)).toBe(true);
  });

  it('parses comma-separated origins and numeric values', () => {
    const config = loadConfig({ CLIENT_ORIGIN: 'https://a.app, https://b.app ,', PORT: '8080', TRUST_PROXY: 'x' });
    expect(config.clientOrigins).toEqual(['https://a.app', 'https://b.app']);
    expect(config.port).toBe(8080);
    expect(config.trustProxy).toBe(1);
  });

  it('refuses to boot in production with a weak secret', () => {
    expect(() => loadConfig({ NODE_ENV: 'production', JWT_SECRET: 'short', DATABASE_URL: 'x' })).toThrow(
      /JWT_SECRET/,
    );
  });

  it('refuses to boot in production without a database', () => {
    expect(() => loadConfig({ NODE_ENV: 'production', JWT_SECRET: 'x'.repeat(40) })).toThrow(/DATABASE_URL/);
  });

  it('accepts a complete production configuration', () => {
    const config = loadConfig({ NODE_ENV: 'production', JWT_SECRET: 'x'.repeat(40), DATABASE_URL: 'postgres://db' });
    expect(config.isProd).toBe(true);
    expect(config.jwtSecret).toHaveLength(40);
  });
});
