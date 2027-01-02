import QRCode from 'qrcode';

/**
 * Generates an instant local PNG data URL for a QR code so thermal printing
 * does not depend on external QR image APIs or network latency.
 */
export async function generateQrDataUrl(text: string, width = 180): Promise<string> {
  const normalized = (text || '').trim();
  if (!normalized) {
    return '';
  }

  return QRCode.toDataURL(normalized, {
    width,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#000000',
      light: '#ffffff',
    },
  });
}
