/**
 * lib/nuvem/conectarCarteira.js
 *
 * Liga a carteira do usuário logado à nuvem:
 *  1. lê os documentos do banco;
 *  2. se o banco está vazio e este aparelho tem carteira local, envia a local
 *     (migração do primeiro login — é assim que os dados do PC sobem);
 *  3. ativa o modo nuvem do storage (leituras da memória, gravações no banco);
 *  4. assina mudanças de outros aparelhos.
 */
import { carregarDocs, enviarDocs, criarEscritor, assinarMudancas } from "./supabase";
import { criarGravador } from "./gravador";
import { usarNuvem, desligarNuvem, aplicarRemoto, avisarErroNuvem, lerDadosLocais, marcaLocal } from "../storage";
import { ATIVOS_INICIAIS } from "../dadosIniciais";

/** Carteira local de verdade (não vazia e diferente da carteira de exemplo). */
function ehCarteiraReal(ativos) {
  return Array.isArray(ativos) && ativos.length > 0 && JSON.stringify(ativos) !== JSON.stringify(ATIVOS_INICIAIS);
}

/**
 * @returns {Promise<{ migrou: boolean, desconectar: () => void }>}
 */
export async function conectarCarteira(cliente, userId) {
  let dados = await carregarDocs(cliente);
  let migrou = false;

  if (Object.keys(dados).length === 0) {
    const locais = lerDadosLocais();
    if (ehCarteiraReal(locais.ativos)) {
      await enviarDocs(cliente, userId, locais);
      dados = locais;
      migrou = true;
    }
  }

  const conexao = usarNuvem({
    dados,
    criarGravador: (aoMudarStatus) => criarGravador(criarEscritor(cliente, userId), { aoMudarStatus }),
  });
  const cancelarAssinatura = assinarMudancas(cliente, userId, aplicarRemoto, avisarErroNuvem, marcaLocal);

  // Fechar/esconder a aba (ou trocar de app no celular) envia na hora o que
  // ainda esperava o agrupamento de 600ms.
  const aoSair = () => {
    if (document.visibilityState === "hidden") conexao.descarregar();
  };
  const aoFechar = () => conexao.descarregar();
  document.addEventListener("visibilitychange", aoSair);
  window.addEventListener("pagehide", aoFechar);

  return {
    migrou,
    desconectar() {
      cancelarAssinatura();
      document.removeEventListener("visibilitychange", aoSair);
      window.removeEventListener("pagehide", aoFechar);
      conexao.descarregar().finally(() => desligarNuvem(conexao));
    },
  };
}
