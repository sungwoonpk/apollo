/**
 * A native library or model file cannot be opened from inside app.asar, since the
 * OS sees the archive as one file (errno 20). electron-builder unpacks them beside
 * the archive (asarUnpack, or its own detection of native libraries), so a path
 * built from __dirname or require.resolve is pointed at app.asar.unpacked. A
 * development path has no archive in it and is returned as it is.
 */
export function unpackedPath(path: string): string {
  return path.replace(/([\\/])app\.asar([\\/])/, '$1app.asar.unpacked$2');
}
