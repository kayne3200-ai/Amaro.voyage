/**
 * Compresses an uploaded image (e.g., Wave/Mobile Money payment screenshot)
 * client-side to a JPEG Data URL under ~300 KB for reliable Firestore / API persistence.
 */
export async function compressReceiptImageToDataUrl(
  file: File,
  maxDimension = 1024,
  maxBytes = 280_000
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Veuillez sélectionner une image (PNG, JPG ou WebP).');
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Impossible de lire cette capture d’écran.'));
      el.src = objectUrl;
    });

    const scale = Math.min(1, maxDimension / Math.max(img.width || 1, img.height || 1));
    const width = Math.max(1, Math.round((img.width || 1) * scale));
    const height = Math.max(1, Math.round((img.height || 1) * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Traitement d’image indisponible sur cet appareil.');
    }
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    let quality = 0.82;
    let dataUrl = canvas.toDataURL('image/jpeg', quality);
    while (dataUrl.length > maxBytes && quality > 0.35) {
      quality = Math.max(0.35, quality - 0.12);
      dataUrl = canvas.toDataURL('image/jpeg', quality);
    }
    if (dataUrl.length > 420_000) {
      throw new Error('Capture d’écran trop lourde même après compression. Choisissez une image plus petite.');
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
