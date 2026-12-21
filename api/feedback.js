const ALLOWED_TOPICS = new Set([
  'Вопрос по сборке',
  'Ошибка на сайте',
  'Предложение',
  'Другое',
]);

function escapeHtml(text) {
  return String(text)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

function cleanLine(value, maxLen) {
  return String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

function cleanMessage(value, maxLen) {
  return String(value ?? '')
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, maxLen);
}

export async function POST(request) {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const chatId = process.env.TELEGRAM_CHAT_ID?.trim();

  if (!token || !chatId) {
    console.error('[feedback] Missing TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID environment variables');
    return Response.json(
      { ok: false, error: 'Отправка в Telegram ещё не подключена. Попробуйте позже.' },
      { status: 503 },
    );
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ ok: false, error: 'Некорректный формат запроса.' }, { status: 400 });
  }

  // Антиспам: скрытое поле-ловушка (обычный пользователь его не видит и не заполняет)
  if (typeof body?.website === 'string' && body.website.trim().length > 0) {
    return Response.json({ ok: true });
  }

  // Антиспам: слишком быстрая отправка сразу после открытия формы (< 1.5 сек)
  if (typeof body?.elapsedMs === 'number' && body.elapsedMs >= 0 && body.elapsedMs < 1500) {
    return Response.json({ ok: false, error: 'Подождите секунду и отправьте ещё раз.' }, { status: 429 });
  }

  const message = cleanMessage(body?.message, 1500);
  if (message.length < 5) {
    return Response.json({ ok: false, error: 'Напишите хотя бы пару слов (от 5 символов).' }, { status: 400 });
  }

  const contact = cleanLine(body?.contact, 120);
  const rawTopic = cleanLine(body?.topic, 40);
  const topic = ALLOWED_TOPICS.has(rawTopic) ? rawTopic : 'Другое';
  const rawPage = cleanLine(body?.page, 300);
  const safePage = rawPage.startsWith('/') ? rawPage : '';
  const origin = cleanLine(request.headers.get('origin') || '', 120);
  const pageUrl = safePage && /^https?:\/\//i.test(origin) ? origin + safePage : safePage;

  const lines = [
    '<b>📩 Сообщение с сайта IT 3D</b>',
    `<b>Тема:</b> ${escapeHtml(topic)}`,
  ];
  if (contact) lines.push(`<b>От:</b> ${escapeHtml(contact)}`);
  if (pageUrl) lines.push(`<b>Страница:</b> ${escapeHtml(pageUrl)}`);
  lines.push('', escapeHtml(message));

  try {
    const tgRes = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: lines.join('\n'),
        parse_mode: 'HTML',
        disable_web_page_preview: true,
      }),
      signal: AbortSignal.timeout(8000),
    });

    if (!tgRes.ok) {
      const errBody = await tgRes.text().catch(() => '');
      console.error('[feedback] Telegram API error:', tgRes.status, errBody.slice(0, 300));
      return Response.json(
        { ok: false, error: 'Не удалось доставить сообщение. Попробуйте позже.' },
        { status: 502 },
      );
    }

    return Response.json({ ok: true });
  } catch (err) {
    console.error('[feedback] Telegram request failed:', err);
    return Response.json(
      { ok: false, error: 'Ошибка соединения при отправке. Попробуйте ещё раз.' },
      { status: 502 },
    );
  }
}
