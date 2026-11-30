/**
 * Chave da leitura do exame por IA (regras 178 a 184). Desligada por decisão do Vinicius em
 * 30/11/2026: nada de custo com IA por enquanto, então o aluno só digita os valores e o app não
 * chama `reservar_leitura_avaliacao`, `criar_rascunho_avaliacao` nem a Edge Function
 * `extrair-bioimpedancia`. Ligar exige as telas de envio, leitura e revisão do rascunho (Figma
 * "Aluno · Avaliações", seções 2 e 5) e o deploy da função (WORKFLOW, seção 10).
 */
export const LEITURA_POR_IA: boolean = false;
