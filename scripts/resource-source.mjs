import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { posix, resolve } from "node:path";
import { fromMarkdown } from "mdast-util-from-markdown";
import { readStructuredBook } from "./resource-formats.mjs";

export const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const utf8 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
const safePath = /^[\p{L}\p{M}\p{N}._/-]+$/u;
const maximumBlobSize = 8 * 1024 * 1024;

function openTree(directory, revision) {
  if (!/^[a-f0-9]{40}$/.test(revision)) throw new Error("Full Git commit required");
  const git = (...args) => execFileSync("git", ["--no-replace-objects", "--git-dir", resolve(directory), ...args], {
    maxBuffer: maximumBlobSize, windowsHide: true,
  });
  if (git("cat-file", "-t", revision).toString().trim() !== "commit") {
    throw new Error("Expected a pinned Git commit");
  }
  const blobs = new Map();
  for (const line of git("ls-tree", "-rlz", revision).toString().split("\0").filter(Boolean)) {
    const match = /^100(?:644|755) blob ([a-f0-9]{40}) +(\d+)\t(.+)$/.exec(line);
    if (match) blobs.set(match[3], { hash: match[1], size: Number(match[2]) });
  }
  return {
    paths: [...blobs.keys()],
    has: (path) => blobs.has(path),
    read(path) {
      if (!safePath.test(path) || path.split("/").some(part => ["", ".", ".."].includes(part))) {
        throw new Error("Unsafe repository path");
      }
      const blob = blobs.get(path);
      if (!blob || blob.size > maximumBlobSize) throw new Error("Missing or oversized file: " + path);
      const bytes = git("cat-file", "blob", blob.hash);
      if (bytes.length !== blob.size) throw new Error("Blob size mismatch: " + path);
      return bytes;
    },
  };
}

function walk(node, visit) {
  visit(node);
  for (const child of node.children ?? []) walk(child, visit);
}

function plainText(node) {
  if (typeof node.value === "string") return node.value;
  return (node.children ?? []).map(plainText).join("");
}

function absoluteChapterAsset(chapter, url) {
  const path = decodeURIComponent(url);
  if (!safePath.test(path) || path.startsWith("/") || path.split("/").includes("..")) {
    throw new Error("Unsupported image reference in " + chapter);
  }
  return posix.join(posix.dirname(chapter), path);
}

function imageMime(path, bytes) {
  if (path.endsWith(".png") && bytes.subarray(0, 8).toString("hex") === "89504e470d0a1a0a") return "image/png";
  if (/\.jpe?g$/i.test(path) && bytes.subarray(0, 3).toString("hex") === "ffd8ff") return "image/jpeg";
  if (/\.gif$/i.test(path) && /^GIF8[79]a/.test(bytes.toString("ascii", 0, 6))) return "image/gif";
  if (/\.ipe$/i.test(path) && /<ipe(?: |>)/.test(bytes.toString("utf8", 0, 2048))) return "application/x-ipe";
  if (/\.svg$/i.test(path) && /<svg(?:\s|>)/.test(bytes.toString("utf8", 0, 2048))) return "image/svg+xml";
  throw new Error("Image type mismatch: " + path);
}

export function prepareResource(id, source, directory) {
  if (source.kind !== "textbook" && !source.linkOnly) throw new Error("This adapter requires a complete textbook");
  const tree = openTree(directory, source.revision);
  const license = tree.read(source.licenseFile ?? "LICENSE");
  if (sha256(license) !== source.licenseSha256) throw new Error("Review the source license again");
  if (source.format || source.linkOnly) return prepareReviewedSource(id, source, tree, license);
  const summary = utf8.decode(tree.read("SUMMARY.md"));
  const chapterPaths = [...summary.matchAll(/^\s*\*\s+\[[^\]]+\]\(([^)]+\.md)\)\s*$/gm)].map(match => match[1]);
  if (chapterPaths.length === 0 || chapterPaths.length !== fromMarkdown(summary).children
    .filter(node => node.type === "list").flatMap(node => node.children).length) {
    throw new Error("The upstream table of contents did not parse completely");
  }
  chapterPaths.push(...source.extraChapters);
  if (new Set(chapterPaths).size !== chapterPaths.length) throw new Error("Duplicate chapter path");

  const files = new Map();
  const imageExceptions = new Set();
  function addFile(path, kind) {
    if (!files.has(path)) {
      const bytes = tree.read(path);
      files.set(path, {
        path, kind, bytes, sha256: sha256(bytes),
        mediaType: kind === "image" ? imageMime(path, bytes) : "text/plain; charset=utf-8",
        license: kind === "code" ? source.codeLicense : source.license,
      });
    }
    return files.get(path);
  }

  const chapters = chapterPaths.map((path, position) => {
    const bytes = tree.read(path);
    const body = utf8.decode(bytes);
    const headings = [];
    const images = [];
    const imageReferences = [];
    const definitions = new Map();
    walk(fromMarkdown(body), node => {
      if (node.type === "heading") headings.push({ level: node.depth, title: plainText(node) });
      if (node.type === "image" || node.type === "imageReference") imageReferences.push(node);
      if (node.type === "definition" && !definitions.has(node.identifier)) definitions.set(node.identifier, node.url);
    });
    for (const node of imageReferences) {
      const url = node.type === "image" ? node.url : definitions.get(node.identifier);
      if (source.externalImages.includes(url)) {
        imageExceptions.add(url);
        images.push({ reference: url, externalUrl: url, alt: node.alt });
        continue;
      }
      const asset = absoluteChapterAsset(path, url);
      if (!source.imageDirectories.some(prefix => asset.startsWith(prefix))) {
        throw new Error("Image outside reviewed paths: " + asset);
      }
      const file = addFile(asset, "image");
      images.push({ reference: url, path: asset, sha256: file.sha256, alt: node.alt });
    }
    if (!headings[0]?.title.trim() || !body.trim()) throw new Error("Incomplete chapter: " + path);
    return { path, position, title: headings[0].title, body, sha256: sha256(bytes), headings, images };
  });
  for (const path of tree.paths) {
    if (path.startsWith(source.codeDirectory) && /\.(py|txt|data)$/.test(path)) {
      addFile(path, path.endsWith(".py") ? "code" : "companion");
    }
  }
  if (tree.paths.includes("poem.txt")) addFile("poem.txt", "companion");

  const { repository, title, language, revision, originalUrl, editionUrl, credits, licenseUrl,
    codeLicense, codeLicenseUrl } = source;
  const metadata = {
    title, language, originalUrl, editionUrl, credits, licenseUrl, codeLicense, codeLicenseUrl,
    license: source.license, licenseText: utf8.decode(license), sourceUrl: repository + "/tree/" + revision,
    imageExceptions: [...imageExceptions],
  };
  return makeVersion(id, source, metadata, chapters, [...files.values()]);
}

function makeVersion(id, source, metadata, chapters, attachments) {
  const { repository, kind, revision, subjects } = source;
  const contentHash = sha256(JSON.stringify({
    id, repository, kind, revision, metadata, subjects,
    chapters: chapters.map(({ path, sha256 }) => [path, sha256]),
    files: attachments.map(({ path, kind, license, sha256 }) => [path, kind, license, sha256]),
  }));
  return { id, repository, kind, revision, metadata, subjects, chapters, files: attachments, contentHash };
}

function prepareReviewedSource(id, source, tree, licenseBytes) {
  const { repository, revision, title, language, originalUrl, editionUrl, credits, license,
    licenseUrl, codeLicense, codeLicenseUrl, format, linkOnly, edition } = source;
  const files = new Map();
  const externalImages = new Map();
  function addAttachment(path, kind) {
    if (!files.has(path)) {
      const bytes = tree.read(path);
      files.set(path, {
        path, kind, bytes, sha256: sha256(bytes),
        mediaType: kind === "image" ? imageMime(path, bytes) : "text/plain; charset=utf-8",
        license: kind === "code" ? codeLicense : kind === "image" ? source.imageLicense : license,
      });
    }
    return files.get(path);
  }
  function imageReference(reference, path) {
    const linkOnly = source.imageLinks?.[path] ?? (source.unmirroredImages?.includes(path) ?
      repository + "/blob/" + revision + "/" + path.split("/").map(encodeURIComponent).join("/") : null);
    const external = source.imageRepositories?.find(entry => path.startsWith(entry.prefix));
    if (linkOnly || external) {
      const externalUrl = linkOnly ?? external.baseUrl + path.slice(external.prefix.length);
      const entry = { externalUrl, reference, repositoryPath: path };
      externalImages.set(path, entry);
      return entry;
    }
    if (!source.imageDirectories.some(prefix => path.startsWith(prefix))) throw new Error("Review image path: " + path);
    if (!tree.has(path)) throw new Error("Missing reviewed image: " + path);
    const file = addAttachment(path, "image");
    return { reference, path, sha256: file.sha256 };
  }
  const chapters = linkOnly ? [] : readStructuredBook(source, tree, addAttachment, imageReference)
    .map(({ bytes, ...chapter }, position) => ({ ...chapter, position, sha256: sha256(bytes) }));
  if (!linkOnly && !chapters.length) throw new Error("No textbook chapters found");
  const metadata = {
    title, language, originalUrl, editionUrl, credits, license, licenseUrl,
    licenseText: utf8.decode(licenseBytes), codeLicense, codeLicenseUrl, format, linkOnly, edition,
    sourceUrl: repository + "/tree/" + revision,
    imageLicense: source.imageLicense,
    imageExceptions: [...externalImages.values()],
  };
  return makeVersion(id, source, metadata, chapters, [...files.values()]);
}
