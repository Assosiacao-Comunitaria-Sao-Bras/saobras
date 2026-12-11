import { consolidarChamadas, diaDashboard, statusPresencaDashboard, type DadosDashboard, type TurmaDashboard } from "./dashboard-analise";
import { dataBrasil, type RelatorioExportacao } from "./relatorios-exportacao";

export const METODOLOGIA_CERTIFICADOS = "Frequência = presenças ÷ (presenças + faltas) registradas na turma durante a matrícula. A lista inclui alunos com chamadas válidas, sem desistência no vínculo considerado e que atingiram a frequência mínima.";

export function identificarTurma(turma: TurmaDashboard) {
  const criada = turma.criado_em && diaDashboard(turma.criado_em);
  const encerrada = turma.data_encerramento && diaDashboard(turma.data_encerramento);
  return [
    turma.turno,
    turma.horario,
    criada && `Criada em ${dataBrasil(criada)}`,
    encerrada && `Encerrada em ${dataBrasil(encerrada)}`,
    turma.status === "ativa" && "Em andamento",
  ].filter(Boolean).join(" · ");
}

export function turmasDoCurso(dados: DadosDashboard, cursoId: string) {
  return dados.turmas.filter((turma) => turma.curso_id === cursoId).sort((a, b) =>
    a.nome.localeCompare(b.nome, "pt-BR") || (a.criado_em ?? "").localeCompare(b.criado_em ?? "") || a.id.localeCompare(b.id));
}

export function montarRelatorioCertificados(
  dados: DadosDashboard,
  cursoId: string,
  turmaId: string,
  frequenciaMinima: number,
  agora: Date,
): RelatorioExportacao | null {
  const curso = dados.cursos.find(({ id }) => id === cursoId);
  if (!curso || !Number.isFinite(frequenciaMinima) || frequenciaMinima <= 0 || frequenciaMinima > 100) return null;

  const turmas = turmasDoCurso(dados, cursoId).filter(({ id }) => !turmaId || id === turmaId);
  if (!turmas.length) return null;

  const turmasSelecionadas = new Map(turmas.map((turma) => [turma.id, {
    fim: turma.data_encerramento ? diaDashboard(turma.data_encerramento) : "",
    alunos: new Map<string, { periodos: { inicio: string; fim: string }[]; presencas: number; faltas: number }>(),
  }]));
  const nomes = new Map(dados.alunos.map((aluno) => [aluno.id, aluno.nome_completo]));
  for (const matricula of dados.matriculas) {
    const turma = turmasSelecionadas.get(matricula.turma_id ?? "");
    if (!turma || matricula.desistiu_em || !nomes.has(matricula.aluno_id)) continue;
    const aluno = turma.alunos.get(matricula.aluno_id) ?? { periodos: [], presencas: 0, faltas: 0 };
    aluno.periodos.push({
      inicio: matricula.data_matricula ? diaDashboard(matricula.data_matricula) : "",
      fim: matricula.encerrada_em ? diaDashboard(matricula.encerrada_em) : "",
    });
    turma.alunos.set(matricula.aluno_id, aluno);
  }

  const registros = dados.presencas.filter((registro) => turmasSelecionadas.has(registro.turma_id ?? ""));
  const chamadas = consolidarChamadas(registros, agora, () => true);
  for (const { registro, dia } of chamadas) {
    const turma = turmasSelecionadas.get(registro.turma_id ?? "");
    const aluno = turma?.alunos.get(registro.aluno_id);
    if (!aluno || (turma?.fim && dia > turma.fim) || !aluno.periodos.some(({ inicio, fim }) =>
      (!inicio || dia >= inicio) && (!fim || dia <= fim))) continue;
    const status = statusPresencaDashboard(registro.status);
    if (status === "presente") aluno.presencas++;
    if (status === "falta") aluno.faltas++;
  }

  return {
    tipo: "certificados",
    titulo: `Entrega de certificados — ${curso.titulo}`,
    emitidoEm: agora.toISOString(),
    filtros: [
      `Curso: ${curso.titulo}`,
      turmaId ? `Turma: ${turmas[0].nome}` : "Turmas: todas as cadastradas no curso",
      `Frequência mínima para aprovação: ${frequenciaMinima.toLocaleString("pt-BR", { maximumFractionDigits: 20 })}%`,
    ],
    metodologia: METODOLOGIA_CERTIFICADOS,
    orientacao: "portrait",
    graficos: [],
    tabelas: turmas.map((turma) => {
      const aprovados: string[] = [];
      for (const [id, aluno] of turmasSelecionadas.get(turma.id)!.alunos) {
        const total = aluno.presencas + aluno.faltas;
        if (total && aluno.presencas * 100 / total >= frequenciaMinima) aprovados.push(nomes.get(id)!);
      }
      return {
        titulo: turma.nome,
        subtitulo: identificarTurma(turma),
        colunas: ["Aluno", "Assinatura"],
        linhas: aprovados.sort((a, b) => a.localeCompare(b, "pt-BR")).map((nome) => [nome, ""]),
      };
    }),
  };
}
