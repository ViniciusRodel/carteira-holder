import React, { useMemo, useState } from "react";
import GraficoProjecao from "../components/GraficoProjecao";
import { projetarPatrimonio } from "../lib/calculos";
import { formatarMoeda, formatarNumero } from "../lib/formato";

const MARCOS = [1, 2, 3, 5, 10, 20, 30];
const HORIZONTE = MARCOS[MARCOS.length - 1];

// shortcut: campos não são salvos no localStorage; persistir via CarteiraContext se o usuário pedir
export default function Projecao() {
  const [valorInicial, setValorInicial] = useState(10000);
  const [taxaAnual, setTaxaAnual] = useState(12);
  const [aporteMensal, setAporteMensal] = useState(0);

  const serie = useMemo(
    () => projetarPatrimonio(valorInicial, taxaAnual, aporteMensal, HORIZONTE),
    [valorInicial, taxaAnual, aporteMensal]
  );
  const marcos = serie.filter((p) => MARCOS.includes(p.ano));
  const final = serie[serie.length - 1];

  const campo = (id, label, valor, setValor, min, step) => (
    <div className="campo-form" style={{ minWidth: 200 }}>
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="number"
        inputMode="decimal"
        step={step}
        min={min}
        className="input-base input-aporte num"
        value={valor}
        onChange={(e) => setValor(Math.max(parseFloat(e.target.value) || 0, min))}
      />
    </div>
  );

  return (
    <div>
      <header className="page-header">
        <h1 className="page-title">Projeção patrimonial</h1>
        <p className="page-subtitle">
          Simule a evolução do patrimônio com juros compostos e aportes mensais.
        </p>
      </header>

      <div className="painel rebal-config">
        <div style={{ display: "flex", gap: 20, flexWrap: "wrap" }}>
          {campo("proj-inicial", "Valor inicial (R$)", valorInicial, setValorInicial, 0, "100")}
          {campo("proj-taxa", "Rentabilidade (% a.a.)", taxaAnual, setTaxaAnual, -99, "0.1")}
          {campo("proj-aporte", "Aporte mensal (R$)", aporteMensal, setAporteMensal, 0, "50")}
        </div>
        <div className="rebal-resumo">
          <div>
            <span className="kpi-bloco-label">Patrimônio em {HORIZONTE} anos</span>
            <div className="num rebal-resumo-valor" style={{ color: "var(--accent)" }}>
              {formatarMoeda(final.patrimonio)}
            </div>
          </div>
          <div>
            <span className="kpi-bloco-label">Juros acumulados</span>
            <div className="num rebal-resumo-valor">{formatarMoeda(final.juros)}</div>
          </div>
        </div>
      </div>

      <div style={{ marginBottom: 18 }}>
        <GraficoProjecao serie={serie} marcos={MARCOS} />
      </div>

      <div className="painel">
        <div className="painel-header">
          <h2 className="painel-titulo">Marcos da projeção</h2>
        </div>
        <div className="tabela-wrap">
          <table className="tabela tabela--cards">
            <thead>
              <tr>
                <th>Prazo</th>
                <th className="alinhar-direita">Total aportado</th>
                <th className="alinhar-direita">Juros acumulados</th>
                <th className="alinhar-direita">Patrimônio</th>
              </tr>
            </thead>
            <tbody>
              {marcos.map((p) => (
                <tr key={p.ano}>
                  <td className="cel-larga" style={{ fontWeight: 600 }}>{p.ano} {p.ano === 1 ? "ano" : "anos"}</td>
                  <td className="alinhar-direita num" data-label="Total aportado">{formatarMoeda(p.totalAportado)}</td>
                  <td className={`alinhar-direita num ${p.juros < 0 ? "negativo" : "positivo"}`} data-label="Juros acumulados">
                    {formatarMoeda(p.juros)}
                  </td>
                  <td className="alinhar-direita num cel-larga" style={{ fontWeight: 600 }} data-label="Patrimônio">{formatarMoeda(p.patrimonio)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p style={{ fontSize: 12, color: "var(--text-tertiary)", padding: "12px 22px", margin: 0 }}>
          Taxa anual efetiva ({formatarNumero(taxaAnual, 2)}% a.a. ≈ {formatarNumero((Math.pow(1 + taxaAnual / 100, 1 / 12) - 1) * 100, 4)}% a.m.).
          Aportes no fim de cada mês. Valores nominais, sem inflação, IR ou taxas.
        </p>
      </div>
    </div>
  );
}
