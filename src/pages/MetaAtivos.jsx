import React, { useState, useMemo } from "react";
import { useCarteira } from "../lib/CarteiraContext";
import { useOrdenacao, aplicarOrdenacao } from "../lib/useOrdenacao";
import ClassePill from "../components/ClassePill";
import ThOrdenavel from "../components/ThOrdenavel";
import CampoEdicaoInline from "../components/CampoEdicaoInline";
import OrdenarMobile from "../components/OrdenarMobile";
import { formatarMoeda, formatarPercentual } from "../lib/formato";
import { useToast } from "../lib/useToast";

const COLUNAS_MOBILE = [
  { campo: "pctCarteira", label: "% da carteira" },
  { campo: "nota", label: "Nota" },
  { campo: "precoTeto", label: "Preço teto" },
  { campo: "codigo", label: "Código" },
];

export default function MetaAtivos() {
  const { classes, metaAtivos, atualizarAtivo, removerAtivo, adicionarAtivo } = useCarteira();
  const [classeAtiva, setClasseAtiva] = useState("Todos");
  const [novo, setNovo] = useState({ codigo: "", nota: "", precoTeto: "", classe: classes[0] });
  const [erroNovo, setErroNovo] = useState("");
  const [removendo, setRemovendo] = useState(null); // confirmação dupla da remoção
  const { ordenacao, alternarOrdem, definirOrdem } = useOrdenacao(null, "desc");
  const { toasts, add: addToast } = useToast();

  const abas = ["Todos", ...classes];

  const filtrados = useMemo(() => {
    const base = classeAtiva === "Todos" ? metaAtivos : metaAtivos.filter((a) => a.classe === classeAtiva);
    return aplicarOrdenacao(base, ordenacao);
  }, [metaAtivos, classeAtiva, ordenacao]);

  const th = (campo, label, className = "", tooltip) => (
    <ThOrdenavel campo={campo} ordenacao={ordenacao} onOrdenar={alternarOrdem} className={className} tooltip={tooltip}>
      {label}
    </ThOrdenavel>
  );

  function aplicarComoCotacao(ativo) {
    if (ativo.precoTeto === ativo.cotacao) return;
    const anterior = ativo.cotacao;
    atualizarAtivo(ativo.codigo, { cotacao: ativo.precoTeto });
    addToast(
      `${ativo.codigo}: cotação ${formatarMoeda(anterior)} → ${formatarMoeda(ativo.precoTeto)}`,
      "compra"
    );
  }

  const totalCarteira = filtrados.reduce((acc, a) => acc + a.pctCarteira, 0);

  function handleAdicionar(e) {
    e.preventDefault();
    const codigo = novo.codigo.trim().toUpperCase();
    if (!codigo) return;
    if (metaAtivos.some((a) => a.codigo === codigo)) {
      setErroNovo(`${codigo} já está na carteira.`);
      return;
    }
    setErroNovo("");
    adicionarAtivo({
      codigo,
      classe: novo.classe,
      nota: parseFloat(novo.nota) || 0,
      precoTeto: parseFloat(novo.precoTeto) || 0,
      cotacao: parseFloat(novo.precoTeto) || 0,
      quantidade: 0,
    });
    setNovo({ codigo: "", nota: "", precoTeto: "", classe: novo.classe });
  }

  return (
    <div>
      <header className="page-header">
        <h1 className="page-title">Carteira Meta — Ativos</h1>
        <p className="page-subtitle">
          Cadastre cada ativo com sua Nota (peso dentro da classe) e Preço Teto. % Classe e % Carteira são calculados
          automaticamente. <strong>Preço teto é só referência</strong> — não entra em nenhum cálculo da carteira. A
          cotação usada no Dashboard, Posição Atual e Rebalanceamento só muda na aba <strong>Cotações</strong> (ou
          clicando na seta ao lado do preço teto abaixo para aplicar esse valor como cotação atual).
        </p>
      </header>

      <div className="abas-linha">
        {abas.map((c) => (
          <button
            key={c}
            className={`aba-botao${classeAtiva === c ? " aba-botao--ativa" : ""}`}
            onClick={() => setClasseAtiva(c)}
          >
            {c}
          </button>
        ))}
      </div>

      <form className="painel form-novo-ativo" onSubmit={handleAdicionar}>
        <div className="campo-form">
          <label htmlFor="novo-codigo">Código</label>
          <input
            id="novo-codigo"
            className="input-base"
            value={novo.codigo}
            onChange={(e) => setNovo({ ...novo, codigo: e.target.value })}
            placeholder="Ex: WEGE3"
          />
        </div>
        <div className="campo-form">
          <label htmlFor="novo-classe">Classe</label>
          <select
            id="novo-classe"
            className="input-base"
            value={novo.classe}
            onChange={(e) => setNovo({ ...novo, classe: e.target.value })}
          >
            {classes.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
        <div className="campo-form">
          <label htmlFor="novo-nota">Nota</label>
          <input
            id="novo-nota"
            className="input-base"
            type="number"
            inputMode="decimal"
            value={novo.nota}
            onChange={(e) => setNovo({ ...novo, nota: e.target.value })}
            placeholder="0"
          />
        </div>
        <div className="campo-form">
          <label htmlFor="novo-teto">Preço teto (R$)</label>
          <input
            id="novo-teto"
            className="input-base"
            type="number"
            inputMode="decimal"
            step="0.01"
            value={novo.precoTeto}
            onChange={(e) => setNovo({ ...novo, precoTeto: e.target.value })}
            placeholder="0,00"
          />
        </div>
        <button type="submit" className="botao botao-primario">
          Adicionar
        </button>
        {erroNovo && (
          <span role="alert" className="negativo" style={{ fontSize: 13, alignSelf: "center" }}>
            {erroNovo}
          </span>
        )}
      </form>

      <div className="painel">
        <OrdenarMobile colunas={COLUNAS_MOBILE} ordenacao={ordenacao} onDefinir={definirOrdem} />
        <div className="tabela-wrap">
          <table className="tabela tabela--cards">
            <thead>
              <tr>
                {th("codigo", "Código")}
                {th("classe", "Classe")}
                {th("nota", "Nota", "alinhar-direita")}
                {th(
                  "precoTeto",
                  "Preço teto (R$)",
                  "alinhar-direita",
                  "Somente referência — não afeta Dashboard, Posição Atual ou Rebalanceamento. Use a seta para aplicar como cotação atual."
                )}
                {th("pctClasse", "% da classe", "alinhar-direita")}
                {th("pctMetaClasse", "% meta classe", "alinhar-direita")}
                {th("pctCarteira", "% da carteira", "alinhar-direita")}
                <th className="alinhar-centro">Ações</th>
              </tr>
            </thead>
            <tbody>
              {filtrados.map((a) => (
                <tr key={a.codigo}>
                  <td className="codigo-ativo">{a.codigo}</td>
                  <td className="cel-classe">
                    <ClassePill classe={a.classe} />
                  </td>
                  <td className="alinhar-direita" data-label="Nota">
                    <CampoEdicaoInline
                      valor={a.nota}
                      formato="numero"
                      min={0}
                      step={1}
                      ariaLabel={`Nota de ${a.codigo}`}
                      onCommit={(novoValor) => atualizarAtivo(a.codigo, { nota: novoValor })}
                    />
                  </td>
                  <td className="alinhar-direita" data-label="Preço teto (R$)">
                    <span className="meta-ativos-preco-teto">
                      <span className="num">{formatarMoeda(a.precoTeto)}</span>
                      <button
                        type="button"
                        className="botao botao-icone meta-ativos-aplicar-cotacao"
                        onClick={() => aplicarComoCotacao(a)}
                        disabled={a.precoTeto === a.cotacao}
                        title={
                          a.precoTeto === a.cotacao
                            ? "Cotação já igual ao preço teto"
                            : `Aplicar ${formatarMoeda(a.precoTeto)} como cotação atual (afeta Dashboard, Posição Atual e Rebalanceamento)`
                        }
                        aria-label={`Aplicar preço teto de ${a.codigo} como cotação atual`}
                      >
                        {a.precoTeto === a.cotacao ? "✓" : "→"}
                      </button>
                    </span>
                  </td>
                  <td className="alinhar-direita num" data-label="% da classe">{formatarPercentual(a.pctClasse)}</td>
                  <td className="alinhar-direita num col-sec">{formatarPercentual(a.pctMetaClasse)}</td>
                  <td className="alinhar-direita num" data-label="% da carteira">{formatarPercentual(a.pctCarteira)}</td>
                  <td className="alinhar-centro cel-acoes">
                    <button
                      className={`botao ${removendo === a.codigo ? "botao-perigo-solid" : "botao-icone botao-perigo"}`}
                      onClick={() => {
                        if (removendo !== a.codigo) { setRemovendo(a.codigo); return; }
                        removerAtivo(a.codigo);
                        setRemovendo(null);
                      }}
                      onBlur={() => setTimeout(() => setRemovendo(null), 200)}
                      aria-label={removendo === a.codigo ? `Confirmar remoção de ${a.codigo}` : `Remover ${a.codigo}`}
                      title="Remover"
                    >
                      {removendo === a.codigo ? "Confirmar remoção" : <IconeLixeira />}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={6}>TOTAL ({classeAtiva})</td>
                <td className="alinhar-direita num">{formatarPercentual(totalCarteira)}</td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {toasts.length > 0 && (
        <div className="toast-container">
          {toasts.map((t) => (
            <div key={t.id} className={`toast toast--${t.tipo}`}>
              ✓ {t.msg}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function IconeLixeira() {
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M3 5h10M6.5 5V3.5a1 1 0 0 1 1-1h1a1 1 0 0 1 1 1V5M6.5 7.5v4M9.5 7.5v4M4 5l.6 7.5a1 1 0 0 0 1 .9h4.8a1 1 0 0 0 1-.9L12 5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
