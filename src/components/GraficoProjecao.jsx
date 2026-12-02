import React from "react";
import { formatarMoeda } from "../lib/formato";
import { useLarguraElemento } from "../lib/useLarguraElemento";

const compacto = new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 });

/**
 * "Escadinha" da projeção: uma barra por ano, empilhada em aportado (base) + juros (topo).
 * Todos os anos aparecem para o eixo do tempo ficar proporcional; só os marcos ganham rótulo.
 */
export default function GraficoProjecao({ serie, marcos }) {
  const [refRolagem, medida] = useLarguraElemento(Infinity);
  const alturaArea = 220;
  const margemEsq = 64;
  // passo de 24 por ano; se não couber (celular), aperta as barras para caber na largura real
  const passo = Math.min(24, (medida - margemEsq) / Math.max(serie.length, 1));
  const larguraBarra = passo * 0.75;
  const largura = margemEsq + serie.length * passo;
  const maxValor = Math.max(...serie.map((p) => p.patrimonio), 1) * 1.08;
  const y = (v) => alturaArea - (v / maxValor) * alturaArea + 10;
  const centro = (i) => margemEsq + i * passo + passo / 2;
  // com barras apertadas (celular), pula o marco que ficaria colado no anterior — mas o último sempre aparece
  const DIST_MIN_ROTULO = 30;
  const indicesMarcos = serie.flatMap((p, i) => (marcos.includes(p.ano) ? [i] : []));
  const rotulados = new Set();
  indicesMarcos.forEach((i, k) => {
    const ultimoMarco = k === indicesMarcos.length - 1;
    const anterior = [...rotulados].at(-1);
    if (anterior !== undefined && centro(i) - centro(anterior) < DIST_MIN_ROTULO) {
      if (!ultimoMarco) return;
      rotulados.delete(anterior);
    }
    rotulados.add(i);
  });

  return (
    <div className="grafico-barras-wrap">
      <p className="grafico-titulo">Evolução patrimonial ano a ano</p>
      <div className="grafico-rolagem" ref={refRolagem}>
      <svg
        className="grafico-proj"
        width="100%"
        viewBox={`0 0 ${largura} ${alturaArea + 36}`}
        role="img"
        aria-label="Gráfico de barras da evolução do patrimônio por ano"
      >
        {[0, 0.25, 0.5, 0.75, 1].map((f) => (
          <g key={f}>
            <line x1={margemEsq} x2={largura} y1={y(f * maxValor)} y2={y(f * maxValor)} stroke="var(--border-subtle)" />
            <text x={margemEsq - 8} y={y(f * maxValor) + 4} textAnchor="end" fontSize="10" fill="var(--text-tertiary)">
              {compacto.format(f * maxValor)}
            </text>
          </g>
        ))}

        {serie.map((p, i) => {
          const x = margemEsq + i * passo + (passo - larguraBarra) / 2;
          const base = Math.min(p.totalAportado, p.patrimonio);
          const marco = rotulados.has(i);
          // o rótulo da última barra encostaria na borda: alinha pela direita
          const ancora = centro(i) + 12 > largura ? "end" : "middle";
          return (
            <g key={p.ano}>
              <title>
                {`Ano ${p.ano}: ${formatarMoeda(p.patrimonio)} (aportado ${formatarMoeda(p.totalAportado)}, juros ${formatarMoeda(p.juros)})`}
              </title>
              <rect x={x} y={y(base)} width={larguraBarra} height={Math.max(y(0) - y(base), 1)} fill="var(--accent)" opacity="0.35" rx="2" />
              <rect x={x} y={y(p.patrimonio)} width={larguraBarra} height={Math.max(y(base) - y(p.patrimonio), 0)} fill="var(--accent)" rx="2" />
              {marco && (
                <text x={ancora === "end" ? largura : centro(i)} y={alturaArea + 28} textAnchor={ancora} fontSize="11" fill="var(--text-secondary)">
                  {p.ano}a
                </text>
              )}
            </g>
          );
        })}
      </svg>
      </div>
      <div className="grafico-barras-legenda">
        <span><i className="swatch swatch--vazio" /> Total aportado</span>
        <span><i className="swatch" /> Juros acumulados</span>
      </div>
    </div>
  );
}
