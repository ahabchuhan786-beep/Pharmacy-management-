import { jsPDF } from "jspdf";
import { Capacitor } from "@capacitor/core";
import { Filesystem, Directory, Encoding } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import { Order, PharmacySettings, Product, PriceListVersion, StockSummaryItem, Quotation, RecoveryRecord, ProductHistoryEntry } from "../types";
import { DEFAULT_SETTINGS } from "../data/defaultData";
import { convertRupeesToWords } from "./numberToWords";

/**
 * Robust date and time formatter for PDF outputs
 */
export function getFormattedDateTime(dateString?: string): {
  formattedDate: string;
  formattedTime: string;
  fullDateTime: string;
} {
  const now = new Date();
  let targetDate = now;

  if (dateString) {
    const parsed = new Date(dateString);
    if (!isNaN(parsed.getTime())) {
      targetDate = parsed;
    }
  }

  const day = String(targetDate.getDate()).padStart(2, "0");
  const month = String(targetDate.getMonth() + 1).padStart(2, "0");
  const year = targetDate.getFullYear();
  const formattedDate = `${day}/${month}/${year}`;

  let hours = now.getHours();
  const minutes = String(now.getMinutes()).padStart(2, "0");
  const ampm = hours >= 12 ? "PM" : "AM";
  hours = hours % 12;
  hours = hours ? hours : 12;
  const formattedTime = `${String(hours).padStart(2, "0")}:${minutes} ${ampm}`;

  return {
    formattedDate,
    formattedTime,
    fullDateTime: `${formattedDate} ${formattedTime}`,
  };
}

export function getThermalReceiptTimestamp(order: Pick<Order, "orderDate" | "createdAt">): string {
  const now = new Date();
  let dateObj = now;
  if (order.createdAt) {
    const parsedCreated = new Date(order.createdAt);
    if (!isNaN(parsedCreated.getTime())) {
      dateObj = parsedCreated;
    }
  }

  let day = String(dateObj.getDate()).padStart(2, "0");
  let month = String(dateObj.getMonth() + 1).padStart(2, "0");
  let year = String(dateObj.getFullYear());

  if (order.orderDate && /^\d{4}-\d{2}-\d{2}$/.test(order.orderDate.trim())) {
    const [y, m, d] = order.orderDate.trim().split("-");
    year = y;
    month = m;
    day = d;
  }

  const hh = String(dateObj.getHours()).padStart(2, "0");
  const mm = String(dateObj.getMinutes()).padStart(2, "0");
  const ss = String(dateObj.getSeconds()).padStart(2, "0");
  return `${day}/${month}/${year} ${hh}:${mm}:${ss}`;
}

export function generateOrderPdf(order: Order, settings: PharmacySettings): jsPDF {
  const template =
    order.pdfTemplate ||
    (order.documentType === "bill" ? "thermal_bill" : settings.defaultPdfTemplate || "nafees_ak");

  if (template === "thermal_bill" || (order.documentType === "bill" && !order.pdfTemplate)) {
    return createThermalBillPdf(order, settings);
  }

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  if (template === "simple_list") {
    renderSimpleListTemplate(doc, order, settings);
  } else if (template === "professional_po") {
    renderProfessionalPoTemplate(doc, order, settings);
  } else {
    renderNafeesAkInvoiceTemplate(doc, order, settings);
  }

  return doc;
}

function createThermalBillPdf(order: Order, settings: PharmacySettings): jsPDF {
  const pageWidth = 80;
  const marginX = 4.5;
  const rightEdge = pageWidth - marginX;
  const printableWidth = pageWidth - marginX * 2; // 71mm
  const centerX = pageWidth / 2;

  const fmtAmt = (val: number) =>
    (Number(val) || 0).toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });

  // Compute data values matching the 5-column receipt math
  const items = order.items || [];
  let grossSum = 0;
  let itemDiscSum = 0;
  items.forEach((it) => {
    const qty = Number(it.quantity) || 0;
    const rate = Number(it.rate) || 0;
    const lineGross = qty * rate;
    const lineNet = Number(it.amount) ?? lineGross;
    const lineDisc = Math.max(0, lineGross - lineNet);
    grossSum += lineGross;
    itemDiscSum += lineDisc;
  });

  const extraDiscount = Number(order.discount) || 0;
  const totalDiscount = itemDiscSum + extraDiscount;
  const totalTax = (Number(order.tax) || 0) + (Number(order.advanceTax) || 0);
  const prevPending = Number(order.previousPendingAmount) || 0;
  const invoiceNet = Math.max(0, grossSum - totalDiscount + totalTax);
  const totalBalance = invoiceNet + prevPending;

  const pharmacyTitle = (settings.pharmacyName || "NAFEES PHARMACY").trim().toUpperCase();
  const addrStr = (settings.address || "").trim();
  const phoneStr = (settings.phone || "").trim();
  const billNo = (order.orderNumber || "001").trim();
  const timestamp = getThermalReceiptTimestamp(order);
  const customerDisplay = (order.customerName || "").trim() || "CASH SALES";
  const remarksStr = (order.notes || "").trim();
  const refStr = (order.summaryNo || "").trim();
  const salesmanStr = (order.salesman || settings.defaultSalesman || "ADNAN").trim().toUpperCase();
  const footerStr =
    (settings.thermalFooterText || "").trim() ||
    `(Thank you for your business! ${settings.pharmacyName || "Pharmacy"}${
      phoneStr ? `\nPh ${phoneStr}` : ""
    })`;

  // Measure using a scratch jsPDF instance so page height matches content tightly
  const measureDoc = new jsPDF({ orientation: "portrait", unit: "mm", format: [80, 140] });

  const renderOntoDoc = (doc: jsPDF, measureOnly: boolean): number => {
    let y = 7.5;

    // Header: Centered Pharmacy Name, Address, Phone
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12.5);
    doc.setTextColor(15, 23, 42);
    const titleLines = doc.splitTextToSize(pharmacyTitle, printableWidth);
    titleLines.forEach((ln: string) => {
      if (!measureOnly) doc.text(ln, centerX, y, { align: "center", baseline: "middle" });
      y += 4.5;
    });

    if (addrStr) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.2);
      doc.setTextColor(30, 41, 59);
      const addrLines = doc.splitTextToSize(addrStr, 54);
      addrLines.forEach((ln: string) => {
        if (!measureOnly) doc.text(ln, centerX, y, { align: "center", baseline: "middle" });
        y += 3.4;
      });
    }

    if (phoneStr) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.2);
      doc.setTextColor(30, 41, 59);
      if (!measureOnly) {
        doc.text(`Phone # ${phoneStr}`, centerX, y, { align: "center", baseline: "middle" });
      }
      y += 4.2;
    }

    y += 4.2;

    // Metadata Row 1: No . {billNo}    DD/MM/YYYY HH:mm:ss
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.8);
    doc.setTextColor(15, 23, 42);
    if (!measureOnly) doc.text(`No . ${billNo}`, marginX, y, { baseline: "middle" });

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.2);
    if (!measureOnly) doc.text(timestamp, rightEdge, y, { align: "right", baseline: "middle" });
    y += 4.5;

    // Metadata Row 2: M/s: {customer}
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.8);
    const msLines = doc.splitTextToSize(`M/s: ${customerDisplay}`, printableWidth);
    msLines.forEach((ln: string) => {
      if (!measureOnly) doc.text(ln, marginX, y, { baseline: "middle" });
      y += 3.8;
    });

    // Metadata Row 3: Remarks: ...      Ref.: ...
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.3);
    const remarksLines = doc.splitTextToSize(`Remarks: ${remarksStr}`, 38);
    const refLines = doc.splitTextToSize(`Ref.: ${refStr}`, 28);
    const metaRows = Math.max(1, remarksLines.length, refLines.length);
    for (let i = 0; i < metaRows; i++) {
      if (!measureOnly) {
        if (remarksLines[i]) doc.text(remarksLines[i], marginX, y, { baseline: "middle" });
        if (refLines[i]) doc.text(refLines[i], 45.5, y, { baseline: "middle" });
      }
      y += 3.4;
    }

    y += 0.5;

    const drawDottedRule = (ruleY: number) => {
      if (measureOnly) return;
      doc.setDrawColor(45, 55, 72);
      doc.setLineWidth(0.22);
      doc.setLineDashPattern([0.45, 0.7], 0);
      doc.line(marginX, ruleY, rightEdge, ruleY);
      doc.setLineDashPattern([], 0);
    };

    // Table Header with dotted top & bottom rules
    drawDottedRule(y);
    y += 2.7;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.2);
    doc.setTextColor(15, 23, 42);
    const colQtyX = 34.5;
    const colPriceX = 47.0;
    const colDiscX = 56.8;
    const colTotalX = rightEdge;

    if (!measureOnly) {
      doc.text("Item Name", marginX, y, { baseline: "middle" });
      doc.text("Qty", colQtyX, y, { align: "right", baseline: "middle" });
      doc.text("Price", colPriceX, y, { align: "right", baseline: "middle" });
      doc.text("Disc", colDiscX, y, { align: "right", baseline: "middle" });
      doc.text("Total", colTotalX, y, { align: "right", baseline: "middle" });
    }

    y += 2.1;
    drawDottedRule(y);
    y += 3.2;

    // Item Rows
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.2);
    items.forEach((it) => {
      const qty = Number(it.quantity) || 0;
      const rate = Number(it.rate) || 0;
      const lineGross = qty * rate;
      const lineNet = Number(it.amount) ?? lineGross;
      const lineDisc = Math.max(0, lineGross - lineNet);

      const nameLines = doc.splitTextToSize((it.productName || "").trim() || "Item", 25.0);
      if (!measureOnly) {
        nameLines.forEach((ln: string, li: number) => {
          doc.text(ln, marginX, y + li * 3.4, { baseline: "middle" });
        });
        doc.text(String(qty), colQtyX, y, { align: "right", baseline: "middle" });
        doc.text(rate.toFixed(2), colPriceX, y, { align: "right", baseline: "middle" });
        if (lineDisc > 0.005) {
          doc.text(lineDisc.toFixed(2), colDiscX, y, { align: "right", baseline: "middle" });
        }
        doc.text(lineNet.toFixed(2), colTotalX, y, { align: "right", baseline: "middle" });
      }
      y += Math.max(1, nameLines.length) * 3.4 + 1.1;
    });

    if (items.length === 0) {
      y += 4;
    }

    // Dotted bottom border of items table
    drawDottedRule(y - 0.3);
    y += 3.2;

    // Total items count
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.4);
    if (!measureOnly) {
      doc.text(`Total items: ${items.length}`, marginX, y, { baseline: "middle" });
    }
    y += 4.3;

    // Gross Total & Disc
    if (!measureOnly) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.4);
      doc.text("Gross Total :", 30.5, y, { baseline: "middle" });
      doc.text(fmtAmt(grossSum), rightEdge, y, { align: "right", baseline: "middle" });
    }
    y += 4.3;

    if (!measureOnly) {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.4);
      doc.text("Disc:", 38.5, y, { baseline: "middle" });
      doc.text(fmtAmt(totalDiscount), rightEdge, y, { align: "right", baseline: "middle" });
    }
    y += 4.3;

    if (totalTax > 0.005) {
      if (!measureOnly) {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8.2);
        doc.text("Tax:", 38.5, y, { baseline: "middle" });
        doc.text(fmtAmt(totalTax), rightEdge, y, { align: "right", baseline: "middle" });
      }
      y += 4.0;
    }

    if (prevPending > 0.005) {
      if (!measureOnly) {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8.2);
        doc.text("Prev. Pending:", 30.5, y, { baseline: "middle" });
        doc.text(fmtAmt(prevPending), rightEdge, y, { align: "right", baseline: "middle" });
      }
      y += 4.0;
    }

    y += 3.5;

    // Salesman | Net Total. | Net Amount
    if (!measureOnly) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.6);
      doc.text(salesmanStr, marginX, y, { baseline: "middle" });
      doc.text("Net Total.", 32.5, y, { baseline: "middle" });
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10.8);
      doc.text(fmtAmt(totalBalance), rightEdge, y, { align: "right", baseline: "middle" });
    }
    y += 11.5;

    // Bottom small note
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.4);
    doc.setTextColor(51, 65, 85);
    const footerParagraphs = footerStr.split(/\r?\n/);
    footerParagraphs.forEach((para) => {
      const wrapped = doc.splitTextToSize(para, printableWidth);
      wrapped.forEach((ln: string) => {
        if (!measureOnly) doc.text(ln, marginX, y, { baseline: "middle" });
        y += 3.2;
      });
    });

    return y;
  };

  const endY = renderOntoDoc(measureDoc, true);
  const receiptHeight = Math.max(102, Math.ceil(endY + 7));
  const finalDoc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: [pageWidth, receiptHeight],
  });
  renderOntoDoc(finalDoc, false);
  return finalDoc;
}

/**
 * Shared footer pagination stamp helper across all invoice templates
 */
function stampInvoicePageNumbers(
  doc: jsPDF,
  margin: number,
  pageWidth: number,
  pageHeight: number,
  fullDateTime: string,
  isBill = false
) {
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(`Printed: ${fullDateTime}`, margin, pageHeight - 5);
    doc.text(`Page ${p} of ${totalPages}`, pageWidth / 2, pageHeight - 5, { align: "center" });
    doc.text(isBill ? "PharmaFlow Bill" : "PharmaFlow Invoice", pageWidth - margin, pageHeight - 5, { align: "right" });
  }
}

/**
 * 1. NAFEES / AK PHARMACY INVOICE TEMPLATE
 * Centered, large-text A4 layout with dynamic row wrapping and height-aware pagination:
 * [# | Item Description | Batch | Rate | Qty | Bon | Gross | Disc % | Net Amt]
 */
function renderNafeesAkInvoiceTemplate(doc: jsPDF, order: Order, settings: PharmacySettings) {
  const isBill = order.documentType === "bill";
  const pageWidth = 210;
  const pageHeight = 297;
  const margin = 10;
  const printableWidth = pageWidth - margin * 2; // 190mm (strictly centered on 210mm A4)
  const dtInfo = getFormattedDateTime(order.orderDate);
  const maxPageBottom = pageHeight - 13;

  // 9 columns summing strictly to 190mm
  const cols = [
    { label: "#", width: 9, align: "center" as const },
    { label: "Item Description", width: 68, align: "left" as const },
    { label: "Batch", width: 16, align: "center" as const },
    { label: "Rate", width: 19, align: "right" as const },
    { label: "Qty", width: 13, align: "center" as const },
    { label: "Bon", width: 11, align: "center" as const },
    { label: "Gross", width: 20, align: "right" as const },
    { label: "Disc %", width: 13, align: "right" as const },
    { label: "Net Amt", width: 21, align: "right" as const },
  ];

  let currentY = margin;

  // --- PAGE 1: CENTERED HEADER SECTION ---
  if (settings.logoUrl) {
    try {
      const logoSize = 18;
      doc.addImage(settings.logoUrl, (pageWidth - logoSize) / 2, currentY, logoSize, logoSize);
      currentY += logoSize + 2.5;
    } catch (e) {
      console.warn("Could not embed logo in PDF", e);
    }
  }

  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.setTextColor(15, 23, 42);
  doc.text((settings.pharmacyName || "AK PHARMACY").toUpperCase(), pageWidth / 2, currentY + 4, {
    align: "center",
    baseline: "middle",
  });
  currentY += 8.5;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(55, 65, 81);
  const addrLines = doc.splitTextToSize(
    settings.address || "16, Sahiwal Estate, Arif Road, Sahiwal",
    printableWidth - 10
  );
  addrLines.forEach((line: string) => {
    doc.text(line, pageWidth / 2, currentY, { align: "center", baseline: "middle" });
    currentY += 4.5;
  });

  const contactLine = `Phone: ${settings.phone || "040-4500933, 34"}  |  Lic. No.: ${
    settings.licenseNo || "02-367-0154-110890D"
  }  |  NTN #: ${settings.ntn || "3159783-1"}`;
  doc.setFontSize(8.8);
  const contactLines = doc.splitTextToSize(contactLine, printableWidth - 6);
  contactLines.forEach((line: string) => {
    doc.text(line, pageWidth / 2, currentY, { align: "center", baseline: "middle" });
    currentY += 4.2;
  });

  currentY += 1;
  doc.setDrawColor(30, 41, 59);
  doc.setLineWidth(0.5);
  doc.line(margin, currentY, pageWidth - margin, currentY);

  // Centered Title Pill
  currentY += 3;
  const badgeW = 68;
  const badgeH = 7.5;
  doc.setFillColor(241, 245, 249);
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.3);
  doc.roundedRect((pageWidth - badgeW) / 2, currentY, badgeW, badgeH, 1.5, 1.5, "FD");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(isBill ? "SALE BILL" : "SALE ORDER / INVOICE", pageWidth / 2, currentY + badgeH / 2, {
    align: "center",
    baseline: "middle",
  });

  // --- CUSTOMER & ORDER INFO GRID ---
  currentY += badgeH + 3.5;
  const infoBoxY = currentY;
  const midX = margin + printableWidth * 0.56;
  const leftValMaxW = printableWidth * 0.56 - 35;
  const rightValMaxW = printableWidth * 0.44 - 28;

  doc.setFontSize(8.8);
  const custNameText = order.customerName || "WALK-IN / COUNTER PHARMACY";
  const addrStr = [order.customerAddress, order.customerCity].filter(Boolean).join(", ") || "---";
  const licNtnPhone = `${order.customerLicenseNo || "---"} / ${order.customerNtn || "---"}${
    order.customerPhone ? " | Ph: " + order.customerPhone : ""
  }`;

  doc.setFont("helvetica", "normal");
  const custLines = doc.splitTextToSize(custNameText, leftValMaxW);
  const addrBoxLines = doc.splitTextToSize(addrStr, leftValMaxW);
  const licLines = doc.splitTextToSize(licNtnPhone, leftValMaxW);
  const priceLines = doc.splitTextToSize(order.priceListVersion || "Price List v1", rightValMaxW);

  const linePitch = 4.6;
  const leftContentLines = Math.max(1, custLines.length) + 1 + Math.max(1, addrBoxLines.length) + Math.max(1, licLines.length);
  const rightContentLines = 3 + Math.max(1, priceLines.length);
  const infoBoxHeight = Math.max(leftContentLines, rightContentLines) * linePitch + 5;

  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.25);
  doc.rect(margin, infoBoxY, printableWidth, infoBoxHeight);
  doc.line(midX, infoBoxY, midX, infoBoxY + infoBoxHeight);

  // Left Column - Customer Details
  const leftX = margin + 3;
  const leftValX = leftX + 29;
  let leftY = infoBoxY + 4.5;

  const drawInfoRow = (label: string, lines: string[], x: number, valX: number, yStart: number) => {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.8);
    doc.setTextColor(51, 65, 85);
    doc.text(label, x, yStart, { baseline: "middle" });
    doc.setFont("helvetica", "normal");
    doc.setTextColor(15, 23, 42);
    lines.forEach((ln, idx) => {
      doc.text(ln, valX, yStart + idx * linePitch, { baseline: "middle" });
    });
    return yStart + Math.max(1, lines.length) * linePitch;
  };

  leftY = drawInfoRow("Customer:", custLines, leftX, leftValX, leftY);
  leftY = drawInfoRow("Cust. Code:", [order.customerCode || "---"], leftX, leftValX, leftY);
  leftY = drawInfoRow("Address:", addrBoxLines, leftX, leftValX, leftY);
  drawInfoRow("Lic. / NTN:", licLines, leftX, leftValX, leftY);

  // Right Column - Order, Date & Salesman Details
  const rightX = midX + 3;
  const rightValX = rightX + 23;
  let rightY = infoBoxY + 4.5;

  rightY = drawInfoRow(isBill ? "Bill No.:" : "Order No.:", [order.orderNumber || "001"], rightX, rightValX, rightY);
  rightY = drawInfoRow(isBill ? "Bill Date:" : "Order Date:", [dtInfo.formattedDate], rightX, rightValX, rightY);
  rightY = drawInfoRow("Salesman:", [order.salesman || settings.defaultSalesman || "ADNAN"], rightX, rightValX, rightY);
  drawInfoRow("Price List:", priceLines, rightX, rightValX, rightY);

  // --- ITEM TABLE ---
  currentY = infoBoxY + infoBoxHeight + 3.5;
  const headerHeight = 7.5;
  const baseRowHeight = 6.5;

  const drawTableHeader = (y: number) => {
    doc.setFillColor(235, 240, 248);
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.25);
    doc.rect(margin, y, printableWidth, headerHeight, "FD");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);

    let colX = margin;
    cols.forEach((col) => {
      const textX =
        colX + (col.align === "center" ? col.width / 2 : col.align === "right" ? col.width - 2 : 2);
      doc.text(col.label, textX, y + headerHeight / 2, { align: col.align, baseline: "middle" });
      colX += col.width;
      if (colX < margin + printableWidth) {
        doc.line(colX, y, colX, y + headerHeight);
      }
    });
  };

  const drawContinuationHeader = (pageNumber: number) => {
    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.25);
    doc.rect(margin, margin, printableWidth, 14, "FD");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text(
      `${(settings.pharmacyName || "AK PHARMACY").toUpperCase()} — ${isBill ? "SALE BILL" : "SALE ORDER / INVOICE"} (Cont. Pg ${pageNumber})`,
      pageWidth / 2,
      margin + 4.8,
      { align: "center", baseline: "middle" }
    );

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(51, 65, 85);
    doc.text(
      `${isBill ? "Bill" : "Order"} #: ${order.orderNumber}   |   Date: ${dtInfo.formattedDate}   |   Customer: ${
        order.customerName || "Counter Sale"
      }`,
      pageWidth / 2,
      margin + 10.2,
      { align: "center", baseline: "middle" }
    );

    currentY = margin + 16.5;
    drawTableHeader(currentY);
    currentY += headerHeight;
  };

  drawTableHeader(currentY);
  currentY += headerHeight;

  let totalQty = 0;
  let pageCount = 1;

  order.items.forEach((item, index) => {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);

    const itemRate = Number(item.rate) || 0;
    const itemQty = Number(item.quantity) || 0;
    const gross = itemRate * itemQty;
    const net = item.amount !== undefined ? Number(item.amount) || 0 : gross;
    const discPercent = Number(item.disc2 || item.disc1 || 0);
    const prodName = String(item.productName || "Item");
    totalQty += itemQty;

    const wrappedName = doc.splitTextToSize(prodName, cols[1].width - 4);
    const thisRowHeight = Math.max(baseRowHeight, wrappedName.length * 4.2 + 2.4);

    // Reserve ~11mm at bottom of overflowing page for clean continuation banner
    if (currentY + thisRowHeight > maxPageBottom - 10) {
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(148, 163, 184);
      doc.rect(margin, currentY + 2, printableWidth, 7, "FD");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.8);
      doc.setTextColor(30, 64, 175);
      doc.text(
        `--- CONTINUED ON PAGE ${pageCount + 1} (Remaining ${order.items.length - index} items) ---`,
        pageWidth / 2,
        currentY + 5.5,
        { align: "center", baseline: "middle" }
      );

      doc.addPage();
      pageCount++;
      drawContinuationHeader(pageCount);
    }

    const isEven = index % 2 === 1;
    doc.setDrawColor(180, 188, 200);
    doc.setLineWidth(0.2);
    if (isEven) {
      doc.setFillColor(248, 250, 252);
      doc.rect(margin, currentY, printableWidth, thisRowHeight, "FD");
    } else {
      doc.rect(margin, currentY, printableWidth, thisRowHeight);
    }

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);

    const values: Array<string | string[]> = [
      (index + 1).toString(),
      wrappedName,
      item.batch || "-",
      itemRate.toLocaleString("en-PK", { minimumFractionDigits: 2 }),
      itemQty.toString(),
      (item.bon || 0).toString(),
      gross.toLocaleString("en-PK", { minimumFractionDigits: 2 }),
      discPercent > 0 ? discPercent.toFixed(2) : "0.00",
      net.toLocaleString("en-PK", { minimumFractionDigits: 2 }),
    ];

    let rowX = margin;
    const rowMidY = currentY + thisRowHeight / 2;
    cols.forEach((col, cIdx) => {
      const textX =
        rowX + (col.align === "center" ? col.width / 2 : col.align === "right" ? col.width - 2 : 2);
      const val = values[cIdx];

      if (cIdx === 8) {
        doc.setFont("helvetica", "bold");
      } else {
        doc.setFont("helvetica", "normal");
      }

      if (Array.isArray(val)) {
        const blockH = (val.length - 1) * 4.2;
        const firstLineY = rowMidY - blockH / 2;
        val.forEach((lineStr, lIdx) => {
          doc.text(lineStr, textX, firstLineY + lIdx * 4.2, { align: col.align, baseline: "middle" });
        });
      } else {
        doc.text(val, textX, rowMidY, { align: col.align, baseline: "middle" });
      }

      rowX += col.width;
      if (rowX < margin + printableWidth) {
        doc.setDrawColor(180, 188, 200);
        doc.line(rowX, currentY, rowX, currentY + thisRowHeight);
      }
    });

    currentY += thisRowHeight;
  });

  // Pad minimum rows when only a few items exist on Page 1 for balanced invoice frame
  if (pageCount === 1 && order.items.length < 5) {
    const emptyRows = 5 - order.items.length;
    for (let r = 0; r < emptyRows; r++) {
      if (currentY + baseRowHeight > maxPageBottom - 68) break;
      doc.setDrawColor(180, 188, 200);
      doc.rect(margin, currentY, printableWidth, baseRowHeight);
      let rX = margin;
      cols.forEach((col) => {
        rX += col.width;
        if (rX < margin + printableWidth) {
          doc.line(rX, currentY, rX, currentY + baseRowHeight);
        }
      });
      currentY += baseRowHeight;
    }
  }

  // Estimate totals + footer height; move cleanly to new page if insufficient room
  const estTotalsH = 36;

  const remarksText =
    settings.footerRemarks ||
    DEFAULT_SETTINGS.footerRemarks ||
    "All surgical items/stock must be checked immediately upon receipt of every supply. Any shortage, missing item, damaged item, or discrepancy must be reported immediately to the concerned person/supplier. Once the stock has been received and verified, any later claim regarding shortage or missing items may not be entertained.";
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  const splitRemarks = doc.splitTextToSize(remarksText, printableWidth - 22);
  const estRemarksH = Math.max(11, splitRemarks.length * 3.8 + 5);
  const estSigBarH = settings.signatureUrl ? 19 : 14;
  const estFooterH = estRemarksH + estSigBarH;
  const totalSummaryHeight = 3 + estTotalsH + 3 + estFooterH;

  if (currentY + totalSummaryHeight > maxPageBottom) {
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(148, 163, 184);
    doc.rect(margin, currentY + 2, printableWidth, 7, "FD");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.8);
    doc.setTextColor(30, 64, 175);
    doc.text(
      `--- SUMMARY & TOTALS CONTINUED ON PAGE ${pageCount + 1} ---`,
      pageWidth / 2,
      currentY + 5.5,
      { align: "center", baseline: "middle" }
    );

    doc.addPage();
    pageCount++;
    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(148, 163, 184);
    doc.rect(margin, margin, printableWidth, 14, "FD");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text(
      `${(settings.pharmacyName || "AK PHARMACY").toUpperCase()} — ${isBill ? "BILL SUMMARY" : "INVOICE SUMMARY"} (Pg ${pageCount})`,
      pageWidth / 2,
      margin + 5,
      { align: "center", baseline: "middle" }
    );
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(51, 65, 85);
    doc.text(
      `${isBill ? "Bill" : "Order"} #: ${order.orderNumber}   |   Date: ${dtInfo.formattedDate}   |   Customer: ${order.customerName || "Counter Sale"}`,
      pageWidth / 2,
      margin + 10.2,
      { align: "center", baseline: "middle" }
    );
    currentY = margin + 17;
  }

  renderTotalsAndFooter(doc, order, settings, currentY, margin, printableWidth, pageWidth, totalQty, dtInfo);
  stampInvoicePageNumbers(doc, margin, pageWidth, pageHeight, dtInfo.fullDateTime, isBill);
}

/**
 * Shared Totals & Summary Block + Centered 4-Column Signature Footer
 */
function renderTotalsAndFooter(
  doc: jsPDF,
  order: Order,
  settings: PharmacySettings,
  startY: number,
  margin: number,
  printableWidth: number,
  _pageWidth: number,
  totalQty: number,
  dtInfo: { formattedDate: string; formattedTime: string; fullDateTime: string }
) {
  let currentY = startY + 3;
  const totalsBoxY = currentY;

  const subtotal = Number(order.subtotal) || 0;
  const discount = Number(order.discount) || 0;
  const tax = Number(order.tax) || 0;
  const advanceTax = Number(order.advanceTax) || 0;
  const invoiceNetAmount = Math.max(0, subtotal - discount + tax + advanceTax);

  const prevPending = Number(order.previousPendingAmount) || 0;
  const totalBalance = invoiceNetAmount + prevPending;
  const paid = order.paidAmount !== undefined ? Number(order.paidAmount) : Number(order.grandTotal);
  const pending = order.pendingAmount !== undefined ? Number(order.pendingAmount) : Math.max(0, Number(order.grandTotal) - paid);

  const wordsBoxWidth = printableWidth * 0.55;
  const financialBoxX = margin + wordsBoxWidth + 2.5;
  const financialBoxWidth = printableWidth - wordsBoxWidth - 2.5;

  const wordsText = convertRupeesToWords(totalBalance);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  const wrappedWords = doc.splitTextToSize(wordsText, wordsBoxWidth - 6);

  const totalsBoxHeight = Math.max(36, 21 + wrappedWords.length * 4.2);

  const paymentStatus = order.paymentStatus || (pending === 0 ? "Paid" : paid > 0 ? "Partial" : "Unpaid");

  // Left Box: Counts, Status & Amount in Words
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.25);
  doc.rect(margin, totalsBoxY, wordsBoxWidth, totalsBoxHeight);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.8);
  doc.setTextColor(51, 65, 85);
  doc.text("Total Items:", margin + 3, totalsBoxY + 5, { baseline: "middle" });
  doc.setFont("helvetica", "normal");
  doc.setTextColor(15, 23, 42);
  doc.text(`${order.items.length} Lines   |   Total Qty: ${totalQty} Pcs`, margin + 25, totalsBoxY + 5, {
    baseline: "middle",
  });

  doc.setFont("helvetica", "bold");
  doc.setTextColor(51, 65, 85);
  doc.text("Status:", margin + 3, totalsBoxY + 10.2, { baseline: "middle" });
  doc.setTextColor(
    paymentStatus === "Paid" ? 16 : paymentStatus === "Partial" ? 180 : 200,
    paymentStatus === "Paid" ? 130 : paymentStatus === "Partial" ? 100 : 30,
    paymentStatus === "Paid" ? 60 : 30
  );
  doc.text(
    `${paymentStatus.toUpperCase()} (${order.paymentMethod || "Cash"})${
      order.dueDate && pending > 0 ? `  |  Due: ${order.dueDate}` : ""
    }`,
    margin + 25,
    totalsBoxY + 10.2,
    { baseline: "middle" }
  );

  doc.setDrawColor(226, 232, 240);
  doc.line(margin + 3, totalsBoxY + 13.8, margin + wordsBoxWidth - 3, totalsBoxY + 13.8);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  doc.text("Amount in Words:", margin + 3, totalsBoxY + 17.5, { baseline: "middle" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  wrappedWords.forEach((line: string, idx: number) => {
    doc.text(line, margin + 3, totalsBoxY + 22 + idx * 4.2, { baseline: "middle" });
  });

  // Right Box: Financial Breakdown
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(148, 163, 184);
  doc.rect(financialBoxX, totalsBoxY, financialBoxWidth, totalsBoxHeight, "FD");

  const finLines: Array<{ label: string; val: string; bold?: boolean; alert?: boolean; highlight?: boolean }> = [
    { label: "Gross Amount:", val: `Rs. ${subtotal.toLocaleString("en-PK", { minimumFractionDigits: 2 })}` },
    { label: "Discount / Tax:", val: `Rs. ${discount > 0 ? `-${discount}` : "0.00"} / ${tax + advanceTax}` },
    {
      label: "Net Amount:",
      val: `Rs. ${invoiceNetAmount.toLocaleString("en-PK", { minimumFractionDigits: 2 })}`,
      bold: true,
      highlight: true,
    },
    {
      label: "Previous Pending:",
      val: `Rs. ${prevPending.toLocaleString("en-PK", { minimumFractionDigits: 2 })}`,
      bold: prevPending > 0,
    },
    {
      label: "Total Balance:",
      val: `Rs. ${totalBalance.toLocaleString("en-PK", { minimumFractionDigits: 2 })}`,
      bold: true,
      highlight: true,
    },
  ];

  const stepY = totalsBoxHeight / (finLines.length + 0.4);
  let finY = totalsBoxY + stepY * 0.7;
  finLines.forEach((fl) => {
    if (fl.highlight) {
      doc.setDrawColor(203, 213, 225);
      doc.line(financialBoxX + 2.5, finY - stepY * 0.45, financialBoxX + financialBoxWidth - 2.5, finY - stepY * 0.45);
    }
    doc.setFont("helvetica", fl.bold ? "bold" : "normal");
    doc.setFontSize(fl.highlight ? 10 : fl.bold ? 9 : 8.5);
    if (fl.alert) {
      doc.setTextColor(190, 20, 20);
    } else if (fl.highlight) {
      doc.setTextColor(15, 40, 120);
    } else if (fl.bold) {
      doc.setTextColor(15, 23, 42);
    } else {
      doc.setTextColor(51, 65, 85);
    }
    doc.text(fl.label, financialBoxX + 3, finY, { baseline: "middle" });
    doc.text(fl.val, financialBoxX + financialBoxWidth - 3, finY, { align: "right", baseline: "middle" });
    finY += stepY;
  });

  // --- FOOTER REMARKS & CENTERED 4-COLUMN SIGNATURE BAR ---
  currentY = totalsBoxY + totalsBoxHeight + 3;
  const remarksText =
    settings.footerRemarks ||
    DEFAULT_SETTINGS.footerRemarks ||
    "All surgical items/stock must be checked immediately upon receipt of every supply. Any shortage, missing item, damaged item, or discrepancy must be reported immediately to the concerned person/supplier. Once the stock has been received and verified, any later claim regarding shortage or missing items may not be entertained.";

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  const splitRemarks = doc.splitTextToSize(remarksText, printableWidth - 22);
  const remarksBlockHeight = Math.max(11, splitRemarks.length * 3.8 + 5);
  const sigBarHeight = settings.signatureUrl ? 19 : 14;
  const footerBoxHeight = remarksBlockHeight + sigBarHeight;

  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.25);
  doc.rect(margin, currentY, printableWidth, footerBoxHeight);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.2);
  doc.setTextColor(30, 41, 59);
  doc.text("Remark:", margin + 3, currentY + 4.5, { baseline: "middle" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(51, 65, 85);
  splitRemarks.forEach((line: string, idx: number) => {
    doc.text(line, margin + 19, currentY + 4.5 + idx * 3.8, { baseline: "middle" });
  });

  // Horizontal divider between remarks and 4-column personnel/signature bar
  const dividerY = currentY + remarksBlockHeight;
  doc.setDrawColor(203, 213, 225);
  doc.line(margin, dividerY, margin + printableWidth, dividerY);

  // Evenly divided 4 centered columns across printableWidth (each 47.5mm)
  const colW = printableWidth / 4;
  const labelY = dividerY + 4.2;
  const valY = dividerY + (settings.signatureUrl ? 12 : 9.8);

  const sigCols = [
    { title: "Prepared By", val: settings.preparedBy || "ADNAN" },
    { title: "Printed By", val: settings.printedBy || "ADNAN" },
    { title: "Date & Time", val: dtInfo.fullDateTime },
    { title: "Authorized Signature", val: "____________________" },
  ];

  sigCols.forEach((sc, idx) => {
    const colStart = margin + idx * colW;
    const colCenter = colStart + colW / 2;
    if (idx > 0) {
      doc.setDrawColor(226, 232, 240);
      doc.line(colStart, dividerY, colStart, dividerY + sigBarHeight);
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text(sc.title, colCenter, labelY, { align: "center", baseline: "middle" });

    if (idx === 3 && settings.signatureUrl) {
      let drewSignature = false;
      try {
        doc.addImage(settings.signatureUrl, colCenter - 13, dividerY + 6.2, 26, 8.5);
        doc.setDrawColor(100, 116, 139);
        doc.setLineWidth(0.25);
        doc.line(colCenter - 15, dividerY + 15.8, colCenter + 15, dividerY + 15.8);
        drewSignature = true;
      } catch (e) {
        console.warn("Could not embed signature in PDF", e);
      }
      if (!drewSignature) {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8.5);
        doc.setTextColor(15, 23, 42);
        doc.text(sc.val, colCenter, valY, { align: "center", baseline: "middle" });
      }
    } else {
      doc.setFont("helvetica", idx === 3 ? "normal" : "bold");
      doc.setFontSize(8.5);
      doc.setTextColor(15, 23, 42);
      doc.text(sc.val, colCenter, valY, { align: "center", baseline: "middle" });
    }
  });
}

/**
 * 2. SIMPLE ORDER LIST TEMPLATE (Centered & Enlarged Typography)
 */
function renderSimpleListTemplate(doc: jsPDF, order: Order, settings: PharmacySettings) {
  const isBill = order.documentType === "bill";
  const pageWidth = 210;
  const pageHeight = 297;
  const margin = 10;
  const printableWidth = pageWidth - margin * 2; // 190mm
  const dtInfo = getFormattedDateTime(order.orderDate);
  const maxPageBottom = pageHeight - 13;

  let currentY = margin;

  // Centered Header
  if (settings.logoUrl) {
    try {
      const logoSize = 16;
      doc.addImage(settings.logoUrl, (pageWidth - logoSize) / 2, currentY, logoSize, logoSize);
      currentY += logoSize + 2.5;
    } catch (e) {
      console.warn("Could not embed logo in Simple List PDF", e);
    }
  }

  doc.setFont("helvetica", "bold");
  doc.setFontSize(17);
  doc.setTextColor(15, 23, 42);
  doc.text((settings.pharmacyName || "AK Pharmacy").toUpperCase(), pageWidth / 2, currentY + 3.5, {
    align: "center",
    baseline: "middle",
  });
  currentY += 8;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.setTextColor(51, 65, 85);
  doc.text(isBill ? "SALE BILL SLIP" : "PURCHASE ORDER SLIP", pageWidth / 2, currentY, { align: "center", baseline: "middle" });
  currentY += 5.5;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  const metaText = `${isBill ? "Bill" : "Order"} #: ${order.orderNumber}   |   Date: ${dtInfo.fullDateTime}   |   Customer: ${
    order.customerName || "Counter Sale"
  }`;
  const metaLines = doc.splitTextToSize(metaText, printableWidth - 6);
  metaLines.forEach((ln: string) => {
    doc.text(ln, pageWidth / 2, currentY, { align: "center", baseline: "middle" });
    currentY += 4.4;
  });

  currentY += 1.5;
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.35);
  doc.line(margin, currentY, pageWidth - margin, currentY);

  // Table (10 + 92 + 22 + 31 + 35 = 190mm)
  currentY += 4;
  const colWidths = [10, 92, 22, 31, 35];
  const headers = ["#", "Product Description", "Qty", "Rate (PKR)", "Total (PKR)"];
  const headerH = 8;
  const baseRowH = 6.8;

  const drawSimpleHeader = (y: number) => {
    doc.setFillColor(235, 240, 248);
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.25);
    doc.rect(margin, y, printableWidth, headerH, "FD");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(15, 23, 42);

    let hX = margin;
    headers.forEach((h, i) => {
      const align = i >= 3 ? "right" : i === 0 || i === 2 ? "center" : "left";
      const tX = hX + (align === "center" ? colWidths[i] / 2 : align === "right" ? colWidths[i] - 2.5 : 2.5);
      doc.text(h, tX, y + headerH / 2, { align, baseline: "middle" });
      hX += colWidths[i];
      if (hX < margin + printableWidth) {
        doc.line(hX, y, hX, y + headerH);
      }
    });
  };

  drawSimpleHeader(currentY);
  currentY += headerH;

  let pageNum = 1;
  order.items.forEach((item, index) => {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    const wrappedProd = doc.splitTextToSize(String(item.productName || "Item"), colWidths[1] - 5);
    const rowH = Math.max(baseRowH, wrappedProd.length * 4.4 + 2.6);

    if (currentY + rowH > maxPageBottom - 10) {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.8);
      doc.setTextColor(30, 64, 175);
      doc.text(`--- CONTINUED ON PAGE ${pageNum + 1} ---`, pageWidth / 2, currentY + 5, {
        align: "center",
        baseline: "middle",
      });
      doc.addPage();
      pageNum++;
      currentY = margin + 2;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(11.5);
      doc.setTextColor(15, 23, 42);
      doc.text(
        `${(settings.pharmacyName || "AK Pharmacy").toUpperCase()} — ${isBill ? "Bill" : "Order"} #${order.orderNumber} (Pg ${pageNum})`,
        pageWidth / 2,
        currentY,
        { align: "center", baseline: "middle" }
      );
      currentY += 6;
      drawSimpleHeader(currentY);
      currentY += headerH;
    }

    doc.setDrawColor(180, 188, 200);
    doc.setLineWidth(0.2);
    if (index % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(margin, currentY, printableWidth, rowH, "FD");
    } else {
      doc.rect(margin, currentY, printableWidth, rowH);
    }

    let rX = margin;
    const vals: Array<string | string[]> = [
      (index + 1).toString(),
      wrappedProd,
      item.quantity.toString(),
      item.rate.toLocaleString("en-PK", { minimumFractionDigits: 2 }),
      item.amount.toLocaleString("en-PK", { minimumFractionDigits: 2 }),
    ];

    doc.setTextColor(15, 23, 42);
    const midY = currentY + rowH / 2;
    vals.forEach((v, i) => {
      const align = i >= 3 ? "right" : i === 0 || i === 2 ? "center" : "left";
      const tX = rX + (align === "center" ? colWidths[i] / 2 : align === "right" ? colWidths[i] - 2.5 : 2.5);
      doc.setFont("helvetica", i === 4 ? "bold" : "normal");
      doc.setFontSize(9);

      if (Array.isArray(v)) {
        const blockH = (v.length - 1) * 4.4;
        const firstY = midY - blockH / 2;
        v.forEach((ln, lIdx) => doc.text(ln, tX, firstY + lIdx * 4.4, { align, baseline: "middle" }));
      } else {
        doc.text(v, tX, midY, { align, baseline: "middle" });
      }
      rX += colWidths[i];
      if (rX < margin + printableWidth) {
        doc.line(rX, currentY, rX, currentY + rowH);
      }
    });

    currentY += rowH;
  });

  const remarksText =
    settings.footerRemarks ||
    DEFAULT_SETTINGS.footerRemarks ||
    "All surgical items/stock must be checked immediately upon receipt of every supply. Any shortage, missing item, damaged item, or discrepancy must be reported immediately to the concerned person/supplier. Once the stock has been received and verified, any later claim regarding shortage or missing items may not be entertained.";
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.2);
  const simpleRemarks = doc.splitTextToSize(remarksText, printableWidth - 22);
  const summaryH = 26 + simpleRemarks.length * 4;

  if (currentY + summaryH > maxPageBottom) {
    doc.addPage();
    currentY = margin + 4;
  }

  const simpleInvoiceNet = Math.max(
    0,
    (Number(order.subtotal) || 0) -
      (Number(order.discount) || 0) +
      (Number(order.tax) || 0) +
      (Number(order.advanceTax) || 0)
  );
  const simplePrevPending = Number(order.previousPendingAmount) || 0;
  const simpleTotalBalance = simpleInvoiceNet + simplePrevPending;
  const simpleSummaryBoxH = 22;

  currentY += 4;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(148, 163, 184);
  doc.rect(margin, currentY, printableWidth, simpleSummaryBoxH, "FD");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(15, 40, 120);
  doc.text(
    `Gross Amount: Rs. ${(Number(order.subtotal) || 0).toLocaleString("en-PK", { minimumFractionDigits: 2 })}   |   Net Amount: Rs. ${simpleInvoiceNet.toLocaleString("en-PK", { minimumFractionDigits: 2 })}`,
    pageWidth / 2,
    currentY + 5,
    { align: "center", baseline: "middle" }
  );

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.8);
  doc.setTextColor(51, 65, 85);
  doc.text(convertRupeesToWords(simpleTotalBalance), pageWidth / 2, currentY + 11, {
    align: "center",
    baseline: "middle",
  });

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.8);
  doc.setTextColor(15, 40, 120);
  doc.text(
    `Previous Pending: Rs. ${simplePrevPending.toLocaleString("en-PK", { minimumFractionDigits: 2 })}   |   Total Balance: Rs. ${simpleTotalBalance.toLocaleString("en-PK", { minimumFractionDigits: 2 })}`,
    pageWidth / 2,
    currentY + 17,
    { align: "center", baseline: "middle" }
  );

  currentY += simpleSummaryBoxH + 4;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(30, 41, 59);
  doc.text("Remark:", margin, currentY, { baseline: "middle" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.2);
  doc.setTextColor(71, 85, 105);
  simpleRemarks.forEach((ln: string, idx: number) => {
    doc.text(ln, margin + 17, currentY + idx * 4, { baseline: "middle" });
  });

  if (settings.signatureUrl) {
    let sigY = currentY + simpleRemarks.length * 4 + 4;
    if (sigY + 18 > maxPageBottom) {
      doc.addPage();
      sigY = margin + 6;
    }
    try {
      const sigCenterX = pageWidth - margin - 22;
      doc.addImage(settings.signatureUrl, sigCenterX - 15, sigY, 30, 10);
      doc.setDrawColor(148, 163, 184);
      doc.setLineWidth(0.25);
      doc.line(sigCenterX - 18, sigY + 11, sigCenterX + 18, sigY + 11);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.5);
      doc.setTextColor(71, 85, 105);
      doc.text("Authorized Signature", sigCenterX, sigY + 14.5, { align: "center" });
    } catch (e) {
      console.warn("Could not embed signature in simple PDF", e);
    }
  }

  stampInvoicePageNumbers(doc, margin, pageWidth, pageHeight, dtInfo.fullDateTime, isBill);
}

/**
 * 3. PROFESSIONAL PURCHASE ORDER TEMPLATE (Centered & Enlarged Typography)
 */
function renderProfessionalPoTemplate(doc: jsPDF, order: Order, settings: PharmacySettings) {
  const isBill = order.documentType === "bill";
  const pageWidth = 210;
  const pageHeight = 297;
  const margin = 10;
  const printableWidth = pageWidth - margin * 2; // 190mm
  const dtInfo = getFormattedDateTime(order.orderDate);
  const maxPageBottom = pageHeight - 13;

  let currentY = margin;

  // Centered Header Banner
  const bannerH = settings.logoUrl ? 26 : 19;
  doc.setFillColor(15, 23, 42);
  doc.rect(margin, currentY, printableWidth, bannerH, "F");

  if (settings.logoUrl) {
    try {
      const logoSize = 12;
      doc.addImage(settings.logoUrl, (pageWidth - logoSize) / 2, currentY + 2, logoSize, logoSize);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(14);
      doc.setTextColor(255, 255, 255);
      doc.text((settings.pharmacyName || "AK PHARMACY SUPPLIES").toUpperCase(), pageWidth / 2, currentY + 17.5, {
        align: "center",
        baseline: "middle",
      });
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9.5);
      doc.setTextColor(147, 197, 253);
      doc.text(isBill ? "OFFICIAL SALE BILL" : "OFFICIAL PURCHASE ORDER", pageWidth / 2, currentY + 22.8, {
        align: "center",
        baseline: "middle",
      });
    } catch (e) {
      console.warn("Could not embed logo in PO PDF", e);
    }
  } else {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(15);
    doc.setTextColor(255, 255, 255);
    doc.text((settings.pharmacyName || "AK PHARMACY SUPPLIES").toUpperCase(), pageWidth / 2, currentY + 7, {
      align: "center",
      baseline: "middle",
    });
    doc.setFontSize(10);
    doc.setTextColor(147, 197, 253);
    doc.text(isBill ? "OFFICIAL SALE BILL" : "OFFICIAL PURCHASE ORDER", pageWidth / 2, currentY + 13.5, {
      align: "center",
      baseline: "middle",
    });
  }

  currentY += bannerH + 3.5;

  // Info Dual Box (Balanced symmetric halves)
  const halfW = (printableWidth - 4) / 2;
  const poInfoH = 22;
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.25);
  doc.rect(margin, currentY, halfW, poInfoH);
  doc.rect(margin + halfW + 4, currentY, halfW, poInfoH);

  // Left Vendor/Issuer
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.2);
  doc.setTextColor(100, 116, 139);
  doc.text("ISSUED BY / PHARMACY", margin + 3, currentY + 4.5, { baseline: "middle" });
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(9.8);
  doc.text(settings.pharmacyName || "AK Pharmacy", margin + 3, currentY + 9.5, { baseline: "middle" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.text(settings.address || "Sahiwal Estate, Arif Road", margin + 3, currentY + 14, { baseline: "middle" });
  doc.text(`Tel: ${settings.phone || "040-4500933"}  |  Lic: ${settings.licenseNo || "02-367"}`, margin + 3, currentY + 18.5, {
    baseline: "middle",
  });

  // Right Recipient
  const rightBX = margin + halfW + 4;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.2);
  doc.setTextColor(100, 116, 139);
  doc.text("PURCHASER / CLIENT", rightBX + 3, currentY + 4.5, { baseline: "middle" });
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(9.8);
  doc.text(order.customerName || "COUNTER SALE", rightBX + 3, currentY + 9.5, { baseline: "middle" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.text(`${isBill ? "Bill" : "PO"} Number: ${order.orderNumber}  |  Date: ${dtInfo.formattedDate}`, rightBX + 3, currentY + 14, {
    baseline: "middle",
  });
  doc.text(`Sales Representative: ${order.salesman || "ADNAN"}`, rightBX + 3, currentY + 18.5, {
    baseline: "middle",
  });

  currentY += poInfoH + 3.5;

  // Items Table (10 + 90 + 22 + 34 + 34 = 190mm)
  const pCols = [
    { label: "#", width: 10, align: "center" as const },
    { label: "Product Description", width: 90, align: "left" as const },
    { label: "Qty", width: 22, align: "center" as const },
    { label: "Unit Rate", width: 34, align: "right" as const },
    { label: "Line Total", width: 34, align: "right" as const },
  ];

  const poHeaderH = 8;
  const poBaseRowH = 6.8;

  const drawPoHeader = (y: number) => {
    doc.setFillColor(235, 240, 248);
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.25);
    doc.rect(margin, y, printableWidth, poHeaderH, "FD");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(15, 23, 42);

    let phX = margin;
    pCols.forEach((col) => {
      const tX = phX + (col.align === "center" ? col.width / 2 : col.align === "right" ? col.width - 2.5 : 2.5);
      doc.text(col.label, tX, y + poHeaderH / 2, { align: col.align, baseline: "middle" });
      phX += col.width;
      if (phX < margin + printableWidth) {
        doc.line(phX, y, phX, y + poHeaderH);
      }
    });
  };

  drawPoHeader(currentY);
  currentY += poHeaderH;

  let poPage = 1;
  order.items.forEach((item, index) => {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.8);
    const wrappedName = doc.splitTextToSize(String(item.productName || "Item"), pCols[1].width - 5);
    const rowH = Math.max(poBaseRowH, wrappedName.length * 4.4 + 2.6);

    if (currentY + rowH > maxPageBottom - 10) {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.8);
      doc.setTextColor(30, 64, 175);
      doc.text(`--- CONTINUED ON PAGE ${poPage + 1} ---`, pageWidth / 2, currentY + 5, {
        align: "center",
        baseline: "middle",
      });
      doc.addPage();
      poPage++;
      currentY = margin + 2;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(11.5);
      doc.setTextColor(15, 23, 42);
      doc.text(
        `${(settings.pharmacyName || "AK PHARMACY SUPPLIES").toUpperCase()} — ${isBill ? "Bill" : "PO"} #${order.orderNumber} (Pg ${poPage})`,
        pageWidth / 2,
        currentY,
        { align: "center", baseline: "middle" }
      );
      currentY += 6;
      drawPoHeader(currentY);
      currentY += poHeaderH;
    }

    doc.setDrawColor(180, 188, 200);
    doc.setLineWidth(0.2);
    if (index % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(margin, currentY, printableWidth, rowH, "FD");
    } else {
      doc.rect(margin, currentY, printableWidth, rowH);
    }

    let prX = margin;
    const pVals: Array<string | string[]> = [
      (index + 1).toString(),
      wrappedName,
      item.quantity.toString(),
      `Rs. ${item.rate.toLocaleString("en-PK", { minimumFractionDigits: 2 })}`,
      `Rs. ${item.amount.toLocaleString("en-PK", { minimumFractionDigits: 2 })}`,
    ];

    doc.setTextColor(15, 23, 42);
    const midY = currentY + rowH / 2;
    pVals.forEach((pv, idx) => {
      const col = pCols[idx];
      const tX = prX + (col.align === "center" ? col.width / 2 : col.align === "right" ? col.width - 2.5 : 2.5);
      doc.setFont("helvetica", idx === 4 ? "bold" : "normal");
      doc.setFontSize(8.8);

      if (Array.isArray(pv)) {
        const blockH = (pv.length - 1) * 4.4;
        const firstY = midY - blockH / 2;
        pv.forEach((ln, lIdx) => doc.text(ln, tX, firstY + lIdx * 4.4, { align: col.align, baseline: "middle" }));
      } else {
        doc.text(pv, tX, midY, { align: col.align, baseline: "middle" });
      }
      prX += col.width;
      if (prX < margin + printableWidth) {
        doc.line(prX, currentY, prX, currentY + rowH);
      }
    });

    currentY += rowH;
  });

  const poRemarksText =
    settings.footerRemarks ||
    DEFAULT_SETTINGS.footerRemarks ||
    "All surgical items/stock must be checked immediately upon receipt of every supply. Any shortage, missing item, damaged item, or discrepancy must be reported immediately to the concerned person/supplier. Once the stock has been received and verified, any later claim regarding shortage or missing items may not be entertained.";
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.2);
  const poRemarks = doc.splitTextToSize(poRemarksText, printableWidth - 22);

  if (currentY + 28 + poRemarks.length * 4 > maxPageBottom) {
    doc.addPage();
    currentY = margin + 4;
  }

  const poInvoiceNet = Math.max(
    0,
    (Number(order.subtotal) || 0) -
      (Number(order.discount) || 0) +
      (Number(order.tax) || 0) +
      (Number(order.advanceTax) || 0)
  );
  const poPrevPending = Number(order.previousPendingAmount) || 0;
  const poTotalBalance = poInvoiceNet + poPrevPending;
  const poSummaryBoxH = 22;

  currentY += 4;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(148, 163, 184);
  doc.rect(margin, currentY, printableWidth, poSummaryBoxH, "FD");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(15, 40, 120);
  doc.text(
    `Gross Amount: Rs. ${(Number(order.subtotal) || 0).toLocaleString("en-PK", { minimumFractionDigits: 2 })}   |   Net Amount: Rs. ${poInvoiceNet.toLocaleString("en-PK", { minimumFractionDigits: 2 })}`,
    pageWidth / 2,
    currentY + 5,
    { align: "center", baseline: "middle" }
  );

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.8);
  doc.setTextColor(51, 65, 85);
  doc.text(convertRupeesToWords(poTotalBalance), pageWidth / 2, currentY + 11, {
    align: "center",
    baseline: "middle",
  });

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.8);
  doc.setTextColor(15, 40, 120);
  doc.text(
    `Previous Pending: Rs. ${poPrevPending.toLocaleString("en-PK", { minimumFractionDigits: 2 })}   |   Total Balance: Rs. ${poTotalBalance.toLocaleString("en-PK", { minimumFractionDigits: 2 })}`,
    pageWidth / 2,
    currentY + 17,
    { align: "center", baseline: "middle" }
  );

  currentY += poSummaryBoxH + 4;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(30, 41, 59);
  doc.text("Remark:", margin, currentY, { baseline: "middle" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.2);
  doc.setTextColor(71, 85, 105);
  poRemarks.forEach((ln: string, idx: number) => {
    doc.text(ln, margin + 17, currentY + idx * 4, { baseline: "middle" });
  });

  if (settings.signatureUrl) {
    let sigY = currentY + poRemarks.length * 4 + 4;
    if (sigY + 18 > maxPageBottom) {
      doc.addPage();
      sigY = margin + 6;
    }
    try {
      const sigCenterX = pageWidth - margin - 22;
      doc.addImage(settings.signatureUrl, sigCenterX - 15, sigY, 30, 10);
      doc.setDrawColor(148, 163, 184);
      doc.setLineWidth(0.25);
      doc.line(sigCenterX - 18, sigY + 11, sigCenterX + 18, sigY + 11);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.5);
      doc.setTextColor(71, 85, 105);
      doc.text("Authorized Signature", sigCenterX, sigY + 14.5, { align: "center" });
    } catch (e) {
      console.warn("Could not embed signature in PO PDF", e);
    }
  }

  stampInvoicePageNumbers(doc, margin, pageWidth, pageHeight, dtInfo.fullDateTime, isBill);
}

export type InventoryPdfPriceMode = "both" | "purchase_only" | "sale_only" | "stock_by_name";

export interface InventoryPdfOptions {
  priceMode?: InventoryPdfPriceMode;
  inStockOnly?: boolean;
  titleOverride?: string;
}

/**
 * Generates an authoritative, multi-page professional PDF of the Master Inventory Price List & Stock Catalog
 * Supports modes:
 * - "both": Purchase Rate + Sale Rate + Stock (default)
 * - "purchase_only": Purchase Rate + Stock Cost Value (no Sale Rate)
 * - "sale_only": Sale Rate + Stock Retail Value (no Purchase Rate)
 * - "stock_by_name": Stock quantities by Product Name & Category only (no rates/prices)
 */
export function generateInventoryPriceListPdf(
  products: Product[],
  version?: PriceListVersion | null,
  settings?: PharmacySettings | null,
  stockSummaries?: StockSummaryItem[],
  options?: InventoryPdfOptions
): jsPDF {
  const safeSettings = settings || DEFAULT_SETTINGS;
  const priceMode: InventoryPdfPriceMode = options?.priceMode || "both";
  const inStockOnly = Boolean(options?.inStockOnly);

  const stockMap = new Map<string, number>();
  if (stockSummaries && Array.isArray(stockSummaries)) {
    stockSummaries.forEach((s) => {
      if (s) {
        const qty = Number(s.currentStock) || 0;
        if (s.productId) stockMap.set(s.productId, qty);
        if (s.productName) stockMap.set(s.productName.toLowerCase().trim(), qty);
      }
    });
  }

  const getProdStock = (prod: Product): number => {
    const pId = prod.id || "";
    const pNameNorm = (prod.name || "").toLowerCase().trim();
    return stockMap.get(pId) ?? stockMap.get(pNameNorm) ?? 0;
  };

  const baseProducts = Array.isArray(products) ? products : [];
  const safeProducts = inStockOnly
    ? baseProducts.filter((p) => getProdStock(p) > 0)
    : baseProducts;

  const safeVersion = version || {
    id: "ver-1",
    versionName: "Price List v1",
    versionNumber: 1,
    effectiveDate: new Date().toISOString().split("T")[0],
    isCurrent: true,
    itemCount: safeProducts.length,
    products: safeProducts,
  };

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  const pageWidth = doc.internal.pageSize.getWidth(); // 210
  const pageHeight = doc.internal.pageSize.getHeight(); // 297
  const margin = 10;
  const contentWidth = pageWidth - margin * 2; // 190
  const dtInfo = getFormattedDateTime();

  const headerTitle =
    options?.titleOverride ||
    (priceMode === "stock_by_name"
      ? inStockOnly
        ? "CURRENT STOCK BY NAME"
        : "STOCK SHEET BY NAME"
      : priceMode === "purchase_only"
      ? inStockOnly
        ? "CURRENT STOCK (PURCHASE RATE)"
        : "INVENTORY (PURCHASE RATE)"
      : priceMode === "sale_only"
      ? inStockOnly
        ? "CURRENT STOCK (SALE RATE)"
        : "INVENTORY (SALE RATE)"
      : inStockOnly
      ? "CURRENT STOCK (PURCHASE & SALE)"
      : "MASTER INVENTORY PRICE LIST");

  const renderHeader = (isFirstPage: boolean) => {
    // Pharmacy Banner Header
    doc.setFillColor(15, 23, 42); // slate-900
    doc.rect(margin, margin, contentWidth, isFirstPage ? 24 : 14, "F");

    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(isFirstPage ? 14 : 10);
    doc.text(safeSettings.pharmacyName || "AK PHARMACY", margin + 5, margin + (isFirstPage ? 7 : 6));

    doc.setFont("helvetica", "normal");
    doc.setFontSize(isFirstPage ? 7.5 : 6.5);
    doc.setTextColor(203, 213, 225); // slate-300
    if (isFirstPage) {
      doc.text(`${safeSettings.address || "16, Sahiwal Estate, Arif Road, Sahiwal"} • Ph: ${safeSettings.phone || "040-4500933"}`, margin + 5, margin + 13);
      doc.text(`Lic. No: ${safeSettings.licenseNo || "Direct"} • NTN: ${safeSettings.ntn || "Direct"}`, margin + 5, margin + 18);
    } else {
      doc.text(`${headerTitle} (Continued) • Ph: ${safeSettings.phone || "040-4500933"}`, margin + 5, margin + 10.5);
    }

    // Document Title Banner on right
    doc.setFont("helvetica", "bold");
    doc.setFontSize(isFirstPage ? 9.5 : 8);
    doc.setTextColor(56, 189, 248); // sky-400
    doc.text(
      isFirstPage ? headerTitle : "Continued",
      pageWidth - margin - 5,
      margin + 8,
      { align: "right" }
    );

    if (isFirstPage) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7);
      doc.setTextColor(148, 163, 184);
      const scopeLabel = inStockOnly ? "In-Stock Only" : "All Catalog Items";
      doc.text(`${safeVersion?.versionName || "Catalog v1"} • ${safeProducts.length} Items (${scopeLabel})`, pageWidth - margin - 5, margin + 14, { align: "right" });
      doc.text(`Printed: ${dtInfo.formattedDate} ${dtInfo.formattedTime}`, pageWidth - margin - 5, margin + 19, { align: "right" });
    }

    const y = margin + (isFirstPage ? 28 : 17);

    // Table Header Row
    doc.setFillColor(30, 41, 59); // slate-800
    doc.rect(margin, y, contentWidth, 8, "F");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(255, 255, 255);

    doc.text("#", margin + 2, y + 5.5);
    doc.text("CODE", margin + 10, y + 5.5);

    if (priceMode === "stock_by_name") {
      doc.text("PRODUCT NAME / DESCRIPTION", margin + 32, y + 5.5);
      doc.text("CATEGORY", margin + 122, y + 5.5);
      doc.text("STOCK QTY", margin + 165, y + 5.5, { align: "right" });
      doc.text("STATUS", margin + contentWidth - 2, y + 5.5, { align: "right" });
    } else if (priceMode === "purchase_only") {
      doc.text("PRODUCT DESCRIPTION", margin + 34, y + 5.5);
      doc.text("CATEGORY", margin + 96, y + 5.5);
      doc.text("STOCK", margin + 130, y + 5.5, { align: "right" });
      doc.text("PURCHASE (PKR)", margin + 160, y + 5.5, { align: "right" });
      doc.text("COST VALUE", margin + contentWidth - 2, y + 5.5, { align: "right" });
    } else if (priceMode === "sale_only") {
      doc.text("PRODUCT DESCRIPTION", margin + 34, y + 5.5);
      doc.text("CATEGORY", margin + 96, y + 5.5);
      doc.text("STOCK", margin + 130, y + 5.5, { align: "right" });
      doc.text("SALE (PKR)", margin + 160, y + 5.5, { align: "right" });
      doc.text("SALE VALUE", margin + contentWidth - 2, y + 5.5, { align: "right" });
    } else {
      doc.text("PRODUCT DESCRIPTION", margin + 34, y + 5.5);
      doc.text("CATEGORY", margin + 96, y + 5.5);
      doc.text("STOCK", margin + 130, y + 5.5, { align: "right" });
      doc.text("PURCHASE (PKR)", margin + 160, y + 5.5, { align: "right" });
      doc.text("SALE (PKR)", margin + contentWidth - 2, y + 5.5, { align: "right" });
    }

    return y + 8;
  };

  let currentY = renderHeader(true);
  let totalStockUnits = 0;
  let totalCostStockValue = 0;
  let totalSaleStockValue = 0;

  if (safeProducts.length === 0) {
    doc.setFont("helvetica", "italic");
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text("No matching stock items found for the selected filter.", pageWidth / 2, currentY + 14, { align: "center" });
    currentY += 22;
  }

  safeProducts.forEach((prod, index) => {
    const availStock = getProdStock(prod);
    const pPrice = Number(prod.price) || 0;
    const costPrice = prod.costPrice !== undefined ? Number(prod.costPrice) : Math.round(pPrice * 0.78);
    totalStockUnits += availStock;
    totalCostStockValue += availStock * costPrice;
    totalSaleStockValue += availStock * pPrice;

    const rawName = String(prod.name || "Unnamed Product").trim();
    const rawCat = String(prod.category || "General").trim();

    doc.setFont("helvetica", "bold");
    doc.setFontSize(priceMode === "stock_by_name" ? 7.5 : 7.0);
    const nameWidth = priceMode === "stock_by_name" ? 86 : 58;
    const splitNames = doc.splitTextToSize(rawName, nameWidth);
    const lineCount = Math.max(1, Array.isArray(splitNames) ? splitNames.length : 1);
    const rowH = Math.max(6.5, lineCount * 3.8 + 2.7);

    if (currentY + rowH > pageHeight - 16) {
      doc.addPage();
      currentY = renderHeader(false);
    }

    const isEven = index % 2 === 0;
    if (isEven) {
      doc.setFillColor(248, 250, 252);
      doc.rect(margin, currentY, contentWidth, rowH, "F");
    }

    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.15);
    doc.line(margin, currentY + rowH, margin + contentWidth, currentY + rowH);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.2);
    doc.setTextColor(51, 65, 85);
    doc.text(String(index + 1), margin + 2, currentY + 4.4);

    doc.setFont("courier", "bold");
    doc.setFontSize(6.8);
    doc.setTextColor(15, 23, 42);
    const codeStr = String(prod.productCode || `PRD-${String(index + 1).padStart(3, "0")}`).trim();
    doc.text(codeStr, margin + 10, currentY + 4.4);

    if (priceMode === "stock_by_name") {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.5);
      doc.setTextColor(15, 23, 42);
      (Array.isArray(splitNames) ? splitNames : [rawName]).forEach((line: string, lIdx: number) => {
        doc.text(line, margin + 32, currentY + 4.4 + lIdx * 3.8);
      });

      doc.setFont("helvetica", "normal");
      doc.setFontSize(6.8);
      doc.setTextColor(100, 116, 139);
      const splitCats = doc.splitTextToSize(rawCat, 30);
      doc.text(splitCats?.[0] || rawCat, margin + 122, currentY + 4.4);

      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.5);
      if (availStock <= 0) {
        doc.setTextColor(239, 68, 68);
        doc.text("0", margin + 165, currentY + 4.4, { align: "right" });
      } else {
        doc.setTextColor(16, 185, 129);
        doc.text(availStock.toLocaleString(), margin + 165, currentY + 4.4, { align: "right" });
      }

      const statusLabel = availStock <= 0 ? "Out of Stock" : availStock < 10 ? "Low Stock" : "In Stock";
      doc.setFont("helvetica", "bold");
      doc.setFontSize(6.5);
      if (availStock <= 0) {
        doc.setTextColor(225, 29, 72);
      } else if (availStock < 10) {
        doc.setTextColor(217, 119, 6);
      } else {
        doc.setTextColor(4, 120, 87);
      }
      doc.text(statusLabel, margin + contentWidth - 2, currentY + 4.4, { align: "right" });
    } else {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.0);
      doc.setTextColor(15, 23, 42);
      (Array.isArray(splitNames) ? splitNames : [rawName]).forEach((line: string, lIdx: number) => {
        doc.text(line, margin + 34, currentY + 4.4 + lIdx * 3.8);
      });

      doc.setFont("helvetica", "normal");
      doc.setFontSize(6.5);
      doc.setTextColor(100, 116, 139);
      const splitCats = doc.splitTextToSize(rawCat, 25);
      doc.text(splitCats?.[0] || rawCat, margin + 96, currentY + 4.4);

      doc.setFont("helvetica", availStock > 0 ? "bold" : "normal");
      doc.setFontSize(7);
      if (availStock <= 0) {
        doc.setTextColor(239, 68, 68);
        doc.text("0", margin + 130, currentY + 4.4, { align: "right" });
      } else {
        doc.setTextColor(16, 185, 129);
        doc.text(availStock.toLocaleString(), margin + 130, currentY + 4.4, { align: "right" });
      }

      if (priceMode === "purchase_only") {
        doc.setFont("helvetica", "bold");
        doc.setFontSize(7.2);
        doc.setTextColor(4, 120, 87);
        doc.text(
          `Rs. ${costPrice.toLocaleString("en-PK", { minimumFractionDigits: 0 })}`,
          margin + 160,
          currentY + 4.4,
          { align: "right" }
        );
        doc.setTextColor(15, 23, 42);
        doc.text(
          `Rs. ${Math.round(availStock * costPrice).toLocaleString("en-PK", { minimumFractionDigits: 0 })}`,
          margin + contentWidth - 2,
          currentY + 4.4,
          { align: "right" }
        );
      } else if (priceMode === "sale_only") {
        doc.setFont("helvetica", "bold");
        doc.setFontSize(7.2);
        doc.setTextColor(30, 64, 175);
        doc.text(
          `Rs. ${pPrice.toLocaleString("en-PK", { minimumFractionDigits: 0 })}`,
          margin + 160,
          currentY + 4.4,
          { align: "right" }
        );
        doc.setTextColor(15, 23, 42);
        doc.text(
          `Rs. ${Math.round(availStock * pPrice).toLocaleString("en-PK", { minimumFractionDigits: 0 })}`,
          margin + contentWidth - 2,
          currentY + 4.4,
          { align: "right" }
        );
      } else {
        doc.setFont("helvetica", "bold");
        doc.setFontSize(7.2);
        doc.setTextColor(4, 120, 87);
        doc.text(
          `Rs. ${costPrice.toLocaleString("en-PK", { minimumFractionDigits: 0 })}`,
          margin + 160,
          currentY + 4.4,
          { align: "right" }
        );
        doc.setTextColor(15, 23, 42);
        doc.text(
          `Rs. ${pPrice.toLocaleString("en-PK", { minimumFractionDigits: 0 })}`,
          margin + contentWidth - 2,
          currentY + 4.4,
          { align: "right" }
        );
      }
    }

    currentY += rowH;
  });

  if (currentY > pageHeight - 28) {
    doc.addPage();
    currentY = renderHeader(false);
  }

  currentY += 4;
  doc.setFillColor(241, 245, 249);
  doc.rect(margin, currentY, contentWidth, 16, "F");
  doc.setDrawColor(203, 213, 225);
  doc.rect(margin, currentY, contentWidth, 16, "S");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.setTextColor(30, 41, 59);
  doc.text(
    `TOTAL ITEMS: ${safeProducts.length} Products   •   TOTAL STOCK UNITS: ${totalStockUnits.toLocaleString()}`,
    margin + 4,
    currentY + 5.5
  );

  if (priceMode === "stock_by_name") {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(6.8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      "Stock-by-Name sheet generated without pricing columns.",
      margin + 4,
      currentY + 11.5
    );
  } else if (priceMode === "purchase_only") {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.8);
    doc.setTextColor(4, 120, 87);
    doc.text(
      `PURCHASE STOCK VALUE: Rs. ${Math.round(totalCostStockValue).toLocaleString("en-PK")}`,
      margin + contentWidth - 4,
      currentY + 5.5,
      { align: "right" }
    );
    doc.setFont("helvetica", "normal");
    doc.setFontSize(6.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      "Calculated at purchase cost rates in Pakistani Rupees (PKR).",
      margin + 4,
      currentY + 11.5
    );
  } else if (priceMode === "sale_only") {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.8);
    doc.setTextColor(30, 64, 175);
    doc.text(
      `SALE STOCK VALUE: Rs. ${Math.round(totalSaleStockValue).toLocaleString("en-PK")}`,
      margin + contentWidth - 4,
      currentY + 5.5,
      { align: "right" }
    );
    doc.setFont("helvetica", "normal");
    doc.setFontSize(6.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      "Calculated at retail sale rates in Pakistani Rupees (PKR).",
      margin + 4,
      currentY + 11.5
    );
  } else {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(4, 120, 87);
    doc.text(
      `PURCHASE VALUE: Rs. ${Math.round(totalCostStockValue).toLocaleString("en-PK")}`,
      margin + 4,
      currentY + 11.5
    );
    doc.setTextColor(30, 64, 175);
    doc.text(
      `SALE VALUE: Rs. ${Math.round(totalSaleStockValue).toLocaleString("en-PK")}`,
      margin + contentWidth - 4,
      currentY + 11.5,
      { align: "right" }
    );
  }

  const totalDocPages = doc.internal.pages.length - 1;
  for (let pNum = 1; pNum <= totalDocPages; pNum++) {
    doc.setPage(pNum);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(6.5);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `Page ${pNum} of ${totalDocPages} • ${safeSettings.pharmacyName || "PharmaFlow"} • Generated: ${dtInfo.fullDateTime}`,
      pageWidth / 2,
      pageHeight - 6,
      { align: "center" }
    );
  }

  return doc;
}

/**
 * Generates an authoritative Product Movement History & Stock Ledger PDF
 */
export function generateProductHistoryPdf(
  product: Product,
  history: ProductHistoryEntry[],
  stockStats: {
    availableStock: number;
    totalPurchased: number;
    totalSold: number;
    status?: string;
  },
  settings?: PharmacySettings | null
): jsPDF {
  const safeSettings = settings || DEFAULT_SETTINGS;
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 10;
  const contentWidth = pageWidth - margin * 2;
  const dtInfo = getFormattedDateTime();

  const renderHeader = (isFirst: boolean) => {
    doc.setFillColor(15, 23, 42);
    doc.rect(margin, margin, contentWidth, isFirst ? 26 : 14, "F");

    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(isFirst ? 13 : 10);
    doc.text(safeSettings.pharmacyName || "PharmaFlow", margin + 5, margin + (isFirst ? 7 : 6));

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(203, 213, 225);
    if (isFirst) {
      doc.text(
        `Product: ${product.name} (${product.productCode || "N/A"}) • Category: ${product.category || "General"}`,
        margin + 5,
        margin + 13.5
      );
      doc.text(
        `Available: ${stockStats.availableStock} • Purchased: +${stockStats.totalPurchased} • Sold: -${stockStats.totalSold}`,
        margin + 5,
        margin + 19.5
      );
    } else {
      doc.text(`${product.name} — Movement History (Continued)`, margin + 5, margin + 10.5);
    }

    doc.setFont("helvetica", "bold");
    doc.setFontSize(isFirst ? 9.5 : 8);
    doc.setTextColor(56, 189, 248);
    doc.text("PRODUCT STOCK HISTORY", pageWidth - margin - 5, margin + 8, { align: "right" });

    if (isFirst) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7);
      doc.setTextColor(148, 163, 184);
      doc.text(`${history.length} Transactions`, pageWidth - margin - 5, margin + 14, { align: "right" });
      doc.text(`Printed: ${dtInfo.formattedDate} ${dtInfo.formattedTime}`, pageWidth - margin - 5, margin + 19.5, { align: "right" });
    }

    const y = margin + (isFirst ? 30 : 17);
    doc.setFillColor(30, 41, 59);
    doc.rect(margin, y, contentWidth, 8, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7);
    doc.setTextColor(255, 255, 255);

    doc.text("DATE", margin + 2, y + 5.5);
    doc.text("TYPE", margin + 24, y + 5.5);
    doc.text("DOC #", margin + 52, y + 5.5);
    doc.text("PARTY / SOURCE", margin + 80, y + 5.5);
    doc.text("QTY", margin + 134, y + 5.5, { align: "right" });
    doc.text("BAL", margin + 148, y + 5.5, { align: "right" });
    doc.text("RATE", margin + 168, y + 5.5, { align: "right" });
    doc.text("AMOUNT", margin + contentWidth - 2, y + 5.5, { align: "right" });

    return y + 8;
  };

  let currentY = renderHeader(true);

  if (history.length === 0) {
    doc.setFont("helvetica", "italic");
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text("No product movement history recorded.", pageWidth / 2, currentY + 14, { align: "center" });
  } else {
    history.forEach((h, idx) => {
      if (currentY > pageHeight - 18) {
        doc.addPage();
        currentY = renderHeader(false);
      }

      if (idx % 2 === 0) {
        doc.setFillColor(248, 250, 252);
        doc.rect(margin, currentY, contentWidth, 6.5, "F");
      }
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.15);
      doc.line(margin, currentY + 6.5, margin + contentWidth, currentY + 6.5);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(7);
      doc.setTextColor(51, 65, 85);
      doc.text(String(h.date || ""), margin + 2, currentY + 4.5);
      doc.text(String(h.type || ""), margin + 24, currentY + 4.5);

      doc.setFont("courier", "bold");
      doc.setTextColor(15, 23, 42);
      doc.text(String(h.referenceNumber || ""), margin + 52, currentY + 4.5);

      doc.setFont("helvetica", "normal");
      const party = doc.splitTextToSize(String(h.partyName || "Direct"), 42);
      doc.text(party?.[0] || "Direct", margin + 80, currentY + 4.5);

      const isPos = h.quantityChange > 0;
      doc.setFont("helvetica", "bold");
      doc.setTextColor(isPos ? 4 : 225, isPos ? 120 : 29, isPos ? 87 : 72);
      doc.text(isPos ? `+${h.quantityChange}` : `${h.quantityChange}`, margin + 134, currentY + 4.5, { align: "right" });

      doc.setTextColor(15, 23, 42);
      doc.text(h.runningStock !== undefined ? String(h.runningStock) : "-", margin + 148, currentY + 4.5, { align: "right" });

      doc.setFont("helvetica", "normal");
      doc.text(`Rs. ${Number(h.rate || 0).toLocaleString("en-PK")}`, margin + 168, currentY + 4.5, { align: "right" });
      doc.setFont("helvetica", "bold");
      doc.text(`Rs. ${Number(h.amount || 0).toLocaleString("en-PK")}`, margin + contentWidth - 2, currentY + 4.5, { align: "right" });

      currentY += 6.5;
    });
  }

  const totalPages = doc.internal.pages.length - 1;
  for (let pNum = 1; pNum <= totalPages; pNum++) {
    doc.setPage(pNum);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(6.5);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `Page ${pNum} of ${totalPages} • ${product.name} Stock History • ${dtInfo.fullDateTime}`,
      pageWidth / 2,
      pageHeight - 6,
      { align: "center" }
    );
  }

  return doc;
}

/**
 * Generates an authentic, professional Price Quotation PDF
 */
export function generateQuotationPdf(
  quotation: Quotation,
  settings: PharmacySettings
): jsPDF {
  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 10;
  const contentWidth = pageWidth - margin * 2;

  const isPurchaseRate = quotation.quotationRateType === "purchase_rate";

  // Top Header Banner
  doc.setFillColor(15, 23, 42); // slate-900
  doc.rect(margin, margin, contentWidth, 26, "F");

  // Pharmacy Brand
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.text(settings.pharmacyName || "AK PHARMACY", margin + 5, margin + 8);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(203, 213, 225);
  doc.text(`${settings.address || "16, Sahiwal Estate, Arif Road, Sahiwal"} • Ph: ${settings.phone || "040-4500933"}`, margin + 5, margin + 14);
  doc.text(`Lic. No: ${settings.licenseNo || "Direct"} • NTN: ${settings.ntn || "Direct"}`, margin + 5, margin + 19.5);

  // Quotation Title & Number on Right
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.setTextColor(isPurchaseRate ? 251 : 56, isPurchaseRate ? 191 : 189, isPurchaseRate ? 36 : 248);
  doc.text("PRICE QUOTATION", pageWidth - margin - 5, margin + 8, { align: "right" });

  doc.setFont("courier", "bold");
  doc.setFontSize(9);
  doc.setTextColor(255, 255, 255);
  doc.text(`NO: ${quotation.quotationNumber}`, pageWidth - margin - 5, margin + 14, { align: "right" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7);
  doc.setTextColor(148, 163, 184);
  doc.text(`Date: ${quotation.quotationDate} • Valid Until: ${quotation.validUntil}`, pageWidth - margin - 5, margin + 20, { align: "right" });

  // Rate Basis Indicator Banner
  let y = margin + 28;
  doc.setFillColor(isPurchaseRate ? 254 : 236, isPurchaseRate ? 243 : 253, isPurchaseRate ? 199 : 245);
  doc.rect(margin, y, contentWidth, 7, "F");
  doc.setDrawColor(isPurchaseRate ? 245 : 16, isPurchaseRate ? 158 : 185, isPurchaseRate ? 11 : 129);
  doc.rect(margin, y, contentWidth, 7, "S");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(isPurchaseRate ? 146 : 6, isPurchaseRate ? 64 : 95, isPurchaseRate ? 14 : 70);
  doc.text(
    isPurchaseRate
      ? "* RATE BASIS: PURCHASE / COST RATE QUOTATION"
      : "* RATE BASIS: STANDARD SELLING RATE QUOTATION",
    margin + 4,
    y + 4.8
  );

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7);
  doc.text(
    `Salesman: ${quotation.salesman || settings.defaultSalesman || "ADNAN"}`,
    pageWidth - margin - 4,
    y + 4.8,
    { align: "right" }
  );

  // Customer Details Block
  y += 9.5;
  doc.setFillColor(248, 250, 252);
  doc.rect(margin, y, contentWidth, 16, "F");
  doc.setDrawColor(226, 232, 240);
  doc.rect(margin, y, contentWidth, 16, "S");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(7);
  doc.setTextColor(100, 116, 139);
  doc.text("QUOTATION PREPARED FOR:", margin + 3.5, y + 4.5);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text(quotation.customerName || "WALK-IN CUSTOMER", margin + 3.5, y + 9.5);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `${quotation.customerAddress ? quotation.customerAddress + ", " : ""}${quotation.customerCity || "Sahiwal"}${quotation.customerPhone ? " • Ph: " + quotation.customerPhone : ""}`,
    margin + 3.5,
    y + 13.5
  );

  if (quotation.subject) {
    doc.setFont("helvetica", "bold");
    doc.text(`Subject: ${quotation.subject}`, pageWidth - margin - 4, y + 9.5, { align: "right" });
  }

  // Items Table Header
  y += 18.5;
  doc.setFillColor(30, 41, 59);
  doc.rect(margin, y, contentWidth, 7, "F");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.setTextColor(255, 255, 255);
  doc.text("#", margin + 3, y + 4.8);
  doc.text("CODE", margin + 12, y + 4.8);
  doc.text("ITEM DESCRIPTION & SPECS", margin + 36, y + 4.8);
  doc.text("QTY", margin + 126, y + 4.8, { align: "right" });
  doc.text("UNIT RATE", margin + 155, y + 4.8, { align: "right" });
  doc.text("NET AMOUNT", margin + contentWidth - 3, y + 4.8, { align: "right" });

  y += 7;

  quotation.items.forEach((item, idx) => {
    if (y > pageHeight - 40) {
      doc.addPage();
      y = margin + 10;
    }

    const isEven = idx % 2 === 0;
    if (isEven) {
      doc.setFillColor(248, 250, 252);
      doc.rect(margin, y, contentWidth, 6.5, "F");
    }

    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.15);
    doc.line(margin, y + 6.5, margin + contentWidth, y + 6.5);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.2);
    doc.setTextColor(51, 65, 85);
    doc.text(String(idx + 1), margin + 3, y + 4.5);

    doc.setFont("courier", "bold");
    doc.setFontSize(7);
    doc.text(item.productCode || `ITM-${idx + 1}`, margin + 12, y + 4.5);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.2);
    doc.setTextColor(15, 23, 42);
    doc.text(item.productName, margin + 36, y + 4.5);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.2);
    doc.text(item.quantity.toLocaleString(), margin + 126, y + 4.5, { align: "right" });

    doc.text(`Rs. ${item.rate.toLocaleString()}`, margin + 155, y + 4.5, { align: "right" });

    doc.setFont("helvetica", "bold");
    doc.text(`Rs. ${item.amount.toLocaleString()}`, margin + contentWidth - 3, y + 4.5, { align: "right" });

    y += 6.5;
  });

  // Grand Total & Terms Box
  y += 3;
  if (y > pageHeight - 45) {
    doc.addPage();
    y = margin + 10;
  }

  // Summary box
  doc.setFillColor(241, 245, 249);
  doc.rect(pageWidth - margin - 75, y, 75, 22, "F");
  doc.setDrawColor(203, 213, 225);
  doc.rect(pageWidth - margin - 75, y, 75, 22, "S");

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text("Subtotal:", pageWidth - margin - 70, y + 5);
  doc.text(`Rs. ${quotation.subtotal.toLocaleString()}`, pageWidth - margin - 4, y + 5, { align: "right" });

  if (quotation.discount > 0) {
    doc.text("Discount:", pageWidth - margin - 70, y + 9.5);
    doc.text(`- Rs. ${quotation.discount.toLocaleString()}`, pageWidth - margin - 4, y + 9.5, { align: "right" });
  }

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text("GRAND TOTAL:", pageWidth - margin - 70, y + 16);
  doc.text(`Rs. ${quotation.grandTotal.toLocaleString()}`, pageWidth - margin - 4, y + 16, { align: "right" });

  // Amount in words and Terms
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7);
  doc.setTextColor(71, 85, 105);
  doc.text(`Total in Words: ${quotation.grandTotalInWords}`, margin, y + 5);
  doc.text(`Terms & Conditions: ${quotation.termsConditions || "Prices valid for 15 days from issue date."}`, margin, y + 10);
  if (quotation.notes) {
    doc.text(`Notes: ${quotation.notes}`, margin, y + 15);
  }

  // Signature Line
  y += 28;
  if (settings.signatureUrl) {
    try {
      doc.addImage(settings.signatureUrl, pageWidth - margin - 42, y - 12, 34, 11);
    } catch (e) {
      console.warn("Could not embed signature in quotation PDF", e);
    }
  }
  doc.setDrawColor(148, 163, 184);
  doc.line(pageWidth - margin - 50, y, pageWidth - margin, y);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7);
  doc.setTextColor(71, 85, 105);
  doc.text("Authorized Signature & Stamp", pageWidth - margin - 25, y + 4, { align: "center" });

  return doc;
}

/**
 * Generates an official Payment Receiving Receipt PDF for a Daily Recovery record
 * Supports both 'voucher' (A4 Dual Copy) and 'slip' (80mm Compact Thermal Slip)
 */
export function generateRecoveryReceiptPdf(
  recovery: RecoveryRecord,
  settings: PharmacySettings,
  layoutMode: "voucher" | "slip" = "voucher"
): jsPDF {
  if (layoutMode === "slip") {
    return generateCompactRecoverySlipPdf(recovery, settings);
  }

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  const pageWidth = 210;
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  const currency = settings.currencySymbol || "Rs.";

  const renderReceiptCopy = (startY: number, copyLabel: string) => {
    let y = startY;

    // Outer Voucher Border
    doc.setDrawColor(30, 41, 59);
    doc.setLineWidth(0.5);
    doc.roundedRect(margin, y, contentWidth, 128, 2, 2, "S");

    // Top Header Band
    doc.setFillColor(15, 23, 42);
    doc.rect(margin, y, contentWidth, 21, "F");

    if (settings.logoUrl) {
      try {
        doc.setFillColor(255, 255, 255);
        doc.roundedRect(margin + 3, y + 2.5, 16, 16, 1.5, 1.5, "F");
        doc.addImage(settings.logoUrl, margin + 4, y + 3.5, 14, 14);
      } catch {
        // Ignore logo embed issues
      }
    }

    const titleX = settings.logoUrl ? margin + 23 : margin + 6;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.setTextColor(255, 255, 255);
    doc.text((settings.pharmacyName || DEFAULT_SETTINGS.pharmacyName).toUpperCase(), titleX, y + 8);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(203, 213, 225);
    doc.text(settings.address || DEFAULT_SETTINGS.address, titleX, y + 13);
    doc.text(
      `Tel: ${settings.phone || DEFAULT_SETTINGS.phone}  |  Lic: ${settings.licenseNo || DEFAULT_SETTINGS.licenseNo}`,
      titleX,
      y + 17.5
    );

    // Right Badge in Header
    doc.setFillColor(16, 185, 129);
    doc.roundedRect(pageWidth - margin - 52, y + 3.5, 48, 8.5, 1.5, 1.5, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(255, 255, 255);
    doc.text("RECEIVING RECEIPT", pageWidth - margin - 28, y + 9, { align: "center" });

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(148, 163, 184);
    doc.text(copyLabel, pageWidth - margin - 28, y + 16.5, { align: "center" });

    y += 24;

    // Receipt Metadata Row
    doc.setFillColor(248, 250, 252);
    doc.rect(margin + 4, y, contentWidth - 8, 11, "F");
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.25);
    doc.rect(margin + 4, y, contentWidth - 8, 11, "S");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(`Receipt No: ${recovery.receiptNumber}`, margin + 8, y + 7);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(51, 65, 85);
    const timeStr = recovery.recoveryTime ? `  (${recovery.recoveryTime})` : "";
    doc.text(`Date: ${recovery.recoveryDate}${timeStr}`, pageWidth / 2 - 12, y + 7);

    doc.setFont("helvetica", "bold");
    doc.setTextColor(37, 99, 235);
    doc.text(`Mode: ${recovery.paymentMethod}`, pageWidth - margin - 8, y + 7, { align: "right" });

    y += 15;

    // Two Columns: Received From + Account Balance Box
    const leftW = 98;
    const rightX = margin + 4 + leftW + 4;
    const rightW = contentWidth - 8 - leftW - 4;

    // Left Box: Customer Info
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(margin + 4, y, leftW, 38, 1.5, 1.5, "S");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text("RECEIVED WITH THANKS FROM", margin + 8, y + 5.5);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(10.5);
    doc.setTextColor(15, 23, 42);
    doc.text(recovery.customerName || "Walk-In Customer", margin + 8, y + 12, { maxWidth: leftW - 8 });

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.8);
    doc.setTextColor(71, 85, 105);
    const metaLines: string[] = [];
    if (recovery.customerCode) metaLines.push(`Code: ${recovery.customerCode}`);
    if (recovery.customerPhone) metaLines.push(`Phone: ${recovery.customerPhone}`);
    if (recovery.customerAddress || recovery.customerCity) {
      metaLines.push(
        `Address: ${[recovery.customerAddress, recovery.customerCity].filter(Boolean).join(", ")}`
      );
    }
    if (recovery.linkedOrderNumber) metaLines.push(`Against Invoice: ${recovery.linkedOrderNumber}`);
    if (recovery.referenceNo) metaLines.push(`Ref / TXN / Cheque #: ${recovery.referenceNo}`);
    if (recovery.receivedBy) metaLines.push(`Paid By / Rep: ${recovery.receivedBy}`);

    let metaY = y + 18;
    metaLines.slice(0, 4).forEach((line) => {
      doc.text(line, margin + 8, metaY, { maxWidth: leftW - 8 });
      metaY += 4.6;
    });

    // Right Box: Balance Summary
    doc.setFillColor(240, 253, 244);
    doc.setDrawColor(167, 243, 208);
    doc.roundedRect(rightX, y, rightW, 38, 1.5, 1.5, "FD");

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.8);
    doc.setTextColor(71, 85, 105);
    doc.text("Previous Pending:", rightX + 4, y + 7);
    doc.text(`${currency} ${Number(recovery.previousDue || 0).toLocaleString("en-PK")}`, rightX + rightW - 4, y + 7, { align: "right" });

    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.setTextColor(5, 150, 105);
    doc.text("Amount Received:", rightX + 4, y + 15);
    doc.text(`${currency} ${Number(recovery.recoveredAmount || 0).toLocaleString("en-PK")}`, rightX + rightW - 4, y + 15, { align: "right" });

    let nextBalanceY = y + 21;
    if ((recovery.discountOrAdjustment || 0) > 0) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.8);
      doc.setTextColor(71, 85, 105);
      doc.text("Discount / Adj:", rightX + 4, nextBalanceY);
      doc.text(`- ${currency} ${Number(recovery.discountOrAdjustment || 0).toLocaleString("en-PK")}`, rightX + rightW - 4, nextBalanceY, { align: "right" });
      nextBalanceY += 6;
    }

    doc.setDrawColor(167, 243, 208);
    doc.line(rightX + 4, nextBalanceY - 1.5, rightX + rightW - 4, nextBalanceY - 1.5);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(recovery.remainingDue > 0 ? 180 : 15, recovery.remainingDue > 0 ? 83 : 23, recovery.remainingDue > 0 ? 9 : 42);
    doc.text("Remaining Due:", rightX + 4, nextBalanceY + 4.5);
    doc.text(
      recovery.remainingDue > 0
        ? `${currency} ${Number(recovery.remainingDue).toLocaleString("en-PK")}`
        : `${currency} 0 (Settled)`,
      rightX + rightW - 4,
      nextBalanceY + 4.5,
      { align: "right" }
    );

    y += 42;

    // Amount in Words Bar
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(margin + 4, y, contentWidth - 8, 12, 1.5, 1.5, "FD");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text("Amount in Words:", margin + 8, y + 5);
    doc.setFont("helvetica", "bolditalic");
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    const words = recovery.amountInWords || convertRupeesToWords(Number(recovery.recoveredAmount) || 0);
    doc.text(words, margin + 8, y + 9.8, { maxWidth: contentWidth - 16 });

    y += 15;

    // Notes if any
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(71, 85, 105);
    doc.text(
      `Remarks: ${recovery.notes ? recovery.notes : "Payment received with thanks and credited to customer account."}`,
      margin + 4,
      y + 3,
      { maxWidth: contentWidth - 8 }
    );

    // Signatures at bottom of voucher
    const sigY = startY + 114;
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.3);
    doc.line(margin + 10, sigY, margin + 62, sigY);
    doc.line(pageWidth - margin - 62, sigY, pageWidth - margin - 10, sigY);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(51, 65, 85);
    doc.text(`Collected By: ${recovery.collectedBy || settings.defaultSalesman || "Staff"}`, margin + 36, sigY + 4.5, { align: "center" });
    doc.text("Customer / Receiver Signature", pageWidth - margin - 36, sigY + 4.5, { align: "center" });

    doc.setFont("helvetica", "normal");
    doc.setFontSize(6.5);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `Generated by ${settings.pharmacyName || "AK Pharmacy"} on ${getFormattedDateTime().fullDateTime}`,
      pageWidth / 2,
      startY + 124.5,
      { align: "center" }
    );
  };

  // Customer Copy on Top Half & Office Copy on Bottom Half of A4
  renderReceiptCopy(12, "CUSTOMER COPY");

  // Perforation Cut Line
  doc.setDrawColor(148, 163, 184);
  doc.setLineDashPattern([2, 2], 0);
  doc.line(margin, 148.5, pageWidth - margin, 148.5);
  doc.setLineDashPattern([], 0);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(6.5);
  doc.setTextColor(148, 163, 184);
  doc.text("✂ Cut Here / Perforated Line", pageWidth / 2, 147.2, { align: "center" });

  renderReceiptCopy(156, "OFFICE / RECORD COPY");

  return doc;
}

/**
 * Generates an 80mm thermal / POS Compact Receiving Receipt Slip PDF
 */
function generateCompactRecoverySlipPdf(
  recovery: RecoveryRecord,
  settings: PharmacySettings
): jsPDF {
  const slipWidth = 80;
  const margin = 5;
  const contentWidth = slipWidth - margin * 2;
  const currency = settings.currencySymbol || "Rs.";

  // Pre-measure wrapped lines using temporary doc
  const measureDoc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: [80, 200],
  });
  measureDoc.setFont("helvetica", "normal");
  measureDoc.setFontSize(7.5);
  const addressLines: string[] = measureDoc.splitTextToSize(
    settings.address || DEFAULT_SETTINGS.address,
    contentWidth
  );
  const words = recovery.amountInWords || convertRupeesToWords(Number(recovery.recoveredAmount) || 0);
  measureDoc.setFontSize(7.5);
  const wordLines: string[] = measureDoc.splitTextToSize(words, contentWidth - 4);
  const noteLines: string[] = recovery.notes
    ? measureDoc.splitTextToSize(`Note: ${recovery.notes}`, contentWidth - 4)
    : [];

  const estimatedHeight = Math.max(
    132,
    102 +
      addressLines.length * 3.5 +
      wordLines.length * 3.6 +
      (noteLines.length > 0 ? noteLines.length * 3.6 + 6 : 0) +
      (recovery.referenceNo ? 4.5 : 0) +
      (recovery.linkedOrderNumber ? 4.5 : 0) +
      ((recovery.discountOrAdjustment || 0) > 0 ? 5 : 0)
  );

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: [slipWidth, estimatedHeight],
  });

  let y = 7;

  // Store Header
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text((settings.pharmacyName || DEFAULT_SETTINGS.pharmacyName).toUpperCase(), slipWidth / 2, y, {
    align: "center",
    maxWidth: contentWidth,
  });
  y += 4.5;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7);
  doc.setTextColor(71, 85, 105);
  addressLines.forEach((line) => {
    doc.text(line, slipWidth / 2, y, { align: "center" });
    y += 3.3;
  });
  doc.text(`Tel: ${settings.phone || DEFAULT_SETTINGS.phone}`, slipWidth / 2, y, {
    align: "center",
  });
  y += 4;

  // Slip Badge
  doc.setFillColor(15, 23, 42);
  doc.roundedRect(margin + 12, y, contentWidth - 24, 6, 1, 1, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.setTextColor(255, 255, 255);
  doc.text("RECEIVING RECEIPT", slipWidth / 2, y + 4.1, { align: "center" });
  y += 8.5;

  const drawDashedSep = (lineY: number) => {
    doc.setDrawColor(148, 163, 184);
    doc.setLineDashPattern([1.2, 1.2], 0);
    doc.line(margin, lineY, slipWidth - margin, lineY);
    doc.setLineDashPattern([], 0);
  };

  drawDashedSep(y);
  y += 4;

  // Metadata rows
  const drawKv = (label: string, value: string, boldVal = false) => {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(label, margin, y);
    doc.setFont("helvetica", boldVal ? "bold" : "normal");
    doc.setTextColor(15, 23, 42);
    doc.text(value, slipWidth - margin, y, { align: "right", maxWidth: 44 });
    y += 4.2;
  };

  drawKv("Receipt #:", recovery.receiptNumber, true);
  drawKv(
    "Date:",
    `${recovery.recoveryDate}${recovery.recoveryTime ? ` ${recovery.recoveryTime}` : ""}`
  );
  drawKv("Mode:", recovery.paymentMethod, true);
  if (recovery.referenceNo) drawKv("Ref #:", recovery.referenceNo);

  drawDashedSep(y);
  y += 4;

  // Customer info
  doc.setFont("helvetica", "bold");
  doc.setFontSize(6.8);
  doc.setTextColor(100, 116, 139);
  doc.text("RECEIVED FROM", margin, y);
  y += 3.8;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.8);
  doc.setTextColor(15, 23, 42);
  doc.text(recovery.customerName || "Walk-In Customer", margin, y, { maxWidth: contentWidth });
  y += 4.2;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.2);
  doc.setTextColor(71, 85, 105);
  if (recovery.customerPhone) {
    doc.text(`Ph: ${recovery.customerPhone}`, margin, y);
    y += 3.8;
  }
  if (recovery.linkedOrderNumber) {
    doc.setFont("helvetica", "bold");
    doc.setTextColor(37, 99, 235);
    doc.text(`Invoice: ${recovery.linkedOrderNumber}`, margin, y);
    y += 4;
  }

  drawDashedSep(y);
  y += 4.5;

  // Amounts
  drawKv(
    "Previous Due:",
    `${currency} ${Number(recovery.previousDue || 0).toLocaleString("en-PK")}`
  );

  doc.setFillColor(236, 253, 245);
  doc.setDrawColor(167, 243, 208);
  doc.roundedRect(margin, y - 3.2, contentWidth, 7.5, 1, 1, "FD");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(6, 95, 70);
  doc.text("RECEIVED:", margin + 2, y + 1.8);
  doc.text(
    `${currency} ${Number(recovery.recoveredAmount || 0).toLocaleString("en-PK")}`,
    slipWidth - margin - 2,
    y + 1.8,
    { align: "right" }
  );
  y += 7.5;

  if ((recovery.discountOrAdjustment || 0) > 0) {
    drawKv(
      "Discount/Adj:",
      `- ${currency} ${Number(recovery.discountOrAdjustment).toLocaleString("en-PK")}`
    );
  }

  drawKv(
    "Remaining Due:",
    recovery.remainingDue > 0
      ? `${currency} ${Number(recovery.remainingDue).toLocaleString("en-PK")}`
      : `${currency} 0 (Settled)`,
    true
  );

  drawDashedSep(y);
  y += 4;

  // Amount in words
  doc.setFont("helvetica", "italic");
  doc.setFontSize(7);
  doc.setTextColor(71, 85, 105);
  wordLines.forEach((line) => {
    doc.text(line, margin, y);
    y += 3.4;
  });

  if (noteLines.length > 0) {
    y += 1.5;
    doc.setFillColor(248, 250, 252);
    doc.rect(margin, y - 2.5, contentWidth, noteLines.length * 3.5 + 3, "F");
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    noteLines.forEach((line) => {
      doc.text(line, margin + 1.5, y + 0.5);
      y += 3.5;
    });
    y += 2;
  }

  y += 2;
  drawDashedSep(y);
  y += 5;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.2);
  doc.setTextColor(5, 150, 105);
  doc.text("Payment Verified & Recorded", slipWidth / 2, y, { align: "center" });
  y += 4;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Collected By: ${recovery.collectedBy || settings.defaultSalesman || "Staff"}`,
    slipWidth / 2,
    y,
    { align: "center" }
  );
  y += 4;

  doc.setFontSize(6.5);
  doc.setTextColor(148, 163, 184);
  doc.text(`Printed: ${getFormattedDateTime().fullDateTime}`, slipWidth / 2, y, {
    align: "center",
  });

  return doc;
}

export interface DailyRecoverySheetPrefillParty {
  name: string;
  code?: string;
  city?: string;
  pendingDues: number;
}

export interface DailyRecoverySheetOptions {
  sheetTitle: string;
  totalPages: number; // 1..100
  startPageNumber: number;
  rowsPerPage: number;
  serialMode: "continuous" | "per-page";
  dateMode: "blank" | "fixed";
  sheetDate: string;
  collectorName: string;
  customerPharmacy: string;
  receivableAmount: string;
  areaRoute?: string;
  includePendingParties: boolean;
}

/**
 * Generates a 1 to 100 page printable A4 Handwritten Daily Recovery Sheet PDF
 */
export function generateDailyRecoverySheetPdf(
  options: DailyRecoverySheetOptions,
  settings: PharmacySettings,
  pendingParties: DailyRecoverySheetPrefillParty[] = []
): jsPDF {
  const totalPages = Math.max(1, Math.min(100, Math.floor(Number(options.totalPages) || 1)));
  const startPage = Math.max(1, Math.floor(Number(options.startPageNumber) || 1));
  const endPage = startPage + totalPages - 1;
  const rowsPerPage = Math.max(12, Math.min(32, Math.floor(Number(options.rowsPerPage) || 24)));

  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = 210;
  const pageHeight = 297;
  const margin = 8;
  const contentWidth = pageWidth - margin * 2; // 194mm

  const pharmacyName = (settings.pharmacyName || "AL BARKAT DISTRIBUTION").trim().toUpperCase();
  const addressPhone = [settings.address?.trim(), settings.phone ? `Tel: ${settings.phone}` : ""]
    .filter(Boolean)
    .join("  |  ");
  const titleText = (options.sheetTitle || "DAILY HANDWRITTEN RECOVERY SHEET").trim().toUpperCase();
  const dateDisplay =
    options.dateMode === "fixed" && options.sheetDate
      ? options.sheetDate
      : "____ / ____ / 202__";
  const collectorDisplay = options.collectorName.trim() || "__________________";
  const customerDisplay =
    (options.customerPharmacy ?? options.areaRoute ?? "").trim() || "________________________";
  const currency = settings.currencySymbol || "Rs.";
  const rawRecvAmt = (options.receivableAmount || "").trim();
  const numericRecvAmt = Number(rawRecvAmt.replace(/,/g, ""));
  const receivableDisplay = rawRecvAmt
    ? !isNaN(numericRecvAmt) && numericRecvAmt >= 0
      ? `${currency} ${numericRecvAmt.toLocaleString("en-PK")}`
      : `${currency} ${rawRecvAmt}`
    : `${currency} __________________`;

  // Column definitions (sum = 194mm): Amount / Balance widened, Sign / Remark kept 39mm, others narrowed, all center-aligned
  const cols = [
    { key: "sr", label: "Sr.", width: 8, align: "center" as const },
    { key: "amount", label: "Amount / Balance", width: 41, align: "center" as const },
    { key: "date", label: "Date", width: 22, align: "center" as const },
    { key: "prev", label: "Prev. Balance", width: 27, align: "center" as const },
    { key: "recv", label: "Recv. Amount", width: 30, align: "center" as const },
    { key: "rem", label: "Rem. Balance", width: 27, align: "center" as const },
    { key: "sign", label: "Sign / Remark", width: 39, align: "center" as const },
  ];

  const headerH = 8;
  const tableTop = 43;
  const footerTop = 273.5;
  const availableRowsH = footerTop - 3 - (tableTop + headerH);
  const rowH = Math.min(11.5, availableRowsH / rowsPerPage);

  let globalRowIndex = 0;

  for (let pIdx = 0; pIdx < totalPages; pIdx++) {
    if (pIdx > 0) {
      doc.addPage("a4", "portrait");
    }

    const currentPageNo = startPage + pIdx;

    // Top Pharmacy Heading
    doc.setFont("helvetica", "bold");
    doc.setFontSize(13.5);
    doc.setTextColor(15, 23, 42);
    doc.text(pharmacyName, pageWidth / 2, 11.5, { align: "center" });

    if (addressPhone) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(71, 85, 105);
      doc.text(addressPhone, pageWidth / 2, 16.2, { align: "center", maxWidth: contentWidth });
    }

    // Sheet Banner Title
    doc.setDrawColor(30, 41, 59);
    doc.setFillColor(241, 245, 249);
    doc.setLineWidth(0.35);
    doc.roundedRect(margin, 19.5, contentWidth, 7.2, 1.2, 1.2, "FD");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    doc.text(titleText, pageWidth / 2, 24.3, { align: "center" });

    // Metadata Box (Date, Collector, Customer / Pharmacy, Receivable Amount, Page X of Y)
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.3);
    doc.roundedRect(margin, 28.5, contentWidth, 11.5, 1.2, 1.2, "FD");

    doc.setFontSize(8);
    doc.setTextColor(30, 41, 59);

    doc.setFont("helvetica", "bold");
    doc.text(`Date: ${dateDisplay}    |    Collector: ${collectorDisplay}`, margin + 82, 33.2, {
      align: "center",
      maxWidth: 156,
    });

    doc.text(
      `Customer / Pharmacy: ${customerDisplay}    |    Receivable Amount: ${receivableDisplay}`,
      margin + 82,
      38.2,
      { align: "center", maxWidth: 158 }
    );

    // Page Badge on Right (Centered in right box)
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    const pageLabel =
      totalPages > 1
        ? `Page ${currentPageNo} of ${endPage}`
        : `Page ${currentPageNo}`;
    doc.text(pageLabel, pageWidth - margin - 14.5, 35.8, { align: "center" });

    // Table Header
    doc.setFillColor(226, 232, 240);
    doc.setDrawColor(51, 65, 85);
    doc.setLineWidth(0.35);
    doc.rect(margin, tableTop, contentWidth, headerH, "FD");

    let curX = margin;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.6);
    doc.setTextColor(15, 23, 42);

    cols.forEach((col, cIdx) => {
      if (cIdx > 0) {
        doc.line(curX, tableTop, curX, tableTop + headerH);
      }
      doc.text(col.label, curX + col.width / 2, tableTop + 5.2, { align: "center" });
      curX += col.width;
    });

    // Table Rows
    doc.setLineWidth(0.25);
    for (let rIdx = 0; rIdx < rowsPerPage; rIdx++) {
      const rowY = tableTop + headerH + rIdx * rowH;
      const serialNo =
        options.serialMode === "per-page" ? rIdx + 1 : globalRowIndex + 1;
      const party =
        options.includePendingParties && globalRowIndex < pendingParties.length
          ? pendingParties[globalRowIndex]
          : null;

      if (rIdx % 2 === 1) {
        doc.setFillColor(248, 250, 252);
      } else {
        doc.setFillColor(255, 255, 255);
      }
      doc.setDrawColor(148, 163, 184);
      doc.rect(margin, rowY, contentWidth, rowH, "FD");

      let cellX = margin;
      cols.forEach((col, cIdx) => {
        if (cIdx > 0) {
          doc.line(cellX, rowY, cellX, rowY + rowH);
        }

        const midY = rowY + rowH / 2 + 1.1;

        if (col.key === "sr") {
          doc.setFont("helvetica", "bold");
          doc.setFontSize(7.6);
          doc.setTextColor(71, 85, 105);
          doc.text(String(serialNo), cellX + col.width / 2, midY, { align: "center" });
        } else if (party && col.key === "prev") {
          doc.setFont("helvetica", "normal");
          doc.setFontSize(7.6);
          doc.setTextColor(15, 23, 42);
          doc.text(
            `${currency} ${Number(party.pendingDues || 0).toLocaleString("en-PK")}`,
            cellX + col.width / 2,
            midY,
            { align: "center" }
          );
        }

        cellX += col.width;
      });

      globalRowIndex++;
    }

    // Outer thick border around full table
    doc.setDrawColor(51, 65, 85);
    doc.setLineWidth(0.4);
    doc.rect(margin, tableTop, contentWidth, headerH + rowsPerPage * rowH);

    // Footer Box (Page Totals & Signatures)
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.3);
    doc.roundedRect(margin, footerTop, contentWidth, 14.5, 1.2, 1.2, "FD");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(15, 23, 42);
    doc.text("Page Total Recv.: Rs. ________________", margin + 3, footerTop + 5.2);
    doc.text("Cash: Rs. ______________", margin + 84, footerTop + 5.2);
    doc.text("Bank/Online: Rs. ______________", margin + 136, footerTop + 5.2);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(51, 65, 85);
    doc.text("Collector Signature: ________________________", margin + 3, footerTop + 11.4);
    doc.text("Verified / Manager Sign: ________________________", pageWidth - margin - 3, footerTop + 11.4, {
      align: "right",
    });

    // Bottom quiet line
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `${pharmacyName}  •  Handwritten Daily Recovery Sheet`,
      margin,
      pageHeight - 4.5
    );
    doc.text(`Sheet ${currentPageNo} / ${endPage}`, pageWidth - margin, pageHeight - 4.5, {
      align: "right",
    });
  }

  return doc;
}

function sanitizeExportFilename(filename: string): string {
  const cleaned = filename.replace(/[^a-zA-Z0-9._-]+/g, "_").replace(/^_+|_+$/g, "");
  return cleaned || `PharmaFlow_${Date.now()}`;
}

async function saveAndShareNativeBase64(base64Data: string, safeName: string): Promise<boolean> {
  let savedToDocuments = false;
  try {
    await Filesystem.writeFile({
      path: `PharmaFlow/${safeName}`,
      data: base64Data,
      directory: Directory.Documents,
      recursive: true,
    });
    savedToDocuments = true;
  } catch (docErr) {
    console.warn("Could not write to Documents/PharmaFlow, continuing with Cache share:", docErr);
  }

  await Filesystem.writeFile({
    path: safeName,
    data: base64Data,
    directory: Directory.Cache,
    recursive: true,
  });

  const { uri } = await Filesystem.getUri({
    directory: Directory.Cache,
    path: safeName,
  });

  try {
    await Share.share({
      title: safeName,
      files: [uri],
      dialogTitle: "Save or Share File",
    });
    return true;
  } catch (shareErr) {
    const msg = shareErr instanceof Error ? shareErr.message : String(shareErr);
    if (savedToDocuments || /cancel/i.test(msg)) {
      return true;
    }
    throw shareErr;
  }
}

/**
 * Safely triggers download of a jsPDF document on Web and Capacitor Android APKs
 */
export async function downloadPdfSafely(doc: jsPDF, filename: string): Promise<boolean> {
  const safeName = sanitizeExportFilename(filename.endsWith(".pdf") ? filename : `${filename}.pdf`);

  if (Capacitor.isNativePlatform()) {
    try {
      const dataUri = doc.output("datauristring");
      const base64 = dataUri.includes(",") ? dataUri.split(",")[1] : dataUri;
      return await saveAndShareNativeBase64(base64, safeName);
    } catch (nativeErr) {
      console.error("Native Capacitor PDF export failed:", nativeErr);
      return false;
    }
  }

  try {
    doc.save(safeName);
    return true;
  } catch (err) {
    console.warn("doc.save() direct call failed, triggering Blob URL fallback:", err);
    try {
      const blob = doc.output("blob");
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = safeName;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      document.body.appendChild(link);
      link.click();
      setTimeout(() => {
        if (document.body.contains(link)) {
          document.body.removeChild(link);
        }
        URL.revokeObjectURL(url);
      }, 1000);
      return true;
    } catch (fallbackErr) {
      console.error("All PDF download mechanisms failed:", fallbackErr);
      return false;
    }
  }
}

/**
 * Safely exports UTF-8 text files (CSV / JSON) on both Web browsers and Capacitor Android APKs
 */
export async function downloadTextFileSafely(
  content: string,
  filename: string,
  mimeType = "text/plain;charset=utf-8"
): Promise<boolean> {
  const safeName = sanitizeExportFilename(filename);

  if (Capacitor.isNativePlatform()) {
    let savedToDocuments = false;
    try {
      await Filesystem.writeFile({
        path: `PharmaFlow/${safeName}`,
        data: content,
        directory: Directory.Documents,
        encoding: Encoding.UTF8,
        recursive: true,
      });
      savedToDocuments = true;
    } catch (docErr) {
      console.warn("Could not write text file to Documents/PharmaFlow:", docErr);
    }

    try {
      await Filesystem.writeFile({
        path: safeName,
        data: content,
        directory: Directory.Cache,
        encoding: Encoding.UTF8,
        recursive: true,
      });

      const { uri } = await Filesystem.getUri({
        directory: Directory.Cache,
        path: safeName,
      });

      try {
        await Share.share({
          title: safeName,
          files: [uri],
          dialogTitle: "Save or Share File",
        });
        return true;
      } catch (shareErr) {
        const msg = shareErr instanceof Error ? shareErr.message : String(shareErr);
        if (savedToDocuments || /cancel/i.test(msg)) {
          return true;
        }
        throw shareErr;
      }
    } catch (nativeErr) {
      console.error("Native Capacitor text export failed:", nativeErr);
      return false;
    }
  }

  try {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = safeName;
    document.body.appendChild(link);
    link.click();
    setTimeout(() => {
      if (document.body.contains(link)) {
        document.body.removeChild(link);
      }
      URL.revokeObjectURL(url);
    }, 1000);
    return true;
  } catch (err) {
    console.error("Text file download failed:", err);
    return false;
  }
}

/**
 * Safely exports base64 binary files (e.g., XLSX spreadsheets) on Web and Capacitor Android APKs
 */
export async function downloadBinaryBase64Safely(
  base64Data: string,
  filename: string,
  mimeType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
): Promise<boolean> {
  const safeName = sanitizeExportFilename(filename);

  if (Capacitor.isNativePlatform()) {
    try {
      return await saveAndShareNativeBase64(base64Data, safeName);
    } catch (nativeErr) {
      console.error("Native Capacitor binary export failed:", nativeErr);
      return false;
    }
  }

  try {
    const byteChars = atob(base64Data);
    const byteNumbers = new Array(byteChars.length);
    for (let i = 0; i < byteChars.length; i++) {
      byteNumbers[i] = byteChars.charCodeAt(i);
    }
    const byteArray = new Uint8Array(byteNumbers);
    const blob = new Blob([byteArray], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = safeName;
    document.body.appendChild(link);
    link.click();
    setTimeout(() => {
      if (document.body.contains(link)) {
        document.body.removeChild(link);
      }
      URL.revokeObjectURL(url);
    }, 1000);
    return true;
  } catch (err) {
    console.error("Binary file download failed:", err);
    return false;
  }
}

/**
 * Generates an object URL for the PDF for viewing in modal iframe or new tab
 */
export function getPdfBlobUrl(doc: jsPDF): string {
  const blob = doc.output("blob");
  return URL.createObjectURL(blob);
}
