import { zodResolver } from "@hookform/resolvers/zod";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { ErroApp, erroDaResposta } from "@/lib/erros";
import { email } from "@/lib/formularios";
import { rpc } from "@/lib/rpc";
import {
  ActiveWorkoutCard,
  BackButton,
  BarraFixa,
  Button,
  Chip,
  FormField,
  Notice,
  Tela,
  TextButton,
  useToast,
  type TomChip,
} from "@/ui";
import {
  CHIP_DO_ESTADO,
  CHIP_SEM_CONVITE,
  dataCurta,
  estadoDoConvite,
  textoDaRecusa,
  type AlunoComConvite,
  type EstadoVisivel,
} from "./conviteDoAluno";
import { AvisoDoAgendado } from "./AvisoDoAgendado";
import { DESTINOS } from "./destinosDoTreino";
import { MenuDoAluno } from "./MenuDoAluno";
import { ConviteGerado, type LinkDoConvite } from "./ConviteGerado";
import { textoDaEspera, useEnvioPorEmail } from "./envioPorEmail";

/** Texto de apoio do pendente (regra 142). */
const SEM_COPIAR_LINK =
  "O link só aparece quando é gerado: para pegar outro, toque em Reenviar convite (o anterior deixa de valer).";

/** Erros do reenvio que significam "este convite não vale mais": a área mostra o atual. */
const CONVITE_MUDOU = [
  "student_already_linked",
  "invite_used",
  "invite_replaced",
  "invite_already_sent", // regra 164: enviado noutra aba
];
/** Erros de "Corrigir e reenviar" que pertencem ao campo de e-mail. */
const ERRO_DO_EMAIL = ["email_invalid", "student_email_taken", "email_is_admin", "already_teacher"];

/** O que muda entre o convite de aluno (professor) e o de professor (administrador). */
export type Papel = "aluno" | "professor";
const POR_PAPEL = {
  aluno: {
    volta: "/professor",
    validade: "7 dias",
    pendente: "O aluno ainda não criou o acesso.",
    expirado: (nome: string) => `Gere um novo convite para ${nome} criar o acesso.`,
  },
  // Texto neutro quanto a gênero (regra 144): o nome no lugar do pronome.
  professor: {
    volta: "/admin",
    validade: "1 dia",
    pendente: "A pessoa ainda não ativou o acesso.",
    expirado: (nome: string) => `Gere um novo convite para ${nome} ativar o acesso.`,
  },
} as const;

/**
 * Aluno com convite, na visão do professor (regras 55, 58 e 102; Figma "Professor · Alunos",
 * seções 4 e 6): pendente, corrigir e-mail, expirado e recusado. Toda ação gera um link novo
 * (`reissue_invite`, o anterior deixa de valer) e abre "Convite gerado"; "Reenviar convite" e
 * "Corrigir e reenviar", com e-mail, já enviam o link novo (regra 140). Enviado há menos de 60 s,
 * "Reenviar convite" espera com contagem (regra 139; Figma seção 4, tela 4).
 * Pendente não tem "Copiar link": o banco só guarda o hash do token (regra 142). Não há estado
 * "já tem conta": o aluno com conta aparece como convite pendente (regra 143).
 */
export function AlunoComConvitePage({
  convite,
  ...props
}: AlunoComConvite & { agora?: Date; papel?: Papel }) {
  return convite ? <ComConvite convite={convite} {...props} /> : <SemConvite {...props} />;
}

type ComConviteProps = AlunoComConvite & {
  convite: NonNullable<AlunoComConvite["convite"]>;
  agora?: Date;
  papel?: Papel;
};

function ComConvite({
  aluno,
  convite,
  agora = new Date(),
  treino,
  papel = "aluno",
}: ComConviteProps) {
  const textos = POR_PAPEL[papel];
  const navegar = useNavigate();
  const mostrarToast = useToast();
  const [corrigindo, setCorrigindo] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [gerado, setGerado] = useState<Gerado>();
  const { restante } = useEnvioPorEmail(convite.email_sent_at);
  // A rota só abre esta tela com um estado visível (lerAlunoComConvite).
  const estado = estadoDoConvite(convite, agora) as EstadoVisivel;
  const voltar = () => navegar({ to: textos.volta });

  /** Gera o link novo. Erro do campo de e-mail volta para quem chamou; os demais viram toast. */
  async function reemitir(novoEmail?: string): Promise<ErroApp | undefined> {
    setEnviando(true);
    try {
      const resposta = (await rpc("reissue_invite", {
        p_invite_id: convite.id,
        ...(novoEmail ? { p_new_email: novoEmail } : {}),
      })) as { token: string };
      const comEmail = Boolean(novoEmail ?? aluno.email);
      setGerado({
        nome: aluno.nome,
        comEmail,
        token: resposta.token,
        papel,
        reenviado: estado === "pendente",
        enviarAoAbrir: estado === "pendente" && comEmail,
      });
    } catch (causa) {
      const erro = causa instanceof ErroApp ? causa : erroDaResposta(causa);
      setEnviando(false);
      if (novoEmail && ERRO_DO_EMAIL.includes(erro.codigo)) return erro;
      mostrarToast("error", erro.message);
      if (CONVITE_MUDOU.includes(erro.codigo)) void voltar();
    }
  }

  if (gerado) return <ConviteReemitido {...gerado} />;
  if (corrigindo && aluno.email) {
    return (
      <CorrigirEmail
        nome={aluno.nome}
        emailAtual={aluno.email}
        validade={textos.validade}
        enviando={enviando}
        aoVoltar={() => setCorrigindo(false)}
        aoCorrigir={reemitir}
      />
    );
  }

  const conteudo = {
    pendente: {
      titulo: `Convite válido até ${dataCurta(convite.expires_at)}`,
      texto: `Enviado em ${dataCurta(convite.created_at)}. ${textos.pendente}`,
      botao: "Reenviar convite",
    },
    expirado: {
      titulo: `Este convite expirou em ${dataCurta(convite.expires_at)}`,
      texto: `O link antigo não funciona mais. ${textos.expirado(aluno.nome)}`,
      botao: "Gerar novo convite",
    },
    recusado: {
      titulo: textoDaRecusa(convite),
      texto: "O link foi encerrado. Envie outro convite se quiser tentar de novo.", // regra 142
      botao: "Enviar novo convite",
    },
  }[estado];

  return (
    <Cabecalho
      nome={aluno.nome}
      chip={CHIP_DO_ESTADO[estado]}
      aoVoltar={voltar}
      menu={
        papel === "aluno" && <MenuExcluir alunoId={aluno.id} nome={aluno.nome} treino={treino} />
      }
      botao={{
        texto: estado === "pendente" ? textoDaEspera(restante, conteudo.botao) : conteudo.botao,
        aoTocar: () => void reemitir(),
        desabilitado: enviando || (estado === "pendente" && restante > 0),
      }}
    >
      <div className="flex flex-col items-start">
        <p className="text-body text-text-secondary">{aluno.email ?? "Sem e-mail no cadastro"}</p>
        {estado === "pendente" && aluno.email && (
          <TextButton onClick={() => setCorrigindo(true)}>Corrigir e-mail</TextButton>
        )}
      </div>
      <Notice tom="neutral" titulo={conteudo.titulo}>
        {conteudo.texto}
      </Notice>
      {estado === "pendente" && (
        <p className="text-caption text-text-secondary">{SEM_COPIAR_LINK}</p>
      )}
      {treino && <TreinoAntesDoAceite alunoId={aluno.id} treino={treino} />}
    </Cabecalho>
  );
}

/**
 * Aluno cadastrado e ainda não convidado (regra 164; Figma "Professor · Alunos", seção 9,
 * Convite do aluno · 8 e 9). "Enviar convite" gera o primeiro convite (7 dias a partir daqui) e
 * abre "Convite gerado", que envia por e-mail ou copia o link (regras 57 e 142). Mudar o e-mail
 * fica para depois (fora da #135): sem "Corrigir e-mail" aqui.
 */
function SemConvite({ aluno, treino }: Omit<AlunoComConvite, "convite">) {
  const navegar = useNavigate();
  const mostrarToast = useToast();
  const [enviando, setEnviando] = useState(false);
  const [gerado, setGerado] = useState<LinkDoConvite>();

  async function enviar() {
    setEnviando(true);
    try {
      const { token } = (await rpc("send_student_invite", { p_student_id: aluno.id })) as {
        token: string;
      };
      setGerado({ nome: aluno.nome, comEmail: Boolean(aluno.email), token });
    } catch (causa) {
      const erro = causa instanceof ErroApp ? causa : erroDaResposta(causa);
      setEnviando(false);
      mostrarToast("error", erro.message);
      if (CONVITE_MUDOU.includes(erro.codigo)) void navegar({ to: "/professor" });
    }
  }

  if (gerado) return <ConviteGerado {...gerado} />;

  return (
    <Cabecalho
      nome={aluno.nome}
      chip={CHIP_SEM_CONVITE}
      aoVoltar={() => void navegar({ to: "/professor" })}
      menu={<MenuExcluir alunoId={aluno.id} nome={aluno.nome} treino={treino} />}
      botao={{ texto: "Enviar convite", aoTocar: () => void enviar(), desabilitado: enviando }}
    >
      <p className="text-body text-text-secondary">{aluno.email ?? "Sem e-mail no cadastro"}</p>
      <Notice tom="neutral" titulo="Convite ainda não enviado">
        Monte o treino agora e envie o convite quando estiver pronto. O convite vale 7 dias a partir
        do envio.
      </Notice>
      {treino && <TreinoAntesDoAceite alunoId={aluno.id} treino={treino} />}
    </Cabecalho>
  );
}

/**
 * O treino montado antes do aceite, abaixo do convite (regras 122 e 153): cartão "Treino salvo" ou
 * o aviso do agendado e, em contorno, "Criar treino" ou "Editar treino" e "Agendar novo treino".
 */
function TreinoAntesDoAceite({
  alunoId,
  treino,
}: {
  alunoId: string;
  treino: NonNullable<AlunoComConvite["treino"]>;
}) {
  const navegar = useNavigate();
  return (
    <>
      {treino.cartao && <ActiveWorkoutCard rotulo="Treino salvo" {...treino.cartao} />}
      {treino.agendado && (
        <AvisoDoAgendado
          alunoId={alunoId}
          agendado={treino.agendado}
          temTreinoAtual={treino.cartao !== null}
        />
      )}
      {treino.acoes.map((acao) => (
        <Button
          key={acao}
          variante="secondary"
          onClick={() => void navegar(DESTINOS[acao](alunoId))}
        >
          {TEXTO_DA_ACAO[acao]}
        </Button>
      ))}
    </>
  );
}

const TEXTO_DA_ACAO = {
  criar: "Criar treino",
  editar: "Editar treino",
  agendar: "Agendar novo treino",
} as const;

/** "Excluir aluno" no "⋯" de quem ainda não aceitou o convite (regra 189). */
function MenuExcluir({
  alunoId,
  nome,
  treino,
}: {
  alunoId: string;
  nome: string;
  treino: AlunoComConvite["treino"];
}) {
  const comTreino = Boolean(treino && (treino.cartao || treino.agendado));
  return <MenuDoAluno alunoId={alunoId} nome={nome} acao="excluir" comTreino={comTreino} />;
}

type CabecalhoProps = {
  nome: string;
  chip: { tom: TomChip; texto: string };
  aoVoltar: () => void;
  /** O "⋯" à direita do voltar (regra 189); o convite de professor não tem. */
  menu?: ReactNode;
  botao: { texto: string; aoTocar: () => void; desabilitado: boolean };
  children: ReactNode;
};

/** Nome, chip, conteúdo e o botão principal no rodapé (Figma "Convite do aluno"). */
function Cabecalho({ nome, chip, aoVoltar, menu, botao, children }: CabecalhoProps) {
  return (
    <Tela barra="um">
      <div className="flex items-center justify-between">
        <BackButton onClick={aoVoltar} />
        {menu}
      </div>
      <div className="flex flex-col items-start gap-8">
        <h1 className="w-full truncate text-title-screen">{nome}</h1>
        <Chip tom={chip.tom}>{chip.texto}</Chip>
      </div>
      {children}
      <BarraFixa>
        <Button onClick={botao.aoTocar} disabled={botao.desabilitado}>
          {botao.texto}
        </Button>
      </BarraFixa>
    </Tela>
  );
}

const esquemaDoEmail = z.object({ email });

type CorrigirEmailProps = {
  nome: string;
  emailAtual: string;
  validade: string;
  enviando: boolean;
  aoVoltar: () => void;
  aoCorrigir: (email: string) => Promise<ErroApp | undefined>;
};

/** "Corrigir e-mail" (regra 58): o novo link vai para o e-mail corrigido; o anterior para. */
function CorrigirEmail({
  nome,
  emailAtual,
  validade,
  enviando,
  aoVoltar,
  aoCorrigir,
}: CorrigirEmailProps) {
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm({ resolver: zodResolver(esquemaDoEmail), defaultValues: { email: emailAtual } });

  async function corrigir(dados: z.infer<typeof esquemaDoEmail>) {
    const falha = await aoCorrigir(dados.email);
    if (falha) setError("email", { message: falha.message }, { shouldFocus: true });
  }

  return (
    <Cabecalho
      nome={nome}
      chip={CHIP_DO_ESTADO.pendente}
      aoVoltar={aoVoltar}
      botao={{
        texto: "Corrigir e reenviar",
        aoTocar: () => void handleSubmit(corrigir)(),
        desabilitado: enviando,
      }}
    >
      <FormField
        rotulo="E-mail do convite"
        tipo="email"
        inputMode="email"
        autoComplete="off"
        erro={errors.email?.message}
        {...register("email")}
      />
      <Notice tom="info" titulo="O link anterior deixa de valer">
        O novo link vale por {validade}. Confira o e-mail antes de reenviar.
      </Notice>
    </Cabecalho>
  );
}

type Gerado = LinkDoConvite & { reenviado: boolean; papel: Papel; enviarAoAbrir: boolean };

/**
 * "Convite gerado" depois do reenvio. Com e-mail, já envia e o toast é o do envio; sem e-mail,
 * toast "Convite reenviado." quando era um reenvio do pendente.
 */
function ConviteReemitido({ reenviado, ...link }: Gerado) {
  const mostrarToast = useToast();
  const avisar = reenviado && !link.enviarAoAbrir;
  useEffect(() => {
    if (avisar) mostrarToast("success", "Convite reenviado.");
  }, [avisar, mostrarToast]);
  return <ConviteGerado {...link} />;
}
