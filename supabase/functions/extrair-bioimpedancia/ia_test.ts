/**
 * Teste opt-in com a API real da Anthropic: só roda com `ANTHROPIC_API_KEY` no ambiente e com
 * `--allow-env --allow-net` (gasta uns centavos). Sem a chave, é ignorado.
 *   ANTHROPIC_API_KEY=... deno test --allow-env --allow-net extrair-bioimpedancia/ia_test.ts
 * O texto abaixo é o exame de referência já anonimizado (sem o nome da pessoa).
 */
import { assertEquals } from "jsr:@std/assert@1";
import { montarParametros } from "./extrair.ts";
import { FERRAMENTA_EXAME } from "./ia.ts";

function temChave(): boolean {
  try {
    return !!Deno.env.get("ANTHROPIC_API_KEY");
  } catch {
    return false;
  }
}

const TEXTO_ANONIMIZADO = `InBody 270
ID: ---   Altura: 158cm   Idade: 30   Sexo: Feminino   Data/Hora do teste: 14.09.2026 08:15
Análise da composição corporal
Água corporal total (L) 30,8 (26,7 ~ 32,6)
Proteínas (kg) 8,3 (7,2 ~ 8,7)
Minerais (kg) 3,0 (2,4 ~ 3,0)
Massa de gordura corporal (kg) 22,9 (10,5 ~ 16,8)
Peso (kg) 65,1 (44,6 ~ 60,3)
Análise músculo-gordura
Massa muscular esquelética (kg) 23,0
Massa de gordura corporal (kg) 22,9
Análise de obesidade
IMC (kg/m²) 26,1
PGC (%) 35,2
Análise segmentar - massa magra (kg): Braço direito 2,13  Braço esquerdo 2,05  Tronco 18,76  Perna direita 6,11  Perna esquerda 5,99
Análise segmentar - gordura (kg): Braço direito 1,60  Braço esquerdo 1,60  Tronco 11,70  Perna direita 3,40  Perna esquerda 3,40
Pontuação InBody 71/100
Peso ideal 54,8 kg
Controle de peso -10,3 kg  Controle de gordura -10,3 kg  Controle muscular 0,0 kg
Taxa metabólica basal 1281 kcal
Relação cintura-quadril 0,90 (0,75 ~ 0,85)
Nível de gordura visceral 10 (1 ~ 9)
Grau de obesidade 124 % (90 ~ 110)`;

Deno.test({
  name: "API real: o exame anonimizado volta com os números de referência",
  ignore: !temChave(),
  fn: async () => {
    const { lerExame } = await import("./ia.ts");
    const p = montarParametros(await lerExame({ texto: TEXTO_ANONIMIZADO }));
    const v = (k: string) => p.p_medidas.find((x) => x.metrica === k)?.valor;
    assertEquals(p.p_data_exame, "2026-09-14");
    assertEquals(p.p_altura_cm, 158);
    assertEquals(v("peso_kg"), 65.1);
    assertEquals(v("gordura_pct"), 35.2);
    assertEquals(v("massa_gordura_kg"), 22.9);
    assertEquals(v("agua_total_l"), 30.8);
    assertEquals(v("tmb_kcal"), 1281);
    assertEquals(v("gordura_visceral"), 10);
    assertEquals(v("controle_peso_kg"), -10.3);
    assertEquals(v("massa_magra_tronco_kg"), 18.76);
    assertEquals(v("gordura_perna_esq_kg"), 3.4);
  },
});

Deno.test("a ferramenta lista as 30 métricas e não aceita campos a mais", () => {
  const s = FERRAMENTA_EXAME.input_schema;
  assertEquals(s.additionalProperties, false);
  assertEquals(s.properties.medidas.items.properties.metrica.enum.length, 30);
});
