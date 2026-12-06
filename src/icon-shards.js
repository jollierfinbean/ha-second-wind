// On-demand MDI icons are packed into SHARD_COUNT files (mdi/<n>.json, ~20 kB each) instead of
// one file per icon: ~7400 tiny files would take ~30 MB of disk blocks and be slow to copy.
// Shared by the build (vite-plugin-dashboard.js) and the browser (src/icons.js).

export var SHARD_COUNT = 128;

// "molecule-co2" → "mdiMoleculeCo2", the same as the @mdi/js export names.
export function iconKey(name) {
  return "mdi" + name.split("-").map(function (p) { return p.charAt(0).toUpperCase() + p.slice(1); }).join("");
}

// Stable string hash (djb2) → shard number.
export function shardOf(key) {
  var h = 5381;
  for (var i = 0; i < key.length; i++) h = ((h * 33) ^ key.charCodeAt(i)) >>> 0;
  return h % SHARD_COUNT;
}
