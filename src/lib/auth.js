/**
 * lib/auth.js
 *
 * Regras puras do login. A autenticação em si é do Supabase Auth (ver
 * AuthContext.jsx): nenhuma senha nem hash fica no código.
 */

export const MAX_TENTATIVAS = 5;
export const BLOQUEIO_MS = 30_000;

/**
 * Converte o que foi digitado no campo "Usuário" no e-mail da conta.
 * "fulano" + domínio "exemplo.com" -> "fulano@exemplo.com"; um e-mail
 * completo passa direto.
 */
export function paraEmail(usuario, dominio) {
  const limpo = String(usuario ?? "").trim().toLowerCase();
  if (!limpo || limpo.includes("@") || !dominio) return limpo;
  return `${limpo}@${dominio}`;
}

/** Nome curto para exibir (parte antes do @). */
export function nomeExibicao(email) {
  return String(email ?? "").split("@")[0];
}

/** Traduz o erro do Supabase Auth numa mensagem para a tela de login. */
export function mensagemErroLogin(erro) {
  const codigo = erro?.code ?? "";
  if (codigo === "invalid_credentials" || /invalid login credentials/i.test(erro?.message ?? "")) {
    return "Usuário ou senha inválidos.";
  }
  if (codigo === "over_request_rate_limit" || erro?.status === 429) {
    return "Muitas tentativas. Aguarde um pouco e tente de novo.";
  }
  if (erro?.name === "AuthRetryableFetchError" || /fetch|network/i.test(erro?.message ?? "")) {
    return "Sem conexão com o servidor. Verifique a internet.";
  }
  return `Não foi possível entrar: ${erro?.message ?? "erro desconhecido"}`;
}

/* ---------- Bloqueio após tentativas falhas (puro) ---------- */

export const TENTATIVAS_INICIAL = Object.freeze({ falhas: 0, bloqueadoAte: 0 });

export function registrarFalha(estado, agora) {
  const falhas = estado.falhas + 1;
  if (falhas >= MAX_TENTATIVAS) return { falhas: 0, bloqueadoAte: agora + BLOQUEIO_MS };
  return { falhas, bloqueadoAte: estado.bloqueadoAte };
}

export function segundosBloqueado(estado, agora) {
  return Math.max(0, Math.ceil((estado.bloqueadoAte - agora) / 1000));
}
