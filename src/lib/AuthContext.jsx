import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import {
  paraEmail,
  nomeExibicao,
  mensagemErroLogin,
  registrarFalha,
  segundosBloqueado,
  TENTATIVAS_INICIAL,
} from "./auth";
import { clienteSupabase, DOMINIO_LOGIN } from "./supabaseCliente";
import { descarregarNuvem, avisarErroNuvem } from "./storage";

const AuthContext = createContext(null);

/**
 * Sessão do Supabase Auth. Com `cliente` null (Supabase não configurado) o app
 * roda em modo local, sem login.
 *
 * Valor do contexto:
 *  - modo: "local" | "nuvem"
 *  - carregando: verificando a sessão salva (só no modo nuvem)
 *  - sessao: sessão do Supabase ou null
 *  - usuario: nome curto para exibir, ou null
 *  - entrar(usuario, senha) -> { ok, erro? }
 *  - sair()
 */
export function AuthProvider({ children, cliente = clienteSupabase, dominio = DOMINIO_LOGIN }) {
  const [sessao, setSessao] = useState(null);
  const [carregando, setCarregando] = useState(Boolean(cliente));
  const tentativas = useRef(TENTATIVAS_INICIAL);

  useEffect(() => {
    if (!cliente) return undefined;
    let ativo = true;
    cliente.auth
      .getSession()
      .then(({ data }) => ativo && setSessao(data?.session ?? null))
      .catch(() => ativo && setSessao(null))
      .finally(() => ativo && setCarregando(false));
    const { data } = cliente.auth.onAuthStateChange((_evento, novaSessao) => {
      setSessao(novaSessao ?? null);
      setCarregando(false);
    });
    return () => {
      ativo = false;
      data?.subscription?.unsubscribe();
    };
  }, [cliente]);

  const entrar = useCallback(
    async (nome, senha) => {
      if (!cliente) return { ok: false, erro: "Login indisponível: Supabase não configurado." };
      const espera = segundosBloqueado(tentativas.current, Date.now());
      if (espera > 0) return { ok: false, erro: `Muitas tentativas. Aguarde ${espera}s.` };

      let erro = null;
      try {
        const resultado = await cliente.auth.signInWithPassword({ email: paraEmail(nome, dominio), password: senha });
        erro = resultado.error;
      } catch (e) {
        erro = e;
      }

      if (erro) {
        const credencialErrada = mensagemErroLogin(erro) === "Usuário ou senha inválidos.";
        if (credencialErrada) tentativas.current = registrarFalha(tentativas.current, Date.now());
        const bloqueio = segundosBloqueado(tentativas.current, Date.now());
        return { ok: false, erro: bloqueio > 0 ? `Muitas tentativas. Aguarde ${bloqueio}s.` : mensagemErroLogin(erro) };
      }

      tentativas.current = TENTATIVAS_INICIAL;
      return { ok: true };
    },
    [cliente, dominio]
  );

  /** Sai só depois de salvar o que estava na fila; se algo falhou, não sai (a alteração se perderia). */
  const sair = useCallback(async () => {
    if (!cliente) return { ok: true };
    const tudoSalvo = await descarregarNuvem();
    if (!tudoSalvo) {
      const erro = "Há alterações que ainda não foram salvas na nuvem. Verifique a internet e tente sair de novo.";
      avisarErroNuvem(erro); // aparece no rodapé da sidebar
      return { ok: false, erro };
    }
    await cliente.auth.signOut();
    return { ok: true };
  }, [cliente]);

  const valor = useMemo(
    () => ({
      modo: cliente ? "nuvem" : "local",
      cliente,
      carregando,
      sessao,
      usuario: sessao ? nomeExibicao(sessao.user?.email) : null,
      entrar,
      sair,
    }),
    [cliente, carregando, sessao, entrar, sair]
  );
  return <AuthContext.Provider value={valor}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth precisa estar dentro de <AuthProvider>");
  return ctx;
}
