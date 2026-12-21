/*
 * Unified site service worker for OneSignal Web Push and the PWA cache.
 * OneSignal requires this file at the origin root. Import its official
 * worker first, then the site's cache/offline handlers from sw.js.
 */
importScripts("https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.sw.js");
importScripts("/sw.js");
