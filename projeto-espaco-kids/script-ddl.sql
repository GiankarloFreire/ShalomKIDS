DROP DATABASE IF EXISTS kidsDB;
CREATE DATABASE kidsDB;
USE kidsDB;

-- =========================================================================
-- TABELAS DE ENDEREÇAMENTO
-- =========================================================================
CREATE TABLE estados (
    uf CHAR(2) PRIMARY KEY,
    nome_estado VARCHAR(50) NOT NULL
);

CREATE TABLE cidades (
    id_cidade INT AUTO_INCREMENT PRIMARY KEY,
    nome_cidade VARCHAR(100) NOT NULL,
    uf CHAR(2) NOT NULL,
    FOREIGN KEY (uf) REFERENCES estados (uf)
);

CREATE TABLE ceps (
    cep VARCHAR(10) PRIMARY KEY,
    logradouro VARCHAR(150) NOT NULL,
    bairro VARCHAR(50) NOT NULL,
    id_cidade INT NOT NULL,
    FOREIGN KEY (id_cidade) REFERENCES cidades (id_cidade)
);

-- =========================================================================
-- TABELA DE RESPONSÁVEIS
-- =========================================================================
CREATE TABLE responsaveis (
    id_responsavel INT AUTO_INCREMENT PRIMARY KEY,
    nome VARCHAR(100) NOT NULL,
    cpf VARCHAR(14) NOT NULL UNIQUE,
    cep VARCHAR(10),
    numero VARCHAR(20),
    complemento VARCHAR(50),
    criado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (cep) REFERENCES ceps (cep)
);

-- E-MAILS DOS RESPONSÁVEIS
CREATE TABLE responsaveis_emails (
    id_email INT AUTO_INCREMENT PRIMARY KEY,
    id_responsavel INT NOT NULL,
    email VARCHAR(100) NOT NULL,
    FOREIGN KEY (id_responsavel) REFERENCES responsaveis (id_responsavel) ON DELETE CASCADE
);

-- TELEFONES DOS RESPONSÁVEIS
CREATE TABLE responsaveis_telefones (
    id_telefone INT AUTO_INCREMENT PRIMARY KEY,
    id_responsavel INT NOT NULL,
    telefone VARCHAR(20) NOT NULL,
    tipo ENUM('CELULAR', 'RESIDENCIAL', 'COMERCIAL', 'WHATSAPP') DEFAULT 'CELULAR',
    FOREIGN KEY (id_responsavel) REFERENCES responsaveis (id_responsavel) ON DELETE CASCADE
);

-- TABELA DE TERMOS DE RESPONSABILIDADE
CREATE TABLE termos_adesao (
    id_termo INT AUTO_INCREMENT PRIMARY KEY,
    id_responsavel INT NOT NULL,
    tipo_assinatura ENUM('DIGITAL', 'FISICA') NOT NULL,
    hash_assinatura_digital VARCHAR(255),
    termo_aceito BOOLEAN NOT NULL DEFAULT FALSE,
    data_assinatura TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    ip_assinatura VARCHAR(45) DEFAULT 'Não identificado',
    FOREIGN KEY (id_responsavel) REFERENCES responsaveis (id_responsavel) ON DELETE CASCADE
);

-- =========================================================================
-- TABELA DE CRIANÇAS E SUAS ESPECIFICIDADES
-- =========================================================================
CREATE TABLE criancas (
    id_crianca INT AUTO_INCREMENT PRIMARY KEY,
    nome VARCHAR(100) NOT NULL,
    data_nascimento DATE NOT NULL,
    tipo_sanguineo VARCHAR(5),
    observacoes_medicas TEXT,
    shalom VARCHAR(50) DEFAULT 'Não é do Shalom',
    criado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- VÍNCULO CRIANÇA x RESPONSÁVEL (3FN)
CREATE TABLE criancas_responsaveis (
    id_crianca INT NOT NULL,
    id_responsavel INT NOT NULL,
    parentesco VARCHAR(30) NOT NULL,
    is_principal BOOLEAN NOT NULL DEFAULT FALSE,
    PRIMARY KEY (id_crianca, id_responsavel),
    FOREIGN KEY (id_crianca) REFERENCES criancas (id_crianca) ON DELETE CASCADE,
    FOREIGN KEY (id_responsavel) REFERENCES responsaveis (id_responsavel) ON DELETE CASCADE
);

-- ALERGIAS
CREATE TABLE alergias (
    id_alergia INT AUTO_INCREMENT PRIMARY KEY,
    descricao VARCHAR(100) NOT NULL UNIQUE
);

CREATE TABLE criancas_alergias (
    id_crianca INT NOT NULL,
    id_alergia INT NOT NULL,
    observacao VARCHAR(150),
    PRIMARY KEY (id_crianca, id_alergia),
    FOREIGN KEY (id_crianca) REFERENCES criancas (id_crianca) ON DELETE CASCADE,
    FOREIGN KEY (id_alergia) REFERENCES alergias (id_alergia) ON DELETE CASCADE
);

-- NECESSIDADES ESPECIAIS
CREATE TABLE necessidades_especiais (
    id_necessidade INT AUTO_INCREMENT PRIMARY KEY,
    descricao VARCHAR(100) NOT NULL UNIQUE
);

CREATE TABLE criancas_necessidades (
    id_crianca INT NOT NULL,
    id_necessidade INT NOT NULL,
    observacao VARCHAR(150),
    PRIMARY KEY (id_crianca, id_necessidade),
    FOREIGN KEY (id_crianca) REFERENCES criancas (id_crianca) ON DELETE CASCADE,
    FOREIGN KEY (id_necessidade) REFERENCES necessidades_especiais (id_necessidade) ON DELETE CASCADE
);

-- =========================================================================
-- TABELA DE EVENTOS
-- =========================================================================
CREATE TABLE eventos (
    id_evento INT AUTO_INCREMENT PRIMARY KEY,
    nome_evento VARCHAR(100) NOT NULL,
    local VARCHAR(100),
    data_inicio DATETIME NOT NULL,
    data_fim DATETIME NOT NULL
);

-- =========================================================================
-- TABELA DE CONTROLE DE FREQUÊNCIA (CHECK-IN / CHECK-OUT)
-- =========================================================================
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
    FOREIGN KEY (id_evento) REFERENCES eventos (id_evento),
    FOREIGN KEY (id_crianca) REFERENCES criancas (id_crianca),
    FOREIGN KEY (id_responsavel_entrada) REFERENCES responsaveis (id_responsavel),
    FOREIGN KEY (id_responsavel_saida) REFERENCES responsaveis (id_responsavel)
);

-- ÍNDICES PARA OTIMIZAÇÃO DE BUSCA E EMERGÊNCIA
CREATE INDEX idx_responsaveis_cpf ON responsaveis (cpf);
CREATE INDEX idx_criancas_nome ON criancas (nome);
CREATE INDEX idx_presenca_status ON presenca_espaco_kids (status, id_evento);

-- =========================================================================
-- ETAPA 1: EVOLUÇÃO DA ESTRUTURA DO BANCO (ALTER TABLE)
-- =========================================================================

-- Regra de negócio 1 (Tabela: eventos):
-- A gestão passou a precisar controlar o ciclo de vida dos eventos (evitar
-- check-ins em eventos encerrados/cancelados), registrar a capacidade máxima
-- de crianças no espaço kids e ampliar o campo 'local' para acomodar endereços
-- e especificações de salas mais detalhadas.
ALTER TABLE eventos
    ADD COLUMN status_evento ENUM('PLANEJADO', 'EM_ANDAMENTO', 'ENCERRADO', 'CANCELADO')
        NOT NULL DEFAULT 'PLANEJADO',
    ADD COLUMN capacidade_maxima INT NOT NULL DEFAULT 30
        CHECK (capacidade_maxima > 0),
    MODIFY COLUMN local VARCHAR(150);

-- Regra de negócio 2 (Tabela: criancas):
-- A coordenação identificou a necessidade de marcar crianças com cadastro ativo
-- ou inativo (preservando o histórico de presença) e registrar a data da última
-- atualização médica/cadastral para auditoria e contato de emergência.
ALTER TABLE criancas
    ADD COLUMN ativo BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN data_ultima_atualizacao TIMESTAMP
        DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP;
