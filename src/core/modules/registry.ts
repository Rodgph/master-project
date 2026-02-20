import type { ComponentType } from "react";
import { Chat } from "../../modules/ModuleChat/Chat";
import { Feed } from "../../modules/ModuleFeed/Feed";
import { Musica } from "../../modules/ModuleMusic/Musica";

export type ModuleDefinition = {
  component: ComponentType;
  constraints: {
    minHeight: number;
    minWidth: number;
  };
  id: "chat" | "feed" | "music";
  title: string;
};

export const moduleRegistry: ModuleDefinition[] = [
  {
    component: Chat,
    constraints: {
      minHeight: 220,
      minWidth: 320,
    },
    id: "chat",
    title: "Chat",
  },
  {
    component: Feed,
    constraints: {
      minHeight: 220,
      minWidth: 320,
    },
    id: "feed",
    title: "Feed",
  },
  {
    component: Musica,
    constraints: {
      minHeight: 220,
      minWidth: 320,
    },
    id: "music",
    title: "Musica",
  },
];

export const moduleRegistryById = Object.fromEntries(
  moduleRegistry.map((moduleDefinition) => [moduleDefinition.id, moduleDefinition]),
) as Record<ModuleDefinition["id"], ModuleDefinition>;
