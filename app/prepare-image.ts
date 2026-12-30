// Keep the original 6 MB selection limit while fitting uploads into a Vercel Function.
// Large photos are downsized in the organizer's browser before transmission.
export async function preparePhoto(file: File): Promise<Blob> {
  if (file.size > 6_000_000) throw new Error("Choose a photo up to 6 MB.");
  if (file.size <= 4_000_000) return file;
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type))
    throw new Error("Use a JPG, PNG or WebP photo.");
  const photo = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Choose a photo under 4 MB.");
    for (const side of [2200, 1600, 1200]) {
      const scale = Math.min(1, side / Math.max(photo.width, photo.height));
      canvas.width = Math.max(1, Math.round(photo.width * scale));
      canvas.height = Math.max(1, Math.round(photo.height * scale));
      ctx.drawImage(photo, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/webp", 0.9),
      );
      if (blob && blob.size <= 4_000_000) return blob;
    }
    throw new Error("Choose a photo under 4 MB.");
  } finally {
    photo.close();
  }
}
