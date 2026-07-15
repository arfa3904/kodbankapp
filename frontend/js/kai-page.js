(function () {
    var STORAGE_KEY = 'kodbank_kai_chats';
    var CURRENT_CHAT_ID_KEY = 'kodbank_kai_current_id';

    var messagesWrap = document.getElementById('kai-messages-wrap');
    var greeting = document.getElementById('kai-greeting');
    var messagesEl = document.getElementById('kai-messages');
    var form = document.getElementById('kai-form');
    var input = document.getElementById('kai-input');
    var sendBtn = document.getElementById('kai-send');
    var btnNew = document.getElementById('kai-btn-new');
    var chatList = document.getElementById('kai-chat-list');
    var searchInput = document.getElementById('kai-search');
    var openMenuChatId = null;

    function now() {
        return Date.now();
    }

    function generateId() {
        return 'chat_' + now() + '_' + Math.random().toString(36).slice(2, 9);
    }

    function defaultChat() {
        return {
            id: generateId(),
            title: 'New chat',
            pinned: false,
            updatedAt: now(),
            messages: []
        };
    }

    function getChats() {
        try {
            var raw = localStorage.getItem(STORAGE_KEY);
            var parsed = raw ? JSON.parse(raw) : [];
            if (!Array.isArray(parsed)) return [];
            return parsed.map(function (c) {
                return {
                    id: c.id || generateId(),
                    title: c.title || 'New chat',
                    pinned: c.pinned === true,
                    updatedAt: Number(c.updatedAt || now()),
                    messages: Array.isArray(c.messages) ? c.messages : []
                };
            });
        } catch (_) {
            return [];
        }
    }

    function saveChats(chats) {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(chats));
        } catch (_) {}
    }

    function getCurrentChatId() {
        try {
            return localStorage.getItem(CURRENT_CHAT_ID_KEY);
        } catch (_) {
            return null;
        }
    }

    function setCurrentChatId(id) {
        try {
            localStorage.setItem(CURRENT_CHAT_ID_KEY, id || '');
        } catch (_) {}
    }

    function sortedChats(chats) {
        return chats.slice().sort(function (a, b) {
            if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
            return (b.updatedAt || 0) - (a.updatedAt || 0);
        });
    }

    function titleFromMessages(messages) {
        for (var i = 0; i < messages.length; i++) {
            if (messages[i].role === 'user' && messages[i].content) {
                var t = messages[i].content.trim().slice(0, 44);
                return t || 'New chat';
            }
        }
        return 'New chat';
    }

    function getCurrentChatOrCreate() {
        var chats = getChats();
        var currentId = getCurrentChatId();
        var current = chats.find(function (c) { return c.id === currentId; });
        if (!current) {
            current = defaultChat();
            chats.unshift(current);
            saveChats(chats);
            setCurrentChatId(current.id);
        }
        return current;
    }

    function upsertChat(chat) {
        var chats = getChats();
        var idx = chats.findIndex(function (c) { return c.id === chat.id; });
        chat.updatedAt = now();
        if (idx >= 0) chats[idx] = chat;
        else chats.push(chat);
        saveChats(chats);
        setCurrentChatId(chat.id);
    }

    function removeChat(chatId) {
        var chats = getChats().filter(function (c) { return c.id !== chatId; });
        saveChats(chats);
        if (getCurrentChatId() === chatId) {
            if (chats.length > 0) setCurrentChatId(sortedChats(chats)[0].id);
            else {
                var c = defaultChat();
                saveChats([c]);
                setCurrentChatId(c.id);
            }
        }
    }

    function renderMessages(messages) {
        if (!messagesEl) return;
        messagesEl.innerHTML = '';
        if (!messages || messages.length === 0) {
            if (messagesWrap) messagesWrap.classList.remove('has-messages');
            if (greeting) greeting.style.display = 'flex';
            return;
        }
        if (messagesWrap) messagesWrap.classList.add('has-messages');
        if (greeting) greeting.style.display = 'none';
        messages.forEach(function (m) {
            var block = document.createElement('div');
            block.className = 'kai-msg-block ' + m.role;
            var bubble = document.createElement('div');
            bubble.className = 'kai-msg-bubble';
            bubble.textContent = m.content || '';
            block.appendChild(bubble);
            messagesEl.appendChild(block);
        });
        messagesEl.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }

    function renderChatList() {
        if (!chatList) return;
        var q = searchInput ? searchInput.value.trim().toLowerCase() : '';
        var currentId = getCurrentChatId();
        var chats = sortedChats(getChats());

        chatList.innerHTML = '';
        chats.forEach(function (c) {
            var titleText = c.title || 'New chat';
            if (q && titleText.toLowerCase().indexOf(q) === -1) return;

            var row = document.createElement('div');
            row.className = 'kai-chat-row' + (c.id === currentId ? ' active' : '');

            var openBtn = document.createElement('button');
            openBtn.type = 'button';
            openBtn.className = 'kai-chat-item';
            openBtn.textContent = (c.pinned ? '📌 ' : '') + titleText;
            openBtn.addEventListener('click', function () {
                setCurrentChatId(c.id);
                renderMessages(c.messages || []);
                renderChatList();
            });

            var menuWrap = document.createElement('div');
            menuWrap.className = 'kai-chat-menu-wrap';

            var menuBtn = document.createElement('button');
            menuBtn.type = 'button';
            menuBtn.className = 'kai-chat-menu-btn';
            menuBtn.title = 'Chat options';
            menuBtn.textContent = '⋯';
            menuBtn.addEventListener('click', function (e) {
                e.stopPropagation();
                openMenuChatId = openMenuChatId === c.id ? null : c.id;
                renderChatList();
            });

            var menu = document.createElement('div');
            menu.className = 'kai-chat-menu' + (openMenuChatId === c.id ? ' open' : '');

            var renameItem = document.createElement('button');
            renameItem.type = 'button';
            renameItem.className = 'kai-chat-menu-item';
            renameItem.textContent = 'Rename';
            renameItem.addEventListener('click', function (e) {
                e.stopPropagation();
                var name = window.prompt('Rename chat:', c.title || 'New chat');
                if (name && name.trim()) {
                    c.title = name.trim().slice(0, 80);
                    upsertChat(c);
                }
                openMenuChatId = null;
                renderChatList();
            });

            var pinItem = document.createElement('button');
            pinItem.type = 'button';
            pinItem.className = 'kai-chat-menu-item';
            pinItem.textContent = c.pinned ? 'Unpin chat' : 'Pin chat';
            pinItem.addEventListener('click', function (e) {
                e.stopPropagation();
                c.pinned = !c.pinned;
                upsertChat(c);
                openMenuChatId = null;
                renderChatList();
            });

            var deleteItem = document.createElement('button');
            deleteItem.type = 'button';
            deleteItem.className = 'kai-chat-menu-item danger';
            deleteItem.textContent = 'Delete';
            deleteItem.addEventListener('click', function (e) {
                e.stopPropagation();
                if (!window.confirm('Delete this chat?')) return;
                removeChat(c.id);
                openMenuChatId = null;
                var freshCurrent = getCurrentChatOrCreate();
                renderMessages(freshCurrent.messages);
                renderChatList();
            });

            menu.appendChild(renameItem);
            menu.appendChild(pinItem);
            menu.appendChild(deleteItem);
            menuWrap.appendChild(menuBtn);
            menuWrap.appendChild(menu);
            row.appendChild(openBtn);
            row.appendChild(menuWrap);
            chatList.appendChild(row);
        });
    }

    function addLoading() {
        if (!messagesEl) return;
        var block = document.createElement('div');
        block.className = 'kai-msg-block ai';
        block.id = 'kai-loading-block';
        block.innerHTML = '<div class="kai-msg-loading-bubble"><span class="kai-spinner"></span><span>Thinking...</span></div>';
        messagesEl.appendChild(block);
        messagesEl.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }

    function removeLoading() {
        var el = document.getElementById('kai-loading-block');
        if (el) el.remove();
    }

    function setLoading(loading) {
        if (sendBtn) sendBtn.disabled = loading;
        if (input) input.disabled = loading;
    }

    if (btnNew) {
        btnNew.addEventListener('click', function () {
            var newChat = defaultChat();
            var chats = getChats();
            chats.push(newChat);
            saveChats(chats);
            setCurrentChatId(newChat.id);
            renderMessages([]);
            renderChatList();
            if (input) input.focus();
        });
    }

    if (searchInput) {
        searchInput.addEventListener('input', renderChatList);
    }

    document.addEventListener('click', function () {
        if (openMenuChatId !== null) {
            openMenuChatId = null;
            renderChatList();
        }
    });

    if (form && input) {
        form.addEventListener('submit', async function (e) {
            e.preventDefault();
            var text = input.value.trim();
            if (!text) return;

            input.value = '';
            var current = getCurrentChatOrCreate();
            current.messages.push({ role: 'user', content: text });
            current.title = titleFromMessages(current.messages);
            upsertChat(current);
            renderMessages(current.messages);
            renderChatList();
            addLoading();
            setLoading(true);

            try {
                var res = await fetch(window.location.origin + '/api/kai-chat', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    credentials: 'include',
                    body: JSON.stringify({ message: text })
                });
                var data = await res.json();
                var reply = (data && data.text) ? data.text : (data && data.error ? data.error : 'Sorry, I could not respond.');
                current = getCurrentChatOrCreate();
                current.messages.push({ role: 'ai', content: reply });
                current.title = titleFromMessages(current.messages);
                upsertChat(current);
                removeLoading();
                renderMessages(current.messages);
                renderChatList();
            } catch (_) {
                current = getCurrentChatOrCreate();
                current.messages.push({ role: 'ai', content: 'Network error. Please try again.' });
                upsertChat(current);
                removeLoading();
                renderMessages(current.messages);
                renderChatList();
            } finally {
                setLoading(false);
            }
        });
    }

    (function init() {
        var current = getCurrentChatOrCreate();
        renderMessages(current.messages || []);
        renderChatList();
    })();
})();
