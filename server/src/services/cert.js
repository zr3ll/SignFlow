// Creates (once) a self-signed certificate used to digitally sign final PDFs.
// For real use, replace storage/certs/signflow.p12 with a certificate issued by
// an accredited authority under the Electronic Transactions Law.
const fs = require('fs');
const path = require('path');
const forge = require('node-forge');
const config = require('../config');

function certPath() {
  return path.join(config.storageDir, 'certs', 'signflow.p12');
}

function ensureCertificate() {
  const file = certPath();
  if (fs.existsSync(file)) return fs.readFileSync(file);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const keys = forge.pki.rsa.generateKeyPair(2048);
  const cert = forge.pki.createCertificate();
  cert.publicKey = keys.publicKey;
  cert.serialNumber = `01${forge.util.bytesToHex(forge.random.getBytesSync(8))}`;
  cert.validity.notBefore = new Date();
  cert.validity.notAfter = new Date();
  cert.validity.notAfter.setFullYear(cert.validity.notBefore.getFullYear() + 5);
  const attrs = [
    { name: 'commonName', value: 'SignFlow Document Signing' },
    { name: 'organizationName', value: config.university.name },
    { shortName: 'OU', value: config.university.faculty },
    { name: 'countryName', value: 'JO' },
  ];
  cert.setSubject(attrs);
  cert.setIssuer(attrs);
  cert.setExtensions([
    { name: 'basicConstraints', cA: false },
    { name: 'keyUsage', digitalSignature: true, nonRepudiation: true },
  ]);
  cert.sign(keys.privateKey, forge.md.sha256.create());
  const p12 = forge.pkcs12.toPkcs12Asn1(keys.privateKey, [cert], config.certPassword, { algorithm: '3des' });
  const der = Buffer.from(forge.asn1.toDer(p12).getBytes(), 'binary');
  fs.writeFileSync(file, der);
  return der;
}

module.exports = { ensureCertificate };
