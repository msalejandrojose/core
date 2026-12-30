import type { Response } from 'express';
import type { PdfFile } from '../../application/use-cases/offers.use-cases';
import { attachment } from './attachment';

export function sendPdf(res: Response, file: PdfFile): void {
  res.set({
    'Content-Type': 'application/pdf',
    'Content-Disposition': attachment(file.name),
    'Cache-Control': 'private, no-store',
  });
  res.send(file.body);
}
