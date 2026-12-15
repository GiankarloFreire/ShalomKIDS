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
// FUNÇÕES AUXILIARES DE NORMALIZAÇÃO (MESMA LÓGICA DO CODIGO.GS)
// ============================================================================
function normalizarTexto(texto) {
    return String(texto || '')
        .trim()
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/\s+/g, ' ');
}

function normalizarCPF(cpf) {
    return String(cpf || '').replace(/\D/g, '');
}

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
// 2. CADASTRAR RESPONSÁVEL + E-MAILS (1FN) + TERMO DE ADESÃO + IP
// ============================================================================
app.post('/api/responsaveis', async (req, res) => {
    const conn = await pool.getConnection();
    try {
        await conn.beginTransaction();

        const {
            nome, cpf, telefone, parentesco,
            logradouro, numero, bairro, cidade, uf, cep,
            emails, tipo_assinatura, hash_assinatura_digital, termo_aceito,
            ip_assinatura
        } = req.body;

        const cpfLimpo = String(cpf || '').trim();
        const cpfDigitos = normalizarCPF(cpfLimpo);
        const nomeNorm = normalizarTexto(nome);

        // Verifica duplicidade por CPF (apenas dígitos) ou Nome Normalizado
        const [responsaveisExistentes] = await conn.query('SELECT id_responsavel, nome, cpf FROM responsaveis');
        const duplicado = responsaveisExistentes.find(r => {
            const cpfExistente = normalizarCPF(r.cpf);
            const nomeExistente = normalizarTexto(r.nome);
            return (cpfDigitos && cpfExistente === cpfDigitos) || (nomeNorm && nomeExistente === nomeNorm);
        });

        if (duplicado) {
            await conn.rollback();
            return res.status(400).json({ erro: 'Este responsável já está cadastrado no sistema.' });
        }

        // 1. Inserir Responsável
        const [resultResp] = await conn.query(
            `INSERT INTO responsaveis (nome, cpf, telefone, parentesco, logradouro, numero, bairro, cidade, uf, cep)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                String(nome || '').trim(),
                cpfLimpo,
                telefone,
                parentesco,
                logradouro || '',
                numero || '',
                bairro || '',
                cidade || '',
                uf || '',
                cep || ''
            ]
        );
        const id_responsavel = resultResp.insertId;

        // 2. Inserir E-mails (1FN) ignorando vazios
        if (Array.isArray(emails)) {
            for (const email of emails) {
                if (!email || !String(email).trim()) continue;
                await conn.query(
                    'INSERT INTO responsaveis_emails (id_responsavel, email) VALUES (?, ?)',
                    [id_responsavel, String(email).trim()]
                );
            }
        }

        // 3. Captura IP enviado pelo front-end ou extrai da requisição HTTP
        const ipReal = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '';
        const ipFinal = String(ip_assinatura || ipReal || 'Não identificado').trim();

        // 4. Inserir Termo de Adesão com IP
        await conn.query(
            `INSERT INTO termos_adesao (id_responsavel, tipo_assinatura, hash_assinatura_digital, termo_aceito, ip_assinatura)
             VALUES (?, ?, ?, ?, ?)`,
            [id_responsavel, tipo_assinatura, hash_assinatura_digital || '', termo_aceito ? 1 : 0, ipFinal]
        );

        await conn.commit();
        res.status(201).json({ mensagem: 'Responsável, e-mails, termo e IP salvos no MySQL!', id_responsavel });
    } catch (erro) {
        await conn.rollback();
        console.error(erro);
        if (erro.code === 'ER_DUP_ENTRY') {
            return res.status(400).json({ erro: 'Este responsável já está cadastrado no sistema.' });
        }
        res.status(500).json({ erro: 'Erro ao cadastrar responsável.' });
    } finally {
        conn.release();
    }
});

// ============================================================================
// 3. CADASTRAR CRIANÇA (COM BLOQUEIO DE DUPLICIDADE E CAMPO SHALOM)
// ============================================================================
app.post('/api/criancas', async (req, res) => {
    try {
        const {
            id_responsavel_principal, nome, data_nascimento,
            tipo_sanguineo, alergias, necessidades_especiais, observacoes_medicas,
            shalom
        } = req.body;

        const nomeNorm = normalizarTexto(nome);
        const nascNovo = String(data_nascimento || '').split('T')[0].trim();
        const idRespNovo = Number(id_responsavel_principal);

        // Verifica duplicidade: mesmo nome normalizado E (mesma data de nascimento OU mesmo responsável)
        const [criancasExistentes] = await pool.query(
            'SELECT id_crianca, nome, data_nascimento, id_responsavel_principal FROM criancas'
        );

        const duplicada = criancasExistentes.find(c => {
            const nomeExistente = normalizarTexto(c.nome);
            const nascExistente = c.data_nascimento instanceof Date
                ? c.data_nascimento.toISOString().split('T')[0]
                : String(c.data_nascimento || '').split('T')[0].trim();
            const idRespExistente = Number(c.id_responsavel_principal);

            return nomeNorm && nomeExistente === nomeNorm && (nascExistente === nascNovo || idRespExistente === idRespNovo);
        });

        if (duplicada) {
            return res.status(400).json({ erro: 'Esta criança já está cadastrada no sistema.' });
        }

        const [result] = await pool.query(
            `INSERT INTO criancas (id_responsavel_principal, nome, data_nascimento, tipo_sanguineo, alergias, necessidades_especiais, observacoes_medicas, shalom)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                idRespNovo,
                String(nome || '').trim(),
                nascNovo,
                tipo_sanguineo || '',
                alergias || '',
                necessidades_especiais || '',
                observacoes_medicas || '',
                shalom || 'Não é do Shalom'
            ]
        );

        res.status(201).json({ mensagem: 'Criança cadastrada no MySQL!', id_crianca: result.insertId });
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
            [nome_evento, local || '', data_inicio, data_fim]
        );

        res.status(201).json({ mensagem: 'Evento criado no MySQL!', id_evento: result.insertId });
    } catch (erro) {
        console.error(erro);
        res.status(500).json({ erro: 'Erro ao cadastrar evento.' });
    }
});

// ============================================================================
// 5. CHECK-IN (ENTRADA NO ESPAÇO KIDS - BLOQUEIA PRESENÇA SIMULTÂNEA)
// ============================================================================
app.post('/api/checkin', async (req, res) => {
    try {
        const { id_evento, id_crianca, id_responsavel_entrada, pulseira_identificacao, observacoes_turno } = req.body;

        // Verifica se a criança já está PRESENTE em qualquer evento
        const [presencasAtivas] = await pool.query(
            `SELECT id_presenca, id_evento FROM presenca_espaco_kids 
             WHERE id_crianca = ? AND UPPER(TRIM(status)) = 'PRESENTE'`,
            [Number(id_crianca)]
        );

        if (presencasAtivas.length > 0) {
            const mesmaSala = presencasAtivas.some(p => Number(p.id_evento) === Number(id_evento));
            if (mesmaSala) {
                return res.status(400).json({ erro: 'Esta criança já está presente neste evento.' });
            }
            return res.status(400).json({ erro: 'A criança ainda está presente em outro evento.' });
        }

        const [result] = await pool.query(
            `INSERT INTO presenca_espaco_kids (id_evento, id_crianca, id_responsavel_entrada, status, pulseira_identificacao, observacoes_turno)
             VALUES (?, ?, ?, 'PRESENTE', ?, ?)`,
            [
                Number(id_evento),
                Number(id_crianca),
                Number(id_responsavel_entrada),
                pulseira_identificacao,
                observacoes_turno || ''
            ]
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

        const [result] = await pool.query(
            `UPDATE presenca_espaco_kids
             SET id_responsavel_saida = ?,
                 data_hora_saida = NOW(),
                 status = 'AUSENTE',
                 observacoes_turno = ?
             WHERE id_presenca = ?`,
            [id_responsavel_saida, observacoes_turno || '', id_presenca]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({ erro: 'Registro de presença não encontrado.' });
        }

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
        const termo = String(req.query.termo || '').trim();
        if (!termo) return res.json([]);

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
              AND UPPER(TRIM(p.status)) = 'PRESENTE'`,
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
