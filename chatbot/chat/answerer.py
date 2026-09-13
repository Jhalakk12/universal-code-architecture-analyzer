"""
Single Groq LLM call per user message.

Uses llama-3.1-8b-instant via Groq's API.
Smaller model = higher free tier limits and faster responses.
"""

from __future__ import annotations
from typing import TYPE_CHECKING
from groq import Groq

if TYPE_CHECKING:
    from conversation.store import Conversation
from chat.context import build_system_prompt, build_system_prompt_from_graph


def get_answer(client: Groq, conversation: Conversation, user_message: str) -> str:
    if conversation.rag is not None:
        graph_context = conversation.rag.query(user_message)
        system_prompt = build_system_prompt_from_graph(graph_context)
    else:
        system_prompt = build_system_prompt(conversation.context_json)

    messages = (
        [{"role": "system", "content": system_prompt}]
        + conversation.messages
        + [{"role": "user", "content": user_message}]
    )

    try:
        response = client.chat.completions.create(
            model="openai/gpt-oss-20b",
            max_tokens=3072,
            messages=messages,
        )
        return response.choices[0].message.content
    except Exception as e:
        print(f"[Groq error] {type(e).__name__}: {e}")
        raise