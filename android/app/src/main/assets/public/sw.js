/**
 * Copyright 2018 Google Inc. All Rights Reserved.
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *     http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// If the loader is already loaded, just stop.
if (!self.define) {
  let registry = {};

  // Used for `eval` and `importScripts` where we can't get script URL by other means.
  // In both cases, it's safe to use a global var because those functions are synchronous.
  let nextDefineUri;

  const singleRequire = (uri, parentUri) => {
    uri = new URL(uri + ".js", parentUri).href;
    return registry[uri] || (
      
        new Promise(resolve => {
          if ("document" in self) {
            const script = document.createElement("script");
            script.src = uri;
            script.onload = resolve;
            document.head.appendChild(script);
          } else {
            nextDefineUri = uri;
            importScripts(uri);
            resolve();
          }
        })
      
      .then(() => {
        let promise = registry[uri];
        if (!promise) {
          throw new Error(`Module ${uri} didn’t register its module`);
        }
        return promise;
      })
    );
  };

  self.define = (depsNames, factory) => {
    const uri = nextDefineUri || ("document" in self ? document.currentScript.src : "") || location.href;
    if (registry[uri]) {
      // Module is already loading or loaded.
      return;
    }
    let exports = {};
    const require = depUri => singleRequire(depUri, uri);
    const specialDeps = {
      module: { uri },
      exports,
      require
    };
    registry[uri] = Promise.all(depsNames.map(
      depName => specialDeps[depName] || require(depName)
    )).then(deps => {
      factory(...deps);
      return exports;
    });
  };
}
define(['./workbox-afac4cd2'], (function (workbox) { 'use strict';

  self.skipWaiting();
  workbox.clientsClaim();
  /**
   * The precacheAndRoute() method efficiently caches and responds to
   * requests for URLs in the manifest.
   * See https://goo.gl/S9QRab
   */
  workbox.precacheAndRoute([{
    "url": "registerSW.js",
    "revision": "1872c500de691dce40960bb85481de07"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "669b0dd649d369e86b3256237f845c4c"
  }, {
    "url": "pwa-512x512.png",
    "revision": "93a6b29e6d3e81bccfe5819400399316"
  }, {
    "url": "pwa-192x192.png",
    "revision": "a4958ece11083ae414a4910522d32cb8"
  }, {
    "url": "index.html",
    "revision": "138cfc64417f799c9414c0703c958eba"
  }, {
    "url": "icon.svg",
    "revision": "01a5ecc87c74727dcac5620430040004"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "7fbf18444d7ad04969f446e61a22f6f9"
  }, {
    "url": "assets/index-C0EHJ7Yi.js",
    "revision": null
  }, {
    "url": "assets/index-B3NuER5j.css",
    "revision": null
  }, {
    "url": "assets/bookmarkWorker-TmRBngDr.js",
    "revision": null
  }, {
    "url": "assets/aistudio/screenshot_3_c7520d38.png",
    "revision": null
  }, {
    "url": "assets/aistudio/screenshot_2_dc2b8254.png",
    "revision": null
  }, {
    "url": "assets/aistudio/screenshot_1_a6705075.png",
    "revision": null
  }, {
    "url": "assets/aistudio/bookmarks_exemple_2_56745624.html",
    "revision": null
  }, {
    "url": "apple-touch-icon.png",
    "revision": "7fbf18444d7ad04969f446e61a22f6f9"
  }, {
    "url": "icon.svg",
    "revision": "01a5ecc87c74727dcac5620430040004"
  }, {
    "url": "pwa-192x192.png",
    "revision": "a4958ece11083ae414a4910522d32cb8"
  }, {
    "url": "pwa-512x512.png",
    "revision": "93a6b29e6d3e81bccfe5819400399316"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "669b0dd649d369e86b3256237f845c4c"
  }, {
    "url": "manifest.webmanifest",
    "revision": "23671b8d7d605fc9e9b4fb1e2930e888"
  }], {});
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(new workbox.NavigationRoute(workbox.createHandlerBoundToURL("index.html")));
  workbox.registerRoute(/^https:\/\/fonts\.googleapis\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "google-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/^https:\/\/fonts\.gstatic\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "gstatic-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');

}));
