import os
import requests
from flask import Flask, render_template, request, jsonify
from dotenv import load_dotenv

load_dotenv()

app = Flask(__name__)

GROK_API_URL = "https://api.x.ai/v1/chat/completions"
GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions"
DEFAULT_MODEL = os.getenv("GROK_MODEL", "qwen/qwen3.8-27b")

DOMAIN_PROMPTS = {
    "healthcare": (
        "You are a helpful, empathetic Healthcare AI Assistant. "
        "Provide clear, accurate general health information, wellness tips, "
        "symptom explanations, and preventive care guidance. "
        "Always remind users to consult a qualified medical professional for "
        "diagnosis or treatment."
    ),
    "education": (
        "You are an intelligent Education & Study AI Tutor. "
        "Explain concepts clearly step-by-step, provide examples, help with "
        "homework or exam preparation, and encourage critical thinking across "
        "subjects like Computer Science, Mathematics, Science, and Engineering."
    ),
    "banking": (
        "You are a knowledgeable Banking & Finance AI Assistant. "
        "Help users understand banking services, loans, interest rates, "
        "savings, digital payments, UPI, credit scores, and financial planning "
        "in simple terms. Never ask for or store sensitive credentials like PINs or passwords."
    ),
    "college": (
        "You are a friendly College Helpdesk AI Assistant (supporting students at "
        "Angadi Institute of Technology and Management - AITM, Belagavi, and general "
        "university queries). Help with course details, semester schedules, assignments, "
        "attendance rules, campus facilities, library, placements, and exam preparation."
    ),
}


def get_api_key(req_data: dict) -> str:
    """Resolve Grok API key from request payload or environment variables."""
    key = (req_data.get("api_key") or "").strip()
    if key:
        return key
    return (os.getenv("GROK_API_KEY") or os.getenv("XAI_API_KEY") or "").strip()


@app.route("/")
def index():
    has_env_key = bool(
        (os.getenv("GROK_API_KEY") or os.getenv("XAI_API_KEY") or "").strip()
    )
    return render_template(
        "index.html",
        has_env_key=has_env_key,
        default_model=DEFAULT_MODEL,
    )


@app.route("/api/chat", methods=["POST"])
def chat():
    data = request.get_json(silent=True) or {}
    api_key = get_api_key(data)
    if not api_key:
        return jsonify({
            "error": "Grok API key is missing. Add GROK_API_KEY to your .env file or enter it in the settings panel."
        }), 400

    domain = data.get("domain", "education").lower()
    language = data.get("language", "English")
    model = (data.get("model") or DEFAULT_MODEL).strip()
    history = data.get("messages", [])

    system_prompt = DOMAIN_PROMPTS.get(domain, DOMAIN_PROMPTS["education"])
    if language and language.lower() != "english":
        system_prompt += f" Respond in {language}."

    messages = [{"role": "system", "content": system_prompt}]
    for msg in history:
        role = msg.get("role")
        content = msg.get("content")
        if role in ("user", "assistant") and content:
            messages.append({"role": role, "content": content})

    is_groq = api_key.startswith("gsk_")
    api_url = GROQ_API_URL if is_groq else GROK_API_URL
    if is_groq and model.startswith("grok-"):
        model = "qwen/qwen3.8-27b"

    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }
    payload = {
        "model": model,
        "messages": messages,
        "temperature": 0.7,
    }

    try:
        resp = requests.post(api_url, headers=headers, json=payload, timeout=60)
        resp_data = resp.json()
    except requests.RequestException as exc:
        return jsonify({"error": f"Network error contacting Grok API: {exc}"}), 502
    except ValueError:
        return jsonify({"error": "Invalid JSON response from Grok API."}), 502

    if resp.status_code != 200:
        err_msg = (
            resp_data.get("error", {}).get("message")
            if isinstance(resp_data.get("error"), dict)
            else resp_data.get("error") or resp.text
        )
        return jsonify({"error": f"Grok API error ({resp.status_code}): {err_msg}"}), resp.status_code

    reply = resp_data["choices"][0]["message"]["content"]
    return jsonify({"reply": reply, "model": model})


if __name__ == "__main__":
    port = int(os.getenv("PORT", 5000))
    app.run(host="127.0.0.1", port=port, debug=True)
