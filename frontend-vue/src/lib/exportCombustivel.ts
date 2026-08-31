/**
 * PDF do Relatório de Combustível por Veículo (paisagem).
 * Porte fiel de src/utils/exportCombustivelPDF.js (Base44).
 */
import jsPDF from "jspdf";
import { formatBRL, formatDate } from "./utils";

const fmtL = (v: number) =>
  new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v || 0);
const fmtPrice = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 3, maximumFractionDigits: 3 }).format(v || 0);

export interface CombustivelExportData {
  byPlate: any[];
  totals: { vehicles: number; count: number; avgPrice: number; avgPerVehicle: number };
  fuelData: { name: string; value: number }[];
  litersData: { name: string; value: number }[];
  monthlyAvg: {
    months: string[];
    rows: { fuelType: string; months: Record<string, { avg: number } | null>; avg: number; totalValue: number }[];
  };
  filters: { dateFrom: string; dateTo: string; costType: string; supplier: string; plates: string[] };
  fleetTotal: number;
  fleetLiters: number;
  filename?: string;
}

function filtersDescription(f: CombustivelExportData["filters"]): string {
  const parts: string[] = [];
  if (f.dateFrom) parts.push(`De: ${f.dateFrom}`);
  if (f.dateTo) parts.push(`Até: ${f.dateTo}`);
  if (f.costType && f.costType !== "Todos") parts.push(`Combustível: ${f.costType}`);
  if (f.supplier && f.supplier !== "Todos") parts.push(`Fornecedor: ${f.supplier}`);
  if (f.plates?.length) parts.push(`Placas: ${f.plates.join(", ")}`);
  return parts.length ? parts.join("  |  ") : "Sem filtros";
}

export function exportCombustivelPDF({
  byPlate, totals, fuelData, litersData, monthlyAvg, filters,
  fleetTotal, fleetLiters, filename = "relatorio_combustivel",
}: CombustivelExportData) {
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "landscape" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 12;
  let y = margin;

  const EMERALD: [number, number, number] = [5, 150, 105];
  const SLATE: [number, number, number] = [71, 85, 105];
  const LIGHT: [number, number, number] = [241, 245, 249];

  const ensureSpace = (h: number) => {
    if (y + h > pageH - 14) { doc.addPage(); y = margin; }
  };

  // Header
  doc.setFillColor(...EMERALD);
  doc.rect(0, 0, pageW, 18, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(13);
  doc.setFont("helvetica", "bold");
  doc.text("Relatório de Combustível por Veículo", margin, 10);
  doc.setFontSize(8);
  doc.setFont("helvetica", "normal");
  doc.text(
    `Emitido em ${new Date().toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" })}`,
    margin, 15,
  );
  doc.text("Frota F8", pageW - margin, 15, { align: "right" });
  y = 22;

  // Filtros
  doc.setFontSize(8);
  doc.setTextColor(...SLATE);
  doc.setFont("helvetica", "bold");
  doc.text("Filtros:", margin, y);
  doc.setFont("helvetica", "normal");
  const descLines = doc.splitTextToSize(filtersDescription(filters), pageW - margin * 2 - 18);
  doc.text(descLines, margin + 16, y);
  y += descLines.length * 3.5 + 4;

  // Resumo geral
  ensureSpace(14);
  doc.setFillColor(...LIGHT);
  doc.roundedRect(margin, y, pageW - margin * 2, 12, 2, 2, "F");
  doc.setFontSize(10);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(30, 41, 59);
  doc.text("Resumo Geral", margin + 3, y + 5);
  doc.setFontSize(8);
  doc.setFont("helvetica", "normal");
  doc.text(
    `Veículos: ${totals.vehicles}   |   Abastecimentos: ${totals.count}   |   Total Litros: ${fmtL(fleetLiters)} L   |   Total: ${formatBRL(fleetTotal)}   |   Preço Médio: ${fmtPrice(totals.avgPrice)}/L   |   Média/veículo: ${formatBRL(totals.avgPerVehicle)}`,
    margin + 3, y + 9.5,
  );
  y += 16;

  // Distribuição por combustível
  if (fuelData.length) {
    ensureSpace(8 + fuelData.length * 5 + 4);
    doc.setFontSize(9);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...EMERALD);
    doc.text("Distribuição de Custos por Combustível", margin, y);
    y += 4;
    doc.setFillColor(...SLATE);
    doc.rect(margin, y, pageW - margin * 2, 6, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(8);
    doc.text("Combustível", margin + 2, y + 4);
    doc.text("Total (R$)", pageW - margin - 90, y + 4);
    doc.text("Litros", pageW - margin - 55, y + 4);
    doc.text("Preço Médio", pageW - margin - 2, y + 4, { align: "right" });
    y += 6;
    doc.setTextColor(30, 41, 59);
    doc.setFont("helvetica", "normal");
    const litMap: Record<string, number> = {};
    litersData.forEach((l) => { litMap[l.name] = l.value; });
    fuelData.forEach((f, idx) => {
      ensureSpace(5);
      if (idx % 2 === 0) { doc.setFillColor(...LIGHT); doc.rect(margin, y, pageW - margin * 2, 5, "F"); }
      const lits = litMap[f.name] || 0;
      doc.text(f.name.slice(0, 22), margin + 2, y + 3.5);
      doc.text(formatBRL(f.value), pageW - margin - 90, y + 3.5);
      doc.text(`${fmtL(lits)} L`, pageW - margin - 55, y + 3.5);
      doc.text(fmtPrice(lits > 0 ? f.value / lits : 0), pageW - margin - 2, y + 3.5, { align: "right" });
      y += 5;
    });
    y += 4;
  }

  // Preço médio mensal por combustível
  if (monthlyAvg.rows.length) {
    ensureSpace(10);
    doc.setFontSize(9);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...EMERALD);
    doc.text("Preço Médio Mensal por Combustível (R$/L)", margin, y);
    y += 4;
    const months = monthlyAvg.months;
    const firstColW = 34;
    const lastColW = 30;
    const totalColW = 30;
    const availW = pageW - margin * 2 - firstColW - lastColW - totalColW;
    const monthColW = months.length ? availW / months.length : availW;
    const monthFont = monthColW < 13 ? 6 : 7;
    const colX = [margin];
    let acc = margin + firstColW;
    months.forEach(() => { colX.push(acc); acc += monthColW; });
    colX.push(acc); acc += lastColW;
    colX.push(acc); acc += totalColW;
    const tableW = acc - margin;
    doc.setFillColor(...SLATE);
    doc.rect(margin, y, tableW, 6, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(7);
    doc.text("Combustível", colX[0] + 2, y + 4);
    months.forEach((m, i) =>
      doc.text(`${m.slice(5, 7)}/${m.slice(2, 4)}`, colX[i + 1] + monthColW / 2, y + 4, { align: "center" }),
    );
    doc.text("Média Geral", colX[months.length + 1] + lastColW / 2, y + 4, { align: "center" });
    doc.text("Total (R$)", colX[months.length + 2] + totalColW / 2, y + 4, { align: "center" });
    y += 6;
    doc.setTextColor(30, 41, 59);
    doc.setFont("helvetica", "normal");
    monthlyAvg.rows.forEach((row, idx) => {
      ensureSpace(5);
      if (idx % 2 === 0) { doc.setFillColor(...LIGHT); doc.rect(margin, y, tableW, 5, "F"); }
      doc.text(row.fuelType.slice(0, 18), colX[0] + 2, y + 3.5);
      doc.setFontSize(monthFont);
      months.forEach((m, i) => {
        const cell = row.months[m];
        doc.text(cell ? fmtPrice(cell.avg) : "—", colX[i + 1] + monthColW / 2, y + 3.5, { align: "center" });
      });
      doc.setFont("helvetica", "bold");
      doc.setTextColor(...EMERALD);
      doc.setFontSize(7);
      doc.text(fmtPrice(row.avg), colX[months.length + 1] + lastColW / 2, y + 3.5, { align: "center" });
      doc.setTextColor(30, 41, 59);
      doc.setFont("helvetica", "normal");
      doc.text(formatBRL(row.totalValue), colX[months.length + 2] + totalColW / 2, y + 3.5, { align: "center" });
      y += 5;
    });
    y += 4;
  }

  // Tabela resumo por veículo
  ensureSpace(10);
  doc.setFontSize(9);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(...EMERALD);
  doc.text("Custos por Veículo", margin, y);
  y += 3;

  const colW = [22, 44, 34, 22, 22, 30, 30];
  const colX2: number[] = [];
  let acc2 = margin;
  colW.forEach((w) => { colX2.push(acc2); acc2 += w; });
  const headers = ["Placa", "Modelo", "Categoria", "Abast.", "Litros", "Preço Médio", "Total"];
  doc.setFillColor(...EMERALD);
  doc.rect(margin, y, acc2 - margin, 6, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(8);
  headers.forEach((h, i) => {
    if (i >= 3) doc.text(h, colX2[i] + colW[i] - 1, y + 4, { align: "right" });
    else doc.text(h, colX2[i] + 1, y + 4, { align: "left" });
  });
  y += 6;
  doc.setTextColor(30, 41, 59);
  doc.setFont("helvetica", "normal");

  byPlate.forEach((p, idx) => {
    ensureSpace(6);
    if (idx % 2 === 0) { doc.setFillColor(...LIGHT); doc.rect(margin, y, acc2 - margin, 6, "F"); }
    const avgPrice = p.liters > 0 ? p.total / p.liters : 0;
    doc.text(p.plate, colX2[0] + 1, y + 4);
    doc.text((p.model || "—").slice(0, 24), colX2[1] + 1, y + 4);
    doc.text((p.category || "—").slice(0, 20), colX2[2] + 1, y + 4);
    doc.text(String(p.count), colX2[3] + 20, y + 4, { align: "right" });
    doc.text(`${fmtL(p.liters)} L`, colX2[4] + 20, y + 4, { align: "right" });
    doc.text(fmtPrice(avgPrice), colX2[5] + 28, y + 4, { align: "right" });
    doc.setFont("helvetica", "bold");
    doc.text(formatBRL(p.total), colX2[6] + 28, y + 4, { align: "right" });
    doc.setFont("helvetica", "normal");
    y += 6;
  });

  // Linha total
  ensureSpace(6);
  doc.setFillColor(209, 250, 229);
  doc.rect(margin, y, acc2 - margin, 6, "F");
  doc.setFont("helvetica", "bold");
  doc.text("TOTAL", colX2[0] + 1, y + 4);
  doc.text(String(totals.count), colX2[3] + 20, y + 4, { align: "right" });
  doc.text(`${fmtL(fleetLiters)} L`, colX2[4] + 20, y + 4, { align: "right" });
  doc.text(fmtPrice(totals.avgPrice), colX2[5] + 28, y + 4, { align: "right" });
  doc.text(formatBRL(fleetTotal), colX2[6] + 28, y + 4, { align: "right" });
  y += 10;

  // Detalhamento por veículo (uma página por veículo)
  byPlate.forEach((p) => {
    doc.addPage();
    y = margin;
    doc.setFillColor(...EMERALD);
    doc.roundedRect(margin, y, pageW - margin * 2, 12, 2, 2, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(11);
    doc.setFont("helvetica", "bold");
    doc.text(`${p.plate}  ·  ${p.model || "Sem modelo"}`, margin + 3, y + 5);
    doc.setFontSize(8);
    doc.setFont("helvetica", "normal");
    const avgPrice = p.liters > 0 ? p.total / p.liters : 0;
    doc.text(
      `${p.category}   |   ${p.count} abastecimentos   |   ${fmtL(p.liters)} L   |   ${fmtPrice(avgPrice)}/L   |   ${formatBRL(p.total)}`,
      margin + 3, y + 9.5,
    );
    y += 16;

    // Por combustível
    doc.setTextColor(30, 41, 59);
    doc.setFontSize(9);
    doc.setFont("helvetica", "bold");
    doc.text("Por Combustível", margin, y);
    y += 4;
    Object.entries(p.byFuel as Record<string, { sum: number; qty: number; count: number }>)
      .sort((a, b) => b[1].sum - a[1].sum)
      .forEach(([ft, v]) => {
        ensureSpace(5);
        doc.setFont("helvetica", "normal");
        doc.text(ft, margin + 2, y + 4);
        doc.text(`${fmtL(v.qty)} L`, margin + 70, y + 4);
        doc.text(fmtPrice(v.qty > 0 ? v.sum / v.qty : 0), margin + 110, y + 4);
        doc.text(formatBRL(v.sum), margin + 160, y + 4);
        y += 5;
      });
    y += 4;

    // Por fornecedor
    ensureSpace(8);
    doc.setFont("helvetica", "bold");
    doc.text("Por Fornecedor", margin, y);
    y += 4;
    doc.setFillColor(...SLATE);
    doc.rect(margin, y, pageW - margin * 2, 6, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(8);
    doc.text("Fornecedor", margin + 2, y + 4);
    doc.text("Abast.", margin + 120, y + 4);
    doc.text("Litros", margin + 150, y + 4);
    doc.text("Preço Médio", margin + 190, y + 4, { align: "right" });
    doc.text("Total", pageW - margin - 2, y + 4, { align: "right" });
    y += 6;
    doc.setTextColor(30, 41, 59);
    doc.setFont("helvetica", "normal");
    Object.entries(p.bySupplier as Record<string, { sum: number; qty: number; count: number }>)
      .sort((a, b) => b[1].sum - a[1].sum)
      .forEach(([sup, v], idx) => {
        ensureSpace(5);
        if (idx % 2 === 0) { doc.setFillColor(...LIGHT); doc.rect(margin, y, pageW - margin * 2, 5, "F"); }
        doc.text((sup || "—").slice(0, 60), margin + 2, y + 3.5);
        doc.text(String(v.count), margin + 120, y + 3.5);
        doc.text(`${fmtL(v.qty)} L`, margin + 150, y + 3.5);
        doc.text(fmtPrice(v.qty > 0 ? v.sum / v.qty : 0), margin + 190, y + 3.5, { align: "right" });
        doc.text(formatBRL(v.sum), pageW - margin - 2, y + 3.5, { align: "right" });
        y += 5;
      });
    y += 4;

    // Abastecimentos
    ensureSpace(10);
    doc.setFont("helvetica", "bold");
    doc.text("Abastecimentos", margin, y);
    y += 4;
    const lcolW = [22, 36, 26, 26, 24, 24];
    const lcolX: number[] = [];
    let lacc = margin;
    lcolW.forEach((w) => { lcolX.push(lacc); lacc += w; });
    doc.setFillColor(...SLATE);
    doc.rect(margin, y, lacc - margin, 6, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(7);
    doc.text("Data", lcolX[0] + 1, y + 4);
    doc.text("Fornecedor", lcolX[1] + 1, y + 4);
    doc.text("Combustível", lcolX[2] + 1, y + 4);
    doc.text("Litros", lcolX[3] + 1, y + 4);
    doc.text("Preço/L", lcolX[4] + 1, y + 4);
    doc.text("Valor", lcolX[5] + 1, y + 4);
    y += 6;
    doc.setTextColor(30, 41, 59);
    doc.setFont("helvetica", "normal");
    [...p.records]
      .sort((a: any, b: any) => (b.date || "").localeCompare(a.date || ""))
      .forEach((r: any) => {
        ensureSpace(5);
        const ppl = r.unit === "LT" && r.quantity > 0 ? Number(r.total_value) / Number(r.quantity) : 0;
        doc.text(formatDate(r.date), lcolX[0] + 1, y + 4);
        doc.text((r.supplier || "—").slice(0, 22), lcolX[1] + 1, y + 4);
        doc.text((r.cost_type || "—").slice(0, 16), lcolX[2] + 1, y + 4);
        doc.text(`${fmtL(r.quantity)} L`, lcolX[3] + 1, y + 4);
        doc.text(fmtPrice(ppl), lcolX[4] + 1, y + 4);
        doc.text(formatBRL(r.total_value), lcolX[5] + 1, y + 4);
        y += 5;
      });
  });

  // Footer
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFontSize(7);
    doc.setTextColor(150, 150, 150);
    doc.text(`Página ${i} de ${pages}`, pageW - margin, pageH - 5, { align: "right" });
    doc.text(filtersDescription(filters), margin, pageH - 5);
  }

  doc.save(`${filename}_${new Date().toISOString().slice(0, 10)}.pdf`);
}
