import { useState } from "react";
import { ErroApp, erroDaResposta } from "@/lib/erros";
import { lerData, mascararData } from "@/lib/perfil";
import { BackButton, BarraFixa, Button, DataField, FormField, Notice, Tela, useToast } from "@/ui";
import { salvarExameDigitado } from "./dados";
import {
  CAMPOS_EXTRAS,
  CAMPOS_OUTROS,
  CAMPOS_PRINCIPAIS,
  ERRO_DE_DATA,
  ERRO_DE_DATA_FUTURA,
  montarMedidas,
  type CampoDoFormulario,
  type ErrosDoFormulario,
} from "./logica";

const TODOS = [...CAMPOS_PRINCIPAIS, ...CAMPOS_OUTROS, ...CAMPOS_EXTRAS];

/** Erros do banco que pertencem a um campo da tela. */
const CAMPO_DO_ERRO: Record<string, string> = {
  data_exame_obrigatoria: "data",
  data_exame_invalida: "data",
  peso_obrigatorio: "peso_kg",
  aparelho_invalido: "aparelho",
};

/**
 * Digitar os valores do exame (Figma "Aluno · Avaliações", seção 4; regras 180, 182 e 184): o aluno
 * preenche o que tiver; só data e peso são obrigatórios. O exame já entra confirmado e não conta no
 * limite de leituras. O app calcula massa magra e % de água. Sem conexão, mantém o que foi digitado.
 */
export function DigitarPage({
  hoje,
  aoVoltar,
  aoSalvar = salvarExameDigitado,
  aoSalvo,
}: {
  /** "aaaa-mm-dd" no fuso do aluno: o exame não pode ser de depois de hoje. */
  hoje: string;
  aoVoltar: () => void;
  aoSalvar?: typeof salvarExameDigitado;
  aoSalvo: () => void;
}) {
  const mostrarToast = useToast();
  const [data, setData] = useState("");
  const [aparelho, setAparelho] = useState("");
  const [valores, setValores] = useState<Record<string, string>>({});
  const [erros, setErros] = useState<ErrosDoFormulario>({});
  const [maisMedidas, setMaisMedidas] = useState(false);
  const [semConexao, setSemConexao] = useState(false);
  const [salvando, setSalvando] = useState(false);

  const campo = (c: CampoDoFormulario) => (
    <FormField
      key={c.metrica}
      rotulo={c.rotulo}
      inputMode="decimal"
      autoComplete="off"
      placeholder="0,0"
      value={valores[c.metrica] ?? ""}
      erro={erros[c.metrica]}
      onChange={(e) => setValores((v) => ({ ...v, [c.metrica]: e.target.value }))}
    />
  );

  async function salvar() {
    setSemConexao(false);
    const proximos: ErrosDoFormulario = {};
    const iso = lerData(data);
    if (!iso) proximos["data"] = ERRO_DE_DATA;
    else if (iso > hoje || iso < "2000-01-01") proximos["data"] = ERRO_DE_DATA_FUTURA;
    // Só confere os extras se a pessoa abriu "Mais medidas"; fechados, os valores ficam guardados.
    const campos = maisMedidas ? TODOS : [...CAMPOS_PRINCIPAIS, ...CAMPOS_OUTROS];
    const { medidas, erros: errosDosNumeros } = montarMedidas(valores, campos);
    Object.assign(proximos, errosDosNumeros);
    setErros(proximos);
    if (Object.keys(proximos).length > 0) return;
    setSalvando(true);
    try {
      await aoSalvar({ data: iso!, aparelho, medidas });
    } catch (causa) {
      const erro = causa instanceof ErroApp ? causa : erroDaResposta(causa);
      const doCampo = CAMPO_DO_ERRO[erro.codigo];
      if (doCampo) setErros({ [doCampo]: erro.message });
      else if (erro.codigo === "sem_conexao") setSemConexao(true);
      else mostrarToast("error", erro.message);
      setSalvando(false);
      return;
    }
    mostrarToast("success", "Exame salvo.");
    aoSalvo();
  }

  return (
    <Tela barra="um" logo={false}>
      <form
        id="digitar-exame"
        noValidate
        className="flex flex-col gap-16"
        onSubmit={(e) => {
          e.preventDefault();
          void salvar();
        }}
      >
        <BackButton onClick={aoVoltar} />
        <header className="flex flex-col gap-8">
          <h1 className="text-title-screen">Digitar os valores</h1>
          <p className="text-body text-text-secondary">
            Preencha o que estiver no seu exame. Pode deixar em branco o que não tiver.
          </p>
        </header>
        {semConexao && (
          <Notice tom="neutral" titulo="Sem conexão">
            O que você digitou continua aqui. Salve de novo quando a conexão voltar.
          </Notice>
        )}
        <fieldset className="flex flex-col gap-16">
          <legend className="mb-8 text-overline text-text-secondary">Dados do exame</legend>
          <DataField
            rotulo="Data do exame"
            placeholder="dd/mm/aaaa"
            max={hoje}
            value={data}
            erro={erros["data"]}
            aoEscolherData={setData}
            onChange={(e) => setData(mascararData(e.target.value))}
          />
          <FormField
            rotulo="Aparelho (opcional)"
            placeholder="Ex.: InBody"
            maxLength={80}
            value={aparelho}
            erro={erros["aparelho"]}
            onChange={(e) => setAparelho(e.target.value)}
          />
        </fieldset>
        <fieldset className="flex flex-col gap-16">
          <legend className="mb-8 text-overline text-text-secondary">Composição corporal</legend>
          {CAMPOS_PRINCIPAIS.map(campo)}
        </fieldset>
        <fieldset className="flex flex-col gap-16">
          <legend className="mb-8 text-overline text-text-secondary">Outras medidas</legend>
          {CAMPOS_OUTROS.map(campo)}
        </fieldset>
        {maisMedidas ? (
          <fieldset className="flex flex-col gap-16">
            <legend className="mb-8 text-overline text-text-secondary">Mais medidas</legend>
            {CAMPOS_EXTRAS.map(campo)}
          </fieldset>
        ) : (
          <button
            type="button"
            onClick={() => setMaisMedidas(true)}
            className="flex w-full flex-col gap-2 rounded-tile bg-bg-surface p-16 text-left active:bg-bg-surface-raised"
          >
            <span className="text-body-strong text-text-primary">Mais medidas</span>
            <span className="text-caption text-text-secondary">
              IMC, proteína, minerais, massa por região e outras
            </span>
          </button>
        )}
        <p className="text-caption text-text-secondary">
          Data e peso são obrigatórios. O app calcula massa magra e % de água.
        </p>
      </form>
      <BarraFixa>
        <Button type="submit" form="digitar-exame" disabled={salvando}>
          Salvar exame
        </Button>
      </BarraFixa>
    </Tela>
  );
}
