/**
 * lib/supabaseCliente.js
 *
 * Cliente Supabase do app, configurado por variáveis de ambiente (arquivo .env,
 * fora do git — ver .env.example). A chave "anon"/publishable é pública por
 * natureza: quem protege os dados é o login + RLS do banco (supabase/schema.sql).
 *
 * Sem configuração, `clienteSupabase` é null e o app roda em modo local
 * (localStorage, sem login) — é o modo dos testes e do desenvolvimento.
 */
import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const chave = import.meta.env.VITE_SUPABASE_ANON_KEY;

/** Domínio completado quando se digita só o usuário no login (ex: "fulano" -> "fulano@exemplo.com"). */
export const DOMINIO_LOGIN = import.meta.env.VITE_DOMINIO_LOGIN || "";

export const clienteSupabase = url && chave ? createClient(url, chave) : null;
