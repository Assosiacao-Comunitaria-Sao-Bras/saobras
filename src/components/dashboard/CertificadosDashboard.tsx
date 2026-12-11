"use client";

import { useMemo, useState } from "react";
import { GraduationCap } from "lucide-react";
import type { DadosDashboard } from "@/lib/dashboard-analise";
import { identificarTurma, montarRelatorioCertificados, turmasDoCurso } from "@/lib/relatorio-certificados";
import { RelatorioDashboard } from "./RelatorioDashboard";

export function CertificadosDashboard({ dados, indisponivel }: { dados: DadosDashboard | null; indisponivel: boolean }) {
  const [cursoId, setCursoId] = useState("");
  const [turmaId, setTurmaId] = useState("");
  const [minimo, setMinimo] = useState("");
  const frequenciaMinima = Number(minimo);
  const cursos = useMemo(() => [...(dados?.cursos ?? [])].sort((a, b) => a.titulo.localeCompare(b.titulo, "pt-BR")), [dados]);
  const turmas = useMemo(() => dados ? turmasDoCurso(dados, cursoId) : [], [dados, cursoId]);
  const relatorio = useMemo(() => dados && !indisponivel
    ? montarRelatorioCertificados(dados, cursoId, turmaId, frequenciaMinima, new Date())
    : null, [dados, indisponivel, cursoId, turmaId, frequenciaMinima]);

  let mensagemPrevia = "Selecione o curso e informe a frequência mínima para aprovação.";
  if (cursoId && !turmas.length) mensagemPrevia = "Este curso ainda não tem turmas cadastradas.";
  else if (minimo && !relatorio) mensagemPrevia = "Selecione o curso e informe uma frequência acima de 0% e de até 100%.";

  return <RelatorioDashboard
    relatorio={relatorio}
    indisponivel={indisponivel}
    mensagemPrevia={mensagemPrevia}
    campos={<>
      <div className="bi-report-heading">
        <GraduationCap size={20} />
        <div><h2>Entrega de certificados</h2><p>Liste os aprovados por frequência e imprima a folha de assinaturas de cada turma.</p></div>
      </div>
      <label className="bi-report-field">Curso
        <select required value={cursoId} disabled={indisponivel} onChange={(event) => { setCursoId(event.target.value); setTurmaId(""); }}>
          <option value="">Selecione um curso</option>
          {cursos.map((curso) => <option key={curso.id} value={curso.id}>{curso.titulo}</option>)}
        </select>
      </label>
      <label className="bi-report-field">Turma
        <select value={turmaId} disabled={indisponivel || !turmas.length} onChange={(event) => setTurmaId(event.target.value)}>
          <option value="">Todas as turmas do curso</option>
          {turmas.map((turma) => <option key={turma.id} value={turma.id}>{[turma.nome, identificarTurma(turma)].filter(Boolean).join(" · ")}</option>)}
        </select>
      </label>
      <label className="bi-report-field">Frequência mínima para aprovação (%)
        <input type="number" inputMode="decimal" min="0" max="100" step="any" required value={minimo}
          onChange={(event) => setMinimo(event.target.value)} aria-invalid={!!minimo && (frequenciaMinima <= 0 || frequenciaMinima > 100)} />
      </label>
    </>}
  />;
}
