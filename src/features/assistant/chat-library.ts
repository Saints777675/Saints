import type { AssistantStep } from "./knowledge";

export type Turn = { id: string; role: "user" | "assistant"; content: string; next?: AssistantStep; turn_id?: string };
export type Conversation = { id: string; title: string; project_id?: string | null; favorite?: boolean; archived?: boolean };

export type ChatLibrary = {
  chats: (Conversation & { turns: Turn[] })[];
  projects: { id: string; title: string }[];
  membership: Record<string, string>;
};

export const emptyLibrary: ChatLibrary = { chats: [], projects: [], membership: {} };

export function readLibrary(key: string): ChatLibrary {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return emptyLibrary;
    const value = JSON.parse(raw) as ChatLibrary;
    if (!Array.isArray(value.chats) || !Array.isArray(value.projects) || !value.membership) return emptyLibrary;
    return value;
  } catch {
    return emptyLibrary;
  }
}
