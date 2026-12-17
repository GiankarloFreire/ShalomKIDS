DROP DATABASE IF EXISTS kidsDB;
CREATE DATABASE kidsDB;
USE kidsDB;

-- ==========================================================
--                  TABELAS DE ENDEREÇAMENTO 
-- ==========================================================
CREATE TABLE estados (
    uf CHAR(2) PRIMARY KEY,
    nome_estado VARCHAR(50) NOT NULL
);

CREATE TABLE cidades (
    id_cidade INT AUTO_INCREMENT PRIMARY KEY,
    nome_cidade VARCHAR(100) NOT NULL,
    uf CHAR(2) NOT NULL,
    FOREIGN KEY (uf) REFERENCES estados(uf)
);

CREATE TABLE ceps (
    cep VARCHAR(10) PRIMARY KEY,
    logradouro VARCHAR(150) NOT NULL,
    bairro VARCHAR(50) NOT NULL,
    id_cidade INT NOT NULL,
    FOREIGN KEY (id_cidade) REFERENCES cidades(id_cidade)
);

-- ==========================================================
--                 TABELA DE RESPONSÁVEIS
-- ==========================================================
CREATE TABLE responsaveis (
    id_responsavel INT AUTO_INCREMENT PRIMARY KEY,
    nome VARCHAR(100) NOT NULL,
    cpf VARCHAR(14) NOT NULL UNIQUE,
    cep VARCHAR(10),
    numero VARCHAR(20),
    complemento VARCHAR(50),
    criado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (cep) REFERENCES ceps(cep)
);

-- E-MAILS DOS RESPONSÁVEIS
CREATE TABLE responsaveis_emails (
    id_email INT AUTO_INCREMENT PRIMARY KEY,
    id_responsavel INT NOT NULL,
    email VARCHAR(100) NOT NULL,
    FOREIGN KEY (id_responsavel) REFERENCES responsaveis(id_responsavel) ON DELETE CASCADE
);

--  TELEFONES DOS RESPONSÁVEIS 
CREATE TABLE responsaveis_telefones (
    id_telefone INT AUTO_INCREMENT PRIMARY KEY,
    id_responsavel INT NOT NULL,
    telefone VARCHAR(20) NOT NULL,
    tipo ENUM('CELULAR', 'RESIDENCIAL', 'COMERCIAL', 'WHATSAPP') DEFAULT 'CELULAR',
    FOREIGN KEY (id_responsavel) REFERENCES responsaveis(id_responsavel) ON DELETE CASCADE
);

-- ==========================================================
--          TABELA DE TERMOS DE RESPONSABILIDADE
-- ==========================================================
CREATE TABLE termos_adesao (
    id_termo INT AUTO_INCREMENT PRIMARY KEY,
    id_responsavel INT NOT NULL,
    tipo_assinatura ENUM('DIGITAL', 'FISICA') NOT NULL,
    hash_assinatura_digital VARCHAR(255),
    termo_aceito BOOLEAN NOT NULL DEFAULT FALSE,
    data_assinatura TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    ip_assinatura VARCHAR(45) DEFAULT 'Não identificado',
    FOREIGN KEY (id_responsavel) REFERENCES responsaveis(id_responsavel) ON DELETE CASCADE
);

-- ==========================================================
--         TABELA DE CRIANÇAS E SUAS ESPECIFICIDADES 
-- ==========================================================
CREATE TABLE criancas (
    id_crianca INT AUTO_INCREMENT PRIMARY KEY,
    nome VARCHAR(100) NOT NULL,
    data_nascimento DATE NOT NULL,
    tipo_sanguineo VARCHAR(5),
    observacoes_medicas TEXT,
    shalom VARCHAR(50) DEFAULT 'Não é do Shalom',
    criado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

--  VÍNCULO CRIANÇA x RESPONSÁVEL (3FN: Parentesco depende da relação, não só do responsável)
CREATE TABLE criancas_responsaveis (
    id_crianca INT NOT NULL,
    id_responsavel INT NOT NULL,
    parentesco VARCHAR(30) NOT NULL,
    is_principal BOOLEAN NOT NULL DEFAULT FALSE,
    PRIMARY KEY (id_crianca, id_responsavel),
    FOREIGN KEY (id_crianca) REFERENCES criancas(id_crianca) ON DELETE CASCADE,
    FOREIGN KEY (id_responsavel) REFERENCES responsaveis(id_responsavel) ON DELETE CASCADE
);

--  ALERGIAS 
CREATE TABLE alergias (
    id_alergia INT AUTO_INCREMENT PRIMARY KEY,
    descricao VARCHAR(100) NOT NULL UNIQUE
);

CREATE TABLE criancas_alergias (
    id_crianca INT NOT NULL,
    id_alergia INT NOT NULL,
    observacao VARCHAR(150),
    PRIMARY KEY (id_crianca, id_alergia),
    FOREIGN KEY (id_crianca) REFERENCES criancas(id_crianca) ON DELETE CASCADE,
    FOREIGN KEY (id_alergia) REFERENCES alergias(id_alergia) ON DELETE CASCADE
);

--  NECESSIDADES ESPECIAIS 
CREATE TABLE necessidades_especiais (
    id_necessidade INT AUTO_INCREMENT PRIMARY KEY,
    descricao VARCHAR(100) NOT NULL UNIQUE
);

CREATE TABLE criancas_necessidades (
    id_crianca INT NOT NULL,
    id_necessidade INT NOT NULL,
    observacao VARCHAR(150),
    PRIMARY KEY (id_crianca, id_necessidade),
    FOREIGN KEY (id_crianca) REFERENCES criancas(id_crianca) ON DELETE CASCADE,
    FOREIGN KEY (id_necessidade) REFERENCES necessidades_especiais(id_necessidade) ON DELETE CASCADE
);

-- ==========================================================
--  TABELA DE EVENTOS
-- ==========================================================
CREATE TABLE eventos (
    id_evento INT AUTO_INCREMENT PRIMARY KEY,
    nome_evento VARCHAR(100) NOT NULL,
    local VARCHAR(100),
    data_inicio DATETIME NOT NULL,
    data_fim DATETIME NOT NULL
);

-- ==========================================================
-- TABELA DE CONTROLE DE FREQUÊNCIA (CHECK-IN / CHECK-OUT)
-- ==========================================================
CREATE TABLE presenca_espaco_kids (
    id_presenca INT AUTO_INCREMENT PRIMARY KEY,
    id_evento INT NOT NULL,
    id_crianca INT NOT NULL,
    id_responsavel_entrada INT NOT NULL,
    id_responsavel_saida INT NULL,
    data_hora_entrada DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    data_hora_saida DATETIME NULL,
    status ENUM('PRESENTE', 'AUSENTE') NOT NULL DEFAULT 'PRESENTE',
    pulseira_identificacao VARCHAR(50),
    observacoes_turno TEXT,
    FOREIGN KEY (id_evento) REFERENCES eventos(id_evento),
    FOREIGN KEY (id_crianca) REFERENCES criancas(id_crianca),
    FOREIGN KEY (id_responsavel_entrada) REFERENCES responsaveis(id_responsavel),
    FOREIGN KEY (id_responsavel_saida) REFERENCES responsaveis(id_responsavel)
);

-- ==========================================================
--  ÍNDICES PARA OTIMIZAÇÃO DE BUSCA E EMERGÊNCIA
-- ==========================================================
CREATE INDEX idx_responsaveis_cpf ON responsaveis(cpf);
CREATE INDEX idx_criancas_nome ON criancas(nome);
CREATE INDEX idx_presenca_status ON presenca_espaco_kids(status, id_evento);


USE kidsDB;

-- ==========================================================
-- ENDEREÇAMENTO (Estados -> Cidades -> CEPs)
-- ==========================================================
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

-- ==========================================================
-- RESPONSÁVEIS, E-MAILS E TELEFONES
-- ==========================================================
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

-- ==========================================================
--  TERMOS DE RESPONSABILIDADE
-- ==========================================================
INSERT INTO termos_adesao (id_responsavel, tipo_assinatura, hash_assinatura_digital, termo_aceito, ip_assinatura) VALUES
(1, 'DIGITAL', 'a1b2c3d4e5f6g7h8i9j0hash_ana', TRUE, '192.168.1.15'),
(2, 'FISICA', NULL, TRUE, 'Presencial'),
(3, 'DIGITAL', 'z9y8x7w6v5u4t3s2r1q0hash_mari', TRUE, '177.45.10.22');

-- ==========================================================
--  CRIANÇAS, VÍNCULOS, ALERGIAS E NECESSIDADES ESPECIAIS
-- ==========================================================
INSERT INTO criancas (id_crianca, nome, data_nascimento, tipo_sanguineo, observacoes_medicas, shalom) VALUES
(1, 'Lucas Silva', '2020-05-14', 'O+', 'Nenhuma observação adicional.', 'Obra - Grupo de Oração'),
(2, 'Sofia Silva', '2022-09-02', 'A+', 'Usa inalador se tiver crise de asma.', 'Obra - Grupo de Oração'),
(3, 'Pedro Oliveira', '2019-11-23', 'B-', 'Muito sensível a barulhos altos.', 'Não é do Shalom');

-- Vínculos (Testando a 3FN: Ana é MÃE de Lucas/Sofia e TIA de Pedro)
INSERT INTO criancas_responsaveis (id_crianca, id_responsavel, parentesco, is_principal) VALUES
(1, 1, 'Mãe', TRUE),
(1, 2, 'Pai', FALSE),
(2, 1, 'Mãe', TRUE),
(2, 2, 'Pai', FALSE),
(3, 3, 'Mãe', TRUE),
(3, 1, 'Tia', FALSE);

-- Catálogo de Alergias e vínculo com crianças (Testando a 1FN)
INSERT INTO alergias (id_alergia, descricao) VALUES
(1, 'Amendoim'),
(2, 'Lactose'),
(3, 'Dipirona'),
(4, 'Picada de inseto');

INSERT INTO criancas_alergias (id_crianca, id_alergia, observacao) VALUES
(1, 1, 'Reação grave - evitar contato'),
(1, 2, 'Intolerância leve'),
(2, 3, 'Alergia medicamentosa');

-- Catálogo de Necessidades Especiais e vínculo com crianças (Testando a 1FN)
INSERT INTO necessidades_especiais (id_necessidade, descricao) VALUES
(1, 'TEA (Transtorno do Espectro Autista)'),
(2, 'TDAH'),
(3, 'Baixa visão');

INSERT INTO criancas_necessidades (id_crianca, id_necessidade, observacao) VALUES
(3, 1, 'Nível 1 de suporte - usa abafador de ruídos');

-- ==========================================================
--  EVENTOS
-- ==========================================================
INSERT INTO eventos (id_evento, nome_evento, local, data_inicio, data_fim) VALUES
(1, 'Retiro de Famílias 2026', 'Centro de Evangelização - Tirol', '2026-12-19 08:00:00', '2026-12-20 18:00:00'),
(2, 'Noite de Louvor Kids', 'Espaço Kids Principal', '2026-12-26 19:00:00', '2026-12-26 22:00:00');

-- ==========================================================
--  CONTROLE DE FREQUÊNCIA (CHECK-IN / CHECK-OUT)
-- ==========================================================
INSERT INTO presenca_espaco_kids (
    id_evento, id_crianca, id_responsavel_entrada, id_responsavel_saida,
    data_hora_entrada, data_hora_saida, status, pulseira_identificacao, observacoes_turno
) VALUES
-- Lucas entrou com a mãe (Ana) e ainda está PRESENTE
(1, 1, 1, NULL, '2026-12-19 08:15:00', NULL, 'PRESENTE', 'AZUL-001', 'Entrou tranquilo'),

-- Sofia entrou com o pai (Carlos) e já saiu com a mãe (Ana)
(1, 2, 2, 1, '2026-12-19 08:16:00', '2026-12-19 12:00:00', 'AUSENTE', 'ROSA-002', 'Saiu para o almoço com a mãe'),

-- Pedro entrou com a tia (Ana) e ainda está PRESENTE
(1, 3, 1, NULL, '2026-12-19 08:30:00', NULL, 'PRESENTE', 'VERDE-003', 'Trouxe abafador na mochila');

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
INNER JOIN eventos e 
    ON p.id_evento = e.id_evento
INNER JOIN criancas c 
    ON p.id_crianca = c.id_crianca
-- Busca o responsável marcado como principal para a criança
INNER JOIN criancas_responsaveis cr 
    ON c.id_crianca = cr.id_crianca AND cr.is_principal = TRUE
INNER JOIN responsaveis r 
    ON cr.id_responsavel = r.id_responsavel
-- Busca todos os telefones do responsável principal
LEFT JOIN responsaveis_telefones rt 
    ON r.id_responsavel = rt.id_responsavel
-- Busca alergias (opcional)
LEFT JOIN criancas_alergias ca 
    ON c.id_crianca = ca.id_crianca
LEFT JOIN alergias a 
    ON ca.id_alergia = a.id_alergia
-- Busca necessidades especiais (opcional)
LEFT JOIN criancas_necessidades cn 
    ON c.id_crianca = cn.id_crianca
LEFT JOIN necessidades_especiais ne 
    ON cn.id_necessidade = ne.id_necessidade
WHERE p.status = 'PRESENTE'
GROUP BY
    p.id_presenca,
    p.pulseira_identificacao,
    c.nome,
    c.data_nascimento,
    e.nome_evento,
    r.nome,
    cr.parentesco,
    p.data_hora_entrada
ORDER BY p.data_hora_entrada ASC;

SELECT
    p.pulseira_identificacao AS pulseira,
    c.nome AS crianca,
    r_ent.nome AS quem_fez_checkin,
    r_aut.nome AS responsavel_autorizado,
    cr.parentesco,
    GROUP_CONCAT(DISTINCT CONCAT(rt.tipo, ': ', rt.telefone) SEPARATOR ' | ') AS contatos,
    GROUP_CONCAT(DISTINCT re.email SEPARATOR ' | ') AS emails
FROM presenca_espaco_kids p
INNER JOIN criancas c 
    ON p.id_crianca = c.id_crianca
INNER JOIN responsaveis r_ent 
    ON p.id_responsavel_entrada = r_ent.id_responsavel
INNER JOIN criancas_responsaveis cr 
    ON c.id_crianca = cr.id_crianca
INNER JOIN responsaveis r_aut 
    ON cr.id_responsavel = r_aut.id_responsavel
LEFT JOIN responsaveis_telefones rt 
    ON r_aut.id_responsavel = rt.id_responsavel
LEFT JOIN responsaveis_emails re 
    ON r_aut.id_responsavel = re.id_responsavel
WHERE p.status = 'PRESENTE'
  AND p.id_evento = 1 -- Altere para o ID do evento atual
GROUP BY
    p.id_presenca,
    p.pulseira_identificacao,
    c.nome,
    r_ent.nome,
    r_aut.nome,
    cr.parentesco,
    cr.is_principal
ORDER BY c.nome, cr.is_principal DESC;

SELECT
    p.pulseira_identificacao AS pulseira,
    c.nome AS crianca,
    c.tipo_sanguineo,
    a.descricao AS alergia,
    ca.observacao AS detalhe_alergia,
    r.nome AS responsavel_principal,
    rt.telefone AS telefone_contato
FROM presenca_espaco_kids p
INNER JOIN criancas c 
    ON p.id_crianca = c.id_crianca
INNER JOIN criancas_alergias ca 
    ON c.id_crianca = ca.id_crianca
INNER JOIN alergias a 
    ON ca.id_alergia = a.id_alergia
INNER JOIN criancas_responsaveis cr 
    ON c.id_crianca = cr.id_crianca AND cr.is_principal = TRUE
INNER JOIN responsaveis r 
    ON cr.id_responsavel = r.id_responsavel
LEFT JOIN responsaveis_telefones rt 
    ON r.id_responsavel = rt.id_responsavel AND rt.tipo = 'WHATSAPP'
WHERE p.status = 'PRESENTE'
ORDER BY c.nome, a.descricao;
