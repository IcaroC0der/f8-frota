/**
 * PDF do Relatório de Manutenção por Veículo.
 * Porte fiel de src/utils/exportManutencaoPDF.js (Base44).
 */
import jsPDF from "jspdf";
import { formatBRL, formatDate } from "./utils";

export interface ManutencaoExportData {
  byPlate: any[];
  totals: { vehicles: number; count: number; avg: number };
  classData: { name: string; value: number }[];
  filters: { dateFrom: string; dateTo: string; classification: string; costGroup: string; plates: string[] };
  fleetTotal: number;
  filename?: string;
}

function filtersDescription(f: ManutencaoExportData["filters"]): string {
  const parts: string[] = [];
  if (f.dateFrom) parts.push(`De: ${f.dateFrom}`);
  if (f.dateTo) parts.push(`Até: ${f.dateTo}`);
  if (f.classification && f.classification !== "Todos") parts.push(`Classificação: ${f.classification}`);
  if (f.costGroup && f.costGroup !== "Todos") parts.push(`Grupo: ${f.costGroup}`);
  if (f.plates?.length) parts.push(`Placas: ${f.plates.join(", ")}`);
  return parts.length ? parts.join("  |  ") : "Sem filtros";
}

export function exportManutencaoPDF({
  byPlate, totals, classData, filters, fleetTotal, filename = "relatorio_manutencao",
}: ManutencaoExportData) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 14;
  let y = margin;

  const ROSE: [number, number, number] = [225, 29, 72];
  const SLATE: [number, number, number] = [71, 85, 105];
  const LIGHT: [number, number, number] = [241, 245, 249];

  const ensureSpace = (h: number) => {
    if (y + h > pageH - 16) { doc.addPage(); y = margin; }
  };

  // Header
  doc.setFillColor(...ROSE);
  doc.rect(0, 0, pageW, 22, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.setFont("helvetica", "bold");
  doc.text("Relatório de Manutenção por Veículo", margin, 12);
  doc.setFontSize(8);
  doc.setFont("helvetica", "normal");
  doc.text(
    `Emitido em ${new Date().toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" })}`,
    margin, 18,
  );
  doc.text("Frota F8", pageW - margin, 18, { align: "right" });
  y = 28;

  // Filtros
  doc.setFontSize(9);
  doc.setTextColor(...SLATE);
  doc.setFont("helvetica", "bold");
  doc.text("Filtros aplicados:", margin, y);
  doc.setFont("helvetica", "normal");
  const descLines = doc.splitTextToSize(filtersDescription(filters), pageW - margin * 2 - 32);
  doc.text(descLines, margin + 32, y);
  y += descLines.length * 4 + 4;

  // Resumo geral
  ensureSpace(14);
  doc.setFillColor(...LIGHT);
  doc.roundedRect(margin, y, pageW - margin * 2, 12, 2, 2, "F");
  doc.setFontSize(10);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(30, 41, 59);
  doc.text("Resumo Geral", margin + 3, y + 5);
  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.text(
    `Veículos: ${totals.vehicles}   |   Lançamentos: ${totals.count}   |   Total: ${formatBRL(fleetTotal)}   |   Média/veículo: ${formatBRL(totals.avg)}`,
    margin + 3, y + 9.5,
  );
  y += 16;

  // Distribuição por classificação
  if (classData.length) {
    ensureSpace(10);
    doc.setFontSize(9);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...ROSE);
    doc.text("Distribuição por Classificação", margin, y);
    y += 4;
    doc.setFillColor(...SLATE);
    doc.rect(margin, y, pageW - margin * 2, 6, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(8);
    doc.text("Classificação", margin + 2, y + 4);
    doc.text("Valor", pageW - margin - 30, y + 4);
    doc.text("% Total", pageW - margin - 10, y + 4);
    y += 6;
    doc.setTextColor(30, 41, 59);
    doc.setFont("helvetica", "normal");
    classData.forEach((c, idx) => {
      ensureSpace(5);
      if (idx % 2 === 0) { doc.setFillColor(...LIGHT); doc.rect(margin, y, pageW - margin * 2, 5, "F"); }
      doc.text(c.name, margin + 2, y + 3.5);
      doc.text(formatBRL(c.value), pageW - margin - 30, y + 3.5);
      doc.text(`${fleetTotal ? ((c.value / fleetTotal) * 100).toFixed(1) : 0}%`, pageW - margin - 10, y + 3.5);
      y += 5;
    });
    y += 4;
  }

  // Tabela resumo por veículo
  ensureSpace(10);
  doc.setFontSize(9);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(...ROSE);
  doc.text("Custos por Veículo", margin, y);
  y += 3;

  const colW = [18, 40, 34, 24];
  const colX: number[] = [];
  let acc = margin;
  colW.forEach((w) => { colX.push(acc); acc += w; });
  const headers = ["Placa", "Modelo", "Total", "% Frota"];
  doc.setFillColor(...ROSE);
  doc.rect(margin, y, pageW - margin * 2, 6, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(8);
  headers.forEach((h, i) => doc.text(h, colX[i] + 1, y + 4));
  y += 6;
  doc.setTextColor(30, 41, 59);
  doc.setFont("helvetica", "normal");

  byPlate.forEach((p, idx) => {
    ensureSpace(6);
    if (idx % 2 === 0) { doc.setFillColor(...LIGHT); doc.rect(margin, y, pageW - margin * 2, 6, "F"); }
    doc.text(p.plate, colX[0] + 1, y + 4);
    doc.text((p.model || "—").slice(0, 22), colX[1] + 1, y + 4);
    doc.setFont("helvetica", "bold");
    doc.text(formatBRL(p.total), colX[2] + 1, y + 4);
    doc.setFont("helvetica", "normal");
    doc.text(`${fleetTotal ? ((p.total / fleetTotal) * 100).toFixed(1) : 0}%`, colX[3] + 1, y + 4);
    y += 6;
  });

  // Linha total
  ensureSpace(6);
  doc.setFillColor(255, 237, 213);
  doc.rect(margin, y, pageW - margin * 2, 6, "F");
  doc.setFont("helvetica", "bold");
  doc.text("TOTAL", colX[0] + 1, y + 4);
  doc.text(formatBRL(fleetTotal), colX[2] + 1, y + 4);
  doc.text("100%", colX[3] + 1, y + 4);
  y += 10;

  // Detalhamento por veículo (uma página por veículo)
  byPlate.forEach((p) => {
    doc.addPage();
    y = margin;
    doc.setFillColor(...ROSE);
    doc.roundedRect(margin, y, pageW - margin * 2, 12, 2, 2, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(11);
    doc.setFont("helvetica", "bold");
    doc.text(`${p.plate}  ·  ${p.model || "Sem modelo"}`, margin + 3, y + 5);
    doc.setFontSize(8);
    doc.setFont("helvetica", "normal");
    doc.text(`${p.category}   |   ${p.records.length} lançamentos   |   ${formatBRL(p.total)}`, margin + 3, y + 9.5);
    y += 16;

    // Por grupo de custo
    doc.setTextColor(30, 41, 59);
    doc.setFontSize(9);
    doc.setFont("helvetica", "bold");
    doc.text("Por Grupo de Custo", margin, y);
    y += 4;
    Object.entries(p.byGroup as Record<string, number>)
      .sort((a, b) => b[1] - a[1])
      .forEach(([g, v]) => {
        ensureSpace(5);
        doc.setFont("helvetica", "normal");
        doc.text((g || "—").slice(0, 40), margin + 2, y + 4);
        doc.text(formatBRL(v), margin + 100, y + 4);
        doc.text(`${p.total > 0 ? ((v / p.total) * 100).toFixed(1) : 0}%`, margin + 135, y + 4);
        y += 5;
      });
    y += 4;

    // Por classificação
    ensureSpace(8);
    doc.setFont("helvetica", "bold");
    doc.text("Por Classificação", margin, y);
    y += 4;
    Object.entries(p.byClassification as Record<string, number>)
      .sort((a, b) => b[1] - a[1])
      .forEach(([c, v]) => {
        ensureSpace(5);
        doc.setFont("helvetica", "normal");
        doc.text((c || "—").slice(0, 40), margin + 2, y + 4);
        doc.text(formatBRL(v), margin + 100, y + 4);
        doc.text(`${p.total > 0 ? ((v / p.total) * 100).toFixed(1) : 0}%`, margin + 135, y + 4);
        y += 5;
      });
    y += 4;

    // Lançamentos
    ensureSpace(10);
    doc.setFont("helvetica", "bold");
    doc.text("Lançamentos", margin, y);
    y += 4;
    const lcolW = [20, 30, 28, 28, 34];
    const lcolX: number[] = [];
    let lacc = margin;
    lcolW.forEach((w) => { lcolX.push(lacc); lacc += w; });
    doc.setFillColor(...SLATE);
    doc.rect(margin, y, pageW - margin * 2, 6, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(7);
    doc.text("Data", lcolX[0] + 1, y + 4);
    doc.text("Classificação", lcolX[1] + 1, y + 4);
    doc.text("Grupo", lcolX[2] + 1, y + 4);
    doc.text("Tipo", lcolX[3] + 1, y + 4);
    doc.text("Valor", lcolX[4] + 1, y + 4);
    y += 6;
    doc.setTextColor(30, 41, 59);
    doc.setFont("helvetica", "normal");
    [...p.records]
      .sort((a: any, b: any) => (b.date || "").localeCompare(a.date || ""))
      .forEach((r: any) => {
        ensureSpace(5);
        doc.text(formatDate(r.date), lcolX[0] + 1, y + 4);
        doc.text((r.classification || "—").slice(0, 16), lcolX[1] + 1, y + 4);
        doc.text((r.cost_group || "—").slice(0, 14), lcolX[2] + 1, y + 4);
        doc.text((r.cost_type || "—").slice(0, 16), lcolX[3] + 1, y + 4);
        doc.text(formatBRL(r.total_value), lcolX[4] + 1, y + 4);
        y += 5;
      });
  });

  // Footer
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFontSize(7);
    doc.setTextColor(150, 150, 150);
    doc.text(`Página ${i} de ${pages}`, pageW - margin, pageH - 6, { align: "right" });
    doc.text(filtersDescription(filters), margin, pageH - 6);
  }

  doc.save(`${filename}_${new Date().toISOString().slice(0, 10)}.pdf`);
}
