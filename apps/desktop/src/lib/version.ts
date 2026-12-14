/** Product version label, derived from package.json via the Vite define. */
export const APP_VERSION = __APP_VERSION__;
export const APP_VERSION_LABEL = APP_VERSION.startsWith('v') ? APP_VERSION : `v${APP_VERSION}`;
