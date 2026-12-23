/**
 * Rostex, for the headers. Its licence is personal use only and does not allow publishing the font, so it is
 * kept out of GitHub (see .gitignore). A copy of the app without the file shows the headers in Zen Dots.
 */
const [url] = Object.values(import.meta.glob<string>('./private/rostex.woff2', { query: '?url', import: 'default', eager: true }))

export function addPrivateFont() {
  if (!url) return
  const font = new FontFace('Rostex', `url(${url}) format("woff2")`, { display: 'swap' })
  document.fonts.add(font)
  void font.load().catch(() => undefined)
}
