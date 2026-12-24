import { toCanvas } from 'qrcode';

/**
 * Desenha o QR Code do payload em um canvas local. Nenhum dado sai do
 * navegador e nenhuma requisição é feita.
 */
export async function drawQrCode(canvas: HTMLCanvasElement, payload: string): Promise<void> {
  await toCanvas(canvas, payload, {
    errorCorrectionLevel: 'M',
    margin: 2,
    width: 280,
    color: {
      dark: '#0b1220',
      light: '#ffffff',
    },
  });
}
