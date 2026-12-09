import sharp from "sharp";

// The browser prepares a small JPEG. Decode it again here: API clients are untrusted.
// Re-encoding drops EXIF/GPS, comments, trailing data and original filenames.
const prefix = "data:image/jpeg;base64,";
let decoding = 0;
export async function reportPhoto(input) {
  if (input === undefined) return { image: null };
  const invalid = { error: "Choose a readable JPEG photo under 2 MB.", status: 400 };
  if (typeof input !== "string" || !input.startsWith(prefix) || input.length > 2796230)
    return invalid;
  const data = input.slice(prefix.length);
  if (data.length % 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) return invalid;
  const bytes = Buffer.from(data, "base64");
  if (bytes.length > 2097152 || bytes[0] !== 255 || bytes[1] !== 216 || bytes[2] !== 255)
    return invalid;
  if (decoding >= 4) return { error: "Photo processing is busy. Try again shortly.", status: 503 };
  decoding++;
  try {
    const image = await sharp(bytes, { limitInputPixels: 16000000, failOn: "warning" })
      .rotate()
      .resize(1440, 1440, { fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 84 })
      .toBuffer();
    return image.length <= 2097152 ? { image } : invalid;
  } catch {
    return invalid;
  } finally {
    decoding--;
  }
}
