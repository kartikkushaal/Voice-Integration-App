const CACHE_NAME = 'voice-ai-v1';
const STATIC_CACHE = 'static-v1';

// Files to cache immediately
const STATIC_FILES = [
  '/',
  '/manifest.json',
  '/_next/static/css/app/layout.css',
  '/_next/static/css/app/page.css'
];

// Large files to cache on demand
const WASM_FILES = [
  '/models/whisper-base.bin',
  '/models/whisper.wasm',
  '/models/tts-model.bin',
  '/models/tts-config.json'
];

self.addEventListener('install', (event) => {
  console.log('Service Worker installing...');
  event.waitUntil(
    Promise.all([
      // Cache static files immediately
      caches.open(STATIC_CACHE).then((cache) => {
        console.log('Caching static files');
        return cache.addAll(STATIC_FILES);
      }),
      // Pre-fetch and cache WASM files
      caches.open(CACHE_NAME).then((cache) => {
        console.log('Pre-caching WASM files');
        return Promise.all(
          WASM_FILES.map(async (url) => {
            try {
              const response = await fetch(url);
              if (response.ok) {
                await cache.put(url, response);
                console.log(`Cached: ${url}`);
              }
            } catch (error) {
              console.warn(`Failed to cache ${url}:`, error);
            }
          })
        );
      })
    ])
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  console.log('Service Worker activated');
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cacheName) => {
          if (cacheName !== CACHE_NAME && cacheName !== STATIC_CACHE) {
            console.log('Deleting old cache:', cacheName);
            return caches.delete(cacheName);
          }
        })
      );
    })
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  // Handle API calls - always go to network
  if (event.request.url.includes('/api/') || event.request.url.includes('api.openai.com')) {
    event.respondWith(fetch(event.request));
    return;
  }

  // Handle static files and WASM
  event.respondWith(
    caches.match(event.request).then((response) => {
      if (response) {
        return response;
      }
      
      return fetch(event.request);
    })
  );
});