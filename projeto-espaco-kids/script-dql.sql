USE kidsDB;

-- =========================================================================
-- CONSULTAS INICIAIS DO SISTEMA (OPERAÇÃO E EMERGÊNCIA)
-- =========================================================================

-- Consulta 1: Crianças presentes com responsável principal, alergias e necessidades
SELECT
    p.pulseira_identificacao AS pulseira,
    c.nome AS crianca,
    TIMESTAMPDIFF(YEAR, c.data_nascimento, CURDATE()) AS idade,
    e.nome_evento AS evento,
    r.nome AS responsavel_principal,
    cr.parentesco,
    GROUP_CONCAT(DISTINCT rt.telefone SEPARATOR ' | ') AS telefones,
    COALESCE(GROUP_CONCAT(DISTINCT a.descricao SEPARATOR ', '), 'Nenhuma') AS alergias,
    COALESCE(GROUP_CONCAT(DISTINCT ne.descricao SEPARATOR ', '), 'Nenhuma') AS necessidades_especiais,
    p.data_hora_entrada AS entrada
FROM presenca_espaco_kids p
INNER JOIN eventos e ON p.id_evento = e.id_evento
INNER JOIN criancas c ON p.id_crianca = c.id_crianca
INNER JOIN criancas_responsaveis cr ON c.id_crianca = cr.id_crianca AND cr.is_principal = TRUE
INNER JOIN responsaveis r ON cr.id_responsavel = r.id_responsavel
LEFT JOIN responsaveis_telefones rt ON r.id_responsavel = rt.id_responsavel
LEFT JOIN criancas_alergias ca ON c.id_crianca = ca.id_crianca
LEFT JOIN alergias a ON ca.id_alergia = a.id_alergia
LEFT JOIN criancas_necessidades cn ON c.id_crianca = cn.id_crianca
LEFT JOIN necessidades_especiais ne ON cn.id_necessidade = ne.id_necessidade
WHERE p.status = 'PRESENTE'
GROUP BY
    p.id_presenca, p.pulseira_identificacao, c.nome, c.data_nascimento,
    e.nome_evento, r.nome, cr.parentesco, p.data_hora_entrada
ORDER BY p.data_hora_entrada ASC;

-- Consulta 2: Responsáveis autorizados para retirada das crianças presentes no evento
SELECT
    p.pulseira_identificacao AS pulseira,
    c.nome AS crianca,
    r_ent.nome AS quem_fez_checkin,
    r_aut.nome AS responsavel_autorizado,
    cr.parentesco,
    GROUP_CONCAT(DISTINCT CONCAT(rt.tipo, ': ', rt.telefone) SEPARATOR ' | ') AS contatos,
    GROUP_CONCAT(DISTINCT re.email SEPARATOR ' | ') AS emails
FROM presenca_espaco_kids p
INNER JOIN criancas c ON p.id_crianca = c.id_crianca
INNER JOIN responsaveis r_ent ON p.id_responsavel_entrada = r_ent.id_responsavel
INNER JOIN criancas_responsaveis cr ON c.id_crianca = cr.id_crianca
INNER JOIN responsaveis r_aut ON cr.id_responsavel = r_aut.id_responsavel
LEFT JOIN responsaveis_telefones rt ON r_aut.id_responsavel = rt.id_responsavel
LEFT JOIN responsaveis_emails re ON r_aut.id_responsavel = re.id_responsavel
WHERE p.status = 'PRESENTE'
  AND p.id_evento = 1
GROUP BY
    p.id_presenca, p.pulseira_identificacao, c.nome,
    r_ent.nome, r_aut.nome, cr.parentesco, cr.is_principal
ORDER BY c.nome, cr.is_principal DESC;

-- Consulta 3: Alerta rápido de alergias para crianças presentes
SELECT
    p.pulseira_identificacao AS pulseira,
    c.nome AS crianca,
    c.tipo_sanguineo,
    a.descricao AS alergia,
    ca.observacao AS detalhe_alergia,
    r.nome AS responsavel_principal,
    rt.telefone AS telefone_contato
FROM presenca_espaco_kids p
INNER JOIN criancas c ON p.id_crianca = c.id_crianca
INNER JOIN criancas_alergias ca ON c.id_crianca = ca.id_crianca
INNER JOIN alergias a ON ca.id_alergia = a.id_alergia
INNER JOIN criancas_responsaveis cr ON c.id_crianca = cr.id_crianca AND cr.is_principal = TRUE
INNER JOIN responsaveis r ON cr.id_responsavel = r.id_responsavel
LEFT JOIN responsaveis_telefones rt ON r.id_responsavel = rt.id_responsavel AND rt.tipo = 'WHATSAPP'
WHERE p.status = 'PRESENTE'
ORDER BY c.nome, a.descricao;

-- =========================================================================
-- INVESTIGAÇÃO PARA SANEAMENTO (UPDATES)
-- =========================================================================

-- 1 e 2) Localizar eventos que precisam ter status_evento, capacidade_maxima e local atualizados
SELECT id_evento, nome_evento, local, status_evento, capacidade_maxima
FROM eventos
WHERE status_evento = 'PLANEJADO';
-- Resultado encontrado:
-- id_evento=1 | nome_evento='Retiro de Famílias 2026' | local='Centro de Evangelização - Tirol' | status_evento='PLANEJADO' | capacidade_maxima=30
-- id_evento=2 | nome_evento='Noite de Louvor Kids' | local='Espaço Kids Principal' | status_evento='PLANEJADO' | capacidade_maxima=30

-- 3, 4 e 5) Localizar crianças com observações médicas ou vínculo Shalom desatualizados
SELECT id_crianca, nome, tipo_sanguineo, observacoes_medicas, shalom, ativo
FROM criancas
WHERE id_crianca IN (1, 2, 3);
-- Resultado encontrado:
-- id_crianca=1 | nome='Lucas Silva'    | tipo_sanguineo='O+' | observacoes_medicas='Nenhuma observação adicional.'      | shalom='Obra - Grupo de Oração' | ativo=1
-- id_crianca=2 | nome='Sofia Silva'    | tipo_sanguineo='A+' | observacoes_medicas='Usa inalador se tiver crise de asma.' | shalom='Obra - Grupo de Oração' | ativo=1
-- id_crianca=3 | nome='Pedro Oliveira' | tipo_sanguineo='B-' | observacoes_medicas='Muito sensível a barulhos altos.'     | shalom='Não é do Shalom'        | ativo=1

-- 6 e 7) Localizar responsáveis para atualização de complemento de endereço
SELECT id_responsavel, nome, cep, numero, complemento
FROM responsaveis
WHERE id_responsavel IN (1, 3);
-- Resultado encontrado:
-- id_responsavel=1 | nome='Ana Carolina Silva' | cep='59080-100' | numero='120' | complemento='Apto 302'
-- id_responsavel=3 | nome='Mariana Oliveira'   | cep='59020-200' | numero='455' | complemento='Casa B'

-- 8) Localizar registro de presença em aberto para correção de observação de turno
SELECT id_presenca, id_evento, id_crianca, status, pulseira_identificacao, observacoes_turno
FROM presenca_espaco_kids
WHERE status = 'PRESENTE' AND pulseira_identificacao = 'VERDE-003';
-- Resultado encontrado:
-- id_presenca=3 | id_evento=1 | id_crianca=3 | status='PRESENTE' | pulseira_identificacao='VERDE-003' | observacoes_turno='Trouxe abafador na mochila'

-- =========================================================================
-- INVESTIGAÇÃO PARA EXPURGO (DELETES)
-- =========================================================================

-- Registro 1: Alergia de catálogo ('Picada de inseto') sem uso em criancas_alergias
SELECT a.id_alergia, a.descricao, COUNT(ca.id_crianca) AS total_vinculos
FROM alergias a
LEFT JOIN criancas_alergias ca ON a.id_alergia = ca.id_alergia
WHERE a.descricao = 'Picada de inseto'
GROUP BY a.id_alergia, a.descricao;
-- Resultado encontrado:
-- id_alergia=4 | descricao='Picada de inseto' | total_vinculos=0
-- Ordem de exclusão: Sem dependências em tabela filha. Pode excluir direto de alergias.

-- Registros 2 e 3: Necessidades especiais cadastradas no catálogo sem nenhuma criança vinculada
SELECT ne.id_necessidade, ne.descricao, COUNT(cn.id_crianca) AS total_vinculos
FROM necessidades_especiais ne
LEFT JOIN criancas_necessidades cn ON ne.id_necessidade = cn.id_necessidade
GROUP BY ne.id_necessidade, ne.descricao
HAVING total_vinculos = 0;
-- Resultado encontrado:
-- id_necessidade=2 | descricao='TDAH'        | total_vinculos=0
-- id_necessidade=3 | descricao='Baixa visão' | total_vinculos=0
-- Ordem de exclusão: Sem dependências em tabela filha. Podem ser excluídos direto de necessidades_especiais.

-- =========================================================================
-- ETAPA 3: RELATÓRIOS GERENCIAIS E ANÁLISES CRUZADAS
-- =========================================================================

-- 3.1. Relatório de Cruzamento Completo (INNER JOIN + ORDER BY)
-- Pergunta de negócio: Qual o histórico consolidado de presenças no Espaço Kids,
-- exibindo o evento, a criança, a pulseira, o responsável pela entrada e o status,
-- ordenado da entrada mais recente para a mais antiga e pelo nome da criança?
SELECT
    e.nome_evento,
    p.data_hora_entrada,
    p.pulseira_identificacao,
    c.nome AS crianca,
    r.nome AS responsavel_entrada,
    p.status
FROM presenca_espaco_kids p
INNER JOIN eventos e ON p.id_evento = e.id_evento
INNER JOIN criancas c ON p.id_crianca = c.id_crianca
INNER JOIN responsaveis r ON p.id_responsavel_entrada = r.id_responsavel
ORDER BY p.data_hora_entrada DESC, c.nome ASC;
-- Resultado tabular:
-- Retiro de Famílias 2026 | 2026-12-19 08:30:00 | VERDE-003 | Pedro Oliveira | Ana Carolina Silva   | PRESENTE
-- Retiro de Famílias 2026 | 2026-12-19 08:16:00 | ROSA-002  | Sofia Silva    | Carlos Eduardo Silva | AUSENTE
-- Retiro de Famílias 2026 | 2026-12-19 08:15:00 | AZUL-001  | Lucas Silva    | Ana Carolina Silva   | PRESENTE

-- 3.2. Relatório de Ociosidade ou Pendências (LEFT JOIN + WHERE ... IS NULL)
-- Pergunta de negócio: Quais eventos cadastrados ainda não possuem nenhuma
-- criança registrada (check-in) no Espaço Kids?
SELECT
    e.id_evento,
    e.nome_evento,
    e.local,
    e.status_evento,
    e.data_inicio
FROM eventos e
LEFT JOIN presenca_espaco_kids p ON e.id_evento = p.id_evento
LEFT JOIN criancas c ON p.id_crianca = c.id_crianca
WHERE p.id_presenca IS NULL
ORDER BY e.data_inicio ASC;
-- Resultado tabular:
-- id_evento=2 | Noite de Louvor Kids | Espaço Kids Principal | PLANEJADO | 2026-12-26 19:00:00

-- 3.3. Relatório de Indicadores e Agrupamento (INNER JOIN + GROUP BY + 2 Agregações)
-- Pergunta de negócio: Quantas presenças foram registradas por evento, quantas
-- crianças distintas participaram e qual foi a primeira e última entrada?
SELECT
    e.nome_evento,
    e.status_evento,
    COUNT(p.id_presenca) AS total_registros_presenca,
    COUNT(DISTINCT c.id_crianca) AS total_criancas_unicas,
    MIN(p.data_hora_entrada) AS primeira_entrada,
    MAX(p.data_hora_entrada) AS ultima_entrada
FROM eventos e
INNER JOIN presenca_espaco_kids p ON e.id_evento = p.id_evento
INNER JOIN criancas c ON p.id_crianca = c.id_crianca
GROUP BY e.id_evento, e.nome_evento, e.status_evento
ORDER BY total_registros_presenca DESC;
-- Resultado tabular:
-- Retiro de Famílias 2026 | EM_ANDAMENTO | 3 | 3 | 2026-12-19 08:15:00 | 2026-12-19 08:30:00
