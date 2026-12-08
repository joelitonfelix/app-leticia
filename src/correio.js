// Envio de e-mail pela API da Brevo (HTTPS). O Railway bloqueia SMTP nos planos Free e Hobby,
// então o envio é por API. Sem BREVO_API_KEY e EMAIL_REMETENTE, o app funciona normalmente e só
// não manda e-mails (o link de redefinição aparece no log do servidor, para teste local).

function criarCorreio(env = process.env) {
  const chave = (env.BREVO_API_KEY || '').trim();
  const remetente = (env.EMAIL_REMETENTE || '').trim();
  if (!chave || !remetente) {
    return {
      configurado: false,
      async enviar(m) {
        console.log(`[e-mail não configurado] para ${m.para} | ${m.assunto}\n${m.texto}`);
      },
    };
  }
  return {
    configurado: true,
    async enviar({ para, nome, assunto, texto, html }) {
      const r = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: { 'api-key': chave, 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({
          sender: { name: 'Study Rats', email: remetente },
          to: [{ email: para, name: nome || undefined }],
          subject: assunto,
          textContent: texto,
          htmlContent: html,
        }),
        signal: AbortSignal.timeout(15000),
      });
      if (!r.ok) {
        const corpo = await r.text().catch(() => '');
        throw new Error(`Brevo respondeu ${r.status}: ${corpo.slice(0, 300)}`);
      }
    },
  };
}

module.exports = { criarCorreio };
