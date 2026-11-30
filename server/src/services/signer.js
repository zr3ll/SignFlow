// Adds an invisible PKCS#7 digital signature to a PDF (any later change to the
// file breaks the signature, which every PDF reader can show).
const { PDFDocument } = require('pdf-lib');
const { pdflibAddPlaceholder } = require('@signpdf/placeholder-pdf-lib');
const { P12Signer } = require('@signpdf/signer-p12');
const signpdf = require('@signpdf/signpdf').default;
const config = require('../config');
const { ensureCertificate } = require('./cert');

async function signPdf(pdfBuffer, reason) {
  const pdfDoc = await PDFDocument.load(pdfBuffer);
  pdflibAddPlaceholder({
    pdfDoc,
    reason: reason || 'Approved through SignFlow',
    contactInfo: 'signflow@asu.edu.jo',
    name: 'SignFlow - Applied Science Private University',
    location: 'Amman, Jordan',
  });
  const withPlaceholder = Buffer.from(await pdfDoc.save({ useObjectStreams: false }));
  const signer = new P12Signer(ensureCertificate(), { passphrase: config.certPassword });
  return signpdf.sign(withPlaceholder, signer);
}

module.exports = { signPdf };
