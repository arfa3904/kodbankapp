const express = require('express');
const router = express.Router();

function getHfApiKey() {
    return process.env.HF_API_KEY || process.env.HF_TOKEN || process.env.HUGGINGFACE_API_KEY || '';
}
const MODELS = [
    'google/flan-t5-small',
    'google/flan-t5-base',
    'microsoft/DialoGPT-small'
];

function parseGeneratedText(data, inputPrompt) {
    if (!data) return '';
    let raw = '';
    if (typeof data === 'string') raw = data;
    else if (Array.isArray(data) && data.length > 0) {
        const first = data[0];
        if (typeof first === 'string') raw = first;
        else if (first && typeof first.generated_text === 'string') raw = first.generated_text;
    } else if (typeof data.generated_text === 'string') {
        raw = data.generated_text;
    }
    if (!raw || !raw.trim()) return '';
    raw = raw.trim();
    if (inputPrompt && raw.toLowerCase().startsWith(inputPrompt.toLowerCase())) {
        raw = raw.slice(inputPrompt.length).trim();
    }
    return raw;
}

function localKaiReply(inputText) {
    const text = String(inputText || '').trim();
    const t = text.toLowerCase();
    if (!text) return "Please type a message and I'll help.";
    if (t.includes('how to make') || t.includes('recipe') || t.includes('cook')) {
        const subject = text.replace(/how to make|recipe|cook/gi, '').trim() || 'that dish';
        return `Quick recipe for ${subject}: 1) Prep ingredients. 2) Heat oil/butter, add aromatics. 3) Add main ingredients and spices. 4) Cook until done, adjusting salt. 5) Finish with garnish and serve hot. If you want, I can give a detailed step-by-step version.`;
    }
    if (t.includes('who are you') || t.includes('what can you do')) {
        return "I'm KAI, your assistant. I can answer general questions (study, writing, ideas, recipes, coding basics) and also help with KODBANK tasks like balance checks and transfers.";
    }
    if (t.includes('balance')) return "To check your balance, open Dashboard and click 'Check Balance'.";
    if (t.includes('transfer') || t.includes('send money')) return "To transfer money: enter recipient account ID or email, enter amount, then click 'Send Money'.";
    if (t.includes('register') || t.includes('signup') || t.includes('sign up')) return 'Use the Register page to create an account. New accounts start with ₹500000.';
    if (t.includes('login') || t.includes('sign in')) return 'Use your registered email and password on the Login page.';
    if (t.includes('hello') || t.includes('hi') || t.includes('hey')) return 'Hi! Ask me any general question, or ask for banking help.';
    if (t.includes('explain') || t.includes('what is') || t.includes('difference between')) {
        return "Good question. I can explain concepts in simple terms. Tell me your exact topic and preferred depth: short, medium, or detailed.";
    }
    return "I can help with general questions too. Ask me anything (for example: learning, writing, coding, recipes, or daily productivity), and I will respond.";
}

async function tryModel(modelUrl, inputText, apiKey) {
    const prompt = 'You are a helpful, concise AI assistant. Answer clearly and directly.\nUser: ' + inputText + '\nAssistant:';
    const headers = {
        'Content-Type': 'application/json'
    };
    if (apiKey) {
        headers.Authorization = 'Bearer ' + apiKey;
    }

    const res = await fetch(modelUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({
            inputs: prompt,
            parameters: {
                max_new_tokens: 220,
                temperature: 0.7,
                return_full_text: false
            }
        })
    });
    const raw = await res.text();
    let data = null;
    try {
        data = raw ? JSON.parse(raw) : null;
    } catch (_) {
        return { ok: false, status: res.status, error: 'Invalid JSON' };
    }
    if (!res.ok) {
        return { ok: false, status: res.status, error: data?.error || data?.message || raw };
    }
    const text = parseGeneratedText(data, inputText);
    return { ok: true, text: text || null };
}

router.post('/api/kai-chat', async (req, res) => {
    const userMessage = req.body && (req.body.message !== undefined ? req.body.message : req.body.inputs);
    const text = typeof userMessage === 'string' ? userMessage.trim() : '';

    if (!text) {
        return res.status(400).json({ error: 'Message is required', text: '' });
    }

    const hfApiKey = getHfApiKey();

    const modelList = process.env.MODEL_NAME
        ? [process.env.MODEL_NAME].concat(MODELS.filter(m => m !== process.env.MODEL_NAME))
        : MODELS;

    for (const modelId of modelList) {
        const url = 'https://api-inference.huggingface.co/models/' + modelId;
        try {
            let result = await tryModel(url, text, hfApiKey);
            if (result.ok && result.text) {
                return res.json({ text: result.text });
            }
            if (result.status === 503) {
                await new Promise(r => setTimeout(r, 3000));
                result = await tryModel(url, text, hfApiKey);
                if (result.ok && result.text) {
                    return res.json({ text: result.text });
                }
            }
        } catch (err) {
            console.error('KAI: model failed', modelId, err.message);
        }
    }

    const fallback = localKaiReply(text);
    return res.json({
        text: fallback
    });
});

module.exports = router;
