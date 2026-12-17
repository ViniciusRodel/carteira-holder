import React, { useMemo, useState } from "react";
import { useCarteira } from "../lib/CarteiraContext";
import {
  INDEXADORES,
  FGC_LIMITE_GLOBAL,
  FGC_LIMITE_INSTITUICAO,
  cobertoPeloFgc,
  escadaVencimentos,
  exposicaoFgc,
  sugerirEmissor,
} from "../lib/rendaFixa";
import { formatarMoeda, formatarPercentual } from "../lib/formato";

const dataBr = (iso) => (iso ? iso.split("-").reverse().join("/") : "—");
const numeroOuNull = (texto) => {
  const v = parseFloat(texto);
  return Number.isFinite(v) && v >= 0 ? v : null;
};

export default function RendaFixa() {
  const { ativos, atualizarAtivo, atualizarRendaFixa, indices } = useCarteira();
  const [status, setStatus] = useState(null);
  const titulos = useMemo(() => ativos.filter((a) => a.classe === "Renda Fixa"), [ativos]);
  const fgc = useMemo(() => exposicaoFgc(ativos), [ativos]);
  const escada = useMemo(() => escadaVencimentos(ativos), [ativos]);
  const totalRf = escada.reduce((acc, e) => acc + e.valor, 0);

  async function atualizar() {
    setStatus({ carregando: true });
    setStatus(await atualizarRendaFixa());
  }

  const ultimoCdi = indices.cdi[indices.cdi.length - 1]?.data;

  return (
    <div>
      <header className="page-header">
        <h1 className="page-title">Renda Fixa</h1>
        <p className="page-subtitle">
          Informe indexador, taxa, data e valor aplicado: o saldo passa a ser calculado com o CDI e o IPCA do Banco
          Central. Títulos sem esses dados continuam com o valor digitado em Cotações.
        </p>
      </header>

      <div className="painel">
        <div className="painel-header">
          <h2 className="painel-titulo">Títulos</h2>
          <div className="relatorio-acoes">
            <button type="button" className="botao botao-primario" onClick={atualizar} disabled={status?.carregando}>
              {status?.carregando ? "Buscando CDI/IPCA…" : "Atualizar pela curva"}
            </button>
          </div>
        </div>
        <p className="relatorio-nota" role="status">
          {status?.erro
            ? `Não atualizou: ${status.erro}`
            : status?.ok
              ? `${status.atualizados} títulos atualizados com o CDI até ${dataBr(status.ate)}.`
              : ultimoCdi
                ? `Última busca: CDI até ${dataBr(ultimoCdi)}. Só busca quando você clica.`
                : "Valor bruto na curva: sem IR, sem marcação a mercado. Só busca quando você clica."}
        </p>
        <div className="tabela-wrap">
          <table className="tabela tabela--cards tabela--rf">
            <thead>
              <tr>
                <th>Título</th>
                <th>Emissor</th>
                <th className="alinhar-centro">FGC</th>
                <th>Indexador</th>
                <th className="alinhar-direita" title="% do CDI para CDI; % ao ano para pré e IPCA+">Taxa (%)</th>
                <th>Aplicação</th>
                <th className="alinhar-direita">Valor aplicado</th>
                <th>Vencimento</th>
                <th className="alinhar-direita">Valor atual</th>
              </tr>
            </thead>
            <tbody>
              {titulos.map((a) => (
                <LinhaTitulo key={a.codigo} ativo={a} atualizarAtivo={atualizarAtivo} />
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <section className="painel relatorio-secao" aria-labelledby="rf-fgc">
        <div className="painel-header">
          <h2 className="painel-titulo" id="rf-fgc">Exposição ao FGC por emissor</h2>
        </div>
        <TabelaFgc fgc={fgc} />
      </section>

      <section className="painel relatorio-secao" aria-labelledby="rf-venc">
        <div className="painel-header">
          <h2 className="painel-titulo" id="rf-venc">Vencimentos</h2>
        </div>
        <TabelaVencimentos escada={escada} total={totalRf} />
      </section>
    </div>
  );
}

function LinhaTitulo({ ativo: a, atualizarAtivo }) {
  const set = (patch) => atualizarAtivo(a.codigo, patch);
  const rotulo = (campo) => `${campo} de ${a.codigo}`;
  return (
    <tr>
      <td className="codigo-ativo">{a.codigo}</td>
      <td data-label="Emissor">
        <input
          className="input-tabela"
          aria-label={rotulo("Emissor")}
          placeholder={sugerirEmissor(a.codigo) || "—"}
          value={a.emissor ?? ""}
          onChange={(e) => set({ emissor: e.target.value || null })}
        />
      </td>
      <td className="alinhar-centro" data-label="Coberto pelo FGC">
        <input
          type="checkbox"
          aria-label={rotulo("Coberto pelo FGC")}
          checked={cobertoPeloFgc(a)}
          onChange={(e) => set({ fgc: e.target.checked })}
        />
      </td>
      <td data-label="Indexador">
        <select
          className="input-tabela"
          aria-label={rotulo("Indexador")}
          value={a.indexador ?? ""}
          onChange={(e) => set({ indexador: e.target.value || null })}
        >
          <option value="">Manual</option>
          {Object.entries(INDEXADORES).map(([valor, texto]) => (
            <option key={valor} value={valor}>{texto}</option>
          ))}
        </select>
      </td>
      <td className="alinhar-direita" data-label="Taxa (%)">
        <input
          type="number" step="any" min="0" inputMode="decimal"
          className="input-tabela num"
          aria-label={rotulo("Taxa")}
          value={a.taxa ?? ""}
          onChange={(e) => set({ taxa: numeroOuNull(e.target.value) })}
        />
      </td>
      <td data-label="Aplicação">
        <input
          type="date"
          className="input-tabela"
          aria-label={rotulo("Data de aplicação")}
          value={a.dataAplicacao ?? ""}
          onChange={(e) => set({ dataAplicacao: e.target.value || null })}
        />
      </td>
      <td className="alinhar-direita" data-label="Valor aplicado">
        <input
          type="number" step="any" min="0" inputMode="decimal"
          className="input-tabela num"
          aria-label={rotulo("Valor aplicado")}
          value={a.valorAplicado ?? ""}
          onChange={(e) => set({ valorAplicado: numeroOuNull(e.target.value) })}
        />
      </td>
      <td data-label="Vencimento">
        <input
          type="date"
          className="input-tabela"
          aria-label={rotulo("Vencimento")}
          value={a.vencimento ?? ""}
          onChange={(e) => set({ vencimento: e.target.value || null })}
        />
      </td>
      <td className="alinhar-direita num cel-larga" data-label="Valor atual">
        {formatarMoeda((a.cotacao || 0) * (a.quantidade || 0))}
      </td>
    </tr>
  );
}

export function TabelaFgc({ fgc }) {
  const acima = fgc.filter((e) => e.excedente > 0);
  return (
    <>
      <p className="relatorio-nota">
        O FGC garante até {formatarMoeda(FGC_LIMITE_INSTITUICAO)} por CPF em cada instituição (o limite vale para o
        conglomerado, somando todos os produtos) e até {formatarMoeda(FGC_LIMITE_GLOBAL)} a cada 4 anos. Tesouro, LIG,
        CRI, CRA e debêntures não têm FGC.{" "}
        {acima.length > 0
          ? <strong className="negativo">{acima.length} emissor(es) acima do limite.</strong>
          : "Nenhum emissor acima do limite."}
      </p>
      {fgc.length > 0 && (
        <div className="tabela-wrap">
          <table className="tabela tabela--cards" aria-label="Exposição ao FGC por emissor">
            <thead>
              <tr>
                <th>Emissor</th>
                <th>Títulos</th>
                <th className="alinhar-direita">Valor</th>
                <th className="alinhar-direita">Acima do limite</th>
              </tr>
            </thead>
            <tbody>
              {fgc.map((e) => (
                <tr key={e.emissor}>
                  <td className="codigo-ativo">{e.emissor}</td>
                  <td className="cel-larga" data-label="Títulos">{e.ativos.join(", ")}</td>
                  <td className="alinhar-direita num" data-label="Valor">{formatarMoeda(e.valor)}</td>
                  <td className={`alinhar-direita num${e.excedente > 0 ? " negativo" : ""}`} data-label="Acima do limite">
                    {e.excedente > 0 ? formatarMoeda(e.excedente) : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

export function TabelaVencimentos({ escada, total }) {
  if (escada.length === 0) return <p className="relatorio-nota">Nenhum título de renda fixa com saldo.</p>;
  return (
    <div className="tabela-wrap">
      <table className="tabela tabela--cards" aria-label="Vencimentos da renda fixa">
        <thead>
          <tr>
            <th>Vencimento</th>
            <th className="alinhar-direita">Valor</th>
            <th className="alinhar-direita">% da renda fixa</th>
          </tr>
        </thead>
        <tbody>
          {escada.map((e) => (
            <tr key={e.ano}>
              <td className="codigo-ativo">{e.ano}</td>
              <td className="alinhar-direita num" data-label="Valor">{formatarMoeda(e.valor)}</td>
              <td className="alinhar-direita num" data-label="% da renda fixa">{formatarPercentual(total > 0 ? e.valor / total : 0)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
