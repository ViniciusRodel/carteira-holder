import React, { useMemo, useState } from "react";
import GraficoProjecao from "../components/GraficoProjecao";
import { projetarPatrimonio } from "../lib/calculos";
import { formatarMoeda, formatarNumero } from "../lib/formato";
import { buscarFocusIpca } from "../lib/bcb";

const MARCOS = [1, 2, 3, 5, 10, 20, 30];
const HORIZONTE = MARCOS[MARCOS.length - 1];

// shortcut: campos não são salvos no localStorage; persistir via CarteiraContext se o usuário pedir
export default function Projecao() {
  const [valorInicial, setValorInicial] = useState(10000);
  const [taxaAnual, setTaxaAnual] = useState(12);
  const [aporteMensal, setAporteMensal] = useState(0);
  const [emReais, setEmReais] = useState(false);
  const [inflacao, setInflacao] = useState(4);
  const [focus, setFocus] = useState(null);

  // Em reais de hoje: desconta a inflação da taxa (Fisher) e trata o aporte como corrigido pela inflação
  const taxaUsada = emReais ? ((1 + taxaAnual / 100) / (1 + inflacao / 100) - 1) * 100 : taxaAnual;
  const serie = useMemo(
    () => projetarPatrimonio(valorInicial, taxaUsada, aporteMensal, HORIZONTE),
    [valorInicial, taxaUsada, aporteMensal]
  );

  async function usarFocus() {
    setFocus({ carregando: true });
    try {
      const f = await buscarFocusIpca();
      setInflacao(f.mediana);
      setEmReais(true);
      setFocus(f);
    } catch (e) {
      setFocus({ erro: e.message || "Sem conexão" });
    }
  }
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
          Quanto o patrimônio pode chegar com juros compostos e aportes mensais
        </p>
      </header>

      <div className="painel rebal-config">
        <div style={{ display: "flex", gap: 20, flexWrap: "wrap" }}>
          {campo("proj-inicial", "Valor inicial (R$)", valorInicial, setValorInicial, 0, "100")}
          {campo("proj-taxa", "Rentabilidade (% a.a.)", taxaAnual, setTaxaAnual, -99, "0.1")}
          {campo("proj-aporte", "Aporte mensal (R$)", aporteMensal, setAporteMensal, 0, "50")}
          {campo("proj-inflacao", "Inflação esperada (% a.a.)", inflacao, setInflacao, 0, "0.1")}
        </div>
        <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", marginTop: 14 }}>
          <label style={{ display: "flex", gap: 8, alignItems: "center", minHeight: 44 }}>
            <input type="checkbox" checked={emReais} onChange={(e) => setEmReais(e.target.checked)} />
            Mostrar em reais de hoje (descontando a inflação)
          </label>
          <button type="button" className="botao botao-ghost" onClick={usarFocus} disabled={focus?.carregando}>
            {focus?.carregando ? "Buscando…" : "Usar expectativa do Focus"}
          </button>
          <span role="status" style={{ fontSize: 12, color: "var(--text-tertiary)" }}>
            {focus?.erro
              ? `Não buscou: ${focus.erro}`
              : focus?.mediana !== undefined
                ? `Focus de ${focus.data.split("-").reverse().join("/")}: IPCA ${formatarNumero(focus.mediana, 2)}% para ${focus.ano} (mediana)`
                : ""}
          </span>
        </div>
        <div className="rebal-resumo">
          <div>
            <span className="kpi-bloco-label">Patrimônio em {HORIZONTE} anos{emReais ? " (em reais de hoje)" : ""}</span>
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
          Aportes no fim de cada mês.{" "}
          {emReais
            ? `Em reais de hoje: taxa real ${formatarNumero(taxaUsada, 2)}% a.a. = (1 + ${formatarNumero(taxaAnual, 2)}%) ÷ (1 + ${formatarNumero(inflacao, 2)}%) − 1; o aporte mensal é corrigido pela inflação. Sem IR ou taxas.`
            : "Valores nominais, sem inflação, IR ou taxas: marque “em reais de hoje” para ver o poder de compra."}
        </p>
      </div>
    </div>
  );
}
