import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import { env } from '../env';

export interface PosterZone {
  code: string;
  name: string;
  floor: number;
  mapX: number;
  mapY: number;
}

export function zonePublicUrl(zoneCode: string, baseUrl: string = env.publicWebUrl): string {
  return `${baseUrl.replace(/\/$/, '')}/r/${zoneCode}`;
}

export async function buildPosterPdf(
  buildingName: string,
  floor: number,
  zones: PosterZone[],
  baseUrl: string = env.publicWebUrl
): Promise<Buffer> {
  const items = await Promise.all(
    zones.map(async (zone) => ({
      ...zone,
      url: zonePublicUrl(zone.code, baseUrl),
      qr: await QRCode.toBuffer(zonePublicUrl(zone.code, baseUrl), {
        width: 400,
        margin: 1,
        color: { dark: '#0a0a0b', light: '#ffffff' },
      }),
    }))
  );

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 0 });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk) => chunks.push(chunk as Buffer));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    // A4 = 595 x 842 pt. 2 x 2 posters per page.
    const cellW = 595 / 2;
    const cellH = 842 / 2;

    items.forEach((item, index) => {
      const pageIndex = Math.floor(index / 4);
      const slot = index % 4;
      if (slot === 0 && pageIndex > 0) doc.addPage();
      if (index > 0 && slot === 0) {
        // addPage already handled above
      }

      const col = slot % 2;
      const row = Math.floor(slot / 2);
      const x = col * cellW;
      const y = row * cellH;

      // Card border
      doc
        .save()
        .rect(x + 14, y + 14, cellW - 28, cellH - 28)
        .lineWidth(1)
        .strokeColor('#d4d4d8')
        .stroke()
        .restore();

      // Header band
      doc.save().rect(x + 14, y + 14, cellW - 28, 54).fill('#0a0a0b').restore();
      doc
        .fillColor('#ffffff')
        .font('Helvetica-Bold')
        .fontSize(15)
        .text('CampusSOS', x + 28, y + 26);
      doc
        .fillColor('#fca5a5')
        .font('Helvetica')
        .fontSize(8)
        .text('90-SECOND CAMPUS EMERGENCY RESPONSE', x + 28, y + 46);

      doc.image(item.qr, x + 46, y + 86, { width: cellW - 92 });

      const textX = x + 24;
      let textY = y + cellH - 138;

      doc
        .fillColor('#0a0a0b')
        .font('Helvetica-Bold')
        .fontSize(11)
        .text(buildingName.replace(/·/g, '-'), textX, textY, { width: cellW - 48, align: 'center' });
      textY += 16;
      doc
        .font('Helvetica')
        .fontSize(10)
        .fillColor('#3f3f46')
        .text(item.name.replace(/·/g, '-'), textX, textY, { width: cellW - 48, align: 'center' });
      textY += 16;
      doc
        .font('Helvetica-Bold')
        .fontSize(9)
        .fillColor('#b91c1c')
        .text(item.code, textX, textY, { width: cellW - 48, align: 'center' });
      textY += 20;
      doc
        .font('Helvetica')
        .fontSize(9)
        .fillColor('#0a0a0b')
        .text('SCAN IN AN EMERGENCY', textX, textY, { width: cellW - 48, align: 'center' });
      textY += 12;
      doc
        .font('Helvetica')
        .fontSize(7)
        .fillColor('#71717a')
        .text('No app. No login. Alerts 3 nearby trained volunteers.', textX, textY, {
          width: cellW - 48,
          align: 'center',
        });
    });

    // Fallback: if there are zero zones, still produce a page.
    if (items.length === 0) {
      doc.fontSize(18).text('No zones selected', 60, 80);
    }

    doc.end();
  });
}
