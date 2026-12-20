import { Injectable, ForbiddenException, NotFoundException } from '@nestjs/common';
// ⚠️ IMPORTANT: If this import fails, check your auth.service.ts file and copy the exact PrismaService import path from there.
import { PrismaService } from '../prisma.service';
import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import { randomBytes } from 'crypto';

@Injectable()
export class DocumentsService {
  constructor(private prisma: PrismaService) {}

  private async nextRef(officeCode: string, chapterPrefix = 'KN') {
    const year = new Date().getFullYear();
    // Fix 2: Added ': any' to tx
    const seq = await this.prisma.$transaction(async (tx: any) => {
      const row = await tx.documentSequence.upsert({
        where: { officeCode_year: { officeCode, year } },
        update: { lastNumber: { increment: 1 } },
        create: { officeCode, year, lastNumber: 1 },
      });
      return row.lastNumber;
    });
    return `EXP/${chapterPrefix}/${officeCode}/${year}/${String(seq).padStart(3, '0')}`;
  }

  private verifyCode() {
    return randomBytes(6).toString('hex');
  }

  async assertCanIssue(userId: string, officeId: string, role: string) {
    if (role === 'SUPER_ADMIN') return;
    const appt = await this.prisma.appointment.findFirst({
      where: { userId, officeId, status: 'ACTIVE' },
    });
    if (!appt) throw new ForbiddenException('You do not hold an active appointment to this office.');
  }

  async create(userId: string, role: string, dto: any) {
    const office = await this.prisma.office.findUnique({ where: { id: dto.issuingOfficeId } });
    if (!office) throw new NotFoundException('Office not found');
    await this.assertCanIssue(userId, office.id, role);

    const ref = await this.nextRef(office.code);
    return this.prisma.document.create({
      data: {
        referenceNumber: ref,
        verificationCode: this.verifyCode(),
        type: dto.type,
        subject: dto.subject,
        content: dto.content,
        recipient: dto.recipient ?? null,
        fromName: dto.fromName,
        fromDesignation: office.name,
        status: dto.status ?? 'DRAFT',
        issuingOfficeId: office.id,
        createdById: userId,
      },
      include: { issuingOffice: true },
    });
  }

  async listForUser(userId: string, role: string) {
    if (role === 'SUPER_ADMIN')
      return this.prisma.document.findMany({ include: { issuingOffice: true }, orderBy: { createdAt: 'desc' } });
    
    // Fix 3: Added ': any' to a
    const officeIds = (await this.prisma.appointment.findMany({ where: { userId, status: 'ACTIVE' } }))
      .map((a: any) => a.officeId);
      
    return this.prisma.document.findMany({
      where: { OR: [{ createdById: userId }, { issuingOfficeId: { in: officeIds } }] },
      include: { issuingOffice: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async transition(id: string, userId: string, role: string, action: 'submit' | 'approve' | 'issue' | 'revoke') {
    const doc = await this.prisma.document.findUnique({ where: { id } });
    if (!doc) throw new NotFoundException();
    await this.assertCanIssue(userId, doc.issuingOfficeId, role);
    const map = {
      submit: 'PENDING', approve: 'APPROVED', issue: 'ISSUED', revoke: 'REVOKED',
    } as const;
    const issuedAt = action === 'issue' ? new Date() : undefined;
    const approvedById = action === 'approve' ? userId : undefined;
    return this.prisma.document.update({
      where: { id },
      data: { status: map[action], issuedAt, approvedById },
      include: { issuingOffice: true },
    });
  }

  async get(id: string) {
    const d = await this.prisma.document.findUnique({ where: { id }, include: { issuingOffice: true } });
    if (!d) throw new NotFoundException();
    return d;
  }

  async verify(code: string) {
    const d = await this.prisma.document.findUnique({
      where: { verificationCode: code },
      include: { issuingOffice: true },
    });
    if (!d) throw new NotFoundException('Document not found');
    return {
      organisation: 'Nigeria Police Ambassadors – EX-POLS Kano Chapter',
      documentId: d.referenceNumber,
      issuingOffice: d.issuingOffice.name,
      documentType: d.type,
      dateIssued: d.issuedAt ?? d.createdAt,
      status: d.status,
    };
  }

  async buildPdf(id: string): Promise<Buffer> {
    const d = await this.get(id);
    const verifyUrl = `https://nigerian-police-ambassadors-expols.vercel.app/verify/${d.verificationCode}`;
    const qr = await QRCode.toDataURL(verifyUrl, { width: 100 });

    const doc = new PDFDocument({ margin: 50, size: 'A4' });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    const done = new Promise<Buffer>((res) => doc.on('end', () => res(Buffer.concat(chunks))));

    // --- EXACT LETTERHEAD FROM DOCUMENT ---
    doc.fontSize(16).font('Helvetica-Bold').text('THE NIGERIA POLICE AMBASSADORS', { align: 'center' });
    doc.moveDown(0.2);
    doc.fontSize(12).font('Helvetica').text('FORCE EDUCATION UNIT         XPOLE', { align: 'center' });
    doc.moveDown(0.2);
    doc.fontSize(12).font('Helvetica').text('THE NIGERIA POLICE   (Expols, Kano State Chapter)', { align: 'center' });
    doc.moveDown(0.8);

    // Horizontal Divider Line
    doc.moveTo(50, doc.y).lineTo(545, doc.y).stroke();
    doc.moveDown(0.8);

    // File Ref and Date on the same line
    const dateStr = new Date(d.issuedAt ?? d.createdAt).toLocaleDateString('en-GB', {
      day: '2-digit', month: 'long', year: 'numeric',
    });
    const yRef = doc.y;
    doc.fontSize(11).font('Helvetica').text(`File Ref: ${d.referenceNumber}`, 50, yRef, { width: 250, align: 'left' });
    doc.text(`Date: ${dateStr}`, 300, yRef, { width: 250, align: 'right' });
    doc.moveDown(1.5);

    // Recipient
    if (d.recipient) {
      doc.font('Helvetica').text(`To: ${d.recipient}`);
      doc.moveDown(0.5);
    }

    // Subject
    doc.font('Helvetica-Bold').text(`Subject: ${d.subject}`);
    doc.moveDown(0.5);

    // Body
    doc.font('Helvetica').text(d.content);
    doc.moveDown(3);

    // Signatory
    doc.text('_______________________________');
    doc.text(`${d.fromName}`);
    doc.text(d.fromDesignation);

    // QR code bottom-right
    doc.image(qr, 450, 750, { width: 80 });

    doc.end();
    return done;
  }
}