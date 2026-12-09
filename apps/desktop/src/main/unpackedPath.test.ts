import { describe, expect, it } from 'vitest';
import { unpackedPath } from './unpackedPath';

/** A packaged app builds paths inside app.asar, which the OS cannot open (sqlite-vec, the voice and embedding models). */
describe('unpackedPath', () => {
  it('points a macOS path inside app.asar at app.asar.unpacked', () => {
    expect(unpackedPath('/Applications/Apollo.app/Contents/Resources/app.asar/node_modules/sqlite-vec-darwin-arm64/vec0.dylib')).toBe(
      '/Applications/Apollo.app/Contents/Resources/app.asar.unpacked/node_modules/sqlite-vec-darwin-arm64/vec0.dylib',
    );
  });

  it('does the same for a Windows path', () => {
    expect(unpackedPath('C:\\Users\\sam\\AppData\\Local\\Programs\\Apollo\\resources\\app.asar\\node_modules\\sqlite-vec-windows-x64\\vec0.dll')).toBe(
      'C:\\Users\\sam\\AppData\\Local\\Programs\\Apollo\\resources\\app.asar.unpacked\\node_modules\\sqlite-vec-windows-x64\\vec0.dll',
    );
  });

  it('leaves a development path alone', () => {
    const dev = '/Users/sam/apollo/node_modules/sqlite-vec-darwin-arm64/vec0.dylib';
    expect(unpackedPath(dev)).toBe(dev);
  });

  it('does not touch a folder that merely starts with app.asar', () => {
    expect(unpackedPath('/x/app.asar.unpacked/node_modules/a.dylib')).toBe('/x/app.asar.unpacked/node_modules/a.dylib');
  });
});
