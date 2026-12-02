import React from "react";
import { corDaClasse } from "../lib/coresClasse";
import { formatarPercentual } from "../lib/formato";
import { useLarguraElemento } from "../lib/useLarguraElemento";

// Rótulos curtos e em até 2 linhas para caber sob cada barra
const rotulo = (classe) => classe.replace("ETFs ", "ETF ").replace("Criptomoedas", "Cripto").split(" ");

/**
 * Gráfico principal do Dashboard: peso atual de cada classe (barra na cor da classe)
 * e a meta como um traço horizontal — o mesmo marcador de meta das barras dos cards.
 * SVG puro; os rótulos ficam dentro do SVG para escalar junto em telas estreitas.
 */
export default function GraficoBarras({ dados, titulo }) {
  // até 600 de largura desenha 1:1 (celular); acima disso escala o desenho de 600, como antes
  const [refRolagem, medida] = useLarguraElemento(600);
  const largura = Math.min(medida, 600);
  const alturaArea = 220;
  const topo = 16;
  const margemEsq = 40;
  const passo = (largura - margemEsq) / dados.length;
  const larguraBarra = Math.min(40, passo * 0.45);
  // eixo em degraus redondos de 10% (0%, 10%, 20%…) acima do maior valor
  const maxDado = Math.max(...dados.flatMap((d) => [d.pctAtual, d.pctMeta]), 0.01);
  const maxValor = Math.ceil((maxDado * 1.05) / 0.1) * 0.1;
  const y = (v) => topo + alturaArea - (v / maxValor) * alturaArea;
  const guias = Array.from({ length: Math.round(maxValor / 0.1) + 1 }, (_, i) => i * 0.1);

  return (
    <div className="grafico-barras-wrap grafico-principal">
      <p className="grafico-titulo">{titulo}</p>
      <div className="grafico-rolagem" ref={refRolagem}>
        <svg
          width="100%"
          viewBox={`0 0 ${largura} ${topo + alturaArea + 44}`}
          role="img"
          aria-label={`${titulo}: ${dados.map((d) => `${d.classe} atual ${formatarPercentual(d.pctAtual, 1)}, meta ${formatarPercentual(d.pctMeta, 1)}`).join("; ")}`}
        >
          {guias.map((v) => (
            <g key={v}>
              <line x1={margemEsq} x2={largura} y1={y(v)} y2={y(v)} stroke="var(--border-subtle)" />
              <text x={margemEsq - 8} y={y(v) + 4} textAnchor="end" className="grafico-eixo">
                {formatarPercentual(v, 0)}
              </text>
            </g>
          ))}

          {dados.map((d, i) => {
            const xCentro = margemEsq + passo * i + passo / 2;
            const alturaAtual = Math.max(y(0) - y(d.pctAtual), 1);
            return (
              <g key={d.classe}>
                <title>{`${d.classe}: atual ${formatarPercentual(d.pctAtual)}, meta ${formatarPercentual(d.pctMeta)}`}</title>
                <rect
                  x={xCentro - larguraBarra / 2}
                  y={y(d.pctAtual)}
                  width={larguraBarra}
                  height={alturaAtual}
                  fill={corDaClasse(d.classe)}
                  rx="4"
                />
                {/* traço da meta: a assinatura do app (mesmo marcador da barra de progresso dos cards) */}
                <line
                  className="grafico-meta"
                  x1={xCentro - larguraBarra / 2 - 6}
                  x2={xCentro + larguraBarra / 2 + 6}
                  y1={y(d.pctMeta)}
                  y2={y(d.pctMeta)}
                />
                <text x={xCentro} y={topo + alturaArea + 20} textAnchor="middle" className="grafico-rotulo">
                  {rotulo(d.classe).map((parte, j) => (
                    <tspan key={parte} x={xCentro} dy={j === 0 ? 0 : 14}>{parte}</tspan>
                  ))}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      <div className="grafico-barras-legenda">
        <span><i className="swatch" /> Peso atual</span>
        <span><i className="legenda-meta" /> Meta</span>
      </div>
    </div>
  );
}
