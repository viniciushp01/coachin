/**
 * Edge Function `extrair-bioimpedancia`: liga a lógica de extrair.ts ao Supabase e à API da
 * Anthropic. Exige sessão (verify_jwt = true): o banco reserva a leitura e cria o rascunho como
 * o aluno, com o JWT do app. Recebe o arquivo (PDF ou imagem) no corpo; ele é lido e descartado
 * (regra 179). Segredo só do ambiente: ANTHROPIC_API_KEY. Nada do exame vai para o log.
 */
import { createClient } from "npm:@supabase/supabase-js@2";
import { extractText, getDocumentProxy } from "npm:unpdf";
import { CORS, json } from "../_shared/http.ts";
import {
  ErroExtracao,
  extrairBioimpedancia,
  TAMANHO_MAXIMO,
} from "./extrair.ts";
import { lerExame } from "./ia.ts";

const URL_SUPABASE = Deno.env.get("SUPABASE_URL")!;

/** Chaves novas (`SUPABASE_*_KEYS`, JSON por nome) com as antigas como reserva. */
function chave(novas: string, antiga: string): string {
  const j = Deno.env.get(novas);
  if (j) return JSON.parse(j).default;
  return Deno.env.get(antiga)!;
}
const CHAVE_PUBLICA = chave("SUPABASE_PUBLISHABLE_KEYS", "SUPABASE_ANON_KEY");
const SEM_SESSAO = { persistSession: false, autoRefreshToken: false };

async function textoDoPdf(bytes: Uint8Array): Promise<string> {
  const pdf = await getDocumentProxy(new Uint8Array(bytes));
  const { text } = await extractText(pdf, { mergePages: true });
  return text;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "invalid_arguments" }, 405);
  try {
    // Recusa antes de ler o corpo inteiro (e sem gastar cota).
    const tamanho = Number(req.headers.get("content-length") ?? "0");
    if (tamanho > TAMANHO_MAXIMO) {
      throw new ErroExtracao("arquivo_invalido", 400);
    }
    const bytes = new Uint8Array(await req.arrayBuffer());

    const comoQuemChama = createClient(URL_SUPABASE, CHAVE_PUBLICA, {
      auth: SEM_SESSAO,
      global: {
        headers: { Authorization: req.headers.get("Authorization") ?? "" },
      },
    });
    const r = await extrairBioimpedancia(bytes, {
      async reservar() {
        const { error } = await comoQuemChama.rpc("reservar_leitura_avaliacao");
        if (error) throw new Error(error.message);
      },
      textoDoPdf,
      lerExame,
      async criarRascunho(p) {
        const { data, error } = await comoQuemChama.rpc(
          "criar_rascunho_avaliacao",
          p,
        );
        if (error) throw new Error(error.message);
        return data as string;
      },
    });
    return json(r);
  } catch (e) {
    if (e instanceof ErroExtracao) return json({ error: e.codigo }, e.status);
    console.error("erro_inesperado", e instanceof Error ? e.name : "erro");
    return json({ error: "erro_desconhecido" }, 500);
  }
});
