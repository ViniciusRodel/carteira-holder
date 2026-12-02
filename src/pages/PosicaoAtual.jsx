import React, { useMemo } from "react";
import { useCarteira } from "../lib/CarteiraContext";
import { useOrdenacao, aplicarOrdenacao } from "../lib/useOrdenacao";
import ClassePill from "../components/ClassePill";
import ThOrdenavel from "../components/ThOrdenavel";
import OrdenarMobile from "../components/OrdenarMobile";
import { formatarMoeda, formatarNumero, formatarPercentual, formatarPercentualComSinal } from "../lib/formato";
import { resultadoAtivo } from "../lib/calculos";

const COLUNAS_MOBILE = [
  { campo: "valorInvestido", label: "Valor investido" },
  { campo: "pctAtualCarteira", label: "% da carteira" },
  { campo: "resultadoPct", label: "Resultado (%)" },
  { campo: "quantidade", label: "Quantidade" },
  { campo: "codigo", label: "Código" },
];

export default function PosicaoAtual() {
  const { posicaoAtual, total, atualizarAtivo } = useCarteira();
  const { ordenacao, alternarOrdem, definirOrdem } = useOrdenacao(null, "desc");

  const ordenados = useMemo(
    () => aplicarOrdenacao(posicaoAtual.map((a) => ({ ...a, ...resultadoAtivo(a) })), ordenacao),
    [posicaoAtual, ordenacao]
  );

  const th = (campo, label, className = "") => (
    <ThOrdenavel campo={campo} ordenacao={ordenacao} onOrdenar={alternarOrdem} className={className}>
      {label}
    </ThOrdenavel>
  );

  return (
    <div>
      <header className="page-header">
        <h1 className="page-title">Posição Atual</h1>
        <p className="page-subtitle">
          Quantas unidades você tem de cada ativo e quanto pagou em média. O preço vem da tela Cotações;
          o preço médio é recalculado a cada compra registrada no Rebalanceamento
        </p>
      </header>

      <div className="painel">
        <OrdenarMobile colunas={COLUNAS_MOBILE} ordenacao={ordenacao} onDefinir={definirOrdem} />
        <div className="tabela-wrap">
          <table className="tabela tabela--cards">
            <thead>
              <tr>
                {th("codigo", "Código")}
                {th("classe", "Classe")}
                {th("quantidade", "Quantidade", "alinhar-direita")}
                {th("cotacao", "Cotação (R$)", "alinhar-direita")}
                {th("valorInvestido", "Valor investido (R$)", "alinhar-direita")}
                {th("pctAtualClasse", "% da classe", "alinhar-direita")}
                {th("pctAtualCarteira", "% da carteira", "alinhar-direita")}
                {th("precoMedio", "Preço médio (R$)", "alinhar-direita")}
                {th("resultadoPct", "Resultado", "alinhar-direita")}
              </tr>
            </thead>
            <tbody>
              {ordenados.map((a) => (
                <tr key={a.codigo}>
                  <td className="codigo-ativo">{a.codigo}</td>
                  <td className="cel-classe">
                    <ClassePill classe={a.classe} />
                  </td>
                  <td className="alinhar-direita" data-label="Quantidade">
                    <input
                      type="number"
                      step="any"
                      inputMode="decimal"
                      aria-label={`Quantidade de ${a.codigo}`}
                      className="input-tabela num"
                      value={a.quantidade}
                      onChange={(e) =>
                        atualizarAtivo(a.codigo, { quantidade: parseFloat(e.target.value) || 0 })
                      }
                    />
                  </td>
                  <td className="alinhar-direita num" data-label="Cotação (R$)">{formatarNumero(a.cotacao, 2)}</td>
                  <td className="alinhar-direita num" data-label="Valor investido">{formatarMoeda(a.valorInvestido)}</td>
                  <td className="alinhar-direita num col-sec">{formatarPercentual(a.pctAtualClasse)}</td>
                  <td className="alinhar-direita num" data-label="% da carteira">{formatarPercentual(a.pctAtualCarteira)}</td>
                  <td className="alinhar-direita" data-label="Preço médio (R$)">
                    <input
                      type="number"
                      step="any"
                      min="0"
                      inputMode="decimal"
                      aria-label={`Preço médio de ${a.codigo}`}
                      className="input-tabela num"
                      placeholder="—"
                      value={a.precoMedio ?? ""}
                      onChange={(e) => {
                        const v = parseFloat(e.target.value);
                        // guarda qualquer número (digitar "0,5" passa por "0"); resultadoAtivo ignora PM ≤ 0
                        atualizarAtivo(a.codigo, { precoMedio: Number.isFinite(v) ? v : null });
                      }}
                    />
                  </td>
                  <td
                    className={`alinhar-direita num ${a.resultado < 0 ? "negativo" : a.resultado > 0 ? "positivo" : ""}`}
                    data-label="Resultado"
                  >
                    {a.custo === undefined ? "—" : `${formatarMoeda(a.resultado)} (${formatarPercentualComSinal(a.resultadoPct, 1)})`}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={4}>TOTAL INVESTIDO</td>
                <td className="alinhar-direita num">{formatarMoeda(total)}</td>
                <td colSpan={4} />
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
}
