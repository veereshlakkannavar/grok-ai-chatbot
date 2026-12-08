const DOMAIN_INFO = {
  college: {
    title: "College Queries Assistant",
    subtitle: "Ask about courses, exams, assignments, or campus life",
    starters: [
      "How should I prepare for my 5th semester AI exam?",
      "Explain the structure of a good engineering assignment report.",
      "What are the best placement preparation tips for CSE students?"
    ]
  },
  education: {
    title: "Education & Study Tutor",
    subtitle: "Step-by-step explanations, coding help, and concept clarity",
    starters: [
      "Explain A* search algorithm with a simple example.",
      "What is the difference between BFS and DFS?",
      "How do neural networks learn using backpropagation?"
    ]
  },
  healthcare: {
    title: "Healthcare Information Assistant",
    subtitle: "General wellness, symptom info, and preventive care guidance",
    starters: [
      "What are good daily habits for better sleep and focus?",
      "How can students manage exam stress naturally?",
      "What are common signs of dehydration?"
    ]
  },
  banking: {
    title: "Banking & Finance Assistant",
    subtitle: "Learn about savings, loans, UPI, interest rates, and budgeting",
    starters: [
      "How does compound interest work on a savings account?",
      "What is the difference between a credit card and a debit card?",
      "How can a college student start budgeting monthly expenses?"
    ]
  }
};

const STORAGE_KEY = "grok_chat_sessions_v1";

let sessions = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
let activeSessionId = sessions.length ? sessions[0].id : null;
let speakEnabled = false;
let recognition = null;
let isRecording = false;

const domainSelect = document.getElementById("domainSelect");
const languageSelect = document.getElementById("languageSelect");
const modelSelect = document.getElementById("modelSelect");
const apiKeyInput = document.getElementById("apiKeyInput");
const historyList = document.getElementById("historyList");
const chatMessages = document.getElementById("chatMessages");
const userInput = document.getElementById("userInput");
const sendBtn = document.getElementById("sendBtn");
const micBtn = document.getElementById("micBtn");
const newChatBtn = document.getElementById("newChatBtn");
const clearBtn = document.getElementById("clearBtn");
const downloadBtn = document.getElementById("downloadBtn");
const speakToggleBtn = document.getElementById("speakToggleBtn");
const activeDomainTitle = document.getElementById("activeDomainTitle");
const activeDomainSubtitle = document.getElementById("activeDomainSubtitle");

function saveSessions() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions));
}

function createSession() {
  const id = "chat_" + Date.now();
  const session = {
    id,
    title: "New Conversation",
    domain: domainSelect.value,
    language: languageSelect.value,
    messages: []
  };
  sessions.unshift(session);
  activeSessionId = id;
  saveSessions();
  renderHistory();
  renderMessages();
}

function getActiveSession() {
  return sessions.find((s) => s.id === activeSessionId);
}

function updateDomainHeader() {
  const info = DOMAIN_INFO[domainSelect.value] || DOMAIN_INFO.education;
  activeDomainTitle.textContent = info.title;
  activeDomainSubtitle.textContent = info.subtitle;
}

function renderHistory() {
  historyList.innerHTML = "";
  sessions.forEach((s) => {
    const div = document.createElement("div");
    div.className = "history-item" + (s.id === activeSessionId ? " active" : "");
    div.textContent = s.title || "New Conversation";
    div.onclick = () => {
      activeSessionId = s.id;
      domainSelect.value = s.domain || "college";
      languageSelect.value = s.language || "English";
      updateDomainHeader();
      renderHistory();
      renderMessages();
    };
    historyList.appendChild(div);
  });
}

function renderMessages() {
  const session = getActiveSession();
  chatMessages.innerHTML = "";

  if (!session || session.messages.length === 0) {
    const info = DOMAIN_INFO[domainSelect.value] || DOMAIN_INFO.education;
    const card = document.createElement("div");
    card.className = "welcome-card";
    card.innerHTML = `
      <h3>${info.title}</h3>
      <p>${info.subtitle}</p>
      <div class="starter-prompts"></div>
    `;
    const startersDiv = card.querySelector(".starter-prompts");
    info.starters.forEach((text) => {
      const chip = document.createElement("button");
      chip.className = "starter-chip";
      chip.textContent = text;
      chip.onclick = () => {
        userInput.value = text;
        sendMessage();
      };
      startersDiv.appendChild(chip);
    });
    chatMessages.appendChild(card);
    return;
  }

  session.messages.forEach((m) => {
    const div = document.createElement("div");
    div.className = `message ${m.role}`;
    div.textContent = m.content;
    chatMessages.appendChild(div);
  });
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

function speakText(text) {
  if (!speakEnabled || !("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  const selectedOption = languageSelect.options[languageSelect.selectedIndex];
  utter.lang = selectedOption.dataset.lang || "en-US";
  window.speechSynthesis.speak(utter);
}

async function sendMessage() {
  const text = userInput.value.trim();
  if (!text) return;

  if (!getActiveSession()) {
    createSession();
  }
  const session = getActiveSession();
  session.domain = domainSelect.value;
  session.language = languageSelect.value;

  if (session.messages.length === 0) {
    session.title = text.slice(0, 36) + (text.length > 36 ? "..." : "");
  }

  session.messages.push({ role: "user", content: text });
  userInput.value = "";
  saveSessions();
  renderHistory();
  renderMessages();

  const loadingDiv = document.createElement("div");
  loadingDiv.className = "message assistant";
  loadingDiv.textContent = "Thinking...";
  chatMessages.appendChild(loadingDiv);
  chatMessages.scrollTop = chatMessages.scrollHeight;

  try {
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        domain: domainSelect.value,
        language: languageSelect.value,
        model: modelSelect.value,
        api_key: apiKeyInput ? apiKeyInput.value.trim() : "",
        messages: session.messages
      })
    });
    const data = await res.json();
    loadingDiv.remove();

    if (!res.ok) {
      const errDiv = document.createElement("div");
      errDiv.className = "message error";
      errDiv.textContent = data.error || "Failed to get response from Grok API.";
      chatMessages.appendChild(errDiv);
      return;
    }

    session.messages.push({ role: "assistant", content: data.reply });
    saveSessions();
    renderMessages();
    speakText(data.reply);
  } catch (err) {
    loadingDiv.remove();
    const errDiv = document.createElement("div");
    errDiv.className = "message error";
    errDiv.textContent = "Network error: " + err.message;
    chatMessages.appendChild(errDiv);
  }
}

// Voice Input (Web Speech API)
function toggleVoiceInput() {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    alert("Voice input is not supported in this browser. Please use Chrome or Edge.");
    return;
  }

  if (isRecording && recognition) {
    recognition.stop();
    return;
  }

  recognition = new SpeechRecognition();
  const selectedOption = languageSelect.options[languageSelect.selectedIndex];
  recognition.lang = selectedOption.dataset.lang || "en-US";
  recognition.interimResults = false;

  recognition.onstart = () => {
    isRecording = true;
    micBtn.classList.add("recording");
  };

  recognition.onresult = (event) => {
    const transcript = event.results[0][0].transcript;
    userInput.value = (userInput.value ? userInput.value + " " : "") + transcript;
  };

  recognition.onerror = (event) => {
    console.error("Speech recognition error:", event.error);
  };

  recognition.onend = () => {
    isRecording = false;
    micBtn.classList.remove("recording");
  };

  recognition.start();
}

// Event Listeners
sendBtn.onclick = sendMessage;
userInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    sendMessage();
  }
});

micBtn.onclick = toggleVoiceInput;
newChatBtn.onclick = createSession;

domainSelect.onchange = () => {
  updateDomainHeader();
  const session = getActiveSession();
  if (session && session.messages.length === 0) {
    session.domain = domainSelect.value;
    saveSessions();
    renderMessages();
  }
};

languageSelect.onchange = () => {
  const session = getActiveSession();
  if (session) {
    session.language = languageSelect.value;
    saveSessions();
  }
};

clearBtn.onclick = () => {
  const session = getActiveSession();
  if (!session) return;
  session.messages = [];
  session.title = "New Conversation";
  saveSessions();
  renderHistory();
  renderMessages();
};

downloadBtn.onclick = () => {
  const session = getActiveSession();
  if (!session || session.messages.length === 0) {
    alert("No messages to download yet.");
    return;
  }
  const lines = [
    `Grok AI Chatbot Transcript`,
    `Domain: ${session.domain}`,
    `Language: ${session.language}`,
    `Date: ${new Date().toLocaleString()}`,
    `----------------------------------------`,
    ""
  ];
  session.messages.forEach((m) => {
    lines.push(`[${m.role.toUpperCase()}]: ${m.content}\n`);
  });

  const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `grok-chat-${session.domain}-${Date.now()}.txt`;
  a.click();
  URL.revokeObjectURL(url);
};

speakToggleBtn.onclick = () => {
  speakEnabled = !speakEnabled;
  speakToggleBtn.textContent = speakEnabled ? "🔊 Voice Output: On" : "🔊 Voice Output: Off";
  if (!speakEnabled && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
};

// Initialize
if (!activeSessionId) {
  createSession();
} else {
  const s = getActiveSession();
  if (s) {
    domainSelect.value = s.domain || "college";
    languageSelect.value = s.language || "English";
  }
  updateDomainHeader();
  renderHistory();
  renderMessages();
}
