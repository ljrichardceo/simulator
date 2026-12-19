self.addEventListener("install", event => {
   console.log("Simulator service worker installed");
});
self.addEventListener("activate", event => {
   console.log("Simulator service worker activated");
});