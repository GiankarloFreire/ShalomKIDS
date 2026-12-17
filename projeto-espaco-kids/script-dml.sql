USE kidsDB;

-- =========================================================================
-- CARGA INICIAL: ENDEREÇAMENTO (Estados -> Cidades -> CEPs)
-- =========================================================================
INSERT INTO estados (uf, nome_estado) VALUES
('RN', 'Rio Grande do Norte'),
('CE', 'Ceará');

INSERT INTO cidades (id_cidade, nome_cidade, uf) VALUES
(1, 'Natal', 'RN'),
(2, 'Parnamirim', 'RN'),
(3, 'Fortaleza', 'CE');

INSERT INTO ceps (cep, logradouro, bairro, id_cidade) VALUES
('59080-100', 'Av. Ayrton Senna', 'Neópolis', 1),
('59020-200', 'Av. Hermes da Fonseca', 'Tirol', 1),
('59150-000', 'Av. Brigadeiro Everaldo Breves', 'Centro', 2);

-- =========================================================================
-- RESPONSÁVEIS, E-MAILS E TELEFONES
-- =========================================================================
INSERT INTO responsaveis (id_responsavel, nome, cpf, cep, numero, complemento) VALUES
(1, 'Ana Carolina Silva', '111.222.333-44', '59080-100', '120', 'Apto 302'),
(2, 'Carlos Eduardo Silva', '222.333.444-55', '59080-100', '120', 'Apto 302'),
(3, 'Mariana Oliveira', '333.444.555-66', '59020-200', '455', 'Casa B');

INSERT INTO responsaveis_emails (id_responsavel, email) VALUES
(1, 'ana.silva@email.com'),
(1, 'ana.trabalho@email.com'),
(2, 'carlos.silva@email.com'),
(3, 'mariana.oliveira@email.com');

INSERT INTO responsaveis_telefones (id_responsavel, telefone, tipo) VALUES
(1, '(84) 99999-1111', 'WHATSAPP'),
(1, '(84) 3211-0000', 'RESIDENCIAL'),
(2, '(84) 98888-2222', 'CELULAR'),
(3, '(84) 97777-3333', 'WHATSAPP');

-- =========================================================================
-- TERMOS DE RESPONSABILIDADE
-- =========================================================================
INSERT INTO termos_adesao (id_responsavel, tipo_assinatura, hash_assinatura_digital, termo_aceito, ip_assinatura) VALUES
(1, 'DIGITAL', 'a1b2c3d4e5f6g7h8i9j0hash_ana', TRUE, '192.168.1.15'),
(2, 'FISICA', NULL, TRUE, 'Presencial'),
(3, 'DIGITAL', 'z9y8x7w6v5u4t3s2r1q0hash_mari', TRUE, '177.45.10.22');

-- =========================================================================
-- CRIANÇAS, VÍNCULOS, ALERGIAS E NECESSIDADES ESPECIAIS
-- =========================================================================
INSERT INTO criancas (id_crianca, nome, data_nascimento, tipo_sanguineo, observacoes_medicas, shalom) VALUES
(1, 'Lucas Silva', '2020-05-14', 'O+', 'Nenhuma observação adicional.', 'Obra - Grupo de Oração'),
(2, 'Sofia Silva', '2022-09-02', 'A+', 'Usa inalador se tiver crise de asma.', 'Obra - Grupo de Oração'),
(3, 'Pedro Oliveira', '2019-11-23', 'B-', 'Muito sensível a barulhos altos.', 'Não é do Shalom');

INSERT INTO criancas_responsaveis (id_crianca, id_responsavel, parentesco, is_principal) VALUES
(1, 1, 'Mãe', TRUE),
(1, 2, 'Pai', FALSE),
(2, 1, 'Mãe', TRUE),
(2, 2, 'Pai', FALSE),
(3, 3, 'Mãe', TRUE),
(3, 1, 'Tia', FALSE);

INSERT INTO alergias (id_alergia, descricao) VALUES
(1, 'Amendoim'),
(2, 'Lactose'),
(3, 'Dipirona'),
(4, 'Picada de inseto');

INSERT INTO criancas_alergias (id_crianca, id_alergia, observacao) VALUES
(1, 1, 'Reação grave evitar contato'),
(1, 2, 'Intolerância leve'),
(2, 3, 'Alergia medicamentosa');

INSERT INTO necessidades_especiais (id_necessidade, descricao) VALUES
(1, 'TEA (Transtorno do Espectro Autista)'),
(2, 'TDAH'),
(3, 'Baixa visão');

INSERT INTO criancas_necessidades (id_crianca, id_necessidade, observacao) VALUES
(3, 1, 'Nível 1 de suporte - usa abafador de ruídos');

-- =========================================================================
-- EVENTOS
-- =========================================================================
INSERT INTO eventos (id_evento, nome_evento, local, data_inicio, data_fim) VALUES
(1, 'Retiro de Famílias 2026', 'Centro de Evangelização - Tirol', '2026-12-19 08:00:00', '2026-12-20 18:00:00'),
(2, 'Noite de Louvor Kids', 'Espaço Kids Principal', '2026-12-26 19:00:00', '2026-12-26 22:00:00');

-- =========================================================================
-- CONTROLE DE FREQUÊNCIA (CHECK-IN / CHECK-OUT)
-- =========================================================================
INSERT INTO presenca_espaco_kids (
    id_evento, id_crianca, id_responsavel_entrada, id_responsavel_saida,
    data_hora_entrada, data_hora_saida, status, pulseira_identificacao, observacoes_turno
) VALUES
(1, 1, 1, NULL, '2026-12-19 08:15:00', NULL, 'PRESENTE', 'AZUL-001', 'Entrou tranquilo'),
(1, 2, 2, 1, '2026-12-19 08:16:00', '2026-12-19 12:00:00', 'AUSENTE', 'ROSA-002', 'Saiu para o almoço com a mãe'),
(1, 3, 1, NULL, '2026-12-19 08:30:00', NULL, 'PRESENTE', 'VERDE-003', 'Trouxe abafador na mochila');

-- =========================================================================
-- Cenário X — Auditoria e Atualização Cadastral/Operacional
-- =========================================================================

-- 1) Atualizar status, capacidade e local do evento 1
UPDATE eventos
SET status_evento = 'EM_ANDAMENTO',
    capacidade_maxima = 50,
    local = 'Centro de Evangelização - Bairro Tirol (Salão Kids Principal)'
WHERE id_evento = 1;

-- 2) Atualizar capacidade do evento 2
UPDATE eventos
SET capacidade_maxima = 40
WHERE id_evento = 2;

-- 3) Atualizar observação médica de Lucas Silva
UPDATE criancas
SET observacoes_medicas = 'Evitar contato com amendoim; portar antialérgico.'
WHERE id_crianca = 1;

-- 4) Atualizar observação médica de Sofia Silva
UPDATE criancas
SET observacoes_medicas = 'Usa inalador em crise de asma; não administrar dipirona.'
WHERE id_crianca = 2;

-- 5) Atualizar vínculo Shalom de Pedro Oliveira
UPDATE criancas
SET shalom = 'Visitante - Convidado pela tia'
WHERE id_crianca = 3;

-- 6) Atualizar complemento de endereço de Ana Carolina Silva
UPDATE responsaveis
SET complemento = 'Apto 302 - Bloco A'
WHERE id_responsavel = 1;

-- 7) Atualizar complemento de endereço de Mariana Oliveira
UPDATE responsaveis
SET complemento = 'Casa B - Portão Azul'
WHERE id_responsavel = 3;

-- 8) Atualizar observação de turno da presença ativa de Pedro Oliveira
UPDATE presenca_espaco_kids
SET observacoes_turno = 'Trouxe abafador na mochila; bem adaptado ao espaço.'
WHERE id_presenca = 3;

-- =========================================================================
-- Cenário Y — Expurgo de Registros Inválidos
-- =========================================================================

-- 1) Remover alergia de catálogo sem uso
DELETE FROM alergias
WHERE id_alergia = 4;

-- 2) Remover necessidade especial 'TDAH' sem vínculo
DELETE FROM necessidades_especiais
WHERE id_necessidade = 2;

-- 3) Remover necessidade especial 'Baixa visão' sem vínculo
DELETE FROM necessidades_especiais
WHERE id_necessidade = 3;
