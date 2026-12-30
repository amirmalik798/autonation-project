import PDFDocument from "pdfkit";
import { amountToWords } from "./money-words";

type PdfDoc = InstanceType<typeof PDFDocument>;

const COLORS = {
  navy: "#102033",
  navySoft: "#1D334B",
  gold: "#C69B52",
  ink: "#182433",
  muted: "#657386",
  line: "#DCE3EA",
  pale: "#F3F6F9",
  white: "#FFFFFF",
  green: "#28745B",
};

export type AgreementScheduleItem = {
  installment_number: number;
  due_date: string;
  amount: string;
};

export type SaleAgreementPdfData = {
  vehicle_id: string;
  buyer_name: string;
  buyer_phone: string;
  buyer_email: string | null;
  sale_price_amount: string;
  sale_price_words: string | null;
  sale_price_currency: string;
  sale_date: string;
  payment_mode: "paid_in_full" | "installments";
  down_payment_amount: string;
  installment_frequency: string | null;
  installment_count: number | null;
  first_installment_date: string | null;
  down_payment_method: string | null;
  down_payment_reference: string | null;
  make: string;
  model: string;
  trim: string | null;
  model_year: number;
  vehicle_identifier: string | null;
  chassis_number: string | null;
  mileage_km: number | null;
  transmission: string | null;
  fuel_type: string | null;
  engine: string | null;
  drivetrain: string | null;
  body_type: string | null;
  exterior_color: string | null;
  interior_color: string | null;
  seats: number | null;
  doors: number | null;
  schedule: AgreementScheduleItem[];
};

export type ReceiptAllocation = {
  installment_number: number;
  due_date: string;
  scheduled_amount: string;
  applied_amount: string;
  balance_after: string;
};

export type PaymentReceiptPdfData = {
  payment_id: string;
  payment_type: "down_payment" | "installment";
  amount: string;
  currency: string;
  paid_on: string;
  method: string;
  reference: string | null;
  notes: string | null;
  recorded_by: string;
  created_at: string;
  receipt_number: string;
  buyer_name: string;
  buyer_phone: string;
  buyer_email: string | null;
  sale_price_amount: string;
  sale_price_currency: string;
  payment_mode: "paid_in_full" | "installments";
  sale_date: string;
  down_payment_amount: string;
  installment_frequency: string | null;
  installment_count: number | null;
  first_installment_date: string | null;
  down_payment_method: string | null;
  down_payment_reference: string | null;
  make: string;
  model: string;
  trim: string | null;
  model_year: number;
  vehicle_identifier: string | null;
  chassis_number: string | null;
  previous_paid_amount: string;
  collected_to_date: string;
  outstanding_after: string;
  allocations: ReceiptAllocation[];
};

function safeText(value: unknown, fallback = "Not provided") {
  if (value === null || value === undefined || String(value).trim() === "") return fallback;
  return String(value)
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u2022/g, "-")
    .replace(/\u00A0/g, " ")
    .trim();
}

function centsToDecimalString(value: bigint) {
  const sign = value < BigInt(0) ? "-" : "";
  const absolute = value < BigInt(0) ? -value : value;
  return sign + (absolute / BigInt(100)).toString() + "." + (absolute % BigInt(100)).toString().padStart(2, "0");
}

function formatMoney(amount: string | number, currency: string) {
  const raw = String(amount).trim();
  const match = /^(\-?\d+)(?:\.(\d{1,2}))?$/.exec(raw);
  if (!match) return currency + " " + raw;
  const whole = BigInt(match[1]);
  const sign = whole < BigInt(0) ? "-" : "";
  const grouped = new Intl.NumberFormat("en-US").format(whole < BigInt(0) ? -whole : whole);
  const fractional = (match[2] || "").padEnd(2, "0");
  return currency + " " + sign + grouped + "." + fractional;
}

function formatDate(value: string | null | undefined) {
  if (!value) return "Not recorded";
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value);
  const date = new Date(dateOnly ? value + "T00:00:00.000Z" : value);
  if (Number.isNaN(date.getTime())) return safeText(value);
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Kigali",
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(date);
}

function formatTimestamp(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return safeText(value);
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Kigali",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(date) + " (Kigali)";
}

function sellerProfile() {
  return {
    name: process.env.DEALER_LEGAL_NAME?.trim() || "AutoNation Rwanda",
    address: process.env.DEALER_ADDRESS?.trim() || "Kigali, Rwanda",
    phone: process.env.DEALER_PHONE?.trim() || "",
    email: process.env.DEALER_EMAIL?.trim() || "",
    registration: process.env.DEALER_REGISTRATION_NUMBER?.trim() || "",
    taxId: process.env.DEALER_TAX_ID?.trim() || "",
  };
}

function collectPdf(build: (doc: PdfDoc) => void) {
  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      margins: { top: 44, right: 44, bottom: 52, left: 44 },
      bufferPages: true,
      compress: true,
      info: {
        Creator: "AutoNation Rwanda",
        Producer: "AutoNation Rwanda Document Service",
      },
    });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer | Uint8Array) => chunks.push(Buffer.from(chunk)));
    doc.on("error", reject);
    doc.on("end", () => resolve(Buffer.concat(chunks)));

    try {
      build(doc);
      drawFooters(doc);
      doc.end();
    } catch (error) {
      doc.end();
      reject(error);
    }
  });
}

function drawFooters(doc: PdfDoc) {
  const pages = doc.bufferedPageRange();
  for (let index = pages.start; index < pages.start + pages.count; index += 1) {
    doc.switchToPage(index);
    const y = doc.page.height - 34;
    doc.save();
    doc.moveTo(44, y - 9).lineTo(doc.page.width - 44, y - 9)
      .lineWidth(0.65).strokeColor(COLORS.line).stroke();
    doc.font("Helvetica-Bold").fontSize(7).fillColor(COLORS.navy)
      .text("AUTONATION RWANDA", 44, y, { lineBreak: false });
    doc.font("Helvetica").fontSize(7).fillColor(COLORS.muted)
      .text("PRIVATE TRANSACTION DOCUMENT", 142, y, { lineBreak: false });
    doc.text("Page " + (index + 1) + " of " + pages.count, doc.page.width - 115, y, {
      width: 71, align: "right", lineBreak: false,
    });
    doc.restore();
  }
}

function drawMainHeader(doc: PdfDoc, title: string, subtitle: string, reference: string) {
  const width = doc.page.width;
  doc.save();
  doc.rect(0, 0, width, 138).fill(COLORS.navy);
  doc.rect(0, 134, width, 4).fill(COLORS.gold);
  doc.roundedRect(44, 25, 46, 46, 8).fill(COLORS.gold);
  doc.font("Helvetica-Bold").fontSize(18).fillColor(COLORS.navy)
    .text("AN", 44, 40, { width: 46, align: "center", lineBreak: false });
  doc.font("Helvetica-Bold").fontSize(9.2).fillColor(COLORS.white)
    .text("AUTONATION RWANDA", 102, 27, { characterSpacing: 1.45, lineBreak: false });
  doc.font("Helvetica").fontSize(7.8).fillColor("#C4D0DB")
    .text("VEHICLE SALES  |  KIGALI, RWANDA", 102, 43, { lineBreak: false });
  doc.roundedRect(width - 158, 25, 114, 47, 6)
    .lineWidth(0.75).strokeColor("#718195").stroke();
  doc.font("Helvetica-Bold").fontSize(6.3).fillColor("#C4D0DB")
    .text("DOCUMENT REFERENCE", width - 148, 34, { width: 94, align: "right", lineBreak: false });
  doc.font("Helvetica-Bold").fontSize(7.7).fillColor(COLORS.white)
    .text(reference, width - 148, 49, { width: 94, align: "right", lineBreak: false });
  doc.font("Helvetica-Bold").fontSize(title.length > 27 ? 16.5 : 19).fillColor(COLORS.white)
    .text(title, 44, 82, { width: 420, lineBreak: false });
  doc.font("Helvetica").fontSize(8.2).fillColor("#D1DAE2")
    .text(subtitle, 44, 108, { width: width - 88, lineBreak: false });
  doc.restore();
  doc.y = 157;
}

function drawContinuationHeader(doc: PdfDoc, title: string) {
  doc.addPage();
  doc.save();
  doc.font("Helvetica-Bold").fontSize(8.5).fillColor(COLORS.navy).text("AUTONATION RWANDA", 44, 31);
  doc.font("Helvetica").fontSize(8).fillColor(COLORS.muted).text(title + "  |  CONTINUED", 44, 45);
  doc.moveTo(44, 62).lineTo(doc.page.width - 44, 62).lineWidth(1).strokeColor(COLORS.gold).stroke();
  doc.restore();
  doc.y = 77;
}

function ensureRoom(doc: PdfDoc, height: number, title: string) {
  const bottom = doc.page.height - 57;
  if (doc.y + height <= bottom) return false;

  // A continuation page starts at y=77. Do not create consecutive empty
  // pages when an unusually large text block must flow naturally.
  if (doc.y <= 78) return false;

  drawContinuationHeader(doc, title);
  return true;
}

function keyValueGrid(
  doc: PdfDoc,
  entries: Array<{ label: string; value: string | number | null | undefined }>,
  documentTitle: string,
) {
  const left = 44;
  const gap = 22;
  const columnWidth = (doc.page.width - 88 - gap) / 2;
  for (let index = 0; index < entries.length; index += 2) {
    const pair = [entries[index], entries[index + 1]].filter(Boolean) as typeof entries;
    const heights = pair.map((entry) => {
      const value = safeText(entry.value);
      doc.font("Helvetica").fontSize(9.2);
      return Math.max(35, doc.heightOfString(value, { width: columnWidth, lineGap: 1 }) + 20);
    });
    const rowHeight = Math.max(...heights, 35);
    ensureRoom(doc, rowHeight + 8, documentTitle);
    const y = doc.y;
    pair.forEach((entry, column) => {
      const x = left + column * (columnWidth + gap);
      doc.font("Helvetica-Bold").fontSize(6.8).fillColor(COLORS.muted)
        .text(entry.label.toUpperCase(), x, y, {
          width: columnWidth, lineBreak: false, characterSpacing: 0.45,
        });
      doc.font("Helvetica").fontSize(9.2).fillColor(COLORS.ink)
        .text(safeText(entry.value), x, y + 12, { width: columnWidth, lineGap: 1 });
    });
    doc.moveTo(left, y + rowHeight).lineTo(doc.page.width - 44, y + rowHeight)
      .lineWidth(0.35).strokeColor("#E8EDF2").stroke();
    doc.y = y + rowHeight + 8;
  }
}

function paragraph(doc: PdfDoc, text: string, documentTitle: string, options?: { bold?: boolean; color?: string; fontSize?: number }) {
  const content = safeText(text, "");
  if (!content) return;
  const fontSize = options?.fontSize || 9;
  const fontName = options?.bold ? "Helvetica-Bold" : "Helvetica";
  doc.font(fontName).fontSize(fontSize);
  const height = doc.heightOfString(content, { width: doc.page.width - 88, lineGap: 2 });
  ensureRoom(doc, height + 9, documentTitle);
  doc.font(fontName).fontSize(fontSize).fillColor(options?.color || COLORS.ink)
    .text(content, 44, doc.y, {
      width: doc.page.width - 88, lineGap: 2, align: "left",
    });
  doc.moveDown(0.45);
}

function scheduleTable(doc: PdfDoc, rows: AgreementScheduleItem[], currency: string, documentTitle: string) {
  const x = 44;
  const widths = [38, 143, 175, doc.page.width - 88 - 38 - 143 - 175];
  const headings = ["NO.", "DUE DATE", "SCHEDULED AMOUNT", "STATUS"];
  const tableWidth = widths.reduce((sum, item) => sum + item, 0);
  const drawHeader = () => {
    const y = doc.y;
    doc.roundedRect(x, y, tableWidth, 24, 3).fill(COLORS.navySoft);
    let cursor = x;
    headings.forEach((heading, index) => {
      doc.font("Helvetica-Bold").fontSize(6.8).fillColor(COLORS.white)
        .text(heading, cursor + 7, y + 8, { width: widths[index] - 12, lineBreak: false });
      cursor += widths[index];
    });
    doc.y = y + 24;
  };

  // Reserve the heading and first row together to avoid orphan table headers.
  ensureRoom(doc, 49, documentTitle);
  drawHeader();

  rows.forEach((row, index) => {
    if (ensureRoom(doc, 25, documentTitle)) drawHeader();
    const y = doc.y;
    if (index % 2 === 0) doc.rect(x, y, tableWidth, 24).fill("#F7F9FB");
    const values = [
      String(row.installment_number),
      formatDate(row.due_date),
      formatMoney(row.amount, currency),
      "Scheduled",
    ];
    let cursor = x;
    values.forEach((value, column) => {
      doc.font(column === 2 ? "Helvetica-Bold" : "Helvetica").fontSize(8.1).fillColor(COLORS.ink)
        .text(value, cursor + 7, y + 7, {
          width: widths[column] - 12,
          lineBreak: false,
          align: column === 2 ? "right" : "left",
        });
      cursor += widths[column];
    });
    doc.moveTo(x, y + 24).lineTo(x + tableWidth, y + 24)
      .lineWidth(0.4).strokeColor(COLORS.line).stroke();
    doc.y = y + 24;
  });

  const total = rows.reduce((sum, row) => {
    const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(row.amount);
    if (!match) return sum;
    return sum + BigInt(match[1]) * BigInt(100) + BigInt((match[2] || "").padEnd(2, "0"));
  }, BigInt(0));
  if (ensureRoom(doc, 31, documentTitle)) drawHeader();
  const totalY = doc.y;
  doc.rect(x, totalY, tableWidth, 27).fill("#EEF2F6");
  doc.font("Helvetica-Bold").fontSize(8).fillColor(COLORS.navy)
    .text("TOTAL SCHEDULED", x + widths[0] + widths[1] + 7, totalY + 8, {
      width: widths[2] - 12, lineBreak: false,
    });
  doc.text(formatMoney((total / BigInt(100)).toString() + "." + (total % BigInt(100)).toString().padStart(2, "0"), currency),
    x + widths[0] + widths[1] + 7, totalY + 8, {
      width: widths[2] - 12, align: "right", lineBreak: false,
    });
  doc.y = totalY + 34;
}

function signatureBlocks(
  doc: PdfDoc,
  documentTitle: string,
  labels: [string, string] = ["BUYER", "SELLER / AUTHORISED REPRESENTATIVE"],
) {
  ensureRoom(doc, 126, documentTitle);
  const top = doc.y + 10;
  const gap = 30;
  const width = (doc.page.width - 88 - gap) / 2;

  labels.forEach((label, index) => {
    const x = 44 + index * (width + gap);
    doc.moveTo(x, top + 38).lineTo(x + width, top + 38)
      .lineWidth(0.85).strokeColor(COLORS.ink).stroke();
    doc.font("Helvetica-Bold").fontSize(7.2).fillColor(COLORS.navy)
      .text(label, x, top + 46, { width, lineBreak: false });
    doc.font("Helvetica").fontSize(7.5).fillColor(COLORS.muted)
      .text("Full name: __________________________________", x, top + 63, { width, lineBreak: false });
    doc.text("ID / signature: ______________________________", x, top + 79, { width, lineBreak: false });
    doc.text("Date: ______________________________________", x, top + 95, { width, lineBreak: false });
  });
  doc.y = top + 113;
}

function drawDocumentNotice(doc: PdfDoc, text: string, documentTitle: string) {
  const width = doc.page.width - 88;
  doc.font("Helvetica").fontSize(7.4);
  const height = doc.heightOfString(text, { width: width - 24, lineGap: 2 });
  ensureRoom(doc, height + 25, documentTitle);
  const y = doc.y;
  doc.roundedRect(44, y, width, height + 17, 5)
    .fillAndStroke("#F4F6F8", COLORS.line);
  doc.rect(44, y, 3, height + 17).fill(COLORS.gold);
  doc.font("Helvetica").fontSize(7.4).fillColor(COLORS.muted)
    .text(text, 56, y + 8, { width: width - 24, lineGap: 2 });
  doc.y = y + height + 27;
}

export async function generateSaleAgreementPdf(data: SaleAgreementPdfData, reference: string) {
  return collectPdf((doc) => {
    const documentTitle = "MOTOR VEHICLE SALE AGREEMENT";
    const seller = sellerProfile();
    const vehicle = [data.model_year, data.make, data.model, data.trim].filter(Boolean).join(" ");
    drawMainHeader(doc, documentTitle, "Prepared from the saved sale record and vehicle details", reference);

    paragraph(doc,
      "This Motor Vehicle Sale Agreement records the terms agreed between the seller and buyer identified below for the purchase and sale of the motor vehicle described in this document.",
      documentTitle,
    );

    sectionHeading(doc, "01  Contracting parties", documentTitle);
    keyValueGrid(doc, [
      { label: "Seller / dealer", value: seller.name },
      { label: "Business address", value: seller.address },
      { label: "Seller telephone", value: seller.phone || "To be completed by seller" },
      { label: "Seller email", value: seller.email || "To be completed by seller" },
      { label: "Registration number", value: seller.registration || "Not configured" },
      { label: "Tax identification number", value: seller.taxId || "Not configured" },
      { label: "Buyer full legal name", value: data.buyer_name },
      { label: "Buyer telephone", value: data.buyer_phone },
      { label: "Buyer email", value: data.buyer_email || "Not provided" },
      { label: "Agreement / sale date", value: formatDate(data.sale_date) },
    ], documentTitle);

    sectionHeading(doc, "02  Motor vehicle identification", documentTitle);
    keyValueGrid(doc, [
      { label: "Vehicle", value: vehicle },
      { label: "Trim / variant", value: data.trim },
      { label: "Chassis / VIN number", value: data.chassis_number },
      { label: "IT number / registration plate", value: data.vehicle_identifier },
      { label: "Odometer reading (km)", value: data.mileage_km == null ? null : new Intl.NumberFormat("en-US").format(data.mileage_km) + " km" },
      { label: "Body type", value: data.body_type },
      { label: "Engine", value: data.engine },
      { label: "Transmission", value: data.transmission },
      { label: "Fuel type", value: data.fuel_type },
      { label: "Drivetrain", value: data.drivetrain },
      { label: "Exterior colour", value: data.exterior_color },
      { label: "Interior colour", value: data.interior_color },
      { label: "Seats / doors", value: (data.seats ?? "Not recorded") + " seats / " + (data.doors ?? "Not recorded") + " doors" },
    ], documentTitle);

    sectionHeading(doc, "03  Purchase price and consideration", documentTitle);
    keyValueGrid(doc, [
      { label: "Agreed total sale price", value: formatMoney(data.sale_price_amount, data.sale_price_currency) },
      { label: "Amount in words", value: data.sale_price_words || amountToWords(data.sale_price_amount, data.sale_price_currency) },
      { label: "Payment arrangement", value: data.payment_mode === "installments" ? "Instalment payment plan" : "Paid in full arrangement" },
      { label: "Date of sale", value: formatDate(data.sale_date) },
    ], documentTitle);

    sectionHeading(doc, "04  Payment terms", documentTitle);
    if (data.payment_mode === "installments") {
      keyValueGrid(doc, [
        { label: "Down payment", value: formatMoney(data.down_payment_amount, data.sale_price_currency) },
        { label: "Down payment method", value: data.down_payment_method },
        { label: "Down payment reference", value: data.down_payment_reference },
        { label: "Balance scheduled", value: formatMoney(
          centsToDecimalString(
            (BigInt(data.sale_price_amount.split(".")[0]) * BigInt(100) +
            BigInt((data.sale_price_amount.split(".")[1] || "").padEnd(2, "0"))) -
            (BigInt(data.down_payment_amount.split(".")[0]) * BigInt(100) +
            BigInt((data.down_payment_amount.split(".")[1] || "").padEnd(2, "0"))),
          ),
          data.sale_price_currency,
        ) },
        { label: "Repayment frequency", value: data.installment_frequency },
        { label: "Number of instalments", value: data.installment_count },
        { label: "First instalment due", value: formatDate(data.first_installment_date) },
        { label: "Interest / additional charges", value: "No separate interest or late fee is recorded in this sale." },
      ], documentTitle);
      paragraph(doc, "The buyer agrees to pay the remaining balance in the scheduled instalments set out below. Each scheduled amount is part of the agreed total contract price. Payments received are to be supported by a separate AutoNation Rwanda payment receipt.", documentTitle);
      sectionHeading(doc, "04A  Complete instalment repayment schedule", documentTitle);
      if (data.schedule.length) {
        scheduleTable(doc, data.schedule, data.sale_price_currency, documentTitle);
      } else {
        paragraph(doc, "No installment rows are recorded for this sale. Do not execute this agreement until the complete repayment schedule has been created and verified.", documentTitle, { bold: true, color: "#9A4C32" });
      }
    } else {
      paragraph(doc, "The selected payment arrangement is paid in full. The agreed contract price is shown above. Any evidence of funds received should be retained separately with the transaction records.", documentTitle);
    }

    sectionHeading(doc, "05  Sale terms and acknowledgements", documentTitle);
    const terms = [
      ["Sale and purchase", "The seller agrees to sell and the buyer agrees to purchase the vehicle identified in this agreement for the agreed consideration and on the payment terms recorded above."],
      ["Vehicle identification and inspection", "The parties should verify the vehicle identity, chassis number, registration particulars, odometer reading and condition before signing. Any agreed defects, accessories, inspection findings or additional promises should be written into an annex signed by both parties."],
      ["Payment evidence", "A payment is acknowledged as received only to the extent supported by a separate payment receipt or other mutually accepted proof of payment. A future scheduled instalment is a payment obligation and is not evidence that the amount has already been received."],
      ["Handover and transfer", "The parties should complete handover, registration and ownership-transfer formalities in accordance with applicable requirements. The handover date, documents delivered, keys, accessories and any outstanding conditions should be recorded at handover."],
      ["Condition and warranties", "Any warranty, return arrangement or after-sale undertaking must be expressly recorded in a separate written document signed by the parties. Nothing in this clause limits any right or obligation that cannot lawfully be excluded."],
      ["Changes and entire agreement", "Any change to the price, vehicle, payment terms or other material condition must be recorded in writing and signed by both parties. This agreement and any signed annexes form the parties' recorded sale terms."],
      ["Confirmation", "Each party confirms that they have had the opportunity to review this agreement, verify the information and ask questions before signing. Each party should retain a complete signed copy."],
    ];
    terms.forEach((term, index) => {
      paragraph(doc, (index + 1) + ". " + term[0] + ": " + term[1], documentTitle);
    });

    sectionHeading(doc, "06  Signatures", documentTitle);
    paragraph(doc, "By signing below, the parties confirm that the details above have been reviewed and that they intend to be bound by the terms they have agreed, subject to applicable law.", documentTitle);
    signatureBlocks(doc, documentTitle);
    drawDocumentNotice(doc,
      "IMPORTANT: This document is generated from information entered into the AutoNation Rwanda administration system. The parties must verify all identities, vehicle particulars, legal ownership, payment status and applicable transfer requirements before signing. Complete any missing seller registration/contact details and obtain independent legal advice where appropriate. This generated agreement does not replace statutory registration or transfer documents.",
      documentTitle,
    );
  });
}

function paymentMethodLabel(method: string) {
  const labels: Record<string, string> = {
    cash: "Cash",
    bank_transfer: "Bank transfer",
    mobile_money: "Mobile Money",
    card: "Card",
    cheque: "Cheque",
    other: "Other",
  };
  return labels[method] || safeText(method);
}

export async function generatePaymentReceiptPdf(data: PaymentReceiptPdfData) {
  return collectPdf((doc) => {
    const documentTitle = "PAYMENT RECEIPT";
    const amountWords = amountToWords(data.amount, data.currency);
    const vehicle = [data.model_year, data.make, data.model, data.trim].filter(Boolean).join(" ");
    drawMainHeader(doc, documentTitle, "Acknowledgement of a payment recorded against a vehicle sale", data.receipt_number);

    const cardX = 44;
    const cardWidth = doc.page.width - 88;
    doc.font("Helvetica").fontSize(8.1);
    const wordsHeight = doc.heightOfString(amountWords, { width: cardWidth - 28, lineGap: 1.5 });
    const amountCardHeight = Math.max(91, 53 + wordsHeight + 12);
    ensureRoom(doc, amountCardHeight + 12, documentTitle);
    const amountCardY = doc.y;
    doc.roundedRect(cardX, amountCardY, cardWidth, amountCardHeight, 8)
      .fillAndStroke("#F1F6F3", "#D5E5DC");
    doc.rect(cardX, amountCardY, 4, amountCardHeight).fill(COLORS.green);
    doc.font("Helvetica-Bold").fontSize(7.3).fillColor(COLORS.green)
      .text("PAYMENT RECEIVED", cardX + 15, amountCardY + 13, {
        characterSpacing: 0.85, lineBreak: false,
      });
    doc.font("Helvetica-Bold").fontSize(24).fillColor(COLORS.navy)
      .text(formatMoney(data.amount, data.currency), cardX + 15, amountCardY + 30, {
        width: cardWidth - 30, lineBreak: false,
      });
    doc.font("Helvetica").fontSize(8.1).fillColor(COLORS.muted)
      .text(amountWords, cardX + 15, amountCardY + 62, {
        width: cardWidth - 30, lineGap: 1.5,
      });
    doc.y = amountCardY + amountCardHeight + 13;

    const seller = sellerProfile();
    sectionHeading(doc, "01  Receipt details", documentTitle);
    keyValueGrid(doc, [
      { label: "Receipt number", value: data.receipt_number },
      { label: "Payment classification", value: data.payment_type === "down_payment" ? "Initial down payment" : "Instalment collection" },
      { label: "Payment date", value: formatDate(data.paid_on) },
      { label: "Recorded at", value: formatTimestamp(data.created_at) },
      { label: "Payment method", value: paymentMethodLabel(data.method) },
      { label: "Transaction reference", value: data.reference },
      { label: "Issued by", value: seller.name },
      { label: "Business address", value: seller.address },
      { label: "Seller telephone", value: seller.phone || "Not configured" },
      { label: "Seller email", value: seller.email || "Not configured" },
      { label: "Registration number", value: seller.registration || "Not configured" },
      { label: "Tax identification number", value: seller.taxId || "Not configured" },
    ], documentTitle);

    sectionHeading(doc, "02  Customer details", documentTitle);
    keyValueGrid(doc, [
      { label: "Received from", value: data.buyer_name },
      { label: "Customer telephone", value: data.buyer_phone },
      { label: "Customer email", value: data.buyer_email },
    ], documentTitle);

    sectionHeading(doc, "03  Vehicle and sale details", documentTitle);
    keyValueGrid(doc, [
      { label: "Vehicle", value: vehicle },
      { label: "Registration / IT number", value: data.vehicle_identifier },
      { label: "Chassis / VIN number", value: data.chassis_number },
      { label: "Original sale date", value: formatDate(data.sale_date) },
      { label: "Agreed sale price", value: formatMoney(data.sale_price_amount, data.sale_price_currency) },
      { label: "Payment arrangement", value: data.payment_mode === "installments" ? "Instalment plan" : "Paid in full arrangement" },
      { label: "Contract down payment", value: formatMoney(data.down_payment_amount, data.sale_price_currency) },
      { label: "Repayment frequency", value: data.installment_frequency },
      { label: "Scheduled instalments", value: data.installment_count },
      { label: "First instalment date", value: formatDate(data.first_installment_date) },
    ], documentTitle);

    sectionHeading(doc, "04  Account reconciliation", documentTitle);
    keyValueGrid(doc, [
      { label: "Previous collections", value: formatMoney(data.previous_paid_amount, data.currency) },
      { label: "This receipt", value: formatMoney(data.amount, data.currency) },
      { label: "Total collected to date", value: formatMoney(data.collected_to_date, data.currency) },
      { label: "Outstanding after this receipt", value: formatMoney(data.outstanding_after, data.currency) },
    ], documentTitle);

    if (data.payment_type === "down_payment") {
      paragraph(doc,
        "This receipt acknowledges the initial down payment entered against the vehicle sale. The amount is credited against the agreed contract price before the scheduled balance is collected.",
        documentTitle,
      );
    } else if (data.allocations.length) {
      sectionHeading(doc, "05  Instalment allocation", documentTitle);
      const x = 44;
      const widths = [56, 112, 112, 112, doc.page.width - 88 - 56 - 112 - 112 - 112];
      const headings = ["INSTALMENT", "DUE DATE", "SCHEDULED", "APPLIED NOW", "BALANCE AFTER"];
      const tableWidth = widths.reduce((sum, width) => sum + width, 0);
      const drawHeader = () => {
        const y = doc.y;
        doc.roundedRect(x, y, tableWidth, 24, 3).fill(COLORS.navySoft);
        let cursor = x;
        headings.forEach((heading, index) => {
          doc.font("Helvetica-Bold").fontSize(6.5).fillColor(COLORS.white)
            .text(heading, cursor + 6, y + 8, { width: widths[index] - 10, lineBreak: false });
          cursor += widths[index];
        });
        doc.y = y + 24;
      };

      ensureRoom(doc, 49, documentTitle);
      drawHeader();
      data.allocations.forEach((item, index) => {
        if (ensureRoom(doc, 25, documentTitle)) drawHeader();
        const y = doc.y;
        if (index % 2 === 0) doc.rect(x, y, tableWidth, 24).fill("#F7F9FB");
        const values = [
          "#" + item.installment_number,
          formatDate(item.due_date),
          formatMoney(item.scheduled_amount, data.currency),
          formatMoney(item.applied_amount, data.currency),
          formatMoney(item.balance_after, data.currency),
        ];
        let cursor = x;
        values.forEach((value, column) => {
          doc.font(column === 3 ? "Helvetica-Bold" : "Helvetica").fontSize(7.5).fillColor(COLORS.ink)
            .text(value, cursor + 6, y + 7, {
              width: widths[column] - 10,
              lineBreak: false,
              align: column >= 2 ? "right" : "left",
            });
          cursor += widths[column];
        });
        doc.moveTo(x, y + 24).lineTo(x + tableWidth, y + 24)
          .lineWidth(0.4).strokeColor(COLORS.line).stroke();
        doc.y = y + 24;
      });
    } else if (data.payment_type === "installment") {
      paragraph(doc,
        "No instalment allocation rows were attached to this payment record. Reconcile the payment ledger before relying on this receipt as a schedule-allocation statement.",
        documentTitle,
        { bold: true, color: "#9A4C32" },
      );
    }

    if (data.notes) {
      sectionHeading(doc, "06  Payment notes", documentTitle);
      paragraph(doc, data.notes, documentTitle);
    }

    sectionHeading(doc, "Acknowledgement", documentTitle);
    paragraph(doc,
      "AutoNation Rwanda acknowledges that the amount stated on this receipt has been entered as a payment received against the vehicle sale account identified above. This receipt relates only to the specific payment record shown and does not replace the sale agreement or confirm settlement of any other amount.",
      documentTitle,
    );
    signatureBlocks(doc, documentTitle, ["CUSTOMER / PAYER", "RECEIVED BY / AUTHORISED REPRESENTATIVE"]);
    drawDocumentNotice(doc,
      "Retain this receipt with the sale agreement and the customer's transaction evidence. For bank transfer or Mobile Money payments, verify the transaction reference against the relevant provider statement. This receipt is generated from the saved payment ledger.",
      documentTitle,
    );
  });
}

export async function generatePaymentReceiptPdf(data: PaymentReceiptPdfData) {
  return collectPdf((doc) => {
    const documentTitle = "INSTALLMENT PAYMENT RECEIPT";
    const amountWords = amountToWords(data.amount, data.currency);
    const vehicle = [data.model_year, data.make, data.model, data.trim].filter(Boolean).join(" ");
    drawMainHeader(doc, documentTitle, "Official acknowledgement of a payment recorded in the private ledger", data.receipt_number);

    const amountCardY = doc.y;
    doc.roundedRect(44, amountCardY, doc.page.width - 88, 84, 7).fillAndStroke("#F2F7F5", "#D5E5DC");
    doc.font("Helvetica-Bold").fontSize(7.5).fillColor(COLORS.green).text("AMOUNT RECEIVED", 58, amountCardY + 13, { characterSpacing: 0.8 });
    doc.font("Helvetica-Bold").fontSize(25).fillColor(COLORS.navy).text(formatMoney(data.amount, data.currency), 58, amountCardY + 29);
    doc.font("Helvetica").fontSize(8.2).fillColor(COLORS.muted).text(amountWords, 58, amountCardY + 61, { width: doc.page.width - 120 });
    doc.y = amountCardY + 98;

    sectionHeading(doc, "01  Receipt and collection details", documentTitle);
    const seller = sellerProfile();
    keyValueGrid(doc, [
      { label: "Issued by", value: seller.name },
      { label: "Business address", value: seller.address },
      { label: "Seller telephone", value: seller.phone || "Not configured" },
      { label: "Seller email", value: seller.email || "Not configured" },
      { label: "Registration number", value: seller.registration || "Not configured" },
      { label: "Tax identification number", value: seller.taxId || "Not configured" },
      { label: "Receipt number", value: data.receipt_number },
      { label: "Payment classification", value: data.payment_type === "down_payment" ? "Initial down payment" : "Instalment collection" },
      { label: "Payment date", value: formatDate(data.paid_on) },
      { label: "Recorded date and time", value: formatTimestamp(data.created_at) },
      { label: "Payment method", value: paymentMethodLabel(data.method) },
      { label: "Transaction / bank reference", value: data.reference },
      { label: "Down payment method on sale", value: data.down_payment_method },
      { label: "Down payment reference", value: data.down_payment_reference },
      { label: "Recorded by", value: data.recorded_by },
      { label: "Payment record ID", value: data.payment_id.toUpperCase() },
    ], documentTitle);

    sectionHeading(doc, "02  Customer details", documentTitle);
    keyValueGrid(doc, [
      { label: "Received from", value: data.buyer_name },
      { label: "Customer telephone", value: data.buyer_phone },
      { label: "Customer email", value: data.buyer_email },
    ], documentTitle);

    sectionHeading(doc, "03  Vehicle and sale details", documentTitle);
    keyValueGrid(doc, [
      { label: "Vehicle", value: vehicle },
      { label: "Registration / IT number", value: data.vehicle_identifier },
      { label: "Chassis / VIN number", value: data.chassis_number },
      { label: "Original sale date", value: formatDate(data.sale_date) },
      { label: "Agreed sale price", value: formatMoney(data.sale_price_amount, data.sale_price_currency) },
      { label: "Payment arrangement", value: data.payment_mode === "installments" ? "Instalment plan" : "Paid in full arrangement" },
      { label: "Contract down payment", value: formatMoney(data.down_payment_amount, data.sale_price_currency) },
      { label: "Repayment frequency", value: data.installment_frequency },
      { label: "Scheduled instalments", value: data.installment_count },
      { label: "First instalment date", value: formatDate(data.first_installment_date) },
    ], documentTitle);

    sectionHeading(doc, "04  Account reconciliation", documentTitle);
    keyValueGrid(doc, [
      { label: "Previous collections", value: formatMoney(data.previous_paid_amount, data.currency) },
      { label: "This receipt", value: formatMoney(data.amount, data.currency) },
      { label: "Total collected to date", value: formatMoney(data.collected_to_date, data.currency) },
      { label: "Outstanding after this receipt", value: formatMoney(data.outstanding_after, data.currency) },
    ], documentTitle);

    if (data.payment_type === "down_payment") {
      paragraph(doc, "This receipt acknowledges the initial down payment recorded with the vehicle sale. The amount is credited against the agreed contract price before the scheduled balance is collected.", documentTitle);
    } else if (data.allocations.length) {
      sectionHeading(doc, "05  Instalment allocation", documentTitle);
      const x = 44;
      const widths = [56, 112, 112, 112, doc.page.width - 88 - 56 - 112 - 112 - 112];
      const headings = ["INSTALMENT", "DUE DATE", "SCHEDULED", "APPLIED NOW", "BALANCE AFTER"];
      const tableWidth = widths.reduce((sum, width) => sum + width, 0);
      const drawHeader = () => {
        const y = doc.y;
        doc.rect(x, y, tableWidth, 23).fill(COLORS.navySoft);
        let cursor = x;
        headings.forEach((heading, index) => {
          doc.font("Helvetica-Bold").fontSize(6.8).fillColor(COLORS.white).text(heading, cursor + 6, y + 8, { width: widths[index] - 10, lineBreak: false });
          cursor += widths[index];
        });
        doc.y = y + 23;
      };
      drawHeader();
      data.allocations.forEach((item, index) => {
        ensureRoom(doc, 24, documentTitle);
        if (doc.y === 77) drawHeader();
        const y = doc.y;
        if (index % 2 === 0) doc.rect(x, y, tableWidth, 23).fill("#F8FAFC");
        const values = [
          "#" + item.installment_number,
          formatDate(item.due_date),
          formatMoney(item.scheduled_amount, data.currency),
          formatMoney(item.applied_amount, data.currency),
          formatMoney(item.balance_after, data.currency),
        ];
        let cursor = x;
        values.forEach((value, column) => {
          doc.font(column === 3 ? "Helvetica-Bold" : "Helvetica").fontSize(7.6).fillColor(COLORS.ink)
            .text(value, cursor + 6, y + 7, { width: widths[column] - 10, lineBreak: false });
          cursor += widths[column];
        });
        doc.moveTo(x, y + 23).lineTo(x + tableWidth, y + 23).lineWidth(0.4).strokeColor(COLORS.line).stroke();
        doc.y = y + 23;
      });
    } else if (data.payment_type === "installment") {
      paragraph(doc, "No installment allocation rows were attached to this payment record. Reconcile the payment ledger before relying on this receipt as a schedule-allocation statement.", documentTitle, { bold: true, color: "#9A4C32" });
    }

    if (data.notes) {
      sectionHeading(doc, "06  Payment notes", documentTitle);
      paragraph(doc, data.notes, documentTitle);
    }

    sectionHeading(doc, "Acknowledgement", documentTitle);
    paragraph(doc,
      "AutoNation Rwanda acknowledges that the amount stated on this receipt has been entered as a payment received against the vehicle sale account identified above. This receipt relates only to the specific payment record shown and does not replace the sale agreement or prove settlement of any other amount.",
      documentTitle,
    );
    signatureBlocks(doc, documentTitle);
    drawDocumentNotice(doc,
      "Keep this receipt with the sale agreement and the customer's transaction evidence. For bank transfer or Mobile Money payments, the transaction reference should be checked against the relevant provider statement. This receipt is generated from the saved payment ledger and should not be altered after issue.",
      documentTitle,
    );
  });
}
