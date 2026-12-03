import { VALIDATION_LIMITS } from '../types';

export async function compressImageToDataUrl(file: File): Promise<string> {
  const imageBitmapUrl = URL.createObjectURL(file);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Não foi possível ler a imagem selecionada.'));
      el.src = imageBitmapUrl;
    });

    const maxWidth = 820;
    const maxHeight = 640;
    let { width, height } = img;

    const scale = Math.min(1, maxWidth / width, maxHeight / height);
    width = Math.max(1, Math.round(width * scale));
    height = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Falha ao processar imagem no navegador.');
    }

    ctx.drawImage(img, 0, 0, width, height);

    const qualities = [0.74, 0.58, 0.42];
    for (const quality of qualities) {
      const dataUrl = canvas.toDataURL('image/jpeg', quality);
      if (dataUrl.length <= VALIDATION_LIMITS.MAX_PHOTO_DATA_CHARS) {
        return dataUrl;
      }
    }

    throw new Error('A imagem excede o limite de armazenamento mesmo após compressão. Escolha outra foto.');
  } finally {
    URL.revokeObjectURL(imageBitmapUrl);
  }
}
