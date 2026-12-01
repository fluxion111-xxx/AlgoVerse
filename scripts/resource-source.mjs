import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { posix, resolve } from "node:path";
import { fromMarkdown } from "mdast-util-from-markdown";
import { markdownDetails, pdfText, readStructuredBook } from "./resource-formats.mjs";
import { markBindResourcePaths } from "../src/lib/textbookStructure.mjs";

export const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const utf8 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
const safePath = /^[\p{L}\p{M}\p{N}._=/ ()（）、-]+$/u;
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

function absoluteChapterAsset(chapter, url) {
  const path = decodeURIComponent(url);
  if (!safePath.test(path) || path.startsWith("/") || path.split("/").includes("..")) {
    throw new Error("Unsupported image reference in " + chapter);
  }
  return posix.join(posix.dirname(chapter), path);
}

function imageMime(path, bytes) {
  if (/\.png$/i.test(path) && bytes.subarray(0, 8).toString("hex") === "89504e470d0a1a0a") return "image/png";
  if (/\.jpe?g$/i.test(path) && bytes.subarray(0, 3).toString("hex") === "ffd8ff") return "image/jpeg";
  if (/\.gif$/i.test(path) && /^GIF8[79]a/.test(bytes.toString("ascii", 0, 6))) return "image/gif";
  if (/\.webp$/i.test(path) && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  if (/\.ipe$/i.test(path) && /<ipe(?: |>)/.test(bytes.toString("utf8", 0, 2048))) return "application/x-ipe";
  if (/\.drawio$/i.test(path) && /<mxfile(?:\s|>)/.test(bytes.toString("utf8", 0, 2048))) return "application/vnd.jgraph.mxfile";
  if (/\.svg$/i.test(path) && /<svg(?:\s|>)/.test(bytes.toString("utf8", 0, 2048))) return "image/svg+xml";
  if (/\.pdf$/i.test(path) && bytes.subarray(0, 5).toString() === "%PDF-") return "application/pdf";
  throw new Error("Image type mismatch: " + path);
}

export function prepareResource(id, source, directory) {
  if (!source.format && !source.linkOnly && source.kind !== "textbook") throw new Error("Define an approved teaching format");
  const tree = openTree(directory, source.revision);
  const license = tree.read(source.licenseFile ?? "LICENSE");
  if (sha256(license) !== source.licenseSha256) throw new Error("Review the source license again");
  for (const { path, sha256: expected } of source.licenseEvidence ?? []) {
    if (sha256(tree.read(path)) !== expected) throw new Error("Review license evidence: " + path);
  }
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
    const { headings, images: imageReferences } = markdownDetails(body);
    const images = [];
    for (const { url, alt } of imageReferences) {
      if (source.externalImages.includes(url)) {
        imageExceptions.add(url);
        images.push({ reference: url, externalUrl: url, alt });
        continue;
      }
      const asset = absoluteChapterAsset(path, url);
      if (!source.imageDirectories.some(prefix => asset.startsWith(prefix))) {
        throw new Error("Image outside reviewed paths: " + asset);
      }
      const file = addFile(asset, "image");
      images.push({ reference: url, path: asset, sha256: file.sha256, alt });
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
  const { teachingExtras, ...originalMetadata } = metadata;
  const contentHash = sha256(JSON.stringify({
    id, repository, kind, revision, metadata: originalMetadata, subjects,
    chapters: chapters.map(({ path, sha256, title, headings, images, structure }) => structure ?
      [path, sha256, title, headings, images, structure] : source.expectedSections ? [path, sha256, title, headings, images] : [path, sha256]),
    files: attachments.map(({ path, kind, license, sha256 }) => [path, kind, license, sha256]),
  }));
  return { id, repository, kind, revision, metadata, subjects, chapters, files: attachments, contentHash };
}

function prepareReviewedSource(id, source, tree, licenseBytes) {
  const { repository, revision, title, language, originalUrl, editionUrl, credits, license,
    licenseUrl, codeLicense, codeLicenseUrl, format, linkOnly, edition, nonCommercial } = source;
  const files = new Map();
  const externalImages = new Map();
  function addAttachment(path, kind, fileLicense) {
    if (!files.has(path)) {
      const bytes = tree.read(path);
      let mediaType = "text/plain; charset=utf-8";
      if (kind === "image") {
        mediaType = imageMime(path, bytes);
      } else if (kind === "companion" && path.endsWith(".csv")) {
        mediaType = "text/csv; charset=utf-8";
      } else if (kind === "companion" && path.endsWith(".pdf")) {
        if (bytes.subarray(0, 5).toString() !== "%PDF-") throw new Error("Invalid PDF: " + path);
        mediaType = "application/pdf";
      }
      files.set(path, {
        path, kind, bytes, sha256: sha256(bytes),
        mediaType,
        license: fileLicense ?? (kind === "code" ? codeLicense : kind === "image" ? source.imageLicense : license),
      });
    }
    return files.get(path);
  }
  function imageReference(reference, path, chapter) {
    const approved = source.approvedImages;
    if (approved && !Object.hasOwn(approved, path)) {
      const exists = tree.has(path);
      const external = /^https?:\/\//i.test(path);
      const target = exists ? path : chapter;
      const externalUrl = source.imageLinks?.[path] ?? (external ? path :
        repository + "/blob/" + revision + "/" + target.split("/").map(encodeURIComponent).join("/"));
      const entry = { externalUrl, reference, repositoryPath: path,
        reason: exists || external ? "source-link" : "missing-in-revision" };
      externalImages.set(path, entry);
      return entry;
    }
    const linkOnly = source.imageLinks?.[path] ?? (source.unmirroredImages?.includes(path) ?
      repository + "/blob/" + revision + "/" + path.split("/").map(encodeURIComponent).join("/") : null);
    const external = source.imageRepositories?.find(entry => path.startsWith(entry.prefix));
    if (linkOnly || external) {
      const externalUrl = linkOnly ?? external.baseUrl + path.slice(external.prefix.length);
      const entry = { externalUrl, reference, repositoryPath: path };
      externalImages.set(path, entry);
      return entry;
    }
    if (!approved && !source.imageDirectories.some(prefix => path.startsWith(prefix))) throw new Error("Review image path: " + path);
    if (!tree.has(path)) throw new Error("Missing reviewed image: " + path);
    const file = addAttachment(path, "image", approved?.[path]);
    return { reference, path, sha256: file.sha256 };
  }
  const chapters = linkOnly ? [] : readStructuredBook(source, tree, addAttachment, imageReference)
    .map(({ bytes, ...chapter }, position) => ({ ...chapter, position, sha256: sha256(bytes) }));
  if (!linkOnly && !chapters.length) throw new Error("No textbook chapters found");
  for (const path of Object.keys(source.approvedImages ?? {})) {
    if (!files.has(path)) throw new Error("Unused approved image: " + path);
  }
  for (const path of source.codeFiles ?? []) addAttachment(path, "code");
  const codeExtensions = new Set(source.codeExtensions ?? [".c", ".s"]);
  for (const prefix of source.codeDirectories ?? []) {
    for (const path of tree.paths) {
      if (path.startsWith(prefix) && codeExtensions.has(posix.extname(path).toLowerCase())) addAttachment(path, "code");
    }
  }
  for (const path of source.additionalCompanions ?? []) addAttachment(path, "companion");
  for (const dataset of source.datasets ?? []) {
    for (const path of dataset.mirroredFiles ?? []) {
      if (!dataset.license || !dataset.url || !dataset.credits) throw new Error("Review the mirrored dataset: " + path);
      const file = addAttachment(path, "companion", dataset.license);
      if (file.license !== dataset.license) throw new Error("Conflicting dataset license: " + path);
    }
  }
  const licenseText = source.pdfLicensePage ?
    pdfText(licenseBytes, source.pdfLicensePage, source.pdfLicensePage) : utf8.decode(licenseBytes);
  const metadata = {
    title, language, originalUrl, editionUrl, credits, license, licenseUrl,
    licenseText, codeLicense, codeLicenseUrl, format, linkOnly, edition, nonCommercial,
    sourceUrl: repository + "/tree/" + revision,
    imageLicense: source.imageLicense,
    imageExceptions: [...externalImages.values()],
    originalPdf: format === "pdf" ? source.licenseFile : undefined,
    chapterText: format === "pdf" ? "extracted-search-text" : undefined,
    licenseEvidence: source.licenseEvidence,
    rightsNotes: source.rightsNotes,
    datasets: source.datasets,
    teachingExtras: format === "markbind" ? markBindResourcePaths(chapters).flatMap(fragment => {
      if (!tree.has(fragment.path)) return [];
      const bytes = tree.read(fragment.path);
      const body = utf8.decode(bytes);
      return body.trim() ? [{ ...fragment, body, sha256: sha256(bytes) }] : [];
    }) : undefined,
  };
  return makeVersion(id, source, metadata, chapters, [...files.values()]);
}
