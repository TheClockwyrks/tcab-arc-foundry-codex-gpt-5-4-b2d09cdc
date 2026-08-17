const urls = import.meta.glob("../assets/**/*", {
  eager: true,
  import: "default",
  query: "?url",
}) as Record<string, string>;

const jsons = import.meta.glob("../assets/**/*.json", {
  eager: true,
  import: "default",
}) as Record<string, unknown>;

function key(path: string) {
  return path.replace("../assets/", "");
}

export const assetUrls = Object.fromEntries(Object.entries(urls).map(([k, v]) => [key(k), v]));
export const assetJson = Object.fromEntries(Object.entries(jsons).map(([k, v]) => [key(k), v]));

export function assetUrl(path: string) {
  return assetUrls[path] ?? "";
}

export function assetFrames(prefix: string) {
  return Object.keys(assetUrls)
    .filter((k) => k.startsWith(prefix))
    .sort()
    .map((k) => assetUrls[k]);
}

export function particleSystem(path: string) {
  return assetJson[path] as object | undefined;
}
