const express = require('express');
const mysql = require('mysql2/promise');
const cors = require('cors');
const path = require('path');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(__dirname)); // Serve index.html, style.css e script.js

// Configuração da conexão com o MySQL (kidsDB)
const pool = mysql.createPool({
    host: 'localhost',
    user: 'root',          // Altere para seu usuário do MySQL
    password: '',          // Altere para sua senha do MySQL
    database: 'kidsDB',
    waitForConnections: true,
    connectionLimit: 10
});

// ============================================================================
// 1. ROTA PARA CARREGAR TODOS OS DADOS INICIAIS DA INTERFACE
// ============================================================================
app.get('/api/dados', async (req, res) => {
    try {
        const [responsaveis] = await pool.query('SELECT * FROM responsaveis');
        const [responsaveis_emails] = await pool.query('SELECT * FROM responsaveis_emails');
        const [termos_adesao] = await pool.query('SELECT * FROM termos_adesao');
        const [criancas] = await pool.query('SELECT * FROM criancas');
        const [eventos] = await pool.query('SELECT * FROM eventos');
        const [presenca_espaco_kids] = await pool.query('SELECT * FROM presenca_espaco_kids');

        res.json({
            responsaveis,
            responsaveis_emails,
            termos_adesao,
            criancas,
            eventos,
            presenca_espaco_kids
        });
    } catch (erro) {
        console.error(erro);
        res.status(500).json({ erro: 'Erro ao buscar dados do banco kidsDB.' });
    }
});

// ============================================================================
// 2. CADASTRAR RESPONSÁVEL + E-MAILS (1FN) + TERMO DE ADESÃO (TRANSAÇÃO)
// ============================================================================
app.post('/api/responsaveis', async (req, res) => {
    const conn = await pool.getConnection();
    try {
        await conn.beginTransaction();

        const {
            nome, cpf, telefone, parentesco,
            logradouro, numero, bairro, cidade, uf, cep,
            emails, tipo_assinatura, hash_assinatura_digital, termo_aceito
        } = req.body;

        // 1. Inserir Responsável
        const [resultResp] = await conn.query(
            `INSERT INTO responsaveis (nome, cpf, telefone, parentesco, logradouro, numero, bairro, cidade, uf, cep)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [nome, cpf, telefone, parentesco, logradouro || null, numero || null, bairro || null, cidade || null, uf || null, cep || null]
        );
        const id_responsavel = resultResp.insertId;

        // 2. Inserir E-mails (1FN)
        if (Array.isArray(emails)) {
            for (const email of emails) {
                await conn.query(
                    'INSERT INTO responsaveis_emails (id_responsavel, email) VALUES (?, ?)',
                    [id_responsavel, email]
                );
            }
        }

        // 3. Inserir Termo de Adesão
        await conn.query(
            `INSERT INTO termos_adesao (id_responsavel, tipo_assinatura, hash_assinatura_digital, termo_aceito)
             VALUES (?, ?, ?, ?)`,
            [id_responsavel, tipo_assinatura, hash_assinatura_digital || null, termo_aceito ? 1 : 0]
        );

        await conn.commit();
        res.status(201).json({ mensagem: 'Responsável, e-mails e termo salvos no MySQL!', id_responsavel });
    } catch (erro) {
        await conn.rollback();
        console.error(erro);
        if (erro.code === 'ER_DUP_ENTRY') {
            return res.status(400).json({ erro: 'Já existe um responsável cadastrado com este CPF.' });
        }
        res.status(500).json({ erro: 'Erro ao cadastrar responsável.' });
    } finally {
        conn.release();
    }
});

// ============================================================================
// 3. CADASTRAR CRIANÇA
// ============================================================================
app.post('/api/criancas', async (req, res) => {
    try {
        const {
            id_responsavel_principal, nome, data_nascimento,
            tipo_sanguineo, alergias, necessidades_especiais, observacoes_medicas
        } = req.body;

        const [result] = await pool.query(
            `INSERT INTO criancas (id_responsavel_principal, nome, data_nascimento, tipo_sanguineo, alergias, necessidades_especiais, observacoes_medicas)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [id_responsavel_principal, nome, data_nascimento, tipo_sanguineo || null, alergias || null, necessidades_especiais || null, observacoes_medicas || null]
        );

        res.status(201).json({ mensagem: 'Criança cadastrada!', id_crianca: result.insertId });
    } catch (erro) {
        console.error(erro);
        res.status(500).json({ erro: 'Erro ao cadastrar criança.' });
    }
});

// ============================================================================
// 4. CADASTRAR EVENTO
// ============================================================================
app.post('/api/eventos', async (req, res) => {
    try {
        const { nome_evento, local, data_inicio, data_fim } = req.body;

        const [result] = await pool.query(
            `INSERT INTO eventos (nome_evento, local, data_inicio, data_fim)
             VALUES (?, ?, ?, ?)`,
            [nome_evento, local || null, data_inicio, data_fim]
        );

        res.status(201).json({ mensagem: 'Evento criado!', id_evento: result.insertId });
    } catch (erro) {
        console.error(erro);
        res.status(500).json({ erro: 'Erro ao cadastrar evento.' });
    }
});

// ============================================================================
// 5. CHECK-IN (ENTRADA NO ESPAÇO KIDS)
// ============================================================================
app.post('/api/checkin', async (req, res) => {
    try {
        const { id_evento, id_crianca, id_responsavel_entrada, pulseira_identificacao, observacoes_turno } = req.body;

        // Verifica se a criança já está presente no evento
        const [existentes] = await pool.query(
            `SELECT id_presenca FROM presenca_espaco_kids 
             WHERE id_evento = ? AND id_crianca = ? AND status = 'PRESENTE'`,
            [id_evento, id_crianca]
        );

        if (existentes.length > 0) {
            return res.status(400).json({ erro: 'Esta criança já está com status PRESENTE neste evento!' });
        }

        const [result] = await pool.query(
            `INSERT INTO presenca_espaco_kids (id_evento, id_crianca, id_responsavel_entrada, status, pulseira_identificacao, observacoes_turno)
             VALUES (?, ?, ?, 'PRESENTE', ?, ?)`,
            [id_evento, id_crianca, id_responsavel_entrada, pulseira_identificacao, observacoes_turno || null]
        );

        res.status(201).json({ mensagem: 'Check-in registrado com sucesso!', id_presenca: result.insertId });
    } catch (erro) {
        console.error(erro);
        res.status(500).json({ erro: 'Erro ao registrar check-in.' });
    }
});

// ============================================================================
// 6. CHECK-OUT (SAÍDA DO ESPAÇO KIDS)
// ============================================================================
app.put('/api/checkout/:id_presenca', async (req, res) => {
    try {
        const { id_presenca } = req.params;
        const { id_responsavel_saida, observacoes_turno } = req.body;

        await pool.query(
            `UPDATE presenca_espaco_kids
             SET id_responsavel_saida = ?,
                 data_hora_saida = NOW(),
                 status = 'AUSENTE',
                 observacoes_turno = ?
             WHERE id_presenca = ?`,
            [id_responsavel_saida, observacoes_turno || null, id_presenca]
        );

        res.json({ mensagem: 'Check-out registrado com sucesso!' });
    } catch (erro) {
        console.error(erro);
        res.status(500).json({ erro: 'Erro ao registrar check-out.' });
    }
});

// ============================================================================
// 7. CONSULTA 1: BUSCA RÁPIDA DE EMERGÊNCIA
// ============================================================================
app.get('/api/emergencia', async (req, res) => {
    try {
        const termo = req.query.termo || '';
        const [rows] = await pool.query(
            `SELECT 
                c.nome AS nome_crianca,
                TIMESTAMPDIFF(YEAR, c.data_nascimento, CURDATE()) AS idade,
                c.tipo_sanguineo,
                c.alergias,
                c.necessidades_especiais,
                c.observacoes_medicas,
                r.nome AS nome_responsavel,
                r.parentesco,
                r.telefone,
                p.pulseira_identificacao
            FROM presenca_espaco_kids p
            JOIN criancas c ON p.id_crianca = c.id_crianca
            JOIN responsaveis r ON c.id_responsavel_principal = r.id_responsavel
            WHERE (c.nome LIKE ? OR p.pulseira_identificacao = ?)
              AND p.status = 'PRESENTE'`,
            [`%${termo}%`, termo]
        );
        res.json(rows);
    } catch (erro) {
        console.error(erro);
        res.status(500).json({ erro: 'Erro na consulta de emergência.' });
    }
});

const PORT = 3000;
app.listen(PORT, () => {
    console.log(`Servidor rodando em http://localhost:${PORT}`);
});