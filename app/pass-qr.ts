"use client";
import QRCode from "qrcode";
import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";
import { clock, day, headlinersOf, type Pass } from "@/lib/lineup";

export function passQrPayload(pass: Pick<Pass, "pass">) {
  return pass.pass;
}

export async function generatePassQr(code: string, width = 280): Promise<string> {
  return QRCode.toDataURL(code, {
    width,
    margin: 2,
    errorCorrectionLevel: "M",
    color: {
      dark: "#090909",
      light: "#FFFFFF",
    },
  });
}

// Standard PDF Helvetica/Courier fonts only encode WinAnsi (Latin-1 + select punctuation).
function safePdfText(input: string): string {
  return input
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/[^\x20-\x7E\xA0-\xFF\u2022]/g, "")
    .trim();
}

function wrapText(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const words = safePdfText(text).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const lines: string[] = [];
  let current = words[0];
  for (let i = 1; i < words.length; i++) {
    const next = current + " " + words[i];
    if (font.widthOfTextAtSize(next, size) <= maxWidth) {
      current = next;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  // Hard-split any single token wider than maxWidth
  return lines.flatMap((line) => {
    if (font.widthOfTextAtSize(line, size) <= maxWidth) return [line];
    const chunks: string[] = [];
    let part = "";
    for (const ch of line) {
      if (part && font.widthOfTextAtSize(part + ch, size) > maxWidth) {
        chunks.push(part);
        part = ch;
      } else {
        part += ch;
      }
    }
    if (part) chunks.push(part);
    return chunks;
  });
}

function slugify(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

function dataUrlToBytes(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(",")[1] || "";
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export async function downloadPassPdf(
  pass: Pass,
  options: { showFullGuestDetails?: boolean } = {},
): Promise<void> {
  const full = !!options.showFullGuestDetails;
  const { party, guests, cancelled } = pass;
  const headliners = headlinersOf(party)
    .map((a) => a.name)
    .join(", ");

  const doc = await PDFDocument.create();
  doc.setTitle(`${party.title} Pass - ${pass.pass}`);
  doc.setAuthor("Floor Pass");
  doc.setSubject(`Guest list pass for ${party.title}`);

  const fontRegular = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fontMono = await doc.embedFont(StandardFonts.CourierBold);

  const pageW = 420;
  const outerPad = 22;
  const cardX = outerPad;
  const cardW = pageW - outerPad * 2;
  const innerPad = 22;
  const contentX = cardX + innerPad;
  const contentW = cardW - innerPad * 2;

  const titleLines = wrapText(party.title.toUpperCase(), fontBold, 24, contentW);
  const venueLines = wrapText(party.venue, fontRegular, 10.5, contentW);
  const headlinerLines = headliners
    ? wrapText(`HEADLINER: ${headliners.toUpperCase()}`, fontBold, 9.5, contentW)
    : [];

  const headerH = 44;
  const titleBlockH = titleLines.length * 28 + 20;
  const metaBlockH = 18 + venueLines.length * 14 + (headlinerLines.length ? headlinerLines.length * 13 + 8 : 0) + 12;
  const guestRowH = full ? 30 : 19;
  const guestBlockH = 26 + guests.length * guestRowH + 10;
  const tearBlockH = 22;
  const qrSize = 148;
  const qrBlockH = qrSize + 72;
  const footerH = 40;
  const cardH = headerH + titleBlockH + metaBlockH + guestBlockH + tearBlockH + qrBlockH + footerH;
  const pageH = cardH + outerPad * 2;

  const page = doc.addPage([pageW, pageH]);

  const dark = rgb(0.035, 0.035, 0.035);
  const volt = cancelled ? rgb(0.75, 0.75, 0.72) : rgb(0.902, 0.988, 0.035);
  const paper = rgb(0.925, 0.925, 0.906);
  const ink = rgb(0.06, 0.06, 0.06);
  const muted = rgb(0.34, 0.34, 0.33);
  const border = rgb(0.78, 0.78, 0.75);
  const white = rgb(1, 1, 1);

  // Dark backdrop
  page.drawRectangle({ x: 0, y: 0, width: pageW, height: pageH, color: dark });

  // Ticket paper card
  const cardY = outerPad;
  page.drawRectangle({ x: cardX, y: cardY, width: cardW, height: cardH, color: paper });

  // Volt top strip
  const headerY = cardY + cardH - headerH;
  page.drawRectangle({ x: cardX, y: headerY, width: cardW, height: headerH, color: volt });

  page.drawText("FP  FLOOR PASS", {
    x: contentX,
    y: headerY + 16,
    size: 13,
    font: fontBold,
    color: ink,
  });

  const badgeText = cancelled ? "CANCELLED" : party.sample ? "SAMPLE ONLY" : "GUEST LIST PASS";
  const badgeW = fontMono.widthOfTextAtSize(badgeText, 9.5);
  page.drawText(badgeText, {
    x: cardX + cardW - innerPad - badgeW,
    y: headerY + 17.5,
    size: 9.5,
    font: fontMono,
    color: ink,
  });

  // Title block
  let y = headerY - 28;
  for (const line of titleLines) {
    page.drawText(line, { x: contentX, y, size: 24, font: fontBold, color: ink });
    y -= 28;
  }
  const passSubtitle = safePdfText(`${party.title} Pass`).toUpperCase();
  page.drawText(passSubtitle.slice(0, 48), {
    x: contentX,
    y: y + 8,
    size: 8.5,
    font: fontMono,
    color: muted,
  });
  y -= 10;

  // Date, time, venue, headliner
  const whenLine = safePdfText(`${day(party, true)}  •  ${clock(party.time)} IST`);
  page.drawText(whenLine, { x: contentX, y, size: 11, font: fontBold, color: ink });
  y -= 15;
  for (const line of venueLines) {
    page.drawText(line, { x: contentX, y, size: 10.5, font: fontRegular, color: muted });
    y -= 14;
  }
  if (headlinerLines.length) {
    y -= 3;
    for (const line of headlinerLines) {
      page.drawText(line, { x: contentX, y, size: 9.5, font: fontBold, color: ink });
      y -= 13;
    }
  }
  y -= 10;

  // Subtle divider above guests
  page.drawLine({
    start: { x: contentX, y },
    end: { x: cardX + cardW - innerPad, y },
    thickness: 0.75,
    color: border,
  });
  y -= 18;

  const countLabel = `${guests.length} ${guests.length === 1 ? "GUEST" : "GUESTS"}`;
  page.drawText(countLabel, { x: contentX, y, size: 9, font: fontMono, color: muted });
  y -= 15;

  for (const g of guests) {
    const gName = safePdfText(g.name || "Guest").slice(0, 34);
    const gPhone = safePdfText(g.phone || "");
    page.drawText(gName, { x: contentX, y, size: 10.5, font: fontBold, color: ink });
    const phoneW = fontMono.widthOfTextAtSize(gPhone, 9.5);
    page.drawText(gPhone, {
      x: cardX + cardW - innerPad - phoneW,
      y,
      size: 9.5,
      font: fontMono,
      color: muted,
    });
    if (full) {
      const meta = safePdfText([g.gender, g.age ? `Age ${g.age}` : ""].filter(Boolean).join("  •  "));
      page.drawText(meta, { x: contentX, y: y - 12, size: 8.5, font: fontRegular, color: muted });
      y -= 30;
    } else {
      y -= 19;
    }
  }

  // Tear line + side notches
  const tearY = y - 4;
  page.drawLine({
    start: { x: cardX + 14, y: tearY },
    end: { x: cardX + cardW - 14, y: tearY },
    thickness: 1.2,
    dashArray: [4, 4],
    color: rgb(0.62, 0.62, 0.59),
  });
  page.drawCircle({ x: cardX, y: tearY, size: 9, color: dark });
  page.drawCircle({ x: cardX + cardW, y: tearY, size: 9, color: dark });

  // QR code plate
  const qrDataUrl = await generatePassQr(passQrPayload(pass), 420);
  const qrImage = await doc.embedPng(dataUrlToBytes(qrDataUrl));
  const qrPlatePad = 8;
  const qrPlateSize = qrSize + qrPlatePad * 2;
  const qrPlateX = cardX + (cardW - qrPlateSize) / 2;
  const qrPlateY = tearY - 22 - qrPlateSize;

  page.drawRectangle({
    x: qrPlateX,
    y: qrPlateY,
    width: qrPlateSize,
    height: qrPlateSize,
    color: white,
    borderColor: border,
    borderWidth: 1,
  });
  page.drawImage(qrImage, {
    x: qrPlateX + qrPlatePad,
    y: qrPlateY + qrPlatePad,
    width: qrSize,
    height: qrSize,
  });

  // Pass code & arrival note
  const codeText = safePdfText(pass.pass);
  const codeW = fontMono.widthOfTextAtSize(codeText, 14);
  const codeY = qrPlateY - 22;
  page.drawText(codeText, {
    x: cardX + (cardW - codeW) / 2,
    y: codeY,
    size: 14,
    font: fontMono,
    color: ink,
  });

  const arrivalText = safePdfText(`${party.age}+  •  Arrive by ${clock(party.until)} IST`);
  const arrivalW = fontRegular.widthOfTextAtSize(arrivalText, 9.5);
  page.drawText(arrivalText, {
    x: cardX + (cardW - arrivalW) / 2,
    y: codeY - 16,
    size: 9.5,
    font: fontRegular,
    color: muted,
  });

  // Footer
  const footText = cancelled
    ? "This pass has been cancelled and is not valid for entry."
    : party.sample
      ? "Sample pass for testing only. Not valid for venue entry."
      : "Present this QR code with matching photo ID at the door.";
  const footW = fontRegular.widthOfTextAtSize(footText, 8.2);
  page.drawText(footText, {
    x: cardX + (cardW - footW) / 2,
    y: cardY + 16,
    size: 8.2,
    font: fontRegular,
    color: muted,
  });

  const pdfBytes = await doc.save();
  const blob = new Blob([new Uint8Array(pdfBytes)], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  const slug = slugify(party.title) || "event";
  link.download = `floor-pass-${slug}-${pass.pass}.pdf`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
