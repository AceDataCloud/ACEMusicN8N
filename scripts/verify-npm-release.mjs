import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";

const source = JSON.parse(await readFile("package.json", "utf8"));
const version = process.env.PACKAGE_VERSION || source.version;
assert.match(version, /^\d+\.\d+\.\d+$/);
assert.equal(version, source.version, "Check out the matching release source");
const expectedSource = process.env.VERSION_SOURCE_SHA || "";
if (expectedSource) assert.match(expectedSource, /^[0-9a-f]{40}$/);
const directory = "artifacts/published";
await mkdir(directory, { recursive: true });
async function get(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
  assert.ok(response.ok, `GET ${url}: HTTP ${response.status}`);
  return response;
}
const registryUrl = `https://registry.npmjs.org/${encodeURIComponent(source.name)}`;
const index = await (await get(`${registryUrl}?verify=${Date.now()}`)).json();
const metadata = index.versions?.[version];
assert.ok(metadata, `Version ${version} is not yet available in the npm index`);
assert.equal(metadata.name, source.name);
assert.equal(metadata.version, version);
assert.equal(new URL(metadata.dist.tarball).origin, "https://registry.npmjs.org");
assert.equal(typeof metadata.gitHead, "string");
if (expectedSource) assert.equal(metadata.gitHead, expectedSource);
assert.ok(metadata.dist.attestations?.url, "npm provenance attestation is missing");
const archive = Buffer.from(await (await get(metadata.dist.tarball)).arrayBuffer());
const integrity = `sha512-${createHash("sha512").update(archive).digest("base64")}`;
assert.equal(integrity, metadata.dist.integrity);
assert.equal(createHash("sha1").update(archive).digest("hex"), metadata.dist.shasum);
const file = `${directory}/package.tgz`;
await writeFile(file, archive);
const files = execFileSync("tar", ["-tzf", file], { encoding: "utf8" }).trim().split("\n");
assert.ok(files.every((path) => path.startsWith("package/") && !path.split("/").includes("..")));
const read = (path) => execFileSync("tar", ["-xOf", file, `package/${path}`], { encoding: "utf8" });
const manifest = JSON.parse(read("package.json"));
assert.equal(manifest.name, source.name);
assert.equal(manifest.version, version);
assert.equal(manifest.n8n.strict, true);
assert.deepEqual(Object.keys(manifest.dependencies || {}), []);
for (const path of [...manifest.n8n.nodes, ...manifest.n8n.credentials])
  assert.ok(files.includes(`package/${path}`), `Missing published entrypoint ${path}`);
const icon = JSON.parse(await readFile("brand-assets.json", "utf8")).icon;
for (const path of ["dist/nodes/AceMusic/icon.png", "dist/nodes/AceMusic/icon.dark.png"]) {
  const bytes = execFileSync("tar", ["-xOf", file, `package/${path}`]);
  assert.equal(createHash("sha256").update(bytes).digest("hex"), icon.sha256);
}
const readme = read("README.md");
for (const text of ["Create API Key", "Manage Keys", "utm_source=npm"])
  assert.ok(readme.includes(text), `Missing onboarding ${text}`);
await writeFile(`${directory}/receipt.json`, `${JSON.stringify({
  checkedAt: new Date().toISOString(), name: source.name, version, registryUrl,
  tarballUrl: metadata.dist.tarball, npmIntegrity: metadata.dist.integrity,
  actualIntegrity: integrity, sha256: createHash("sha256").update(archive).digest("hex"),
  gitHead: metadata.gitHead, provenanceUrl: metadata.dist.attestations.url,
  entrypoints: manifest.n8n,
  limit: "Published npm artifact verification, not n8n official catalog approval or a real service call",
}, null, 2)}\n`);
console.log(`PASS: ${source.name}@${version} registry bytes, source, icons and onboarding`);
