import React from "react";
import { corDaClasse } from "../lib/coresClasse";

// Rótulos curtos e em até 2 linhas para caber sob cada par de barras
const rotulo = (classe) => classe.replace("ETFs ", "ETF ").replace("Criptomoedas", "Cripto").split(" ");

/**
 * Gráfico de barras "Atual vs. Meta" por classe, em SVG puro.
 * Os rótulos ficam dentro do SVG para escalar junto com ele em telas estreitas.
 */
export default function GraficoBarras({ dados, titulo }) {
  const maxValor = Math.max(...dados.flatMap((d) => [d.pctAtual, d.pctMeta]), 0.01) * 1.15;
  const alturaArea = 160;
  const larguraGrupo = 56;
  const larguraBarra = 16;
  const gapBarra = 6;
  const largura = dados.length * larguraGrupo + 20;
  const altura = alturaArea + 48;

  return (
    <div className="grafico-barras-wrap">
      <p className="grafico-titulo">{titulo}</p>
      <div className="grafico-rolagem" style={{ "--grafico-min-w": "340px" }}>
        <svg
          width="100%"
          viewBox={`0 0 ${largura} ${altura}`}
          style={{ maxWidth: largura * 1.6, display: "block", margin: "0 auto" }}
          role="img"
          aria-label={`${titulo}: ${dados.map((d) => `${d.classe} atual ${(d.pctAtual * 100).toFixed(1)}%, meta ${(d.pctMeta * 100).toFixed(1)}%`).join("; ")}`}
        >
          {/* linhas-guia horizontais */}
          {[0, 0.25, 0.5, 0.75, 1].map((f) => (
            <line
              key={f}
              x1={0}
              x2={largura}
              y1={alturaArea - f * alturaArea + 10}
              y2={alturaArea - f * alturaArea + 10}
              stroke="var(--border-subtle)"
              strokeWidth="1"
            />
          ))}

          {dados.map((d, i) => {
            const cor = corDaClasse(d.classe);
            const xGrupo = i * larguraGrupo + 14;
            const alturaAtual = (d.pctAtual / maxValor) * alturaArea;
            const alturaMeta = (d.pctMeta / maxValor) * alturaArea;
            const xCentro = xGrupo + larguraBarra + gapBarra / 2;

            return (
              <g key={d.classe}>
                <rect x={xGrupo} y={alturaArea - alturaAtual + 10} width={larguraBarra} height={Math.max(alturaAtual, 1)} fill={cor} rx="2" />
                <rect
                  x={xGrupo + larguraBarra + gapBarra}
                  y={alturaArea - alturaMeta + 10}
                  width={larguraBarra}
                  height={Math.max(alturaMeta, 1)}
                  fill={cor}
                  opacity="0.35"
                  rx="2"
                />
                <text x={xCentro} y={alturaArea + 26} textAnchor="middle" fontSize="10.5" fill="var(--text-secondary)">
                  {rotulo(d.classe).map((parte, j) => (
                    <tspan key={parte} x={xCentro} dy={j === 0 ? 0 : 12}>{parte}</tspan>
                  ))}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      <div className="grafico-barras-legenda">
        <span><i className="swatch swatch--cheio" /> Atual</span>
        <span><i className="swatch swatch--vazio" /> Meta</span>
      </div>
    </div>
  );
}
