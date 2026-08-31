import jsPDF from 'jspdf';
import { formatBRL, formatNum, formatDate } from '@/lib/utils';

export function exportFaturamentoPDF({
  filtered,
  rentabilidade,
  custoTotal,
  filters,
  filename = 'faturamento',
}: {
  filtered: any[];
  rentabilidade: any[];
  custoTotal: number;
  filters: any;
  filename?: string;
}) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'landscape' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 12;
  let y = margin;

  const GREEN = [16, 185, 129] as const;
  const SLATE = [71, 85, 105] as const;
  const LIGHT = [241, 245, 249] as const;

  const ensureSpace = (h: number) => {
    if (y + h > pageH - 12) {
      doc.addPage();
      y = margin;
    }
  };

  // Header
  doc.setFillColor(...GREEN);
  doc.rect(0, 0, pageW, 18, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text('Relatório de Faturamento', margin, 10);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.text(`Emitido em ${new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' })}`, margin, 15);
  doc.text('Frota F8', pageW - margin, 15, { align: 'right' });
  y = 24;

  // Filtros
  doc.setFontSize(9);
  doc.setTextColor(...SLATE);
  doc.setFont('helvetica', 'bold');
  doc.text('Filtros aplicados:', margin, y);
  doc.setFont('helvetica', 'normal');
  const parts: string[] = [];
  if (filters.from) parts.push(`De: ${filters.from}`);
  if (filters.to) parts.push(`Até: ${filters.to}`);
  if (filters.plate && filters.plate !== 'all') parts.push(`Placa: ${filters.plate}`);
  if (filters.cliente && filters.cliente !== 'all') parts.push(`Cliente: ${filters.cliente}`);
  const desc = parts.length ? parts.join('  |  ') : 'Sem filtros';
  const descLines = doc.splitTextToSize(desc, pageW - margin * 2 - 28);
  doc.text(descLines, margin + 28, y);
  y += descLines.length * 4 + 4;

  // Resumo
  const receita = filtered.reduce((s, r) => s + (Number(r.valor_faturado) || 0), 0);
  const frete = filtered.reduce((s, r) => s + (Number(r.valor_frete) || 0), 0);
  const km = filtered.reduce((s, r) => s + (Number(r.km_rodado) || 0), 0);
  const viagens = filtered.reduce((s, r) => s + (Number(r.num_viagens) || 0), 0);
  const entregas = filtered.reduce((s, r) => s + (Number(r.qt_entregue) || 0), 0);
  const resultado = receita - custoTotal;
  const margem = receita > 0 ? (resultado / receita) * 100 : 0;

  ensureSpace(16);
  doc.setFillColor(...LIGHT);
  doc.roundedRect(margin, y, pageW - margin * 2, 14, 2, 2, 'F');
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(30, 41, 59);
  doc.text('Resumo Geral', margin + 3, y + 5);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  const resumoTxt = `Lançamentos: ${filtered.length}   |   Receita: ${formatBRL(receita)}   |   Frete: ${formatBRL(frete)}   |   KM: ${formatNum(km)}   |   Viagens: ${viagens}   |   Entregas: ${formatNum(entregas)}   |   Custo: ${formatBRL(custoTotal)}   |   Resultado: ${formatBRL(resultado)} (${margem.toFixed(1)}%)`;
  const resumoLines = doc.splitTextToSize(resumoTxt, pageW - margin * 2 - 6);
  doc.text(resumoLines, margin + 3, y + 9);
  y += 14 + resumoLines.length * 3.5 + 3;

  // Rentabilidade por veículo
  ensureSpace(10);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...GREEN);
  doc.text('Rentabilidade por Veículo', margin, y);
  y += 4;
  const rcols = [40, 36, 30, 30, 30, 30, 26];
  const rX: number[] = [];
  let acc = margin;
  rcols.forEach((w) => { rX.push(acc); acc += w; });
  const rHeaders = ['Veículo', 'Categoria', 'Receita', 'Custo', 'Resultado', 'Margem', 'Cobre?'];
  doc.setFillColor(...SLATE);
  doc.rect(margin, y, pageW - margin * 2, 6, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  rHeaders.forEach((h, i) => doc.text(h, rX[i] + 1, y + 4));
  y += 6;
  doc.setTextColor(30, 41, 59);
  doc.setFont('helvetica', 'normal');
  const rentSorted = [...rentabilidade].sort((a, b) => b.resultado - a.resultado);
  rentSorted.forEach((r, idx) => {
    ensureSpace(5);
    if (idx % 2 === 0) { doc.setFillColor(...LIGHT); doc.rect(margin, y, pageW - margin * 2, 5, 'F'); }
    doc.text((r.plate || '—').slice(0, 18), rX[0] + 1, y + 3.5);
    doc.text((r.category || '—').slice(0, 18), rX[1] + 1, y + 3.5);
    doc.text(formatBRL(r.receita), rX[2] + 1, y + 3.5);
    doc.text(formatBRL(r.custo), rX[3] + 1, y + 3.5);
    doc.setTextColor(r.resultado >= 0 ? 16 : 220, r.resultado >= 0 ? 185 : 38, r.resultado >= 0 ? 129 : 38);
    doc.text(formatBRL(r.resultado), rX[4] + 1, y + 3.5);
    doc.setTextColor(30, 41, 59);
    doc.text(r.receita > 0 ? `${r.margem.toFixed(1)}%` : '—', rX[5] + 1, y + 3.5);
    const cobre = r.receita > 0 && r.resultado >= 0;
    doc.setTextColor(cobre ? 16 : 220, cobre ? 185 : 38, cobre ? 129 : 38);
    doc.text(r.receita === 0 && r.custo === 0 ? '—' : cobre ? 'Sim' : 'Não', rX[6] + 1, y + 3.5);
    doc.setTextColor(30, 41, 59);
    y += 5;
  });

  // Total rentabilidade
  ensureSpace(6);
  const tRec = rentSorted.reduce((s, r) => s + r.receita, 0);
  const tCus = rentSorted.reduce((s, r) => s + r.custo, 0);
  const tRes = tRec - tCus;
  doc.setFillColor(...GREEN);
  doc.rect(margin, y, pageW - margin * 2, 6, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.text('TOTAL', rX[0] + 1, y + 4);
  doc.text(formatBRL(tRec), rX[2] + 1, y + 4);
  doc.text(formatBRL(tCus), rX[3] + 1, y + 4);
  doc.text(formatBRL(tRes), rX[4] + 1, y + 4);
  doc.text(tRec > 0 ? `${((tRes / tRec) * 100).toFixed(1)}%` : '—', rX[5] + 1, y + 4);
  y += 10;

  // Lançamentos
  ensureSpace(10);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...GREEN);
  doc.text('Lançamentos de Faturamento', margin, y);
  y += 4;
  const lcols = [20, 24, 42, 34, 34, 22, 20, 24, 26, 26];
  const lX: number[] = [];
  acc = margin;
  lcols.forEach((w) => { lX.push(acc); acc += w; });
  const lHeaders = ['Data', 'Placa', 'Cliente', 'Motorista', 'Carga/Op.', 'KM/Vg', 'Entreg.', 'Frete', 'Faturado', 'Nota'];
  doc.setFillColor(...SLATE);
  doc.rect(margin, y, pageW - margin * 2, 6, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(7);
  doc.setFont('helvetica', 'bold');
  lHeaders.forEach((h, i) => doc.text(h, lX[i] + 1, y + 4));
  y += 6;
  doc.setTextColor(30, 41, 59);
  doc.setFont('helvetica', 'normal');
  filtered
    .slice()
    .sort((a, b) => (a.date || '').localeCompare(b.date || ''))
    .forEach((r, idx) => {
      ensureSpace(5);
      if (idx % 2 === 0) { doc.setFillColor(...LIGHT); doc.rect(margin, y, pageW - margin * 2, 5, 'F'); }
      const cargaOp = `${r.tipo_carga || ''}${r.tipo_operacao ? '/' + r.tipo_operacao : ''}` || '—';
      doc.text(formatDate(r.date).slice(0, 10), lX[0] + 1, y + 3.5);
      doc.text((r.plate || '—').slice(0, 12), lX[1] + 1, y + 3.5);
      doc.text(doc.splitTextToSize((r.cliente || '—'), lcols[2] - 2)[0], lX[2] + 1, y + 3.5);
      doc.text(doc.splitTextToSize((r.motorista || '—'), lcols[3] - 2)[0], lX[3] + 1, y + 3.5);
      doc.text(doc.splitTextToSize(cargaOp, lcols[4] - 2)[0], lX[4] + 1, y + 3.5);
      doc.text(`${formatNum(r.km_rodado)}/${r.num_viagens || 0}`, lX[5] + 1, y + 3.5);
      doc.text(formatNum(r.qt_entregue), lX[6] + 1, y + 3.5);
      doc.text(formatBRL(r.valor_frete), lX[7] + 1, y + 3.5);
      doc.setFont('helvetica', 'bold');
      doc.text(formatBRL(r.valor_faturado), lX[8] + 1, y + 3.5);
      doc.setFont('helvetica', 'normal');
      doc.text(doc.splitTextToSize((r.nota_numero || '—'), lcols[9] - 2)[0], lX[9] + 1, y + 3.5);
      y += 5;
    });

  // Footer
  const pages = (doc.internal as any).pages ? (doc.internal as any).pages.length - 1 : 1;
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFontSize(7);
    doc.setTextColor(150, 150, 150);
    doc.text(`Página ${i} de ${pages}`, pageW - margin, pageH - 5, { align: 'right' });
    doc.text(desc, margin, pageH - 5);
  }

  doc.save(`${filename}_${new Date().toISOString().slice(0, 10)}.pdf`);
}
