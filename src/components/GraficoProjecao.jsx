import React from "react";
import { formatarMoeda } from "../lib/formato";

const compacto = new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 });

/**
 * "Escadinha" da projeção: uma barra por ano, empilhada em aportado (base) + juros (topo).
 * Todos os anos aparecem para o eixo do tempo ficar proporcional; só os marcos ganham rótulo.
 */
export default function GraficoProjecao({ serie, marcos }) {
  const alturaArea = 220;
  const larguraBarra = 18;
  const passo = 24;
  const margemEsq = 64;
  const largura = margemEsq + serie.length * passo;
  const maxValor = Math.max(...serie.map((p) => p.patrimonio), 1) * 1.08;
  const y = (v) => alturaArea - (v / maxValor) * alturaArea + 10;

  return (
    <div className="grafico-barras-wrap">
      <p className="grafico-titulo">Evolução patrimonial ano a ano</p>
      <div className="grafico-rolagem">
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
          const marco = marcos.includes(p.ano);
          return (
            <g key={p.ano}>
              <title>
                {`Ano ${p.ano}: ${formatarMoeda(p.patrimonio)} (aportado ${formatarMoeda(p.totalAportado)}, juros ${formatarMoeda(p.juros)})`}
              </title>
              <rect x={x} y={y(base)} width={larguraBarra} height={Math.max(y(0) - y(base), 1)} fill="var(--accent)" opacity="0.35" rx="2" />
              <rect x={x} y={y(p.patrimonio)} width={larguraBarra} height={Math.max(y(base) - y(p.patrimonio), 0)} fill="var(--accent)" rx="2" />
              {marco && (
                <text x={x + larguraBarra / 2} y={alturaArea + 28} textAnchor="middle" fontSize="11" fill="var(--text-secondary)">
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
