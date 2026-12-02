import { Button, Sheet } from "@/ui";
import type { ConfirmacaoDaTroca } from "./trocaDoTreino";

type FolhaTrocarTreinoProps = {
  confirmacao: ConfirmacaoDaTroca | null;
  aoConfirmar: () => void;
  aoMudarData: () => void;
  aoFechar: () => void;
};

/**
 * "Trocar o treino antes do fim?" ou "Trocar o treino agora?" (regra 187; Figma "Professor ·
 * Treino", seção 8, "Agendar novo treino · 2 e 3"). Fechar não salva nada (regra 160).
 */
export function FolhaTrocarTreino({
  confirmacao,
  aoConfirmar,
  aoMudarData,
  aoFechar,
}: FolhaTrocarTreinoProps) {
  return (
    <Sheet
      aberta={confirmacao !== null}
      aoFechar={aoFechar}
      titulo={confirmacao?.titulo ?? ""}
      acoes={
        <>
          <Button onClick={aoConfirmar}>{confirmacao?.confirmar}</Button>
          <Button variante="secondary" onClick={aoMudarData}>
            Voltar e mudar a data
          </Button>
        </>
      }
    >
      <p className="text-body text-text-secondary">{confirmacao?.texto}</p>
    </Sheet>
  );
}
