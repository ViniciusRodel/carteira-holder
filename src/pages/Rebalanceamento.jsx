import React, { useState, useMemo } from "react";
import { useCarteira } from "../lib/CarteiraContext";
import { useOrdenacao, aplicarOrdenacao } from "../lib/useOrdenacao";
import ClassePill from "../components/ClassePill";
import ThOrdenavel from "../components/ThOrdenavel";
import Toggle from "../components/Toggle";
import OrdenarMobile from "../components/OrdenarMobile";
import { formatarMoeda, formatarNumero, formatarQuantidade, formatarPercentual, formatarPercentualComSinal } from "../lib/formato";
import { useToast } from "../lib/useToast";
import { casasQuantidade, precoMedioAposCompra } from "../lib/calculos";

const MODAL_VAZIO = { aberto: false, ativo: null, tipo: "comprar", qtd: "" };
const COLUNAS_MOBILE = [
  { campo: "valorAportar", label: "Valor a aportar" },
  { campo: "pctDiferenca", label: "% Dif. da meta" },
  { campo: "valorInvestido", label: "Investido" },
  { campo: "codigo", label: "Código" },
];

export default function Rebalanceamento() {
  const { classes, ativos, rebalanceamento, aporte, setAporte, excluidos, alternarExclusao, definirInclusao, total, atualizarAtivo, adicionarHistorico, parametros, atualizarParametros } = useCarteira();
  const [classeFiltro, setClasseFiltro] = useState("Todos");
  const [modal, setModal] = useState(MODAL_VAZIO);
  const { ordenacao, alternarOrdem, definirOrdem } = useOrdenacao("valorAportar", "desc");
  const { toasts, add: addToast } = useToast();

  // Plano de aporte "congelado": enquanto null, a tabela acompanha o cálculo ao
  // vivo (útil quando as cotações chegam logo após abrir o app). Assim que o
  // usuário edita o aporte ou executa uma compra pelo ícone verde, o plano é
  // fixado — as sugestões param de se recalcular a cada compra, e só voltam a
  // ser atualizadas quando ele clica em "Recalcular". `executados` guarda os
  // códigos já comprados neste ciclo (desabilita o botão para evitar compra
  // dupla) e é zerado ao recalcular.
  const [planoCongelado, setPlanoCongelado] = useState(null);
  const [executados, setExecutados] = useState(() => new Set());

  // Enquanto congelado, as colunas de SUGESTÃO (qtd. sug., vlr. compra, % meta,
  // % dif.) ficam fixas, mas a POSIÇÃO real (cotação, qtd., investido, % atual)
  // continua ao vivo — assim dá pra acompanhar o que já foi comprado sem perder
  // o plano de referência.
  const plano = useMemo(() => {
    if (!planoCongelado) return rebalanceamento;
    const vivo = new Map(rebalanceamento.map((r) => [r.codigo, r]));
    return planoCongelado.map((r) => {
      const atual = vivo.get(r.codigo);
      return atual
        ? { ...r, cotacao: atual.cotacao, quantidade: atual.quantidade, valorInvestido: atual.valorInvestido, pctAtual: atual.pctAtual }
        : r;
    });
  }, [planoCongelado, rebalanceamento]);

  const abas = ["Todos", ...classes];

  const chavePlano = (r) => `${r.codigo}|${r.qtdComprar}|${r.vlrCompra}|${r.pctMeta}|${r.valorAportar}`;
  const planoDesatualizado = useMemo(() => {
    if (!planoCongelado) return false;
    if (planoCongelado.length !== rebalanceamento.length) return true;
    const atual = new Map(rebalanceamento.map((r) => [r.codigo, chavePlano(r)]));
    return planoCongelado.some((r) => atual.get(r.codigo) !== chavePlano(r));
  }, [planoCongelado, rebalanceamento]);

  function congelarPlano() {
    setPlanoCongelado((atual) => atual ?? rebalanceamento);
  }

  function recalcularPlano() {
    setPlanoCongelado(rebalanceamento);
    setExecutados(new Set());
  }

  const filtrados = useMemo(() => {
    const base =
      classeFiltro === "Todos"
        ? plano
        : plano.filter((r) => r.classe === classeFiltro);
    return aplicarOrdenacao(base, ordenacao);
  }, [plano, classeFiltro, ordenacao]);

  const totalAportar = plano.reduce((acc, r) => acc + r.valorAportar, 0);
  // o interruptor do cabeçalho vale para as linhas visíveis (respeita a aba de classe)
  const todosIncluidos = filtrados.length > 0 && filtrados.every((r) => !excluidos.has(r.codigo));

  function comprarSugerido(r) {
    if (r.qtdComprar <= 0 || executados.has(r.codigo)) return;
    congelarPlano();
    const atual = ativos.find((a) => a.codigo === r.codigo) ?? r;
    atualizarAtivo(r.codigo, {
      quantidade: atual.quantidade + r.qtdComprar,
      precoMedio: precoMedioAposCompra(atual.quantidade, atual.precoMedio, r.qtdComprar, r.cotacao),
    });
    setAporte(Math.max(0, Math.round((aporte - r.vlrCompra) * 100) / 100));
    setExecutados((prev) => new Set(prev).add(r.codigo));
    addToast(`Comprado ${r.qtdComprar} × ${r.codigo} — ${formatarMoeda(r.vlrCompra)}`, "compra");
    adicionarHistorico({ codigo: r.codigo, classe: r.classe, tipo: "compra", quantidade: r.qtdComprar, cotacao: r.cotacao, valor: r.vlrCompra });
  }

  function handleAporte(valor) {
    congelarPlano();
    setAporte(valor);
  }

  function abrirModal(r) {
    setModal({ aberto: true, ativo: r, tipo: "comprar", qtd: "" });
  }

  function fecharModal() {
    setModal(MODAL_VAZIO);
  }

  function confirmarModal() {
    const qtd = parseFloat(modal.qtd); // cripto aceita fração (casasQuantidade)
    if (!(qtd > 0)) return;
    const { ativo, tipo } = modal;
    if (tipo === "vender" && qtd > ativo.quantidade) return;
    const atual = ativos.find((a) => a.codigo === ativo.codigo) ?? ativo;
    atualizarAtivo(
      ativo.codigo,
      tipo === "comprar"
        ? { quantidade: atual.quantidade + qtd, precoMedio: precoMedioAposCompra(atual.quantidade, atual.precoMedio, qtd, ativo.cotacao) }
        : { quantidade: atual.quantidade - qtd }
    );
    const valorTotal = qtd * ativo.cotacao;
    const valor = formatarMoeda(valorTotal);
    if (tipo === "comprar") {
      addToast(`Comprado ${qtd} × ${ativo.codigo} — ${valor}`, "compra");
      adicionarHistorico({ codigo: ativo.codigo, classe: ativo.classe, tipo: "compra", quantidade: qtd, cotacao: ativo.cotacao, valor: valorTotal });
    } else {
      addToast(`Vendido ${qtd} × ${ativo.codigo} — ${valor}`, "venda");
      adicionarHistorico({ codigo: ativo.codigo, classe: ativo.classe, tipo: "venda", quantidade: qtd, cotacao: ativo.cotacao, valor: valorTotal });
    }
    fecharModal();
  }

  const th = (campo, label, className = "", tooltip) => (
    <ThOrdenavel campo={campo} ordenacao={ordenacao} onOrdenar={alternarOrdem} className={className} tooltip={tooltip}>
      {label}
    </ThOrdenavel>
  );

  return (
    <div>
      <header className="page-header">
        <h1 className="page-title">Rebalanceamento</h1>
        <p className="page-subtitle">
          Digite o valor do aporte e veja quanto comprar de cada ativo para chegar mais perto da meta
        </p>
      </header>

      <div className="painel rebal-config">
        <div className="campo-form" style={{ minWidth: 220 }}>
          <label htmlFor="rebal-aporte">Valor do aporte (R$)</label>
          <div className="rebal-aporte-linha">
            <input
              id="rebal-aporte"
              type="number"
              step="0.01"
              inputMode="decimal"
              className="input-base input-aporte num"
              value={aporte}
              onChange={(e) => handleAporte(parseFloat(e.target.value) || 0)}
            />
            <button
              type="button"
              className={`botao botao-secundario rebal-recalcular${planoDesatualizado ? " rebal-recalcular--pendente" : ""}`}
              onClick={recalcularPlano}
              disabled={!planoDesatualizado}
              title="Recalcula as sugestões de compra com o aporte e as posições atuais"
            >
              ↻ Recalcular
            </button>
          </div>
          {planoDesatualizado && (
            <span className="rebal-aporte-aviso">Sugestões desatualizadas — clique em Recalcular</span>
          )}
        </div>
        <fieldset className="rebal-regras">
          <legend className="kpi-bloco-label">Regras opcionais</legend>
          <label className="rebal-regra">
            <input
              type="checkbox"
              checked={parametros.usarBanda}
              onChange={(e) => atualizarParametros({ usarBanda: e.target.checked })}
            />
            Priorizar classes abaixo da meta por mais de
            <input
              type="number"
              min="0"
              step="0.5"
              inputMode="decimal"
              className="input-base num rebal-regra-num"
              aria-label="Banda de tolerância em pontos percentuais"
              value={parametros.bandaPp}
              onChange={(e) => atualizarParametros({ bandaPp: Math.max(0, parseFloat(e.target.value) || 0) })}
            />
            p.p.
          </label>
          <label className="rebal-regra">
            Limite por ativo
            <input
              type="number"
              min="0"
              max="100"
              step="1"
              inputMode="decimal"
              className="input-base num rebal-regra-num"
              aria-label="Limite de peso por ativo em % da carteira (0 desliga)"
              value={parametros.limiteAtivoPct}
              onChange={(e) => atualizarParametros({ limiteAtivoPct: Math.min(100, Math.max(0, parseFloat(e.target.value) || 0)) })}
            />
            % da carteira (0 = sem limite)
          </label>
        </fieldset>
        <div className="rebal-resumo">
          <div>
            <span className="kpi-bloco-label">Total investido</span>
            <div className="num rebal-resumo-valor">{formatarMoeda(total)}</div>
          </div>
          <div>
            <span className="kpi-bloco-label">Total a aportar (soma)</span>
            <div className="num rebal-resumo-valor" style={{ color: "var(--accent)" }}>
              {formatarMoeda(totalAportar)}
            </div>
          </div>
        </div>
      </div>

      <div className="abas-linha">
        {abas.map((c) => (
          <button
            key={c}
            className={`aba-botao${classeFiltro === c ? " aba-botao--ativa" : ""}`}
            onClick={() => setClasseFiltro(c)}
          >
            {c}
          </button>
        ))}
      </div>

      <div className="painel">
        <OrdenarMobile colunas={COLUNAS_MOBILE} ordenacao={ordenacao} onDefinir={definirOrdem} />
        <div className="tabela-wrap tabela-wrap--rebal">
          <table className="tabela tabela--rebal tabela--cards">
            <thead>
              <tr>
                {th("codigo", "Código")}
                {th("classe", "Classe")}
                {th("cotacao", "Cotação", "alinhar-direita col-sec")}
                {th("quantidade", "Qtd.", "alinhar-direita col-sec")}
                {th("valorInvestido", "Investido", "alinhar-direita")}
                {th("pctAtual", "% Atual", "alinhar-direita col-media", "Percentual atual do ativo na carteira total")}
                {th("pctMeta", "% Meta", "alinhar-direita col-media", "Percentual alvo do ativo na carteira total (nota × meta da classe)")}
                {th("pctDiferenca", "% Dif.", "alinhar-direita", "Diferença entre % atual e % meta. Negativo = abaixo da meta (precisa comprar)")}
                <th className="alinhar-centro">
                  <div className="th-incluir">
                    Incluir?
                    <Toggle
                      ligado={todosIncluidos}
                      onChange={(incluir) => definirInclusao(filtrados.map((r) => r.codigo), incluir)}
                      ariaLabel={`Incluir todos os ativos de ${classeFiltro} no cálculo`}
                    />
                  </div>
                </th>
                {th("qtdComprar", "Qtd. sug.", "alinhar-direita", "Quantidade sugerida com base na proporção do déficit de cada ativo no aporte")}
                {th("vlrCompra", "Vlr. compra", "alinhar-direita", "Valor total da compra sugerida (qtd sugerida × cotação)")}
                <th className="alinhar-centro col-sticky-right">OP</th>
              </tr>
            </thead>
            <tbody>
              {filtrados.map((r) => {
                const incluido = !excluidos.has(r.codigo);
                return (
                  <tr key={r.codigo} data-codigo={r.codigo} style={{ opacity: incluido ? 1 : 0.45 }}>
                    <td className="codigo-ativo">{r.codigo}</td>
                    <td className="cel-classe"><ClassePill classe={r.classe} /></td>
                    <td className="alinhar-direita num col-sec">{formatarNumero(r.cotacao, 2)}</td>
                    <td className="alinhar-direita num col-sec">{formatarQuantidade(r.quantidade)}</td>
                    <td className="alinhar-direita num" data-label="Investido">{formatarMoeda(r.valorInvestido)}</td>
                    <td className="alinhar-direita num col-sec col-media">{formatarPercentual(r.pctAtual)}</td>
                    <td className="alinhar-direita num col-sec col-media">{formatarPercentual(r.pctMeta)}</td>
                    <td className={`alinhar-direita num ${r.pctDiferenca < 0 ? "negativo" : "positivo"}`} data-label="% Dif. da meta">
                      {formatarPercentualComSinal(r.pctDiferenca)}
                    </td>
                    <td className="alinhar-centro" data-label="Incluir">
                      <Toggle
                        ligado={incluido}
                        onChange={() => alternarExclusao(r.codigo)}
                        ariaLabel={`Incluir ${r.codigo} no cálculo`}
                      />
                    </td>
                    <td className="alinhar-direita num" data-label="Qtd. sugerida">
                      {r.qtdComprar > 0
                        ? formatarQuantidade(r.qtdComprar)
                        : r.valorAportar > 0
                        ? <span style={{ color: "var(--text-tertiary)", fontSize: 11 }}>{"< 1 und."}</span>
                        : "—"}
                    </td>
                    <td className="alinhar-direita num" data-label="Valor da compra">
                      {r.vlrCompra > 0 ? (
                        <strong style={{ color: "var(--accent)" }}>{formatarMoeda(r.vlrCompra)}</strong>
                      ) : r.valorAportar > 0 ? (
                        <span style={{ color: "var(--text-tertiary)", fontSize: 11 }} title={`Alocado: ${formatarMoeda(r.valorAportar)} — insuficiente para 1 unidade`}>
                          {formatarMoeda(r.valorAportar)}
                        </span>
                      ) : "—"}
                    </td>
                    <td className="alinhar-centro col-sticky-right cel-acoes">
                      <div className="rebal-op-botoes">
                        <button
                          className="rebal-op-btn rebal-op-btn--manual"
                          title="Lançar operação manualmente"
                          aria-label={`Lançar compra ou venda de ${r.codigo}`}
                          onClick={() => abrirModal(r)}
                        >
                          <IconeOperacao />
                        </button>
                        <button
                          className={`rebal-op-btn rebal-op-btn--comprar${r.qtdComprar <= 0 || executados.has(r.codigo) ? " rebal-op-btn--desabilitado" : ""}`}
                          title={
                            executados.has(r.codigo)
                              ? "Já comprado neste plano — clique em Recalcular para nova sugestão"
                              : r.qtdComprar > 0
                              ? `Comprar ${r.qtdComprar} und. — ${formatarMoeda(r.vlrCompra)}`
                              : "Aporte insuficiente para 1 unidade"
                          }
                          aria-label={r.qtdComprar > 0 ? `Comprar ${formatarQuantidade(r.qtdComprar)} de ${r.codigo}` : `Aporte insuficiente para comprar ${r.codigo}`}
                          onClick={() => comprarSugerido(r)}
                          disabled={r.qtdComprar <= 0 || executados.has(r.codigo)}
                        >
                          <IconeComprar />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={2}>TOTAL ({classeFiltro})</td>
                <td className="col-sec" />
                <td className="col-sec" />
                <td className="alinhar-direita num">
                  {formatarMoeda(filtrados.reduce((a, r) => a + r.valorInvestido, 0))}
                </td>
                <td className="col-media" />
                <td className="col-media" />
                <td colSpan={2} />
                <td className="alinhar-direita num" />
                <td className="alinhar-direita num">
                  {formatarMoeda(filtrados.reduce((a, r) => a + r.vlrCompra, 0))}
                </td>
                <td className="col-sticky-right" />
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {toasts.length > 0 && (
        <div className="toast-container">
          {toasts.map((t) => (
            <div key={t.id} className={`toast toast--${t.tipo}`}>
              {t.tipo === "compra" ? "✓" : "↓"} {t.msg}
            </div>
          ))}
        </div>
      )}

      {modal.aberto && modal.ativo && (
        <ModalOperacao
          ativo={modal.ativo}
          tipo={modal.tipo}
          qtd={modal.qtd}
          onTipo={(t) => setModal((m) => ({ ...m, tipo: t }))}
          onQtd={(v) => setModal((m) => ({ ...m, qtd: v }))}
          onConfirmar={confirmarModal}
          onFechar={fecharModal}
        />
      )}
    </div>
  );
}

function ModalOperacao({ ativo, tipo, qtd, onTipo, onQtd, onConfirmar, onFechar }) {
  const isVenda = tipo === "vender";
  const fracionado = casasQuantidade(ativo.classe) > 0;
  const qtdNum = parseFloat(qtd);

  function handleKeyDown(e) {
    if (e.key === "Enter") onConfirmar();
    if (e.key === "Escape") onFechar();
  }

  return (
    <div className="modal-overlay" onClick={onFechar}>
      <div className="modal-caixa" onClick={(e) => e.stopPropagation()} onKeyDown={handleKeyDown}>
        <div className="modal-header">
          <span className="modal-titulo">{isVenda ? "Vender" : "Comprar"}: {ativo.codigo}</span>
          <button className="modal-fechar" onClick={onFechar} aria-label="Fechar">×</button>
        </div>

        <div className="modal-corpo">
          <div className="modal-tipo-linha">
            <button
              className={`modal-tipo-btn${!isVenda ? " modal-tipo-btn--ativo" : ""}`}
              onClick={() => onTipo("comprar")}
            >
              (+) Comprar
            </button>
            <button
              className={`modal-tipo-btn modal-tipo-btn--venda${isVenda ? " modal-tipo-btn--ativo-venda" : ""}`}
              onClick={() => onTipo("vender")}
            >
              (−) Vender
            </button>
          </div>

          <div className="campo-form" style={{ marginTop: 20 }}>
            <label htmlFor="modal-qtd">Quantidade</label>
            <input
              id="modal-qtd"
              type="number"
              min={fracionado ? "0" : "1"}
              step={fracionado ? "any" : "1"}
              inputMode={fracionado ? "decimal" : "numeric"}
              className="input-base num"
              value={qtd}
              onChange={(e) => {
                const v = e.target.value;
                // cripto: aceita "0" no meio da digitação de "0,001"; o botão só libera com valor > 0
                const valido = fracionado ? +v >= 0 : Number.isInteger(+v) && +v > 0;
                if (v === "" || valido) onQtd(v);
              }}
              placeholder="0"
              autoFocus
            />
            {isVenda && qtdNum > ativo.quantidade && (
              <span style={{ fontSize: 11, color: "#e05555", marginTop: 4, display: "block" }}>
                Você possui apenas {formatarQuantidade(ativo.quantidade)} unidade(s)
              </span>
            )}
          </div>

          {ativo.cotacao > 0 && qtdNum > 0 && (
            <div className="modal-preview">
              {isVenda ? "Venda" : "Compra"} estimada:{" "}
              <strong>{formatarMoeda(qtdNum * ativo.cotacao)}</strong>
            </div>
          )}
        </div>

        <div className="modal-rodape">
          <button className="botao botao-secundario" onClick={onFechar}>Cancelar</button>
          <button
            className={`botao ${isVenda ? "botao-perigo-solid" : "botao-primario"}`}
            onClick={onConfirmar}
            disabled={!(qtdNum > 0) || (isVenda && qtdNum > ativo.quantidade)}
          >
            {isVenda ? "Vender" : "Comprar"}
          </button>
        </div>
      </div>
    </div>
  );
}

function IconeOperacao() {
  return (
    <svg width="15" height="15" viewBox="0 0 15 15" fill="none">
      <path d="M3 5h7M3 5L5 3M3 5l2 2" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M12 10H5M12 10l-2-2M12 10l-2 2" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function IconeComprar() {
  return (
    <svg width="15" height="15" viewBox="0 0 15 15" fill="none">
      <path d="M2 11.5L5.5 8l2.5 2.5L13 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M10 4h3v3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
