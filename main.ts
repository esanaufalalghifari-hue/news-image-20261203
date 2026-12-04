// News-image entry: the picture is entry.png beside this file. The program
// copies it to /output/entry.png (or $MAKEFUN_OUTPUT_DIR outside the grader).
// It draws nothing and fetches nothing: the picture was made beforehand and
// ships in the repository, so both graded runs write identical bytes.

import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here: string = dirname(fileURLToPath(import.meta.url));
const source: string = join(here, "entry.png");
const outDir: string = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
const target: string = join(outDir, "entry.png");

if (!existsSync(source)) {
  console.error(`entry.png not found beside main.ts (${source})`);
  process.exit(1);
}
mkdirSync(outDir, { recursive: true });
copyFileSync(source, target);
const bytes: number = statSync(target).size;
console.log(`copied entry.png (${bytes} bytes) to ${target}`);

// Local echo of the gate's picture limits (1 MiB, 1024x1024, PNG or JPEG):
// the gate itself still refuses a picture past them, but a warning here
// shows it before submission instead of after. This reads only the first
// bytes of the file, so it stays cheap on a 512 MB sandbox.
for (const problem of checkPicture(source)) console.error(problem);

function checkPicture(path: string): string[] {
  const problems: string[] = [];
  const data: Buffer = readFileSync(path);
  if (data.length > 1048576) {
    problems.push(`picture over 1 MiB: ${data.length} bytes`);
  }
  const size: { width: number; height: number } | null = pictureSize(data);
  if (size === null) {
    problems.push("picture is neither a PNG nor a JPEG");
  } else if (size.width > 1024 || size.height > 1024) {
    problems.push(`picture too large: ${size.width}x${size.height} pixels (max 1024x1024)`);
  }
  return problems;
}

// Width and height from a PNG IHDR chunk or a JPEG frame header, else null.
function pictureSize(b: Buffer): { width: number; height: number } | null {
  const pngMagic: number[] = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  const isPng: boolean =
    b.length >= 24 &&
    pngMagic.every((v, i) => b[i] === v) &&
    b.toString("ascii", 12, 16) === "IHDR";
  if (isPng) return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
  if (b.length < 3 || b[0] !== 0xff || b[1] !== 0xd8 || b[2] !== 0xff) return null;
  // Walk the JPEG segments to the first start-of-frame marker.
  let at: number = 2;
  while (at + 9 <= b.length && b[at] === 0xff) {
    const marker: number = b[at + 1]!;
    if (marker === 0xff) {
      at += 1;
      continue;
    }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd9)) {
      at += 2;
      continue;
    }
    const segLen: number = b.readUInt16BE(at + 2);
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { height: b.readUInt16BE(at + 5), width: b.readUInt16BE(at + 7) };
    }
    at += 2 + segLen;
  }
  return null;
}
