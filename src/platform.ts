// `?platform=mac` or `phone` shows the other layouts in a browser during development
const agent = (import.meta.env.DEV && new URLSearchParams(location.search).get("platform")) || navigator.userAgent;

export const isPhone = /Android|iPhone|iPad|^phone$/.test(agent);
export const isMac = !isPhone && /Macintosh|^mac$/.test(agent);
/** Linux has no share window */
export const canShare = isPhone || isMac || /Windows/.test(agent);
