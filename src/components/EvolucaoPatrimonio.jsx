import React, { useState } from "react";
import { useLarguraElemento } from "../lib/useLarguraElemento";
import { resumoEvolucao } from "../lib/snapshots";
import { buscarSerieBcb, SERIE_CDI } from "../lib/bcb";
import { fatorCdi } from "../lib/rendaFixa";
import { formatarMoeda, formatarPercentual, formatarPercentualComSinal } from "../lib/formato";

const dataBr = (iso) => iso.split("-").reverse().join("/");
const diasAntes = (iso, dias) => new Date(new Date(`${iso}T12:00:00Z`).getTime() - dias * 86400000).toISOString().slice(0, 10);
const ALTURA = 180;
const MARGEM_ESQ = 8;
const MARGEM_BASE = 22;

/**
 * Evolução do patrimônio pelas fotos diárias: linha do patrimônio e linha do que foi aportado.
 * A distância entre as duas é a valorização. Eixo começa em zero para não exagerar a variação.
 */
export default function EvolucaoPatrimonio({ snapshots, cdiCache = [] }) {
  const resumo = resumoEvolucao(snapshots);
  const [cdi, setCdi] = useState(null);

  async function compararComCdi() {
    setCdi({ carregando: true });
    try {
      // cache só serve se cobrir o período inteiro (começo e até poucos dias antes da última foto)
      const cobre = cdiCache[0]?.data <= resumo.desde && cdiCache.at(-1)?.data >= diasAntes(resumo.ate, 5);
      const serie = cobre ? cdiCache : await buscarSerieBcb(SERIE_CDI, resumo.desde);
      setCdi({ acumulado: fatorCdi(serie, resumo.desde, 100) - 1 });
    } catch (e) {
      setCdi({ erro: e.message || "Sem conexão" });
    }
  }

  return (
    <section className="grafico-barras-wrap evolucao" aria-labelledby="evolucao-titulo">
      <p className="grafico-titulo" id="evolucao-titulo">Evolução do patrimônio</p>
      {!resumo ? (
        <p className="relatorio-nota evolucao-vazio">
          Uma foto do patrimônio é guardada por dia quando você abre o Dashboard. A evolução aparece a partir da segunda foto.
        </p>
      ) : (
        <>
          <div className="evolucao-numeros">
            <Numero
              rotulo="Patrimônio hoje"
              valor={formatarMoeda(resumo.patrimonio)}
              detalhe={`${formatarMoeda(resumo.patrimonioInicial)} em ${dataBr(resumo.desde)}`}
            />
            <Numero rotulo="Aportes líquidos no período" valor={formatarMoeda(resumo.aportesNoPeriodo)} />
            <Numero
              rotulo="Valorização"
              valor={formatarMoeda(resumo.valorizacao)}
              detalhe={`${formatarPercentualComSinal(resumo.valorizacaoPct, 1)} sobre o capital`}
            />
            <div>
              <div className="kpi-bloco-label">CDI no período</div>
              {cdi?.acumulado !== undefined ? (
                <div className="num evolucao-valor">{formatarPercentual(cdi.acumulado)}</div>
              ) : (
                <div className="relatorio-acoes">
                  <button type="button" className="botao botao-ghost" onClick={compararComCdi} disabled={cdi?.carregando}>
                    {cdi?.carregando ? "Buscando…" : "Comparar com o CDI"}
                  </button>
                </div>
              )}
              {cdi?.erro && <div className="relatorio-kpi-detalhe" role="status">Não buscou: {cdi.erro}</div>}
            </div>
          </div>
          <Grafico snapshots={snapshots} />
          <p className="relatorio-nota evolucao-nota">
            Valorização = patrimônio − (patrimônio da primeira foto + compras − vendas registradas). Quantidades
            editadas direto na Posição Atual contam como valorização. O % é simples, sem ponderar o tempo de cada
            aporte; o CDI é só referência.
          </p>
        </>
      )}
    </section>
  );
}

function Numero({ rotulo, valor, detalhe }) {
  return (
    <div>
      <div className="kpi-bloco-label">{rotulo}</div>
      <div className="num evolucao-valor">{valor}</div>
      {detalhe && <div className="relatorio-kpi-detalhe">{detalhe}</div>}
    </div>
  );
}

function Grafico({ snapshots }) {
  const [ref, largura] = useLarguraElemento(600);
  const t = (s) => new Date(`${s.data}T12:00:00Z`).getTime();
  const t0 = t(snapshots[0]);
  const dt = Math.max(t(snapshots.at(-1)) - t0, 1);
  const maximo = Math.max(...snapshots.flatMap((s) => [s.total, s.aportes]), 1) * 1.05;
  const x = (s) => MARGEM_ESQ + ((t(s) - t0) / dt) * (largura - MARGEM_ESQ * 2);
  const y = (v) => ALTURA - (v / maximo) * ALTURA;
  const linha = (campo) => snapshots.map((s, i) => `${i ? "L" : "M"}${x(s).toFixed(1)},${y(s[campo]).toFixed(1)}`).join(" ");
  const ultimo = snapshots.at(-1);

  return (
    <div className="grafico-rolagem" ref={ref}>
      <svg
        width="100%"
        viewBox={`0 0 ${largura} ${ALTURA + MARGEM_BASE}`}
        role="img"
        aria-label={`Patrimônio de ${formatarMoeda(snapshots[0].total)} em ${dataBr(snapshots[0].data)} para ${formatarMoeda(ultimo.total)} em ${dataBr(ultimo.data)}; aportado ${formatarMoeda(ultimo.aportes)}`}
      >
        <line x1={0} x2={largura} y1={ALTURA} y2={ALTURA} stroke="var(--border-subtle)" />
        <path d={linha("aportes")} fill="none" stroke="var(--text-tertiary)" strokeWidth="1.5" strokeDasharray="4 4" />
        <path d={linha("total")} fill="none" stroke="var(--accent)" strokeWidth="2" />
        <text x={MARGEM_ESQ} y={ALTURA + 16} className="grafico-eixo">{dataBr(snapshots[0].data)}</text>
        <text x={largura - MARGEM_ESQ} y={ALTURA + 16} textAnchor="end" className="grafico-eixo">{dataBr(ultimo.data)}</text>
      </svg>
      <div className="grafico-barras-legenda">
        <span><i className="evolucao-legenda evolucao-legenda--total" /> Patrimônio</span>
        <span><i className="evolucao-legenda evolucao-legenda--aportes" /> Aportado</span>
      </div>
    </div>
  );
}
