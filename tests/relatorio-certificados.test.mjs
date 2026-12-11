import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import ts from "typescript";
import { gerarCSVRelatorio } from "../src/lib/relatorios-exportacao.ts";

const modulo = (nome, dependencias = []) => {
  const fonte = readFileSync(new URL(`../src/lib/${nome}.ts`, import.meta.url), "utf8");
  let { outputText } = ts.transpileModule(fonte, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } });
  for (const dependencia of dependencias) outputText = outputText.replace(`"./${dependencia}"`, JSON.stringify(modulo(dependencia)));
  return `data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`;
};
const { montarRelatorioCertificados } = await import(modulo("relatorio-certificados", ["dashboard-analise", "relatorios-exportacao"]));

const agora = new Date("2026-10-10T12:00:00Z");
const nomes = {
  ana: "Ana Fictícia", bia: "Beatriz Fictícia", caio: "Caio Fictício",
  dora: "Dora Fictícia", eva: "Eva Fictícia", leo: "Léo Fictício",
};
const turma = (id, campos = {}) => ({ id, nome: "Turma A", curso_id: "curso", ...campos });
const matricula = (aluno, turmaId, campos = {}) => ({
  id: `${aluno}-${turmaId}`, aluno_id: aluno, curso_id: "curso", turma_id: turmaId,
  data_matricula: "2026-10-02", ...campos,
});
const chamada = (aluno, turmaId, quando, status = "presente") => ({
  id: `${aluno}-${turmaId}-${quando}`, aluno_id: aluno, turma_id: turmaId, curso_id: "curso", data_hora: quando, status,
});
const dados = {
  alunos: Object.entries(nomes).map(([id, nome_completo]) => ({ id, nome_completo, status_estudante: false })),
  cursos: [{ id: "curso", titulo: "Informática" }, { id: "outro", titulo: "Outro curso" }],
  turmas: [
    turma("recente", { criado_em: "2026-10-01", status: "ativa" }),
    turma("antiga", { criado_em: "2026-09-01", status: "encerrada", data_encerramento: "2026-10-07" }),
    turma("vazia", { nome: "Turma B" }),
    turma("outra", { curso_id: "outro" }),
  ],
  matriculas: [
    matricula("ana", "antiga", { encerrada_em: "2026-10-06" }), matricula("ana", "recente"),
    matricula("bia", "recente", { id: "bia-repetida" }), matricula("bia", "recente"),
    matricula("caio", "recente", { desistiu_em: "2026-10-05" }), matricula("dora", "recente"),
    matricula("eva", "outra", { curso_id: "outro" }),
  ],
  presencas: [
    chamada("ana", "antiga", "2026-10-02T12:00:00Z", "presença"),
    chamada("ana", "antiga", "2026-10-03T02:00:00Z", null), // mesma data na Bahia
    chamada("ana", "antiga", "2026-10-04T12:00:00Z"), chamada("ana", "antiga", "2026-10-06T12:00:00Z", "ausente"),
    chamada("ana", "antiga", "2026-10-01T12:00:00Z"), chamada("ana", "antiga", "2026-10-07T12:00:00Z"),
    chamada("ana", "recente", "2026-10-03T12:00:00Z", "falta"), chamada("ana", null, "2026-10-05T12:00:00Z"),
    chamada("bia", "recente", "2026-10-04T12:00:00Z"), chamada("bia", "recente", "2026-10-11T12:00:00Z", "falta"),
    chamada("caio", "recente", "2026-10-04T12:00:00Z"), chamada("dora", "recente", "2026-10-04T12:00:00Z", "desconhecido"),
    chamada("eva", "outra", "2026-10-04T12:00:00Z"), chamada("leo", "recente", "2026-10-04T12:00:00Z"),
  ],
  operadores: [],
};

test("relatório do curso separa turmas com o mesmo nome e exporta uma assinatura em branco por aprovado", () => {
  const relatorio = montarRelatorioCertificados(dados, "curso", "", 65, agora);
  assert.deepEqual(relatorio.tabelas.map(({ titulo }) => titulo), ["Turma A", "Turma A", "Turma B"]);
  assert.deepEqual(relatorio.tabelas.map(({ linhas }) => linhas), [[[nomes.ana, ""]], [[nomes.bia, ""]], []]);
  assert.deepEqual(relatorio.tabelas[0].colunas, ["Aluno", "Assinatura"]);
  assert.match(relatorio.tabelas[0].subtitulo, /Encerrada em 07\/10\/2026/);
  const csv = gerarCSVRelatorio(relatorio);
  assert.match(csv, /"Aluno";"Assinatura"/);
  assert.match(csv, /Turma A · Criada em 01\/09\/2026.*"Ana Fictícia";""/);
  assert.match(csv, /Turma A · Criada em 01\/10\/2026.*"Beatriz Fictícia";""/);
});

test("turma individual usa a frequência exata e respeita o vínculo histórico", () => {
  const linhas = (minimo) => montarRelatorioCertificados(dados, "curso", "antiga", minimo, agora).tabelas.map((tabela) => tabela.linhas);
  assert.deepEqual(linhas(66.66), [[[nomes.ana, ""]]]);
  assert.deepEqual(linhas(66.67), [[]]);
  assert.equal(montarRelatorioCertificados(dados, "curso", "outra", 65, agora), null);
  assert.equal(montarRelatorioCertificados(dados, "curso", "", 0, agora), null);
  assert.equal(montarRelatorioCertificados(dados, "curso", "", 101, agora), null);
});
