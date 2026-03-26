import jsPDF from "jspdf";

interface MonthlySummary {
  month: string;
  order_count: number;
  total_revenue: number;
  total_fees: number;
  total_earnings: number;
}

interface ReportParams {
  sellerName: string;
  summary: MonthlySummary[];
  availableBalance: number;
  pendingBalance: number;
  totalEarnings: number;
}

function formatZAR(amount: number): string {
  return `R ${amount.toFixed(2)}`;
}

function formatMonth(m: string): string {
  const [y, mo] = m.split("-");
  return new Date(Number(y), Number(mo) - 1).toLocaleDateString("en-ZA", {
    month: "long",
    year: "numeric",
  });
}

export function generateFinancialReport(params: ReportParams): void {
  const { sellerName, summary, availableBalance, pendingBalance, totalEarnings } = params;
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 20;
  let y = 20;

  // Header
  doc.setFontSize(22);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(123, 44, 191); // Zomieks purple
  doc.text("Zomieks", margin, y);
  doc.setFontSize(10);
  doc.setTextColor(120, 120, 120);
  doc.text("Financial Report", pageWidth - margin, y, { align: "right" });
  y += 12;

  // Divider
  doc.setDrawColor(123, 44, 191);
  doc.setLineWidth(0.5);
  doc.line(margin, y, pageWidth - margin, y);
  y += 10;

  // Seller info
  doc.setFontSize(11);
  doc.setTextColor(40, 40, 40);
  doc.setFont("helvetica", "bold");
  doc.text(`Seller: ${sellerName}`, margin, y);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(100, 100, 100);
  doc.text(`Generated: ${new Date().toLocaleDateString("en-ZA", { day: "numeric", month: "long", year: "numeric" })}`, pageWidth - margin, y, { align: "right" });
  y += 14;

  // Balance Summary
  doc.setFontSize(13);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(40, 40, 40);
  doc.text("Account Summary", margin, y);
  y += 8;

  const balanceData = [
    { label: "Available Balance", value: formatZAR(availableBalance), color: [34, 197, 94] as const },
    { label: "Pending Balance", value: formatZAR(pendingBalance), color: [245, 158, 11] as const },
    { label: "Total Lifetime Earnings", value: formatZAR(totalEarnings), color: [40, 40, 40] as const },
  ];

  for (const item of balanceData) {
    doc.setFontSize(9);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(100, 100, 100);
    doc.text(item.label, margin + 4, y);
    doc.setFontSize(11);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(item.color[0], item.color[1], item.color[2]);
    doc.text(item.value, pageWidth - margin, y, { align: "right" });
    y += 7;
  }
  y += 8;

  // Monthly P&L Table
  if (summary.length > 0) {
    doc.setFontSize(13);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(40, 40, 40);
    doc.text("Monthly Profit & Loss", margin, y);
    y += 10;

    // Table header
    const cols = [
      { label: "Month", x: margin, align: "left" as const },
      { label: "Orders", x: 85, align: "center" as const },
      { label: "Revenue", x: 115, align: "right" as const },
      { label: "Fees", x: 145, align: "right" as const },
      { label: "Net Earnings", x: pageWidth - margin, align: "right" as const },
    ];

    doc.setFillColor(245, 245, 250);
    doc.rect(margin, y - 4, pageWidth - margin * 2, 7, "F");
    doc.setFontSize(8);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(80, 80, 80);
    for (const col of cols) {
      doc.text(col.label, col.x, y, { align: col.align });
    }
    y += 8;

    // Table rows
    let totalOrders = 0;
    let totalRevenue = 0;
    let totalFees = 0;
    let totalEarningsSum = 0;

    doc.setFontSize(9);
    for (let i = 0; i < summary.length; i++) {
      const row = summary[i];
      totalOrders += row.order_count;
      totalRevenue += Number(row.total_revenue);
      totalFees += Number(row.total_fees);
      totalEarningsSum += Number(row.total_earnings);

      if (i % 2 === 0) {
        doc.setFillColor(250, 250, 255);
        doc.rect(margin, y - 4, pageWidth - margin * 2, 7, "F");
      }

      doc.setFont("helvetica", "normal");
      doc.setTextColor(40, 40, 40);
      doc.text(formatMonth(row.month), cols[0].x, y);
      doc.text(String(row.order_count), cols[1].x, y, { align: "center" });
      doc.text(formatZAR(Number(row.total_revenue)), cols[2].x, y, { align: "right" });
      doc.setTextColor(150, 100, 100);
      doc.text(`-${formatZAR(Number(row.total_fees))}`, cols[3].x, y, { align: "right" });
      doc.setTextColor(34, 197, 94);
      doc.setFont("helvetica", "bold");
      doc.text(formatZAR(Number(row.total_earnings)), cols[4].x, y, { align: "right" });
      y += 7;

      // Page break if needed
      if (y > 270) {
        doc.addPage();
        y = 20;
      }
    }

    // Totals row
    y += 2;
    doc.setDrawColor(40, 40, 40);
    doc.setLineWidth(0.3);
    doc.line(margin, y - 4, pageWidth - margin, y - 4);
    doc.setFontSize(9);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(40, 40, 40);
    doc.text("TOTAL", cols[0].x, y);
    doc.text(String(totalOrders), cols[1].x, y, { align: "center" });
    doc.text(formatZAR(totalRevenue), cols[2].x, y, { align: "right" });
    doc.setTextColor(150, 100, 100);
    doc.text(`-${formatZAR(totalFees)}`, cols[3].x, y, { align: "right" });
    doc.setTextColor(34, 197, 94);
    doc.text(formatZAR(totalEarningsSum), cols[4].x, y, { align: "right" });
  }

  // Footer
  const footerY = doc.internal.pageSize.getHeight() - 15;
  doc.setFontSize(7);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(160, 160, 160);
  doc.text("Generated by Zomieks POD \u2022 www.zomieks.com", pageWidth / 2, footerY, { align: "center" });
  doc.text("This report is for informational purposes only and does not constitute a tax document.", pageWidth / 2, footerY + 4, { align: "center" });

  // Save
  const dateStr = new Date().toISOString().slice(0, 10);
  doc.save(`Zomieks-Financial-Report-${dateStr}.pdf`);
}
