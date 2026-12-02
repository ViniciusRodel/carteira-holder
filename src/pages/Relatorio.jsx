import React, { useMemo, useState } from "react";
import { flushSync } from "react-dom";
import { useCarteira } from "../lib/CarteiraContext";
import { montarRelatorio, csvPosicao, csvHistorico, CLASSES_DOLARIZADAS } from "../lib/relatorio";
import GraficoBarras from "../components/GraficoBarras";
import DistanciaMeta from "../components/DistanciaMeta";
import EvolucaoPatrimonio from "../components/EvolucaoPatrimonio";
import ClassePill from "../components/ClassePill";
import { TabelaFgc, TabelaVencimentos } from "./RendaFixa";
import { escadaVencimentos, exposicaoFgc, temCurva } from "../lib/rendaFixa";
import {
  formatarMoeda,
  formatarNumero,
  formatarPercentual,
  formatarPercentualComSinal,
  formatarPontos,
  formatarQuantidade,
} from "../lib/formato";

const dataHora = (d) => d.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
const dataArquivo = (d) => d.toISOString().slice(0, 10);

// BOM UTF-8: sem ele o Excel abre "Ações" como "AÃ§Ãµes"
function baixarCsv(nome, conteudo) {
  const url = URL.createObjectURL(new Blob(["﻿", conteudo], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = nome;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function Relatorio() {
  const { ativos, metasClasse, aporte, excluidos, proventos, historico, resumoClasses, total, parametros, snapshots, indices } = useCarteira();
  const [geradoEm, setGeradoEm] = useState(() => new Date());

  const r = useMemo(
    () => montarRelatorio({ ativos, metasClasse, aporte, excluidos, proventos, historico, parametros }),
    [ativos, metasClasse, aporte, excluidos, proventos, historico, parametros]
  );

  function imprimir() {
    flushSync(() => setGeradoEm(new Date())); // a data impressa é a do clique, não a de quando a tela abriu
    window.print();
  }

  return (
    <div className="relatorio">
      <header className="page-header relatorio-cabecalho">
        <div>
          <h1 className="page-title">Relatório da Carteira</h1>
          <p className="page-subtitle">
            Gerado em {dataHora(geradoEm)} · {formatarMoeda(r.total)} em {r.concentracao.nAtivos} ativos com posição
          </p>
        </div>
        <div className="relatorio-acoes">
          <button type="button" className="botao botao-primario" onClick={imprimir}>
            Imprimir / Salvar PDF
          </button>
          <button type="button" className="botao botao-ghost" onClick={() => baixarCsv(`carteira-posicao-${dataArquivo(geradoEm)}.csv`, csvPosicao(r))}>
            CSV da posição
          </button>
          <button
            type="button"
            className="botao botao-ghost"
            disabled={historico.length === 0}
            onClick={() => baixarCsv(`carteira-historico-${dataArquivo(geradoEm)}.csv`, csvHistorico(historico))}
          >
            CSV do histórico
          </button>
        </div>
      </header>

      <Kpis r={r} />
      <Resumo frases={r.frases} />
      <Alocacao r={r} resumoClasses={resumoClasses} total={total} />
      <Secao id="rel-evolucao" titulo="Evolução do patrimônio">
        <div className="relatorio-graficos relatorio-graficos--um">
          <EvolucaoPatrimonio snapshots={snapshots} cdiCache={indices.cdi} />
        </div>
      </Secao>
      <Rentabilidade rent={r.rentabilidade} />
      <Concentracao r={r} />
      <PrecoTeto r={r} />
      <ProventosECambio r={r} />
      <RendaFixaResumo ativos={ativos} />
      <ProximoAporte aporte={r.aporte} />
      <PosicaoCompleta r={r} />
      <HistoricoOperacoes historico={historico} />
      <PosicaoACusto rent={r.rentabilidade} />
      <Metodologia />
    </div>
  );
}

function Secao({ id, titulo, children, quebraAntes }) {
  return (
    <section className={`painel relatorio-secao${quebraAntes ? " relatorio-quebra" : ""}`} aria-labelledby={id}>
      <div className="painel-header">
        <h2 className="painel-titulo" id={id}>{titulo}</h2>
      </div>
      {children}
    </section>
  );
}

function Kpi({ rotulo, valor, detalhe }) {
  return (
    <div className="relatorio-kpi">
      <div className="kpi-bloco-label">{rotulo}</div>
      <div className="relatorio-kpi-valor num">{valor}</div>
      {detalhe && <div className="relatorio-kpi-detalhe">{detalhe}</div>}
    </div>
  );
}

function Kpis({ r }) {
  return (
    <div className="relatorio-kpis">
      <Kpi rotulo="Total investido" valor={formatarMoeda(r.total)} />
      <Kpi rotulo="Ativos com posição" valor={r.concentracao.nAtivos} detalhe={`${r.nAtivosCadastrados} cadastrados · ${r.nClassesComPosicao} classes`} />
      <Kpi rotulo="Nº efetivo de ativos" valor={formatarNumero(r.concentracao.nEfetivo, 1)} detalhe="1 / HHI" />
      <Kpi rotulo="Fora da meta" valor={formatarPercentual(r.realocacao, 1)} detalhe={`${formatarMoeda(r.realocacao * r.total)} a realocar`} />
      <Kpi
        rotulo="Metas por classe"
        valor={formatarPercentual(r.somaMetas / 100, 1)}
        detalhe={r.metasValidas ? "somam 100%" : "não somam 100%"}
      />
    </div>
  );
}

function Resumo({ frases }) {
  return (
    <Secao id="rel-resumo" titulo="Resumo">
      <ul className="relatorio-frases">
        {frases.map((f) => <li key={f}>{f}</li>)}
      </ul>
    </Secao>
  );
}

function Alocacao({ r, resumoClasses, total }) {
  return (
    <Secao id="rel-alocacao" titulo="Alocação por classe">
      <div className="tabela-wrap">
        <table className="tabela tabela--cards">
          <thead>
            <tr>
              <th>Classe</th>
              <th className="alinhar-direita">Valor</th>
              <th className="alinhar-direita">% atual</th>
              <th className="alinhar-direita">% meta</th>
              <th className="alinhar-direita">Desvio</th>
              <th className="alinhar-direita">Desvio (R$)</th>
              <th className="alinhar-direita">Ativos</th>
              <th className="alinhar-direita" title="Nº efetivo de ativos dentro da classe (1 / HHI)">Nº efetivo</th>
            </tr>
          </thead>
          <tbody>
            {r.classes.map((c) => (
              <tr key={c.classe}>
                <td className="codigo-ativo"><ClassePill classe={c.classe} /></td>
                <td className="alinhar-direita num cel-larga" data-label="Valor">{formatarMoeda(c.valorAtual)}</td>
                <td className="alinhar-direita num" data-label="% atual">{formatarPercentual(c.pctAtual)}</td>
                <td className="alinhar-direita num" data-label="% meta">{formatarPercentual(c.pctMeta)}</td>
                <td className="alinhar-direita num" data-label="Desvio">{formatarPontos(c.desvioPct)}</td>
                <td className="alinhar-direita num" data-label="Desvio (R$)">{formatarMoeda(c.desvioValor)}</td>
                <td className="alinhar-direita num" data-label="Ativos">{c.nAtivos}</td>
                <td className="alinhar-direita num" data-label="Nº efetivo">{formatarNumero(c.nEfetivo, 1)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td>Total</td>
              <td className="alinhar-direita num">{formatarMoeda(r.total)}</td>
              <td className="alinhar-direita num">{formatarPercentual(r.total > 0 ? 1 : 0)}</td>
              <td className="alinhar-direita num">{formatarPercentual(r.somaMetas / 100)}</td>
              <td colSpan={4} />
            </tr>
          </tfoot>
        </table>
      </div>
      <div className="relatorio-graficos">
        <GraficoBarras dados={resumoClasses} titulo="Peso de cada classe hoje e a meta" />
        <DistanciaMeta resumoClasses={resumoClasses} total={total} />
      </div>
    </Secao>
  );
}

function Rentabilidade({ rent }) {
  if (rent.nComPrecoMedio === 0) {
    return (
      <Secao id="rel-rentabilidade" titulo="Rentabilidade">
        <p className="relatorio-nota">
          Nenhum ativo tem preço médio. Informe-o na tela Posição Atual (as compras registradas no Rebalanceamento já o
          recalculam) para ver o resultado sobre o custo.
        </p>
      </Secao>
    );
  }
  return (
    <Secao id="rel-rentabilidade" titulo="Rentabilidade (sobre o preço médio)">
      <div className="relatorio-kpis relatorio-kpis--secao">
        <Kpi rotulo="Custo" valor={formatarMoeda(rent.custo)} detalhe={`${rent.nComPrecoMedio} ativos com preço médio`} />
        <Kpi rotulo="Valor atual" valor={formatarMoeda(rent.valor)} />
        <Kpi rotulo="Resultado não realizado" valor={formatarMoeda(rent.resultado)} detalhe={formatarPercentualComSinal(rent.resultadoPct, 1)} />
        <Kpi
          rotulo="Yield on cost"
          valor={rent.yieldOnCost === null ? "—" : formatarPercentual(rent.yieldOnCost)}
          detalhe="proventos do ano ÷ custo"
        />
      </div>
      {rent.nSemPrecoMedio > 0 && (
        <p className="relatorio-nota">{rent.nSemPrecoMedio} ativos com posição não têm preço médio e ficam fora desta conta.</p>
      )}
      <div className="tabela-wrap">
        <table className="tabela tabela--cards" aria-label="Rentabilidade por classe">
          <thead>
            <tr>
              <th>Classe</th>
              <th className="alinhar-direita">Custo</th>
              <th className="alinhar-direita">Valor atual</th>
              <th className="alinhar-direita">Resultado</th>
              <th className="alinhar-direita">Resultado (%)</th>
            </tr>
          </thead>
          <tbody>
            {rent.porClasse.map((c) => (
              <tr key={c.classe}>
                <td className="codigo-ativo"><ClassePill classe={c.classe} /></td>
                <td className="alinhar-direita num" data-label="Custo">{formatarMoeda(c.custo)}</td>
                <td className="alinhar-direita num" data-label="Valor atual">{formatarMoeda(c.valor)}</td>
                <td className={`alinhar-direita num ${c.resultado < 0 ? "negativo" : "positivo"}`} data-label="Resultado">{formatarMoeda(c.resultado)}</td>
                <td className="alinhar-direita num" data-label="Resultado (%)">{formatarPercentualComSinal(c.resultadoPct, 1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Secao>
  );
}

function PosicaoACusto({ rent }) {
  return (
    <Secao id="rel-custo" titulo="Anexo C · Posição a custo (apoio a Bens e Direitos)">
      <p className="relatorio-nota">
        A declaração pede a posição de 31/12 pelo custo de aquisição. O app não guarda posição por data: gere este
        relatório no último dia útil do ano. Ativos sem preço médio não aparecem; renda fixa usa o valor aplicado
        informado como preço médio.
      </p>
      {rent.linhas.length === 0 ? (
        <p className="relatorio-nota">Nenhum ativo com preço médio.</p>
      ) : (
        <div className="tabela-wrap">
          <table className="tabela tabela--cards relatorio-tabela-densa" aria-label="Posição a custo">
            <thead>
              <tr>
                <th>Código</th>
                <th>Classe</th>
                <th className="alinhar-direita">Quantidade</th>
                <th className="alinhar-direita">Preço médio</th>
                <th className="alinhar-direita">Custo</th>
              </tr>
            </thead>
            <tbody>
              {rent.linhas.map((l) => (
                <tr key={l.codigo}>
                  <td className="codigo-ativo">{l.codigo}</td>
                  <td className="cel-classe"><ClassePill classe={l.classe} /></td>
                  <td className="alinhar-direita num" data-label="Quantidade">{formatarQuantidade(l.quantidade)}</td>
                  <td className="alinhar-direita num" data-label="Preço médio">{formatarMoeda(l.precoMedio)}</td>
                  <td className="alinhar-direita num" data-label="Custo">{formatarMoeda(l.custo)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={4}>Total a custo</td>
                <td className="alinhar-direita num">{formatarMoeda(rent.custo)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </Secao>
  );
}

function Concentracao({ r }) {
  const c = r.concentracao;
  return (
    <Secao id="rel-concentracao" titulo="Concentração">
      <div className="relatorio-kpis relatorio-kpis--secao">
        <Kpi rotulo="5 maiores ativos" valor={formatarPercentual(c.top5, 1)} />
        <Kpi rotulo="10 maiores ativos" valor={formatarPercentual(c.top10, 1)} />
        <Kpi rotulo="HHI" valor={formatarNumero(c.hhi, 4)} detalhe="Σ peso², de 0 a 1" />
        <Kpi rotulo="Nº efetivo de ativos" valor={formatarNumero(c.nEfetivo, 1)} detalhe={`de ${c.nAtivos} com posição`} />
      </div>
      <TabelaAtivos titulo="Os 10 maiores ativos" linhas={r.maiores} />
    </Secao>
  );
}

function TabelaAtivos({ linhas, titulo }) {
  return (
    <div className="tabela-wrap">
      <table className="tabela tabela--cards" aria-label={titulo}>
        <thead>
          <tr>
            <th>Código</th>
            <th>Classe</th>
            <th className="alinhar-direita">Valor</th>
            <th className="alinhar-direita">% carteira</th>
            <th className="alinhar-direita">% meta</th>
            <th className="alinhar-direita">Desvio</th>
          </tr>
        </thead>
        <tbody>
          {linhas.map((l) => (
            <tr key={l.codigo}>
              <td className="codigo-ativo">{l.codigo}</td>
              <td className="cel-classe"><ClassePill classe={l.classe} /></td>
              <td className="alinhar-direita num" data-label="Valor">{formatarMoeda(l.valorInvestido)}</td>
              <td className="alinhar-direita num" data-label="% carteira">{formatarPercentual(l.pctAtual)}</td>
              <td className="alinhar-direita num" data-label="% meta">{formatarPercentual(l.pctMeta)}</td>
              <td className="alinhar-direita num" data-label="Desvio">{formatarPontos(l.pctDiferenca)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PrecoTeto({ r }) {
  return (
    <Secao id="rel-teto" titulo="Preço-teto">
      <p className="relatorio-nota">
        Margem = cotação ÷ preço-teto − 1. Positiva: o ativo está mais caro que o teto que você definiu.
        {r.semTeto > 0 && ` ${r.semTeto} ativos sem preço-teto não entram nesta análise.`}
      </p>
      {r.acimaDoTeto.length === 0 ? (
        <p className="relatorio-nota">Nenhum ativo está acima do preço-teto.</p>
      ) : (
        <div className="tabela-wrap">
          <table className="tabela tabela--cards" aria-label="Ativos acima do preço-teto">
            <thead>
              <tr>
                <th>Código</th>
                <th>Classe</th>
                <th className="alinhar-direita">Cotação</th>
                <th className="alinhar-direita">Preço-teto</th>
                <th className="alinhar-direita">Margem</th>
                <th className="alinhar-direita">% carteira</th>
              </tr>
            </thead>
            <tbody>
              {r.acimaDoTeto.map((l) => (
                <tr key={l.codigo}>
                  <td className="codigo-ativo">{l.codigo}</td>
                  <td className="cel-classe"><ClassePill classe={l.classe} /></td>
                  <td className="alinhar-direita num" data-label="Cotação">{formatarMoeda(l.cotacao)}</td>
                  <td className="alinhar-direita num" data-label="Preço-teto">{formatarMoeda(l.precoTeto)}</td>
                  <td className="alinhar-direita num negativo" data-label="Margem">{formatarPercentualComSinal(l.margemTeto, 1)}</td>
                  <td className="alinhar-direita num" data-label="% carteira">{formatarPercentual(l.pctAtual)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={5}>Peso somado</td>
                <td className="alinhar-direita num">{formatarPercentual(r.pesoAcimaDoTeto)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </Secao>
  );
}

function ProventosECambio({ r }) {
  const comProventos = r.classes.filter((c) => c.proventosRecebidos > 0 || c.proventosPrevistos > 0);
  return (
    <Secao id="rel-proventos" titulo="Câmbio e proventos">
      <p className="relatorio-nota">
        <strong>Exposição a ativos dolarizados (aproximada): {formatarPercentual(r.exposicaoDolar, 1)}</strong> da carteira,
        somando as classes {CLASSES_DOLARIZADAS.join(" e ")}. É uma conta por classe, sem câmbio: não considera receitas
        em dólar de empresas brasileiras nem hedge de ETFs.
      </p>
      {!r.proventos.temDados ? (
        <p className="relatorio-nota">Proventos ainda não buscados: use a tela Proventos para trazê-los da brapi.dev.</p>
      ) : (
        <>
          <p className="relatorio-nota">
            Recebidos desde 1º de janeiro: <strong className="num">{formatarMoeda(r.proventos.recebidos)}</strong>{" "}
            ({formatarPercentual(r.proventos.yieldRecebido)} sobre o valor atual da carteira, não sobre o custo). Previstos:{" "}
            <strong className="num">{formatarMoeda(r.proventos.previstos)}</strong>. Valores estimados com a quantidade
            atual de cada ativo, porque o app não guarda a posição na data-com.
          </p>
          <div className="tabela-wrap">
            <table className="tabela tabela--cards" aria-label="Proventos por classe">
              <thead>
                <tr>
                  <th>Classe</th>
                  <th className="alinhar-direita">Recebidos no ano</th>
                  <th className="alinhar-direita">Previstos</th>
                  <th className="alinhar-direita">Recebidos ÷ valor atual</th>
                </tr>
              </thead>
              <tbody>
                {comProventos.map((c) => (
                  <tr key={c.classe}>
                    <td className="codigo-ativo"><ClassePill classe={c.classe} /></td>
                    <td className="alinhar-direita num" data-label="Recebidos no ano">{formatarMoeda(c.proventosRecebidos)}</td>
                    <td className="alinhar-direita num" data-label="Previstos">{formatarMoeda(c.proventosPrevistos)}</td>
                    <td className="alinhar-direita num" data-label="Recebidos ÷ valor atual">{formatarPercentual(c.yieldRecebido)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </Secao>
  );
}

function RendaFixaResumo({ ativos }) {
  const escada = escadaVencimentos(ativos);
  const total = escada.reduce((acc, e) => acc + e.valor, 0);
  const rf = ativos.filter((a) => a.classe === "Renda Fixa" && a.quantidade > 0);
  const naCurva = rf.filter(temCurva).length;
  return (
    <Secao id="rel-rf" titulo="Renda fixa: FGC e vencimentos">
      <p className="relatorio-nota">
        {naCurva} de {rf.length} títulos com saldo são calculados na curva (CDI/IPCA do Banco Central); os demais
        têm o saldo digitado.
      </p>
      <TabelaFgc fgc={exposicaoFgc(ativos)} />
      <TabelaVencimentos escada={escada} total={total} />
    </Secao>
  );
}

function ProximoAporte({ aporte }) {
  return (
    <Secao id="rel-aporte" titulo="Próximo aporte">
      {aporte.valor <= 0 ? (
        <p className="relatorio-nota">Nenhum aporte definido. Informe o valor na tela Rebalanceamento para incluir a sugestão aqui.</p>
      ) : (
        <>
          <p className="relatorio-nota">
            Sugestão do rebalanceamento para um aporte de <strong className="num">{formatarMoeda(aporte.valor)}</strong>,
            dividido na proporção do déficit de cada ativo.
            {aporte.regras.usarBanda && ` Prioridade para classes abaixo da meta por mais de ${formatarNumero(aporte.regras.bandaPp, 1)} p.p.`}
            {aporte.regras.limiteAtivoPct > 0 && ` Nenhum ativo passa de ${formatarNumero(aporte.regras.limiteAtivoPct, 0)}% da carteira.`}
            {aporte.excluidos.length > 0 && ` Excluídos do cálculo: ${aporte.excluidos.join(", ")}.`}
          </p>
          <div className="tabela-wrap">
            <table className="tabela tabela--cards" aria-label="Compras sugeridas">
              <thead>
                <tr>
                  <th>Código</th>
                  <th>Classe</th>
                  <th className="alinhar-direita">Quantidade</th>
                  <th className="alinhar-direita">Cotação</th>
                  <th className="alinhar-direita">Valor da compra</th>
                </tr>
              </thead>
              <tbody>
                {aporte.compras.map((l) => (
                  <tr key={l.codigo}>
                    <td className="codigo-ativo">{l.codigo}</td>
                    <td className="cel-classe"><ClassePill classe={l.classe} /></td>
                    <td className="alinhar-direita num" data-label="Quantidade">{formatarQuantidade(l.qtdComprar)}</td>
                    <td className="alinhar-direita num" data-label="Cotação">{formatarMoeda(l.cotacao)}</td>
                    <td className="alinhar-direita num" data-label="Valor da compra">{formatarMoeda(l.vlrCompra)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={4}>Total das compras · sobra {formatarMoeda(aporte.sobra)}</td>
                  <td className="alinhar-direita num">{formatarMoeda(aporte.totalCompras)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </>
      )}
    </Secao>
  );
}

function PosicaoCompleta({ r }) {
  return (
    <Secao id="rel-posicao" titulo="Anexo A · Posição completa" quebraAntes>
      <div className="tabela-wrap">
        <table className="tabela tabela--cards relatorio-tabela-densa">
          <thead>
            <tr>
              <th>Código</th>
              <th className="alinhar-direita">Qtd.</th>
              <th className="alinhar-direita">Cotação</th>
              <th className="alinhar-direita">Valor</th>
              <th className="alinhar-direita col-sec">% classe</th>
              <th className="alinhar-direita">% carteira</th>
              <th className="alinhar-direita">% meta</th>
              <th className="alinhar-direita">Desvio</th>
              <th className="alinhar-direita col-sec">Nota</th>
              <th className="alinhar-direita col-sec">Teto</th>
              <th className="alinhar-direita">Margem</th>
              <th className="col-sec">Fonte</th>
            </tr>
          </thead>
          {r.grupos.map((g) => (
            <tbody key={g.classe}>
              <tr className="relatorio-linha-grupo">
                <th colSpan={12} scope="rowgroup">
                  <ClassePill classe={g.classe} /> <span className="num">{formatarMoeda(g.subtotal)} · {formatarPercentual(g.pctCarteira)}</span>
                </th>
              </tr>
              {g.linhas.map((l) => (
                <tr key={l.codigo}>
                  <td className="codigo-ativo">{l.codigo}</td>
                  <td className="alinhar-direita num" data-label="Qtd.">{formatarQuantidade(l.quantidade)}</td>
                  <td className="alinhar-direita num" data-label="Cotação">{formatarNumero(l.cotacao, 2)}</td>
                  <td className="alinhar-direita num" data-label="Valor">{formatarMoeda(l.valorInvestido)}</td>
                  <td className="alinhar-direita num col-sec">{formatarPercentual(l.pctClasse)}</td>
                  <td className="alinhar-direita num" data-label="% carteira">{formatarPercentual(l.pctAtual)}</td>
                  <td className="alinhar-direita num" data-label="% meta">{formatarPercentual(l.pctMeta)}</td>
                  <td className="alinhar-direita num" data-label="Desvio">{formatarPontos(l.pctDiferenca)}</td>
                  <td className="alinhar-direita num col-sec">{formatarNumero(l.nota)}</td>
                  <td className="alinhar-direita num col-sec">{l.precoTeto > 0 ? formatarNumero(l.precoTeto, 2) : "—"}</td>
                  <td className="alinhar-direita num" data-label="Margem até o teto">
                    {l.margemTeto === null ? "—" : formatarPercentualComSinal(l.margemTeto, 1)}
                  </td>
                  <td className="col-sec">{l.fonte}</td>
                </tr>
              ))}
            </tbody>
          ))}
          <tfoot>
            <tr>
              <td colSpan={3}>Total</td>
              <td className="alinhar-direita num">{formatarMoeda(r.total)}</td>
              <td colSpan={8} />
            </tr>
          </tfoot>
        </table>
      </div>
    </Secao>
  );
}

function HistoricoOperacoes({ historico }) {
  return (
    <Secao id="rel-historico" titulo="Anexo B · Histórico de operações">
      <p className="relatorio-nota">
        Só as compras e vendas registradas pelo app (últimas 500). Quantidades editadas direto na Posição Atual não aparecem aqui.
      </p>
      {historico.length === 0 ? (
        <p className="relatorio-nota">Nenhuma operação registrada.</p>
      ) : (
        <div className="tabela-wrap">
          <table className="tabela tabela--cards relatorio-tabela-densa" aria-label="Histórico de operações">
            <thead>
              <tr>
                <th>Código</th>
                <th>Data</th>
                <th>Tipo</th>
                <th className="alinhar-direita">Qtd.</th>
                <th className="alinhar-direita">Cotação</th>
                <th className="alinhar-direita">Valor</th>
              </tr>
            </thead>
            <tbody>
              {historico.map((h, i) => (
                <tr key={`${h.data}-${h.codigo}-${i}`}>
                  <td className="codigo-ativo">{h.codigo}</td>
                  <td className="cel-classe">{dataHora(new Date(h.data))}</td>
                  <td data-label="Tipo">{h.tipo === "venda" ? "Venda" : "Compra"}</td>
                  <td className="alinhar-direita num" data-label="Qtd.">{formatarQuantidade(h.quantidade)}</td>
                  <td className="alinhar-direita num" data-label="Cotação">{formatarMoeda(h.cotacao)}</td>
                  <td className="alinhar-direita num" data-label="Valor">{formatarMoeda(h.valor)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Secao>
  );
}

const FORMULAS = [
  ["Valor do ativo", "quantidade × cotação"],
  ["Preço médio", "após cada compra: (qtd × PM + qtd comprada × cotação) ÷ qtd nova; venda não altera; editável na Posição Atual"],
  ["Resultado não realizado", "valor atual − quantidade × preço médio (só ativos com preço médio)"],
  ["Yield on cost", "proventos pagos no ano dos ativos com preço médio ÷ custo desses ativos"],
  ["% na carteira", "valor do ativo ÷ total investido"],
  ["% na classe", "valor do ativo ÷ valor da classe"],
  ["% meta do ativo", "meta da classe × nota do ativo ÷ soma das notas da classe"],
  ["Desvio", "% atual − % meta, em pontos percentuais (p.p.); em R$: valor atual − % meta × total"],
  ["Fora da meta", "Σ |desvio das classes| ÷ 2: fração da carteira que precisaria mudar de classe para bater as metas"],
  ["HHI", "Σ (peso de cada ativo)², pesos sobre o total com posição; 1 = tudo em um ativo"],
  ["Nº efetivo de ativos", "1 ÷ HHI: quantos ativos de peso igual dariam a mesma concentração"],
  ["Margem até o teto", "cotação ÷ preço-teto − 1 (só ativos com teto > 0)"],
  ["Recebidos ÷ valor atual", "proventos pagos desde 1º de janeiro × quantidade atual ÷ valor atual"],
  ["Renda fixa na curva", "CDI: aplicado × Π(1 + CDI dia × % do CDI); pré: aplicado × (1 + taxa)^(dias úteis/252); IPCA+: aplicado × Π(1 + IPCA mês) × (1 + taxa)^(du/252)"],
  ["FGC", "soma por emissor de CDB/RDB/LCI/LCA/LC (ou marcados); excedente = valor − R$ 250 mil"],
  ["Sugestão de aporte", "aporte × déficit do ativo ÷ soma dos déficits; quantidade arredondada para baixo (inteira, ou 8 casas em cripto)"],
  ["Banda de tolerância", "se ligada e houver classe abaixo da meta por mais que a banda, só essas classes recebem aporte"],
  ["Limite por ativo", "déficit e aporte do ativo cortados em limite × (total + aporte) − valor atual"],
];

const LIMITACOES = [
  "Preço médio só é exato para compras registradas no app ou digitadas; sem data de compra, não há rentabilidade anualizada, ganho de capital realizado nem apuração de imposto.",
  "Sem série histórica de preços: não há volatilidade, correlação, drawdown nem índice de Sharpe. A evolução do patrimônio só existe a partir da primeira foto diária (ao abrir o Dashboard).",
  "Sem benchmark (CDI, IPCA, Ibovespa, IFIX, S&P 500) e sem câmbio USD/BRL.",
  "A data da cotação não é guardada por ativo: o valor é a última cotação salva, buscada ou digitada.",
  "Renda fixa sem indexador tem o saldo digitado; com indexador, é o valor bruto na curva (sem IR, sem marcação a mercado; IPCA sem pró-rata do mês corrente).",
  "Proventos usam a quantidade atual, não a da data-com, e só cobrem o ano corrente e os previstos.",
  "Sem setor ou segmento por ativo: a concentração é medida por ativo e por classe.",
];

function Metodologia() {
  return (
    <Secao id="rel-metodologia" titulo="Metodologia e limitações" quebraAntes>
      <div className="painel-corpo relatorio-metodologia">
        <dl className="relatorio-formulas">
          {FORMULAS.map(([nome, formula]) => (
            <React.Fragment key={nome}>
              <dt>{nome}</dt>
              <dd>{formula}</dd>
            </React.Fragment>
          ))}
        </dl>
        <p className="relatorio-nota">
          <strong>Fontes das cotações:</strong> Criptomoedas na CoinGecko (em R$); tickers da B3 na brapi.dev; o resto
          (renda fixa e códigos fora do padrão B3) é digitado. A coluna Fonte do Anexo A diz qual vale para cada ativo.
        </p>
        <p className="relatorio-nota">
          <strong>Arredondamento:</strong> os cálculos usam precisão cheia e só a exibição arredonda; somas podem
          diferir em centavos. Os CSVs trazem os números sem arredondar, com vírgula decimal e “;” como separador.
        </p>
        <h3 className="relatorio-h3">Limitações dos dados</h3>
        <ul className="relatorio-limitacoes">
          {LIMITACOES.map((l) => <li key={l}>{l}</li>)}
        </ul>
      </div>
    </Secao>
  );
}
