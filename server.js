import express from 'express';
import { query as hytaleQuery } from '@hytaleone/query';

const app = express();
const port = process.env.PORT || 3000;

app.get('/api/status', async (req, res) => {
    const host = req.query.ip;
    const requestedPort = parseInt(req.query.port) || 5520;

    if (!host) {
        return res.status(400).json({ error: 'IP parameter is required' });
    }

    console.log(`\n====================================`);
    console.log(`[Target] Пингуем ${host}:${requestedPort}...`);

    // ПОПЫТКА 1: НОВЫЙ ПРОТОКОЛ (Nitrado HTTP Plugin)
    try {
        console.log(`[Nitrado HTTP] Запрашиваем http://${host}:${requestedPort}/ ...`);

        // Делаем HTTP GET запрос к серверу (с таймаутом 2.5 сек)
        const nitradoResponse = await fetch(`http://${host}:${requestedPort}/`, {
            signal: AbortSignal.timeout(2500)
        });

        const nitradoData = await nitradoResponse.json();

        // Проверяем, есть ли нужные нам данные (Nitrado отдает секцию Basic)
        if (nitradoData && (nitradoData.Basic || nitradoData.players !== undefined)) {
            // Извлекаем онлайн (структура может немного отличаться, берем разные варианты)
            const online = nitradoData.Basic?.players?.online ?? nitradoData.players ?? 0;
            const max = nitradoData.Basic?.players?.max ?? nitradoData.maxPlayers ?? 0;

            console.log(`[Nitrado HTTP] УСПЕХ! Игроков: ${online}`);
            return res.json({ online: true, protocol: 'hytale_nitrado_http', players: online, max: max });
        }
    } catch (e) {
        console.log(`[Nitrado HTTP] Нет ответа или сервер без плагина.`);
    }

    // ПОПЫТКА 2: СТАРЫЙ ПРОТОКОЛ (Hytale UDP)
    try {
        console.log(`[Hytale UDP] Опрашиваем по старому протоколу...`);
        const hytaleResult = await hytaleQuery(host, requestedPort, { timeout: 2000, full: false });

        console.log(`[Hytale UDP] УСПЕХ! Игроков: ${hytaleResult.currentPlayers}`);
        return res.json({ online: true, protocol: 'hytale_old_udp', players: hytaleResult.currentPlayers, max: hytaleResult.maxPlayers });
    } catch (e) {
        console.log(`[Hytale UDP] Нет ответа.`);
    }

        // ПОПЫТКА 3 и 4: MINECRAFT FALLBACK (Через мощный mcstatus.io)
        console.log(`[Minecraft] Пробуем пробить защиту через mcstatus.io...`);
        const queryAddress = (requestedPort === 5520) ? host : `${host}:${requestedPort}`;

        try {
        // Java
        const javaResponse = await fetch(`https://api.mcstatus.io/v2/status/java/${queryAddress}`);
        const javaData = await javaResponse.json();

        if (javaData.online) {
            console.log(`[Minecraft Java] УСПЕХ! Игроков: ${javaData.players.online}`);
            return res.json({ online: true, protocol: 'minecraft_java_mcstatus', players: javaData.players.online, max: javaData.players.max });
        }

        // Bedrock
        const bedrockResponse = await fetch(`https://api.mcstatus.io/v2/status/bedrock/${queryAddress}`);
        const bedrockData = await bedrockResponse.json();

        if (bedrockData.online) {
            console.log(`[Minecraft Bedrock] УСПЕХ! Игроков: ${bedrockData.players.online}`);
            return res.json({ online: true, protocol: 'minecraft_bedrock_mcstatus', players: bedrockData.players.online, max: bedrockData.players.max });
        }

        console.log(`[Итог] Сервер ${host} полностью оффлайн.`);
        return res.json({ online: false, protocol: 'none', players: 0, max: 0, error: 'Server offline' });

    } catch (apiError) {
        console.log(`[Ошибка API] ${apiError.message}`);
        return res.json({ online: false, protocol: 'none', players: 0, max: 0, error: 'API Error' });
    }
});

app.listen(port, () => {
    console.log(`Next-Gen Query API listening on port ${port}`);
});