/**
 * Exportações do Relatório por Veículo (Excel + PDF).
 * Porte fiel de src/utils/exportRelatorioVeiculo.js (Base44).
 */
import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import { formatBRL, formatDate } from "./utils";
import {
  getCostCategory, getDescricao, aggregateByPlate,
  buildFuelPriceSummary, buildFleetMetrics, type VeiculoRow,
} from "./relatorioVeiculo";

interface ExportArgs {
  filtered: VeiculoRow[];
  vehicles?: any[];
  filters: { dateFrom: string; dateTo: string; plates: string[]; category: string; costType: string };
  filename?: string;
}

function filtersDescription(f: ExportArgs["filters"]): string {
  const parts: string[] = [];
  if (f.dateFrom) parts.push(`De: ${f.dateFrom}`);
  if (f.dateTo) parts.push(`Até: ${f.dateTo}`);
  if (f.costType !== "Todos") parts.push(`Tipo: ${f.costType}`);
  if (f.category !== "Todos") parts.push(`Categoria: ${f.category}`);
  if (f.plates?.length) parts.push(`Placas: ${f.plates.join(", ")}`);
  return parts.length ? parts.join("  |  ") : "Sem filtros";
}

/* ============================ EXCEL ============================ */
export function exportRelatorioVeiculoExcel({
  filtered, vehicles = [], filename = "relatorio_por_veiculo",
}: ExportArgs) {
  const plates = aggregateByPlate(filtered, vehicles);
  const fleetTotal = plates.reduce((s, p) => s + p.total, 0);
  const wb = XLSX.utils.book_new();

  // Sheet 1: Resumo por Veículo
  const resumo: any[] = plates.map((p) => ({
    Placa: p.plate,
    Modelo: p.model,
    Categoria: p.category,
    "Lançamentos": p.count,
    Abastecimento: p.fuel,
    "Manutenção": p.maint,
    Operacional: p.op,
    "Total (R$)": p.total,
    "% Frota": fleetTotal > 0 ? +((p.total / fleetTotal) * 100).toFixed(2) : 0,
  }));
  if (plates.length) {
    resumo.push({
      Placa: "TOTAL", Modelo: "", Categoria: "",
      "Lançamentos": plates.reduce((s, p) => s + p.count, 0),
      Abastecimento: plates.reduce((s, p) => s + p.fuel, 0),
      "Manutenção": plates.reduce((s, p) => s + p.maint, 0),
      Operacional: plates.reduce((s, p) => s + p.op, 0),
      "Total (R$)": fleetTotal,
      "% Frota": 100,
    });
  }
  const ws1 = XLSX.utils.json_to_sheet(resumo);
  ws1["!cols"] = [{ wch: 12 }, { wch: 24 }, { wch: 18 }, { wch: 12 }, { wch: 16 }, { wch: 16 }, { wch: 16 }, { wch: 16 }, { wch: 10 }];
  XLSX.utils.book_append_sheet(wb, ws1, "Resumo por Veículo");

  // Sheet 2: Detalhamento por Categoria
  const catRows: any[] = [];
  for (const p of plates) {
    Object.entries(p.byCategory)
      .sort((a, b) => b[1] - a[1])
      .forEach(([name, value]) => {
        catRows.push({
          Placa: p.plate,
          Modelo: p.model,
          Categoria: name,
          "Valor (R$)": value,
          "% do Veículo": p.total > 0 ? +((value / p.total) * 100).toFixed(2) : 0,
        });
      });
  }
  const ws2 = XLSX.utils.json_to_sheet(catRows);
  ws2["!cols"] = [{ wch: 12 }, { wch: 24 }, { wch: 28 }, { wch: 16 }, { wch: 14 }];
  XLSX.utils.book_append_sheet(wb, ws2, "Detalhamento por Categoria");

  // Sheet 3: Lançamentos (agrupados por placa)
  const lanc: any[] = [];
  for (const p of plates) {
    [...p.records]
      .sort((a, b) => (a.date || "").localeCompare(b.date || ""))
      .forEach((r) => {
        lanc.push({
          Placa: p.plate,
          Modelo: p.model,
          Data: formatDate(r.date),
          Tipo: r._type,
          "Descrição": getDescricao(r),
          Categoria: getCostCategory(r),
          Fornecedor: r.supplier || "",
          "Nota Fiscal": r.invoice_number || "",
          KM: r.km || "",
          "Valor (R$)": r.total_value || 0,
        });
      });
  }
  const ws3 = XLSX.utils.json_to_sheet(lanc);
  ws3["!cols"] = [{ wch: 12 }, { wch: 24 }, { wch: 12 }, { wch: 14 }, { wch: 26 }, { wch: 22 }, { wch: 22 }, { wch: 14 }, { wch: 10 }, { wch: 16 }];
  XLSX.utils.book_append_sheet(wb, ws3, "Lançamentos");

  // Sheet 4: Preço Médio por Combustível
  const fuelSummary = buildFuelPriceSummary(filtered.filter((r) => r._type === "Abastecimento"));
  if (fuelSummary.length) {
    const fsRows: any[] = fuelSummary.map((f) => ({
      "Combustível": f.fuelType,
      "Preço Médio (R$/L)": +f.avgPrice.toFixed(4),
      Litros: +f.totalQty.toFixed(2),
      Abastecimentos: f.count,
      "Valor Total (R$)": +f.totalValue.toFixed(2),
    }));
    fsRows.push({
      "Combustível": "TOTAL",
      "Preço Médio (R$/L)": "",
      Litros: fuelSummary.reduce((s, f) => s + f.totalQty, 0),
      Abastecimentos: fuelSummary.reduce((s, f) => s + f.count, 0),
      "Valor Total (R$)": fuelSummary.reduce((s, f) => s + f.totalValue, 0),
    });
    const ws4 = XLSX.utils.json_to_sheet(fsRows);
    ws4["!cols"] = [{ wch: 22 }, { wch: 20 }, { wch: 14 }, { wch: 16 }, { wch: 18 }];
    XLSX.utils.book_append_sheet(wb, ws4, "Preço Médio Combustíveis");
  }

  XLSX.writeFile(wb, `${filename}_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

/* ============================ PDF ============================ */
export function exportRelatorioVeiculoPDF({
  filtered, vehicles = [], filters, filename = "relatorio_por_veiculo",
}: ExportArgs) {
  const plates = aggregateByPlate(filtered, vehicles);
  const fleetTotal = plates.reduce((s, p) => s + p.total, 0);
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 14;
  let y = margin;

  const BLUE: [number, number, number] = [37, 99, 235];
  const SLATE: [number, number, number] = [71, 85, 105];
  const LIGHT: [number, number, number] = [241, 245, 249];

  const ensureSpace = (h: number) => {
    if (y + h > pageH - 16) { doc.addPage(); y = margin; }
  };

  // Header
  doc.setFillColor(...BLUE);
  doc.rect(0, 0, pageW, 22, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.setFont("helvetica", "bold");
  doc.text("Relatório de Custos por Veículo", margin, 12);
  doc.setFontSize(8);
  doc.setFont("helvetica", "normal");
  doc.text(
    `Emitido em ${new Date().toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" })}`,
    margin, 18,
  );
  doc.text("Frota F8", pageW - margin, 18, { align: "right" });
  y = 28;

  // Filtros aplicados
  doc.setFontSize(9);
  doc.setTextColor(...SLATE);
  doc.setFont("helvetica", "bold");
  doc.text("Filtros aplicados:", margin, y);
  doc.setFont("helvetica", "normal");
  const descLines = doc.splitTextToSize(filtersDescription(filters), pageW - margin * 2 - 30);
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
    `Veículos: ${plates.length}   |   Lançamentos: ${plates.reduce((s, p) => s + p.count, 0)}   |   Total Geral: ${formatBRL(fleetTotal)}`,
    margin + 3, y + 9.5,
  );
  y += 16;

  // Indicadores da frota
  const metrics = buildFleetMetrics(filtered);
  doc.setFontSize(9);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(...BLUE);
  doc.text("Indicadores da Frota", margin, y);
  y += 4;
  doc.setFont("helvetica", "normal");
  doc.setTextColor(30, 41, 59);
  const indRows: [string, string][] = [
    ["Média de Gasto por Veículo:", formatBRL(metrics.avgSpendPerVehicle)],
    ["Consumo Médio:", `${metrics.avgConsumption.toFixed(2)} km/L`],
    ["Custo por km Rodado:", `${formatBRL(metrics.costPerKm)}/km`],
    ["km Rodados Totais:", metrics.totalKmDriven.toLocaleString("pt-BR", { maximumFractionDigits: 0 }) + " km"],
    ["Litros Abastecidos:", metrics.totalLiters.toLocaleString("pt-BR", { maximumFractionDigits: 0 }) + " L"],
  ];
  indRows.forEach(([label, val]) => {
    ensureSpace(5);
    doc.text(label, margin + 2, y + 4);
    doc.text(val, pageW / 2, y + 4);
    y += 5;
  });
  y += 4;

  // Preço médio por combustível
  const fuelSummary = buildFuelPriceSummary(filtered.filter((r) => r._type === "Abastecimento"));
  if (fuelSummary.length) {
    doc.setFontSize(9);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...BLUE);
    doc.text("Preço Médio por Combustível (R$/L)", margin, y);
    y += 4;
    const fcX = [margin + 1, margin + 90, margin + 135, margin + 165];
    doc.setFillColor(...SLATE);
    doc.rect(margin, y, pageW - margin * 2, 6, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(8);
    doc.setFont("helvetica", "bold");
    doc.text("Combustível", fcX[0], y + 4);
    doc.text("Preço Médio (R$/L)", fcX[1], y + 4);
    doc.text("Litros", fcX[2], y + 4);
    doc.text("Abast.", fcX[3], y + 4);
    y += 6;
    doc.setTextColor(30, 41, 59);
    doc.setFont("helvetica", "normal");
    fuelSummary.forEach((f, idx) => {
      ensureSpace(5);
      if (idx % 2 === 0) { doc.setFillColor(...LIGHT); doc.rect(margin, y, pageW - margin * 2, 5, "F"); }
      doc.text((f.fuelType || "—").slice(0, 36), fcX[0], y + 3.5);
      doc.text(formatBRL(f.avgPrice), fcX[1], y + 3.5);
      doc.text(f.totalQty.toLocaleString("pt-BR", { maximumFractionDigits: 0 }), fcX[2], y + 3.5);
      doc.text(String(f.count), fcX[3], y + 3.5);
      y += 5;
    });
    y += 4;
  }

  // Tabela resumo de placas
  doc.setFontSize(9);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(...BLUE);
  doc.text("Top Veículos", margin, y);
  y += 3;

  const colW = [22, 40, 22, 22, 22, 26];
  const colX: number[] = [];
  let cacc = margin;
  colW.forEach((w) => { colX.push(cacc); cacc += w; });
  const headers = ["Placa", "Modelo", "Abast.", "Manut.", "Operac.", "Total"];
  doc.setFillColor(...BLUE);
  doc.rect(margin, y, pageW - margin * 2, 6, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(8);
  headers.forEach((h, i) => doc.text(h, colX[i] + 1, y + 4));
  y += 6;
  doc.setTextColor(30, 41, 59);
  doc.setFont("helvetica", "normal");

  plates.slice(0, 15).forEach((p, idx) => {
    ensureSpace(6);
    if (idx % 2 === 0) { doc.setFillColor(...LIGHT); doc.rect(margin, y, pageW - margin * 2, 6, "F"); }
    doc.text(p.plate, colX[0] + 1, y + 4);
    doc.text((p.model || "—").slice(0, 22), colX[1] + 1, y + 4);
    doc.text(formatBRL(p.fuel), colX[2] + 1, y + 4);
    doc.text(formatBRL(p.maint), colX[3] + 1, y + 4);
    doc.text(formatBRL(p.op), colX[4] + 1, y + 4);
    doc.setFont("helvetica", "bold");
    doc.text(formatBRL(p.total), colX[5] + 1, y + 4);
    doc.setFont("helvetica", "normal");
    y += 6;
  });
  y += 4;

  // Detalhamento por placa (uma página por veículo)
  for (const p of plates) {
    doc.addPage();
    y = margin;
    doc.setFillColor(...BLUE);
    doc.roundedRect(margin, y, pageW - margin * 2, 12, 2, 2, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(11);
    doc.setFont("helvetica", "bold");
    doc.text(`${p.plate}  ·  ${p.model || "Sem modelo"}`, margin + 3, y + 5);
    doc.setFontSize(8);
    doc.setFont("helvetica", "normal");
    doc.text(`${p.category}   |   ${p.count} lançamentos   |   ${formatBRL(p.total)}`, margin + 3, y + 9.5);
    doc.text(
      `${fleetTotal > 0 ? ((p.total / fleetTotal) * 100).toFixed(1) : 0}% da frota`,
      pageW - margin - 3, y + 5, { align: "right" },
    );
    y += 16;

    // Totais por tipo
    doc.setTextColor(30, 41, 59);
    doc.setFontSize(9);
    doc.setFont("helvetica", "bold");
    doc.text("Total por Tipo de Custo", margin, y);
    y += 3;
    const types = [
      { name: "Abastecimento", val: p.fuel },
      { name: "Manutenção", val: p.maint },
      { name: "Operacional", val: p.op },
    ];
    types.forEach((t) => {
      ensureSpace(5);
      doc.setFont("helvetica", "normal");
      doc.text(t.name, margin + 2, y + 4);
      doc.text(formatBRL(t.val), margin + 60, y + 4);
      doc.text(`${p.total > 0 ? ((t.val / p.total) * 100).toFixed(1) : 0}%`, margin + 95, y + 4);
      y += 5;
    });
    y += 3;

    // Detalhamento por categoria
    ensureSpace(8);
    doc.setFont("helvetica", "bold");
    doc.text("Detalhamento por Categoria", margin, y);
    y += 3;
    Object.entries(p.byCategory)
      .sort((a, b) => b[1] - a[1])
      .forEach(([name, val]) => {
        ensureSpace(5);
        doc.setFont("helvetica", "normal");
        doc.text((name || "—").slice(0, 40), margin + 2, y + 4);
        doc.text(formatBRL(val), margin + 100, y + 4);
        doc.text(`${p.total > 0 ? ((val / p.total) * 100).toFixed(1) : 0}%`, margin + 135, y + 4);
        y += 5;
      });
    y += 4;

    // Histórico de lançamentos
    ensureSpace(8);
    doc.setFont("helvetica", "bold");
    doc.text("Histórico de Lançamentos", margin, y);
    y += 4;
    const lcolW = [20, 22, 50, 40, 34];
    const lcolX: number[] = [];
    let lacc = margin;
    lcolW.forEach((w) => { lcolX.push(lacc); lacc += w; });
    const lheaders = ["Data", "Tipo", "Categoria", "Fornecedor", "Valor"];
    doc.setFillColor(...SLATE);
    doc.rect(margin, y, pageW - margin * 2, 6, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(7);
    doc.setFont("helvetica", "bold");
    lheaders.forEach((h, i) => doc.text(h, lcolX[i] + 1, y + 4));
    y += 6;
    doc.setTextColor(30, 41, 59);
    doc.setFont("helvetica", "normal");

    [...p.records]
      .sort((a, b) => (a.date || "").localeCompare(b.date || ""))
      .forEach((r) => {
        ensureSpace(5);
        const fornecRaw = (r.supplier || "").trim()
          ? r.supplier!.trim().split(/\s+/).slice(0, 2).join(" ")
          : "—";
        const fornec = doc.splitTextToSize(fornecRaw, lcolW[4] - 2)[0] || "—";
        const cells = [
          formatDate(r.date), r._type || "", getCostCategory(r).slice(0, 32),
          fornec, formatBRL(r.total_value),
        ];
        cells.forEach((c, i) => doc.text(String(c), lcolX[i] + 1, y + 4));
        y += 5;
      });
  }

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
