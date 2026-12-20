  async buildPdf(id: string): Promise < Buffer > {
    const d = await this.get(id);

    // Update this URL to your actual live domain (Vercel)
    const verifyUrl = `https://nigerian-police-ambassadors-expols.vercel.app/verify/${d.verificationCode}`;
    const qr = await QRCode.toDataURL(verifyUrl, { width: 100 });

    const doc = new PDFDocument({ margin: 50, size: 'A4' });
    const chunks: Buffer[] = [];
    doc.on('data', (c) => chunks.push(c));
    const done = new Promise<Buffer>((res) => doc.on('end', () => res(Buffer.concat(chunks))));

    // --- EXACT LETTERHEAD ---
    doc.fontSize(16).font('Helvetica-Bold').text('THE NIGERIA POLICE AMBASSADORS', { align: 'center' });
    doc.moveDown(0.2);
    doc.fontSize(12).font('Helvetica').text('FORCE EDUCATION UNIT         XPOLE', { align: 'center' });
    doc.moveDown(0.2);
    doc.fontSize(12).font('Helvetica').text('THE NIGERIA POLICE   (Expols, Kano State Chapter)', { align: 'center' });
    doc.moveDown(0.5);

    // Horizontal Divider Line
    doc.moveTo(50, doc.y).lineTo(545, doc.y).stroke();
    doc.moveDown(0.5);

    // File Ref and Date (Split Left and Right)
    const dateStr = new Date(d.issuedAt ?? d.createdAt).toLocaleDateString('en-GB', {
        day: '2-digit', month: 'long', year: 'numeric'
    });
    const yRef = doc.y;
    doc.fontSize(10).font('Helvetica').text(`File Ref: ${d.referenceNumber}`, 50, yRef, { width: 250, align: 'left' });
    doc.text(`Date: ${dateStr}`, 300, yRef, { width: 250, align: 'right' });
    doc.moveDown(1.5);

    // Recipient
    if(d.recipient) {
    doc.font('Helvetica').text(`To: ${d.recipient}`);
    doc.moveDown(0.5);
}

// Subject
doc.font('Helvetica-Bold').text(`Subject: ${d.subject}`);
doc.moveDown(0.5);

// Body Content
doc.font('Helvetica').text(d.content);
doc.moveDown(3);

// Signatory Block
doc.text('_______________________________');
doc.text(`${d.fromName}`);
doc.text(d.fromDesignation); // e.g., Office of the Secretary General

// QR Code (Bottom Right for verification)
doc.image(qr, 450, 750, { width: 80 });

doc.end();
return done;
  }