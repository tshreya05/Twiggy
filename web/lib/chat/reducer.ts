import type { ChatEvent } from "../api/client";
import type { MenuDish, PreviewOrder, RestaurantSummary } from "../api/types";

export type Part =
  | { kind: "text"; text: string }
  | { kind: "restaurants"; restaurants: RestaurantSummary[]; total?: number }
  | { kind: "dishes"; restaurant_id: string; restaurant_name: string; dishes: MenuDish[] }
  | { kind: "preview"; preview: PreviewOrder }
  | { kind: "order"; order_id: string };

export interface ToolStep {
  call_id: string;
  name: string;
  args: unknown;
  status: "running" | "ok" | "error";
  duration_ms?: number;
  result?: unknown;
  error?: string;
}

export type Message =
  | { role: "user"; id: string; text: string }
  | {
      role: "genie";
      id: string;
      parts: Part[];
      steps: ToolStep[];
      status: "streaming" | "done" | "stopped" | "error";
      error?: string;
    };

export interface ChatState {
  conversationId: string | null;
  messages: Message[];
  streaming: boolean;
}

export type Action =
  | { type: "USER_SENT"; id: string; genieId: string; text: string }
  | { type: "STREAM_EVENT"; event: ChatEvent }
  | { type: "RESET" }
  /** Shows another chat: the one kept for the person now being ordered for. */
  | { type: "LOAD"; chat: ChatState }
  | { type: "TURN_FINISHED"; reason: "done" | "stopped" | "error"; error?: string };

export const initialChatState: ChatState = { conversationId: null, messages: [], streaming: false };

type GenieMessage = Extract<Message, { role: "genie" }>;

/** Applies `fn` to the last message when it is a streaming Genie turn. */
function withTurn(state: ChatState, fn: (m: GenieMessage) => GenieMessage): ChatState {
  const last = state.messages[state.messages.length - 1];
  if (!last || last.role !== "genie" || last.status !== "streaming") return state;
  return { ...state, messages: [...state.messages.slice(0, -1), fn(last)] };
}

function addPart(m: GenieMessage, part: Part): GenieMessage {
  return { ...m, parts: [...m.parts, part] };
}

export function chatReducer(state: ChatState, action: Action): ChatState {
  switch (action.type) {
    case "RESET":
      return initialChatState;

    case "LOAD":
      return action.chat;

    case "USER_SENT":
      return {
        ...state,
        streaming: true,
        messages: [
          ...state.messages,
          { role: "user", id: action.id, text: action.text },
          { role: "genie", id: action.genieId, parts: [], steps: [], status: "streaming" },
        ],
      };

    case "STREAM_EVENT": {
      const ev = action.event;
      switch (ev.event) {
        case "conversation":
          return { ...state, conversationId: ev.data.conversation_id };
        case "text_delta":
          return withTurn(state, (m) => {
            const last = m.parts[m.parts.length - 1];
            if (last && last.kind === "text") {
              return { ...m, parts: [...m.parts.slice(0, -1), { kind: "text", text: last.text + ev.data.text }] };
            }
            return addPart(m, { kind: "text", text: ev.data.text });
          });
        case "tool_start":
          return withTurn(state, (m) => ({
            ...m,
            steps: [
              ...m.steps,
              { call_id: ev.data.call_id, name: ev.data.name, args: ev.data.args, status: "running" },
            ],
          }));
        case "tool_end":
          return withTurn(state, (m) => {
            if (!m.steps.some((s) => s.call_id === ev.data.call_id)) return m;
            return {
              ...m,
              steps: m.steps.map((s) =>
                s.call_id === ev.data.call_id
                  ? {
                      ...s,
                      status: ev.data.ok ? "ok" : "error",
                      duration_ms: ev.data.duration_ms,
                      result: ev.data.result,
                      error: ev.data.error,
                    }
                  : s,
              ),
            };
          });
        case "restaurants":
          return withTurn(state, (m) => addPart(m, { kind: "restaurants", restaurants: ev.data.restaurants, total: ev.data.total }));
        case "dishes":
          return withTurn(state, (m) =>
            addPart(m, {
              kind: "dishes",
              restaurant_id: ev.data.restaurant_id,
              restaurant_name: ev.data.restaurant_name,
              dishes: ev.data.dishes,
            }),
          );
        case "preview_ready":
          return withTurn(state, (m) => addPart(m, { kind: "preview", preview: ev.data }));
        case "order":
          return withTurn(state, (m) => addPart(m, { kind: "order", order_id: ev.data.order_id }));
        case "error":
          return withTurn(state, (m) => ({ ...m, status: "error", error: ev.data.message }));
        case "cart":
        case "done":
        default:
          return state;
      }
    }

    case "TURN_FINISHED": {
      const last = state.messages[state.messages.length - 1];
      let messages = state.messages;
      if (last && last.role === "genie") {
        // An error event already set status "error"; keep it.
        const status: GenieMessage["status"] =
          last.status === "error" ? "error" : action.reason === "done" ? "done" : action.reason;
        const error = last.status === "error" ? last.error : action.reason === "error" ? action.error : undefined;
        messages = [...state.messages.slice(0, -1), { ...last, status, ...(error !== undefined ? { error } : {}) }];
      }
      return { ...state, messages, streaming: false };
    }

    default:
      return state;
  }
}

/** "3 steps · a → b → c" */
export function traceSummary(steps: { name: string }[]): string {
  const n = steps.length;
  return `${n} ${n === 1 ? "step" : "steps"} · ${steps.map((s) => s.name).join(" → ")}`;
}
